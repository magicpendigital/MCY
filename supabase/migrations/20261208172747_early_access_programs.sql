-- LOCAL DRAFT, NOT APPLIED to any cloud project. Applying it needs the Owner's request in that task (skill mcy-supabase-rollout);
-- the file is then renamed to the remote version. Never `supabase db push`.
-- Plan: plans/active/2026-12-08-early-access-backend-1a.md (R3), steps E1 + E2 of plans/active/2026-12-06-early-access-and-feedback.md
-- (Owner decisions 8/12). Draft terms: docs/product/EARLY_ACCESS_TERMS_DTS1_DRAFT.vi.md (version code dts-1).
-- Rehearsal: tests/early-access-rehearsal.cjs (PGlite, one connection: it cannot prove concurrent behaviour).
--
-- Early access programmes ("chương trình trải nghiệm sớm"). Expand-only: three new private tables, private helpers, service-only RPCs.
--  * private.mcy_programs: one wave. feature_key is a closed list (only 'chut_assistant' today); capacity 1..500; opens_at and a
--    MANDATORY closes_at with closes_at > opens_at and closes_at <= opens_at + 90 days; status draft | open | closed; the consent
--    text version a learner must agree to; revision for optimistic Owner edits (PT409 stale_revision). The close date ends both
--    registration and the feature. 'closed' is only ever set by the Owner (closed_at); a wave whose closes_at has passed is
--    'ended' (computed) and cannot be reopened: create a new wave (PT409 program_ended_create_new_wave).
--  * private.mcy_program_members: ONE row per (programme, person). status active | waitlist | withdrawn | removed. A re-join
--    after withdraw (or after an Owner removal without block) reuses that row and goes to the back of the queue (joined_at = now);
--    the history lives in the audit table. Allocation runs under the programme row lock: active < capacity -> active, otherwise
--    waitlist; capacity is never exceeded. Whenever a seat frees through an RPC (withdraw, removal, capacity increase) the head
--    of the waitlist (joined_at, then id) is promoted in the same transaction. blocked_reenroll (Owner removal with block, tied to
--    the account id) makes a later join answer the stable result 'blocked' with no reason. The account id cascades: deleting the
--    account deletes the row at once; the delete trigger only writes the audit row and takes NO programme lock (lock order), so
--    the freed seat goes to the waitlist head at the next settle (private.mcy_program_settle), which runs at the start of
--    status, join, leave, add_capacity and the Owner's list / get. Every allocation counts under the programme lock, so the
--    capacity stays exact; only the moment of that promotion moves.
--    Once a wave has opened (status open and opens_at reached) its opens_at is fixed and it can no longer go back to draft, so its
--    window can never be rolled forward (closes_at stays <= that opens_at + 90 days); an ended wave is never edited (create a new
--    one); its consent text version cannot change while anyone is active or waiting.
--    Retention (Claude proposal (d), Owner 8/12): member rows of a programme whose closes_at is more than 12 months past are
--    purged lazily when the Owner's list is read, with the audit rows that concern a member of that programme.
--  * private.mcy_program_audit: append-only (who, what, when, before, after). No update except actor_id / subject_user_id -> null
--    (account deletion), no delete except the purge above (transaction-local marker 'mcy.program_purge'), no truncate. before /
--    after never hold a user id, an email or a name. This guards against accidental or out-of-path SQL; it does not stop a
--    superuser, who can set the marker or disable the trigger.
--  * AI gate (step E2): public.mcy_program_feature_member(actor, feature) is ONE indexed query that Edge calls only when the
--    MCY_AI_PILOT_ACTORS list did not match. It answers true only for an 'active' member of an 'open' programme of that feature
--    whose dates cover now, on a live account. Edge treats any error as false (fail closed). It turns nothing on by itself.
-- Codes: business conflicts PT409 (never 40001/40P01, INC-002); actor/role/email 42501; malformed input or unknown object 22023.
-- Tables live in private with RLS on, no policy, and every privilege revoked from public, anon, authenticated and service_role.
-- RPCs are public.mcy_program_* (PostgREST exposes only public), security definer with an empty search_path and qualified objects,
-- EXECUTE for service_role only; the actor id (from the caller's verified JWT, passed by Edge) is re-checked inside every function.
-- Lock order (never taken the other way round): join request id -> programme row -> member rows. The programme row is locked
-- FOR NO KEY UPDATE, never FOR UPDATE: it still serialises every RPC on one wave (the mode conflicts with itself), but it does not
-- conflict with the FOR KEY SHARE that the foreign-key check of an audit insert takes on the programme row. The account-deletion
-- cascade holds member rows and then inserts its audit row; with FOR UPDATE that insert would wait for a programme lock held by an
-- RPC that waits for the same member rows (40P01).
do $guard$
begin
  if to_regclass('private.role_assignments') is null or to_regclass('public.profiles') is null
    or to_regprocedure('private.mcy_live_actor(uuid)') is null or to_regprocedure('private.mcy_live_require_owner(uuid)') is null then
    raise exception 'early access: prerequisites missing (20261203141401_entitlements_and_cohorts.sql must be applied first)' using errcode = '55000';
  end if;
  -- Drift guard: every Owner / learner check below goes through these four helpers of 20261203141401 (live, confirmed, not banned,
  -- not deleted; Owner = active global role). md5 of pg_get_functiondef as replayed by the rehearsal; a changed body stops the apply.
  if pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('private.mcy_live_actor(uuid)'))) is distinct from 'c78f8ebf29d845ae7c5967925fea2c0c' then
    raise exception 'early access: drift in private.mcy_live_actor' using errcode = '55000';
  end if;
  if pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('private.mcy_live_require_owner(uuid)'))) is distinct from '2de48e46f493117e0ff075c9e2d82852' then
    raise exception 'early access: drift in private.mcy_live_require_owner' using errcode = '55000';
  end if;
  if pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('private.mcy_live_is_owner(uuid)'))) is distinct from '2b03840911448f2537e5c4d1b5d02346' then
    raise exception 'early access: drift in private.mcy_live_is_owner' using errcode = '55000';
  end if;
  if pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('private.mcy_live_is_teacher(uuid)'))) is distinct from '300e87f4c329252b49668023b67c6efa' then
    raise exception 'early access: drift in private.mcy_live_is_teacher' using errcode = '55000';
  end if;
  if (select pg_catalog.count(*) from information_schema.columns c
      where c.table_schema = 'auth' and c.table_name = 'users' and c.column_name in ('email_confirmed_at', 'banned_until', 'deleted_at')) <> 3 then
    raise exception 'early access: auth.users lacks email_confirmed_at, banned_until or deleted_at' using errcode = '55000';
  end if;
  if to_regclass('private.mcy_programs') is not null or to_regclass('private.mcy_program_members') is not null
    or to_regclass('private.mcy_program_audit') is not null then
    raise exception 'early access: already applied' using errcode = '55000';
  end if;
end $guard$;

-- 1. Tables.
create table private.mcy_programs (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z0-9][a-z0-9-]{2,47}$'),
  title text not null check (title = pg_catalog.btrim(title) and pg_catalog.char_length(title) between 1 and 120),
  feature_key text not null check (feature_key in ('chut_assistant')),
  capacity integer not null check (capacity between 1 and 500),
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  status text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  closed_at timestamptz,
  consent_text_version text not null check (consent_text_version ~ '^[a-z0-9][a-z0-9.-]{0,31}$'),
  created_by uuid references auth.users(id) on delete set null,
  revision integer not null default 1 check (revision >= 1),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint mcy_programs_window check (closes_at > opens_at and closes_at <= opens_at + interval '90 days'),
  constraint mcy_programs_closed check ((status = 'closed') = (closed_at is not null))
);

create table private.mcy_program_members (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references private.mcy_programs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null check (status in ('active', 'waitlist', 'withdrawn', 'removed')),
  allow_contact boolean not null default false,
  consent_version text not null,
  consented_at timestamptz not null,
  joined_at timestamptz not null,
  admitted_at timestamptz,
  admit_source text check (admit_source in ('auto_available', 'auto_waitlist_withdraw', 'auto_waitlist_capacity', 'owner')),
  ended_at timestamptz,
  removed_reason text check (removed_reason in ('not_participating', 'conduct', 'duplicate_account', 'learner_request', 'other', 'waitlist_dropped')),
  blocked_reenroll boolean not null default false,
  join_request_id uuid not null,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint mcy_program_members_one unique (program_id, user_id),
  constraint mcy_program_members_active check (status <> 'active' or (admitted_at is not null and admit_source is not null)),
  constraint mcy_program_members_ended check ((status in ('withdrawn', 'removed')) = (ended_at is not null)),
  constraint mcy_program_members_removed check ((status = 'removed') = (removed_reason is not null)),
  constraint mcy_program_members_block check (not blocked_reenroll or status = 'removed')
);
create unique index mcy_program_members_request on private.mcy_program_members (join_request_id);
create index mcy_program_members_queue on private.mcy_program_members (program_id, status, joined_at, id);
-- The AI gate's one query starts here.
create index mcy_program_members_active_user on private.mcy_program_members (user_id) where status = 'active';

create table private.mcy_program_audit (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references private.mcy_programs(id),
  member_id uuid,
  actor_id uuid references auth.users(id) on delete set null,
  actor_kind text not null check (actor_kind in ('owner', 'learner', 'system')),
  subject_user_id uuid references auth.users(id) on delete set null,
  action text not null check (action in ('program.create', 'program.update', 'program.capacity', 'program.close', 'program.reopen',
    'program.purge', 'member.join', 'member.withdraw', 'member.leave_waitlist', 'member.promote', 'member.remove',
    'member.drop_waitlist', 'member.owner_admit', 'member.account_deleted', 'member.contact')),
  before jsonb,
  after jsonb,
  created_at timestamptz not null default pg_catalog.clock_timestamp()
);
create index mcy_program_audit_program on private.mcy_program_audit (program_id, created_at desc, id);

alter table private.mcy_programs enable row level security;
alter table private.mcy_program_members enable row level security;
alter table private.mcy_program_audit enable row level security;
revoke all on table private.mcy_programs, private.mcy_program_members, private.mcy_program_audit
  from public, anon, authenticated, service_role;

-- 2. Guards.
create function private.mcy_program_no_truncate() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = '42501', message = 'truncate_not_allowed', detail = tg_table_name;
end $$;
create trigger mcy_programs_no_truncate before truncate on private.mcy_programs for each statement execute function private.mcy_program_no_truncate();
create trigger mcy_program_members_no_truncate before truncate on private.mcy_program_members for each statement execute function private.mcy_program_no_truncate();
create trigger mcy_program_audit_no_truncate before truncate on private.mcy_program_audit for each statement execute function private.mcy_program_no_truncate();

create function private.mcy_program_audit_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if pg_catalog.current_setting('mcy.program_purge', true) = 'on' then return old; end if;
    raise exception using errcode = '42501', message = 'program_audit_append_only';
  end if;
  if (pg_catalog.to_jsonb(new) - 'actor_id' - 'subject_user_id') is distinct from (pg_catalog.to_jsonb(old) - 'actor_id' - 'subject_user_id')
     or (new.actor_id is distinct from old.actor_id and new.actor_id is not null)
     or (new.subject_user_id is distinct from old.subject_user_id and new.subject_user_id is not null) then
    raise exception using errcode = '42501', message = 'program_audit_append_only';
  end if;
  return new;
end $$;
create trigger mcy_program_audit_guard before update or delete on private.mcy_program_audit
  for each row execute function private.mcy_program_audit_guard();

-- 3. Private helpers (no role may execute them directly).
-- draft | upcoming | open | ended | closed. 'open' = registration open and the feature usable.
create function private.mcy_program_state(p private.mcy_programs) returns text language sql stable set search_path = '' as $$
  select case when p.status = 'draft' then 'draft' when p.status = 'closed' then 'closed'
    when pg_catalog.now() >= p.closes_at then 'ended' when pg_catalog.now() < p.opens_at then 'upcoming' else 'open' end
$$;
create function private.mcy_program_count(p_program uuid, p_status text) returns integer language sql stable set search_path = '' as $$
  select pg_catalog.count(*)::integer from private.mcy_program_members m where m.program_id = p_program and m.status = p_status
$$;
create function private.mcy_program_position(m private.mcy_program_members) returns integer language sql stable set search_path = '' as $$
  select case when m.status <> 'waitlist' then null else (select pg_catalog.count(*)::integer from private.mcy_program_members w
    where w.program_id = m.program_id and w.status = 'waitlist' and (w.joined_at, w.id) <= (m.joined_at, m.id)) end
$$;
create function private.mcy_program_audit_write(p_program uuid, p_member uuid, p_actor uuid, p_kind text, p_subject uuid, p_action text,
  p_before jsonb, p_after jsonb) returns void language sql set search_path = '' as $$
  insert into private.mcy_program_audit (program_id, member_id, actor_id, actor_kind, subject_user_id, action, before, after)
  values (p_program, p_member, p_actor, p_kind, p_subject, p_action, p_before, p_after)
$$;
-- Programme fields an Owner audit row keeps (no user id).
create function private.mcy_program_fields(p private.mcy_programs) returns jsonb language sql stable set search_path = '' as $$
  select pg_catalog.jsonb_build_object('title', p.title, 'capacity', p.capacity, 'opens_at', p.opens_at, 'closes_at', p.closes_at,
    'status', p.status, 'consent_text_version', p.consent_text_version, 'revision', p.revision)
$$;
create function private.mcy_program_json(p private.mcy_programs) returns jsonb language sql stable set search_path = '' as $$
  select pg_catalog.jsonb_build_object('id', p.id, 'key', p.key, 'title', p.title, 'feature_key', p.feature_key, 'capacity', p.capacity,
    'opens_at', p.opens_at, 'closes_at', p.closes_at, 'status', p.status, 'state', private.mcy_program_state(p), 'closed_at', p.closed_at,
    'consent_text_version', p.consent_text_version, 'revision', p.revision, 'created_at', p.created_at, 'updated_at', p.updated_at,
    'counts', pg_catalog.jsonb_build_object('active', private.mcy_program_count(p.id, 'active'),
      'waitlist', private.mcy_program_count(p.id, 'waitlist'),
      'left', private.mcy_program_count(p.id, 'withdrawn') + private.mcy_program_count(p.id, 'removed')))
$$;
-- The Owner's view of one member: no user id; the display name and the email only while the member allows contact (draft terms
-- dts-1 §3 lists nothing else).
create function private.mcy_program_member_json(m private.mcy_program_members) returns jsonb language sql stable set search_path = '' as $$
  select pg_catalog.jsonb_build_object('member_id', m.id, 'status', m.status,
    'display_name', case when m.allow_contact then (select pr.display_name from public.profiles pr where pr.user_id = m.user_id) end,
    'email', case when m.allow_contact then (select u.email from auth.users u where u.id = m.user_id) end,
    'allow_contact', m.allow_contact, 'consent_version', m.consent_version, 'consented_at', m.consented_at, 'joined_at', m.joined_at,
    'admitted_at', m.admitted_at, 'admit_source', m.admit_source, 'ended_at', m.ended_at, 'removed_reason', m.removed_reason,
    'blocked_reenroll', m.blocked_reenroll, 'waitlist_position', private.mcy_program_position(m))
$$;
-- Lock a programme row (FOR NO KEY UPDATE, see the lock-order note above); unknown -> 22023 program_not_found.
create function private.mcy_program_lock(p_program uuid) returns private.mcy_programs language plpgsql set search_path = '' as $$
declare
  p private.mcy_programs;
begin
  select * into p from private.mcy_programs x where x.id = p_program for no key update;
  if not found then raise exception using errcode = '22023', message = 'program_not_found'; end if;
  return p;
end $$;
-- Promote heads of the waitlist (joined_at, id) while a seat is free. Takes (or re-takes) the programme row lock itself before it
-- counts, so a seat is never given on a count read outside the lock.
create function private.mcy_program_promote(p_program uuid, p_source text, p_actor uuid, p_kind text) returns integer
language plpgsql set search_path = '' as $$
declare
  v_capacity integer;
  v_active integer;
  v_done integer := 0;
  m private.mcy_program_members;
begin
  select p.capacity into v_capacity from private.mcy_programs p where p.id = p_program for no key update;
  if not found then return 0; end if;
  v_active := private.mcy_program_count(p_program, 'active');
  while v_active < v_capacity loop
    select * into m from private.mcy_program_members w where w.program_id = p_program and w.status = 'waitlist'
      order by w.joined_at, w.id limit 1 for update;
    exit when not found;
    update private.mcy_program_members set status = 'active', admitted_at = pg_catalog.now(), admit_source = p_source,
      updated_at = pg_catalog.now() where id = m.id;
    perform private.mcy_program_audit_write(p_program, m.id, p_actor, p_kind, m.user_id, 'member.promote',
      pg_catalog.jsonb_build_object('status', 'waitlist'), pg_catalog.jsonb_build_object('status', 'active', 'admit_source', p_source));
    v_active := v_active + 1;
    v_done := v_done + 1;
  end loop;
  return v_done;
end $$;
-- A member row deleted by the account cascade: write the audit row and nothing else. No programme lock and no promotion here
-- (the cascade already holds member rows; locking the programme after them would invert the lock order). The freed seat goes to
-- the waitlist head at the next settle. Security definer (precedent: 20261129161719 teacher_certificates_queue_file) because the
-- cascade runs as the role that deletes the account, which has no right on the audit table. Not during the retention purge.
create function private.mcy_program_member_deleted() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if pg_catalog.current_setting('mcy.program_purge', true) = 'on' or old.status not in ('active', 'waitlist') then return old; end if;
  if not exists (select 1 from private.mcy_programs p where p.id = old.program_id) then return old; end if;
  perform private.mcy_program_audit_write(old.program_id, old.id, null, 'system', null, 'member.account_deleted',
    pg_catalog.jsonb_build_object('status', old.status), null);
  return old;
end $$;
create trigger mcy_program_member_deleted after delete on private.mcy_program_members
  for each row execute function private.mcy_program_member_deleted();
-- Settle one programme: when a seat is free while people wait (only an account deletion can leave it so), lock the programme and
-- promote the waitlist head(s) in order. The unlocked first look only skips the lock when there is nothing to do; the promotion
-- itself recounts under the lock.
create function private.mcy_program_settle(p_program uuid) returns integer language plpgsql set search_path = '' as $$
begin
  if p_program is null or not exists (select 1 from private.mcy_programs x where x.id = p_program
      and private.mcy_program_count(x.id, 'active') < x.capacity
      and exists (select 1 from private.mcy_program_members w where w.program_id = x.id and w.status = 'waitlist')) then
    return 0;
  end if;
  perform 1 from private.mcy_programs x where x.id = p_program for no key update;
  return private.mcy_program_promote(p_program, 'auto_waitlist_withdraw', null, 'system');
end $$;
-- Retention: member rows (and the audit rows that concern a member) of programmes that closed more than 12 months ago.
create function private.mcy_program_purge(p_actor uuid) returns integer language plpgsql set search_path = '' as $$
declare
  v_rows integer := 0;
  v_program uuid;
  v_n integer;
begin
  for v_program in select p.id from private.mcy_programs p where p.closes_at < pg_catalog.now() - interval '12 months'
      and exists (select 1 from private.mcy_program_members m where m.program_id = p.id) order by p.id for no key update of p loop
    perform pg_catalog.set_config('mcy.program_purge', 'on', true);
    delete from private.mcy_program_members m where m.program_id = v_program;
    get diagnostics v_n = row_count;
    delete from private.mcy_program_audit a where a.program_id = v_program and (a.member_id is not null or a.subject_user_id is not null);
    perform pg_catalog.set_config('mcy.program_purge', '', true);
    perform private.mcy_program_audit_write(v_program, null, p_actor, 'owner', null, 'program.purge', null,
      pg_catalog.jsonb_build_object('members_deleted', v_n));
    v_rows := v_rows + v_n;
  end loop;
  return v_rows;
end $$;
create function private.mcy_program_check_window(p_opens timestamptz, p_closes timestamptz) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_opens is null or p_closes is null then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  if p_closes <= p_opens then raise exception using errcode = '22023', message = 'program_window_invalid'; end if;
  if p_closes > p_opens + interval '90 days' then raise exception using errcode = '22023', message = 'program_window_too_long'; end if;
  if p_closes <= pg_catalog.now() then raise exception using errcode = '22023', message = 'closes_at_past'; end if;
end $$;
create function private.mcy_program_check_text(p_title text, p_consent text) returns void language plpgsql immutable set search_path = '' as $$
begin
  if p_title is null or p_title <> pg_catalog.btrim(p_title) or pg_catalog.char_length(p_title) not between 1 and 120
     or p_consent is null or p_consent !~ '^[a-z0-9][a-z0-9.-]{0,31}$' then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
end $$;

-- 4. Owner RPCs.
create function public.mcy_program_create(p_actor uuid, p_key text, p_title text, p_feature_key text, p_capacity integer,
  p_opens_at timestamptz, p_closes_at timestamptz, p_status text, p_consent_text_version text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p private.mcy_programs;
begin
  perform private.mcy_live_require_owner(p_actor);
  perform private.mcy_program_check_text(p_title, p_consent_text_version);
  if p_key is null or p_key !~ '^[a-z0-9][a-z0-9-]{2,47}$' or p_feature_key is distinct from 'chut_assistant'
     or p_status is null or p_status not in ('draft', 'open') then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  if p_capacity is null or p_capacity not between 1 and 500 then raise exception using errcode = '22023', message = 'capacity_out_of_range'; end if;
  perform private.mcy_program_check_window(p_opens_at, p_closes_at);
  if exists (select 1 from private.mcy_programs x where x.key = p_key) then
    raise exception using errcode = 'PT409', message = 'program_key_taken';
  end if;
  begin
    insert into private.mcy_programs (key, title, feature_key, capacity, opens_at, closes_at, status, consent_text_version, created_by)
    values (p_key, p_title, p_feature_key, p_capacity, p_opens_at, p_closes_at, p_status, p_consent_text_version, p_actor)
    returning * into p;
  exception when unique_violation then
    raise exception using errcode = 'PT409', message = 'program_key_taken';
  end;
  perform private.mcy_program_audit_write(p.id, null, p_actor, 'owner', null, 'program.create', null, private.mcy_program_fields(p));
  return private.mcy_program_json(p);
end $$;

-- Title, dates, status (draft <-> open, only before the wave has opened) and consent version. Capacity has its own RPC; key and
-- feature are fixed. A wave is never a long-term free door (Owner decision 6): an ended wave is not edited (create a new one);
-- once opened, opens_at is fixed and it cannot return to draft, so closes_at stays <= that opens_at + 90 days; the consent text
-- version cannot change while anyone is active or waiting (they agreed to the old one).
create function public.mcy_program_update(p_actor uuid, p_program_id uuid, p_expected_revision integer, p_title text,
  p_opens_at timestamptz, p_closes_at timestamptz, p_status text, p_consent_text_version text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p private.mcy_programs;
  v_before jsonb;
begin
  perform private.mcy_live_require_owner(p_actor);
  perform private.mcy_program_check_text(p_title, p_consent_text_version);
  if p_program_id is null or p_expected_revision is null or p_status is null or p_status not in ('draft', 'open') then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  p := private.mcy_program_lock(p_program_id);
  if p.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
  if p.status = 'closed' then raise exception using errcode = 'PT409', message = 'program_closed'; end if;
  if private.mcy_program_state(p) = 'ended' then raise exception using errcode = 'PT409', message = 'program_ended_create_new_wave'; end if;
  perform private.mcy_program_check_window(p_opens_at, p_closes_at);
  if p.status = 'open' and p_status = 'draft' and exists (select 1 from private.mcy_program_members m where m.program_id = p.id) then
    raise exception using errcode = 'PT409', message = 'program_has_members';
  end if;
  if p_consent_text_version is distinct from p.consent_text_version and exists (select 1 from private.mcy_program_members m
      where m.program_id = p.id and m.status in ('active', 'waitlist')) then
    raise exception using errcode = 'PT409', message = 'program_has_members';
  end if;
  if private.mcy_program_state(p) = 'open' and (p_opens_at is distinct from p.opens_at or p_status = 'draft') then
    raise exception using errcode = 'PT409', message = 'program_already_opened';
  end if;
  v_before := private.mcy_program_fields(p);
  update private.mcy_programs set title = p_title, opens_at = p_opens_at, closes_at = p_closes_at, status = p_status,
    consent_text_version = p_consent_text_version, revision = revision + 1, updated_at = pg_catalog.now()
  where id = p.id returning * into p;
  perform private.mcy_program_audit_write(p.id, null, p_actor, 'owner', null, 'program.update', v_before, private.mcy_program_fields(p));
  return private.mcy_program_json(p);
end $$;

-- Add (or, with a negative delta, remove) seats. Never below the number of active members; an increase promotes the waitlist.
create function public.mcy_program_add_capacity(p_actor uuid, p_program_id uuid, p_expected_revision integer, p_delta integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p private.mcy_programs;
  v_before jsonb;
  v_new integer;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_program_id is null or p_expected_revision is null or p_delta is null or p_delta = 0 or p_delta not between -499 and 499 then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  p := private.mcy_program_lock(p_program_id);
  if p.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
  perform private.mcy_program_settle(p.id);
  v_new := p.capacity + p_delta;
  if v_new not between 1 and 500 then raise exception using errcode = '22023', message = 'capacity_out_of_range'; end if;
  if v_new < private.mcy_program_count(p.id, 'active') then
    raise exception using errcode = 'PT409', message = 'capacity_below_active';
  end if;
  v_before := private.mcy_program_fields(p);
  update private.mcy_programs set capacity = v_new, revision = revision + 1, updated_at = pg_catalog.now() where id = p.id returning * into p;
  perform private.mcy_program_audit_write(p.id, null, p_actor, 'owner', null, 'program.capacity', v_before, private.mcy_program_fields(p));
  if p_delta > 0 then perform private.mcy_program_promote(p.id, 'auto_waitlist_capacity', p_actor, 'owner'); end if;
  return private.mcy_program_json(p);
end $$;

create function public.mcy_program_close(p_actor uuid, p_program_id uuid, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p private.mcy_programs;
  v_before jsonb;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_program_id is null or p_expected_revision is null then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  p := private.mcy_program_lock(p_program_id);
  if p.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
  if p.status <> 'open' then raise exception using errcode = 'PT409', message = 'program_not_open'; end if;
  v_before := private.mcy_program_fields(p);
  update private.mcy_programs set status = 'closed', closed_at = pg_catalog.now(), revision = revision + 1, updated_at = pg_catalog.now()
  where id = p.id returning * into p;
  perform private.mcy_program_audit_write(p.id, null, p_actor, 'owner', null, 'program.close', v_before, private.mcy_program_fields(p));
  return private.mcy_program_json(p);
end $$;

-- Only a wave the Owner closed by hand, whose close date is still ahead. Otherwise: create a new wave.
create function public.mcy_program_reopen(p_actor uuid, p_program_id uuid, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p private.mcy_programs;
  v_before jsonb;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_program_id is null or p_expected_revision is null then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  p := private.mcy_program_lock(p_program_id);
  if p.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
  if p.status <> 'closed' then raise exception using errcode = 'PT409', message = 'program_not_closed'; end if;
  if p.closes_at <= pg_catalog.now() then raise exception using errcode = 'PT409', message = 'program_ended_create_new_wave'; end if;
  v_before := private.mcy_program_fields(p);
  update private.mcy_programs set status = 'open', closed_at = null, revision = revision + 1, updated_at = pg_catalog.now()
  where id = p.id returning * into p;
  perform private.mcy_program_audit_write(p.id, null, p_actor, 'owner', null, 'program.reopen', v_before, private.mcy_program_fields(p));
  return private.mcy_program_json(p);
end $$;

-- The Owner's list (newest first, at most 200). Runs the retention purge first.
create function public.mcy_program_owner_list(p_actor uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_purged integer;
  v_program uuid;
begin
  perform private.mcy_live_require_owner(p_actor);
  v_purged := private.mcy_program_purge(p_actor);
  for v_program in select x.id from private.mcy_programs x where x.status <> 'draft'
      and exists (select 1 from private.mcy_program_members w where w.program_id = x.id and w.status = 'waitlist') order by x.id loop
    perform private.mcy_program_settle(v_program);
  end loop;
  return pg_catalog.jsonb_build_object('purged_members', v_purged, 'programs', coalesce((select pg_catalog.jsonb_agg(s.j
    order by s.created_at desc, s.id) from (select private.mcy_program_json(x) as j, x.created_at, x.id from private.mcy_programs x
    order by x.created_at desc, x.id limit 200) s), '[]'::jsonb));
end $$;

-- One programme: members tab (active / waitlist in queue order / left) and audit tab (newest first).
create function public.mcy_program_owner_get(p_actor uuid, p_program_id uuid, p_audit_limit integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p private.mcy_programs;
  v_limit integer := coalesce(p_audit_limit, 50);
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_program_id is null or v_limit not between 1 and 200 then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  perform private.mcy_program_settle(p_program_id);
  select * into p from private.mcy_programs x where x.id = p_program_id;
  if not found then raise exception using errcode = '22023', message = 'program_not_found'; end if;
  return pg_catalog.jsonb_build_object('program', private.mcy_program_json(p),
    'active', coalesce((select pg_catalog.jsonb_agg(private.mcy_program_member_json(m) order by m.admitted_at, m.id)
      from private.mcy_program_members m where m.program_id = p.id and m.status = 'active'), '[]'::jsonb),
    'waitlist', coalesce((select pg_catalog.jsonb_agg(private.mcy_program_member_json(m) order by m.joined_at, m.id)
      from private.mcy_program_members m where m.program_id = p.id and m.status = 'waitlist'), '[]'::jsonb),
    'left', coalesce((select pg_catalog.jsonb_agg(s.j order by s.ended_at desc, s.id)
      from (select private.mcy_program_member_json(y) as j, y.ended_at, y.id from private.mcy_program_members y
        where y.program_id = p.id and y.status in ('withdrawn', 'removed') order by y.ended_at desc, y.id limit 500) s), '[]'::jsonb),
    'audit', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', a.id, 'action', a.action, 'actor_kind', a.actor_kind,
        'member_id', a.member_id, 'before', a.before, 'after', a.after, 'created_at', a.created_at) order by a.created_at desc, a.id)
      from (select * from private.mcy_program_audit z where z.program_id = p.id order by z.created_at desc, z.id limit v_limit) a), '[]'::jsonb));
end $$;

-- Remove an active or waiting member with a reason from a closed list; optionally block a later join on this account.
create function public.mcy_program_remove_member(p_actor uuid, p_member_id uuid, p_reason text, p_block boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_program uuid;
  m private.mcy_program_members;
  p private.mcy_programs;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_member_id is null or p_block is null then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  if p_reason is null or p_reason not in ('not_participating', 'conduct', 'duplicate_account', 'learner_request', 'other') then
    raise exception using errcode = '22023', message = 'reason_invalid';
  end if;
  select x.program_id into v_program from private.mcy_program_members x where x.id = p_member_id;
  if not found then raise exception using errcode = '22023', message = 'member_not_found'; end if;
  p := private.mcy_program_lock(v_program);
  select * into m from private.mcy_program_members x where x.id = p_member_id for update;
  if not found then raise exception using errcode = '22023', message = 'member_not_found'; end if;
  if m.status not in ('active', 'waitlist') then raise exception using errcode = 'PT409', message = 'member_not_live'; end if;
  update private.mcy_program_members set status = 'removed', ended_at = pg_catalog.now(), removed_reason = p_reason,
    blocked_reenroll = p_block, updated_at = pg_catalog.now() where id = m.id;
  perform private.mcy_program_audit_write(p.id, m.id, p_actor, 'owner', m.user_id, 'member.remove',
    pg_catalog.jsonb_build_object('status', m.status),
    pg_catalog.jsonb_build_object('status', 'removed', 'removed_reason', p_reason, 'blocked_reenroll', p_block));
  if m.status = 'active' then perform private.mcy_program_promote(p.id, 'auto_waitlist_withdraw', p_actor, 'owner'); end if;
  select * into m from private.mcy_program_members x where x.id = p_member_id;
  return pg_catalog.jsonb_build_object('program', private.mcy_program_json(p), 'member', private.mcy_program_member_json(m));
end $$;

create function public.mcy_program_drop_from_waitlist(p_actor uuid, p_member_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_program uuid;
  m private.mcy_program_members;
  p private.mcy_programs;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_member_id is null then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  select x.program_id into v_program from private.mcy_program_members x where x.id = p_member_id;
  if not found then raise exception using errcode = '22023', message = 'member_not_found'; end if;
  p := private.mcy_program_lock(v_program);
  select * into m from private.mcy_program_members x where x.id = p_member_id for update;
  if not found then raise exception using errcode = '22023', message = 'member_not_found'; end if;
  if m.status <> 'waitlist' then raise exception using errcode = 'PT409', message = 'member_not_waitlisted'; end if;
  update private.mcy_program_members set status = 'removed', ended_at = pg_catalog.now(), removed_reason = 'waitlist_dropped',
    updated_at = pg_catalog.now() where id = m.id returning * into m;
  perform private.mcy_program_audit_write(p.id, m.id, p_actor, 'owner', m.user_id, 'member.drop_waitlist',
    pg_catalog.jsonb_build_object('status', 'waitlist'), pg_catalog.jsonb_build_object('status', 'removed', 'removed_reason', 'waitlist_dropped'));
  return pg_catalog.jsonb_build_object('program', private.mcy_program_json(p), 'member', private.mcy_program_member_json(m));
end $$;

-- Admit the head of the waitlist: into a free seat if there is one, otherwise after adding one seat (never above 500).
create function public.mcy_program_admit_from_waitlist(p_actor uuid, p_program_id uuid, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p private.mcy_programs;
  m private.mcy_program_members;
  v_before jsonb;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_program_id is null or p_expected_revision is null then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  p := private.mcy_program_lock(p_program_id);
  if p.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
  select * into m from private.mcy_program_members w where w.program_id = p.id and w.status = 'waitlist'
    order by w.joined_at, w.id limit 1 for update;
  if not found then raise exception using errcode = 'PT409', message = 'waitlist_empty'; end if;
  if private.mcy_program_count(p.id, 'active') >= p.capacity then
    if p.capacity >= 500 then raise exception using errcode = 'PT409', message = 'capacity_max'; end if;
    v_before := private.mcy_program_fields(p);
    update private.mcy_programs set capacity = capacity + 1, revision = revision + 1, updated_at = pg_catalog.now()
    where id = p.id returning * into p;
    perform private.mcy_program_audit_write(p.id, null, p_actor, 'owner', null, 'program.capacity', v_before, private.mcy_program_fields(p));
  end if;
  update private.mcy_program_members set status = 'active', admitted_at = pg_catalog.now(), admit_source = 'owner',
    updated_at = pg_catalog.now() where id = m.id returning * into m;
  perform private.mcy_program_audit_write(p.id, m.id, p_actor, 'owner', m.user_id, 'member.owner_admit',
    pg_catalog.jsonb_build_object('status', 'waitlist'), pg_catalog.jsonb_build_object('status', 'active', 'admit_source', 'owner'));
  return pg_catalog.jsonb_build_object('program', private.mcy_program_json(p), 'member', private.mcy_program_member_json(m));
end $$;

-- 5. Learner RPCs.
-- Programmes a learner may see (open, or ended/closed within the last 30 days; drafts never), with their own membership.
-- A removal reason is never shown; 'blocked' says only that a new join will not be accepted.
create function public.mcy_program_status(p_actor uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_confirmed boolean;
  v_program uuid;
begin
  perform private.mcy_live_actor(p_actor);
  -- Settle the caller's own programmes first (a seat freed by an account deletion goes to the waitlist head, in order).
  for v_program in select m.program_id from private.mcy_program_members m where m.user_id = p_actor and m.status in ('active', 'waitlist')
      order by m.program_id loop
    perform private.mcy_program_settle(v_program);
  end loop;
  select u.email_confirmed_at is not null into v_confirmed from auth.users u where u.id = p_actor;
  return pg_catalog.jsonb_build_object('email_confirmed', v_confirmed, 'programs', coalesce((select pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object('id', p.id, 'key', p.key, 'title', p.title, 'feature_key', p.feature_key, 'state', private.mcy_program_state(p),
        'opens_at', p.opens_at, 'closes_at', p.closes_at, 'capacity', p.capacity,
        'seats_left', greatest(p.capacity - private.mcy_program_count(p.id, 'active'), 0),
        'consent_text_version', p.consent_text_version,
        'membership', case when m.id is null then null else pg_catalog.jsonb_build_object('status', m.status, 'joined_at', m.joined_at,
          'admitted_at', m.admitted_at, 'ended_at', m.ended_at, 'allow_contact', m.allow_contact, 'consent_version', m.consent_version,
          'waitlist_position', private.mcy_program_position(m)) end,
        'blocked', coalesce(m.blocked_reenroll, false)) order by p.opens_at desc, p.id)
    from private.mcy_programs p left join private.mcy_program_members m on m.program_id = p.id and m.user_id = p_actor
    where (p.status = 'open' and p.closes_at > pg_catalog.now() - interval '30 days')
       or (p.status = 'closed' and least(p.closed_at, p.closes_at) > pg_catalog.now() - interval '30 days')), '[]'::jsonb));
end $$;

-- Join (idempotent per request id). Result: active | waitlist | blocked, or the current state on a repeat.
create function public.mcy_program_join(p_actor uuid, p_program_id uuid, p_consent_version text, p_allow_contact boolean, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p private.mcy_programs;
  m private.mcy_program_members;
  v_found boolean;
  v_confirmed timestamptz;
  v_status text;
  v_action text;
begin
  perform private.mcy_live_actor(p_actor);
  if p_program_id is null or p_request_id is null or p_allow_contact is null or p_consent_version is null then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  select u.email_confirmed_at into v_confirmed from auth.users u where u.id = p_actor;
  if v_confirmed is null then raise exception using errcode = '42501', message = 'email_not_confirmed'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.program-join:' || p_request_id::text, 0));
  if exists (select 1 from private.mcy_program_members x where x.join_request_id = p_request_id
      and (x.user_id <> p_actor or x.program_id <> p_program_id)) then
    raise exception using errcode = 'PT409', message = 'idempotency_key_reused';
  end if;
  select * into p from private.mcy_programs x where x.id = p_program_id for no key update;
  if not found or p.status = 'draft' then raise exception using errcode = '22023', message = 'program_not_found'; end if;
  perform private.mcy_program_settle(p.id);
  select * into m from private.mcy_program_members x where x.program_id = p.id and x.user_id = p_actor for update;
  v_found := found;
  -- A repeat of this request, or already in: answer the current state, change nothing.
  if v_found and (m.join_request_id = p_request_id or m.status in ('active', 'waitlist')) then
    return pg_catalog.jsonb_build_object('result', case when m.blocked_reenroll then 'blocked' else m.status end, 'repeat', true,
      'program_id', p.id, 'waitlist_position', private.mcy_program_position(m),
      'seats_left', greatest(p.capacity - private.mcy_program_count(p.id, 'active'), 0));
  end if;
  if v_found and m.blocked_reenroll then
    return pg_catalog.jsonb_build_object('result', 'blocked', 'repeat', false, 'program_id', p.id, 'waitlist_position', null, 'seats_left', null);
  end if;
  if private.mcy_program_state(p) <> 'open' then raise exception using errcode = 'PT409', message = 'program_not_open'; end if;
  if p_consent_version is distinct from p.consent_text_version then
    raise exception using errcode = 'PT409', message = 'consent_version_mismatch';
  end if;
  v_status := case when private.mcy_program_count(p.id, 'active') < p.capacity
    and not exists (select 1 from private.mcy_program_members w where w.program_id = p.id and w.status = 'waitlist') then 'active' else 'waitlist' end;
  if v_found then
    update private.mcy_program_members set status = v_status, allow_contact = p_allow_contact, consent_version = p_consent_version,
      consented_at = pg_catalog.now(), joined_at = pg_catalog.clock_timestamp(),
      admitted_at = case when v_status = 'active' then pg_catalog.now() end,
      admit_source = case when v_status = 'active' then 'auto_available' end, ended_at = null, removed_reason = null,
      blocked_reenroll = false, join_request_id = p_request_id, updated_at = pg_catalog.now()
    where id = m.id returning * into m;
  else
    insert into private.mcy_program_members (program_id, user_id, status, allow_contact, consent_version, consented_at, joined_at,
      admitted_at, admit_source, join_request_id)
    values (p.id, p_actor, v_status, p_allow_contact, p_consent_version, pg_catalog.now(), pg_catalog.clock_timestamp(),
      case when v_status = 'active' then pg_catalog.now() end, case when v_status = 'active' then 'auto_available' end, p_request_id)
    returning * into m;
  end if;
  v_action := 'member.join';
  perform private.mcy_program_audit_write(p.id, m.id, p_actor, 'learner', p_actor, v_action, null,
    pg_catalog.jsonb_build_object('status', m.status, 'allow_contact', m.allow_contact, 'consent_version', m.consent_version, 'rejoin', v_found));
  -- Seats free while people wait never happens through these RPCs; repair it if it ever does.
  if v_status = 'waitlist' then
    perform private.mcy_program_promote(p.id, 'auto_available', null, 'system');
    select * into m from private.mcy_program_members x where x.id = m.id;
  end if;
  return pg_catalog.jsonb_build_object('result', m.status, 'repeat', false, 'program_id', p.id, 'waitlist_position', private.mcy_program_position(m),
    'seats_left', greatest(p.capacity - private.mcy_program_count(p.id, 'active'), 0));
end $$;

-- Withdraw (p_from 'active') or leave the waitlist (p_from 'waitlist'). If the state moved meanwhile (for example the learner was
-- promoted while tapping "leave the waitlist"), PT409 membership_changed and nothing changes. Not a member any more: a no-op answer.
create function public.mcy_program_leave(p_actor uuid, p_program_id uuid, p_from text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p private.mcy_programs;
  m private.mcy_program_members;
begin
  perform private.mcy_live_actor(p_actor);
  if p_program_id is null or p_from is null or p_from not in ('active', 'waitlist') then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  select * into p from private.mcy_programs x where x.id = p_program_id for no key update;
  if not found or p.status = 'draft' then raise exception using errcode = '22023', message = 'program_not_found'; end if;
  perform private.mcy_program_settle(p.id);
  select * into m from private.mcy_program_members x where x.program_id = p.id and x.user_id = p_actor for update;
  if not found then return pg_catalog.jsonb_build_object('result', 'none', 'repeat', true, 'program_id', p.id); end if;
  if m.status in ('withdrawn', 'removed') then
    return pg_catalog.jsonb_build_object('result', m.status, 'repeat', true, 'program_id', p.id);
  end if;
  if m.status <> p_from then raise exception using errcode = 'PT409', message = 'membership_changed'; end if;
  update private.mcy_program_members set status = 'withdrawn', ended_at = pg_catalog.now(), updated_at = pg_catalog.now() where id = m.id;
  perform private.mcy_program_audit_write(p.id, m.id, p_actor, 'learner', p_actor,
    case when p_from = 'active' then 'member.withdraw' else 'member.leave_waitlist' end,
    pg_catalog.jsonb_build_object('status', p_from), pg_catalog.jsonb_build_object('status', 'withdrawn'));
  if p_from = 'active' then perform private.mcy_program_promote(p.id, 'auto_waitlist_withdraw', null, 'system'); end if;
  return pg_catalog.jsonb_build_object('result', 'withdrawn', 'repeat', false, 'program_id', p.id);
end $$;

-- Change the contact consent of one's own active or waiting membership without leaving the seat (consent stays editable).
-- Same value: a no-op answer, no audit row. No seat moves, so no settle.
create function public.mcy_program_set_contact(p_actor uuid, p_program_id uuid, p_allow_contact boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p private.mcy_programs;
  m private.mcy_program_members;
begin
  perform private.mcy_live_actor(p_actor);
  if p_program_id is null or p_allow_contact is null then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  select * into p from private.mcy_programs x where x.id = p_program_id for no key update;
  if not found or p.status = 'draft' then raise exception using errcode = '22023', message = 'program_not_found'; end if;
  select * into m from private.mcy_program_members x where x.program_id = p.id and x.user_id = p_actor for update;
  if not found then raise exception using errcode = '22023', message = 'member_not_found'; end if;
  if m.status not in ('active', 'waitlist') then raise exception using errcode = 'PT409', message = 'member_not_live'; end if;
  if m.allow_contact = p_allow_contact then
    return pg_catalog.jsonb_build_object('result', 'unchanged', 'program_id', p.id, 'allow_contact', m.allow_contact);
  end if;
  update private.mcy_program_members set allow_contact = p_allow_contact, updated_at = pg_catalog.now() where id = m.id;
  perform private.mcy_program_audit_write(p.id, m.id, p_actor, 'learner', p_actor, 'member.contact',
    pg_catalog.jsonb_build_object('allow_contact', m.allow_contact), pg_catalog.jsonb_build_object('allow_contact', p_allow_contact));
  return pg_catalog.jsonb_build_object('result', 'updated', 'program_id', p.id, 'allow_contact', p_allow_contact);
end $$;

-- 6. AI gate source (step E2): ONE indexed query, no write, no raise for an unknown actor (answers false).
create function public.mcy_program_feature_member(p_actor uuid, p_feature text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(p_feature = 'chut_assistant', false) and exists (
    select 1 from private.mcy_program_members m
      join private.mcy_programs p on p.id = m.program_id
      join auth.users u on u.id = m.user_id
    where m.user_id = p_actor and m.status = 'active' and p.feature_key = p_feature and p.status = 'open'
      and p.opens_at <= pg_catalog.now() and p.closes_at > pg_catalog.now()
      and u.deleted_at is null and (u.banned_until is null or u.banned_until <= pg_catalog.now()))
$$;

-- 7. Privileges.
revoke all on function private.mcy_program_no_truncate(), private.mcy_program_audit_guard(), private.mcy_program_state(private.mcy_programs),
  private.mcy_program_count(uuid, text), private.mcy_program_position(private.mcy_program_members),
  private.mcy_program_audit_write(uuid, uuid, uuid, text, uuid, text, jsonb, jsonb), private.mcy_program_fields(private.mcy_programs),
  private.mcy_program_json(private.mcy_programs), private.mcy_program_member_json(private.mcy_program_members), private.mcy_program_lock(uuid),
  private.mcy_program_promote(uuid, text, uuid, text), private.mcy_program_member_deleted(), private.mcy_program_settle(uuid),
  private.mcy_program_purge(uuid),
  private.mcy_program_check_window(timestamptz, timestamptz), private.mcy_program_check_text(text, text)
  from public, anon, authenticated, service_role;
revoke all on function public.mcy_program_create(uuid, text, text, text, integer, timestamptz, timestamptz, text, text),
  public.mcy_program_update(uuid, uuid, integer, text, timestamptz, timestamptz, text, text),
  public.mcy_program_add_capacity(uuid, uuid, integer, integer), public.mcy_program_close(uuid, uuid, integer),
  public.mcy_program_reopen(uuid, uuid, integer), public.mcy_program_owner_list(uuid), public.mcy_program_owner_get(uuid, uuid, integer),
  public.mcy_program_remove_member(uuid, uuid, text, boolean), public.mcy_program_drop_from_waitlist(uuid, uuid),
  public.mcy_program_admit_from_waitlist(uuid, uuid, integer), public.mcy_program_status(uuid),
  public.mcy_program_join(uuid, uuid, text, boolean, uuid), public.mcy_program_leave(uuid, uuid, text),
  public.mcy_program_set_contact(uuid, uuid, boolean), public.mcy_program_feature_member(uuid, text)
  from public, anon, authenticated;
grant execute on function public.mcy_program_create(uuid, text, text, text, integer, timestamptz, timestamptz, text, text),
  public.mcy_program_update(uuid, uuid, integer, text, timestamptz, timestamptz, text, text),
  public.mcy_program_add_capacity(uuid, uuid, integer, integer), public.mcy_program_close(uuid, uuid, integer),
  public.mcy_program_reopen(uuid, uuid, integer), public.mcy_program_owner_list(uuid), public.mcy_program_owner_get(uuid, uuid, integer),
  public.mcy_program_remove_member(uuid, uuid, text, boolean), public.mcy_program_drop_from_waitlist(uuid, uuid),
  public.mcy_program_admit_from_waitlist(uuid, uuid, integer), public.mcy_program_status(uuid),
  public.mcy_program_join(uuid, uuid, text, boolean, uuid), public.mcy_program_leave(uuid, uuid, text),
  public.mcy_program_set_contact(uuid, uuid, boolean), public.mcy_program_feature_member(uuid, text)
  to service_role;
