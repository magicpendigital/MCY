-- APPLIED to staging mhumbczqrzutdnraafhs on 10/12/2026 (remote version 20261210163215; apply content md5 4dfddceaec590408944b339fce123d1a before this header edit), never `supabase db push`. Plan: plans/active/2026-12-05-lc3-teacher-deletion-request.md (Owner approved the
-- proposed approach on 10/12/2026). Rehearsal: tests/teacher-deletion-rehearsal.cjs (PGlite, evidence only; staging apply needs the
-- Owner's request and the skill mcy-supabase-rollout). Order: after 20261203141401 (LC0), 20261210105531 (LC1a) and 20261210105118
-- (LC2) by file name only; this file reads no table of LC1a or LC2 and the rehearsal also applies it without them.
--
-- LC3 (Owner 5/12 and 10/12): a teacher who has classes cannot use delete_my_account (it refuses staff roles) and the LC0 cohort FK
-- (teacher_id ... on delete restrict) blocks the Owner from deleting the account. This migration adds ONE audited request flow:
--   teacher submits/withdraws -> Owner reads a live checklist, refuses (reason code) or approves (types the request code, marks
--   "learners notified" when a cancelled class still has learners in force) -> Owner execute (idempotent, resumable) hides the
--   teacher's remaining visible content, expires invites, ends the staff role and deletes the auth user in ONE transaction.
--  * Open or running cohorts (every status that is not finished|cancelled: today open = waiting, active = running), the teacher's
--    PENDING class proposals (LC2) and rows in the nine legacy tables that reference the teacher with ON DELETE RESTRICT
--    still BLOCK approval and execution (Owner 10/12 round 5: "Lớp đang chờ hoặc đang diễn ra thì chặn việc xóa tài khoản của Giảng
--    viên. Yêu cầu Giảng viên hoàn thành khóa học mới được xóa tài khoản."). LC3 itself never cancels or moves a class: the Owner
--    moves or ends it first through the LC0 RPCs. The teacher read (mcy_teacher_deletion_request_read) carries the blocker counts so
--    a later screen can say "hoàn thành lớp trước khi xóa". Ended (finished|cancelled) cohorts no longer block: mcy_live_cohorts.teacher_id becomes
--    nullable with ON DELETE SET NULL, and a CHECK keeps teacher_id NOT NULL for open|active cohorts (structural, not only in code).
--    Learners keep their entitlement, schedule and history; a cohort without a teacher reads as "Giang vien MCY" (null-safe reads).
--  * ONE narrow exception in private.mcy_live_cohorts_guard (drift guarded): a finished/cancelled cohort's teacher_id may go
--    old -> NULL only while that auth.users row no longer exists AND a request for that teacher is in status 'executing'.
--    Every other change of a closed cohort stays refused; DELETE stays refused.
--  * delete_my_account is NOT changed (its md5 is pinned only to prove it). Account deletion for a teacher exists only here.
--  * New private table, RLS on, every privilege revoked, TRUNCATE and DELETE refused. The request keeps NO foreign key to the teacher:
--    after execution only the request code, timestamps, counts and the refuse reason CODE remain (teacher_id cleared, the refusal
--    note is private to the row and cleared too). The audit rows carry {request_id, step, counts} only: no email, name or note.
--  * Teachers stop intake of their own class (new column intake_open) through a RPC; a BEFORE INSERT trigger on private.mcy_entitlements
--    refuses new enrolments of a closed intake with PT409 cohort_intake_closed without patching the LC0 grant function. Renewals and
--    edits of an existing enrolment are not new intake and stay allowed. The Owner can reopen (mcy_owner_live_cohort_intake_set).
--  * R3 round 1 (H1): the RI "set null" of private.mcy_content_versions.created_by was refused by the immutable-versions guard
--    (42501) and aborted every execute. ONE more narrow exception, same shape and drift guarded: created_by old -> NULL only while the
--    auth.users row is gone AND a request for that user is 'executing'. Audit of every other table with a SET NULL reference to
--    auth.users (or public.teachers) and a BEFORE UPDATE/DELETE trigger: ai_budget_ledger, live_sessions, owner_contact_copies,
--    program_audit, entitlements, live_cohort_proposals and live_cohorts already accept old -> NULL (read in the rehearsal's audit
--    test, which fails if a new guarded table appears); content_versions was the only one that blocked.
--  * R3 round 1 (M1): an 'executing' request is not a dead end: the Owner may refuse it and the teacher may withdraw it, as long as the
--    account still exists (steps 2-5 are one transaction, so nothing is half done). M2: execute re-checks "not an Owner, not the actor"
--    after the account row lock. M3: execute takes the display-config lock, the sorted item locks and the sorted invite email-hash
--    locks BEFORE the auth.users row lock (a content save takes the item lock first and a key share on the account after), re-reads
--    the item and hash sets under the row lock and answers PT409 teacher_state_changed when they moved.
--    PGlite has one connection: the lock order is reasoned and read in the text, not proved by a concurrent run.
--  * R3 round 2 (N1): the teacher's own writes (profile save/submit, certificate and portrait upload/finalize, class proposal save) take
--    their advisory lock first and then insert a row that points at the account (a key share on it); the Owner's open-a-class decision
--    locks the proposal row first and then inserts a cohort for the teacher. The account delete cascades into those tables and would
--    wait on such a writer while the writer waits on the account row (40P01). So execute now takes the SAME advisory keys before the
--    account row, in one fixed order, and locks the teacher's class proposals (pending ones too) FOR UPDATE by id:
--    profile -> certificates (key, then the certificate rows by id: finish/delete take no key) -> portraits -> quota (mcy.live-quota:<teacher>)
--    -> notifications key (mcy_notify:<teacher>, LC1a materialise) -> proposal rows (by id) -> teacher lock -> ...
--    R3 round 3: certificate rows and the notifications key added; a deadlock_detected (40P01) in steps 2-5 is caught with the other
--    blockers and answered {ok:false, error:'teacher_busy'} (request stays executing, last_error_code teacher_busy) for a retry.
--    Round 5 (Owner 10/12, replaces the round 2 choice): a PENDING proposal IS a blocker (pending_proposals in mcy_td_counts). The
--    proposal rows stay locked before the step 1 recount, so a decision or withdraw racing the recount either committed before
--    (counted as it ended) or waits behind execute; a new proposal takes the mcy.live-quota key, which execute holds, so it cannot
--    appear between the lock and the recount. Approve locks the proposal rows too (after the cohort rows, before the teacher lock:
--    the same order as execute, minus the keys it does not take). A class opened in the meantime is seen by the step 1 counts.
--    The proposal rows are locked and counted through dynamic SQL only when the LC2 table exists, so this file stays independent of LC2.
--  * Round 5 (Owner 10/12, L4 "dọn"): step 2 also clears the teacher's UUID from the audit log in the same transaction: every
--    private.audit_events row whose metadata key teacher_id is the teacher (LC0 live.cohort_create/update, certificate, portrait and
--    certificate-public decisions) gets teacher_id = JSON null, and every row whose object_id is the teacher (profile submit/withdraw,
--    Owner profile decisions, internal notes) gets object_id = NULL; actor_id already goes NULL through its FK. audit_events has no
--    guard trigger, so no guard text and no md5 pin changes. LC1a reads metadata ->> 'teacher_id' with "is distinct from" and "= p_user":
--    a null reads as "no teacher", the change to or from another teacher is still seen (rehearsal test). The count goes into the step 2
--    audit row as 'redacted' (a number, no UUID). LC2 and LC1a write no teacher UUID into audit metadata (read in both files).
--  * Round 5 (Owner 10/12, L6 "đồng ý"): the intake trigger is INSERT-only by design; an Owner entitlement_update may renew a seat
--    in a class whose intake is closed. Accepted as is, no code.
--    PGlite has one connection: this order is reasoned and read in the text (rehearsal test), never proved by a concurrent run.
--  * R3 round 2 (N2): the two guard exceptions (cohort teacher_id, content version created_by) additionally require a transaction-local
--    marker (set_config 'mcy.teacher_deletion' = the request id) that only execute sets, immediately before the account delete. An
--    account removed any other way while its request is 'executing' (delete_my_account after the role ended) is refused by the guards.
--  * R3 round 2 (N3): a 42501 from a cascade is recorded as 'guard_refused' only when its message is a known guard name (listed in the
--    execute function); the name goes into the audit metadata key 'guard'. Any other 42501 is raised and rolls everything back.
--  * R3 round 2 (N4): the closer of a request is kept in its own column closed_by (decided_by stays the approver).
--  * Business conflicts are PT409, never 40001/40P01. Lock order of execute: request lock (mcy.teacher-deletion:<teacher>) -> request
--    row -> cohort rows (by id) -> profile, certificates (+rows), portraits, quota, notifications locks -> proposal rows (by id) -> teacher lock
--    -> consent lock -> display config -> item locks (sorted) -> invite hash locks (sorted) -> auth.users row -> rows.
--  * Switch: Edge env MCY_LIVE_TEACHER_DELETION_ENABLED (default off); the SQL has no switch of its own beyond the LC0 settings row.
do $guard$
declare
  v_drift text;
  v_fks text[];
  v_expected constant text[] := array['private.mcy_live_cohorts.teacher_id', 'public.editorial_ai_grants.approved_by',
    'public.editorial_publication_events.actor_id', 'public.editorial_review_events.reviewer_id', 'public.editorial_versions.author_id',
    'public.session_alternatives.approved_by', 'public.session_publication_events.actor_id', 'public.session_review_events.reviewer_id',
    'public.session_suitability_rules.reviewer_id', 'public.sessions.owner_teacher_id'];
begin
  if to_regclass('private.mcy_live_settings') is null or to_regclass('private.mcy_live_cohorts') is null
    or to_regclass('private.mcy_entitlements') is null or to_regclass('private.mcy_live_sessions') is null
    or to_regclass('private.mcy_content_items') is null or to_regclass('private.mcy_content_versions') is null
    or to_regclass('private.mcy_content_events') is null or to_regclass('private.mcy_content_visibility') is null
    or to_regclass('private.mcy_display_config') is null or to_regclass('private.mcy_display_events') is null
    or to_regclass('private.mcy_content_shares') is null or to_regclass('private.mcy_content_share_events') is null
    or to_regclass('private.audit_events') is null or to_regclass('private.role_assignments') is null
    or to_regclass('private.workspace_invites') is null or to_regclass('public.teachers') is null
    or to_regclass('private.mcy_teacher_certificates') is null then
    raise exception 'teacher deletion: prerequisites missing (20261203141401_entitlements_and_cohorts.sql must be applied first)' using errcode = '55000';
  end if;
  -- A second run is refused first: the patched cohort guard below would otherwise show up as drift.
  if to_regclass('private.mcy_teacher_deletion_requests') is not null or exists (select 1 from information_schema.columns c
      where c.table_schema = 'private' and c.table_name = 'mcy_live_cohorts' and c.column_name = 'intake_open') then
    raise exception 'teacher deletion: already applied' using errcode = '55000';
  end if;
  -- The Owner transfer writes content events of kind 'transfer' (widened by 20261129152639); refuse if that CHECK is not there.
  if not exists (select 1 from pg_catalog.pg_constraint c where c.conrelid = 'private.mcy_content_events'::regclass and c.contype = 'c'
      and pg_catalog.pg_get_constraintdef(c.oid) like '%''transfer''%') then
    raise exception 'teacher deletion: private.mcy_content_events does not allow kind transfer' using errcode = '55000';
  end if;
  -- Drift guard: md5 of pg_get_functiondef of every applied function this migration calls or patches, as replayed by the
  -- rehearsal (the first ten equal the values LC1a and LC2 check). A changed or missing body stops the apply.
  select pg_catalog.string_agg(d.fn, ', ') into v_drift
  from (values
    ('private.mcy_live_actor(uuid)', 'c78f8ebf29d845ae7c5967925fea2c0c'),
    ('private.mcy_live_require_owner(uuid)', '2de48e46f493117e0ff075c9e2d82852'),
    ('private.mcy_live_is_owner(uuid)', '2b03840911448f2537e5c4d1b5d02346'),
    ('private.mcy_live_is_teacher(uuid)', '300e87f4c329252b49668023b67c6efa'),
    ('private.mcy_live_audit(uuid,text,text,uuid,text,jsonb)', '729f1caee0ace2543388356d5b288c64'),
    ('private.mcy_live_recent(uuid,text[])', '39c36f31ceaecc3aafe2cd544d421d3a'),
    ('private.mcy_live_no_truncate()', '36d7370b442e101e13cd916bceb0d79f'),
    ('private.mcy_live_cohort_json(private.mcy_live_cohorts)', 'e8754f8cedca60cb6b956521b25063db'),
    ('private.mcy_live_teacher_lock(uuid)', 'd6c73214610f9c5f46419253b03bf0ff'),
    ('private.mcy_content_is_teacher(uuid)', '54a07461dcd369177c5c72268b02e67a'),
    -- patched below
    ('private.mcy_live_cohorts_guard()', 'eca8647d47908097cebc9a10f0469f34'),
    ('private.mcy_content_versions_guard()', '177ab7ef17f1b5f7ae66d825178d9424'),
    -- relied on, not changed: the grant reads the cohort row FOR UPDATE before it inserts, and delete_my_account stays as it is
    ('public.mcy_owner_entitlement_grant(uuid,uuid,text,text,text,timestamptz,text,timestamptz,text,text,text)', '04ba39a5524ea18e43de2e5b3135a7b3'),
    ('public.delete_my_account(text)', '76a3d6f8607444fbcc7c83b11ae0a021')
  ) d(fn, h)
  where pg_catalog.to_regprocedure(d.fn) is null
    or pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure(d.fn))) is distinct from d.h;
  if v_drift is not null then
    raise exception 'teacher deletion: drift in %', v_drift using errcode = '55000';
  end if;
  -- Every foreign key that points at auth.users, public.teachers or public.profiles with ON DELETE RESTRICT: exactly the nine legacy
  -- ones counted by the checklist plus the cohort FK this file replaces. A new restrict reference must be added to the checklist first.
  select pg_catalog.array_agg(x.k) into v_fks from (
    select n.nspname || '.' || cl.relname || '.' || a.attname as k
    from pg_catalog.pg_constraint c
    join pg_catalog.pg_class cl on cl.oid = c.conrelid join pg_catalog.pg_namespace n on n.oid = cl.relnamespace
    join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.contype = 'f' and c.confdeltype = 'r'
      and c.confrelid in ('auth.users'::regclass, 'public.teachers'::regclass, 'public.profiles'::regclass)) x;
  if v_fks is null or not (v_fks <@ v_expected and v_expected <@ v_fks) then
    raise exception 'teacher deletion: the set of ON DELETE RESTRICT references to the teacher changed (%)', v_fks using errcode = '55000';
  end if;
end $guard$;

-- 1. The cohort teacher may disappear only for an ended class.
alter table private.mcy_live_cohorts alter column teacher_id drop not null;
do $fk$
declare v_name text;
begin
  select c.conname into v_name from pg_catalog.pg_constraint c
  where c.conrelid = 'private.mcy_live_cohorts'::regclass and c.contype = 'f' and c.confrelid = 'auth.users'::regclass
    and c.conkey = array[(select a.attnum from pg_catalog.pg_attribute a where a.attrelid = 'private.mcy_live_cohorts'::regclass and a.attname = 'teacher_id')]
    and c.confdeltype = 'r';
  if v_name is null then raise exception 'teacher deletion: the cohort teacher foreign key was not found' using errcode = '55000'; end if;
  execute pg_catalog.format('alter table private.mcy_live_cohorts drop constraint %I', v_name);
end $fk$;
alter table private.mcy_live_cohorts add constraint mcy_live_cohorts_teacher_id_fkey
  foreign key (teacher_id) references auth.users(id) on delete set null;
alter table private.mcy_live_cohorts add constraint mcy_live_cohorts_open_needs_teacher
  check (teacher_id is not null or status in ('finished', 'cancelled'));
-- A teacher closes new enrolments of their own class before the account goes (new enrolments only, see the trigger below).
alter table private.mcy_live_cohorts add column intake_open boolean not null default true;

-- 2. Requests.
create table private.mcy_teacher_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  request_code text not null unique check (request_code ~ '^XOA-[0-9A-F]{6}$'),
  -- No foreign key on purpose: set to NULL when the account is gone (and on the teacher's other requests).
  teacher_id uuid,
  status text not null default 'submitted' check (status in ('submitted', 'executing', 'done', 'withdrawn', 'refused')),
  refuse_reason_code text check (refuse_reason_code is null or refuse_reason_code in
    ('identity_unclear', 'not_requested_by_teacher', 'open_dispute', 'duplicate', 'other')),
  -- The Owner's optional note lives on this row only (never in the audit log, never returned to the teacher) and is cleared with the account.
  refuse_note text check (refuse_note is null or char_length(refuse_note) between 1 and 300),
  submitted_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users(id) on delete set null,
  -- R3 N4: who closed the request (withdrew, refused or executed it); decided_by stays the person who approved it.
  closed_by uuid references auth.users(id) on delete set null,
  executed_step smallint not null default 0 check (executed_step between 0 and 6),
  last_error_code text check (last_error_code is null or last_error_code ~ '^[a-z_]{1,60}$'),
  revision integer not null default 1 check (revision >= 1),
  counts_at_approval jsonb check (counts_at_approval is null or jsonb_typeof(counts_at_approval) = 'object'),
  constraint mcy_teacher_deletion_refused check ((status = 'refused') = (refuse_reason_code is not null)),
  constraint mcy_teacher_deletion_teacher check (teacher_id is not null or status in ('done', 'withdrawn', 'refused')),
  constraint mcy_teacher_deletion_decided check ((status = 'submitted') = (decided_at is null))
);
create unique index mcy_teacher_deletion_one_open on private.mcy_teacher_deletion_requests (teacher_id) where status in ('submitted', 'executing');
create index mcy_teacher_deletion_status_idx on private.mcy_teacher_deletion_requests (status, submitted_at desc);
alter table private.mcy_teacher_deletion_requests enable row level security;
revoke all on table private.mcy_teacher_deletion_requests from public, anon, authenticated, service_role;

-- Identity and history do not change in place; a closed request stays closed (only the teacher reference and the note may be cleared).
create function private.mcy_teacher_deletion_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception using errcode = '42501', message = 'deletion_request_change_not_allowed'; end if;
  if new.id <> old.id or new.request_code <> old.request_code or new.submitted_at <> old.submitted_at
    or (new.teacher_id is distinct from old.teacher_id and not (new.teacher_id is null and old.teacher_id is not null))
    or (old.decided_by is not null and new.decided_by is distinct from old.decided_by and new.decided_by is not null)
    or (old.closed_by is not null and new.closed_by is distinct from old.closed_by and new.closed_by is not null)
    or not (old.status = new.status or (old.status = 'submitted' and new.status in ('executing', 'withdrawn', 'refused'))
      or (old.status = 'executing' and new.status in ('done', 'withdrawn', 'refused')))
    or (old.status in ('done', 'withdrawn', 'refused') and (new.status, new.refuse_reason_code, new.decided_at, new.counts_at_approval,
        new.revision, new.executed_step, new.last_error_code)
      is distinct from (old.status, old.refuse_reason_code, old.decided_at, old.counts_at_approval, old.revision, old.executed_step, old.last_error_code)) then
    raise exception using errcode = '42501', message = 'deletion_request_change_not_allowed';
  end if;
  return new;
end $$;
create trigger mcy_teacher_deletion_guard before update or delete on private.mcy_teacher_deletion_requests
  for each row execute function private.mcy_teacher_deletion_guard();
create trigger mcy_teacher_deletion_no_truncate before truncate on private.mcy_teacher_deletion_requests
  for each statement execute function private.mcy_live_no_truncate();

-- 3. Patch of the LC0 cohort guard (drift guarded above): the only new allowance is teacher_id old -> NULL of a closed cohort while
-- the account is already gone, its request is executing AND execute set its marker in this transaction (R3 N2). Everything else is the LC0 text.
create or replace function private.mcy_live_cohorts_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception using errcode = '42501', message = 'cohort_change_not_allowed'; end if;
  if new.id <> old.id or new.kind <> old.kind or new.created_at <> old.created_at
    or (new.created_by is distinct from old.created_by and new.created_by is not null)
    or (old.status in ('finished', 'cancelled') and (new.status, new.max_learners, new.title, new.paid_sessions,
        new.auto_max_days, new.revision)
        is distinct from (old.status, old.max_learners, old.title, old.paid_sessions, old.auto_max_days, old.revision))
    or (old.status in ('finished', 'cancelled') and new.teacher_id is distinct from old.teacher_id
        and not (new.teacher_id is null and old.teacher_id is not null
          and not exists (select 1 from auth.users u where u.id = old.teacher_id)
          and exists (select 1 from private.mcy_teacher_deletion_requests r where r.teacher_id = old.teacher_id and r.status = 'executing'
            and r.id::text = pg_catalog.current_setting('mcy.teacher_deletion', true)))) then
    raise exception using errcode = '42501', message = 'cohort_change_not_allowed';
  end if;
  return new;
end $$;

-- 3b. Patch of the content-versions guard (drift guarded above; R3 H1): the only new allowance is created_by old -> NULL while the
-- account is already gone, its request is executing and execute set its marker in this transaction (the RI action of the account delete
-- run by execute only; R3 N2). Everything else is the original text.
create or replace function private.mcy_content_versions_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception using errcode = '42501', message = 'content_versions_are_immutable'; end if;
  if new.item_id is distinct from old.item_id or new.seq is distinct from old.seq or new.content_hash is distinct from old.content_hash
    or new.title is distinct from old.title or new.payload is distinct from old.payload or new.origin is distinct from old.origin
    or (new.created_by is distinct from old.created_by
        and not (new.created_by is null and old.created_by is not null
          and not exists (select 1 from auth.users u where u.id = old.created_by)
          and exists (select 1 from private.mcy_teacher_deletion_requests r where r.teacher_id = old.created_by and r.status = 'executing'
            and r.id::text = pg_catalog.current_setting('mcy.teacher_deletion', true))))
    or new.created_at is distinct from old.created_at
    or not (old.status = new.status or (old.status = 'draft' and new.status = 'submitted')) then
    raise exception using errcode = '42501', message = 'content_versions_are_immutable';
  end if;
  return new;
end $$;

-- 4. New enrolments of a class whose intake the teacher closed are refused here (the LC0 grant locks the cohort row first, so a
-- close and a grant serialize; this trigger re-reads the committed flag).
create function private.mcy_live_intake_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.cohort_id is not null and exists (select 1 from private.mcy_live_cohorts c where c.id = new.cohort_id and not c.intake_open) then
    raise exception using errcode = 'PT409', message = 'cohort_intake_closed';
  end if;
  return new;
end $$;
create trigger mcy_entitlements_intake_guard before insert on private.mcy_entitlements
  for each row execute function private.mcy_live_intake_guard();

-- 5. Private helpers.
create function private.mcy_td_teacher(p_actor uuid) returns void language plpgsql stable set search_path = '' as $$
begin
  if private.mcy_live_actor(p_actor) <> 'teacher' then
    raise exception using errcode = '42501', message = 'teacher_required';
  end if;
end $$;
create function private.mcy_td_lock(p_teacher uuid) returns void language sql set search_path = '' as $$
  select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.teacher-deletion:' || p_teacher::text, 0))
$$;
-- Per-actor 24 hour limit counted from the audit log under the same per-actor lock LC0 uses (QC G-2).
create function private.mcy_td_quota(p_actor uuid, p_actions text[], p_limit integer) returns void language plpgsql set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.live-quota:' || p_actor::text, 0));
  if private.mcy_live_recent(p_actor, p_actions) >= p_limit then
    raise exception using errcode = 'PT429', message = 'deletion_limit_reached';
  end if;
end $$;
-- Live counts for one teacher. blockers = waiting or running classes (any status but finished|cancelled) + pending class proposals
-- (LC2, read only when its table exists) + rows of the legacy restrict tables; everything else is information.
create function private.mcy_td_counts(p_teacher uuid) returns jsonb language plpgsql stable set search_path = '' as $$
declare
  v_legacy jsonb;
  v_total integer;
  v_open integer;
  v_pending integer := 0;
begin
  v_legacy := jsonb_build_object(
    'editorial_ai_grants', (select count(*) from public.editorial_ai_grants x where x.approved_by = p_teacher),
    'editorial_publication_events', (select count(*) from public.editorial_publication_events x where x.actor_id = p_teacher),
    'editorial_review_events', (select count(*) from public.editorial_review_events x where x.reviewer_id = p_teacher),
    'editorial_versions', (select count(*) from public.editorial_versions x where x.author_id = p_teacher),
    'session_alternatives', (select count(*) from public.session_alternatives x where x.approved_by = p_teacher),
    'session_publication_events', (select count(*) from public.session_publication_events x where x.actor_id = p_teacher),
    'session_review_events', (select count(*) from public.session_review_events x where x.reviewer_id = p_teacher),
    'session_suitability_rules', (select count(*) from public.session_suitability_rules x where x.reviewer_id = p_teacher),
    'sessions', (select count(*) from public.sessions x where x.owner_teacher_id = p_teacher));
  select pg_catalog.sum(v.value::integer)::integer into v_total from jsonb_each_text(v_legacy) v;
  select count(*)::integer into v_open from private.mcy_live_cohorts c where c.teacher_id = p_teacher and c.status not in ('finished', 'cancelled');
  if pg_catalog.to_regclass('private.mcy_live_cohort_proposals') is not null then
    execute 'select count(*)::integer from private.mcy_live_cohort_proposals p where p.teacher_id = $1 and p.status = ''pending'''
      into v_pending using p_teacher;
  end if;
  return jsonb_build_object(
    'open_cohorts', v_open,
    'pending_proposals', v_pending,
    'open_cohort_learners', (select count(distinct e.user_id)::integer from private.mcy_entitlements e
      join private.mcy_live_cohorts c on c.id = e.cohort_id
      where c.teacher_id = p_teacher and c.status not in ('finished', 'cancelled') and e.status = 'active'
        and (e.valid_until is null or e.valid_until > pg_catalog.now())),
    'cancelled_cohorts', (select count(*)::integer from private.mcy_live_cohorts c where c.teacher_id = p_teacher and c.status = 'cancelled'),
    'cancelled_learners', (select count(distinct e.user_id)::integer from private.mcy_entitlements e
      join private.mcy_live_cohorts c on c.id = e.cohort_id
      where c.teacher_id = p_teacher and c.status = 'cancelled' and e.status = 'active'
        and (e.valid_until is null or e.valid_until > pg_catalog.now())),
    'finished_cohorts', (select count(*)::integer from private.mcy_live_cohorts c where c.teacher_id = p_teacher and c.status = 'finished'),
    'legacy', v_legacy,
    'legacy_total', coalesce(v_total, 0),
    'blockers', v_open + v_pending + coalesce(v_total, 0),
    'items', (select count(*)::integer from private.mcy_content_items i where i.author_kind = 'teacher' and i.author_id = p_teacher),
    'visible_items', (select count(distinct i.item_id)::integer from private.mcy_content_items i
      join private.mcy_content_visibility v on v.item_id = i.item_id and v.visible
      where i.author_kind = 'teacher' and i.author_id = p_teacher));
end $$;
create function private.mcy_td_request_json(r private.mcy_teacher_deletion_requests, p_owner boolean) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'request_code', r.request_code, 'status', r.status, 'submitted_at', r.submitted_at,
    'decided_at', r.decided_at, 'executed_step', r.executed_step, 'revision', r.revision,
    'refuse_reason_code', r.refuse_reason_code)
    -- R3 round 4 (L1): the internal failure code (blockers_remain, guard_refused, teacher_busy) is for the Owner only; the teacher view has no such key.
    || case when p_owner then jsonb_build_object('last_error_code', r.last_error_code,
      'teacher_name', (select t.public_name from public.teachers t where t.user_id = r.teacher_id),
      'refuse_note', r.refuse_note, 'counts_at_approval', r.counts_at_approval) else '{}'::jsonb end
$$;
-- Hide every visible version of the given items and drop them from the Editor's choice slots, as mcy_content_set_visibility does for
-- one item (display events keep the actor). The caller holds the display-config lock and the item locks.
create function private.mcy_td_hide_items(p_actor uuid, p_ids text[]) returns integer language plpgsql set search_path = '' as $$
declare v_items integer;
begin
  with changed as (
    update private.mcy_content_visibility v set visible = false, updated_by = p_actor, updated_at = pg_catalog.clock_timestamp()
    where v.item_id = any (p_ids) and v.visible returning v.item_id, v.content_hash),
  ev as (
    insert into private.mcy_display_events (actor_id, kind, subject, before_value, after_value)
    select p_actor, 'visibility', c.item_id || '#' || coalesce((select x.seq::text from private.mcy_content_versions x
      where x.item_id = c.item_id and x.content_hash = c.content_hash order by x.seq desc limit 1), '0'), to_jsonb(true), to_jsonb(false)
    from changed c returning 1)
  select count(distinct c.item_id)::integer into v_items from changed c;
  update private.mcy_display_config d set config = jsonb_set(d.config, '{editors_choice}',
      coalesce((select jsonb_agg(e) from jsonb_array_elements(d.config -> 'editors_choice') e where not ((e #>> '{}') = any (p_ids))), '[]'::jsonb)),
    version_no = d.version_no + 1, updated_by = p_actor, updated_at = pg_catalog.clock_timestamp()
  where d.singleton and exists (select 1 from jsonb_array_elements_text(d.config -> 'editors_choice') x where x = any (p_ids));
  return v_items;
end $$;

-- 6. Teacher RPCs.
create function public.mcy_teacher_deletion_request_submit(p_actor uuid, p_confirmation text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r private.mcy_teacher_deletion_requests;
  v_try integer := 0;
begin
  perform private.mcy_td_teacher(p_actor);
  if p_confirmation is distinct from 'REQUEST_ACCOUNT_DELETION' then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  perform private.mcy_td_lock(p_actor);
  perform private.mcy_td_teacher(p_actor);
  select * into r from private.mcy_teacher_deletion_requests where teacher_id = p_actor and status in ('submitted', 'executing');
  if found then
    return jsonb_build_object('ok', true, 'replayed', true, 'request', private.mcy_td_request_json(r, false));
  end if;
  perform private.mcy_td_quota(p_actor, array['teacher_deletion.submit', 'teacher_deletion.withdraw', 'teacher_deletion.content_hide',
    'teacher_deletion.stop_intake'], 20);
  loop
    begin
      insert into private.mcy_teacher_deletion_requests (request_code, teacher_id)
      values ('XOA-' || pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(gen_random_uuid()::text, '-', ''), 1, 6)), p_actor)
      returning * into r;
      exit;
    exception when unique_violation then
      v_try := v_try + 1;
      if v_try >= 5 then raise exception using errcode = 'PT409', message = 'request_code_unavailable'; end if;
    end;
  end loop;
  perform private.mcy_live_audit(p_actor, 'teacher_deletion.submit', 'mcy_teacher_deletion_requests', r.id, null,
    jsonb_build_object('request_id', r.id));
  return jsonb_build_object('ok', true, 'request', private.mcy_td_request_json(r, false));
end $$;

create function public.mcy_teacher_deletion_request_withdraw(p_actor uuid, p_request_id uuid, p_expected_revision integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r private.mcy_teacher_deletion_requests;
begin
  perform private.mcy_td_teacher(p_actor);
  if p_request_id is null or p_expected_revision is null then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  perform private.mcy_td_lock(p_actor);
  perform private.mcy_td_teacher(p_actor);
  -- A request that is not the caller's answers like an unknown one.
  select * into r from private.mcy_teacher_deletion_requests where id = p_request_id and teacher_id = p_actor for update;
  if not found then raise exception using errcode = '42501', message = 'deletion_access_required'; end if;
  if r.status = 'withdrawn' then
    return jsonb_build_object('ok', true, 'replayed', true, 'request', private.mcy_td_request_json(r, false));
  end if;
  -- R3 M1: an approved request that has not been executed yet (status 'executing') may still be withdrawn by the teacher.
  if r.status not in ('submitted', 'executing') then raise exception using errcode = 'PT409', message = 'request_not_open'; end if;
  if r.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
  perform private.mcy_td_quota(p_actor, array['teacher_deletion.submit', 'teacher_deletion.withdraw', 'teacher_deletion.content_hide',
    'teacher_deletion.stop_intake'], 20);
  update private.mcy_teacher_deletion_requests set status = 'withdrawn', decided_at = pg_catalog.now(), decided_by = coalesce(decided_by, p_actor),
    closed_by = p_actor, revision = revision + 1 where id = r.id returning * into r;
  perform private.mcy_live_audit(p_actor, 'teacher_deletion.withdraw', 'mcy_teacher_deletion_requests', r.id, null,
    jsonb_build_object('request_id', r.id));
  return jsonb_build_object('ok', true, 'request', private.mcy_td_request_json(r, false));
end $$;

-- The teacher's own latest request, own classes (counts only, no learner), own content counts and what still blocks the deletion
-- (round 5: waiting or running classes, pending class proposals, other rows; numbers only) so a screen can say "hoàn thành lớp trước khi xóa".
create function public.mcy_teacher_deletion_request_read(p_actor uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r private.mcy_teacher_deletion_requests;
  v_counts jsonb;
begin
  perform private.mcy_td_teacher(p_actor);
  select * into r from private.mcy_teacher_deletion_requests where teacher_id = p_actor order by submitted_at desc, id limit 1;
  v_counts := private.mcy_td_counts(p_actor);
  return jsonb_build_object('ok', true,
    'blockers', jsonb_build_object('open_cohorts', (v_counts ->> 'open_cohorts')::integer,
      'pending_proposals', (v_counts ->> 'pending_proposals')::integer, 'other', (v_counts ->> 'legacy_total')::integer,
      'total', (v_counts ->> 'blockers')::integer),
    'request', case when r.id is null then null else private.mcy_td_request_json(r, false) end,
    'cohorts', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'kind', x.kind, 'status', x.status,
        'intake_open', x.intake_open, 'revision', x.revision,
        'learners', (select count(distinct e.user_id)::integer from private.mcy_entitlements e where e.cohort_id = x.id and e.status = 'active'
          and (e.valid_until is null or e.valid_until > pg_catalog.now()))) order by x.created_at desc, x.id)
      from (select c.* from private.mcy_live_cohorts c where c.teacher_id = p_actor order by c.created_at desc, c.id limit 100) x), '[]'::jsonb),
    'items', (select count(*)::integer from private.mcy_content_items i where i.author_kind = 'teacher' and i.author_id = p_actor),
    'visible_items', (select count(distinct i.item_id)::integer from private.mcy_content_items i
      join private.mcy_content_visibility v on v.item_id = i.item_id and v.visible where i.author_kind = 'teacher' and i.author_id = p_actor));
end $$;

-- The teacher hides their own content (not self-reversible: showing again goes through the Owner). Needs a submitted request.
create function public.mcy_teacher_content_hide(p_actor uuid, p_item_ids text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_ids text[];
  v_id text;
  v_hidden integer;
begin
  perform private.mcy_td_teacher(p_actor);
  if p_item_ids is null or pg_catalog.cardinality(p_item_ids) not between 1 and 100
    or exists (select 1 from pg_catalog.unnest(p_item_ids) x where x is null or x !~ '^[a-z0-9_-]{1,80}$')
    or (select count(distinct x) from pg_catalog.unnest(p_item_ids) x) <> pg_catalog.cardinality(p_item_ids) then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  select pg_catalog.array_agg(x order by x) into v_ids from pg_catalog.unnest(p_item_ids) x;
  perform private.mcy_td_quota(p_actor, array['teacher_deletion.submit', 'teacher_deletion.withdraw', 'teacher_deletion.content_hide',
    'teacher_deletion.stop_intake'], 20);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-display-config', 0));
  foreach v_id in array v_ids loop
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-content-item:' || v_id, 0));
  end loop;
  perform private.mcy_td_teacher(p_actor);
  if not exists (select 1 from private.mcy_teacher_deletion_requests r where r.teacher_id = p_actor and r.status = 'submitted') then
    raise exception using errcode = 'PT409', message = 'no_open_request';
  end if;
  -- A foreign or unknown item gives the same answer (nothing about other authors is disclosed).
  if (select count(*) from private.mcy_content_items i where i.item_id = any (v_ids) and i.author_kind = 'teacher' and i.author_id = p_actor)
    <> pg_catalog.cardinality(v_ids) then
    raise exception using errcode = '42501', message = 'content_access_required';
  end if;
  v_hidden := private.mcy_td_hide_items(p_actor, v_ids);
  perform private.mcy_live_audit(p_actor, 'teacher_deletion.content_hide', 'mcy_content_items', null, null,
    jsonb_build_object('requested', pg_catalog.cardinality(v_ids), 'hidden', v_hidden));
  return jsonb_build_object('ok', true, 'hidden', v_hidden, 'already_hidden', pg_catalog.cardinality(v_ids) - v_hidden);
end $$;

-- The teacher stops new enrolments of their own running class (needs a submitted request). Existing learners are not touched.
create function public.mcy_teacher_live_cohort_stop_intake(p_actor uuid, p_cohort_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c private.mcy_live_cohorts;
begin
  perform private.mcy_td_teacher(p_actor);
  if p_cohort_id is null then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  perform private.mcy_td_quota(p_actor, array['teacher_deletion.submit', 'teacher_deletion.withdraw', 'teacher_deletion.content_hide',
    'teacher_deletion.stop_intake'], 20);
  select * into c from private.mcy_live_cohorts where id = p_cohort_id and teacher_id = p_actor for update;
  if not found then raise exception using errcode = '42501', message = 'cohort_access_required'; end if;
  perform private.mcy_td_teacher(p_actor);
  if not exists (select 1 from private.mcy_teacher_deletion_requests r where r.teacher_id = p_actor and r.status = 'submitted') then
    raise exception using errcode = 'PT409', message = 'no_open_request';
  end if;
  if c.status in ('finished', 'cancelled') then raise exception using errcode = 'PT409', message = 'cohort_closed'; end if;
  if not c.intake_open then
    return jsonb_build_object('ok', true, 'replayed', true, 'cohort_id', c.id, 'intake_open', false, 'revision', c.revision);
  end if;
  update private.mcy_live_cohorts set intake_open = false, revision = revision + 1, updated_at = pg_catalog.now() where id = c.id returning * into c;
  perform private.mcy_live_audit(p_actor, 'teacher_deletion.stop_intake', 'mcy_live_cohorts', c.id, null, jsonb_build_object('cohort_id', c.id));
  return jsonb_build_object('ok', true, 'cohort_id', c.id, 'intake_open', false, 'revision', c.revision);
end $$;

-- 7. Owner RPCs.
create function public.mcy_owner_teacher_deletion_queue_read(p_actor uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.mcy_live_require_owner(p_actor);
  return jsonb_build_object('ok', true, 'requests', coalesce((select jsonb_agg(private.mcy_td_request_json(x.rec, true)
    order by x.open_first desc, x.submitted_at desc, x.id)
    from (select q as rec, q.id, q.submitted_at, (q.status in ('submitted', 'executing')) as open_first
      from private.mcy_teacher_deletion_requests q order by (q.status in ('submitted', 'executing')) desc, q.submitted_at desc, q.id limit 100) x),
    '[]'::jsonb));
end $$;

create function public.mcy_owner_teacher_deletion_checklist(p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r private.mcy_teacher_deletion_requests;
  v_counts jsonb;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_request_id is null then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  select * into r from private.mcy_teacher_deletion_requests where id = p_request_id;
  if not found then raise exception using errcode = '22023', message = 'request_not_found'; end if;
  if r.teacher_id is not null then v_counts := private.mcy_td_counts(r.teacher_id); end if;
  return jsonb_build_object('ok', true, 'request', private.mcy_td_request_json(r, true), 'counts', v_counts,
    'blocked', coalesce((v_counts ->> 'blockers')::integer > 0, false),
    'needs_learners_notified', coalesce((v_counts ->> 'cancelled_learners')::integer > 0, false));
end $$;

create function public.mcy_owner_teacher_deletion_refuse(p_actor uuid, p_request_id uuid, p_reason_code text, p_note text, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r private.mcy_teacher_deletion_requests;
  v_note text := nullif(pg_catalog.btrim(p_note), '');
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_request_id is null or p_expected_revision is null
    or coalesce(p_reason_code, '') not in ('identity_unclear', 'not_requested_by_teacher', 'open_dispute', 'duplicate', 'other')
    or (v_note is not null and char_length(v_note) > 300) then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  select * into r from private.mcy_teacher_deletion_requests where id = p_request_id;
  if not found then raise exception using errcode = '22023', message = 'request_not_found'; end if;
  if r.teacher_id is not null then perform private.mcy_td_lock(r.teacher_id); end if;
  select * into r from private.mcy_teacher_deletion_requests where id = p_request_id for update;
  perform private.mcy_live_require_owner(p_actor);
  if r.status = 'refused' and r.refuse_reason_code = p_reason_code then
    return jsonb_build_object('ok', true, 'replayed', true, 'request', private.mcy_td_request_json(r, true));
  end if;
  -- R3 M1: the Owner may also refuse an approved request that failed or has not run yet (status 'executing'), while the account exists.
  if r.status not in ('submitted', 'executing')
    or (r.status = 'executing' and not exists (select 1 from auth.users u where u.id = r.teacher_id)) then
    raise exception using errcode = 'PT409', message = 'request_not_open';
  end if;
  if r.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
  perform private.mcy_td_quota(p_actor, array['teacher_deletion.refuse', 'teacher_deletion.approve', 'content.transfer_owner',
    'live.cohort_intake_set'], 100);
  update private.mcy_teacher_deletion_requests set status = 'refused', refuse_reason_code = p_reason_code, refuse_note = v_note,
    decided_at = pg_catalog.now(), decided_by = coalesce(decided_by, p_actor), closed_by = p_actor, revision = revision + 1
    where id = r.id returning * into r;
  perform private.mcy_live_audit(p_actor, 'teacher_deletion.refuse', 'mcy_teacher_deletion_requests', r.id, p_reason_code,
    jsonb_build_object('request_id', r.id));
  return jsonb_build_object('ok', true, 'request', private.mcy_td_request_json(r, true));
end $$;

-- Approval moves the request to 'executing' only after the blockers are re-read under the cohort and teacher locks.
create function public.mcy_owner_teacher_deletion_approve(p_actor uuid, p_request_id uuid, p_typed_code text, p_learners_notified boolean,
  p_expected_revision integer) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r private.mcy_teacher_deletion_requests;
  v_counts jsonb;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_request_id is null or p_typed_code is null or p_learners_notified is null or p_expected_revision is null then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  select * into r from private.mcy_teacher_deletion_requests where id = p_request_id;
  if not found then raise exception using errcode = '22023', message = 'request_not_found'; end if;
  if r.teacher_id is not null then perform private.mcy_td_lock(r.teacher_id); end if;
  select * into r from private.mcy_teacher_deletion_requests where id = p_request_id for update;
  perform private.mcy_live_require_owner(p_actor);
  if p_typed_code is distinct from r.request_code then raise exception using errcode = '22023', message = 'code_mismatch'; end if;
  if r.status in ('executing', 'done') then
    return jsonb_build_object('ok', true, 'replayed', true, 'request', private.mcy_td_request_json(r, true));
  end if;
  if r.status <> 'submitted' then raise exception using errcode = 'PT409', message = 'request_not_open'; end if;
  if r.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
  -- The Owner is never the subject, and an Owner account is never deleted here.
  if r.teacher_id = p_actor or private.mcy_live_is_owner(r.teacher_id) then
    raise exception using errcode = '42501', message = 'owner_cannot_be_subject';
  end if;
  if not exists (select 1 from auth.users u where u.id = r.teacher_id) then raise exception using errcode = 'PT409', message = 'teacher_not_found'; end if;
  perform private.mcy_td_quota(p_actor, array['teacher_deletion.refuse', 'teacher_deletion.approve', 'content.transfer_owner',
    'live.cohort_intake_set'], 100);
  perform c.id from private.mcy_live_cohorts c where c.teacher_id = r.teacher_id order by c.id for update;
  -- Round 5: pending proposals block; lock the teacher's proposal rows in execute's order (after the cohort rows, before the teacher lock).
  if pg_catalog.to_regclass('private.mcy_live_cohort_proposals') is not null then
    execute 'select p.id from private.mcy_live_cohort_proposals p where p.teacher_id = $1 order by p.id for update' using r.teacher_id;
  end if;
  perform private.mcy_live_teacher_lock(r.teacher_id);
  v_counts := private.mcy_td_counts(r.teacher_id);
  if (v_counts ->> 'blockers')::integer > 0 then raise exception using errcode = 'PT409', message = 'blockers_remain'; end if;
  if (v_counts ->> 'cancelled_learners')::integer > 0 and not p_learners_notified then
    raise exception using errcode = 'PT409', message = 'learners_not_notified';
  end if;
  update private.mcy_teacher_deletion_requests set status = 'executing', decided_at = pg_catalog.now(), decided_by = p_actor,
    counts_at_approval = v_counts || jsonb_build_object('learners_notified', p_learners_notified), last_error_code = null,
    revision = revision + 1 where id = r.id returning * into r;
  perform private.mcy_live_audit(p_actor, 'teacher_deletion.approve', 'mcy_teacher_deletion_requests', r.id, null,
    jsonb_build_object('request_id', r.id, 'counts', r.counts_at_approval));
  return jsonb_build_object('ok', true, 'request', private.mcy_td_request_json(r, true));
end $$;

-- Execution: idempotent and resumable (a repeat on a finished request writes nothing). Steps 1-6 of the plan; steps 2-5 run in one
-- subtransaction so a blocker found by the database (foreign_key_violation, restrict_violation or check_violation) rolls the steps back together and is
-- recorded as 'blockers_remain' on the request, not raised, so the record survives.
create function public.mcy_owner_teacher_deletion_execute(p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r private.mcy_teacher_deletion_requests;
  v_teacher uuid;
  v_counts jsonb;
  v_ids text[];
  v_ids_now text[];
  v_id text;
  v_hashes text[];
  v_hashes_now text[];
  v_hash text;
  v_gone boolean;
  v_step integer := 1;
  v_hidden integer;
  v_redacted integer;
  v_err text;
  v_guard text;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_request_id is null then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  select * into r from private.mcy_teacher_deletion_requests where id = p_request_id;
  if not found then raise exception using errcode = '22023', message = 'request_not_found'; end if;
  if r.status = 'done' then
    return jsonb_build_object('ok', true, 'replayed', true, 'request', private.mcy_td_request_json(r, true));
  end if;
  if r.status <> 'executing' or r.teacher_id is null then raise exception using errcode = 'PT409', message = 'request_not_approved'; end if;
  v_teacher := r.teacher_id;
  perform private.mcy_td_lock(v_teacher);
  select * into r from private.mcy_teacher_deletion_requests where id = p_request_id for update;
  perform private.mcy_live_require_owner(p_actor);
  if r.status = 'done' then
    return jsonb_build_object('ok', true, 'replayed', true, 'request', private.mcy_td_request_json(r, true));
  end if;
  if r.status <> 'executing' then raise exception using errcode = 'PT409', message = 'request_not_approved'; end if;

  -- A repeat after the account is already gone (the delete committed, or the account was removed elsewhere) only finishes step 6.
  -- Items and invites of an account that went elsewhere carry no author any more, so they cannot be found from here (plan: L1).
  v_gone := not exists (select 1 from auth.users u where u.id = v_teacher);
  if not v_gone then
    perform c.id from private.mcy_live_cohorts c where c.teacher_id = v_teacher order by c.id for update;
    -- R3 N1: the teacher's own writes take their advisory key first and insert a row that points at the account after; the Owner's
    -- open-a-class decision locks the proposal row first. Take the same keys, then the proposal rows, before the account row (fixed
    -- order: profile, certificates, portraits, quota, proposal rows by id), so the cascade of step 5 never waits on such a writer.
    -- Round 5: pending proposals are blockers; holding these rows (and the quota key a new proposal needs) before the step 1 recount
    -- means a decision or withdraw racing the recount is counted as it ended, never half way.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-teacher-profile:' || v_teacher::text, 0));
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-teacher-certificates:' || v_teacher::text, 0));
    -- Certificate finish and delete take NO advisory key: they lock the certificate row, update it and write an audit row for the teacher.
    perform c.id from private.mcy_teacher_certificates c where c.teacher_id = v_teacher order by c.id for update;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-teacher-portraits:' || v_teacher::text, 0));
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.live-quota:' || v_teacher::text, 0));
    -- LC1a notifications materialise under this key (same text as private.mcy_notify_lock; no dependency on the LC1a file).
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy_notify:' || v_teacher::text, 0));
    if pg_catalog.to_regclass('private.mcy_live_cohort_proposals') is not null then
      execute 'select p.id from private.mcy_live_cohort_proposals p where p.teacher_id = $1 order by p.id for update' using v_teacher;
    end if;
    perform private.mcy_live_teacher_lock(v_teacher);
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.consent-events:' || v_teacher::text, 0));
    -- R3 M3: a content save takes the item lock first and a key share on the account row after; an invite accept takes the account row
    -- first. So every advisory lock this run needs goes BEFORE the account row lock, in one fixed order (display config, items by id,
    -- invite hashes sorted). The sets are read now and compared again under the row lock.
    select pg_catalog.array_agg(i.item_id order by i.item_id) into v_ids from private.mcy_content_items i
      where i.author_kind = 'teacher' and i.author_id = v_teacher;
    select pg_catalog.array_agg(h.email_hash order by h.email_hash) into v_hashes from
      (select distinct a.email_hash from private.workspace_invites a where a.accepted_by = v_teacher) h;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-display-config', 0));
    if v_ids is not null then
      foreach v_id in array v_ids loop
        perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-content-item:' || v_id, 0));
      end loop;
    end if;
    if v_hashes is not null then
      foreach v_hash in array v_hashes loop
        perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_hash, 0));
      end loop;
    end if;
    perform 1 from auth.users u where u.id = v_teacher for update;
    v_gone := not found;
    if not v_gone then
      -- R3 M2: the roles may have changed since the approval; the row lock keeps a new role assignment (it needs a key share) out.
      if v_teacher = p_actor or private.mcy_live_is_owner(v_teacher) then
        raise exception using errcode = '42501', message = 'owner_cannot_be_subject';
      end if;
      select pg_catalog.array_agg(i.item_id order by i.item_id) into v_ids_now from private.mcy_content_items i
        where i.author_kind = 'teacher' and i.author_id = v_teacher;
      select pg_catalog.array_agg(h.email_hash order by h.email_hash) into v_hashes_now from
        (select distinct a.email_hash from private.workspace_invites a where a.accepted_by = v_teacher) h;
      if v_ids_now is distinct from v_ids or v_hashes_now is distinct from v_hashes then
        raise exception using errcode = 'PT409', message = 'teacher_state_changed';
      end if;
    end if;
  end if;

  if not v_gone then
    -- Step 1: the blockers again, now under the locks.
    v_counts := private.mcy_td_counts(v_teacher);
    if (v_counts ->> 'blockers')::integer > 0 then
      update private.mcy_teacher_deletion_requests set last_error_code = 'blockers_remain', executed_step = 1 where id = r.id returning * into r;
      perform private.mcy_live_audit(p_actor, 'teacher_deletion.failed', 'mcy_teacher_deletion_requests', r.id, 'blockers_remain',
        jsonb_build_object('request_id', r.id, 'step', 1, 'counts', v_counts));
      return jsonb_build_object('ok', false, 'error', 'blockers_remain', 'request', private.mcy_td_request_json(r, true), 'counts', v_counts);
    end if;
    begin
      -- Step 2: what is still shown goes off (the teacher's own content stays stored, unattributed after the account is gone).
      v_step := 2;
      v_hidden := case when v_ids is null then 0 else private.mcy_td_hide_items(p_actor, v_ids) end;
      -- The transfer log keeps no reference to the deleted account.
      update private.mcy_content_events e set payload = jsonb_set(e.payload, '{from,author_id}', 'null'::jsonb)
        where e.kind = 'transfer' and e.payload #>> '{from,author_id}' = v_teacher::text;
      update private.mcy_content_events e set payload = jsonb_set(e.payload, '{to,author_id}', 'null'::jsonb)
        where e.kind = 'transfer' and e.payload #>> '{to,author_id}' = v_teacher::text;
      -- Round 5 (L4): the audit log keeps no UUID of the account either. A metadata teacher_id of this teacher becomes JSON null (the
      -- key stays, so LC1a reads "no teacher"); an object_id that is this teacher becomes NULL. No guard on audit_events.
      update private.audit_events a set
        metadata = case when a.metadata ->> 'teacher_id' = v_teacher::text then jsonb_set(a.metadata, '{teacher_id}', 'null'::jsonb) else a.metadata end,
        object_id = case when a.object_id = v_teacher then null else a.object_id end
        where a.metadata ->> 'teacher_id' = v_teacher::text or a.object_id = v_teacher;
      get diagnostics v_redacted = row_count;
      perform private.mcy_live_audit(p_actor, 'teacher_deletion.execute_step', 'mcy_teacher_deletion_requests', r.id, null,
        jsonb_build_object('request_id', r.id, 'step', 2, 'hidden', v_hidden, 'redacted', v_redacted));
      -- Step 3: invitations of the same person cannot be used again, and no invitation row keeps a hash of that email (accepted or
      -- still pending: both get a random hash of their own; the hash locks were taken above).
      v_step := 3;
      update private.workspace_invites i set
        expires_at = case when i.accepted_at is null and i.expires_at > pg_catalog.now() then pg_catalog.now() else i.expires_at end,
        email_hash = pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(gen_random_uuid()::text, 'utf8')), 'hex')
        where i.email_hash = any (v_hashes);
      perform private.mcy_live_audit(p_actor, 'teacher_deletion.execute_step', 'mcy_teacher_deletion_requests', r.id, null,
        jsonb_build_object('request_id', r.id, 'step', 3));
      -- Step 4: the staff role ends and the teacher profile goes inactive.
      v_step := 4;
      update private.role_assignments a set status = 'revoked', revoked_at = pg_catalog.now(), ends_at = case when a.starts_at > pg_catalog.now() then a.starts_at else pg_catalog.now() end
        where a.user_id = v_teacher and a.status = 'active';
      update public.teachers t set active = false where t.user_id = v_teacher and t.active;
      perform private.mcy_live_audit(p_actor, 'teacher_deletion.execute_step', 'mcy_teacher_deletion_requests', r.id, null,
        jsonb_build_object('request_id', r.id, 'step', 4));
      -- Step 5: the account (every learner-style row of the teacher cascades; ended classes lose their teacher reference).
      v_step := 5;
      -- R3 N2: the marker the two guard exceptions require; transaction-local, set only here, cleared right after the delete.
      perform pg_catalog.set_config('mcy.teacher_deletion', r.id::text, true);
      delete from auth.users where id = v_teacher;
      perform pg_catalog.set_config('mcy.teacher_deletion', '', true);
      perform private.mcy_live_audit(p_actor, 'teacher_deletion.execute_step', 'mcy_teacher_deletion_requests', r.id, null,
        jsonb_build_object('request_id', r.id, 'step', 5));
    exception when foreign_key_violation or restrict_violation or check_violation or insufficient_privilege or deadlock_detected then
      -- R3 L2: a database blocker (a reference, a check) is 'blockers_remain'; an append-only guard that refused a cascade (42501) is
      -- 'guard_refused'. Both roll steps 2-5 back and are recorded on the request instead of vanishing with the transaction.
      -- R3 N3: a 42501 is recorded only when it carries one of the known append-only/immutable guard names (the audit keeps the name);
      -- any other 42501 (a role or consent check, a new unknown guard) is raised so nothing is hidden behind a recorded result.
      v_guard := sqlerrm;
      if sqlstate = '42501' and v_guard <> all (array['content_versions_are_immutable', 'cohort_change_not_allowed', 'ai_ledger_append_only',
        'program_audit_append_only', 'contact_copy_audit_append_only', 'session_change_not_allowed', 'proposal_change_not_allowed',
        'profile_versions_are_immutable', 'portrait_change_not_allowed', 'notification_change_not_allowed', 'entitlement_change_not_allowed',
        'certificate_change_not_allowed', 'certificate_public_change_not_allowed', 'deletion_request_change_not_allowed']) then
        raise;
      end if;
      -- A deadlock (40P01) with a teacher write path nobody traced is never shown as 40P01 (INC-002): it is the retryable answer
      -- 'teacher_busy'. Only this subtransaction is rolled back; the request stays 'executing' and the Owner presses execute again.
      v_err := case when sqlstate = '42501' then 'guard_refused' when sqlstate = '40P01' then 'teacher_busy' else 'blockers_remain' end;
      update private.mcy_teacher_deletion_requests set last_error_code = v_err, executed_step = 1 where id = r.id returning * into r;
      perform private.mcy_live_audit(p_actor, 'teacher_deletion.failed', 'mcy_teacher_deletion_requests', r.id, v_err,
        case when v_err = 'guard_refused' then jsonb_build_object('request_id', r.id, 'step', v_step, 'guard', v_guard)
          else jsonb_build_object('request_id', r.id, 'step', v_step) end);
      return jsonb_build_object('ok', false, 'error', v_err, 'request', private.mcy_td_request_json(r, true));
    end;
  end if;

  -- Round 5 (L4): an account that went another way skipped step 2; its audit UUIDs are cleared here, the same way.
  if v_gone then
    update private.audit_events a set
      metadata = case when a.metadata ->> 'teacher_id' = v_teacher::text then jsonb_set(a.metadata, '{teacher_id}', 'null'::jsonb) else a.metadata end,
      object_id = case when a.object_id = v_teacher then null else a.object_id end
      where a.metadata ->> 'teacher_id' = v_teacher::text or a.object_id = v_teacher;
    get diagnostics v_redacted = row_count;
  end if;
  -- Step 6: only the request code, the timestamps and the counts stay. The teacher's other requests lose the reference and the note too.
  update private.mcy_teacher_deletion_requests set teacher_id = null, refuse_note = null where teacher_id = v_teacher and id <> r.id;
  update private.mcy_teacher_deletion_requests set status = 'done', teacher_id = null, refuse_note = null, executed_step = 6,
    closed_by = p_actor, last_error_code = null, revision = revision + 1 where id = r.id returning * into r;
  perform private.mcy_live_audit(p_actor, 'teacher_deletion.done', 'mcy_teacher_deletion_requests', r.id, null,
    jsonb_build_object('request_id', r.id, 'step', 6, 'counts', r.counts_at_approval)
      || case when v_gone then jsonb_build_object('redacted', v_redacted) else '{}'::jsonb end);
  return jsonb_build_object('ok', true, 'request', private.mcy_td_request_json(r, true));
end $$;

-- Owner moves teacher-authored content to MCY (p_to_teacher_id null) or to another active teacher. The content hash covers kind + title +
-- payload only, so every review decision and visibility switch keeps working; no review record is written. Items whose author is
-- already gone (author_id null) are accepted as a source too.
create function public.mcy_content_transfer_owner(p_actor_id uuid, p_item_ids text[], p_to_teacher_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  it private.mcy_content_items%rowtype;
  latest private.mcy_content_versions%rowtype;
  v_ids text[];
  v_id text;
  v_moved integer := 0;
  v_same integer := 0;
  v_closed integer := 0;
  n integer;
  v_moved_ids text[] := '{}';
begin
  perform private.mcy_live_require_owner(p_actor_id);
  if p_item_ids is null or pg_catalog.cardinality(p_item_ids) not between 1 and 100
    or exists (select 1 from pg_catalog.unnest(p_item_ids) x where x is null or x !~ '^[a-z0-9_-]{1,80}$')
    or (select count(distinct x) from pg_catalog.unnest(p_item_ids) x) <> pg_catalog.cardinality(p_item_ids)
    or p_to_teacher_id = p_actor_id then
    raise exception using errcode = '22023', message = 'invalid_transfer';
  end if;
  select pg_catalog.array_agg(x order by x) into v_ids from pg_catalog.unnest(p_item_ids) x;
  perform private.mcy_td_quota(p_actor_id, array['teacher_deletion.refuse', 'teacher_deletion.approve', 'content.transfer_owner',
    'live.cohort_intake_set'], 100);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-content-actor:' || p_actor_id::text, 0));
  -- Sorted, as mcy_content_transfer_to_teacher does, so two overlapping transfers cannot deadlock.
  foreach v_id in array v_ids loop
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-content-item:' || v_id, 0));
  end loop;
  perform private.mcy_live_require_owner(p_actor_id);
  if p_to_teacher_id is not null and not private.mcy_content_is_teacher(p_to_teacher_id) then
    raise exception using errcode = '22023', message = 'teacher_not_active';
  end if;
  foreach v_id in array v_ids loop
    select * into it from private.mcy_content_items where item_id = v_id for update;
    if not found then raise exception using errcode = '22023', message = 'content_item_not_found'; end if;
    if it.kind not in ('video_lesson', 'course_group') then raise exception using errcode = '22023', message = 'content_kind_not_transferable'; end if;
    if p_to_teacher_id is null and it.author_kind = 'mcy' then v_same := v_same + 1; continue; end if;
    if p_to_teacher_id is not null and it.author_kind = 'teacher' and it.author_id = p_to_teacher_id then v_same := v_same + 1; continue; end if;
    if it.author_kind <> 'teacher' and p_to_teacher_id is not null then
      raise exception using errcode = '22023', message = 'content_not_teacher_authored';
    end if;
    select * into latest from private.mcy_content_versions where item_id = v_id order by seq desc limit 1;
    update private.mcy_content_items set author_kind = case when p_to_teacher_id is null then 'mcy' else 'teacher' end,
      author_id = p_to_teacher_id where item_id = v_id;
    insert into private.mcy_content_events (actor_id, item_id, seq, kind, payload)
      values (p_actor_id, v_id, latest.seq, 'transfer', jsonb_build_object('content_hash', latest.content_hash, 'kind', it.kind,
        'from', jsonb_build_object('author_kind', it.author_kind, 'author_id', it.author_id),
        'to', jsonb_build_object('author_kind', case when p_to_teacher_id is null then 'mcy' else 'teacher' end, 'author_id', p_to_teacher_id)));
    if p_to_teacher_id is not null then
      insert into private.mcy_content_share_events (actor_id, item_id, reviewer_id, active, expires_at)
        select p_actor_id, s.item_id, s.reviewer_id, false, s.expires_at from private.mcy_content_shares s where s.item_id = v_id and s.active;
      update private.mcy_content_shares set active = false, updated_at = pg_catalog.clock_timestamp() where item_id = v_id and active;
      get diagnostics n = row_count;
      v_closed := v_closed + n;
    end if;
    v_moved := v_moved + 1;
    v_moved_ids := v_moved_ids || v_id;
  end loop;
  perform private.mcy_live_audit(p_actor_id, 'content.transfer_owner', 'mcy_content_items', null, null,
    jsonb_build_object('moved', v_moved, 'already_there', v_same, 'to', case when p_to_teacher_id is null then 'mcy' else 'teacher' end));
  return jsonb_build_object('ok', true, 'moved', v_moved, 'already_there', v_same, 'shares_closed', v_closed, 'item_ids', v_moved_ids);
end $$;

-- The Owner reopens (or closes) intake of one running class. A closed class has no intake to change.
create function public.mcy_owner_live_cohort_intake_set(p_actor uuid, p_cohort_id uuid, p_open boolean, p_expected_revision integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c private.mcy_live_cohorts;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_cohort_id is null or p_open is null or p_expected_revision is null then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  perform private.mcy_td_quota(p_actor, array['teacher_deletion.refuse', 'teacher_deletion.approve', 'content.transfer_owner',
    'live.cohort_intake_set'], 100);
  select * into c from private.mcy_live_cohorts where id = p_cohort_id for update;
  if not found then raise exception using errcode = '22023', message = 'cohort_not_found'; end if;
  perform private.mcy_live_require_owner(p_actor);
  if c.status in ('finished', 'cancelled') then raise exception using errcode = 'PT409', message = 'cohort_closed'; end if;
  if c.intake_open = p_open then
    return jsonb_build_object('ok', true, 'replayed', true, 'cohort_id', c.id, 'intake_open', c.intake_open, 'revision', c.revision);
  end if;
  if c.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
  update private.mcy_live_cohorts set intake_open = p_open, revision = revision + 1, updated_at = pg_catalog.now() where id = c.id returning * into c;
  perform private.mcy_live_audit(p_actor, 'live.cohort_intake_set', 'mcy_live_cohorts', c.id, null, jsonb_build_object('cohort_id', c.id, 'open', p_open));
  return jsonb_build_object('ok', true, 'cohort_id', c.id, 'intake_open', c.intake_open, 'revision', c.revision);
end $$;

-- 8. Privileges: private helpers and trigger functions are callable by nobody; RPCs by service_role only.
revoke all on function private.mcy_teacher_deletion_guard(), private.mcy_live_intake_guard(), private.mcy_live_cohorts_guard(),
  private.mcy_content_versions_guard(), private.mcy_td_teacher(uuid), private.mcy_td_lock(uuid), private.mcy_td_quota(uuid, text[], integer), private.mcy_td_counts(uuid),
  private.mcy_td_request_json(private.mcy_teacher_deletion_requests, boolean), private.mcy_td_hide_items(uuid, text[])
  from public, anon, authenticated, service_role;
revoke all on function public.mcy_teacher_deletion_request_submit(uuid, text), public.mcy_teacher_deletion_request_withdraw(uuid, uuid, integer),
  public.mcy_teacher_deletion_request_read(uuid), public.mcy_teacher_content_hide(uuid, text[]), public.mcy_teacher_live_cohort_stop_intake(uuid, uuid),
  public.mcy_owner_teacher_deletion_queue_read(uuid), public.mcy_owner_teacher_deletion_checklist(uuid, uuid),
  public.mcy_owner_teacher_deletion_refuse(uuid, uuid, text, text, integer), public.mcy_owner_teacher_deletion_approve(uuid, uuid, text, boolean, integer),
  public.mcy_owner_teacher_deletion_execute(uuid, uuid), public.mcy_content_transfer_owner(uuid, text[], uuid),
  public.mcy_owner_live_cohort_intake_set(uuid, uuid, boolean, integer) from public, anon, authenticated;
grant execute on function public.mcy_teacher_deletion_request_submit(uuid, text), public.mcy_teacher_deletion_request_withdraw(uuid, uuid, integer),
  public.mcy_teacher_deletion_request_read(uuid), public.mcy_teacher_content_hide(uuid, text[]), public.mcy_teacher_live_cohort_stop_intake(uuid, uuid),
  public.mcy_owner_teacher_deletion_queue_read(uuid), public.mcy_owner_teacher_deletion_checklist(uuid, uuid),
  public.mcy_owner_teacher_deletion_refuse(uuid, uuid, text, text, integer), public.mcy_owner_teacher_deletion_approve(uuid, uuid, text, boolean, integer),
  public.mcy_owner_teacher_deletion_execute(uuid, uuid), public.mcy_content_transfer_owner(uuid, text[], uuid),
  public.mcy_owner_live_cohort_intake_set(uuid, uuid, boolean, integer) to service_role;

comment on table private.mcy_teacher_deletion_requests is 'LC3: one teacher account deletion request; no foreign key to the teacher, only the code, timestamps and counts remain after execution.';
comment on function public.mcy_owner_teacher_deletion_execute(uuid, uuid) is 'LC3: Owner executes an approved request (idempotent, resumable); blockers found by the database are recorded, not raised.';
