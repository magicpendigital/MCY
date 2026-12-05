-- LOCAL DRAFT, NOT APPLIED to any cloud project. Applying it needs the Owner's request in that task (skill mcy-supabase-rollout);
-- the file is then renamed to the remote version. Never `supabase db push`.
-- Plan: plans/active/2026-12-05-ai-s9-layer3b.md (R3, step S9 of plans/active/2026-12-05-ai-provider-gateway.md).
-- Rehearsal: tests/ai-free-text-consent-rehearsal.cjs (PGlite, every order with 20261203183103 and 20261205120000).
--
-- A new, separate, optional learner consent purpose 'ai_free_text' for Chút layer 3b: the learner agrees that ONE short sentence
-- they type (at most 120 characters, nothing else about them) may be sent to an AI provider, only to turn it into closed choices
-- (body area, minutes, intent). It does not replace or change 'ai_processing' (ai-processing-review-1.0 stays as it is) and nobody
-- is asked again for an existing consent.
-- TEXT VERSION 'ai-free-text-review-1.0' IS A PLACEHOLDER, NOT OWNER-APPROVED: there is no approved consent copy and no consent UI yet.
-- Until the Owner approves the copy (design gate) nobody can be shown it, so nobody can grant it, so layer 3b stays off.
--
-- What changes (in place, on the learner consent boundary as left by 20261205090000; drift-guarded, nothing else is touched):
--  * private.consent_events: the purpose check also allows 'ai_free_text'.
--  * public.record_my_consent: accepts the new purpose; a GRANT must carry 'ai-free-text-review-1.0', else PT409
--    'consent_version_stale' (INC-002; nothing is written); a first decision may be a decline, recorded once (same rule as
--    'ai_free_tier_test'). Every other rule is unchanged.
--  * public.get_my_consent_state and public.get_my_consent_policy_versions: return the 'ai_free_text' key too.
--  * New: private.mcy_ai_free_text_consent_current(uuid) (nobody executes it directly) and the service-only read
--    public.mcy_ai_read_free_text_consent_state(uuid) the Edge layer-3b handler calls before admission, before every provider
--    call and after the answer. It re-checks the actor (exists, email confirmed, not banned, not deleted) inside.
-- Base: staging's baseline learner consent boundary (no grant cap; 20261003031137 and 20261005004000 remain deliberately
-- unapplied on staging and the AI chain does not depend on them) as left by 20261205090000. Drift guard: each of the three
-- function definitions must be byte-identical to what 20261205090000 produces on that base (md5 of pg_get_functiondef) and each
-- patched text must occur exactly once; anything else (including a chain with the 20261003031137 body) is refused before anything
-- changes. Owner, ACL, security definer and the empty search_path of the three patched functions are kept. Applying it twice is
-- refused.
do $migration$
declare
  v_check text;
  v_purposes text[];
  v_oid oid;
  v_def text;
  v_count int;
  -- md5(pg_get_functiondef) after 20261205090000 on staging's base (record_my_consent, get_my_consent_state, get_my_consent_policy_versions).
  v_md5_record constant text := 'e60838522d262843ff3215f2a07ea71e';
  v_md5_state constant text := '80df5b0c14a82debe596f447cbbc7846';
  v_md5_versions constant text := '32ea0371b51277ad306c8ace96d749a6';
  v_expected text;
  v_list constant text := $t$('terms', 'privacy', 'wellbeing_data', 'ai_processing', 'teacher_sharing', 'notifications', 'marketing', 'ai_free_tier_test')$t$;
  v_lock constant text := $t$  perform pg_catalog.pg_advisory_xact_lock($t$;
  v_revoke constant text := $t$and not (p_purpose = 'ai_free_tier_test' and v_current_action is null) then$t$;
  v_free_tier_stale constant text := $t$if p_purpose = 'ai_free_tier_test' and p_action = 'granted' and p_policy_version <> 'ai-free-tier-test-review-1.0' then$t$;
  v_cte constant text := $t$('marketing'), ('ai_free_tier_test')$t$;
  v_text text;
begin
  if pg_catalog.to_regprocedure('public.mcy_ai_read_free_text_consent_state(uuid)') is not null
     or pg_catalog.to_regprocedure('private.mcy_ai_free_text_consent_current(uuid)') is not null then
    raise exception 'ai free-text consent: already applied' using errcode = '55000';
  end if;

  -- 1. Purpose check: exactly the eight purposes left by 20261205090000, else refuse (drifted, or already applied).
  select pg_catalog.pg_get_constraintdef(c.oid) into v_check from pg_catalog.pg_constraint c
  where c.conrelid = 'private.consent_events'::regclass and c.conname = 'consent_events_purpose_check';
  select pg_catalog.array_agg(m[1] order by m[1]) into v_purposes
  from pg_catalog.regexp_matches(coalesce(v_check, ''), '''([a-z_]+)''', 'g') m;
  if v_purposes is distinct from array['ai_free_tier_test', 'ai_processing', 'marketing', 'notifications', 'privacy', 'teacher_sharing', 'terms', 'wellbeing_data'] then
    raise exception 'ai free-text consent: drift in consent_events_purpose_check (or already applied)' using errcode = '55000';
  end if;
  alter table private.consent_events drop constraint consent_events_purpose_check;
  alter table private.consent_events add constraint consent_events_purpose_check
    check (purpose in ('terms', 'privacy', 'wellbeing_data', 'ai_processing', 'teacher_sharing', 'notifications', 'marketing',
      'ai_free_tier_test', 'ai_free_text'));

  -- 2. The write boundary. Each expected text must occur exactly once, and the new purpose not at all.
  v_oid := pg_catalog.to_regprocedure('public.record_my_consent(text,text,text,text,text,text)');
  if v_oid is null then
    raise exception 'ai free-text consent: public.record_my_consent is missing' using errcode = '55000';
  end if;
  v_def := pg_catalog.pg_get_functiondef(v_oid);
  if pg_catalog.strpos(v_def, 'Consent event limit reached') > 0 then
    raise exception 'ai free-text consent: drift in public.record_my_consent (it has the 20261003031137 grant-cap body; this chain is not supported)'
      using errcode = '55000';
  end if;
  if pg_catalog.strpos(v_def, 'ai_free_text') > 0 then
    raise exception 'ai free-text consent: drift in public.record_my_consent (already mentions ai_free_text)' using errcode = '55000';
  end if;
  if pg_catalog.md5(v_def) <> v_md5_record then
    raise exception 'ai free-text consent: drift in public.record_my_consent (definition differs from the 20261205090000 result, md5 %)',
      pg_catalog.md5(v_def) using errcode = '55000';
  end if;
  foreach v_text in array array[v_list, v_lock, v_revoke, v_free_tier_stale] loop
    v_count := (pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, v_text, ''))) / pg_catalog.length(v_text);
    if v_count <> 1 then
      raise exception 'ai free-text consent: drift in public.record_my_consent (expected text found % times)', v_count using errcode = '55000';
    end if;
  end loop;
  v_def := pg_catalog.replace(v_def, v_list,
    $t$('terms', 'privacy', 'wellbeing_data', 'ai_processing', 'teacher_sharing', 'notifications', 'marketing', 'ai_free_tier_test', 'ai_free_text')$t$);
  v_def := pg_catalog.replace(v_def, v_lock,
    $t$  -- S9 (layer 3b): a grant of the free-text consent must name the current text version (placeholder, not yet Owner-approved).
  if p_purpose = 'ai_free_text' and p_action = 'granted' and p_policy_version <> 'ai-free-text-review-1.0' then
    raise exception using errcode = 'PT409', message = 'consent_version_stale';
  end if;

$t$ || v_lock);
  -- The first decision on the free-text consent may be a decline; it is recorded once (a later decline still writes nothing).
  v_def := pg_catalog.replace(v_def, v_revoke,
    $t$and not (p_purpose in ('ai_free_tier_test', 'ai_free_text') and v_current_action is null) then$t$);
  execute v_def;

  -- 3. The two reads return the new key too.
  foreach v_text in array array['public.get_my_consent_state()', 'public.get_my_consent_policy_versions()'] loop
    v_oid := pg_catalog.to_regprocedure(v_text);
    if v_oid is null then
      raise exception 'ai free-text consent: % is missing', v_text using errcode = '55000';
    end if;
    v_def := pg_catalog.pg_get_functiondef(v_oid);
    v_expected := case v_text when 'public.get_my_consent_state()' then v_md5_state else v_md5_versions end;
    if pg_catalog.md5(v_def) <> v_expected then
      raise exception 'ai free-text consent: drift in % (definition differs from the 20261205090000 result, md5 %)', v_text, pg_catalog.md5(v_def)
        using errcode = '55000';
    end if;
    v_count := (pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, v_cte, ''))) / pg_catalog.length(v_cte);
    if v_count <> 1 or pg_catalog.strpos(v_def, 'ai_free_text') > 0 then
      raise exception 'ai free-text consent: drift in % (expected text found % times)', v_text, v_count using errcode = '55000';
    end if;
    execute pg_catalog.replace(v_def, v_cte, $t$('marketing'), ('ai_free_tier_test'), ('ai_free_text')$t$);
  end loop;
end
$migration$;

comment on function public.record_my_consent(text, text, text, text, text, text)
  is 'Appends an owner-scoped consent grant/revoke event to the private ledger. ai_free_tier_test and ai_free_text: grants need the current text version (PT409 consent_version_stale) and a first decline is recorded.';

-- 4. The current-consent helper: the latest event is a grant of the current text version.
create function private.mcy_ai_free_text_consent_current(p_actor uuid) returns boolean
language sql stable set search_path = '' as $$
  select coalesce((select e.action = 'granted' and e.policy_version = 'ai-free-text-review-1.0'
    from private.consent_events e where e.user_id = p_actor and e.purpose = 'ai_free_text'
    order by e.occurred_at desc, e.created_at desc, e.id desc limit 1), false)
$$;

-- 5. The service-only read for Edge. Returns ids and states only; never consent text, never anything the learner typed.
create function public.mcy_ai_read_free_text_consent_state(p_actor_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_found boolean;
  v_confirmed timestamptz;
  v_banned timestamptz;
  v_deleted timestamptz;
  v_action text;
  v_at timestamptz;
  v_state text := 'none';
begin
  if p_actor_id is null then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  -- The actor is re-checked here (independent of the 20261203183103 draft): exists, email confirmed, not banned, not deleted.
  select true, u.email_confirmed_at, u.banned_until, u.deleted_at into v_found, v_confirmed, v_banned, v_deleted
  from auth.users u where u.id = p_actor_id;
  if v_found is null then
    raise exception using errcode = '42501', message = 'actor_required';
  end if;
  if v_confirmed is null or v_deleted is not null or (v_banned is not null and v_banned > pg_catalog.clock_timestamp()) then
    raise exception using errcode = '42501', message = 'account_blocked';
  end if;

  select e.action, e.occurred_at into v_action, v_at
  from private.consent_events e where e.user_id = p_actor_id and e.purpose = 'ai_free_text'
  order by e.occurred_at desc, e.created_at desc, e.id desc limit 1;
  if v_action = 'granted' then
    v_state := case when private.mcy_ai_free_text_consent_current(p_actor_id) then 'granted' else 'stale' end;
  elsif v_action = 'revoked' then
    v_state := case when exists (select 1 from private.consent_events e where e.user_id = p_actor_id
      and e.purpose = 'ai_free_text' and e.action = 'granted') then 'withdrawn' else 'declined' end;
  end if;

  return pg_catalog.jsonb_build_object('policy_version', 'ai-free-text-review-1.0',
    'consent', pg_catalog.jsonb_build_object('state', v_state, 'at', v_at));
end
$$;

-- 6. Privileges: service_role executes the read; nobody executes the helper directly.
revoke all on function private.mcy_ai_free_text_consent_current(uuid) from public, anon, authenticated, service_role;
revoke all on function public.mcy_ai_read_free_text_consent_state(uuid) from public, anon, authenticated;
grant execute on function public.mcy_ai_read_free_text_consent_state(uuid) to service_role;

comment on function public.mcy_ai_read_free_text_consent_state(uuid) is
  'Service-only: the learner''s Chút layer-3b free-text consent (purpose ai_free_text): granted (current text) / stale / withdrawn / declined / none, with the time of the latest event. Re-checks the actor. No text.';
