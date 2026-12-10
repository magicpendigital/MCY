-- APPLIED to staging mcy-staging on 2026-12-10 as remote version 20261210105531 (Owner's request 10/12; read-back OK: RLS on, no table privilege for anon/authenticated/service_role,
-- 17 private helpers without EXECUTE, 8 RPCs security definer, empty search_path, EXECUTE service_role only; switches OFF, no rows). Never `supabase db push`.
-- Plan: plans/active/2026-12-11-lc1a-notifications-backend.md (R3), slice LC1a of plans/active/2026-12-05-lc1-reminders.md
-- (Owner answered its section 12 on 5/12: "tất cả theo phương án đề xuất").
-- Rehearsal: tests/lc1a-notifications-rehearsal.cjs (PGlite, one connection: it cannot prove concurrent behaviour).
--
-- LC1a: IN-APP notifications for the live classes of 20261203141401 (LC0). No email, no scheduler, no push: nothing here sends
-- anything anywhere. Expand-only: three new private tables, private helpers, service-only RPCs.
--  * Derived, never pushed by LC0: LC0 objects are read only (no trigger, no changed body, no foreign key to an LC0 table, no LC0
--    row lock), so an LC1 fault can never break a move, cancel or grant. Notifications are MATERIALISED ON READ: a person's own
--    list / unread / mark-read / prefs RPC first runs private.mcy_notify_materialise(person), which inserts what is due (insert ..
--    on conflict (recipient_id, dedupe_key) do nothing) and cancels items that are no longer true (session moved again or
--    cancelled, access ended, consent or preference off, staff role ended, link now set). It reads the current LC0 state and the
--    LC0 audit rows (live.session_reschedule, live.session_cancel, live.cohort_create / live.cohort_update) written after the
--    switch was turned on (enabled_at): nothing that happened before is ever announced.
--  * Catalogue (prefix = audience): class.* for a learner whose cohort entitlement is in force; teach.* for the cohort's current
--    teacher; owner.* for a live Owner. Transactional items (class.session_moved, class.session_cancelled, class.cohort_changed,
--    class.enrolled) need no consent and cannot be switched off (Owner 25-26/11). Reminders (class.reminder_day 24 hours ahead,
--    class.access_ending 7 days ahead plus 1 day for PT 1-1 with sessions left, class.pt_left one left / used up) need the latest
--    'notifications' consent event to be 'granted' at the version in the settings row (default 'notifications-review-0.2', Owner
--    5/12 question 7: people who agreed to 0.1 must agree again) AND the person's preference. Staff items (teach.tomorrow with the
--    link state read live, teach.learner_joined, teach.changed_by_owner, owner.link_missing within 12 hours) need no consent.
--    class.reminder_hour and owner.delivery_problem are email-only (LC1b) and are not in this catalogue.
--  * Payload holds only codes, session numbers and times (a closed key list, scalar values, checked by the table). Never a name,
--    an email, a meeting link, a status reason or an Owner note. Prose is the UI's job. The read adds, at read time only: the
--    cohort title, has_link (a boolean, never the link) for teach.tomorrow / owner.link_missing, and for teach.learner_joined the
--    learner's display name and entitlement id only while that learner's teacher_sharing consent is current (the rule of
--    mcy_live_staff_read); otherwise the item names the cohort only.
--  * Limit (Owner 5/12 question 8): at most in_app_daily_per_user (default 10, Owner-changeable 1..50) items per person per
--    Asia/Ho_Chi_Minh calendar day. Items past it are stored 'folded' (deduplicated, never shown one by one); the read returns how
--    many per day so the UI can say "and N other changes".
--  * Retention (question 10): items older than 90 days are deleted at the person's next read; public.mcy_notify_purge_expired is a
--    service-only sweep for people who never read. NOTHING CALLS IT YET (LC1b chooses the timer).
--  * Switch: private.mcy_notify_settings.in_app_enabled, default OFF, AND private.mcy_live_settings.enabled. While either is off the
--    reads answer {"enabled": false} and the writes refuse with 42501 feature_disabled; nothing is created. Nothing that happened
--    while EITHER switch was off is announced later: the window starts at the later of enabled_at (LC1 switched on) and the
--    moment LC0 was last switched on (private.mcy_notify_live_since, read from LC0's live.settings_update audit rows).
-- Codes: business conflicts PT409 (never 40001/40P01, INC-002); actor/role 42501; malformed input 22023.
-- Tables live in private with RLS on, no policy, and every privilege revoked from public, anon, authenticated and service_role;
-- TRUNCATE is refused by a statement trigger. RPCs are public.mcy_*notify*, security definer with an empty search_path and
-- qualified objects, EXECUTE for service_role only; the actor id (from the caller's verified JWT, passed by Edge) is re-checked
-- inside every function that has one. Each person's RPCs take one advisory lock on that person first (materialise, mark-read and
-- prefs-set all start with it), so they never deadlock on that person's rows; LC0 rows are never locked.
do $guard$
begin
  if to_regclass('private.audit_events') is null or to_regclass('private.consent_events') is null
    or to_regclass('private.mcy_live_settings') is null or to_regclass('private.mcy_live_cohorts') is null
    or to_regclass('private.mcy_live_sessions') is null or to_regclass('private.mcy_live_meeting_links') is null
    or to_regclass('private.mcy_entitlements') is null or to_regclass('public.profiles') is null then
    raise exception 'notifications: prerequisites missing (20261203141401_entitlements_and_cohorts.sql must be applied first)' using errcode = '55000';
  end if;
  -- Drift guard. Who may read: the four role helpers of 20261203141401 (same md5 as 20261208172747) and the two state helpers.
  -- What is derived: the audit metadata shape written by the LC0 RPCs below (seq, starts_at_before/after, duration_minutes,
  -- late_notice, by_role, teacher_id, status, and 'enabled' of live.settings_update through mcy_live_settings_json). md5 of
  -- pg_get_functiondef as replayed by the rehearsal; a changed body (LC2 or any later edit) stops the apply until this migration
  -- is reviewed against it.
  if pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('private.mcy_live_actor(uuid)'))) is distinct from 'c78f8ebf29d845ae7c5967925fea2c0c' then
    raise exception 'notifications: drift in private.mcy_live_actor' using errcode = '55000';
  end if;
  if pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('private.mcy_live_require_owner(uuid)'))) is distinct from '2de48e46f493117e0ff075c9e2d82852' then
    raise exception 'notifications: drift in private.mcy_live_require_owner' using errcode = '55000';
  end if;
  if pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('private.mcy_live_is_owner(uuid)'))) is distinct from '2b03840911448f2537e5c4d1b5d02346' then
    raise exception 'notifications: drift in private.mcy_live_is_owner' using errcode = '55000';
  end if;
  if pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('private.mcy_live_is_teacher(uuid)'))) is distinct from '300e87f4c329252b49668023b67c6efa' then
    raise exception 'notifications: drift in private.mcy_live_is_teacher' using errcode = '55000';
  end if;
  if pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('private.mcy_entitlement_state(text,timestamptz,timestamptz)'))) is distinct from '8fa433b4fae1b9f72d3f1e1869552f3b' then
    raise exception 'notifications: drift in private.mcy_entitlement_state' using errcode = '55000';
  end if;
  if pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('private.mcy_live_sharing_current(uuid,text)'))) is distinct from 'dc94e653892136af8b4bafd45cbb67d8' then
    raise exception 'notifications: drift in private.mcy_live_sharing_current' using errcode = '55000';
  end if;
  if pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('public.mcy_live_session_save(uuid,uuid,uuid,timestamptz,integer,text,text,integer)'))) is distinct from '8c9ecf13c048b896ad1881d3d1940ce0' then
    raise exception 'notifications: drift in public.mcy_live_session_save' using errcode = '55000';
  end if;
  if pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('public.mcy_live_session_set_status(uuid,uuid,text,text,integer)'))) is distinct from '99cb6bdeff0bffa6772976c79fdcc212' then
    raise exception 'notifications: drift in public.mcy_live_session_set_status' using errcode = '55000';
  end if;
  if pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('public.mcy_owner_live_cohort_save(uuid,uuid,text,text,uuid,integer,text,integer,integer,text,integer)'))) is distinct from '7793c73aba72cce60991d843c2bd7e5d' then
    raise exception 'notifications: drift in public.mcy_owner_live_cohort_save' using errcode = '55000';
  end if;
  if pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('public.mcy_owner_live_settings_set(uuid,boolean,text,integer,integer,integer,integer,integer)'))) is distinct from '03e59446d2464c1c37494041255d7470' then
    raise exception 'notifications: drift in public.mcy_owner_live_settings_set' using errcode = '55000';
  end if;
  if pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('private.mcy_live_settings_json(private.mcy_live_settings)'))) is distinct from 'a1580247dff2ab44810f61c74a8dee63' then
    raise exception 'notifications: drift in private.mcy_live_settings_json' using errcode = '55000';
  end if;
  if to_regclass('private.mcy_notify_settings') is not null or to_regclass('private.mcy_notifications') is not null
    or to_regclass('private.mcy_notify_prefs') is not null then
    raise exception 'notifications: already applied' using errcode = '55000';
  end if;
end $guard$;

-- 1. Tables.
create table private.mcy_notify_settings (
  id smallint primary key default 1 check (id = 1),
  in_app_enabled boolean not null default false,
  -- Set to now() each time the switch goes from off to on; nothing that happened before it (or before LC0 was last switched on,
  -- private.mcy_notify_live_since) is announced.
  enabled_at timestamptz,
  -- The 'notifications' consent version a reminder needs (draft wording, Owner review pending).
  consent_version text not null default 'notifications-review-0.2' check (consent_version ~ '^[a-z0-9][a-z0-9.-]{2,80}$'),
  in_app_daily_per_user integer not null default 10 check (in_app_daily_per_user between 1 and 50),
  revision integer not null default 1 check (revision >= 1),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint mcy_notify_settings_enabled_at check (not in_app_enabled or enabled_at is not null)
);
insert into private.mcy_notify_settings (id) values (1);

create table private.mcy_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('class.session_moved', 'class.session_cancelled', 'class.cohort_changed', 'class.enrolled',
    'class.reminder_day', 'class.access_ending', 'class.pt_left', 'teach.tomorrow', 'teach.learner_joined', 'teach.changed_by_owner',
    'owner.link_missing')),
  subject_kind text not null check (subject_kind in ('session', 'cohort', 'entitlement')),
  -- Ids of LC0 rows, deliberately without a foreign key (no RI trigger on LC0 tables). Cohorts and sessions are never deleted;
  -- an entitlement goes with its learner's account, and so do that learner's items.
  subject_id uuid not null,
  cohort_id uuid not null,
  dedupe_key text not null check (char_length(dedupe_key) <= 160 and dedupe_key ~ '^[a-z_.]+(:[a-z0-9-]+){1,3}$'),
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'
    and (payload - array['seq', 'starts_at', 'starts_at_before', 'starts_at_after', 'duration_minutes', 'late_notice', 'change',
      'valid_until', 'window', 'remaining']) = '{}'::jsonb
    and not jsonb_path_exists(payload, 'strict $.* ? (@.type() == "object" || @.type() == "array")')
    and pg_column_size(payload) <= 512),
  state text not null default 'shown' check (state in ('shown', 'folded', 'cancelled')),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  cancelled_at timestamptz,
  constraint mcy_notifications_cancelled check ((state = 'cancelled') = (cancelled_at is not null)),
  constraint mcy_notifications_once unique (recipient_id, dedupe_key)
);
create index mcy_notifications_recipient_idx on private.mcy_notifications (recipient_id, created_at desc, id desc);
create index mcy_notifications_created_idx on private.mcy_notifications (created_at);

-- No row = the defaults. They matter only while the person's 'notifications' consent is current.
create table private.mcy_notify_prefs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  reminder_day boolean not null default true,
  access_ending boolean not null default true,
  pt_left boolean not null default true,
  revision integer not null default 1 check (revision >= 1),
  updated_at timestamptz not null default now()
);

alter table private.mcy_notify_settings enable row level security;
alter table private.mcy_notifications enable row level security;
alter table private.mcy_notify_prefs enable row level security;
revoke all on table private.mcy_notify_settings, private.mcy_notifications, private.mcy_notify_prefs
  from public, anon, authenticated, service_role;

-- 2. Guards: an item's identity and payload never change; 'cancelled' is final; 'shown' and 'folded' never swap.
create function private.mcy_notifications_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.id <> old.id or new.recipient_id <> old.recipient_id or new.kind <> old.kind or new.subject_kind <> old.subject_kind
    or new.subject_id <> old.subject_id or new.cohort_id <> old.cohort_id or new.dedupe_key <> old.dedupe_key
    or new.payload <> old.payload or new.created_at <> old.created_at
    or (old.state = 'cancelled' and (new.state, new.cancelled_at) is distinct from (old.state, old.cancelled_at))
    or (old.state <> 'cancelled' and new.state not in (old.state, 'cancelled')) then
    raise exception using errcode = '42501', message = 'notification_change_not_allowed';
  end if;
  return new;
end $$;
create trigger mcy_notifications_guard before update on private.mcy_notifications for each row execute function private.mcy_notifications_guard();

create function private.mcy_notify_no_truncate() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = '42501', message = 'truncate_not_allowed', detail = tg_table_name;
end $$;
create trigger mcy_notify_settings_no_truncate before truncate on private.mcy_notify_settings for each statement execute function private.mcy_notify_no_truncate();
create trigger mcy_notifications_no_truncate before truncate on private.mcy_notifications for each statement execute function private.mcy_notify_no_truncate();
create trigger mcy_notify_prefs_no_truncate before truncate on private.mcy_notify_prefs for each statement execute function private.mcy_notify_no_truncate();

-- 3. Private helpers (no role may execute them directly).
-- Latest 'notifications' event, same ordering as the existing consent functions.
create function private.mcy_notify_consent_current(p_user uuid, p_version text) returns boolean language sql stable set search_path = '' as $$
  select coalesce((select e.action = 'granted' and e.policy_version = p_version from private.consent_events e
    where e.user_id = p_user and e.purpose = 'notifications'
    order by e.occurred_at desc, e.created_at desc, e.id desc limit 1), false)
$$;
-- Both switches: LC1 in-app AND LC0 live classes.
create function private.mcy_notify_open() returns boolean language sql stable set search_path = '' as $$
  select coalesce((select n.in_app_enabled from private.mcy_notify_settings n where n.id = 1), false)
    and coalesce((select l.enabled from private.mcy_live_settings l where l.id = 1), false)
$$;
-- When LC0 was last switched on: the latest live.settings_update audit row with enabled true whose previous row did not have it
-- (the first such row included). If no audit row says so (switched on outside the RPC), the settings row's updated_at, the latest
-- change known. Only public.mcy_owner_live_settings_set switches LC0 (both guarded by md5 above).
create function private.mcy_notify_live_since() returns timestamptz language sql stable set search_path = '' as $$
  select coalesce(
    (select max(x.occurred_at) from (
      select a.occurred_at, a.metadata ->> 'enabled' as e,
        pg_catalog.lag(a.metadata ->> 'enabled') over (order by a.occurred_at, a.created_at, a.id) as pe
      from private.audit_events a where a.object_table = 'mcy_live_settings' and a.object_id is null
        and a.action = 'live.settings_update' and a.outcome = 'success') x
      where x.e = 'true' and x.pe is distinct from 'true'),
    (select l.updated_at from private.mcy_live_settings l where l.id = 1))
$$;
create function private.mcy_notify_in_scope(p_kind text, p_scope text) returns boolean language sql immutable set search_path = '' as $$
  select (p_scope = 'learner' and p_kind like 'class.%') or (p_scope = 'staff' and (p_kind like 'teach.%' or p_kind like 'owner.%'))
$$;
create function private.mcy_notify_epoch(p_at timestamptz) returns text language sql immutable set search_path = '' as $$
  select pg_catalog.floor(pg_catalog.date_part('epoch', p_at))::bigint::text
$$;
-- Values copied from LC0 audit metadata are kept only when they have the expected JSON type (strings at most 40 characters).
create function private.mcy_notify_ts(p jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select case when pg_catalog.jsonb_typeof(p) = 'string' and pg_catalog.char_length(p #>> '{}') <= 40 then p end
$$;
create function private.mcy_notify_num(p jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select case when pg_catalog.jsonb_typeof(p) = 'number' then p end
$$;
create function private.mcy_notify_flag(p jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select case when pg_catalog.jsonb_typeof(p) = 'boolean' then p end
$$;
-- The person's cohort entitlements in force (active or scheduled), with the cohort fields the producers need.
create function private.mcy_notify_ent(p_user uuid)
returns table (entitlement_id uuid, cohort_id uuid, valid_from timestamptz, valid_until timestamptz, granted_at timestamptz, state text,
  cohort_kind text, cohort_status text, paid_sessions integer)
language sql stable set search_path = '' as $$
  select e.id, e.cohort_id, e.valid_from, e.valid_until, e.granted_at, private.mcy_entitlement_state(e.status, e.valid_from, e.valid_until),
    c.kind, c.status, c.paid_sessions
  from private.mcy_entitlements e join private.mcy_live_cohorts c on c.id = e.cohort_id
  where e.user_id = p_user and e.subject_kind = 'cohort' and e.status = 'active'
    and private.mcy_entitlement_state(e.status, e.valid_from, e.valid_until) in ('active', 'scheduled')
$$;
-- PT 1-1: the Owner-set paid sessions minus the sessions marked held.
create function private.mcy_notify_pt_remaining(p_cohort uuid, p_paid integer) returns integer language sql stable set search_path = '' as $$
  select p_paid - (select count(*)::integer from private.mcy_live_sessions s where s.cohort_id = p_cohort and s.status = 'held')
$$;
-- When p_user last became the cohort's teacher (from the LC0 cohort audit rows): a teacher is told only about what happened in
-- their cohort after they took it over. '-infinity' if no row says so.
create function private.mcy_notify_teacher_since(p_cohort uuid, p_user uuid) returns timestamptz language sql stable set search_path = '' as $$
  select coalesce(max(x.occurred_at), '-infinity'::timestamptz) from (
    select a.occurred_at, a.metadata ->> 'teacher_id' as t,
      pg_catalog.lag(a.metadata ->> 'teacher_id') over (order by a.occurred_at, a.created_at, a.id) as pt
    from private.audit_events a where a.object_table = 'mcy_live_cohorts' and a.object_id = p_cohort
      and a.action in ('live.cohort_create', 'live.cohort_update') and a.outcome = 'success') x
  where x.t = p_user::text and x.pt is distinct from x.t
$$;
create function private.mcy_notify_lock(p_user uuid) returns void language sql set search_path = '' as $$
  select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy_notify:' || p_user::text, 0))
$$;
create function private.mcy_notify_settings_json(s private.mcy_notify_settings) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('in_app_enabled', s.in_app_enabled, 'enabled_at', s.enabled_at, 'consent_version', s.consent_version,
    'in_app_daily_per_user', s.in_app_daily_per_user, 'revision', s.revision, 'updated_at', s.updated_at,
    'live_enabled', coalesce((select l.enabled from private.mcy_live_settings l where l.id = 1), false))
$$;

-- Create what is due for one person and cancel what is no longer true. Called with the person's advisory lock held and both
-- switches on. Reads LC0 only. p_role is private.mcy_live_actor(p_user), computed by the caller.
create function private.mcy_notify_materialise(p_user uuid, p_role text) returns void language plpgsql set search_path = '' as $$
declare
  st private.mcy_notify_settings;
  v_now timestamptz := pg_catalog.now();
  v_since timestamptz;
  v_consent boolean;
  v_day boolean := true;
  v_access boolean := true;
  v_pt boolean := true;
  v_staff boolean := p_role in ('teacher', 'owner');
  v_owner boolean := p_role = 'owner';
  v_used integer;
  v_id uuid;
  v_at timestamptz;
  r record;
begin
  select * into st from private.mcy_notify_settings where id = 1;
  -- Nothing older than either switch being turned on, nor than the retention window (so a purged item never comes back).
  v_since := greatest(st.enabled_at, private.mcy_notify_live_since(), v_now - interval '90 days');
  v_consent := private.mcy_notify_consent_current(p_user, st.consent_version);
  select p.reminder_day, p.access_ending, p.pt_left into v_day, v_access, v_pt from private.mcy_notify_prefs p where p.user_id = p_user;
  v_day := coalesce(v_day, true); v_access := coalesce(v_access, true); v_pt := coalesce(v_pt, true);

  -- Retention: the person's own items older than 90 days.
  delete from private.mcy_notifications n where n.recipient_id = p_user and n.created_at < v_now - interval '90 days';

  -- Cancel what is no longer true (history items stay: a past move or cancel is still a fact).
  update private.mcy_notifications n set state = 'cancelled', cancelled_at = v_now
  where n.recipient_id = p_user and n.state <> 'cancelled' and (
    (n.kind like 'class.%' and not exists (select 1 from private.mcy_notify_ent(p_user) en where en.cohort_id = n.cohort_id))
    or (n.kind in ('class.reminder_day', 'class.access_ending', 'class.pt_left') and not v_consent)
    or (n.kind = 'class.reminder_day' and (not v_day or not exists (select 1 from private.mcy_live_sessions s
        join private.mcy_live_cohorts c on c.id = s.cohort_id
        where s.id = n.subject_id and s.status in ('scheduled', 'rescheduled') and c.status in ('open', 'active')
          and s.starts_at = (n.payload ->> 'starts_at')::timestamptz)))
    or (n.kind = 'class.access_ending' and (not v_access or not exists (select 1 from private.mcy_notify_ent(p_user) en
        where en.entitlement_id = n.subject_id and en.state = 'active' and en.valid_until = (n.payload ->> 'valid_until')::timestamptz)))
    or (n.kind = 'class.pt_left' and not v_pt)
    or (n.kind like 'teach.%' and not v_staff)
    or (n.kind like 'owner.%' and not v_owner)
    or (n.kind = 'teach.tomorrow' and not exists (select 1 from private.mcy_live_sessions s join private.mcy_live_cohorts c on c.id = s.cohort_id
        where s.id = n.subject_id and c.teacher_id = p_user and s.status in ('scheduled', 'rescheduled') and c.status in ('open', 'active')
          and s.starts_at = (n.payload ->> 'starts_at')::timestamptz))
    or (n.kind = 'teach.learner_joined' and not exists (select 1 from private.mcy_entitlements e join private.mcy_live_cohorts c on c.id = e.cohort_id
        where e.id = n.subject_id and c.teacher_id = p_user and e.status = 'active'
          and private.mcy_entitlement_state(e.status, e.valid_from, e.valid_until) in ('active', 'scheduled')))
    or (n.kind = 'owner.link_missing' and not exists (select 1 from private.mcy_live_sessions s join private.mcy_live_cohorts c on c.id = s.cohort_id
        where s.id = n.subject_id and s.status in ('scheduled', 'rescheduled') and c.status in ('open', 'active')
          and s.starts_at = (n.payload ->> 'starts_at')::timestamptz
          and not exists (select 1 from private.mcy_live_meeting_links l where l.session_id = s.id))));

  select count(*)::integer into v_used from private.mcy_notifications n
  where n.recipient_id = p_user and n.state <> 'folded'
    and n.created_at >= (pg_catalog.date_trunc('day', v_now at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh');

  -- Due items, transactional first (prio 1), then staff operations (2), then reminders (3); oldest first within a priority.
  for r in
    select * from (
      -- Learner: enrolled after the switch.
      select 'class.enrolled'::text as kind, 'entitlement'::text as subject_kind, en.entitlement_id as subject_id, en.cohort_id,
        'class.enrolled:' || en.entitlement_id::text as dedupe_key, '{}'::jsonb as payload, 1 as prio, en.granted_at as due_at
      from private.mcy_notify_ent(p_user) en where en.granted_at >= v_since
      union all
      -- Learner: a session of their cohort moved / cancelled after both the switch and their enrolment.
      select case when a.action = 'live.session_cancel' then 'class.session_cancelled' else 'class.session_moved' end, 'session', s.id, s.cohort_id,
        case when a.action = 'live.session_cancel' then 'class.session_cancelled:' else 'class.session_moved:' end || s.id::text || ':' || a.id::text,
        case when a.action = 'live.session_cancel'
          then jsonb_build_object('seq', s.seq, 'starts_at', s.starts_at, 'late_notice', private.mcy_notify_flag(a.metadata -> 'late_notice'))
          else jsonb_build_object('seq', s.seq, 'starts_at_before', private.mcy_notify_ts(a.metadata -> 'starts_at_before'),
            'starts_at_after', private.mcy_notify_ts(a.metadata -> 'starts_at_after'),
            'duration_minutes', private.mcy_notify_num(a.metadata -> 'duration_minutes')) end,
        1, a.occurred_at
      from private.mcy_notify_ent(p_user) en
      join private.mcy_live_sessions s on s.cohort_id = en.cohort_id
      join private.audit_events a on a.object_table = 'mcy_live_sessions' and a.object_id = s.id
      where a.action in ('live.session_reschedule', 'live.session_cancel') and a.outcome = 'success'
        and a.occurred_at >= greatest(v_since, en.granted_at)
      union all
      -- Learner: the whole cohort cancelled, or its teacher changed.
      select 'class.cohort_changed', 'cohort', en.cohort_id, en.cohort_id, 'class.cohort_changed:' || en.cohort_id::text || ':' || x.id::text,
        jsonb_build_object('change', case when x.metadata ->> 'teacher_id' is distinct from x.prev ->> 'teacher_id' then 'teacher' else 'cancelled' end),
        1, x.occurred_at
      from private.mcy_notify_ent(p_user) en
      cross join lateral (select a.id, a.occurred_at, a.metadata,
          pg_catalog.lag(a.metadata) over (order by a.occurred_at, a.created_at, a.id) as prev
        from private.audit_events a where a.object_table = 'mcy_live_cohorts' and a.object_id = en.cohort_id
          and a.action in ('live.cohort_create', 'live.cohort_update') and a.outcome = 'success') x
      where x.prev is not null and x.occurred_at >= greatest(v_since, en.granted_at)
        and ((x.metadata ->> 'teacher_id' is distinct from x.prev ->> 'teacher_id')
          or (x.metadata ->> 'status' = 'cancelled' and x.prev ->> 'status' is distinct from 'cancelled'))
      union all
      -- Teacher: the Owner moved or cancelled a session of my cohort.
      select 'teach.changed_by_owner', 'session', s.id, s.cohort_id, 'teach.changed_by_owner:' || a.id::text,
        case when a.action = 'live.session_cancel' then jsonb_build_object('change', 'cancelled', 'seq', s.seq, 'starts_at', s.starts_at)
          else jsonb_build_object('change', 'moved', 'seq', s.seq, 'starts_at_before', private.mcy_notify_ts(a.metadata -> 'starts_at_before'),
            'starts_at_after', private.mcy_notify_ts(a.metadata -> 'starts_at_after')) end,
        1, a.occurred_at
      from private.mcy_live_cohorts c
      join private.mcy_live_sessions s on s.cohort_id = c.id
      join private.audit_events a on a.object_table = 'mcy_live_sessions' and a.object_id = s.id
      where v_staff and c.teacher_id = p_user and a.action in ('live.session_reschedule', 'live.session_cancel') and a.outcome = 'success'
        and a.occurred_at >= greatest(v_since, private.mcy_notify_teacher_since(c.id, p_user))
        and a.metadata ->> 'by_role' = 'owner' and a.actor_id is distinct from p_user
      union all
      -- Teacher: someone else gave me a cohort, took one from me, or cancelled one of mine.
      select 'teach.changed_by_owner', 'cohort', x.object_id, x.object_id, 'teach.changed_by_owner:' || x.id::text,
        jsonb_build_object('change', case when x.metadata ->> 'teacher_id' is distinct from x.prev ->> 'teacher_id'
          then case when x.metadata ->> 'teacher_id' = p_user::text then 'assigned' else 'unassigned' end else 'cohort_cancelled' end),
        1, x.occurred_at
      from (select a.id, a.object_id, a.occurred_at, a.actor_id, a.metadata,
          pg_catalog.lag(a.metadata) over (partition by a.object_id order by a.occurred_at, a.created_at, a.id) as prev
        from private.audit_events a where v_staff and a.object_table = 'mcy_live_cohorts'
          and a.action in ('live.cohort_create', 'live.cohort_update') and a.outcome = 'success') x
      where x.prev is not null and x.occurred_at >= v_since and x.actor_id is distinct from p_user
        and (x.metadata ->> 'teacher_id' = p_user::text or x.prev ->> 'teacher_id' = p_user::text)
        and ((x.metadata ->> 'teacher_id' is distinct from x.prev ->> 'teacher_id')
          or (x.metadata ->> 'status' = 'cancelled' and x.prev ->> 'status' is distinct from 'cancelled'))
      union all
      -- Teacher: a session of mine starts within 24 hours (the link state is read live at read time).
      select 'teach.tomorrow', 'session', s.id, s.cohort_id, 'teach.tomorrow:' || s.id::text || ':' || private.mcy_notify_epoch(s.starts_at),
        jsonb_build_object('seq', s.seq, 'starts_at', s.starts_at, 'duration_minutes', s.duration_minutes), 2, s.starts_at - interval '24 hours'
      from private.mcy_live_cohorts c join private.mcy_live_sessions s on s.cohort_id = c.id
      where v_staff and c.teacher_id = p_user and c.status in ('open', 'active') and s.status in ('scheduled', 'rescheduled')
        and s.starts_at > v_now and s.starts_at <= v_now + interval '24 hours'
      union all
      -- Teacher: a learner was enrolled in my cohort after the switch (the name only at read time, only with teacher_sharing).
      select 'teach.learner_joined', 'entitlement', e.id, e.cohort_id, 'teach.learner_joined:' || e.id::text, '{}'::jsonb, 2, e.granted_at
      from private.mcy_live_cohorts c join private.mcy_entitlements e on e.cohort_id = c.id
      where v_staff and c.teacher_id = p_user and e.status = 'active'
        and e.granted_at >= greatest(v_since, private.mcy_notify_teacher_since(c.id, p_user))
        and private.mcy_entitlement_state(e.status, e.valid_from, e.valid_until) in ('active', 'scheduled')
      union all
      -- Owner: a session starts within 12 hours and still has no link.
      select 'owner.link_missing', 'session', s.id, s.cohort_id, 'owner.link_missing:' || s.id::text || ':' || private.mcy_notify_epoch(s.starts_at),
        jsonb_build_object('seq', s.seq, 'starts_at', s.starts_at), 2, s.starts_at - interval '12 hours'
      from private.mcy_live_sessions s join private.mcy_live_cohorts c on c.id = s.cohort_id
      where v_owner and c.status in ('open', 'active') and s.status in ('scheduled', 'rescheduled')
        and s.starts_at > v_now and s.starts_at <= v_now + interval '12 hours'
        and not exists (select 1 from private.mcy_live_meeting_links l where l.session_id = s.id)
      union all
      -- Learner reminders (consent + preference): a session within 24 hours that their access covers.
      select 'class.reminder_day', 'session', s.id, s.cohort_id, 'class.reminder_day:' || s.id::text || ':' || private.mcy_notify_epoch(s.starts_at),
        jsonb_build_object('seq', s.seq, 'starts_at', s.starts_at, 'duration_minutes', s.duration_minutes), 3, s.starts_at - interval '24 hours'
      from private.mcy_notify_ent(p_user) en join private.mcy_live_sessions s on s.cohort_id = en.cohort_id
      where v_consent and v_day and en.cohort_status in ('open', 'active') and s.status in ('scheduled', 'rescheduled')
        and s.starts_at > v_now and s.starts_at <= v_now + interval '24 hours'
        and en.valid_from <= s.starts_at and (en.valid_until is null or en.valid_until > s.starts_at)
      union all
      -- Access ends within 7 days; a PT 1-1 with sessions left gets the 1-day mark too once inside the last day. A 7-day item is
      -- never made after the 1-day item for the same end date (the sessions ran out in the meantime).
      select 'class.access_ending', 'entitlement', en.entitlement_id, en.cohort_id,
        'class.access_ending:' || en.entitlement_id::text || ':' || private.mcy_notify_epoch(en.valid_until) || ':' || w.win,
        jsonb_build_object('valid_until', en.valid_until, 'window', w.win), 3, en.valid_until - w.span
      from private.mcy_notify_ent(p_user) en
      cross join lateral (select case when en.cohort_kind = 'pt_1_1' and en.valid_until <= v_now + interval '1 day'
          and private.mcy_notify_pt_remaining(en.cohort_id, en.paid_sessions) > 0 then '1d' else '7d' end as win) w0
      cross join lateral (select w0.win, case when w0.win = '1d' then interval '1 day' else interval '7 days' end as span) w
      where v_consent and v_access and en.state = 'active' and en.valid_until > v_now and en.valid_until <= v_now + interval '7 days'
        and not (w.win = '7d' and exists (select 1 from private.mcy_notifications x where x.recipient_id = p_user
          and x.dedupe_key = 'class.access_ending:' || en.entitlement_id::text || ':' || private.mcy_notify_epoch(en.valid_until) || ':1d'))
      union all
      -- PT 1-1: one paid session left, or all used. Anchored to the held mark that made the count cross the threshold: the
      -- (paid - max(remaining, 0))-th LC0 live.session_held row of the cohort in time order (none = the grant), or the grant if
      -- later. Extra sessions held beyond the paid ones never move it, so "used up" is told once. Created only when the anchor is
      -- inside the window, so an item removed after 90 days never comes back as new. A change of paid_sessions alone may pick
      -- another held mark; it is told only if that mark is inside the window.
      select 'class.pt_left', 'entitlement', p.entitlement_id, p.cohort_id,
        'class.pt_left:' || p.entitlement_id::text || ':' || case when p.rem <= 0 then 'used-up' else 'one-left' end || ':'
          || private.mcy_notify_epoch(p.since),
        jsonb_build_object('remaining', greatest(p.rem, 0)), 3, p.since
      from (select q.entitlement_id, q.cohort_id, q.rem,
          greatest(q.granted_at, (select h.occurred_at from (select a.occurred_at,
              pg_catalog.row_number() over (order by a.occurred_at, a.created_at, a.id) as rn
            from private.mcy_live_sessions s join private.audit_events a on a.object_table = 'mcy_live_sessions' and a.object_id = s.id
            where s.cohort_id = q.cohort_id and a.action = 'live.session_held' and a.outcome = 'success') h
            where h.rn = q.paid_sessions - greatest(q.rem, 0))) as since
        from (select en.entitlement_id, en.cohort_id, en.granted_at, en.paid_sessions,
            private.mcy_notify_pt_remaining(en.cohort_id, en.paid_sessions) as rem
          from private.mcy_notify_ent(p_user) en where en.cohort_kind = 'pt_1_1' and en.state = 'active' and en.paid_sessions is not null) q) p
      where v_consent and v_pt and p.rem <= 1 and p.since >= v_since
    ) due
    order by due.prio, due.due_at, due.dedupe_key
  loop
    if exists (select 1 from private.mcy_notifications n where n.recipient_id = p_user and n.dedupe_key = r.dedupe_key) then
      continue;
    end if;
    v_id := null;
    -- Strictly increasing created_at within one read (clock_timestamp(), at least 1 microsecond after the previous item, so a
    -- coarse clock cannot tie): items keep the loop order (priority, then due time); the newest-first list shows the last made first.
    v_at := greatest(pg_catalog.clock_timestamp(), v_at + interval '1 microsecond');
    insert into private.mcy_notifications (recipient_id, kind, subject_kind, subject_id, cohort_id, dedupe_key, payload, state, created_at)
    values (p_user, r.kind, r.subject_kind, r.subject_id, r.cohort_id, r.dedupe_key, jsonb_strip_nulls(r.payload),
      case when v_used < st.in_app_daily_per_user then 'shown' else 'folded' end, v_at)
    on conflict (recipient_id, dedupe_key) do nothing
    returning id into v_id;
    if v_id is not null and v_used < st.in_app_daily_per_user then v_used := v_used + 1; end if;
  end loop;
end $$;

-- What a person sees for one item: stored codes plus live, non-private context. Never a link, a reason, a note or an email.
-- teach.learner_joined names the learner's entitlement (id and name) only while that learner's teacher_sharing consent is current,
-- as LC0's roster read does; otherwise the subject is the cohort and the name is null.
create function private.mcy_notify_item_json(n private.mcy_notifications) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', n.id, 'kind', n.kind,
      'subject_kind', case when h.hidden then 'cohort' else n.subject_kind end,
      'subject_id', case when h.hidden then n.cohort_id else n.subject_id end, 'cohort_id', n.cohort_id,
      'payload', n.payload, 'created_at', n.created_at, 'read', n.read_at is not null,
      'cohort_title', (select c.title from private.mcy_live_cohorts c where c.id = n.cohort_id),
      'cohort_kind', (select c.kind from private.mcy_live_cohorts c where c.id = n.cohort_id))
    || case when n.kind in ('teach.tomorrow', 'owner.link_missing')
      then jsonb_build_object('has_link', exists (select 1 from private.mcy_live_meeting_links l where l.session_id = n.subject_id))
      else '{}'::jsonb end
    || case when n.kind = 'teach.learner_joined' then jsonb_build_object(
        'learner_name', case when not h.hidden then (select p.display_name from private.mcy_entitlements e
          join public.profiles p on p.user_id = e.user_id where e.id = n.subject_id) end,
        'enrolled_count', (select count(*) from private.mcy_entitlements e where e.cohort_id = n.cohort_id and e.status = 'active'
          and private.mcy_entitlement_state(e.status, e.valid_from, e.valid_until) in ('active', 'scheduled')))
      else '{}'::jsonb end
  from (select n.kind = 'teach.learner_joined' and not coalesce((select private.mcy_live_sharing_current(e.user_id,
      (select l.teacher_sharing_version from private.mcy_live_settings l where l.id = 1))
    from private.mcy_entitlements e where e.id = n.subject_id), false) as hidden) h
$$;

-- 4. RPCs: each person's own feed. p_scope 'learner' = class.*; 'staff' = teach.* and owner.* (a live teacher or Owner only).
create function public.mcy_notify_my_list(p_actor uuid, p_scope text, p_before_at timestamptz, p_before_id uuid, p_limit integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.mcy_live_actor(p_actor);
  v_limit integer := coalesce(p_limit, 30);
  v_items jsonb;
  v_count integer;
begin
  if coalesce(p_scope, '') not in ('learner', 'staff') or v_limit not between 1 and 50 or ((p_before_at is null) <> (p_before_id is null)) then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  if p_scope = 'staff' and v_role = 'learner' then raise exception using errcode = '42501', message = 'staff_required'; end if;
  if not private.mcy_notify_open() then
    return jsonb_build_object('enabled', false, 'items', '[]'::jsonb, 'has_more', false, 'unread', 0, 'folded', '[]'::jsonb);
  end if;
  perform private.mcy_notify_lock(p_actor);
  perform private.mcy_notify_materialise(p_actor, v_role);
  select coalesce(jsonb_agg(private.mcy_notify_item_json(x) order by x.created_at desc, x.id desc), '[]'::jsonb), count(*)::integer
  into v_items, v_count
  from private.mcy_notifications x
  where x.id in (select n.id from private.mcy_notifications n
    where n.recipient_id = p_actor and n.state = 'shown' and private.mcy_notify_in_scope(n.kind, p_scope)
      and (p_before_at is null or (n.created_at, n.id) < (p_before_at, p_before_id))
    order by n.created_at desc, n.id desc limit v_limit + 1);
  if v_count > v_limit then
    v_items := v_items - v_limit;
  end if;
  return jsonb_build_object('enabled', true, 'items', v_items, 'has_more', v_count > v_limit,
    'unread', (select count(*) from private.mcy_notifications n where n.recipient_id = p_actor and n.state = 'shown' and n.read_at is null
      and private.mcy_notify_in_scope(n.kind, p_scope)),
    'folded', coalesce((select jsonb_agg(jsonb_build_object('day', f.day, 'count', f.c, 'unread', f.u) order by f.day desc)
      from (select (n.created_at at time zone 'Asia/Ho_Chi_Minh')::date as day, count(*) as c, count(*) filter (where n.read_at is null) as u
        from private.mcy_notifications n where n.recipient_id = p_actor and n.state = 'folded' and private.mcy_notify_in_scope(n.kind, p_scope)
        group by 1 order by 1 desc limit 14) f), '[]'::jsonb));
end $$;

create function public.mcy_notify_my_unread(p_actor uuid, p_scope text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.mcy_live_actor(p_actor);
begin
  if coalesce(p_scope, '') not in ('learner', 'staff') then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  if p_scope = 'staff' and v_role = 'learner' then raise exception using errcode = '42501', message = 'staff_required'; end if;
  if not private.mcy_notify_open() then return jsonb_build_object('enabled', false, 'unread', 0, 'folded_unread', 0); end if;
  perform private.mcy_notify_lock(p_actor);
  perform private.mcy_notify_materialise(p_actor, v_role);
  return jsonb_build_object('enabled', true,
    'unread', (select count(*) from private.mcy_notifications n where n.recipient_id = p_actor and n.state = 'shown' and n.read_at is null
      and private.mcy_notify_in_scope(n.kind, p_scope)),
    'folded_unread', (select count(*) from private.mcy_notifications n where n.recipient_id = p_actor and n.state = 'folded' and n.read_at is null
      and private.mcy_notify_in_scope(n.kind, p_scope)));
end $$;

-- Exactly one of: up to 100 ids (others' or unknown ids are ignored, so the answer says nothing about them) or p_all.
create function public.mcy_notify_my_mark_read(p_actor uuid, p_scope text, p_ids uuid[], p_all boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.mcy_live_actor(p_actor);
  v_all boolean := coalesce(p_all, false);
  v_marked integer;
begin
  if coalesce(p_scope, '') not in ('learner', 'staff')
    or (v_all and p_ids is not null)
    or (not v_all and (p_ids is null or coalesce(pg_catalog.cardinality(p_ids), 0) not between 1 and 100 or array_position(p_ids, null) is not null)) then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  if p_scope = 'staff' and v_role = 'learner' then raise exception using errcode = '42501', message = 'staff_required'; end if;
  if not private.mcy_notify_open() then raise exception using errcode = '42501', message = 'feature_disabled'; end if;
  perform private.mcy_notify_lock(p_actor);
  update private.mcy_notifications n set read_at = pg_catalog.now()
  where n.recipient_id = p_actor and n.read_at is null and n.state in ('shown', 'folded') and private.mcy_notify_in_scope(n.kind, p_scope)
    and (v_all or n.id = any (p_ids));
  get diagnostics v_marked = row_count;
  return jsonb_build_object('ok', true, 'marked', v_marked);
end $$;

-- Preferences and whether the reminders' consent is current (the client records consent through public.record_my_consent).
create function public.mcy_notify_my_prefs(p_actor uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  st private.mcy_notify_settings;
  p private.mcy_notify_prefs;
begin
  perform private.mcy_live_actor(p_actor);
  select * into st from private.mcy_notify_settings where id = 1;
  select * into p from private.mcy_notify_prefs where user_id = p_actor;
  return jsonb_build_object('enabled', private.mcy_notify_open(), 'consent_version', st.consent_version,
    'consent_current', private.mcy_notify_consent_current(p_actor, st.consent_version),
    'reminder_day', coalesce(p.reminder_day, true), 'access_ending', coalesce(p.access_ending, true), 'pt_left', coalesce(p.pt_left, true),
    'revision', coalesce(p.revision, 0));
end $$;

-- p_expected_revision 0 = no row yet. A stale revision is PT409 stale_revision.
create function public.mcy_notify_my_prefs_set(p_actor uuid, p_reminder_day boolean, p_access_ending boolean, p_pt_left boolean,
  p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p private.mcy_notify_prefs;
begin
  perform private.mcy_live_actor(p_actor);
  if p_reminder_day is null or p_access_ending is null or p_pt_left is null or p_expected_revision is null or p_expected_revision < 0 then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  if not private.mcy_notify_open() then raise exception using errcode = '42501', message = 'feature_disabled'; end if;
  perform private.mcy_notify_lock(p_actor);
  select * into p from private.mcy_notify_prefs where user_id = p_actor;
  if coalesce(p.revision, 0) <> p_expected_revision then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
  if p.user_id is null then
    insert into private.mcy_notify_prefs (user_id, reminder_day, access_ending, pt_left) values (p_actor, p_reminder_day, p_access_ending, p_pt_left)
    returning * into p;
  else
    update private.mcy_notify_prefs set reminder_day = p_reminder_day, access_ending = p_access_ending, pt_left = p_pt_left,
      revision = revision + 1, updated_at = pg_catalog.now() where user_id = p_actor returning * into p;
  end if;
  return jsonb_build_object('ok', true, 'reminder_day', p.reminder_day, 'access_ending', p.access_ending, 'pt_left', p.pt_left, 'revision', p.revision);
end $$;

-- 5. Owner settings. Audited as notify.settings_update (values only; no person).
create function public.mcy_owner_notify_settings_read(p_actor uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  st private.mcy_notify_settings;
begin
  perform private.mcy_live_require_owner(p_actor);
  select * into st from private.mcy_notify_settings where id = 1;
  return private.mcy_notify_settings_json(st);
end $$;

create function public.mcy_owner_notify_settings_set(p_actor uuid, p_in_app_enabled boolean, p_consent_version text,
  p_in_app_daily_per_user integer, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  st private.mcy_notify_settings;
  v_was boolean;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_in_app_enabled is null or p_consent_version is null or p_consent_version !~ '^[a-z0-9][a-z0-9.-]{2,80}$'
    or p_in_app_daily_per_user is null or p_in_app_daily_per_user not between 1 and 50 or p_expected_revision is null then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  select * into st from private.mcy_notify_settings where id = 1 for update;
  if st.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
  v_was := st.in_app_enabled;
  update private.mcy_notify_settings set in_app_enabled = p_in_app_enabled,
    enabled_at = case when p_in_app_enabled and not v_was then pg_catalog.now() else enabled_at end,
    consent_version = p_consent_version, in_app_daily_per_user = p_in_app_daily_per_user, revision = revision + 1,
    updated_by = p_actor, updated_at = pg_catalog.now()
  where id = 1 returning * into st;
  insert into private.audit_events (actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata)
  values (p_actor, 'user', 'notify.settings_update', 'private', 'mcy_notify_settings', null, 'success', null,
    jsonb_build_object('in_app_enabled', st.in_app_enabled, 'switched_on', p_in_app_enabled and not v_was,
      'consent_version', st.consent_version, 'in_app_daily_per_user', st.in_app_daily_per_user));
  return private.mcy_notify_settings_json(st);
end $$;

-- 6. Retention sweep for people who never read (90 days). Service-only, no actor, not reachable from any Edge action.
-- NOTHING CALLS IT YET: LC1b chooses the timer.
create function public.mcy_notify_purge_expired(p_limit integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_deleted integer;
begin
  if p_limit is null or p_limit not between 1 and 10000 then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  delete from private.mcy_notifications n where n.id in (select x.id from private.mcy_notifications x
    where x.created_at < pg_catalog.now() - interval '90 days' order by x.created_at limit p_limit);
  get diagnostics v_deleted = row_count;
  return jsonb_build_object('ok', true, 'deleted', v_deleted);
end $$;

-- 7. Privileges.
revoke all on function private.mcy_notifications_guard(), private.mcy_notify_no_truncate(), private.mcy_notify_consent_current(uuid, text),
  private.mcy_notify_open(), private.mcy_notify_live_since(), private.mcy_notify_in_scope(text, text), private.mcy_notify_epoch(timestamptz), private.mcy_notify_ts(jsonb),
  private.mcy_notify_num(jsonb), private.mcy_notify_flag(jsonb), private.mcy_notify_ent(uuid), private.mcy_notify_pt_remaining(uuid, integer),
  private.mcy_notify_teacher_since(uuid, uuid), private.mcy_notify_lock(uuid), private.mcy_notify_settings_json(private.mcy_notify_settings), private.mcy_notify_materialise(uuid, text),
  private.mcy_notify_item_json(private.mcy_notifications)
  from public, anon, authenticated, service_role;
revoke all on function public.mcy_notify_my_list(uuid, text, timestamptz, uuid, integer), public.mcy_notify_my_unread(uuid, text),
  public.mcy_notify_my_mark_read(uuid, text, uuid[], boolean), public.mcy_notify_my_prefs(uuid),
  public.mcy_notify_my_prefs_set(uuid, boolean, boolean, boolean, integer), public.mcy_owner_notify_settings_read(uuid),
  public.mcy_owner_notify_settings_set(uuid, boolean, text, integer, integer), public.mcy_notify_purge_expired(integer)
  from public, anon, authenticated;
grant execute on function public.mcy_notify_my_list(uuid, text, timestamptz, uuid, integer), public.mcy_notify_my_unread(uuid, text),
  public.mcy_notify_my_mark_read(uuid, text, uuid[], boolean), public.mcy_notify_my_prefs(uuid),
  public.mcy_notify_my_prefs_set(uuid, boolean, boolean, boolean, integer), public.mcy_owner_notify_settings_read(uuid),
  public.mcy_owner_notify_settings_set(uuid, boolean, text, integer, integer), public.mcy_notify_purge_expired(integer)
  to service_role;
