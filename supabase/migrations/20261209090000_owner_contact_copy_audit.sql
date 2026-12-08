-- LOCAL DRAFT, NOT APPLIED to any cloud project. Applying it needs the Owner's request in that task (skill mcy-supabase-rollout);
-- the file is then renamed to the remote version. Never `supabase db push`.
-- Plan: plans/active/2026-12-09-owner-copy-contact.md (R3, personal data export). Owner said "Có" on 9/12 to the "Chép email"
-- button that plans/active/2026-12-08-early-access-ui-e3.md §12 had postponed (boards E0a programme detail, E0d feedback detail).
-- Rehearsal: tests/owner-contact-copy-rehearsal.cjs (PGlite, one connection: it cannot prove concurrent behaviour).
-- Depends on 20261208172747_early_access_programs.sql and 20261208172917_user_feedback.sql, both ALREADY APPLIED on mcy-staging
-- (9/12, E5, docs/status/receipts/2026-12-09-early-access-feedback-staging.md). Nothing in them is replaced or patched here. The
-- Owner check is delegated to private.mcy_live_require_owner (20261203141401), so its body is pinned by an md5 drift guard below,
-- with the same value the sibling migration 20261208172747 pins.
--
-- "Chép email": the Owner copies ONE learner's email, and every copy leaves an append-only trace. Expand-only: one new private
-- table and two new service-only RPCs; the existing Owner list / get payloads are unchanged.
--  * public.mcy_owner_copy_member_contact(actor, member_id): the email of an early-access member, ONLY while that member is active
--    or waiting (PT409 member_not_live otherwise) and has "cho phép liên hệ" on (PT409 contact_not_allowed otherwise, also when the
--    account has no email). The email is read from the verified account, as private.mcy_program_member_json does.
--  * public.mcy_owner_copy_feedback_contact(actor, feedback_id): the contact_email stored on a feedback row, which exists only when
--    a signed-in learner with a confirmed email switched "cho phép liên hệ" on (PT409 contact_not_allowed otherwise). A row older
--    than the 12-month feedback retention counts as gone (22023 feedback_not_found); this RPC deletes nothing of the feedback.
--  * Both: Owner only (private.mcy_live_require_owner: confirmed email, active global owner role, not banned or deleted; everyone
--    else 42501), then a per-Owner limit of 200 copies in any rolling 24 hours (PT429 contact_copy_rate_limited), then the consent
--    check, then ONE audit row in the same transaction as the answer. A refused call (no consent, not found, limit) writes nothing
--    and returns no email. Every successful call is logged, also a repeat of the same contact.
--  * private.mcy_owner_contact_copies: the audit (Owner id, action copy_contact, source, programme + member id or feedback id, the
--    learner's account id, time). It never holds the email or a name. No foreign key to programmes, members or feedback, so their
--    purge and deletion paths are untouched; owner_id and subject_user_id are set null when that account is deleted. Append-only:
--    no update except those two ids -> null, no delete except the retention purge below (transaction-local marker
--    'mcy.contact_copy_purge'), no truncate. This guards against accidental or out-of-path SQL; it does not stop a superuser.
--    Retention (proposal, Owner to confirm): rows older than 12 months are deleted lazily, at most 100 per successful copy (there is
--    no background job), like the feedback retention.
-- Lock order (never the other way round): per-Owner advisory lock -> the learner's auth.users row (FOR KEY SHARE) -> the member or
-- feedback row (FOR SHARE). An account deletion locks the auth.users row first and then cascades to the member / feedback row, so
-- both paths take the same order and cannot deadlock; FOR SHARE keeps the learner (or the Owner flows that take FOR UPDATE) from
-- switching consent off or deleting the row between the check and the commit. No programme lock is taken.
-- Codes: business conflicts PT409 (never 40001/40P01, INC-002); limit PT429; actor/role 42501; malformed input or unknown object
-- 22023. Table in private with RLS on, no policy, every privilege revoked from public, anon, authenticated and service_role. RPCs
-- security definer with an empty search_path and qualified objects, EXECUTE for service_role only; the actor id (from the caller's
-- verified JWT, passed by Edge) is re-checked inside.
do $guard$
begin
  if to_regprocedure('private.mcy_live_require_owner(uuid)') is null
    or to_regclass('private.mcy_programs') is null or to_regclass('private.mcy_program_members') is null
    or to_regclass('private.mcy_feedback') is null then
    raise exception 'owner contact copy: prerequisites missing (20261208172747_early_access_programs.sql and 20261208172917_user_feedback.sql must be applied first)'
      using errcode = '55000';
  end if;
  -- Drift guard: both RPCs rely on this helper (live, confirmed, not banned, not deleted, active global owner role). md5 of
  -- pg_get_functiondef as replayed by the rehearsal; a changed body stops the apply.
  if pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('private.mcy_live_require_owner(uuid)'))) is distinct from '2de48e46f493117e0ff075c9e2d82852' then
    raise exception 'owner contact copy: drift in private.mcy_live_require_owner' using errcode = '55000';
  end if;
  if to_regclass('private.mcy_owner_contact_copies') is not null then
    raise exception 'owner contact copy: private.mcy_owner_contact_copies already exists' using errcode = '55000';
  end if;
end $guard$;

-- 1. Audit table.
create table private.mcy_owner_contact_copies (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete set null,
  action text not null default 'copy_contact' check (action = 'copy_contact'),
  source text not null check (source in ('program_member', 'feedback')),
  program_id uuid,
  member_id uuid,
  feedback_id uuid,
  subject_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default pg_catalog.clock_timestamp(),
  constraint mcy_owner_contact_copies_target check (
    (source = 'program_member' and program_id is not null and member_id is not null and feedback_id is null)
    or (source = 'feedback' and feedback_id is not null and program_id is null and member_id is null))
);
-- The rolling 24-hour count per Owner and the retention purge start here; the second index serves the account-deletion set-null.
create index mcy_owner_contact_copies_owner on private.mcy_owner_contact_copies (owner_id, created_at desc);
create index mcy_owner_contact_copies_created on private.mcy_owner_contact_copies (created_at, id);
create index mcy_owner_contact_copies_subject on private.mcy_owner_contact_copies (subject_user_id) where subject_user_id is not null;

alter table private.mcy_owner_contact_copies enable row level security;
revoke all on table private.mcy_owner_contact_copies from public, anon, authenticated, service_role;
comment on table private.mcy_owner_contact_copies is 'Append-only trace of every "Chép email" by the Owner (who, whose account, which programme member or feedback, when). Never the email or a name. Rows older than 12 months are deleted lazily by the next copy.';

-- 2. Guards.
create function private.mcy_contact_copy_no_truncate() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = '42501', message = 'truncate_not_allowed', detail = tg_table_name;
end $$;
create trigger mcy_owner_contact_copies_no_truncate before truncate on private.mcy_owner_contact_copies
  for each statement execute function private.mcy_contact_copy_no_truncate();

create function private.mcy_contact_copy_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if pg_catalog.current_setting('mcy.contact_copy_purge', true) = 'on' then return old; end if;
    raise exception using errcode = '42501', message = 'contact_copy_audit_append_only';
  end if;
  if (pg_catalog.to_jsonb(new) - 'owner_id' - 'subject_user_id') is distinct from (pg_catalog.to_jsonb(old) - 'owner_id' - 'subject_user_id')
     or (new.owner_id is distinct from old.owner_id and new.owner_id is not null)
     or (new.subject_user_id is distinct from old.subject_user_id and new.subject_user_id is not null) then
    raise exception using errcode = '42501', message = 'contact_copy_audit_append_only';
  end if;
  return new;
end $$;
create trigger mcy_owner_contact_copies_guard before update or delete on private.mcy_owner_contact_copies
  for each row execute function private.mcy_contact_copy_guard();

-- 3. Private helpers (no role may execute them directly).
-- Serialise one Owner's copies and enforce the rolling limit before anything is read. Raises PT429 contact_copy_rate_limited.
create function private.mcy_contact_copy_admit(p_actor uuid) returns void language plpgsql set search_path = '' as $$
declare
  v_recent integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.contact-copy:' || p_actor::text, 0));
  select pg_catalog.count(*) into v_recent from private.mcy_owner_contact_copies c
    where c.owner_id = p_actor and c.created_at > pg_catalog.clock_timestamp() - interval '24 hours';
  if v_recent >= 200 then raise exception using errcode = 'PT429', message = 'contact_copy_rate_limited'; end if;
end $$;

-- Write the trace and run the bounded retention purge (oldest first, at most 100 rows) in the caller's transaction.
create function private.mcy_contact_copy_write(p_actor uuid, p_source text, p_program uuid, p_member uuid, p_feedback uuid,
  p_subject uuid) returns timestamptz language plpgsql set search_path = '' as $$
declare
  v_at timestamptz;
begin
  perform pg_catalog.set_config('mcy.contact_copy_purge', 'on', true);
  delete from private.mcy_owner_contact_copies c where c.id in (
    select x.id from private.mcy_owner_contact_copies x where x.created_at < pg_catalog.now() - interval '12 months'
    order by x.created_at, x.id limit 100);
  perform pg_catalog.set_config('mcy.contact_copy_purge', '', true);
  insert into private.mcy_owner_contact_copies (owner_id, action, source, program_id, member_id, feedback_id, subject_user_id)
    values (p_actor, 'copy_contact', p_source, p_program, p_member, p_feedback, p_subject)
    returning created_at into v_at;
  return v_at;
end $$;

-- 4. Owner RPCs.
create function public.mcy_owner_copy_member_contact(p_actor uuid, p_member_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  m private.mcy_program_members;
  v_email text;
  v_at timestamptz;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_member_id is null then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  perform private.mcy_contact_copy_admit(p_actor);
  select x.user_id into v_user from private.mcy_program_members x where x.id = p_member_id;
  if not found then raise exception using errcode = '22023', message = 'member_not_found'; end if;
  -- Lock order: account row, then member row (see the header).
  perform 1 from auth.users u where u.id = v_user for key share;
  select * into m from private.mcy_program_members x where x.id = p_member_id and x.user_id = v_user for share;
  if not found then raise exception using errcode = '22023', message = 'member_not_found'; end if;
  if m.status not in ('active', 'waitlist') then raise exception using errcode = 'PT409', message = 'member_not_live'; end if;
  if not m.allow_contact then raise exception using errcode = 'PT409', message = 'contact_not_allowed'; end if;
  select u.email into v_email from auth.users u where u.id = m.user_id;
  if v_email is null or pg_catalog.char_length(v_email) not between 3 and 320 then
    raise exception using errcode = 'PT409', message = 'contact_not_allowed';
  end if;
  v_at := private.mcy_contact_copy_write(p_actor, 'program_member', m.program_id, m.id, null, m.user_id);
  return pg_catalog.jsonb_build_object('source', 'program_member', 'id', m.id, 'email', v_email, 'copied_at', v_at);
end $$;

create function public.mcy_owner_copy_feedback_contact(p_actor uuid, p_feedback_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  f private.mcy_feedback;
  v_at timestamptz;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_feedback_id is null then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  perform private.mcy_contact_copy_admit(p_actor);
  select x.user_id into v_user from private.mcy_feedback x
    where x.id = p_feedback_id and x.created_at >= pg_catalog.now() - interval '12 months';
  if not found then raise exception using errcode = '22023', message = 'feedback_not_found'; end if;
  -- A guest row has no account and never a contact email.
  if v_user is null then raise exception using errcode = 'PT409', message = 'contact_not_allowed'; end if;
  -- Lock order: account row, then feedback row (see the header).
  perform 1 from auth.users u where u.id = v_user for key share;
  select * into f from private.mcy_feedback x where x.id = p_feedback_id and x.user_id = v_user for share;
  if not found then raise exception using errcode = '22023', message = 'feedback_not_found'; end if;
  if f.contact_email is null then raise exception using errcode = 'PT409', message = 'contact_not_allowed'; end if;
  v_at := private.mcy_contact_copy_write(p_actor, 'feedback', null, null, f.id, f.user_id);
  return pg_catalog.jsonb_build_object('source', 'feedback', 'id', f.id, 'email', f.contact_email, 'copied_at', v_at);
end $$;

comment on function public.mcy_owner_copy_member_contact(uuid, uuid) is 'Owner copies the email of one early-access member who allows contact; writes private.mcy_owner_contact_copies in the same transaction. 200 per Owner per 24 hours.';
comment on function public.mcy_owner_copy_feedback_contact(uuid, uuid) is 'Owner copies the contact email left on one feedback; writes private.mcy_owner_contact_copies in the same transaction. 200 per Owner per 24 hours.';

-- 5. Privileges.
revoke all on function private.mcy_contact_copy_no_truncate(), private.mcy_contact_copy_guard(), private.mcy_contact_copy_admit(uuid),
  private.mcy_contact_copy_write(uuid, text, uuid, uuid, uuid, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.mcy_owner_copy_member_contact(uuid, uuid), public.mcy_owner_copy_feedback_contact(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.mcy_owner_copy_member_contact(uuid, uuid), public.mcy_owner_copy_feedback_contact(uuid, uuid)
  to service_role;
