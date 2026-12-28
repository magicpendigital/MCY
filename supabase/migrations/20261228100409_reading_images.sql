-- Images in the reading lessons teachers write (plan plans/active/2026-12-26-bai-doc-moi-giang-vien.md, PR B; board BD-6,
-- Owner 26/12).
--
-- What changes:
--   * flag `teacher_reading_images` (off): while off, nobody can upload an image and the button stays hidden.
--   * private.mcy_reading_images: one row per uploaded file in teacher-private/reading/<teacher>/<id>. The Edge function reads the
--     file back, strips capture metadata, measures and hashes it; only then is the row 'ready'.
--   * A lesson version names its images in `payload.media` (source "upload"). The database refuses a version that names a file the
--     author did not upload, and refuses to send a version whose images miss a description, a type or the rights confirmation.
--   * Deleting a version (drop a draft, "Xóa hẳn") removes the images no other version names; a sweep removes files never named
--     after 24 hours. Files are removed by the Edge function from the existing private.mcy_storage_cleanup queue.
--   * The public bucket reading-published also takes image/jpeg (iOS Safari cannot encode WebP).
-- Expand-only for tables and functions. It edits three existing functions in place (drift guards below) and one bucket row.

do $pre$
begin
  if pg_catalog.to_regclass('private.mcy_content_versions') is null or pg_catalog.to_regclass('private.mcy_storage_cleanup') is null
     or pg_catalog.to_regclass('private.feature_flags') is null
     or pg_catalog.to_regprocedure('public.mcy_reading_unit_create(uuid,text,jsonb,uuid)') is null
     or pg_catalog.to_regprocedure('public.mcy_content_discard_draft(uuid,text,integer)') is null
     or pg_catalog.to_regprocedure('public.mcy_content_delete_unshown(uuid,text)') is null then
    raise exception 'reading_images_drift: a required object is missing' using errcode = '55000';
  end if;
  if pg_catalog.to_regclass('private.mcy_reading_images') is not null then
    raise exception 'reading_images_drift: already applied' using errcode = '55000';
  end if;
  if not exists (select 1 from storage.buckets where id = 'teacher-private' and not public and 'image/jpeg' = any (allowed_mime_types)) then
    raise exception 'reading_images_drift: teacher-private is not the private bucket expected' using errcode = '55000';
  end if;
  if not exists (select 1 from storage.buckets where id = 'reading-published' and public and file_size_limit = 1048576
      and allowed_mime_types @> array['image/webp', 'application/json']::text[]
      and allowed_mime_types <@ array['image/webp', 'application/json']::text[]) then
    raise exception 'reading_images_drift: reading-published is not the public bucket expected' using errcode = '55000';
  end if;
end
$pre$;

-- 1. The switch and the public bucket. The Owner turns the switch on after trying the screen.
insert into private.feature_flags (flag_key, description, enabled)
values ('teacher_reading_images', 'When on, an active teacher can add images to a reading lesson they wrote. Owner decision; default off.', false);

update storage.buckets set allowed_mime_types = array['image/webp', 'image/jpeg', 'application/json'] where id = 'reading-published';

-- 2. Table. No role reads it directly; the functions below and the triggers are the only way in.
create table private.mcy_reading_images (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  uploaded_by uuid references auth.users(id) on delete set null,
  object_path text not null unique check (object_path ~ '^reading/[0-9a-f-]{36}/[0-9a-f-]{36}$'),
  declared_size integer not null check (declared_size between 1 and 409600),
  size_bytes integer check (size_bytes is null or size_bytes between 1 and 409600),
  sha256 text check (sha256 is null or sha256 ~ '^[0-9a-f]{64}$'),
  width integer check (width is null or width between 1 and 4000),
  height integer check (height is null or height between 1 and 4000),
  status text not null default 'uploading' check (status in ('uploading', 'ready')),
  created_at timestamptz not null default now(),
  ready_at timestamptz
);
create index mcy_reading_images_uploader on private.mcy_reading_images(uploaded_by, created_at desc);
alter table private.mcy_reading_images enable row level security;
revoke all on private.mcy_reading_images from public, anon, authenticated, service_role;

-- A file that was measured never changes; the only step is uploading -> ready. (uploaded_by becomes null with the account.)
create function private.mcy_reading_images_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.id is distinct from old.id or new.object_path is distinct from old.object_path or new.declared_size is distinct from old.declared_size
    or new.created_at is distinct from old.created_at or (new.uploaded_by is distinct from old.uploaded_by and new.uploaded_by is not null)
    or (old.status = 'ready' and (new.status <> 'ready' or new.size_bytes is distinct from old.size_bytes or new.sha256 is distinct from old.sha256
      or new.width is distinct from old.width or new.height is distinct from old.height or new.ready_at is distinct from old.ready_at))
    or (new.status = 'ready' and (new.size_bytes is null or new.sha256 is null or new.width is null or new.height is null or new.ready_at is null)) then
    raise exception using errcode = '42501', message = 'reading_image_change_not_allowed';
  end if;
  return new;
end $$;
create trigger mcy_reading_images_guard before update on private.mcy_reading_images
  for each row execute function private.mcy_reading_images_guard();

create function private.mcy_reading_images_queue_file() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into private.mcy_storage_cleanup(bucket, path) values ('teacher-private', old.object_path) on conflict do nothing;
  return old;
end $$;
create trigger mcy_reading_images_queue_file after delete on private.mcy_reading_images
  for each row execute function private.mcy_reading_images_queue_file();

-- 3. Helpers.
create function private.mcy_reading_images_enabled() returns boolean language sql stable set search_path = '' as $$
  select coalesce((select f.enabled and f.status = 'active' from private.feature_flags f where f.flag_key = 'teacher_reading_images'), false)
$$;

create function private.mcy_reading_uploads(p_payload jsonb) returns setof jsonb language sql immutable set search_path = '' as $$
  select m from pg_catalog.jsonb_array_elements(case when pg_catalog.jsonb_typeof(p_payload->'media') = 'array' then p_payload->'media' else '[]'::jsonb end) m
  where m->>'source' = 'upload'
$$;

create function private.mcy_reading_image_referenced(p_media_id text) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from private.mcy_content_versions v
    where v.payload->'media' @> pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('id', p_media_id)))
$$;

-- 4. What a version may name. Every insert path (save, create) passes here.
create function private.mcy_reading_version_images() returns trigger language plpgsql security definer set search_path = '' as $$
declare m jsonb; mid text; img private.mcy_reading_images%rowtype; n integer := 0;
begin
  if not exists (select 1 from private.mcy_content_items i where i.item_id = new.item_id and i.kind = 'reading_unit')
    or not exists (select 1 from private.mcy_reading_uploads(new.payload)) then return new; end if;
  -- Shared with other saves, exclusive against the sweep: an image cannot be swept while a version that names it is being written.
  perform pg_catalog.pg_advisory_xact_lock_shared(pg_catalog.hashtextextended('mcy-reading-images', 0));
  for m in select * from private.mcy_reading_uploads(new.payload) loop
    n := n + 1;
    mid := m->>'id';
    if mid is null or mid !~ '^up-[0-9a-f]{32}$' or n > 12 or m->>'mime' is distinct from 'image/jpeg' then
      raise exception using errcode = '22023', message = 'invalid_content';
    end if;
    select * into img from private.mcy_reading_images where id = pg_catalog.substr(mid, 4)::uuid for share;
    if not found then
      raise exception using errcode = '22023', message = 'reading_image_missing';
    end if;
    if img.status <> 'ready' or img.object_path is distinct from m->>'path' or img.sha256 is distinct from m->>'sha256'
      or img.width::text is distinct from m->>'width' or img.height::text is distinct from m->>'height' then
      raise exception using errcode = '22023', message = 'invalid_content';
    end if;
    -- The author's own upload, or an image an earlier version of this same lesson already named (content moved to another author).
    if img.uploaded_by is distinct from new.created_by and not exists (select 1 from private.mcy_content_versions v
        where v.item_id = new.item_id and v.payload->'media' @> pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('id', mid))) then
      raise exception using errcode = '42501', message = 'content_review_access_required';
    end if;
  end loop;
  return new;
end $$;
create trigger mcy_reading_version_images before insert on private.mcy_content_versions
  for each row execute function private.mcy_reading_version_images();

-- Sending to the Owner: every image needs a description, its type and the rights confirmation (board BD-6).
create function private.mcy_reading_version_images_sent() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'submitted' and old.status <> 'submitted' and exists (select 1 from private.mcy_reading_uploads(new.payload) m
      where pg_catalog.length(pg_catalog.btrim(coalesce(m->>'alt', ''))) < 10 or coalesce(m->>'kind', '') not in ('photo', 'drawing', 'ai')
        or m->'rights' is distinct from 'true'::jsonb) then
    raise exception using errcode = '22023', message = 'reading_image_incomplete';
  end if;
  return new;
end $$;
create trigger mcy_reading_version_images_sent before update of status on private.mcy_content_versions
  for each row execute function private.mcy_reading_version_images_sent();

-- A removed version takes with it the images no other version names.
create function private.mcy_reading_version_images_removed() returns trigger language plpgsql security definer set search_path = '' as $$
declare m jsonb; mid text; n integer;
begin
  for m in select * from private.mcy_reading_uploads(old.payload) loop
    mid := m->>'id';
    if mid ~ '^up-[0-9a-f]{32}$' and not private.mcy_reading_image_referenced(mid) then
      delete from private.mcy_reading_images where id = pg_catalog.substr(mid, 4)::uuid;
      get diagnostics n = row_count;
      perform pg_catalog.set_config('mcy.images_removed',
        (coalesce(nullif(pg_catalog.current_setting('mcy.images_removed', true), ''), '0')::integer + n)::text, true);
    end if;
  end loop;
  return old;
end $$;
create trigger mcy_reading_version_images_removed after delete on private.mcy_content_versions
  for each row execute function private.mcy_reading_version_images_removed();

-- 5. The history of a discard now says how many images went with it.
do $count$
declare f text; def text; old_line constant text := $t$'images', 0,$t$;
  new_line constant text := $t$'images', coalesce(nullif(pg_catalog.current_setting('mcy.images_removed', true), ''), '0')::integer,$t$;
begin
  foreach f in array array['public.mcy_content_discard_draft(uuid,text,integer)', 'public.mcy_content_delete_unshown(uuid,text)'] loop
    def := pg_catalog.pg_get_functiondef(f::pg_catalog.regprocedure);
    if (pg_catalog.length(def) - pg_catalog.length(pg_catalog.replace(def, old_line, ''))) <> pg_catalog.length(old_line) then
      raise exception 'reading_images_drift: % changed', f using errcode = '55000';
    end if;
    execute pg_catalog.replace(def, old_line, new_line);
  end loop;
end
$count$;

-- 6. A new lesson may name images too, uploaded ones only; the version trigger above checks each of them.
do $create$
declare def text;
  old_refuse constant text := E'     or p_payload ?| array[''unitId'', ''revision'', ''locale'', ''media'', ''readTimeNote'', ''productionStatus'', ''blockers'']\n     or pg_catalog.jsonb_path_exists(p_payload, ''$.steps[*].mediaIds'') then';
  -- A jsonb path filter would let an entry without "source" through (the test is unknown, not false), so each entry is read.
  -- The parentheses matter: PL/pgSQL ends an IF condition at the first THEN outside parentheses.
  new_refuse constant text := E'     or p_payload ?| array[''unitId'', ''revision'', ''locale'', ''readTimeNote'', ''productionStatus'', ''blockers'']\n     or (case when pg_catalog.jsonb_typeof(coalesce(p_payload->''media'', ''[]''::jsonb)) <> ''array'' then true\n          else exists (select 1 from pg_catalog.jsonb_array_elements(coalesce(p_payload->''media'', ''[]''::jsonb)) m\n            where m->>''source'' is distinct from ''upload'') end) then';
  old_media constant text := $t$'media', '[]'::jsonb, 'title'$t$;
  new_media constant text := $t$'media', coalesce(p_payload->'media', '[]'::jsonb), 'title'$t$;
begin
  def := pg_catalog.pg_get_functiondef('public.mcy_reading_unit_create(uuid,text,jsonb,uuid)'::pg_catalog.regprocedure);
  if (pg_catalog.length(def) - pg_catalog.length(pg_catalog.replace(def, old_refuse, ''))) <> pg_catalog.length(old_refuse)
     or (pg_catalog.length(def) - pg_catalog.length(pg_catalog.replace(def, old_media, ''))) <> pg_catalog.length(old_media) then
    raise exception 'reading_images_drift: mcy_reading_unit_create changed' using errcode = '55000';
  end if;
  execute pg_catalog.replace(pg_catalog.replace(def, old_refuse, new_refuse), old_media, new_media);
end
$create$;

-- 7. RPCs (service_role only; the actor is re-checked inside).
create function public.mcy_reading_image_state(p_actor_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text;
begin
  r := private.mcy_content_review_actor(p_actor_id);
  return pg_catalog.jsonb_build_object('allowed', r = 'teacher' and private.mcy_reading_images_enabled());
end $$;

create function public.mcy_reading_image_begin(p_actor_id uuid, p_size integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text; v_id uuid := pg_catalog.gen_random_uuid(); v_path text;
begin
  r := private.mcy_content_review_actor(p_actor_id);
  if r <> 'teacher' then raise exception using errcode = '42501', message = 'content_kind_not_allowed'; end if;
  if p_size is null or p_size < 1 or p_size > 409600 then raise exception using errcode = '22023', message = 'invalid_image'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-content-actor:' || p_actor_id::text, 0));
  r := private.mcy_content_review_actor(p_actor_id);
  if r <> 'teacher' then raise exception using errcode = '42501', message = 'content_kind_not_allowed'; end if;
  if not private.mcy_reading_images_enabled() then raise exception using errcode = '42501', message = 'reading_images_disabled'; end if;
  if (select pg_catalog.count(*) from private.mcy_reading_images i where i.uploaded_by = p_actor_id
      and i.created_at > pg_catalog.clock_timestamp() - interval '24 hours') >= 60 then
    raise exception using errcode = 'PT429', message = 'reading_image_limit_reached';
  end if;
  v_path := 'reading/' || p_actor_id::text || '/' || v_id::text;
  insert into private.mcy_reading_images(id, uploaded_by, object_path, declared_size) values (v_id, p_actor_id, v_path, p_size);
  return pg_catalog.jsonb_build_object('id', v_id, 'path', v_path);
end $$;

-- The caller's own upload that is not finished yet.
create function public.mcy_reading_image_path(p_actor_id uuid, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text; img private.mcy_reading_images%rowtype;
begin
  r := private.mcy_content_review_actor(p_actor_id);
  select * into img from private.mcy_reading_images where id = p_id and uploaded_by = p_actor_id;
  if r <> 'teacher' or not found then raise exception using errcode = '42501', message = 'content_review_access_required'; end if;
  return pg_catalog.jsonb_build_object('path', img.object_path, 'status', img.status);
end $$;

-- The measured values come from the Edge function, which read the stored file itself.
create function public.mcy_reading_image_ready(p_actor_id uuid, p_id uuid, p_size integer, p_sha256 text, p_width integer, p_height integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text; img private.mcy_reading_images%rowtype;
begin
  r := private.mcy_content_review_actor(p_actor_id);
  if r <> 'teacher' then raise exception using errcode = '42501', message = 'content_review_access_required'; end if;
  if p_size is null or p_size < 1 or p_size > 409600 or p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$'
    or p_width is null or p_width not between 1 and 4000 or p_height is null or p_height not between 1 and 4000 then
    raise exception using errcode = '22023', message = 'invalid_image';
  end if;
  select * into img from private.mcy_reading_images where id = p_id and uploaded_by = p_actor_id for update;
  if not found then raise exception using errcode = '42501', message = 'content_review_access_required'; end if;
  if img.status = 'ready' then
    if img.sha256 <> p_sha256 then raise exception using errcode = 'PT409', message = 'content_conflict'; end if;
  else
    update private.mcy_reading_images set status = 'ready', size_bytes = p_size, sha256 = p_sha256, width = p_width, height = p_height,
      ready_at = pg_catalog.clock_timestamp() where id = p_id returning * into img;
  end if;
  return pg_catalog.jsonb_build_object('id', img.id, 'path', img.object_path, 'sha256', img.sha256, 'width', img.width, 'height', img.height);
end $$;

-- A file the server refused: the row goes at once and its file joins the removal queue.
create function public.mcy_reading_image_reject(p_actor_id uuid, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text; n integer;
begin
  r := private.mcy_content_review_actor(p_actor_id);
  delete from private.mcy_reading_images where id = p_id and uploaded_by = p_actor_id and status = 'uploading';
  get diagnostics n = row_count;
  return pg_catalog.jsonb_build_object('removed', n);
end $$;

-- Drops images no version names after 24 hours, then hands the Edge function the files waiting for removal.
create function public.mcy_reading_image_sweep(p_actor_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text;
begin
  r := private.mcy_content_review_actor(p_actor_id);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-reading-images', 0));
  delete from private.mcy_reading_images i where i.id in (
    select x.id from private.mcy_reading_images x
    where x.created_at < pg_catalog.clock_timestamp() - interval '24 hours'
      and not private.mcy_reading_image_referenced('up-' || pg_catalog.replace(x.id::text, '-', ''))
    order by x.created_at limit 20);
  return pg_catalog.jsonb_build_object('paths', coalesce((select pg_catalog.jsonb_agg(q.path order by q.queued_at)
    from (select s.path, s.queued_at from private.mcy_storage_cleanup s where s.bucket = 'teacher-private' and s.path like 'reading/%'
      order by s.queued_at limit 20) q), '[]'::jsonb));
end $$;

create function public.mcy_reading_image_sweep_done(p_actor_id uuid, p_paths text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text; n integer;
begin
  r := private.mcy_content_review_actor(p_actor_id);
  if p_paths is null or pg_catalog.cardinality(p_paths) > 20 then raise exception using errcode = '22023', message = 'invalid_image'; end if;
  delete from private.mcy_storage_cleanup s where s.bucket = 'teacher-private' and s.path = any (p_paths) and s.path like 'reading/%'
    and not exists (select 1 from private.mcy_reading_images i where i.object_path = s.path);
  get diagnostics n = row_count;
  return pg_catalog.jsonb_build_object('removed', n);
end $$;

revoke all on function private.mcy_reading_images_guard(), private.mcy_reading_images_queue_file(), private.mcy_reading_images_enabled(),
  private.mcy_reading_uploads(jsonb), private.mcy_reading_image_referenced(text), private.mcy_reading_version_images(),
  private.mcy_reading_version_images_sent(), private.mcy_reading_version_images_removed()
  from public, anon, authenticated, service_role;
revoke all on function public.mcy_reading_image_state(uuid), public.mcy_reading_image_begin(uuid,integer), public.mcy_reading_image_path(uuid,uuid),
  public.mcy_reading_image_ready(uuid,uuid,integer,text,integer,integer), public.mcy_reading_image_reject(uuid,uuid),
  public.mcy_reading_image_sweep(uuid), public.mcy_reading_image_sweep_done(uuid,text[]) from public, anon, authenticated;
grant execute on function public.mcy_reading_image_state(uuid), public.mcy_reading_image_begin(uuid,integer), public.mcy_reading_image_path(uuid,uuid),
  public.mcy_reading_image_ready(uuid,uuid,integer,text,integer,integer), public.mcy_reading_image_reject(uuid,uuid),
  public.mcy_reading_image_sweep(uuid), public.mcy_reading_image_sweep_done(uuid,text[]) to service_role;
