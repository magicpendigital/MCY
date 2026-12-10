-- LOCAL DRAFT, NOT APPLIED to any cloud project. Applying it needs the Owner's request in that task (skill mcy-supabase-rollout);
-- the file is then renamed to the remote version. Never `supabase db push`.
-- Plan: plans/active/2026-12-10-early-access-leaver-contact.md (R3, personal data in an Owner-privileged read). Owner approved the
-- fix on 10/12/2026. Source: docs/product/EARLY_ACCESS_TERMS_DTS1_LEGAL_REVIEW_PACKET.vi.md §E3 and
-- plans/backlog/2026-12-09-dts1-text-vs-code-mismatches.md item 1.
-- Rehearsals: tests/early-access-rehearsal.cjs and tests/owner-contact-copy-rehearsal.cjs (PGlite, one connection).
-- Depends on 20261208172747_early_access_programs.sql (ALREADY APPLIED on mcy-staging 9/12). Applies with or without
-- 20261209015848_owner_contact_copy_audit.sql, which does not touch the function patched here.
--
-- Problem: private.mcy_program_member_json returned the learner's display name and email whenever allow_contact was on, whatever
-- the status. public.mcy_program_owner_get uses it for the 'left' list (withdrawn / removed), and remove_member /
-- drop_from_waitlist return it after the row became 'removed', so a learner who left or was removed still had name and email in the
-- Owner's payload, and could no longer switch contact off (mcy_program_set_contact answers PT409 member_not_live).
-- Fix (expand-only, one function body): name and email only while allow_contact is on AND the member is 'active' or 'waitlist'.
-- Every other key, the signature, language, volatility, search_path, owner and ACL stay as they are (CREATE OR REPLACE from the
-- live definition keeps owner and privileges; the end block re-checks that no client or service role can EXECUTE it). The allow_contact flag itself is still returned, as is.
-- public.mcy_owner_copy_member_contact (20261209015848) already refuses a member that is not active or waiting (member_not_live).
--
-- Drift guard: the exact body of the applied 20261208172747 must occur exactly once in pg_get_functiondef, and each of the two
-- replaced expressions exactly once; anything else (including a second run) is refused before anything changes.
do $patch$
declare
  v_fn regprocedure := pg_catalog.to_regprocedure('private.mcy_program_member_json(private.mcy_program_members)');
  v_def text;
  v_count integer;
  v_text text;
  v_old text := $old$
  select pg_catalog.jsonb_build_object('member_id', m.id, 'status', m.status,
    'display_name', case when m.allow_contact then (select pr.display_name from public.profiles pr where pr.user_id = m.user_id) end,
    'email', case when m.allow_contact then (select u.email from auth.users u where u.id = m.user_id) end,
    'allow_contact', m.allow_contact, 'consent_version', m.consent_version, 'consented_at', m.consented_at, 'joined_at', m.joined_at,
    'admitted_at', m.admitted_at, 'admit_source', m.admit_source, 'ended_at', m.ended_at, 'removed_reason', m.removed_reason,
    'blocked_reenroll', m.blocked_reenroll, 'waitlist_position', private.mcy_program_position(m))
$old$;
  v_name_old constant text := $t$'display_name', case when m.allow_contact then$t$;
  v_name_new constant text := $t$'display_name', case when m.allow_contact and m.status in ('active', 'waitlist') then$t$;
  v_email_old constant text := $t$'email', case when m.allow_contact then$t$;
  v_email_new constant text := $t$'email', case when m.allow_contact and m.status in ('active', 'waitlist') then$t$;
begin
  if v_fn is null or pg_catalog.to_regclass('private.mcy_program_members') is null then
    raise exception 'early access leaver contact: prerequisites missing (20261208172747_early_access_programs.sql must be applied first)'
      using errcode = '55000';
  end if;
  v_def := pg_catalog.pg_get_functiondef(v_fn);
  if pg_catalog.strpos(v_def, $t$m.status in ('active', 'waitlist')$t$) > 0 then
    raise exception 'early access leaver contact: private.mcy_program_member_json is already patched' using errcode = '55000';
  end if;
  foreach v_text in array array[v_old, v_name_old, v_email_old] loop
    v_count := (pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, v_text, ''))) / pg_catalog.length(v_text);
    if v_count <> 1 then
      raise exception 'early access leaver contact: drift in private.mcy_program_member_json (expected text found % times)', v_count
        using errcode = '55000';
    end if;
  end loop;
  v_def := pg_catalog.replace(pg_catalog.replace(v_def, v_name_old, v_name_new), v_email_old, v_email_new);
  execute v_def;
end $patch$;

-- Read back: the new body, unchanged attributes and no EXECUTE for any client or service role (as 20261208172747 §7 revoked it).
do $check$
declare
  v_fn regprocedure := pg_catalog.to_regprocedure('private.mcy_program_member_json(private.mcy_program_members)');
  p record;
  v_role text;
begin
  select x.prosrc, x.prosecdef, x.provolatile, x.proconfig, l.lanname into p
    from pg_catalog.pg_proc x join pg_catalog.pg_language l on l.oid = x.prolang where x.oid = v_fn;
  if p.prosrc <> $new$
  select pg_catalog.jsonb_build_object('member_id', m.id, 'status', m.status,
    'display_name', case when m.allow_contact and m.status in ('active', 'waitlist') then (select pr.display_name from public.profiles pr where pr.user_id = m.user_id) end,
    'email', case when m.allow_contact and m.status in ('active', 'waitlist') then (select u.email from auth.users u where u.id = m.user_id) end,
    'allow_contact', m.allow_contact, 'consent_version', m.consent_version, 'consented_at', m.consented_at, 'joined_at', m.joined_at,
    'admitted_at', m.admitted_at, 'admit_source', m.admit_source, 'ended_at', m.ended_at, 'removed_reason', m.removed_reason,
    'blocked_reenroll', m.blocked_reenroll, 'waitlist_position', private.mcy_program_position(m))
$new$ or p.prosecdef or p.provolatile <> 's' or p.lanname <> 'sql' or p.proconfig is distinct from array['search_path=""'] then
    raise exception 'early access leaver contact: read-back of private.mcy_program_member_json failed' using errcode = '55000';
  end if;
  foreach v_role in array array['anon', 'authenticated', 'service_role'] loop
    if pg_catalog.has_function_privilege(v_role, v_fn, 'EXECUTE') then
      raise exception 'early access leaver contact: % may execute private.mcy_program_member_json', v_role using errcode = '55000';
    end if;
  end loop;
  if exists (select 1 from pg_catalog.pg_proc x, pg_catalog.aclexplode(coalesce(x.proacl, pg_catalog.acldefault('f', x.proowner))) a
             where x.oid = v_fn and a.grantee = 0) then
    raise exception 'early access leaver contact: PUBLIC may execute private.mcy_program_member_json' using errcode = '55000';
  end if;
end $check$;
