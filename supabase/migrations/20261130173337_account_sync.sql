-- "Lưu vào tài khoản" (plan 2026-11-30-dong-bo-du-lieu, Owner approved Q1–Q6 on 30/11; board R2 and R2b).
-- One learner choice covers saved lessons and the session journal (X3). The learner turns it on or off; off stops every
-- upload (checked here, at the write boundary, PT409) but never blocks reading or deleting their own rows.
-- Learners who already synced the journal through X3 (current wellbeing consent, no choice row yet) count as on (Q2).
-- The journal still needs wellbeing consent 0.2 as before: turning the choice on never widens that consent.
-- Saved lessons: course and lesson ids plus the device time of the last save/unsave, last writer wins, so an unsave on
-- one phone reaches the others (Q5). Unsaved markers are kept 90 days. At most 200 saved lessons per account.
-- "Xóa dữ liệu đã lưu" deletes saved lessons and the journal on the server only (Q3). Account deletion cascades.
-- Clients never touch tables or RPCs: the Edge function `learner-practice` (JWT required) takes the user id from the
-- verified token and calls these service-only RPCs. No IP, device or free text is stored.

create table private.account_sync_choice (
  user_id uuid primary key references auth.users (id) on delete cascade,
  enabled boolean not null,
  copy_version text not null check (copy_version ~ '^[a-z0-9][a-z0-9.-]{0,39}$'),
  changed_at timestamptz not null default pg_catalog.now()
);
alter table private.account_sync_choice enable row level security;
revoke all on table private.account_sync_choice from public, anon, authenticated, service_role;
comment on table private.account_sync_choice is 'Learner choice "Lưu vào tài khoản" (saved lessons and session journal). Service-only RPCs.';

create table private.saved_lessons (
  user_id uuid not null references auth.users (id) on delete cascade,
  course_id text not null check (course_id ~ '^[A-Za-z0-9_-]{1,40}$'),
  lesson_id text not null check (lesson_id ~ '^[A-Za-z0-9_-]{1,40}$'),
  saved boolean not null,
  changed_at timestamptz not null,
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (user_id, course_id, lesson_id)
);
create index saved_lessons_user_changed_idx on private.saved_lessons (user_id, changed_at desc);
alter table private.saved_lessons enable row level security;
revoke all on table private.saved_lessons from public, anon, authenticated, service_role;
comment on table private.saved_lessons is 'Saved lessons synced to the account when "Lưu vào tài khoản" is on; saved=false rows are unsave markers kept 90 days. Service-only RPCs.';

-- On = an explicit choice, or (no choice yet) the X3 journal sync already running under current wellbeing consent.
create or replace function private.mcy_account_sync_on(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce(
    (select c.enabled from private.account_sync_choice c where c.user_id = p_user_id),
    private.mcy_practice_consent_ok(p_user_id));
$function$;
revoke all on function private.mcy_account_sync_on(uuid) from public, anon, authenticated, service_role;

create or replace function private.mcy_account_sync_state(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select pg_catalog.jsonb_build_object(
    'enabled', private.mcy_account_sync_on(p_user_id),
    'explicit', c.user_id is not null,
    'copyVersion', c.copy_version,
    'changedAt', c.changed_at,
    'journalConsent', private.mcy_practice_consent_ok(p_user_id),
    'savedCount', (select pg_catalog.count(*) from private.saved_lessons s where s.user_id = p_user_id and s.saved),
    'journalCount', (select pg_catalog.count(*) from private.practice_entries p where p.user_id = p_user_id))
  from (select 1) one
  left join private.account_sync_choice c on c.user_id = p_user_id;
$function$;
revoke all on function private.mcy_account_sync_state(uuid) from public, anon, authenticated, service_role;

create or replace function public.mcy_account_sync_get(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  perform private.mcy_practice_actor(p_user_id);
  return private.mcy_account_sync_state(p_user_id);
end;
$function$;

create or replace function public.mcy_account_sync_set(p_user_id uuid, p_enabled boolean, p_copy_version text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.mcy_practice_actor(p_user_id);
  if p_enabled is null or p_copy_version is null or p_copy_version !~ '^[a-z0-9][a-z0-9.-]{0,39}$' then
    raise exception using errcode = '22023', message = 'invalid_choice';
  end if;
  -- Same lock as consent and journal writes, so a save racing a switch-off sees one order.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.consent-events:' || p_user_id::text, 0));
  insert into private.account_sync_choice as c (user_id, enabled, copy_version, changed_at)
  values (p_user_id, p_enabled, p_copy_version, pg_catalog.now())
  on conflict (user_id) do update set enabled = excluded.enabled, copy_version = excluded.copy_version, changed_at = excluded.changed_at;
  return private.mcy_account_sync_state(p_user_id);
end;
$function$;

-- Saves 1–20 changes {courseId, lessonId, saved, at}. A change older than the stored one is ignored (last writer wins
-- by device time; times more than a day ahead are clamped). Refused with PT409 while the choice is off.
create or replace function public.mcy_saved_lessons_put(p_user_id uuid, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_item jsonb;
  v_at timestamptz;
  v_applied integer := 0;
  v_count integer := 0;
begin
  perform private.mcy_practice_actor(p_user_id);
  if pg_catalog.jsonb_typeof(p_items) is distinct from 'array'
    or pg_catalog.jsonb_array_length(p_items) < 1 or pg_catalog.jsonb_array_length(p_items) > 20 then
    raise exception using errcode = '22023', message = 'invalid_items';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.consent-events:' || p_user_id::text, 0));
  if not private.mcy_account_sync_on(p_user_id) then
    raise exception using errcode = 'PT409', message = 'account_sync_off';
  end if;

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items) loop
    if pg_catalog.jsonb_typeof(v_item) is distinct from 'object'
      or (select pg_catalog.count(*) from pg_catalog.jsonb_object_keys(v_item) k where k not in ('courseId', 'lessonId', 'saved', 'at')) > 0
      or pg_catalog.jsonb_typeof(v_item -> 'courseId') is distinct from 'string'
      or (v_item ->> 'courseId') !~ '^[A-Za-z0-9_-]{1,40}$'
      or pg_catalog.jsonb_typeof(v_item -> 'lessonId') is distinct from 'string'
      or (v_item ->> 'lessonId') !~ '^[A-Za-z0-9_-]{1,40}$'
      or pg_catalog.jsonb_typeof(v_item -> 'saved') is distinct from 'boolean'
      or pg_catalog.jsonb_typeof(v_item -> 'at') is distinct from 'string'
      or (v_item ->> 'at') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:?\d{2})$' then
      raise exception using errcode = '22023', message = 'invalid_items';
    end if;
    begin
      v_at := least((v_item ->> 'at')::timestamptz, pg_catalog.now() + interval '1 day');
    exception when others then
      raise exception using errcode = '22023', message = 'invalid_items';
    end;
    if v_at < pg_catalog.now() - interval '3 years' then
      raise exception using errcode = '22023', message = 'invalid_items';
    end if;
    insert into private.saved_lessons as s (user_id, course_id, lesson_id, saved, changed_at)
    values (p_user_id, v_item ->> 'courseId', v_item ->> 'lessonId', (v_item ->> 'saved')::boolean, v_at)
    on conflict (user_id, course_id, lesson_id) do update
      set saved = excluded.saved, changed_at = excluded.changed_at, updated_at = pg_catalog.now()
      where s.changed_at < excluded.changed_at;
    if found then v_applied := v_applied + 1; end if;
  end loop;

  if (select pg_catalog.count(*) from private.saved_lessons s where s.user_id = p_user_id and s.saved) > 200 then
    raise exception using errcode = 'PT429', message = 'saved_limit_reached';
  end if;
  delete from private.saved_lessons s where s.user_id = p_user_id and not s.saved and s.changed_at < pg_catalog.now() - interval '90 days';
  select pg_catalog.count(*) into v_count from private.saved_lessons s where s.user_id = p_user_id and s.saved;
  return pg_catalog.jsonb_build_object('received', pg_catalog.jsonb_array_length(p_items), 'applied', v_applied, 'savedCount', v_count);
end;
$function$;

-- Saved lessons and unsave markers, newest first. Readable whether the choice is on or off (the learner's own data).
create or replace function public.mcy_saved_lessons_list(p_user_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $function$
begin
  perform private.mcy_practice_actor(p_user_id);
  delete from private.saved_lessons s where s.user_id = p_user_id and not s.saved and s.changed_at < pg_catalog.now() - interval '90 days';
  return pg_catalog.jsonb_build_object('items', coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('courseId', s.course_id, 'lessonId', s.lesson_id, 'saved', s.saved,
      'at', s.changed_at) order by s.changed_at desc, s.course_id, s.lesson_id)
    from private.saved_lessons s where s.user_id = p_user_id
  ), '[]'::jsonb));
end;
$function$;

-- "Xóa dữ liệu đã lưu": saved lessons and the journal of this account on the server. Works with the choice off and
-- without consent (deleting is never blocked). The choice itself is kept as the learner left it.
create or replace function public.mcy_account_data_delete(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_saved integer;
  v_journal integer;
begin
  perform private.mcy_practice_actor(p_user_id);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.consent-events:' || p_user_id::text, 0));
  delete from private.saved_lessons s where s.user_id = p_user_id;
  get diagnostics v_saved = row_count;
  delete from private.practice_entries p where p.user_id = p_user_id;
  get diagnostics v_journal = row_count;
  return pg_catalog.jsonb_build_object('savedDeleted', v_saved, 'journalDeleted', v_journal);
end;
$function$;

revoke all on function public.mcy_account_sync_get(uuid) from public, anon, authenticated;
revoke all on function public.mcy_account_sync_set(uuid, boolean, text) from public, anon, authenticated;
revoke all on function public.mcy_saved_lessons_put(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.mcy_saved_lessons_list(uuid) from public, anon, authenticated;
revoke all on function public.mcy_account_data_delete(uuid) from public, anon, authenticated;
grant execute on function public.mcy_account_sync_get(uuid) to service_role;
grant execute on function public.mcy_account_sync_set(uuid, boolean, text) to service_role;
grant execute on function public.mcy_saved_lessons_put(uuid, jsonb) to service_role;
grant execute on function public.mcy_saved_lessons_list(uuid) to service_role;
grant execute on function public.mcy_account_data_delete(uuid) to service_role;

-- Journal writes (X3) also stop while the choice is off. Drift guard: patch the writer only if the consent check text
-- occurs exactly once; the wellbeing consent check itself stays unchanged.
do $migration$
declare
  v_oid oid := 'public.mcy_practice_entries_save(uuid,jsonb)'::regprocedure;
  v_def text := pg_catalog.pg_get_functiondef(v_oid);
  v_anchor constant text := $t$if not private.mcy_practice_consent_ok(p_user_id) then$t$;
  v_count int := (pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, v_anchor, ''))) / pg_catalog.length(v_anchor);
begin
  if v_count <> 1 or pg_catalog.strpos(v_def, 'account_sync_off') > 0 then
    raise exception 'drift guard: practice writer text changed (anchor found % times)', v_count;
  end if;
  v_def := pg_catalog.replace(v_def, v_anchor,
    $t$if exists (select 1 from private.account_sync_choice c where c.user_id = p_user_id and not c.enabled) then raise exception using errcode = 'PT409', message = 'account_sync_off'; end if; $t$ || v_anchor);
  execute v_def;
end;
$migration$;
