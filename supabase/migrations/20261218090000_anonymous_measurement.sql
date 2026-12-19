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
-- Owner: mcy_owner_measure_config_get / _set (optimistic revision, audited), _summary (aggregates with denominators, small counts suppressed in the database), _purge_all (typed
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

-- Aggregates for the Owner screen. Every figure comes with its denominator.
-- SMALL COUNTS (Owner decision 19/12/2026): the database itself hides any figure that could single out a device, so no caller of this RPC
-- (the Edge, a log, a future screen) ever receives one. Each reported figure is a "cell" {v: value, n: distinct installs behind it}:
--  * Primary rule: a cell with 1 to 9 installs behind it is returned as null and listed in "suppressed" as 'small' (shown "ít hơn 10").
--    A cell with 0 installs is a true 0 and stays 0 (it singles nobody out). This covers active installs per day and in the range, every
--    event count (per day and per range), every lesson entry point, programme day, share kind, platform, check-in, the retention cohorts
--    and their numerators, and the stored totals. A total is shown only when it is itself built on 10 installs or more.
--  * Complementary rule: within every group whose parts add up to a total that is shown (each event's days; the daily active installs;
--    lesson starts and completions per entry point; programme days; share kinds; platforms; the seven event totals; each retention
--    cohort split into "returned" and the implicit "did not return"), a group may never have exactly one hidden part, or that part would
--    be the total minus the others. When it has exactly one, the smallest other non-zero visible part is also hidden, as 'complement'
--    (shown "ẩn", never "ít hơn 10", because it may be 10 or more); with no such part the total is hidden instead. The pass repeats until no
--    group changes, so a cell hidden by one group is protected in every other group it belongs to.
--  * Not covered (stated in the plan): differences between two answers (two ranges, or the same range on two days) can still narrow a
--    figure down; the screen reads one range at a time and no export exists.
-- Retention is classic day-N: an install first seen on day X "returned" on D1 when it has an app_open on X + 1 (D7: X + 7); only
-- cohorts whose target day is already finished are counted (first seen 2 days ago for D1, 8 days ago for D7). Activation: a lesson_start on the first day seen.

-- p_cells {"path": {"v": value, "n": installs}}, p_groups [{"total": "path", "parts": ["path", ...]}]; returns {"path": "small" | "complement"}.
create function private.mcy_measure_suppress(p_cells jsonb, p_groups jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  v_min constant integer := 10;
  v_hidden jsonb;
  v_group jsonb;
  v_changed boolean := true;
  v_count integer;
  v_pick text;
begin
  select coalesce(pg_catalog.jsonb_object_agg(c.key, 'small'::text), '{}'::jsonb) into v_hidden
  from pg_catalog.jsonb_each(p_cells) as c(key, value)
  where (c.value ->> 'n')::bigint between 1 and v_min - 1;
  while v_changed loop
    v_changed := false;
    for v_group in select g.value from pg_catalog.jsonb_array_elements(p_groups) as g(value) loop
      continue when v_hidden ? (v_group ->> 'total');
      select pg_catalog.count(*)::integer into v_count
      from pg_catalog.jsonb_array_elements_text(v_group -> 'parts') as p(key) where v_hidden ? p.key;
      continue when v_count <> 1;
      select p.key into v_pick
      from pg_catalog.jsonb_array_elements_text(v_group -> 'parts') as p(key)
      where not (v_hidden ? p.key) and coalesce((p_cells -> p.key ->> 'v')::bigint, 0) > 0
      order by (p_cells -> p.key ->> 'v')::bigint, p.key collate "C" limit 1;
      v_hidden := v_hidden || pg_catalog.jsonb_build_object(coalesce(v_pick, v_group ->> 'total'), 'complement'::text);
      v_changed := true;
    end loop;
  end loop;
  return v_hidden;
end $$;

-- One reported figure: null when hidden, else the value (or the install count, p_field 'n'); a path with no cell is a true 0.
create function private.mcy_measure_cell(p_cells jsonb, p_hidden jsonb, p_key text, p_field text default 'v') returns bigint
language sql immutable set search_path = '' as $$
  select case when p_hidden ? p_key then null else coalesce((p_cells -> p_key ->> p_field)::bigint, 0) end
$$;

create function public.mcy_owner_measure_summary(p_actor uuid, p_days integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (pg_catalog.now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_from date;
  v_cells jsonb;
  v_groups jsonb;
  v_hidden jsonb;
  v_retention jsonb;
  v_installs bigint;
  v_all_events bigint;
  v_all_installs bigint;
  v_oldest date;
  v_newest date;
  v_daily jsonb;
  v_lessons jsonb;
  v_programme jsonb;
  v_platforms jsonb;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_days is null or p_days not between 1 and 90 then
    raise exception using errcode = '22023', message = 'invalid_measure_range';
  end if;
  perform private.mcy_measure_purge_expired(null);
  v_from := v_today - (p_days - 1);

  -- 1. Every figure of the range in one pass: v = events (installs for the "active" and platform cells), n = distinct installs.
  select coalesce(pg_catalog.jsonb_object_agg(g.key, pg_catalog.jsonb_build_object('v', g.v, 'n', g.n)), '{}'::jsonb) into v_cells
  from (select case
      when grouping(e.occurred_on) = 0 and grouping(e.name) = 0
        then 'daily.' || pg_catalog.to_char(e.occurred_on, 'YYYY-MM-DD') || '.' || e.name
      when grouping(e.occurred_on) = 0 then 'daily.' || pg_catalog.to_char(e.occurred_on, 'YYYY-MM-DD') || '.active_installs'
      when grouping(e.source) = 0 then case when e.source is not null
        then 'lessons.' || e.source || case when e.name = 'lesson_start' then '.started' else '.completed' end end
      when grouping(e.programme_day) = 0 then case when e.programme_day is not null then 'programme.' || e.programme_day::text end
      when grouping(e.share_kind) = 0 then case when e.share_kind is not null then 'share.' || e.share_kind end
      when grouping(e.name) = 0 then 'events.' || e.name
      when grouping(e.platform) = 0 then 'platforms.' || e.platform
      else 'active.installs' end as key,
      case when grouping(e.name) = 1 then pg_catalog.count(distinct e.install_key) else pg_catalog.count(*) end as v,
      pg_catalog.count(distinct e.install_key) as n
    from private.mcy_measure_events e where e.occurred_on between v_from and v_today
    group by grouping sets ((e.occurred_on, e.name), (e.occurred_on), (e.name, e.source), (e.name, e.programme_day), (e.name, e.share_kind),
      (e.name), (e.platform), ())) g
  where g.key is not null;
  v_cells := v_cells || pg_catalog.jsonb_build_object('active.install_days', pg_catalog.jsonb_build_object(
    'v', (select coalesce(pg_catalog.sum((c.value ->> 'v')::bigint), 0) from pg_catalog.jsonb_each(v_cells) as c(key, value)
      where c.key like 'daily.%.active_installs'),
    'n', coalesce((v_cells -> 'active.installs' ->> 'n')::bigint, 0)));

  -- 2. Retention cohorts (installs first seen in the range) with the implicit "did not return" part of each.
  select pg_catalog.jsonb_build_object(
    'd1', pg_catalog.jsonb_build_array(pg_catalog.count(*) filter (where i.first_on <= v_today - 2),
      pg_catalog.count(*) filter (where i.first_on <= v_today - 2 and exists (
        select 1 from private.mcy_measure_events e where e.install_key = i.install_key and e.name = 'app_open' and e.occurred_on = i.first_on + 1))),
    'd7', pg_catalog.jsonb_build_array(pg_catalog.count(*) filter (where i.first_on <= v_today - 8),
      pg_catalog.count(*) filter (where i.first_on <= v_today - 8 and exists (
        select 1 from private.mcy_measure_events e where e.install_key = i.install_key and e.name = 'app_open' and e.occurred_on = i.first_on + 7))),
    'activation', pg_catalog.jsonb_build_array(pg_catalog.count(*),
      pg_catalog.count(*) filter (where exists (
        select 1 from private.mcy_measure_events e where e.install_key = i.install_key and e.name = 'lesson_start' and e.occurred_on = i.first_on))))
  into v_retention from private.mcy_measure_installs i where i.first_on between v_from and v_today;
  select v_cells || coalesce(pg_catalog.jsonb_object_agg(x.key, pg_catalog.jsonb_build_object('v', x.v, 'n', x.v)), '{}'::jsonb) into v_cells
  from (select 'retention.' || r.metric || '.' || p.part as key,
      case p.part when 'cohort' then (v_retention -> r.metric ->> 0)::bigint when 'not' then (v_retention -> r.metric ->> 0)::bigint - (v_retention -> r.metric ->> 1)::bigint
        else (v_retention -> r.metric ->> 1)::bigint end as v
    from (values ('d1', 'returned'), ('d7', 'returned'), ('activation', 'started_lesson_on_first_day')) as r(metric, numerator)
    cross join lateral (values ('cohort'), (r.numerator), ('not')) as p(part)) x;

  -- 3. What is stored in all (after the purge above): installs and events.
  select pg_catalog.count(*) into v_installs from private.mcy_measure_installs;
  select pg_catalog.count(*), pg_catalog.count(distinct e.install_key), pg_catalog.min(e.occurred_on), pg_catalog.max(e.occurred_on)
  into v_all_events, v_all_installs, v_oldest, v_newest from private.mcy_measure_events e;
  v_cells := v_cells || pg_catalog.jsonb_build_object(
    'totals.installs', pg_catalog.jsonb_build_object('v', v_installs, 'n', v_installs),
    'totals.events', pg_catalog.jsonb_build_object('v', v_all_events, 'n', v_all_installs));

  -- 4. The groups whose parts add up to a shown total, then the two rules.
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('total', g.total, 'parts', g.parts)), '[]'::jsonb) into v_groups
  from (select case when pg_catalog.split_part(c.key, '.', 3) = 'active_installs' then 'active.install_days'
        else 'events.' || pg_catalog.split_part(c.key, '.', 3) end as total, pg_catalog.jsonb_agg(c.key) as parts
      from pg_catalog.jsonb_object_keys(v_cells) as c(key) where c.key like 'daily.%' group by 1
    union all
    select case when c.key like 'lessons.%.started' then 'events.lesson_start' when c.key like 'lessons.%' then 'events.lesson_complete'
        when c.key like 'programme.%' then 'events.programme_day_done' when c.key like 'share.%' then 'events.share_tap'
        when c.key like 'platforms.%' then 'active.installs' else 'totals.events' end, pg_catalog.jsonb_agg(c.key)
      from pg_catalog.jsonb_object_keys(v_cells) as c(key)
      where c.key like 'lessons.%' or c.key like 'programme.%' or c.key like 'share.%' or c.key like 'platforms.%' or c.key like 'events.%' group by 1
    union all
    select 'retention.' || r.metric || '.cohort', pg_catalog.jsonb_build_array('retention.' || r.metric || '.' || r.numerator, 'retention.' || r.metric || '.not')
      from (values ('d1', 'returned'), ('d7', 'returned'), ('activation', 'started_lesson_on_first_day')) as r(metric, numerator)) g;
  v_hidden := private.mcy_measure_suppress(v_cells, v_groups);

  -- 5. The answer, built only through private.mcy_measure_cell (null when hidden).
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('day', d.day,
      'active_installs', private.mcy_measure_cell(v_cells, v_hidden, 'daily.' || d.day || '.active_installs'),
      'app_open', private.mcy_measure_cell(v_cells, v_hidden, 'daily.' || d.day || '.app_open'),
      'lesson_start', private.mcy_measure_cell(v_cells, v_hidden, 'daily.' || d.day || '.lesson_start'),
      'lesson_complete', private.mcy_measure_cell(v_cells, v_hidden, 'daily.' || d.day || '.lesson_complete'),
      'programme_day_done', private.mcy_measure_cell(v_cells, v_hidden, 'daily.' || d.day || '.programme_day_done'),
      'checkin_open', private.mcy_measure_cell(v_cells, v_hidden, 'daily.' || d.day || '.checkin_open'),
      'checkin_save', private.mcy_measure_cell(v_cells, v_hidden, 'daily.' || d.day || '.checkin_save'),
      'share_tap', private.mcy_measure_cell(v_cells, v_hidden, 'daily.' || d.day || '.share_tap')) order by d.day), '[]'::jsonb) into v_daily
  from (select distinct pg_catalog.split_part(c.key, '.', 2) as day from pg_catalog.jsonb_object_keys(v_cells) as c(key) where c.key like 'daily.%') d;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('source', s.source,
      'started', private.mcy_measure_cell(v_cells, v_hidden, 'lessons.' || s.source || '.started'),
      'completed', private.mcy_measure_cell(v_cells, v_hidden, 'lessons.' || s.source || '.completed'),
      'started_installs', private.mcy_measure_cell(v_cells, v_hidden, 'lessons.' || s.source || '.started', 'n')) order by s.source), '[]'::jsonb) into v_lessons
  from (select distinct pg_catalog.split_part(c.key, '.', 2) as source from pg_catalog.jsonb_object_keys(v_cells) as c(key) where c.key like 'lessons.%') s;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('day', p.day,
      'installs', private.mcy_measure_cell(v_cells, v_hidden, 'programme.' || p.day::text, 'n'),
      'events', private.mcy_measure_cell(v_cells, v_hidden, 'programme.' || p.day::text)) order by p.day), '[]'::jsonb) into v_programme
  from (select pg_catalog.split_part(c.key, '.', 2)::integer as day from pg_catalog.jsonb_object_keys(v_cells) as c(key) where c.key like 'programme.%') p;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('platform', p.platform,
      'installs', private.mcy_measure_cell(v_cells, v_hidden, 'platforms.' || p.platform)) order by p.platform), '[]'::jsonb) into v_platforms
  from (select pg_catalog.split_part(c.key, '.', 2) as platform from pg_catalog.jsonb_object_keys(v_cells) as c(key) where c.key like 'platforms.%') p;

  return pg_catalog.jsonb_build_object('from', v_from, 'to', v_today, 'days', p_days, 'min_n', 10,
    'daily', v_daily, 'lessons', v_lessons, 'programme', v_programme,
    'events', (select pg_catalog.jsonb_object_agg(n.name, private.mcy_measure_cell(v_cells, v_hidden, 'events.' || n.name))
      from pg_catalog.unnest(array['app_open', 'lesson_start', 'lesson_complete', 'programme_day_done', 'checkin_open', 'checkin_save', 'share_tap']) as n(name)),
    'active', pg_catalog.jsonb_build_object('installs', private.mcy_measure_cell(v_cells, v_hidden, 'active.installs'),
      'install_days', private.mcy_measure_cell(v_cells, v_hidden, 'active.install_days')),
    'checkin', pg_catalog.jsonb_build_object(
      'opens', private.mcy_measure_cell(v_cells, v_hidden, 'events.checkin_open'),
      'saves', private.mcy_measure_cell(v_cells, v_hidden, 'events.checkin_save'),
      'open_installs', private.mcy_measure_cell(v_cells, v_hidden, 'events.checkin_open', 'n'),
      'save_installs', private.mcy_measure_cell(v_cells, v_hidden, 'events.checkin_save', 'n')),
    'share', pg_catalog.jsonb_build_object('card', private.mcy_measure_cell(v_cells, v_hidden, 'share.card'),
      'invite', private.mcy_measure_cell(v_cells, v_hidden, 'share.invite')),
    'retention', pg_catalog.jsonb_build_object(
      'd1', pg_catalog.jsonb_build_object('cohort', private.mcy_measure_cell(v_cells, v_hidden, 'retention.d1.cohort'),
        'returned', private.mcy_measure_cell(v_cells, v_hidden, 'retention.d1.returned')),
      'd7', pg_catalog.jsonb_build_object('cohort', private.mcy_measure_cell(v_cells, v_hidden, 'retention.d7.cohort'),
        'returned', private.mcy_measure_cell(v_cells, v_hidden, 'retention.d7.returned')),
      'activation', pg_catalog.jsonb_build_object('cohort', private.mcy_measure_cell(v_cells, v_hidden, 'retention.activation.cohort'),
        'started_lesson_on_first_day', private.mcy_measure_cell(v_cells, v_hidden, 'retention.activation.started_lesson_on_first_day'))),
    'platforms', v_platforms,
    -- The first and last stored day would date a lone device: they go with the event total.
    'totals', pg_catalog.jsonb_build_object('installs', private.mcy_measure_cell(v_cells, v_hidden, 'totals.installs'),
      'events', private.mcy_measure_cell(v_cells, v_hidden, 'totals.events'),
      'oldest_day', case when v_hidden ? 'totals.events' then null else v_oldest end,
      'newest_day', case when v_hidden ? 'totals.events' then null else v_newest end),
    -- Why each null is null; the implicit "did not return" parts are never reported, so neither are their reasons.
    'suppressed', (select coalesce(pg_catalog.jsonb_object_agg(h.key, h.value), '{}'::jsonb) from pg_catalog.jsonb_each(v_hidden) as h(key, value)
      where h.key not like 'retention.%.not'));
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
  -- The audit row stores the two deleted totals (how many events and installs went), no personal data: no install key, day or event.
  perform private.mcy_live_audit(p_actor, 'measure.purge_all', 'mcy_measure_events', null, 'Owner deleted all measurement data',
    pg_catalog.jsonb_build_object('events', v_events, 'installs', v_installs));
  return pg_catalog.jsonb_build_object('deleted_events', v_events, 'deleted_installs', v_installs);
end $$;

-- 5. Privileges.
revoke all on function private.mcy_measure_key(uuid), private.mcy_measure_event_valid(jsonb), private.mcy_measure_purge_expired(integer),
  private.mcy_measure_config_json(private.mcy_measure_config), private.mcy_measure_suppress(jsonb, jsonb), private.mcy_measure_cell(jsonb, jsonb, text, text)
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
comment on function public.mcy_owner_measure_summary(uuid, integer) is 'Owner aggregates (1-90 days) with denominators; any figure behind 1-9 installs is null (suppressed: small), plus complementary suppression (suppressed: complement); deletes rows past retention first.';
comment on function public.mcy_owner_measure_purge_all(uuid, text) is 'Owner deletes all measurement data (typed confirmation); audited with the deleted totals only (events, installs), no personal data.';
