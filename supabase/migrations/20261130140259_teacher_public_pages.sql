-- Wave B, slice B3 (Owner 29/11, plan plans/active/2026-11-29-teacher-profile-wave-b.md): teacher pages in the learner app.
--  * Each teacher gets a random public reference (t-xxxxxxxxxxxx). The account id never leaves the database.
--  * The content snapshot also lists the teachers whose shown content carries their name: the approved public profile text only
--    (no display-name draft, no social links, no internal note, no certificate data, no email), the verify badge flag and the month of
--    the latest accepted certificate. Teacher items carry author_ref so the app can open the teacher page from the course.
--  * The Edge function decides at publish time whether names and pages are published at all (show_teacher_names).
--  * A teacher who deletes a certificate can ask for the same snapshot to be rebuilt, so a badge that turned off leaves the
--    public file at once; the function returns only what the Owner's snapshot returns and writes nothing but references.
--
-- Patches public.mcy_content_snapshot in place, so it carries a DRIFT GUARD: it refuses to run unless the deployed function still
-- holds exactly the text this change expects, once. Expand-only: one new private table with RLS on and every privilege revoked;
-- new functions are security definer with an empty search_path and EXECUTE for service_role only; the actor is re-checked inside.
do $guard$
declare def text; expected text := '''author_label'', case when i.author_kind = ''teacher'' then (select t.public_name from public.teachers t where t.user_id = i.author_id and t.active) end) order by i.item_id)';
begin
  select pg_get_functiondef('public.mcy_content_snapshot(uuid)'::regprocedure) into def;
  if def is null or length(def) - length(replace(def, expected, '')) <> length(expected)
    or position('''screen_text''' in def) = 0
    -- Expert-reviewed switch (20261130065700): the payload expression the build below reproduces must be there, once.
    or length(def) - length(replace(def, 'private.mcy_content_expert_review', '')) <> length('private.mcy_content_expert_review') then
    raise exception using errcode = '55000', message = 'snapshot_function_drift';
  end if;
end $guard$;

-- 1. Public references.
create table private.mcy_teacher_public_refs (
  teacher_id uuid primary key references auth.users(id) on delete cascade,
  public_ref text not null unique check (public_ref ~ '^t-[a-z0-9]{12}$'),
  created_at timestamptz not null default now()
);
alter table private.mcy_teacher_public_refs enable row level security;
revoke all on table private.mcy_teacher_public_refs from public, anon, authenticated, service_role;

-- 2. Helpers.
-- A teacher has a public page while the teacher row is active and at least one profile version was approved.
create function private.mcy_teacher_public_page(p_teacher_id uuid) returns boolean language sql stable set search_path = '' as $$
  select p_teacher_id is not null
    and exists (select 1 from public.teachers t where t.user_id = p_teacher_id and t.active and btrim(coalesce(t.public_name, '')) <> '')
    and exists (select 1 from private.mcy_teacher_profile_versions v where v.teacher_id = p_teacher_id and v.decision = 'approved')
$$;

create function private.mcy_teacher_public_ref(p_teacher_id uuid) returns text language plpgsql volatile set search_path = '' as $$
declare r text;
begin
  select x.public_ref into r from private.mcy_teacher_public_refs x where x.teacher_id = p_teacher_id;
  if r is not null then return r; end if;
  loop
    r := 't-' || substr(replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 12);
    begin
      insert into private.mcy_teacher_public_refs(teacher_id, public_ref) values (p_teacher_id, r) on conflict (teacher_id) do nothing;
      select x.public_ref into r from private.mcy_teacher_public_refs x where x.teacher_id = p_teacher_id;
      return r;
    exception when unique_violation then null;  -- the random reference was taken: draw again
    end;
  end loop;
end $$;

-- The learner-facing part of the latest approved profile: an explicit allow-list of keys, never the whole payload.
create function private.mcy_teacher_public_json(p_teacher_id uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'ref', (select x.public_ref from private.mcy_teacher_public_refs x where x.teacher_id = p_teacher_id),
    'name', (select btrim(t.public_name) from public.teachers t where t.user_id = p_teacher_id),
    'tagline', v.payload -> 'tagline', 'story', v.payload -> 'story', 'style', v.payload -> 'style',
    'suited_for', v.payload -> 'suitedFor', 'cautions', v.payload -> 'cautions', 'years_teaching', v.payload -> 'yearsTeaching',
    'languages', v.payload -> 'languages', 'expertise', v.payload -> 'expertise', 'intro_video_id', v.payload -> 'introVideoId',
    'verified', private.mcy_teacher_verified(p_teacher_id),
    'verified_month', case when private.mcy_teacher_verified(p_teacher_id) then (
      select to_char(max(c.decided_at) at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM') from private.mcy_teacher_certificates c
      where c.teacher_id = p_teacher_id and c.status = 'accepted') end)
  from private.mcy_teacher_profile_versions v
  where v.teacher_id = p_teacher_id and v.decision = 'approved'
  order by v.seq desc limit 1
$$;

-- The snapshot itself, shared by the Owner's call and the teacher's refresh. Same items as before, plus author_ref and teachers.
create function private.mcy_content_snapshot_build() returns jsonb language plpgsql volatile set search_path = '' as $$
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
      'author_ref', case when i.author_kind = 'teacher' and i.author_id = any (authors) then (select x.public_ref from private.mcy_teacher_public_refs x where x.teacher_id = i.author_id) end)
      order by i.item_id)
    from private.mcy_content_items i join private.mcy_content_versions v on v.item_id = i.item_id
    where i.kind in ('video_lesson', 'course_group', 'screen_text') and private.mcy_content_effective(v.item_id, v.content_hash)), '[]'::jsonb),
    'teachers', coalesce((select jsonb_agg(private.mcy_teacher_public_json(a) order by a) from unnest(authors) a), '[]'::jsonb));
end $$;

revoke all on function private.mcy_teacher_public_page(uuid), private.mcy_teacher_public_ref(uuid), private.mcy_teacher_public_json(uuid),
  private.mcy_content_snapshot_build() from public, anon, authenticated, service_role;

-- 3. RPCs.
create or replace function public.mcy_content_snapshot(p_actor_id uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  return private.mcy_content_snapshot_build();
end $$;

-- Called by the Edge function only after a teacher's own certificate change turned the badge off. The caller gets the snapshot to
-- publish (public content only); nothing is approved, shown or hidden by this call.
create function public.mcy_teacher_snapshot_refresh(p_actor_id uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if p_actor_id is null or not exists (select 1 from public.teachers t where t.user_id = p_actor_id) then
    raise exception using errcode = '42501', message = 'teacher_access_required';
  end if;
  return private.mcy_content_snapshot_build();
end $$;

revoke all on function public.mcy_content_snapshot(uuid), public.mcy_teacher_snapshot_refresh(uuid) from public, anon, authenticated;
grant execute on function public.mcy_content_snapshot(uuid), public.mcy_teacher_snapshot_refresh(uuid) to service_role;
