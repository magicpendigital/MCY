-- P1-1 anonymous consented measurement, backend (plan plans/active/2026-12-18-anonymous-measurement-p1-1.md; Owner decision 30/11 "vào 1.0,
-- trước 1.0"; kế hoạch chủ 17/12). LOCAL DRAFT: not applied anywhere. The file name is a temporary local version after the newest
-- applied migration (20261214074758); when the Owner asks for the staging apply it is renamed to the remote version the connector
-- creates and the rehearsal is rerun (skill mcy-supabase-rollout, section 4). Nothing is collected until the Owner turns the switch on.
--
-- What it stores and why (the list is closed; every rule below is repeated in the CHECKs, in the ingest RPC and at the Edge,
-- supabase/functions/_shared/measureContract.ts):
--  * private.mcy_measure_config: one row, the Owner's switch (enabled = false by default) and the consent copy versions the server
--    accepts (empty by default). The server cannot prove a device consented (there is no identity); this is the Owner-side evidence and
--    the way to force a new question when the copy changes.
--  * private.mcy_measure_installs: one row per random install id, stored only as sha256('mcy-measure-install:' || id), with the first
--    and last day seen (Asia/Ho_Chi_Minh) and the accepted consent version. No user id, no email, no IP, no user agent, no time of day.
--  * private.mcy_measure_events: seven event names, each with at most one allowed attribute (lesson source, programme day 1-7, share
--    kind), the platform and the app version. No lesson id, body region, check-in content, rating or free text. One app_open per
--    install per day. The day is assigned here, not by the client.
--  * private.mcy_measure_daily_caps: two global counters per day (events, new installs), the circuit breakers, kept 48 hours.
-- Limits (no IP is read by our code): 20 events per request, 40 events per install per day, 10,000 events and 500 new installs per day in
-- total (sized for Closed testing and an early Production; a fixed constant here, raised only by a new reviewed migration, because a
-- Owner-editable cap would need its own audited config and the tables' CHECKs repeat the numbers). The caps make flooding dearer, they do
-- not stop it: every random UUID is a new install, and Origin can be forged outside a browser. Repeating an event id never creates a second row. Retention: raw events 90 days; an install silent for 90 days is deleted with
-- its events. Deletion is LAZY (no background job): every ingest that passes validation (up to 200 event rows, even
-- while the switch is off) and every Owner summary read (all) purges, so "90 days" is an upper bound only while the service is used. A key
-- is also retired by the server after 97 days (client rotates at 90) or 90 silent days.
-- Withdrawal: mcy_measure_forget deletes every row of one install id and is allowed even when the switch is off.
-- LOCK ORDER (deadlock rule, 40P01 must never happen): every transaction takes locks in this one order only: (1) the per-install advisory
-- lock 'mcy.measure:' || key, (2) the purge advisory lock 'mcy.measure.purge', (3) row locks. Everything that deletes events or installs
-- (lazy purge, forget, key rotation, Owner delete-all) holds the purge lock first, so two deleters never lock the same rows in opposite
-- order (events first vs install first through the cascade). Plain inserts and updates of ingest touch only their own install's rows,
-- which the per-install lock already serialises. tests/measure-handler.test.mjs checks this order in the source.
-- Owner: mcy_owner_measure_config_get / _set (optimistic revision, audited), _summary (aggregates with denominators), _purge_all (typed
-- confirmation, audited). Owner only (private.mcy_live_require_owner from 20261203141401).
-- Expand-only. RLS on, every table privilege revoked from public, anon, authenticated, service_role; RPCs security definer with an empty
-- search_path, EXECUTE for service_role only; errors: 22023 invalid, 42501 forbidden, PT409 conflict, PT429 limit (never 40001/40P01).

do $guard$
begin
  if to_regprocedure('private.mcy_live_require_owner(uuid)') is null
    or to_regprocedure('private.mcy_live_audit(uuid,text,text,uuid,text,jsonb)') is null then
    raise exception 'measurement: the Owner helpers of 20261203141401 are missing' using errcode = '55000';
  end if;
  if to_regclass('private.mcy_measure_config') is not null or to_regclass('private.mcy_measure_installs') is not null
    or to_regclass('private.mcy_measure_events') is not null or to_regclass('private.mcy_measure_daily_caps') is not null then
    raise exception 'measurement: already applied' using errcode = '55000';
  end if;
end $guard$;

-- 1. Tables.
create table private.mcy_measure_config (
  id smallint primary key default 1 check (id = 1),
  enabled boolean not null default false,
  accepted_consent_versions text[] not null default '{}'
    check (pg_catalog.cardinality(accepted_consent_versions) <= 10 and pg_catalog.array_position(accepted_consent_versions, null) is null),
  revision integer not null default 1 check (revision >= 1),
  updated_by uuid,
  updated_at timestamptz not null default pg_catalog.now()
);
insert into private.mcy_measure_config (id) values (1);

create table private.mcy_measure_installs (
  install_key text primary key check (install_key ~ '^[0-9a-f]{64}$'),
  first_on date not null,
  last_on date not null,
  consent_version text not null check (consent_version ~ '^[a-z0-9][a-z0-9.-]{2,60}$'),
  check (last_on >= first_on)
);
create index mcy_measure_installs_first_on_idx on private.mcy_measure_installs (first_on);
create index mcy_measure_installs_last_on_idx on private.mcy_measure_installs (last_on);

create table private.mcy_measure_events (
  id bigint generated always as identity primary key,
  install_key text not null references private.mcy_measure_installs (install_key) on delete cascade,
  event_id uuid not null,
  occurred_on date not null,
  name text not null check (name in ('app_open', 'lesson_start', 'lesson_complete', 'programme_day_done', 'checkin_open', 'checkin_save', 'share_tap')),
  platform text not null check (platform in ('web', 'android', 'ios')),
  app_version text not null check (app_version ~ '^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,4}$'),
  source text check (source in ('today', 'explore', 'chut', 'course', 'programme', 'invite_link')),
  programme_day smallint check (programme_day between 1 and 7),
  share_kind text check (share_kind in ('card', 'invite')),
  -- Each event name carries exactly its one attribute and nothing else.
  constraint mcy_measure_events_shape check (
    (name in ('lesson_start', 'lesson_complete') and source is not null and programme_day is null and share_kind is null)
    or (name = 'programme_day_done' and programme_day is not null and source is null and share_kind is null)
    or (name = 'share_tap' and share_kind is not null and source is null and programme_day is null)
    or (name in ('app_open', 'checkin_open', 'checkin_save') and source is null and programme_day is null and share_kind is null)),
  constraint mcy_measure_events_event_unique unique (install_key, event_id)
);
create unique index mcy_measure_events_open_per_day_idx on private.mcy_measure_events (install_key, occurred_on) where name = 'app_open';
create index mcy_measure_events_install_day_idx on private.mcy_measure_events (install_key, occurred_on);
create index mcy_measure_events_day_name_idx on private.mcy_measure_events (occurred_on, name);

create table private.mcy_measure_daily_caps (
  scope text not null check (scope in ('events', 'new_installs')),
  day date not null,
  count integer not null check (count >= 1 and count <= case when scope = 'events' then 10000 else 500 end),
  primary key (scope, day)
);

alter table private.mcy_measure_config enable row level security;
alter table private.mcy_measure_installs enable row level security;
alter table private.mcy_measure_events enable row level security;
alter table private.mcy_measure_daily_caps enable row level security;
revoke all on table private.mcy_measure_config, private.mcy_measure_installs, private.mcy_measure_events, private.mcy_measure_daily_caps
  from public, anon, authenticated, service_role;
revoke all on sequence private.mcy_measure_events_id_seq from public, anon, authenticated, service_role;
comment on table private.mcy_measure_config is 'Owner switch (default off) and accepted consent copy versions for anonymous measurement.';
comment on table private.mcy_measure_installs is 'Anonymous installs: sha256 of a random id, first and last day seen, consent version. No user id, email, IP or user agent. Deleted after 90 silent days or on withdrawal.';
comment on table private.mcy_measure_events is 'Anonymous measurement events from a closed list with at most one allowed attribute. No lesson id, body region, check-in content or free text. Kept 90 days.';
comment on table private.mcy_measure_daily_caps is 'Global per-day circuit breakers (events, new installs); no install id; kept 48 hours.';

-- 2. Private helpers (no role may execute them directly).
create function private.mcy_measure_key(p_install_id uuid) returns text language sql immutable set search_path = '' as $$
  select pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to('mcy-measure-install:' || p_install_id::text, 'UTF8')), 'hex')
$$;

-- The same closed shape as parseMeasureRequest / isMeasureEvent in supabase/functions/_shared/measureContract.ts, checked again here.
create function private.mcy_measure_event_valid(p_event jsonb) returns boolean language plpgsql immutable set search_path = '' as $$
declare
  v_name text;
  v_keys text[];
begin
  if p_event is null or pg_catalog.jsonb_typeof(p_event) <> 'object' then return false; end if;
  if pg_catalog.jsonb_typeof(p_event -> 'id') is distinct from 'string' or pg_catalog.jsonb_typeof(p_event -> 'name') is distinct from 'string' then
    return false;
  end if;
  if (p_event ->> 'id') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  v_name := p_event ->> 'name';
  select pg_catalog.array_agg(k.key order by k.key collate "C") into v_keys from pg_catalog.jsonb_object_keys(p_event) as k(key);
  if v_name in ('app_open', 'checkin_open', 'checkin_save') then
    return v_keys = array['id', 'name'];
  elsif v_name in ('lesson_start', 'lesson_complete') then
    return v_keys = array['id', 'name', 'source'] and pg_catalog.jsonb_typeof(p_event -> 'source') = 'string'
      and (p_event ->> 'source') in ('today', 'explore', 'chut', 'course', 'programme', 'invite_link');
  elsif v_name = 'programme_day_done' then
    return v_keys = array['day', 'id', 'name'] and pg_catalog.jsonb_typeof(p_event -> 'day') = 'number' and (p_event ->> 'day') ~ '^[1-7]$';
  elsif v_name = 'share_tap' then
    return v_keys = array['id', 'kind', 'name'] and pg_catalog.jsonb_typeof(p_event -> 'kind') = 'string'
      and (p_event ->> 'kind') in ('card', 'invite');
  end if;
  return false;
end $$;

-- Lazy deletion, run by every ingest that passes validation (p_limit 200, also while the switch is off or the version is refused, so
-- switching measurement off never freezes old rows) and by every Owner summary read (p_limit null = all). Nothing runs on a timer.
-- One purge at a time: a capped purge that finds another running skips (returns 0); the uncapped one waits. Events go first, oldest day
-- first (index on occurred_on), at most p_limit rows; an install silent for the retention period is deleted once no event of it remains,
-- so the cascade stays small. Kept: today and the 89 days before it (90 calendar days). Lock order: see the header; this function takes the
-- purge lock only (step 2), so a caller may hold the per-install lock (ingest does) but must never take a per-install lock afterwards.
create function private.mcy_measure_purge_expired(p_limit integer) returns integer language plpgsql set search_path = '' as $$
declare
  v_today date := (pg_catalog.now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_retention constant integer := 90;
  v_lock constant bigint := pg_catalog.hashtextextended('mcy.measure.purge', 0);
  v_count integer;
begin
  if p_limit is null then
    perform pg_catalog.pg_advisory_xact_lock(v_lock);
  elsif not pg_catalog.pg_try_advisory_xact_lock(v_lock) then
    return 0;
  end if;
  delete from private.mcy_measure_events e where e.id in (
    select x.id from private.mcy_measure_events x where x.occurred_on <= v_today - v_retention order by x.occurred_on, x.id limit p_limit);
  get diagnostics v_count = row_count;
  delete from private.mcy_measure_installs i where i.install_key in (
    select y.install_key from private.mcy_measure_installs y
    where y.last_on <= v_today - v_retention
      and not exists (select 1 from private.mcy_measure_events z where z.install_key = y.install_key)
    order by y.last_on limit p_limit);
  delete from private.mcy_measure_daily_caps c where c.day < v_today - 1;
  return v_count;
end $$;

-- 3. Public path (Edge mcy-measure, verify_jwt = false). Service role only; the person is never identified.
create function public.mcy_measure_ingest(p_install_id uuid, p_consent_version text, p_platform text, p_app_version text, p_events jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (pg_catalog.now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_install_cap constant integer := 40;
  v_events_cap constant integer := 10000;
  v_installs_cap constant integer := 500;
  v_purge_lock constant bigint := pg_catalog.hashtextextended('mcy.measure.purge', 0);
  v_config private.mcy_measure_config;
  v_key text;
  v_len integer;
  v_event jsonb;
  v_new integer;
  v_today_count integer;
  v_accepted integer;
  v_total integer;
begin
  if p_install_id is null or p_consent_version is null or p_consent_version !~ '^[a-z0-9][a-z0-9.-]{2,60}$'
    or p_platform is null or p_platform not in ('web', 'android', 'ios')
    or p_app_version is null or p_app_version !~ '^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,4}$'
    or p_events is null or pg_catalog.jsonb_typeof(p_events) <> 'array' then
    raise exception using errcode = '22023', message = 'invalid_measure_request';
  end if;
  v_len := pg_catalog.jsonb_array_length(p_events);
  if v_len not between 1 and 20 then
    raise exception using errcode = '22023', message = 'invalid_measure_request';
  end if;
  for v_event in select e.value from pg_catalog.jsonb_array_elements(p_events) as e loop
    if not coalesce(private.mcy_measure_event_valid(v_event), false) then
      raise exception using errcode = '22023', message = 'invalid_measure_event';
    end if;
  end loop;

  -- Lock order step 1: the per-install lock comes first (before any purge lock, see the header), so one writer per install at a time
  -- holds the daily count and the repeat check under concurrent calls.
  v_key := private.mcy_measure_key(p_install_id);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.measure:' || v_key, 0));

  -- Expired rows go next, whatever the switch says (deletes only; takes the purge lock, step 2, without waiting).
  perform private.mcy_measure_purge_expired(200);

  -- The Owner's switch and accepted copy versions; with the switch off nothing is written.
  select * into v_config from private.mcy_measure_config c where c.id = 1;
  if v_config.enabled is not true then
    return pg_catalog.jsonb_build_object('collecting', false, 'reason', 'off');
  end if;
  if not (p_consent_version = any (v_config.accepted_consent_versions)) then
    raise exception using errcode = 'PT409', message = 'consent_version_not_accepted';
  end if;

  -- The server enforces the rotation the client promises: a key silent for 90 days, or first seen 97 days ago (90 + 7 days of grace),
  -- is deleted with its events and the caller starts again as a new install. The delete cascades to the events, so it holds the purge
  -- lock (step 2, waiting if a purge runs; the key lock above is already held, which is the allowed order).
  if exists (select 1 from private.mcy_measure_installs i
    where i.install_key = v_key and (i.last_on <= v_today - 90 or i.first_on <= v_today - 97)) then
    perform pg_catalog.pg_advisory_xact_lock(v_purge_lock);
    delete from private.mcy_measure_installs i
    where i.install_key = v_key and (i.last_on <= v_today - 90 or i.first_on <= v_today - 97);
  end if;

  insert into private.mcy_measure_installs (install_key, first_on, last_on, consent_version)
  values (v_key, v_today, v_today, p_consent_version)
  on conflict (install_key) do nothing;
  get diagnostics v_new = row_count;
  if v_new = 1 then
    insert into private.mcy_measure_daily_caps as c (scope, day, count) values ('new_installs', v_today, 1)
    on conflict (scope, day) do update set count = c.count + 1 where c.count < v_installs_cap
    returning c.count into v_total;
    if v_total is null then raise exception using errcode = 'PT429', message = 'measure_new_install_cap'; end if;
  else
    update private.mcy_measure_installs i
    set last_on = greatest(i.last_on, v_today), consent_version = p_consent_version
    where i.install_key = v_key;
  end if;

  insert into private.mcy_measure_events (install_key, event_id, occurred_on, name, platform, app_version, source, programme_day, share_kind)
  select v_key, (s.value ->> 'id')::uuid, v_today, s.value ->> 'name', p_platform, p_app_version,
    s.value ->> 'source', (s.value ->> 'day')::smallint, s.value ->> 'kind'
  from pg_catalog.jsonb_array_elements(p_events) as s
  on conflict do nothing;
  get diagnostics v_accepted = row_count;
  -- Per-install daily cap counted after the insert (only events really stored count, so a retry of stored events is never refused);
  -- raising rolls the insert back.
  select pg_catalog.count(*) into v_today_count from private.mcy_measure_events e where e.install_key = v_key and e.occurred_on = v_today;
  if v_today_count > v_install_cap then
    raise exception using errcode = 'PT429', message = 'measure_install_daily_cap';
  end if;

  if v_accepted > 0 then
    v_total := null;
    insert into private.mcy_measure_daily_caps as c (scope, day, count) values ('events', v_today, v_accepted)
    on conflict (scope, day) do update set count = c.count + v_accepted where c.count + v_accepted <= v_events_cap
    returning c.count into v_total;
    if v_total is null then raise exception using errcode = 'PT429', message = 'measure_daily_cap'; end if;
  end if;
  return pg_catalog.jsonb_build_object('collecting', true, 'accepted', v_accepted, 'duplicates', v_len - v_accepted);
end $$;

-- Withdrawal: deletes everything of one install id. Allowed with the switch off. Never reveals whether the install existed to the caller
-- (the Edge answers {ok:true} either way).
create function public.mcy_measure_forget(p_install_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_key text;
  v_events integer;
  v_installs integer;
begin
  if p_install_id is null then raise exception using errcode = '22023', message = 'invalid_measure_request'; end if;
  v_key := private.mcy_measure_key(p_install_id);
  -- Lock order (header): the per-install lock, then the purge lock (waiting), then the rows; the delete cascades to the events.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.measure:' || v_key, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.measure.purge', 0));
  select pg_catalog.count(*)::integer into v_events from private.mcy_measure_events e where e.install_key = v_key;
  delete from private.mcy_measure_installs i where i.install_key = v_key;
  get diagnostics v_installs = row_count;
  return pg_catalog.jsonb_build_object('deleted_events', v_events, 'deleted_install', v_installs > 0);
end $$;

-- 4. Owner (through owner-control-plane in a later step; the actor is verified here).
create function private.mcy_measure_config_json(c private.mcy_measure_config) returns jsonb language sql stable set search_path = '' as $$
  select pg_catalog.jsonb_build_object('enabled', c.enabled, 'accepted_consent_versions', pg_catalog.to_jsonb(c.accepted_consent_versions),
    'revision', c.revision, 'updated_at', c.updated_at)
$$;

create function public.mcy_owner_measure_config_get(p_actor uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (pg_catalog.now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_config private.mcy_measure_config;
begin
  perform private.mcy_live_require_owner(p_actor);
  select * into v_config from private.mcy_measure_config c where c.id = 1;
  return private.mcy_measure_config_json(v_config) || pg_catalog.jsonb_build_object(
    'installs', (select pg_catalog.count(*) from private.mcy_measure_installs),
    'events', (select pg_catalog.count(*) from private.mcy_measure_events),
    'events_today', coalesce((select c.count from private.mcy_measure_daily_caps c where c.scope = 'events' and c.day = v_today), 0),
    'new_installs_today', coalesce((select c.count from private.mcy_measure_daily_caps c where c.scope = 'new_installs' and c.day = v_today), 0),
    'limits', pg_catalog.jsonb_build_object('events_per_day', 10000, 'new_installs_per_day', 500, 'events_per_install_per_day', 40, 'retention_days', 90));
end $$;

create function public.mcy_owner_measure_config_set(p_actor uuid, p_enabled boolean, p_versions text[], p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_config private.mcy_measure_config;
  v_version text;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_enabled is null or p_versions is null or p_expected_revision is null or pg_catalog.cardinality(p_versions) > 10 then
    raise exception using errcode = '22023', message = 'invalid_measure_config';
  end if;
  foreach v_version in array p_versions loop
    if v_version is null or v_version !~ '^[a-z0-9][a-z0-9.-]{2,60}$' then
      raise exception using errcode = '22023', message = 'invalid_measure_config';
    end if;
  end loop;
  if (select pg_catalog.count(distinct v) from pg_catalog.unnest(p_versions) as v) <> pg_catalog.cardinality(p_versions) then
    raise exception using errcode = '22023', message = 'invalid_measure_config';
  end if;
  select * into v_config from private.mcy_measure_config c where c.id = 1 for update;
  if v_config.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
  update private.mcy_measure_config c
  set enabled = p_enabled, accepted_consent_versions = p_versions, revision = c.revision + 1, updated_by = p_actor, updated_at = pg_catalog.now()
  where c.id = 1 returning * into v_config;
  -- Audit like other Owner actions: the switch, how many versions and the revision; no data of any person exists to put here.
  perform private.mcy_live_audit(p_actor, 'measure.config_update', 'mcy_measure_config', null, null,
    pg_catalog.jsonb_build_object('enabled', v_config.enabled, 'accepted_versions', pg_catalog.cardinality(v_config.accepted_consent_versions),
      'revision', v_config.revision));
  -- Switching on with no accepted copy version is allowed (it is a way to pause intake) but every request is then refused with PT409, so
  -- the answer says so instead of leaving the Owner to wonder why nothing arrives.
  return private.mcy_measure_config_json(v_config) || case
    when v_config.enabled and pg_catalog.cardinality(v_config.accepted_consent_versions) = 0
      then pg_catalog.jsonb_build_object('warning', 'enabled_without_accepted_versions') else '{}'::jsonb end;
end $$;

-- Aggregates for the Owner screen. Every figure comes with its denominator; hiding a rate for a small sample is the screen's job.
-- Retention is classic day-N: an install first seen on day X "returned" on D1 when it has an app_open on X + 1 (D7: X + 7); only
-- cohorts whose target day is already finished are counted (first seen 2 days ago for D1, 8 days ago for D7). Activation: a lesson_start on the first day seen.
create function public.mcy_owner_measure_summary(p_actor uuid, p_days integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (pg_catalog.now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_from date;
  v_daily jsonb;
  v_lessons jsonb;
  v_programme jsonb;
  v_checkin jsonb;
  v_share jsonb;
  v_retention jsonb;
  v_platforms jsonb;
  v_totals jsonb;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_days is null or p_days not between 1 and 90 then
    raise exception using errcode = '22023', message = 'invalid_measure_range';
  end if;
  perform private.mcy_measure_purge_expired(null);
  v_from := v_today - (p_days - 1);

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('day', d.day, 'active_installs', d.active_installs,
      'app_open', d.app_open, 'lesson_start', d.lesson_start, 'lesson_complete', d.lesson_complete,
      'programme_day_done', d.programme_day_done, 'checkin_open', d.checkin_open, 'checkin_save', d.checkin_save, 'share_tap', d.share_tap)
    order by d.day), '[]'::jsonb) into v_daily
  from (select e.occurred_on as day, pg_catalog.count(distinct e.install_key) as active_installs,
      pg_catalog.count(*) filter (where e.name = 'app_open') as app_open,
      pg_catalog.count(*) filter (where e.name = 'lesson_start') as lesson_start,
      pg_catalog.count(*) filter (where e.name = 'lesson_complete') as lesson_complete,
      pg_catalog.count(*) filter (where e.name = 'programme_day_done') as programme_day_done,
      pg_catalog.count(*) filter (where e.name = 'checkin_open') as checkin_open,
      pg_catalog.count(*) filter (where e.name = 'checkin_save') as checkin_save,
      pg_catalog.count(*) filter (where e.name = 'share_tap') as share_tap
    from private.mcy_measure_events e where e.occurred_on between v_from and v_today group by e.occurred_on) d;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('source', s.source, 'started', s.started, 'completed', s.completed,
      'started_installs', s.started_installs) order by s.source), '[]'::jsonb) into v_lessons
  from (select e.source, pg_catalog.count(*) filter (where e.name = 'lesson_start') as started,
      pg_catalog.count(*) filter (where e.name = 'lesson_complete') as completed,
      pg_catalog.count(distinct e.install_key) filter (where e.name = 'lesson_start') as started_installs
    from private.mcy_measure_events e
    where e.name in ('lesson_start', 'lesson_complete') and e.occurred_on between v_from and v_today group by e.source) s;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('day', g.day, 'installs', g.installs, 'events', g.events) order by g.day), '[]'::jsonb)
  into v_programme
  from (select e.programme_day as day, pg_catalog.count(distinct e.install_key) as installs, pg_catalog.count(*) as events
    from private.mcy_measure_events e where e.name = 'programme_day_done' and e.occurred_on between v_from and v_today
    group by e.programme_day) g;

  select pg_catalog.jsonb_build_object(
    'opens', pg_catalog.count(*) filter (where e.name = 'checkin_open'),
    'saves', pg_catalog.count(*) filter (where e.name = 'checkin_save'),
    'open_installs', pg_catalog.count(distinct e.install_key) filter (where e.name = 'checkin_open'),
    'save_installs', pg_catalog.count(distinct e.install_key) filter (where e.name = 'checkin_save'))
  into v_checkin from private.mcy_measure_events e where e.name in ('checkin_open', 'checkin_save') and e.occurred_on between v_from and v_today;

  select pg_catalog.jsonb_build_object(
    'card', pg_catalog.count(*) filter (where e.share_kind = 'card'), 'invite', pg_catalog.count(*) filter (where e.share_kind = 'invite'))
  into v_share from private.mcy_measure_events e where e.name = 'share_tap' and e.occurred_on between v_from and v_today;

  select pg_catalog.jsonb_build_object(
    'd1', pg_catalog.jsonb_build_object(
      'cohort', pg_catalog.count(*) filter (where i.first_on <= v_today - 2),
      'returned', pg_catalog.count(*) filter (where i.first_on <= v_today - 2 and exists (
        select 1 from private.mcy_measure_events e where e.install_key = i.install_key and e.name = 'app_open' and e.occurred_on = i.first_on + 1))),
    'd7', pg_catalog.jsonb_build_object(
      'cohort', pg_catalog.count(*) filter (where i.first_on <= v_today - 8),
      'returned', pg_catalog.count(*) filter (where i.first_on <= v_today - 8 and exists (
        select 1 from private.mcy_measure_events e where e.install_key = i.install_key and e.name = 'app_open' and e.occurred_on = i.first_on + 7))),
    'activation', pg_catalog.jsonb_build_object(
      'cohort', pg_catalog.count(*),
      'started_lesson_on_first_day', pg_catalog.count(*) filter (where exists (
        select 1 from private.mcy_measure_events e where e.install_key = i.install_key and e.name = 'lesson_start' and e.occurred_on = i.first_on))))
  into v_retention from private.mcy_measure_installs i where i.first_on between v_from and v_today;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('platform', p.platform, 'installs', p.installs) order by p.platform), '[]'::jsonb)
  into v_platforms
  from (select e.platform, pg_catalog.count(distinct e.install_key) as installs
    from private.mcy_measure_events e where e.occurred_on between v_from and v_today group by e.platform) p;

  select pg_catalog.jsonb_build_object('installs', (select pg_catalog.count(*) from private.mcy_measure_installs),
    'events', pg_catalog.count(*), 'oldest_day', pg_catalog.min(e.occurred_on), 'newest_day', pg_catalog.max(e.occurred_on))
  into v_totals from private.mcy_measure_events e;

  return pg_catalog.jsonb_build_object('from', v_from, 'to', v_today, 'days', p_days, 'daily', v_daily, 'lessons', v_lessons,
    'programme', v_programme, 'checkin', v_checkin, 'share', v_share, 'retention', v_retention, 'platforms', v_platforms, 'totals', v_totals);
end $$;

create function public.mcy_owner_measure_purge_all(p_actor uuid, p_confirm text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_events integer;
  v_installs integer;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_confirm is distinct from 'delete-all-measurement-data' then
    raise exception using errcode = '22023', message = 'confirmation_required';
  end if;
  -- Lock order (header): the purge lock (waiting). It holds no per-install lock, so a concurrent ingest of one install may still touch
  -- its own rows; installs go first and take the events with them through the cascade (installs, then events, then counters, the same
  -- order every ingest uses), so a deleting transaction never waits for an event row while holding the install row of the same writer.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.measure.purge', 0));
  select pg_catalog.count(*)::integer into v_events from private.mcy_measure_events;
  select pg_catalog.count(*)::integer into v_installs from private.mcy_measure_installs;
  delete from private.mcy_measure_installs where true;
  delete from private.mcy_measure_daily_caps where true;
  perform private.mcy_live_audit(p_actor, 'measure.purge_all', 'mcy_measure_events', null, 'Owner deleted all measurement data',
    pg_catalog.jsonb_build_object('events', v_events, 'installs', v_installs));
  return pg_catalog.jsonb_build_object('deleted_events', v_events, 'deleted_installs', v_installs);
end $$;

-- 5. Privileges.
revoke all on function private.mcy_measure_key(uuid), private.mcy_measure_event_valid(jsonb), private.mcy_measure_purge_expired(integer),
  private.mcy_measure_config_json(private.mcy_measure_config)
  from public, anon, authenticated, service_role;
revoke all on function public.mcy_measure_ingest(uuid, text, text, text, jsonb),
  public.mcy_measure_forget(uuid),
  public.mcy_owner_measure_config_get(uuid),
  public.mcy_owner_measure_config_set(uuid, boolean, text[], integer),
  public.mcy_owner_measure_summary(uuid, integer),
  public.mcy_owner_measure_purge_all(uuid, text)
  from public, anon, authenticated;
grant execute on function public.mcy_measure_ingest(uuid, text, text, text, jsonb),
  public.mcy_measure_forget(uuid),
  public.mcy_owner_measure_config_get(uuid),
  public.mcy_owner_measure_config_set(uuid, boolean, text[], integer),
  public.mcy_owner_measure_summary(uuid, integer),
  public.mcy_owner_measure_purge_all(uuid, text)
  to service_role;
comment on function public.mcy_measure_ingest(uuid, text, text, text, jsonb)
  is 'Stores up to 20 anonymous measurement events of one random install (closed list, no identity). Service role only (Edge mcy-measure). Switch off by default; limits 40 events per install per day, 10,000 events and 500 new installs per day; lazily deletes up to 200 expired rows.';
comment on function public.mcy_measure_forget(uuid)
  is 'Deletes every measurement row of one random install id (withdrawal). Service role only (Edge mcy-measure); allowed with the switch off.';
comment on function public.mcy_owner_measure_config_get(uuid) is 'Owner reads the measurement switch, accepted consent versions and row counts.';
comment on function public.mcy_owner_measure_config_set(uuid, boolean, text[], integer)
  is 'Owner sets the measurement switch and accepted consent versions with an expected revision; audited.';
comment on function public.mcy_owner_measure_summary(uuid, integer) is 'Owner aggregates (1-90 days) with denominators; deletes rows past retention first.';
comment on function public.mcy_owner_measure_purge_all(uuid, text) is 'Owner deletes all measurement data (typed confirmation); audited without any figures of people.';
