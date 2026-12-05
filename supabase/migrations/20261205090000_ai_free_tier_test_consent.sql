-- LOCAL DRAFT, NOT APPLIED to any cloud project. Applying it needs the Owner's request in that task (skill mcy-supabase-rollout);
-- the file is then renamed to the remote version. Never `supabase db push`.
-- Plan: plans/active/2026-12-05-ai-free-tier-consent.md (R3); Owner decisions 5/12 in plans/active/2026-12-05-ai-provider-gateway.md
-- (answers 1-7) and the approved board AI6 Bản A. Rehearsal: tests/ai-free-tier-consent-rehearsal.cjs (PGlite).
--
-- A new, separate, optional learner consent purpose 'ai_free_tier_test': the learner agrees that, during the Gemini free-tier test,
-- the assistant may run on Google's free service, where Google may use what is sent to improve its products and people at Google
-- may read it. It does not replace 'ai_processing' (ai-processing-review-1.0 stays as it is). Text version:
-- 'ai-free-tier-test-review-1.0'. The AI gateway (20261203183103 draft) uses this consent only while Gemini is in free test mode.
--
-- Base: the learner consent boundary AS IT IS ON STAGING (read-only check 5/12): the baseline record_my_consent (READ COMMITTED
-- check, actor lock, idempotency, `on conflict ... do nothing`, NO grant cap). 20261003031137 (20-grant cap) and 20261005004000
-- remain deliberately unapplied on staging; this migration does not depend on them and REFUSES to run on a chain that has the
-- 20261003031137 body (it was never rehearsed there). The AI chain on staging: 20261009181735, 20261203183103, this file,
-- 20261205120000, 20261205150000.
--
-- What changes (in place, on the applied learner consent boundary; drift-guarded, nothing else is touched):
--  * private.consent_events: the purpose check also allows 'ai_free_tier_test'.
--  * public.record_my_consent (the authenticated write boundary, staging's baseline definition):
--      - accepts the new purpose;
--      - a GRANT of 'ai_free_tier_test' must carry the current text version, else PT409 'consent_version_stale' (INC-002: a
--        business conflict, never 40001/40P01); nothing is written;
--      - a first decision may be "không đồng ý": a revoke of 'ai_free_tier_test' with no earlier event is recorded (so the learner
--        is not asked again on another device). Every other rule is unchanged: a revoke when the latest event is already a
--        revoke writes nothing (returns null), identical idempotency, actor from auth.uid() only (there is no grant cap).
--  * public.get_my_consent_state and public.get_my_consent_policy_versions: return the 'ai_free_tier_test' key too.
-- Drift guard: each of the three function definitions must be byte-identical to staging's (md5 of pg_get_functiondef, read 5/12)
-- and each patched text must occur exactly once; anything else is refused before anything changes.
-- Owner, ACL (on staging: EXECUTE for authenticated and service_role, never anon or PUBLIC), security definer and the empty
-- search_path of the three functions are kept (create or replace from their own definitions). Applying it twice is refused.
do $migration$
declare
  v_check text;
  v_purposes text[];
  v_oid oid;
  v_def text;
  v_count int;
  v_list constant text := $t$('terms', 'privacy', 'wellbeing_data', 'ai_processing', 'teacher_sharing', 'notifications', 'marketing')$t$;
  v_lock constant text := $t$  perform pg_catalog.pg_advisory_xact_lock($t$;
  v_revoke constant text := $t$if p_action = 'revoked' and v_current_action is distinct from 'granted' then$t$;
  v_cte constant text := $t$('teacher_sharing'), ('notifications'), ('marketing')$t$;
  -- md5(pg_get_functiondef) of staging's bodies (record_my_consent, get_my_consent_state, get_my_consent_policy_versions).
  v_md5_record constant text := '96218c2e6d993843f4609c9b723b3b68';
  v_md5_state constant text := '76d6feeb3da1fef6bc3ef13d90df878a';
  v_md5_versions constant text := 'c2388938cab69db1eec3c1df056dc685';
  v_expected text;
  v_text text;
begin
  -- 1. Purpose check: exactly the seven reviewed purposes, else refuse (drifted, or already applied).
  select pg_catalog.pg_get_constraintdef(c.oid) into v_check from pg_catalog.pg_constraint c
  where c.conrelid = 'private.consent_events'::regclass and c.conname = 'consent_events_purpose_check';
  select pg_catalog.array_agg(m[1] order by m[1]) into v_purposes
  from pg_catalog.regexp_matches(coalesce(v_check, ''), '''([a-z_]+)''', 'g') m;
  if v_purposes is distinct from array['ai_processing', 'marketing', 'notifications', 'privacy', 'teacher_sharing', 'terms', 'wellbeing_data'] then
    raise exception 'ai free-tier consent: drift in consent_events_purpose_check (or already applied)' using errcode = '55000';
  end if;
  alter table private.consent_events drop constraint consent_events_purpose_check;
  alter table private.consent_events add constraint consent_events_purpose_check
    check (purpose in ('terms', 'privacy', 'wellbeing_data', 'ai_processing', 'teacher_sharing', 'notifications', 'marketing',
      'ai_free_tier_test'));

  -- 2. The write boundary. Each expected text must occur exactly once.
  v_oid := pg_catalog.to_regprocedure('public.record_my_consent(text,text,text,text,text,text)');
  if v_oid is null then
    raise exception 'ai free-tier consent: public.record_my_consent is missing' using errcode = '55000';
  end if;
  v_def := pg_catalog.pg_get_functiondef(v_oid);
  if pg_catalog.strpos(v_def, 'Consent event limit reached') > 0 then
    raise exception 'ai free-tier consent: drift in public.record_my_consent (it has the 20261003031137 grant-cap body; this chain is not supported)'
      using errcode = '55000';
  end if;
  if pg_catalog.md5(v_def) <> v_md5_record then
    raise exception 'ai free-tier consent: drift in public.record_my_consent (definition differs from staging, md5 %)', pg_catalog.md5(v_def)
      using errcode = '55000';
  end if;
  foreach v_text in array array[v_list, v_lock, v_revoke] loop
    v_count := (pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, v_text, ''))) / pg_catalog.length(v_text);
    if v_count <> 1 then
      raise exception 'ai free-tier consent: drift in public.record_my_consent (expected text found % times)', v_count using errcode = '55000';
    end if;
  end loop;
  v_def := pg_catalog.replace(v_def, v_list,
    $t$('terms', 'privacy', 'wellbeing_data', 'ai_processing', 'teacher_sharing', 'notifications', 'marketing', 'ai_free_tier_test')$t$);
  v_def := pg_catalog.replace(v_def, v_lock,
    $t$  -- Owner 5/12 (AI6): a grant of the Gemini free-tier test consent must name the current reviewed text.
  if p_purpose = 'ai_free_tier_test' and p_action = 'granted' and p_policy_version <> 'ai-free-tier-test-review-1.0' then
    raise exception using errcode = 'PT409', message = 'consent_version_stale';
  end if;

$t$ || v_lock);
  -- The first decision on the free-tier test consent may be a decline; it is recorded once (a later decline still writes nothing).
  v_def := pg_catalog.replace(v_def, v_revoke,
    $t$if p_action = 'revoked' and v_current_action is distinct from 'granted'
    and not (p_purpose = 'ai_free_tier_test' and v_current_action is null) then$t$);
  execute v_def;

  -- 3. The two reads return the new key too.
  foreach v_text in array array['public.get_my_consent_state()', 'public.get_my_consent_policy_versions()'] loop
    v_oid := pg_catalog.to_regprocedure(v_text);
    if v_oid is null then
      raise exception 'ai free-tier consent: % is missing', v_text using errcode = '55000';
    end if;
    v_def := pg_catalog.pg_get_functiondef(v_oid);
    v_expected := case v_text when 'public.get_my_consent_state()' then v_md5_state else v_md5_versions end;
    if pg_catalog.md5(v_def) <> v_expected then
      raise exception 'ai free-tier consent: drift in % (definition differs from staging, md5 %)', v_text, pg_catalog.md5(v_def)
        using errcode = '55000';
    end if;
    v_count := (pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, v_cte, ''))) / pg_catalog.length(v_cte);
    if v_count <> 1 or pg_catalog.strpos(v_def, 'ai_free_tier_test') > 0 then
      raise exception 'ai free-tier consent: drift in % (expected text found % times)', v_text, v_count using errcode = '55000';
    end if;
    execute pg_catalog.replace(v_def, v_cte, $t$('teacher_sharing'), ('notifications'), ('marketing'), ('ai_free_tier_test')$t$);
  end loop;
end
$migration$;

comment on function public.record_my_consent(text, text, text, text, text, text)
  is 'Appends an owner-scoped consent grant/revoke event to the private ledger. ai_free_tier_test: grants need the current text version (PT409 consent_version_stale) and a first decline is recorded.';
