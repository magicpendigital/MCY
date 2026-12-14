-- APPLIED to staging (mcy-staging) on 14/12/2026 at the Owner's request; remote version 20261214074758 (this file renamed to it). Readback: tables RLS on and no
-- API-role privileges, functions security definer / search_path empty / EXECUTE service_role only, counts 71/77/77/153 unchanged, snapshot builds (56 items, none chut_pool).
-- Plan: plans/active/2026-12-14-chut-lesson-pool.md (CL4, R3). Owner approved the direction and the board on 14/12/2026
-- ("Duyệt, push", "Duyệt, làm tiếp"). Rehearsal: tests/chut-lesson-pool-rehearsal.cjs (PGlite).
--
-- Chút (rule-based, no AI) may choose a video lesson only when ALL of these hold: the lesson version is shown to learners, its four
-- required labels are complete (areas, pace, floorContact, guidance), the Owner switched "cho Chút dùng" on for that EXACT version,
-- and the Owner's global switch "Chút dùng kho bài" is on. This file adds the two switches and one key in the public snapshot; it
-- seeds nothing (no row = everything off, learners keep the 15 fixed lessons) and changes no version, hash, review record,
-- visibility switch, Owner declaration or AI catalog (`ai_eligible` stays a separate switch on purpose).
--  * private.mcy_chut_pool_lessons: one row per (item, content version). A new version of a lesson has no row, so it starts OFF.
--    Turning a row off keeps it (audit); the version itself is immutable.
--  * private.mcy_chut_pool_config: the single global switch row (absent = off). private.mcy_chut_pool_events: audit of every
--    change. The log is kept by privileges (no API role holds any privilege; the writers only insert); actor_id references
--    auth.users ON DELETE SET NULL so deleting an account can clear the actor (no update/delete guard trigger, as in the AI catalog).
--  * public.mcy_chut_pool_set / mcy_chut_pool_global_set / mcy_chut_pool_list: Owner only (identity re-checked after the lock),
--    200 changes per 24 h (PT429). A lesson can be switched on only for a version the Owner approved in Duyệt nội dung
--    (22023 content_not_approved) whose four required labels are complete (22023 labels_incomplete); this never writes a review record.
--  * private.mcy_content_snapshot_build(): patched in place (drift guard) to add ONE boolean per item, `chut_pool`: true only for a
--    video lesson at a version that is switched on, labels complete, with the global switch on. The Edge (contentPublication.ts)
--    publishes `labels` for exactly those lessons and for no other; an older Edge ignores the key. Expand-only.
-- Every function: security definer, search_path '', EXECUTE for service_role only. Conflicts would use PT409; nothing here raises
-- 40001/40P01 (INC-002). Rollback: turn the global switch off (or a lesson off) and republish the snapshot; to remove the file,
-- re-create private.mcy_content_snapshot_build() with the body of 20261211190157 and drop the objects below.
--
-- Drift guard: private.mcy_content_snapshot_build() must have the md5 of pg_get_functiondef read on staging on 14/12/2026
-- (61d8a0f6c69e3c95f4d6da0e2971ff8b, the body of 20261211190157); the new pool objects must not exist yet (else 55000).
do $guard$
declare
  v_snapshot text := pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('private.mcy_content_snapshot_build()')));
begin
  if pg_catalog.to_regprocedure('private.mcy_content_snapshot_build()') is null then
    raise exception 'chut pool: private.mcy_content_snapshot_build is missing' using errcode = '55000';
  end if;
  if pg_catalog.to_regclass('private.mcy_chut_pool_lessons') is not null or pg_catalog.to_regclass('private.mcy_chut_pool_config') is not null
    or pg_catalog.to_regclass('private.mcy_chut_pool_events') is not null or pg_catalog.to_regprocedure('public.mcy_chut_pool_set(uuid,text,integer,boolean)') is not null then
    raise exception 'chut pool: already applied' using errcode = '55000';
  end if;
  if v_snapshot is distinct from '61d8a0f6c69e3c95f4d6da0e2971ff8b' then
    raise exception 'chut pool: drift in private.mcy_content_snapshot_build' using errcode = '55000';
  end if;
end $guard$;

create table private.mcy_chut_pool_lessons (
  item_id text not null check (item_id ~ '^[a-z0-9_-]{1,80}$'),
  content_version text not null check (content_version ~ '^[a-f0-9]{64}$'),
  enabled boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (item_id, content_version)
);
create table private.mcy_chut_pool_config (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
create table private.mcy_chut_pool_events (
  id bigint generated always as identity primary key,
  scope text not null check (scope in ('lesson', 'global')),
  item_id text,
  content_version text,
  enabled boolean not null,
  actor_id uuid references auth.users(id) on delete set null,
  occurred_at timestamptz not null default now(),
  check ((scope = 'global' and item_id is null and content_version is null) or (scope = 'lesson' and item_id is not null and content_version is not null))
);
create index mcy_chut_pool_events_actor_time on private.mcy_chut_pool_events(actor_id, occurred_at desc);
alter table private.mcy_chut_pool_lessons enable row level security;
alter table private.mcy_chut_pool_config enable row level security;
alter table private.mcy_chut_pool_events enable row level security;
revoke all on private.mcy_chut_pool_lessons, private.mcy_chut_pool_config, private.mcy_chut_pool_events from public, anon, authenticated, service_role;
revoke all on sequence private.mcy_chut_pool_events_id_seq from public, anon, authenticated, service_role;

-- The same rule as supabase/functions/_shared/contentWorkspaceContract.ts missingForChut, read from a version's payload: areas is a
-- non-empty list of the five known areas; labels.pace slow|steady; labels.floorContact boolean; labels.guidance more|less.
create function private.mcy_chut_labels_ok(p_payload jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(pg_catalog.jsonb_typeof(p_payload -> 'areas') = 'array' and pg_catalog.jsonb_array_length(p_payload -> 'areas') > 0
    and not exists (select 1 from pg_catalog.jsonb_array_elements(p_payload -> 'areas') e
      where pg_catalog.jsonb_typeof(e) <> 'string' or e #>> '{}' not in ('neck-shoulders', 'back', 'hips-legs', 'whole-body', 'poses'))
    and pg_catalog.jsonb_typeof(p_payload #> '{labels,pace}') = 'string' and (p_payload #>> '{labels,pace}') in ('slow', 'steady')
    and pg_catalog.jsonb_typeof(p_payload #> '{labels,floorContact}') = 'boolean'
    and pg_catalog.jsonb_typeof(p_payload #> '{labels,guidance}') = 'string' and (p_payload #>> '{labels,guidance}') in ('more', 'less'), false)
$$;
revoke all on function private.mcy_chut_labels_ok(jsonb) from public, anon, authenticated, service_role;

create function public.mcy_chut_pool_set(p_actor_id uuid, p_item_id text, p_seq integer, p_enabled boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v private.mcy_content_versions%rowtype; cur private.mcy_chut_pool_lessons%rowtype; had boolean;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  if p_item_id is null or p_item_id !~ '^[a-z0-9_-]{1,80}$' or p_seq is null or p_seq < 1 or p_enabled is null then
    raise exception using errcode = '22023', message = 'invalid_chut_pool_entry';
  end if;
  perform pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-chut-pool:' || p_item_id, 0));
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  if (select pg_catalog.count(*) from private.mcy_chut_pool_events where actor_id = p_actor_id and occurred_at > pg_catalog.clock_timestamp() - interval '24 hours') >= 200 then
    raise exception using errcode = 'PT429', message = 'chut_pool_limit_reached';
  end if;
  select x.* into v from private.mcy_content_versions x join private.mcy_content_items i on i.item_id = x.item_id and i.kind = 'video_lesson'
    where x.item_id = p_item_id and x.seq = p_seq;
  if not found then raise exception using errcode = '22023', message = 'content_item_not_found'; end if;
  if p_enabled then
    -- Only a version the Owner approved in Duyệt nội dung, with the four required labels complete at that very version.
    if not exists (select 1 from private.mcy_content_review_states s where s.candidate_id = v.item_id and s.content_version = v.content_hash and s.decision = 'approved') then
      raise exception using errcode = '22023', message = 'content_not_approved';
    end if;
    if not private.mcy_chut_labels_ok(v.payload) then raise exception using errcode = '22023', message = 'labels_incomplete'; end if;
  end if;
  select * into cur from private.mcy_chut_pool_lessons where item_id = v.item_id and content_version = v.content_hash for update;
  had := found;
  if (had and cur.enabled = p_enabled) or (not had and not p_enabled) then
    return pg_catalog.jsonb_build_object('item_id', v.item_id, 'seq', v.seq, 'content_version', v.content_hash, 'enabled', p_enabled, 'unchanged', true);
  end if;
  insert into private.mcy_chut_pool_lessons(item_id, content_version, enabled, updated_by, updated_at)
    values (v.item_id, v.content_hash, p_enabled, p_actor_id, pg_catalog.clock_timestamp())
    on conflict (item_id, content_version) do update set enabled = excluded.enabled, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  insert into private.mcy_chut_pool_events(scope, item_id, content_version, enabled, actor_id, occurred_at)
    values ('lesson', v.item_id, v.content_hash, p_enabled, p_actor_id, pg_catalog.clock_timestamp());
  return pg_catalog.jsonb_build_object('item_id', v.item_id, 'seq', v.seq, 'content_version', v.content_hash, 'enabled', p_enabled, 'unchanged', false);
end $$;

create function public.mcy_chut_pool_global_set(p_actor_id uuid, p_enabled boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare cur boolean;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  if p_enabled is null then raise exception using errcode = '22023', message = 'invalid_chut_pool_entry'; end if;
  perform pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-chut-pool:global', 0));
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  if (select pg_catalog.count(*) from private.mcy_chut_pool_events where actor_id = p_actor_id and occurred_at > pg_catalog.clock_timestamp() - interval '24 hours') >= 200 then
    raise exception using errcode = 'PT429', message = 'chut_pool_limit_reached';
  end if;
  select c.enabled into cur from private.mcy_chut_pool_config c where c.singleton for update;
  if coalesce(cur, false) = p_enabled then return pg_catalog.jsonb_build_object('enabled', p_enabled, 'unchanged', true); end if;
  insert into private.mcy_chut_pool_config(singleton, enabled, updated_by, updated_at) values (true, p_enabled, p_actor_id, pg_catalog.clock_timestamp())
    on conflict (singleton) do update set enabled = excluded.enabled, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  insert into private.mcy_chut_pool_events(scope, enabled, actor_id, occurred_at) values ('global', p_enabled, p_actor_id, pg_catalog.clock_timestamp());
  return pg_catalog.jsonb_build_object('enabled', p_enabled, 'unchanged', false);
end $$;

-- What the Owner screen needs: the global switch, each lesson row (at most 500) with `effective` = the lesson would be published as soon
-- as the global switch is on (switched on, shown, labels complete; it does NOT include the global switch, the screen shows that apart),
-- and the last 50 changes. No payload text; areas only so the screen can count the pool per area.
create function public.mcy_chut_pool_list(p_actor_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  select pg_catalog.count(*) into n from private.mcy_chut_pool_lessons;
  return pg_catalog.jsonb_build_object(
    'global', coalesce((select c.enabled from private.mcy_chut_pool_config c where c.singleton), false),
    'rows', coalesce((select pg_catalog.jsonb_agg(r.j order by r.enabled desc, r.updated_at desc, r.item_id) from (
      select p.item_id, p.enabled, p.updated_at, pg_catalog.jsonb_build_object('item_id', p.item_id, 'content_version', p.content_version,
        'seq', (select x.seq from private.mcy_content_versions x where x.item_id = p.item_id and x.content_hash = p.content_version order by x.seq limit 1),
        'enabled', p.enabled, 'updated_at', p.updated_at,
        'effective', p.enabled and private.mcy_content_effective(p.item_id, p.content_version)
          and coalesce((select private.mcy_chut_labels_ok(x.payload) from private.mcy_content_versions x where x.item_id = p.item_id and x.content_hash = p.content_version order by x.seq limit 1), false),
        'areas', (select x.payload -> 'areas' from private.mcy_content_versions x where x.item_id = p.item_id and x.content_hash = p.content_version order by x.seq limit 1)) j
      from private.mcy_chut_pool_lessons p order by p.enabled desc, p.updated_at desc, p.item_id limit 500) r), '[]'::jsonb),
    'truncated', n > 500,
    'events', coalesce((select pg_catalog.jsonb_agg(e.j order by e.at desc) from (
      select pg_catalog.jsonb_build_object('scope', x.scope, 'item_id', x.item_id, 'content_version', x.content_version, 'enabled', x.enabled, 'at', x.occurred_at) j, x.occurred_at at
      from private.mcy_chut_pool_events x order by x.occurred_at desc, x.id desc limit 50) e), '[]'::jsonb));
end $$;

revoke all on function public.mcy_chut_pool_set(uuid, text, integer, boolean), public.mcy_chut_pool_global_set(uuid, boolean),
  public.mcy_chut_pool_list(uuid) from public, anon, authenticated;
grant execute on function public.mcy_chut_pool_set(uuid, text, integer, boolean), public.mcy_chut_pool_global_set(uuid, boolean),
  public.mcy_chut_pool_list(uuid) to service_role;

-- The snapshot: the body of 20261211190157 with ONE added key, chut_pool (the last key of each item). create or replace keeps the
-- owner, the ACL (service_role only) and search_path (its callers are the security definer snapshot RPCs).
create or replace function private.mcy_content_snapshot_build() returns jsonb language plpgsql volatile set search_path = '' as $$
declare d private.mcy_display_config%rowtype; authors uuid[];
begin
  select * into strict d from private.mcy_display_config where singleton;
  select coalesce(array_agg(distinct i.author_id), '{}') into authors
    from private.mcy_content_items i join private.mcy_content_versions v on v.item_id = i.item_id
    where i.kind in ('video_lesson', 'course_group') and i.author_kind = 'teacher' and private.mcy_teacher_public_page(i.author_id)
      and private.mcy_content_effective(v.item_id, v.content_hash);
  perform private.mcy_teacher_public_ref(a) from unnest(authors) a;
  return jsonb_build_object('display', d.config, 'display_version', d.version_no, 'items', coalesce((
    select jsonb_agg(jsonb_build_object('item_id', i.item_id, 'kind', i.kind, 'seq', v.seq, 'content_hash', v.content_hash, 'title', v.title,
      'payload', case when i.kind = 'course_group' and pg_catalog.jsonb_typeof(v.payload -> 'guidance') = 'object'
        then pg_catalog.jsonb_set(v.payload, '{guidance,reviewed}', to_jsonb(coalesce((select e.reviewed from private.mcy_content_expert_review e where e.item_id = v.item_id and e.content_hash = v.content_hash), false)))
        else v.payload end,
      'author_kind', i.author_kind, 'origin', v.origin,
      'author_label', case when i.author_kind = 'teacher' then (select t.public_name from public.teachers t where t.user_id = i.author_id and t.active) end,
      'author_ref', case when i.author_kind = 'teacher' and i.author_id = any (authors) then (select x.public_ref from private.mcy_teacher_public_refs x where x.teacher_id = i.author_id) end,
      'byline_mcy_teacher', case
        when i.author_kind = 'mcy' then coalesce((select e.payload #>> '{from,author_kind}' = 'teacher' from private.mcy_content_events e
          where e.item_id = i.item_id and e.kind = 'transfer' order by e.occurred_at desc, e.id desc limit 1), false)
        else private.mcy_content_teacher_ended(i.author_id) end,
      'chut_pool', i.kind = 'video_lesson'
        and coalesce((select c.enabled from private.mcy_chut_pool_config c where c.singleton), false)
        and exists (select 1 from private.mcy_chut_pool_lessons p where p.item_id = v.item_id and p.content_version = v.content_hash and p.enabled)
        and private.mcy_chut_labels_ok(v.payload))
      order by i.item_id)
    from private.mcy_content_items i join private.mcy_content_versions v on v.item_id = i.item_id
    where i.kind in ('video_lesson', 'course_group', 'screen_text') and private.mcy_content_effective(v.item_id, v.content_hash)), '[]'::jsonb),
    'teachers', coalesce((select jsonb_agg(private.mcy_teacher_public_json(a) order by a) from unnest(authors) a), '[]'::jsonb));
end $$;
