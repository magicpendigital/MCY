-- X3 (plan 2026-11-30-x3-account-practice-sync, Owner approved 30/11 Q1–Q6): practice sessions and the learner's own
-- answer after a session follow the account, so the weekly rhythm and "Lần trước" survive a change of phone.
-- Stored only with current terms, privacy and wellbeing-data consent (checked here, at the write boundary). One row per
-- session: local date, kind (a Chút sequence or a course lesson marked as practised), Chút area, clips watched/total,
-- seconds, and the self-reported answer (better, unchanged, worse, uncertain, skipped, or none). No free-text notes.
-- Kept 12 months (older rows are removed on the next save); deleted with the account (cascade) or by the learner.
-- Clients never touch the table or the RPCs: the Edge function `learner-practice` (JWT required) takes the user id from
-- the verified token and calls these service-only RPCs.

create table private.practice_entries (
  user_id uuid not null references auth.users (id) on delete cascade,
  id uuid not null,
  day date not null,
  kind text not null check (kind in ('chut', 'lesson')),
  region_id text check (region_id in ('neck-shoulders', 'back', 'hips-legs', 'whole-body')),
  watched smallint not null check (watched between 0 and 100),
  total smallint not null check (total between 0 and 100),
  seconds integer not null check (seconds between 0 and 86400),
  outcome text check (outcome in ('better', 'unchanged', 'worse', 'uncertain', 'skipped')),
  recorded_at timestamptz not null,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (user_id, id),
  check (watched <= total),
  check (kind = 'lesson' or watched >= 1),
  check (kind = 'chut' or (region_id is null and watched = 0 and total = 0 and seconds = 0))
);
create index practice_entries_user_day_idx on private.practice_entries (user_id, day desc);
create index practice_entries_user_created_idx on private.practice_entries (user_id, created_at desc);

alter table private.practice_entries enable row level security;
revoke all on table private.practice_entries from public, anon, authenticated, service_role;
comment on table private.practice_entries is 'Learner practice sessions and self-reported answers synced to the account (X3). Service-only RPCs; wellbeing consent required to write or read.';

-- Current terms, privacy and wellbeing-data consent, the same rule as the check-in writer.
create or replace function private.mcy_practice_consent_ok(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select pg_catalog.count(*) = 3 from (values
    ('terms', 'terms-review-0.1'),
    ('privacy', 'privacy-review-0.1'),
    ('wellbeing_data', 'wellbeing-data-review-0.2')
  ) as required(purpose, policy_version)
  where exists (
    select 1 from private.consent_events e
    where e.user_id = p_user_id
      and e.purpose = required.purpose
      and e.action = 'granted'
      and e.policy_version = required.policy_version
      and not exists (
        select 1 from private.consent_events newer
        where newer.user_id = e.user_id and newer.purpose = e.purpose
          and (newer.occurred_at, newer.created_at, newer.id) > (e.occurred_at, e.created_at, e.id)
      )
  );
$function$;
revoke all on function private.mcy_practice_consent_ok(uuid) from public, anon, authenticated, service_role;

create or replace function private.mcy_practice_actor(p_user_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if p_user_id is null or not exists (select 1 from auth.users u where u.id = p_user_id) then
    raise exception using errcode = '42501', message = 'account_required';
  end if;
end;
$function$;
revoke all on function private.mcy_practice_actor(uuid) from public, anon, authenticated, service_role;

create or replace function private.mcy_practice_entry_json(e private.practice_entries)
returns jsonb
language sql
immutable
set search_path = ''
as $function$
  select pg_catalog.jsonb_build_object('id', e.id, 'day', e.day, 'kind', e.kind, 'regionId', e.region_id, 'watched', e.watched,
    'total', e.total, 'seconds', e.seconds, 'outcome', e.outcome, 'recordedAt', e.recorded_at);
$function$;
revoke all on function private.mcy_practice_entry_json(private.practice_entries) from public, anon, authenticated, service_role;

-- Saves 1–20 entries. A known id updates only its answer (the end screen records the session first and the answer later);
-- everything else about a saved session is fixed. At most 200 new rows per account per day (PT429).
create or replace function public.mcy_practice_entries_save(p_user_id uuid, p_entries jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_item jsonb;
  v_today date := (pg_catalog.now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_new integer := 0;
  v_saved integer := 0;
  v_day date;
  v_kind text;
  v_outcome text;
begin
  perform private.mcy_practice_actor(p_user_id);
  if pg_catalog.jsonb_typeof(p_entries) is distinct from 'array'
    or pg_catalog.jsonb_array_length(p_entries) < 1 or pg_catalog.jsonb_array_length(p_entries) > 20 then
    raise exception using errcode = '22023', message = 'invalid_entries';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.consent-events:' || p_user_id::text, 0));
  if not private.mcy_practice_consent_ok(p_user_id) then
    raise exception using errcode = '42501', message = 'wellbeing_consent_required';
  end if;

  for v_item in select value from pg_catalog.jsonb_array_elements(p_entries) loop
    if pg_catalog.jsonb_typeof(v_item) is distinct from 'object'
      or (select pg_catalog.count(*) from pg_catalog.jsonb_object_keys(v_item) k
          where k not in ('id', 'day', 'kind', 'regionId', 'watched', 'total', 'seconds', 'outcome', 'recordedAt')) > 0
      or pg_catalog.jsonb_typeof(v_item -> 'id') is distinct from 'string'
      or (v_item ->> 'id') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or pg_catalog.jsonb_typeof(v_item -> 'day') is distinct from 'string'
      or (v_item ->> 'day') !~ '^\d{4}-\d{2}-\d{2}$'
      or pg_catalog.jsonb_typeof(v_item -> 'kind') is distinct from 'string'
      or ((v_item ? 'regionId') and pg_catalog.jsonb_typeof(v_item -> 'regionId') not in ('string', 'null'))
      or pg_catalog.jsonb_typeof(v_item -> 'watched') is distinct from 'number'
      or pg_catalog.jsonb_typeof(v_item -> 'total') is distinct from 'number'
      or pg_catalog.jsonb_typeof(v_item -> 'seconds') is distinct from 'number'
      or pg_catalog.jsonb_typeof(v_item -> 'recordedAt') is distinct from 'string'
      -- ISO 8601 with a time zone only, so words Postgres accepts ('now', 'yesterday', 'infinity') are refused.
      or (v_item ->> 'recordedAt') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:?\d{2})$' then
      raise exception using errcode = '22023', message = 'invalid_entries';
    end if;
    begin
      v_day := (v_item ->> 'day')::date;
    exception when others then
      raise exception using errcode = '22023', message = 'invalid_entries';
    end;
    -- Local dates: not in the future beyond one day (time zones), not older than the 12 months kept.
    if v_day > v_today + 1 or v_day < v_today - 365 then
      raise exception using errcode = '22023', message = 'invalid_entries';
    end if;
    v_kind := v_item ->> 'kind';
    v_outcome := case when pg_catalog.jsonb_typeof(v_item -> 'outcome') = 'string' then v_item ->> 'outcome' else null end;
    if (v_item ? 'outcome') and pg_catalog.jsonb_typeof(v_item -> 'outcome') not in ('string', 'null') then
      raise exception using errcode = '22023', message = 'invalid_entries';
    end if;

    begin
      insert into private.practice_entries (user_id, id, day, kind, region_id, watched, total, seconds, outcome, recorded_at)
      values (p_user_id, (v_item ->> 'id')::uuid, v_day, v_kind,
        case when pg_catalog.jsonb_typeof(v_item -> 'regionId') = 'string' then v_item ->> 'regionId' else null end,
        (v_item ->> 'watched')::smallint, (v_item ->> 'total')::smallint, (v_item ->> 'seconds')::integer, v_outcome,
        least((v_item ->> 'recordedAt')::timestamptz, pg_catalog.now() + interval '1 day'))
      on conflict (user_id, id) do nothing;
    exception when check_violation or invalid_text_representation or numeric_value_out_of_range or invalid_datetime_format
      or datetime_field_overflow or not_null_violation then
      raise exception using errcode = '22023', message = 'invalid_entries';
    end;
    if found then
      v_new := v_new + 1;
    elsif v_outcome is not null then
      update private.practice_entries p set outcome = v_outcome, updated_at = pg_catalog.now()
      where p.user_id = p_user_id and p.id = (v_item ->> 'id')::uuid and p.outcome is distinct from v_outcome;
    end if;
    v_saved := v_saved + 1;
  end loop;

  if v_new > 0 and (select pg_catalog.count(*) from private.practice_entries p
      where p.user_id = p_user_id and p.created_at > pg_catalog.now() - interval '1 day') > 200 then
    raise exception using errcode = 'PT429', message = 'practice_limit_reached';
  end if;

  delete from private.practice_entries p where p.user_id = p_user_id and p.day < v_today - 365;
  return pg_catalog.jsonb_build_object('saved', v_saved, 'created', v_new);
end;
$function$;

-- Sessions from p_since (at most 12 months back), newest first, at most 500.
create or replace function public.mcy_practice_entries_list(p_user_id uuid, p_since date)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare
  v_today date := (pg_catalog.now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_since date := greatest(coalesce(p_since, v_today - 56), v_today - 365);
begin
  perform private.mcy_practice_actor(p_user_id);
  if not private.mcy_practice_consent_ok(p_user_id) then
    raise exception using errcode = '42501', message = 'wellbeing_consent_required';
  end if;
  -- Retention also runs on every read, so a learner who only opens the app still loses rows older than 12 months.
  delete from private.practice_entries p where p.user_id = p_user_id and p.day < v_today - 365;
  return pg_catalog.jsonb_build_object('entries', coalesce((
    select pg_catalog.jsonb_agg(private.mcy_practice_entry_json(p) order by p.day desc, p.recorded_at desc)
    from (select * from private.practice_entries p
          where p.user_id = p_user_id and p.day >= v_since
          order by p.day desc, p.recorded_at desc limit 500) p
  ), '[]'::jsonb));
end;
$function$;

-- "Xóa nhịp tập trong tài khoản": every row of this account. Works without consent (withdrawing must not block deleting).
create or replace function public.mcy_practice_entries_delete(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_deleted integer;
begin
  perform private.mcy_practice_actor(p_user_id);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.consent-events:' || p_user_id::text, 0));
  delete from private.practice_entries p where p.user_id = p_user_id;
  get diagnostics v_deleted = row_count;
  return pg_catalog.jsonb_build_object('deleted', v_deleted);
end;
$function$;

revoke all on function public.mcy_practice_entries_save(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.mcy_practice_entries_list(uuid, date) from public, anon, authenticated;
revoke all on function public.mcy_practice_entries_delete(uuid) from public, anon, authenticated;
grant execute on function public.mcy_practice_entries_save(uuid, jsonb) to service_role;
grant execute on function public.mcy_practice_entries_list(uuid, date) to service_role;
grant execute on function public.mcy_practice_entries_delete(uuid) to service_role;
