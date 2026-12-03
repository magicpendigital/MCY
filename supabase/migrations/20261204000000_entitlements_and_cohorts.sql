-- LOCAL DRAFT, NOT APPLIED to any Supabase project. Rename this file to the remote version after an apply that the Owner requested
-- (skill mcy-supabase-rollout); never `supabase db push`. Plan: plans/active/2026-12-04-f0-lc0-entitlements-cohorts.md (R3).
--
-- F0 + LC0 (Owner 21/11 and 24-29/11): ONE entitlements table is the source of truth for "who may use what, from when to when, why".
--  * A cohort enrollment IS an entitlement row with subject_kind 'cohort'. There is no second enrollment table: the unapplied local
--    candidate 20261005004000 (private.mcy_collaboration_enrollments, Edge action admin_enrollment) is remapped to these RPCs in
--    Dot 2, and this migration refuses to run if that candidate's enrollment table exists.
--  * Sources: only owner_grant and manual_transfer are accepted now (pilot is free; bank transfer happens outside the app). play, web,
--    promo are reserved values. No price, no offer, no legal entity here.
--  * Cohorts: kind pt_1_1 | group, one active teacher, optional max_learners (empty = unlimited, pt_1_1 is always 1), sessions with
--    times, and a meeting link in its own table that only an RPC returns, and only to an enrolled learner with an entitlement in force,
--    the cohort's teacher or the Owner. The link never appears in a schedule read, a snapshot, an audit row or an error message.
--  * teacher_sharing is enforced here: a teacher sees a learner (display name, period) only while that learner's latest
--    teacher_sharing consent event is 'granted' at the current version in private.mcy_live_settings.
--  * Every add / edit / revoke / reschedule / cancel / link set / link read writes private.audit_events (no email, no link, no learner id
--    in metadata). Quotas count from audit_events (PT429). Business conflicts are PT409, never 40001/40P01.
--  * Switch: private.mcy_live_settings.enabled, default OFF. While off, learners and teachers read {"enabled": false} and cannot write
--    or fetch a link; the Owner can still prepare cohorts and grants.
-- Expand-only. Tables live in private with RLS on and every privilege revoked from public, anon, authenticated and service_role.
-- RPCs are security definer with an empty search_path and qualified objects, EXECUTE for service_role only; the actor id (from the
-- caller's JWT, passed by Edge) is re-checked inside every function.
do $guard$
begin
  if to_regclass('private.audit_events') is null or to_regclass('private.consent_events') is null
    or to_regclass('private.role_assignments') is null or to_regclass('public.teachers') is null
    or to_regclass('public.profiles') is null or to_regclass('private.mcy_content_items') is null then
    raise exception 'entitlements: prerequisite tables are missing' using errcode = '55000';
  end if;
  if to_regclass('private.mcy_collaboration_enrollments') is not null then
    raise exception 'entitlements: the collaboration candidate with its own enrollment table is applied; reconcile it first' using errcode = '55000';
  end if;
  if to_regclass('private.mcy_entitlements') is not null or to_regclass('private.mcy_live_cohorts') is not null then
    raise exception 'entitlements: already applied' using errcode = '55000';
  end if;
end $guard$;

-- 1. Tables.
create table private.mcy_live_settings (
  id smallint primary key default 1 check (id = 1),
  enabled boolean not null default false,
  teacher_sharing_version text not null default 'teacher-sharing-review-0.1' check (teacher_sharing_version ~ '^[a-z0-9][a-z0-9.-]{2,80}$'),
  owner_grant_daily_limit integer not null default 100 check (owner_grant_daily_limit between 1 and 1000),
  link_read_daily_limit integer not null default 60 check (link_read_daily_limit between 1 and 1000),
  revision integer not null default 1 check (revision >= 1),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into private.mcy_live_settings (id) values (1);

create table private.mcy_live_cohorts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('pt_1_1', 'group')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  -- A teacher with a cohort is not deleted until the Owner moves the cohort (staff accounts are never self-deleted anyway).
  teacher_id uuid not null references auth.users(id) on delete restrict,
  max_learners integer check (max_learners between 1 and 500),
  course_item_id text references private.mcy_content_items(item_id) on delete restrict,
  timezone text not null default 'Asia/Ho_Chi_Minh',
  status text not null default 'open' check (status in ('open', 'active', 'finished', 'cancelled')),
  revision integer not null default 1 check (revision >= 1),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mcy_live_cohorts_pt_one check (kind <> 'pt_1_1' or max_learners = 1)
);
create index mcy_live_cohorts_teacher_idx on private.mcy_live_cohorts (teacher_id);

create table private.mcy_live_sessions (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references private.mcy_live_cohorts(id) on delete restrict,
  seq integer not null check (seq between 1 and 200),
  starts_at timestamptz not null,
  duration_minutes integer not null check (duration_minutes between 15 and 240),
  status text not null default 'scheduled' check (status in ('scheduled', 'rescheduled', 'held', 'cancelled')),
  status_reason text check (status_reason is null or char_length(status_reason) between 1 and 500),
  revision integer not null default 1 check (revision >= 1),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cohort_id, seq)
);

-- Meeting link shape: https only, 11-500 characters, printable ASCII only (0x21-0x7E: no space, no NBSP, no bidi control such as
-- U+202E), no userinfo ('@') in the authority, an optional numeric port, and a DNS host name whose last label starts with a letter.
-- That last rule rejects every IP literal (127.*, 10.*, 192.168.*, 172.16-31.*, 169.254.*, short or hex forms, [::1] and any IPv6)
-- as well as bare 'localhost'; '*.localhost' is refused by name. No allowlist of meeting providers here: that is an Owner decision.
-- (Postgres regex repetition is capped at 255, so the length bound is a separate check.)
create function private.mcy_live_meeting_url_ok(p_url text) returns boolean language plpgsql immutable set search_path = '' as $$
declare
  v_auth text;
  v_host text;
begin
  if p_url is null or char_length(p_url) not between 11 and 500 or p_url !~ '^https://[!-~]+$' then return false; end if;
  v_auth := substring(p_url from '^https://([^/?#]*)');
  if v_auth is null or v_auth = '' or pg_catalog.strpos(v_auth, '@') > 0 or v_auth !~ '^[^:]+(:[0-9]{1,5})?$' then return false; end if;
  if pg_catalog.strpos(v_auth, ':') > 0 and pg_catalog.split_part(v_auth, ':', 2)::integer not between 1 and 65535 then return false; end if;
  v_host := pg_catalog.lower(pg_catalog.split_part(v_auth, ':', 1));
  if v_host !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])?$' then return false; end if;
  if v_host = 'localhost' or v_host like '%.localhost' then return false; end if;
  return true;
end $$;

-- Kept apart from the schedule so no read of sessions can carry it by accident.
create table private.mcy_live_meeting_links (
  session_id uuid primary key references private.mcy_live_sessions(id) on delete cascade,
  meeting_url text not null check (private.mcy_live_meeting_url_ok(meeting_url)),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table private.mcy_entitlements (
  id uuid primary key default gen_random_uuid(),
  -- Account deletion removes the learner's entitlements; audit rows keep only the entitlement id.
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_kind text not null check (subject_kind in ('course', 'cohort')),
  course_item_id text references private.mcy_content_items(item_id) on delete restrict,
  cohort_id uuid references private.mcy_live_cohorts(id) on delete restrict,
  source text not null check (source in ('owner_grant', 'manual_transfer', 'play', 'web', 'promo')),
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  -- 'expired' is derived from valid_until (private.mcy_entitlement_state); no job rewrites status.
  status text not null default 'active' check (status in ('active', 'revoked')),
  granted_by uuid references auth.users(id) on delete set null,
  granted_at timestamptz not null default now(),
  reason text not null check (char_length(btrim(reason)) between 1 and 500),
  revoked_by uuid references auth.users(id) on delete set null,
  revoked_at timestamptz,
  revoke_reason text check (revoke_reason is null or char_length(btrim(revoke_reason)) between 1 and 500),
  revision integer not null default 1 check (revision >= 1),
  idempotency_key text not null unique check (idempotency_key ~ '^[A-Za-z0-9_-]{8,100}$'),
  updated_at timestamptz not null default now(),
  constraint mcy_entitlements_subject check ((subject_kind = 'course' and course_item_id is not null and cohort_id is null)
    or (subject_kind = 'cohort' and cohort_id is not null and course_item_id is null)),
  constraint mcy_entitlements_period check (valid_until is null or valid_until > valid_from),
  constraint mcy_entitlements_revoked check ((status = 'revoked') = (revoked_at is not null))
);
-- One active row per learner and subject: renewal edits valid_until on that row; a revoked row stays revoked (new grant = new row).
create unique index mcy_entitlements_one_active_cohort on private.mcy_entitlements (user_id, cohort_id) where status = 'active' and cohort_id is not null;
create unique index mcy_entitlements_one_active_course on private.mcy_entitlements (user_id, course_item_id) where status = 'active' and course_item_id is not null;
create index mcy_entitlements_cohort_idx on private.mcy_entitlements (cohort_id) where cohort_id is not null;

alter table private.mcy_live_settings enable row level security;
alter table private.mcy_live_cohorts enable row level security;
alter table private.mcy_live_sessions enable row level security;
alter table private.mcy_live_meeting_links enable row level security;
alter table private.mcy_entitlements enable row level security;
revoke all on table private.mcy_live_settings, private.mcy_live_cohorts, private.mcy_live_sessions, private.mcy_live_meeting_links,
  private.mcy_entitlements from public, anon, authenticated, service_role;

-- 2. Guards: identity, subject, source and history do not change in place; closed rows stay closed; nothing is deleted by hand.
create function private.mcy_entitlements_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.id <> old.id or new.user_id <> old.user_id or new.subject_kind <> old.subject_kind
    or new.course_item_id is distinct from old.course_item_id or new.cohort_id is distinct from old.cohort_id
    or new.source <> old.source or new.valid_from <> old.valid_from or new.granted_at <> old.granted_at
    or new.idempotency_key <> old.idempotency_key or new.reason <> old.reason
    or (new.granted_by is distinct from old.granted_by and new.granted_by is not null)
    or (new.revoked_by is distinct from old.revoked_by and new.revoked_by is not null and old.status = 'revoked')
    or (old.status = 'revoked' and (new.status, new.valid_until, new.revoked_at, new.revoke_reason, new.revision)
        is distinct from (old.status, old.valid_until, old.revoked_at, old.revoke_reason, old.revision)) then
    raise exception using errcode = '42501', message = 'entitlement_change_not_allowed';
  end if;
  return new;
end $$;
create trigger mcy_entitlements_guard before update on private.mcy_entitlements for each row execute function private.mcy_entitlements_guard();

create function private.mcy_live_cohorts_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception using errcode = '42501', message = 'cohort_change_not_allowed'; end if;
  if new.id <> old.id or new.kind <> old.kind or new.created_at <> old.created_at
    or (new.created_by is distinct from old.created_by and new.created_by is not null)
    or (old.status in ('finished', 'cancelled') and (new.status, new.teacher_id, new.max_learners, new.title, new.revision)
        is distinct from (old.status, old.teacher_id, old.max_learners, old.title, old.revision)) then
    raise exception using errcode = '42501', message = 'cohort_change_not_allowed';
  end if;
  return new;
end $$;
create trigger mcy_live_cohorts_guard before update or delete on private.mcy_live_cohorts for each row execute function private.mcy_live_cohorts_guard();

create function private.mcy_live_sessions_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception using errcode = '42501', message = 'session_change_not_allowed'; end if;
  if new.id <> old.id or new.cohort_id <> old.cohort_id or new.seq <> old.seq or new.created_at <> old.created_at
    or (new.created_by is distinct from old.created_by and new.created_by is not null)
    or (old.status in ('held', 'cancelled') and (new.status, new.starts_at, new.duration_minutes, new.status_reason, new.revision)
        is distinct from (old.status, old.starts_at, old.duration_minutes, old.status_reason, old.revision)) then
    raise exception using errcode = '42501', message = 'session_change_not_allowed';
  end if;
  return new;
end $$;
create trigger mcy_live_sessions_guard before update or delete on private.mcy_live_sessions for each row execute function private.mcy_live_sessions_guard();

-- Row triggers do not fire on TRUNCATE, so each table also refuses it at statement level (even for the table owner).
create function private.mcy_live_no_truncate() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = '42501', message = 'truncate_not_allowed', detail = tg_table_name;
end $$;
create trigger mcy_live_settings_no_truncate before truncate on private.mcy_live_settings for each statement execute function private.mcy_live_no_truncate();
create trigger mcy_live_cohorts_no_truncate before truncate on private.mcy_live_cohorts for each statement execute function private.mcy_live_no_truncate();
create trigger mcy_live_sessions_no_truncate before truncate on private.mcy_live_sessions for each statement execute function private.mcy_live_no_truncate();
create trigger mcy_live_meeting_links_no_truncate before truncate on private.mcy_live_meeting_links for each statement execute function private.mcy_live_no_truncate();
create trigger mcy_entitlements_no_truncate before truncate on private.mcy_entitlements for each statement execute function private.mcy_live_no_truncate();

-- 3. Private helpers (no role may execute them directly).
create function private.mcy_live_is_owner(p_user uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from auth.users u where u.id = p_user and u.email_confirmed_at is not null)
    and exists (select 1 from private.role_assignments r where r.user_id = p_user and r.role = 'owner' and r.scope_type = 'global'
      and r.status = 'active' and r.starts_at <= pg_catalog.clock_timestamp() and (r.ends_at is null or r.ends_at > pg_catalog.clock_timestamp()))
$$;
create function private.mcy_live_is_teacher(p_user uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from auth.users u where u.id = p_user and u.email_confirmed_at is not null)
    and exists (select 1 from private.role_assignments r where r.user_id = p_user and r.role = 'teacher' and r.scope_type = 'global'
      and r.status = 'active' and r.starts_at <= pg_catalog.clock_timestamp() and (r.ends_at is null or r.ends_at > pg_catalog.clock_timestamp()))
    and exists (select 1 from public.teachers t where t.user_id = p_user and t.active)
$$;
-- 'owner' | 'teacher' | 'learner'. An unknown actor is refused; an ended staff role falls back to 'learner'.
create function private.mcy_live_actor(p_actor uuid) returns text language plpgsql stable set search_path = '' as $$
begin
  if p_actor is null or not exists (select 1 from auth.users u where u.id = p_actor) then
    raise exception using errcode = '42501', message = 'actor_required';
  end if;
  if private.mcy_live_is_owner(p_actor) then return 'owner'; end if;
  if private.mcy_live_is_teacher(p_actor) then return 'teacher'; end if;
  return 'learner';
end $$;
create function private.mcy_live_require_owner(p_actor uuid) returns void language plpgsql stable set search_path = '' as $$
begin
  if private.mcy_live_actor(p_actor) <> 'owner' then
    raise exception using errcode = '42501', message = 'owner_required';
  end if;
end $$;
-- Latest teacher_sharing event, same ordering as the existing consent functions.
create function private.mcy_live_sharing_current(p_user uuid, p_version text) returns boolean language sql stable set search_path = '' as $$
  select coalesce((select e.action = 'granted' and e.policy_version = p_version from private.consent_events e
    where e.user_id = p_user and e.purpose = 'teacher_sharing'
    order by e.occurred_at desc, e.created_at desc, e.id desc limit 1), false)
$$;
create function private.mcy_entitlement_state(p_status text, p_from timestamptz, p_until timestamptz) returns text language sql stable set search_path = '' as $$
  select case when p_status = 'revoked' then 'revoked'
    when p_until is not null and p_until <= pg_catalog.now() then 'expired'
    when p_from > pg_catalog.now() then 'scheduled' else 'active' end
$$;
create function private.mcy_live_audit(p_actor uuid, p_action text, p_table text, p_object uuid, p_reason text, p_metadata jsonb)
returns void language sql set search_path = '' as $$
  insert into private.audit_events (actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata)
  values (p_actor, 'user', p_action, 'private', p_table, p_object, 'success', p_reason, coalesce(p_metadata, '{}'::jsonb))
$$;
create function private.mcy_live_recent(p_actor uuid, p_action text) returns integer language sql stable set search_path = '' as $$
  select count(*)::integer from private.audit_events a
  where a.actor_id = p_actor and a.action = p_action and a.occurred_at > pg_catalog.now() - interval '24 hours'
$$;
create function private.mcy_entitlement_json(e private.mcy_entitlements) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'user_id', e.user_id, 'subject_kind', e.subject_kind, 'cohort_id', e.cohort_id,
    'course_item_id', e.course_item_id, 'source', e.source, 'valid_from', e.valid_from, 'valid_until', e.valid_until,
    'status', e.status, 'state', private.mcy_entitlement_state(e.status, e.valid_from, e.valid_until), 'granted_by', e.granted_by,
    'granted_at', e.granted_at, 'reason', e.reason, 'revoked_at', e.revoked_at, 'revoke_reason', e.revoke_reason, 'revision', e.revision)
$$;
create function private.mcy_live_cohort_json(c private.mcy_live_cohorts) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'kind', c.kind, 'title', c.title, 'teacher_id', c.teacher_id,
    'teacher_name', (select t.public_name from public.teachers t where t.user_id = c.teacher_id), 'max_learners', c.max_learners,
    'course_item_id', c.course_item_id, 'timezone', c.timezone, 'status', c.status, 'revision', c.revision, 'created_at', c.created_at)
$$;
-- Schedule only. p_staff adds the status reason and revision; the link itself is never included.
create function private.mcy_live_session_json(s private.mcy_live_sessions, p_staff boolean) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'cohort_id', s.cohort_id, 'seq', s.seq, 'starts_at', s.starts_at,
    'duration_minutes', s.duration_minutes, 'status', s.status,
    'has_link', exists (select 1 from private.mcy_live_meeting_links l where l.session_id = s.id))
    || case when p_staff then jsonb_build_object('status_reason', s.status_reason, 'revision', s.revision) else '{}'::jsonb end
$$;
create function private.mcy_live_active_count(p_cohort uuid, p_except uuid) returns integer language sql stable set search_path = '' as $$
  select count(*)::integer from private.mcy_entitlements e
  where e.cohort_id = p_cohort and e.status = 'active' and (e.valid_until is null or e.valid_until > pg_catalog.now())
    and (p_except is null or e.id <> p_except)
$$;

-- 4. Owner RPCs.
create function public.mcy_owner_live_settings_set(p_actor uuid, p_enabled boolean, p_teacher_sharing_version text, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s private.mcy_live_settings;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_enabled is null or p_expected_revision is null
    or (p_teacher_sharing_version is not null and p_teacher_sharing_version !~ '^[a-z0-9][a-z0-9.-]{2,80}$') then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  select * into s from private.mcy_live_settings where id = 1 for update;
  if s.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
  update private.mcy_live_settings set enabled = p_enabled, teacher_sharing_version = coalesce(p_teacher_sharing_version, teacher_sharing_version),
    revision = revision + 1, updated_by = p_actor, updated_at = pg_catalog.now() where id = 1 returning * into s;
  perform private.mcy_live_audit(p_actor, 'live.settings_update', 'mcy_live_settings', null, null,
    jsonb_build_object('enabled', s.enabled, 'teacher_sharing_version', s.teacher_sharing_version));
  return jsonb_build_object('enabled', s.enabled, 'teacher_sharing_version', s.teacher_sharing_version, 'revision', s.revision);
end $$;

create function public.mcy_owner_live_cohort_save(p_actor uuid, p_cohort_id uuid, p_kind text, p_title text, p_teacher_id uuid,
  p_max_learners integer, p_course_item_id text, p_status text, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c private.mcy_live_cohorts;
  v_title text := pg_catalog.btrim(p_title);
  v_max integer := p_max_learners;
begin
  perform private.mcy_live_require_owner(p_actor);
  if coalesce(p_kind, '') not in ('pt_1_1', 'group') or v_title is null or char_length(v_title) not between 1 and 120
    or p_teacher_id is null or (v_max is not null and v_max not between 1 and 500)
    or coalesce(p_status, '') not in ('open', 'active', 'finished', 'cancelled') or p_expected_revision is null then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  if p_kind = 'pt_1_1' then
    if v_max is null then v_max := 1; elsif v_max <> 1 then raise exception using errcode = '22023', message = 'pt_1_1_max_is_one'; end if;
  end if;
  if not private.mcy_live_is_teacher(p_teacher_id) then raise exception using errcode = '22023', message = 'teacher_not_active'; end if;
  if p_course_item_id is not null and not exists (select 1 from private.mcy_content_items i where i.item_id = p_course_item_id and i.kind = 'course_group') then
    raise exception using errcode = '22023', message = 'course_not_found';
  end if;

  if p_cohort_id is null then
    if p_expected_revision <> 0 then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
    if p_status not in ('open', 'active') then raise exception using errcode = '22023', message = 'invalid_request'; end if;
    insert into private.mcy_live_cohorts (kind, title, teacher_id, max_learners, course_item_id, status, created_by)
    values (p_kind, v_title, p_teacher_id, v_max, p_course_item_id, p_status, p_actor) returning * into c;
    perform private.mcy_live_audit(p_actor, 'live.cohort_create', 'mcy_live_cohorts', c.id, null,
      jsonb_build_object('kind', c.kind, 'teacher_id', c.teacher_id, 'max_learners', c.max_learners, 'course_item_id', c.course_item_id, 'status', c.status));
    return private.mcy_live_cohort_json(c);
  end if;

  select * into c from private.mcy_live_cohorts where id = p_cohort_id for update;
  if not found then raise exception using errcode = '22023', message = 'cohort_not_found'; end if;
  if c.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
  if c.kind <> p_kind then raise exception using errcode = '22023', message = 'cohort_kind_fixed'; end if;
  if c.status in ('finished', 'cancelled') then raise exception using errcode = 'PT409', message = 'cohort_closed'; end if;
  if v_max is not null and private.mcy_live_active_count(c.id, null) > v_max then
    raise exception using errcode = 'PT409', message = 'cohort_over_capacity';
  end if;
  update private.mcy_live_cohorts set title = v_title, teacher_id = p_teacher_id, max_learners = v_max, course_item_id = p_course_item_id,
    status = p_status, revision = revision + 1, updated_at = pg_catalog.now() where id = c.id returning * into c;
  perform private.mcy_live_audit(p_actor, 'live.cohort_update', 'mcy_live_cohorts', c.id, null,
    jsonb_build_object('teacher_id', c.teacher_id, 'max_learners', c.max_learners, 'course_item_id', c.course_item_id, 'status', c.status));
  return private.mcy_live_cohort_json(c);
end $$;

create function public.mcy_owner_entitlement_grant(p_actor uuid, p_user_id uuid, p_subject_kind text, p_subject_ref text, p_source text,
  p_valid_from timestamptz, p_valid_until timestamptz, p_reason text, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  e private.mcy_entitlements;
  c private.mcy_live_cohorts;
  v_cohort uuid;
  v_course text;
  v_from timestamptz := coalesce(p_valid_from, pg_catalog.now());
  v_reason text := pg_catalog.btrim(p_reason);
  v_limit integer;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_user_id is null or coalesce(p_subject_kind, '') not in ('course', 'cohort') or p_subject_ref is null
    or coalesce(p_idempotency_key, '') !~ '^[A-Za-z0-9_-]{8,100}$' or v_reason is null or char_length(v_reason) not between 1 and 500
    or coalesce(p_source, '') not in ('owner_grant', 'manual_transfer', 'play', 'web', 'promo') then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  if p_source not in ('owner_grant', 'manual_transfer') then raise exception using errcode = '22023', message = 'source_not_open'; end if;
  if (p_valid_until is not null and (p_valid_until <= v_from or p_valid_until <= pg_catalog.now()))
    or v_from > pg_catalog.now() + interval '366 days' then
    raise exception using errcode = '22023', message = 'invalid_period';
  end if;
  if p_subject_kind = 'cohort' then
    begin
      v_cohort := p_subject_ref::uuid;
    exception when invalid_text_representation then
      raise exception using errcode = '22023', message = 'invalid_request';
    end;
  else
    v_course := p_subject_ref;
  end if;

  -- Same key, same request: the first answer again. Same key, other request: conflict.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.entitlement-grant:' || p_idempotency_key, 0));
  select * into e from private.mcy_entitlements where idempotency_key = p_idempotency_key;
  if found then
    if e.user_id = p_user_id and e.subject_kind = p_subject_kind and e.source = p_source
      and e.cohort_id is not distinct from v_cohort and e.course_item_id is not distinct from v_course then
      return private.mcy_entitlement_json(e) || jsonb_build_object('replayed', true);
    end if;
    raise exception using errcode = 'PT409', message = 'idempotency_key_reused';
  end if;

  if not exists (select 1 from auth.users u where u.id = p_user_id and u.email_confirmed_at is not null) then
    raise exception using errcode = '22023', message = 'learner_not_found';
  end if;
  select s.owner_grant_daily_limit into v_limit from private.mcy_live_settings s where s.id = 1;
  if private.mcy_live_recent(p_actor, 'entitlement.grant') >= v_limit then
    raise exception using errcode = 'PT429', message = 'entitlement_limit_reached';
  end if;

  if v_cohort is not null then
    select * into c from private.mcy_live_cohorts where id = v_cohort for update;
    if not found then raise exception using errcode = '22023', message = 'cohort_not_found'; end if;
    if c.status in ('finished', 'cancelled') then raise exception using errcode = 'PT409', message = 'cohort_closed'; end if;
    if c.teacher_id = p_user_id then raise exception using errcode = '22023', message = 'teacher_cannot_enroll_own_cohort'; end if;
    if exists (select 1 from private.mcy_entitlements x where x.user_id = p_user_id and x.cohort_id = v_cohort and x.status = 'active') then
      raise exception using errcode = 'PT409', message = 'entitlement_exists';
    end if;
    if c.max_learners is not null and private.mcy_live_active_count(c.id, null) >= c.max_learners then
      raise exception using errcode = 'PT409', message = 'cohort_full';
    end if;
  else
    if not exists (select 1 from private.mcy_content_items i where i.item_id = v_course and i.kind = 'course_group') then
      raise exception using errcode = '22023', message = 'course_not_found';
    end if;
    if exists (select 1 from private.mcy_entitlements x where x.user_id = p_user_id and x.course_item_id = v_course and x.status = 'active') then
      raise exception using errcode = 'PT409', message = 'entitlement_exists';
    end if;
  end if;

  begin
    insert into private.mcy_entitlements (user_id, subject_kind, course_item_id, cohort_id, source, valid_from, valid_until, granted_by, reason, idempotency_key)
    values (p_user_id, p_subject_kind, v_course, v_cohort, p_source, v_from, p_valid_until, p_actor, v_reason, p_idempotency_key)
    returning * into e;
  exception when unique_violation then
    raise exception using errcode = 'PT409', message = 'entitlement_exists';
  end;
  perform private.mcy_live_audit(p_actor, 'entitlement.grant', 'mcy_entitlements', e.id, v_reason,
    jsonb_build_object('subject_kind', e.subject_kind, 'cohort_id', e.cohort_id, 'course_item_id', e.course_item_id, 'source', e.source,
      'valid_from', e.valid_from, 'valid_until', e.valid_until));
  return private.mcy_entitlement_json(e) || jsonb_build_object('replayed', false);
end $$;

-- Change the end date (extend, shorten, or remove it). Reviving an expired cohort seat checks capacity again.
create function public.mcy_owner_entitlement_update(p_actor uuid, p_entitlement_id uuid, p_valid_until timestamptz, p_reason text, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  e private.mcy_entitlements;
  c private.mcy_live_cohorts;
  v_before timestamptz;
  v_reason text := pg_catalog.btrim(p_reason);
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_entitlement_id is null or p_expected_revision is null or v_reason is null or char_length(v_reason) not between 1 and 500 then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  select * into e from private.mcy_entitlements where id = p_entitlement_id for update;
  if not found then raise exception using errcode = '22023', message = 'entitlement_not_found'; end if;
  if e.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
  if e.status = 'revoked' then raise exception using errcode = 'PT409', message = 'entitlement_revoked'; end if;
  if p_valid_until is not null and (p_valid_until <= e.valid_from or p_valid_until <= pg_catalog.now()) then
    raise exception using errcode = '22023', message = 'invalid_period';
  end if;
  if e.cohort_id is not null and e.valid_until is not null and e.valid_until <= pg_catalog.now() then
    select * into c from private.mcy_live_cohorts where id = e.cohort_id for update;
    if c.status in ('finished', 'cancelled') then raise exception using errcode = 'PT409', message = 'cohort_closed'; end if;
    if c.max_learners is not null and private.mcy_live_active_count(c.id, e.id) >= c.max_learners then
      raise exception using errcode = 'PT409', message = 'cohort_full';
    end if;
  end if;
  v_before := e.valid_until;
  update private.mcy_entitlements set valid_until = p_valid_until, revision = revision + 1, updated_at = pg_catalog.now()
  where id = e.id returning * into e;
  perform private.mcy_live_audit(p_actor, 'entitlement.update', 'mcy_entitlements', e.id, v_reason,
    jsonb_build_object('valid_until_before', v_before, 'valid_until_after', e.valid_until));
  return private.mcy_entitlement_json(e);
end $$;

create function public.mcy_owner_entitlement_revoke(p_actor uuid, p_entitlement_id uuid, p_reason text, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  e private.mcy_entitlements;
  v_reason text := pg_catalog.btrim(p_reason);
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_entitlement_id is null or p_expected_revision is null or v_reason is null or char_length(v_reason) not between 1 and 500 then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  select * into e from private.mcy_entitlements where id = p_entitlement_id for update;
  if not found then raise exception using errcode = '22023', message = 'entitlement_not_found'; end if;
  if e.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
  if e.status = 'revoked' then raise exception using errcode = 'PT409', message = 'entitlement_revoked'; end if;
  update private.mcy_entitlements set status = 'revoked', revoked_by = p_actor, revoked_at = pg_catalog.now(), revoke_reason = v_reason,
    revision = revision + 1, updated_at = pg_catalog.now() where id = e.id returning * into e;
  perform private.mcy_live_audit(p_actor, 'entitlement.revoke', 'mcy_entitlements', e.id, v_reason,
    jsonb_build_object('subject_kind', e.subject_kind, 'cohort_id', e.cohort_id, 'course_item_id', e.course_item_id));
  return private.mcy_entitlement_json(e);
end $$;

create function public.mcy_owner_entitlements_read(p_actor uuid, p_user_id uuid, p_cohort_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.mcy_live_require_owner(p_actor);
  return jsonb_build_object('entitlements', coalesce((select jsonb_agg(private.mcy_entitlement_json(e) order by e.granted_at desc, e.id)
    from private.mcy_entitlements e where e.id in (select x.id from private.mcy_entitlements x
      where (p_user_id is null or x.user_id = p_user_id) and (p_cohort_id is null or x.cohort_id = p_cohort_id)
      order by x.granted_at desc, x.id limit 500)), '[]'::jsonb));
end $$;

create function public.mcy_owner_live_audit_read(p_actor uuid, p_limit integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.mcy_live_require_owner(p_actor);
  return jsonb_build_object('events', coalesce((select jsonb_agg(jsonb_build_object('occurred_at', a.occurred_at, 'actor_id', a.actor_id,
      'action', a.action, 'object_table', a.object_table, 'object_id', a.object_id, 'reason', a.reason, 'metadata', a.metadata)
      order by a.occurred_at desc, a.id)
    from (select * from private.audit_events x where x.action like 'entitlement.%' or x.action like 'live.%'
      order by x.occurred_at desc, x.id limit least(greatest(coalesce(p_limit, 100), 1), 500)) a), '[]'::jsonb));
end $$;

-- 5. Owner or the cohort's teacher: sessions.
-- Create (p_session_id null, p_expected_revision 0) or change one session: a new time or length marks it 'rescheduled' and needs a
-- reason; a teacher may only move a session that starts more than 24 hours from now (Owner 29/11). p_meeting_url: null = unchanged,
-- '' = remove, otherwise an https link. A teacher sees "not found" for a cohort or session that is not theirs.
create function public.mcy_live_session_save(p_actor uuid, p_session_id uuid, p_cohort_id uuid, p_starts_at timestamptz,
  p_duration_minutes integer, p_meeting_url text, p_reason text, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.mcy_live_actor(p_actor);
  c private.mcy_live_cohorts;
  s private.mcy_live_sessions;
  v_url text := pg_catalog.btrim(p_meeting_url);
  v_reason text := nullif(pg_catalog.btrim(p_reason), '');
  v_moved boolean := false;
  v_link boolean := false;
  v_old_start timestamptz;
begin
  if v_role = 'learner' then raise exception using errcode = '42501', message = 'staff_required'; end if;
  if v_role = 'teacher' and not (select s2.enabled from private.mcy_live_settings s2 where s2.id = 1) then
    raise exception using errcode = '42501', message = 'feature_disabled';
  end if;
  if p_starts_at is null or p_duration_minutes is null or p_duration_minutes not between 15 and 240 or p_expected_revision is null
    or (v_url is not null and v_url <> '' and not private.mcy_live_meeting_url_ok(v_url))
    or (v_reason is not null and char_length(v_reason) > 500) then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;

  if p_session_id is null then
    if p_cohort_id is null then raise exception using errcode = '22023', message = 'invalid_request'; end if;
    select * into c from private.mcy_live_cohorts where id = p_cohort_id for update;
    if not found or (v_role = 'teacher' and c.teacher_id <> p_actor) then
      raise exception using errcode = '22023', message = 'cohort_not_found';
    end if;
    if c.status in ('finished', 'cancelled') then raise exception using errcode = 'PT409', message = 'cohort_closed'; end if;
    if p_expected_revision <> 0 then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
    if p_starts_at <= pg_catalog.now() or p_starts_at > pg_catalog.now() + interval '400 days' then
      raise exception using errcode = '22023', message = 'invalid_time';
    end if;
    if (select count(*) from private.mcy_live_sessions x where x.cohort_id = c.id) >= 200 then
      raise exception using errcode = 'PT409', message = 'too_many_sessions';
    end if;
    insert into private.mcy_live_sessions (cohort_id, seq, starts_at, duration_minutes, created_by)
    values (c.id, coalesce((select max(x.seq) from private.mcy_live_sessions x where x.cohort_id = c.id), 0) + 1, p_starts_at, p_duration_minutes, p_actor)
    returning * into s;
    if v_url is not null and v_url <> '' then
      insert into private.mcy_live_meeting_links (session_id, meeting_url, updated_by) values (s.id, v_url, p_actor);
    end if;
    perform private.mcy_live_audit(p_actor, 'live.session_create', 'mcy_live_sessions', s.id, v_reason,
      jsonb_build_object('cohort_id', c.id, 'seq', s.seq, 'starts_at', s.starts_at, 'duration_minutes', s.duration_minutes,
        'has_link', v_url is not null and v_url <> '', 'by_role', v_role));
    return private.mcy_live_session_json(s, true) || jsonb_build_object('changed', true);
  end if;

  select * into s from private.mcy_live_sessions where id = p_session_id for update;
  if found then select * into c from private.mcy_live_cohorts where id = s.cohort_id; end if;
  if s.id is null or (v_role = 'teacher' and c.teacher_id <> p_actor) then
    raise exception using errcode = '22023', message = 'session_not_found';
  end if;
  if s.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
  if s.status in ('held', 'cancelled') or c.status in ('finished', 'cancelled') then
    raise exception using errcode = 'PT409', message = 'session_closed';
  end if;
  v_moved := p_starts_at <> s.starts_at or p_duration_minutes <> s.duration_minutes;
  v_link := p_meeting_url is not null and v_url is distinct from (select l.meeting_url from private.mcy_live_meeting_links l where l.session_id = s.id)
    and not (v_url = '' and not exists (select 1 from private.mcy_live_meeting_links l where l.session_id = s.id));
  if v_moved then
    if v_reason is null then raise exception using errcode = '22023', message = 'reason_required'; end if;
    if p_starts_at <= pg_catalog.now() or p_starts_at > pg_catalog.now() + interval '400 days' then
      raise exception using errcode = '22023', message = 'invalid_time';
    end if;
    if v_role = 'teacher' and s.starts_at < pg_catalog.now() + interval '24 hours' then
      raise exception using errcode = 'PT409', message = 'reschedule_notice_too_short';
    end if;
    v_old_start := s.starts_at;
    update private.mcy_live_sessions set starts_at = p_starts_at, duration_minutes = p_duration_minutes, status = 'rescheduled',
      status_reason = v_reason, revision = revision + 1, updated_at = pg_catalog.now() where id = s.id returning * into s;
    perform private.mcy_live_audit(p_actor, 'live.session_reschedule', 'mcy_live_sessions', s.id, v_reason,
      jsonb_build_object('cohort_id', s.cohort_id, 'seq', s.seq, 'starts_at_before', v_old_start, 'starts_at_after', s.starts_at,
        'duration_minutes', s.duration_minutes, 'by_role', v_role));
  end if;
  if v_link then
    if v_url = '' then
      delete from private.mcy_live_meeting_links where session_id = s.id;
    else
      insert into private.mcy_live_meeting_links (session_id, meeting_url, updated_by) values (s.id, v_url, p_actor)
      on conflict (session_id) do update set meeting_url = excluded.meeting_url, updated_by = excluded.updated_by, updated_at = pg_catalog.now();
    end if;
    if not v_moved then
      update private.mcy_live_sessions set revision = revision + 1, updated_at = pg_catalog.now() where id = s.id returning * into s;
    end if;
    perform private.mcy_live_audit(p_actor, 'live.session_link_set', 'mcy_live_sessions', s.id, v_reason,
      jsonb_build_object('cohort_id', s.cohort_id, 'seq', s.seq, 'has_link', v_url <> '', 'by_role', v_role));
  end if;
  return private.mcy_live_session_json(s, true) || jsonb_build_object('changed', v_moved or v_link);
end $$;

-- Mark a session held (only after it started) or cancelled (reason required). Both are final.
create function public.mcy_live_session_set_status(p_actor uuid, p_session_id uuid, p_status text, p_reason text, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.mcy_live_actor(p_actor);
  c private.mcy_live_cohorts;
  s private.mcy_live_sessions;
  v_reason text := nullif(pg_catalog.btrim(p_reason), '');
  v_late boolean;
begin
  if v_role = 'learner' then raise exception using errcode = '42501', message = 'staff_required'; end if;
  if v_role = 'teacher' and not (select s2.enabled from private.mcy_live_settings s2 where s2.id = 1) then
    raise exception using errcode = '42501', message = 'feature_disabled';
  end if;
  if p_session_id is null or coalesce(p_status, '') not in ('held', 'cancelled') or p_expected_revision is null
    or (v_reason is not null and char_length(v_reason) > 500) then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  if p_status = 'cancelled' and v_reason is null then raise exception using errcode = '22023', message = 'reason_required'; end if;
  select * into s from private.mcy_live_sessions where id = p_session_id for update;
  if found then select * into c from private.mcy_live_cohorts where id = s.cohort_id; end if;
  if s.id is null or (v_role = 'teacher' and c.teacher_id <> p_actor) then
    raise exception using errcode = '22023', message = 'session_not_found';
  end if;
  if s.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
  if s.status in ('held', 'cancelled') then raise exception using errcode = 'PT409', message = 'session_closed'; end if;
  if p_status = 'held' and s.starts_at > pg_catalog.now() then raise exception using errcode = 'PT409', message = 'session_not_started'; end if;
  v_late := p_status = 'cancelled' and s.starts_at < pg_catalog.now() + interval '24 hours';
  update private.mcy_live_sessions set status = p_status, status_reason = v_reason, revision = revision + 1, updated_at = pg_catalog.now()
  where id = s.id returning * into s;
  perform private.mcy_live_audit(p_actor, case when p_status = 'held' then 'live.session_held' else 'live.session_cancel' end,
    'mcy_live_sessions', s.id, v_reason, jsonb_build_object('cohort_id', s.cohort_id, 'seq', s.seq, 'late_notice', v_late, 'by_role', v_role));
  return private.mcy_live_session_json(s, true);
end $$;

-- 6. Reads.
-- Owner: every cohort with its full roster. Teacher: own cohorts only; a learner appears only with current teacher_sharing consent
-- (display name, period, entitlement id; never user id or email); the rest is a count.
create function public.mcy_live_staff_read(p_actor uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.mcy_live_actor(p_actor);
  st private.mcy_live_settings;
begin
  if v_role = 'learner' then raise exception using errcode = '42501', message = 'staff_required'; end if;
  select * into st from private.mcy_live_settings where id = 1;
  if v_role = 'teacher' and not st.enabled then return jsonb_build_object('enabled', false, 'role', v_role); end if;
  return jsonb_build_object('enabled', st.enabled, 'role', v_role,
    'settings', case when v_role = 'owner' then jsonb_build_object('teacher_sharing_version', st.teacher_sharing_version,
      'owner_grant_daily_limit', st.owner_grant_daily_limit, 'link_read_daily_limit', st.link_read_daily_limit, 'revision', st.revision) end,
    'cohorts', coalesce((select jsonb_agg(private.mcy_live_cohort_json(c) || jsonb_build_object(
        'sessions', coalesce((select jsonb_agg(private.mcy_live_session_json(s, true) order by s.seq) from private.mcy_live_sessions s where s.cohort_id = c.id), '[]'::jsonb),
        'enrolled_count', (select count(*) from private.mcy_entitlements e where e.cohort_id = c.id and e.status = 'active'
          and private.mcy_entitlement_state(e.status, e.valid_from, e.valid_until) in ('active', 'scheduled')),
        'hidden_count', case when v_role = 'teacher' then (select count(*) from private.mcy_entitlements e where e.cohort_id = c.id and e.status = 'active'
          and private.mcy_entitlement_state(e.status, e.valid_from, e.valid_until) in ('active', 'scheduled')
          and not private.mcy_live_sharing_current(e.user_id, st.teacher_sharing_version)) else 0 end,
        'roster', coalesce((select jsonb_agg(case when v_role = 'owner' then jsonb_build_object('entitlement_id', e.id, 'user_id', e.user_id,
              'display_name', (select p.display_name from public.profiles p where p.user_id = e.user_id), 'valid_from', e.valid_from,
              'valid_until', e.valid_until, 'state', private.mcy_entitlement_state(e.status, e.valid_from, e.valid_until), 'revision', e.revision,
              'teacher_sharing', private.mcy_live_sharing_current(e.user_id, st.teacher_sharing_version))
            else jsonb_build_object('entitlement_id', e.id, 'display_name', (select p.display_name from public.profiles p where p.user_id = e.user_id),
              'valid_from', e.valid_from, 'valid_until', e.valid_until, 'state', private.mcy_entitlement_state(e.status, e.valid_from, e.valid_until)) end
            order by e.granted_at, e.id)
          from private.mcy_entitlements e where e.cohort_id = c.id and e.status = 'active'
            and private.mcy_entitlement_state(e.status, e.valid_from, e.valid_until) in ('active', 'scheduled')
            and (v_role = 'owner' or private.mcy_live_sharing_current(e.user_id, st.teacher_sharing_version))), '[]'::jsonb))
        order by c.created_at desc, c.id)
      from private.mcy_live_cohorts c where c.id in (select x.id from private.mcy_live_cohorts x where v_role = 'owner' or x.teacher_id = p_actor
        order by x.created_at desc, x.id limit 200)), '[]'::jsonb));
end $$;

-- Any signed-in account: only its own entitlements. Cohort details and the schedule (no link, no other learner) only while in force.
create function public.mcy_my_entitlements(p_actor uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.mcy_live_actor(p_actor);
  if not (select s.enabled from private.mcy_live_settings s where s.id = 1) then
    return jsonb_build_object('enabled', false, 'entitlements', '[]'::jsonb);
  end if;
  return jsonb_build_object('enabled', true, 'entitlements', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'subject_kind', e.subject_kind,
      'course_item_id', e.course_item_id, 'cohort_id', e.cohort_id, 'valid_from', e.valid_from, 'valid_until', e.valid_until,
      'state', private.mcy_entitlement_state(e.status, e.valid_from, e.valid_until),
      'cohort', case when e.cohort_id is not null and private.mcy_entitlement_state(e.status, e.valid_from, e.valid_until) in ('active', 'scheduled') then
        (select jsonb_build_object('title', c.title, 'kind', c.kind, 'status', c.status, 'timezone', c.timezone,
           'teacher_name', (select t.public_name from public.teachers t where t.user_id = c.teacher_id),
           'sessions', coalesce((select jsonb_agg(private.mcy_live_session_json(s, false) order by s.seq) from private.mcy_live_sessions s where s.cohort_id = c.id), '[]'::jsonb))
         from private.mcy_live_cohorts c where c.id = e.cohort_id) end)
      order by e.granted_at desc, e.id)
    from (select * from private.mcy_entitlements x where x.user_id = p_actor order by x.granted_at desc, x.id limit 100) e), '[]'::jsonb));
end $$;

-- The meeting link: Owner, the cohort's teacher, or a learner whose cohort entitlement is in force (not revoked, started, not
-- expired), and only for a session that is scheduled or rescheduled. One answer for "no such session" and "not yours".
create function public.mcy_live_meeting_link(p_actor uuid, p_session_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.mcy_live_actor(p_actor);
  st private.mcy_live_settings;
  s private.mcy_live_sessions;
  c private.mcy_live_cohorts;
  v_url text;
begin
  select * into st from private.mcy_live_settings where id = 1;
  if v_role <> 'owner' and not st.enabled then raise exception using errcode = '42501', message = 'feature_disabled'; end if;
  if v_role <> 'owner' and private.mcy_live_recent(p_actor, 'live.meeting_link_read') >= st.link_read_daily_limit then
    raise exception using errcode = 'PT429', message = 'link_limit_reached';
  end if;
  select * into s from private.mcy_live_sessions where id = p_session_id;
  if found then select * into c from private.mcy_live_cohorts where id = s.cohort_id; end if;
  select l.meeting_url into v_url from private.mcy_live_meeting_links l where l.session_id = s.id;
  if s.id is null or v_url is null or s.status not in ('scheduled', 'rescheduled') or c.status in ('finished', 'cancelled')
    or not (v_role = 'owner' or (v_role = 'teacher' and c.teacher_id = p_actor)
      or exists (select 1 from private.mcy_entitlements e where e.user_id = p_actor and e.cohort_id = c.id
        and private.mcy_entitlement_state(e.status, e.valid_from, e.valid_until) = 'active')) then
    raise exception using errcode = '42501', message = 'meeting_link_not_allowed';
  end if;
  perform private.mcy_live_audit(p_actor, 'live.meeting_link_read', 'mcy_live_sessions', s.id, null,
    jsonb_build_object('cohort_id', c.id, 'by_role', v_role));
  return jsonb_build_object('session_id', s.id, 'starts_at', s.starts_at, 'duration_minutes', s.duration_minutes, 'meeting_url', v_url);
end $$;

-- 7. Privileges.
revoke all on function private.mcy_entitlements_guard(), private.mcy_live_cohorts_guard(), private.mcy_live_sessions_guard(),
  private.mcy_live_no_truncate(), private.mcy_live_meeting_url_ok(text),
  private.mcy_live_is_owner(uuid), private.mcy_live_is_teacher(uuid), private.mcy_live_actor(uuid), private.mcy_live_require_owner(uuid),
  private.mcy_live_sharing_current(uuid, text), private.mcy_entitlement_state(text, timestamptz, timestamptz),
  private.mcy_live_audit(uuid, text, text, uuid, text, jsonb), private.mcy_live_recent(uuid, text),
  private.mcy_entitlement_json(private.mcy_entitlements), private.mcy_live_cohort_json(private.mcy_live_cohorts),
  private.mcy_live_session_json(private.mcy_live_sessions, boolean), private.mcy_live_active_count(uuid, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.mcy_owner_live_settings_set(uuid, boolean, text, integer),
  public.mcy_owner_live_cohort_save(uuid, uuid, text, text, uuid, integer, text, text, integer),
  public.mcy_owner_entitlement_grant(uuid, uuid, text, text, text, timestamptz, timestamptz, text, text),
  public.mcy_owner_entitlement_update(uuid, uuid, timestamptz, text, integer),
  public.mcy_owner_entitlement_revoke(uuid, uuid, text, integer),
  public.mcy_owner_entitlements_read(uuid, uuid, uuid), public.mcy_owner_live_audit_read(uuid, integer),
  public.mcy_live_session_save(uuid, uuid, uuid, timestamptz, integer, text, text, integer),
  public.mcy_live_session_set_status(uuid, uuid, text, text, integer),
  public.mcy_live_staff_read(uuid), public.mcy_my_entitlements(uuid), public.mcy_live_meeting_link(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.mcy_owner_live_settings_set(uuid, boolean, text, integer),
  public.mcy_owner_live_cohort_save(uuid, uuid, text, text, uuid, integer, text, text, integer),
  public.mcy_owner_entitlement_grant(uuid, uuid, text, text, text, timestamptz, timestamptz, text, text),
  public.mcy_owner_entitlement_update(uuid, uuid, timestamptz, text, integer),
  public.mcy_owner_entitlement_revoke(uuid, uuid, text, integer),
  public.mcy_owner_entitlements_read(uuid, uuid, uuid), public.mcy_owner_live_audit_read(uuid, integer),
  public.mcy_live_session_save(uuid, uuid, uuid, timestamptz, integer, text, text, integer),
  public.mcy_live_session_set_status(uuid, uuid, text, text, integer),
  public.mcy_live_staff_read(uuid), public.mcy_my_entitlements(uuid), public.mcy_live_meeting_link(uuid, uuid)
  to service_role;
