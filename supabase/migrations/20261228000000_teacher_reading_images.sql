-- Pictures inside a teacher's reading lesson (plan plans/active/2026-12-26-bai-doc-moi-giang-vien.md, board BD-6, Owner 26/12 "Làm cả hình").
-- Same road as the teacher portrait, but the Owner approves the pictures together with the text version, not one by one:
--  * The teacher's browser shrinks the picture to a small JPEG without its hidden metadata and uploads it to the private bucket
--    teacher-private through a one-time signed URL the Edge function asks for. The Edge function reads size, type and pixels back
--    from Storage; nothing the browser says is trusted.
--  * The lesson version names the picture by its row id; the database never lets a version name a picture of someone else's lesson.
--  * Only after the Owner approved that version and switched the lesson on does the publisher copy the picture, under a random
--    64-hex file name that carries no account id, from teacher-private into the public bucket reading-published (which now also
--    accepts JPEG). An unapproved picture never has a public address.
--  * A picture no version points at is removed after 24 hours; removing a lesson removes its pictures. Every file to remove is queued
--    (private.mcy_storage_cleanup, buckets 'reading-images' = teacher-private/reading-images/... and 'reading-published') and the
--    Edge function deletes it. A version already sent keeps its pictures: history never loses a file.
-- Expand-only. The new table lives in private with RLS on and every privilege revoked; the RPCs are security definer with an empty
-- search_path, EXECUTE for service_role only, and re-check the actor inside. Business conflicts use PT409, quotas PT429.

do $pre$
begin
  if pg_catalog.to_regclass('private.mcy_content_items') is null or pg_catalog.to_regclass('private.mcy_content_versions') is null
     or pg_catalog.to_regclass('private.mcy_storage_cleanup') is null
     or pg_catalog.to_regprocedure('private.mcy_content_review_actor(uuid)') is null
     or pg_catalog.to_regprocedure('public.mcy_content_discard_draft(uuid,text,integer)') is null then
    raise exception 'teacher_reading_images_drift: a required object is missing' using errcode = '55000';
  end if;
  if pg_catalog.to_regclass('private.mcy_reading_images') is not null
     or pg_catalog.to_regprocedure('public.mcy_reading_image_begin(uuid,text,integer)') is not null then
    raise exception 'teacher_reading_images_drift: already applied' using errcode = '55000';
  end if;
  if not exists (select 1 from storage.buckets where id = 'reading-published' and public and file_size_limit = 1048576
      and allowed_mime_types = array['image/webp', 'application/json']) then
    raise exception 'teacher_reading_images_drift: reading-published is not the expected public webp+json bucket' using errcode = '55000';
  end if;
  if not exists (select 1 from storage.buckets where id = 'teacher-private' and not public and 'image/jpeg' = any (allowed_mime_types)) then
    raise exception 'teacher_reading_images_drift: teacher-private must be private and accept image/jpeg' using errcode = '55000';
  end if;
end
$pre$;

-- 1. The public bucket also accepts JPEG (Safari on iPhone cannot encode WebP in the browser). Size limit and publicity unchanged.
update storage.buckets set allowed_mime_types = array['image/webp', 'image/jpeg', 'application/json'] where id = 'reading-published';

-- 2. The pictures.
create table private.mcy_reading_images (
  id uuid primary key default gen_random_uuid(),
  item_id text not null references private.mcy_content_items(item_id) on delete cascade,
  teacher_id uuid not null references auth.users(id) on delete cascade,
  object_path text not null unique check (object_path ~ '^reading-images/[0-9a-f-]{36}/[0-9a-f-]{36}$'),
  public_name text not null unique default pg_catalog.replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') check (public_name ~ '^[0-9a-f]{64}$'),
  declared_size integer not null check (declared_size between 1 and 409600),
  size_bytes integer check (size_bytes is null or size_bytes between 1 and 409600),
  width integer check (width is null or width between 1 and 4000),
  height integer check (height is null or height between 1 and 4000),
  status text not null default 'uploading' check (status in ('uploading', 'ready')),
  created_at timestamptz not null default now(),
  uploaded_at timestamptz
);
create index mcy_reading_images_item on private.mcy_reading_images(item_id, created_at);
create index mcy_reading_images_teacher on private.mcy_reading_images(teacher_id, created_at desc);
alter table private.mcy_reading_images enable row level security;
revoke all on private.mcy_reading_images from public, anon, authenticated, service_role;

-- What the browser declared and the public name never change; what Storage reported is written once, together with the move to ready.
create function private.mcy_reading_images_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.id is distinct from old.id or new.item_id is distinct from old.item_id or new.teacher_id is distinct from old.teacher_id
    or new.object_path is distinct from old.object_path or new.public_name is distinct from old.public_name
    or new.declared_size is distinct from old.declared_size or new.created_at is distinct from old.created_at
    or not (old.status = new.status or (old.status = 'uploading' and new.status = 'ready'))
    or (old.status = 'ready' and (new.size_bytes is distinct from old.size_bytes or new.width is distinct from old.width
      or new.height is distinct from old.height or new.uploaded_at is distinct from old.uploaded_at))
    or (new.status = 'ready' and (new.size_bytes is null or new.width is null or new.height is null or new.uploaded_at is null)) then
    raise exception using errcode = '42501', message = 'reading_image_change_not_allowed';
  end if;
  return new;
end $$;
create trigger mcy_reading_images_guard before update on private.mcy_reading_images
  for each row execute function private.mcy_reading_images_guard();

-- Any removal (a sweep, a removed lesson, a removed account) leaves both file names on the cleanup queue. Removing a file that was
-- never copied to the public bucket is harmless.
create function private.mcy_reading_images_queue_file() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into private.mcy_storage_cleanup(bucket, path) values ('reading-images', old.object_path) on conflict do nothing;
  insert into private.mcy_storage_cleanup(bucket, path) values ('reading-published', old.public_name || '.jpg') on conflict do nothing;
  return old;
end $$;
create trigger mcy_reading_images_queue_file after delete on private.mcy_reading_images
  for each row execute function private.mcy_reading_images_queue_file();

-- Is the picture named by any saved version of its lesson? Versions are history: a named picture is never removed.
create function private.mcy_reading_image_used(p_item_id text, p_id uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from private.mcy_content_versions v
    where v.item_id = p_item_id and pg_catalog.jsonb_typeof(v.payload -> 'media') = 'array'
      and v.payload -> 'media' @> pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('imageId', p_id::text)))
$$;

revoke all on function private.mcy_reading_images_guard(), private.mcy_reading_images_queue_file(), private.mcy_reading_image_used(text, uuid)
  from public, anon, authenticated, service_role;

-- 3. The teacher reserves a picture (an own reading lesson only). The Edge function then asks Storage for the one-time upload URL.
create function public.mcy_reading_image_begin(p_actor_id uuid, p_item_id text, p_size integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare it private.mcy_content_items%rowtype; v_id uuid := gen_random_uuid(); v_path text;
begin
  if p_item_id is null or p_item_id !~ '^[a-z0-9_-]{1,80}$' or p_size is null or p_size < 1 or p_size > 409600 then
    raise exception using errcode = '22023', message = 'invalid_image';
  end if;
  if private.mcy_content_review_actor(p_actor_id) <> 'teacher' then raise exception using errcode = '42501', message = 'active_teacher_required'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-reading-images:' || p_actor_id::text, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-content-item:' || p_item_id, 0));
  if private.mcy_content_review_actor(p_actor_id) <> 'teacher' then raise exception using errcode = '42501', message = 'active_teacher_required'; end if;
  select * into it from private.mcy_content_items where item_id = p_item_id;
  if not found then raise exception using errcode = '22023', message = 'content_item_not_found'; end if;
  if it.kind <> 'reading_unit' or it.author_kind <> 'teacher' or it.author_id is distinct from p_actor_id then
    raise exception using errcode = '42501', message = 'content_review_access_required';
  end if;
  -- A lesson holds at most 12 pictures; a few spare rows let the teacher swap one before the old row is swept.
  if (select count(*) from private.mcy_reading_images i where i.item_id = p_item_id
      and (i.status = 'ready' or i.created_at > pg_catalog.clock_timestamp() - interval '1 day')) >= 24
    or (select count(*) from private.mcy_reading_images i where i.teacher_id = p_actor_id and i.created_at > pg_catalog.clock_timestamp() - interval '24 hours') >= 60 then
    raise exception using errcode = 'PT429', message = 'image_limit_reached';
  end if;
  v_path := 'reading-images/' || p_actor_id::text || '/' || v_id::text;
  insert into private.mcy_reading_images(id, item_id, teacher_id, object_path, declared_size, created_at)
    values (v_id, p_item_id, p_actor_id, v_path, p_size, pg_catalog.clock_timestamp());
  return pg_catalog.jsonb_build_object('id', v_id, 'path', v_path);
end $$;

-- Called after the upload with what Storage and the file itself reported (type, size, pixels). Repeating it with the same numbers is safe.
create function public.mcy_reading_image_finish(p_actor_id uuid, p_id uuid, p_size integer, p_mime text, p_width integer, p_height integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r private.mcy_reading_images%rowtype;
begin
  if p_id is null or p_mime is distinct from 'image/jpeg' or p_size is null or p_size < 1 or p_size > 409600
    or p_width is null or p_width < 1 or p_width > 4000 or p_height is null or p_height < 1 or p_height > 4000 then
    raise exception using errcode = '22023', message = 'invalid_image';
  end if;
  if private.mcy_content_review_actor(p_actor_id) <> 'teacher' then raise exception using errcode = '42501', message = 'active_teacher_required'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-reading-images:' || p_actor_id::text, 0));
  select * into r from private.mcy_reading_images where id = p_id and teacher_id = p_actor_id for update;
  if not found then raise exception using errcode = '22023', message = 'image_not_found'; end if;
  if r.status = 'ready' then
    if r.size_bytes = p_size and r.width = p_width and r.height = p_height then
      return pg_catalog.jsonb_build_object('id', r.id, 'status', r.status, 'width', r.width, 'height', r.height, 'size_bytes', r.size_bytes, 'unchanged', true);
    end if;
    raise exception using errcode = 'PT409', message = 'image_conflict';
  end if;
  update private.mcy_reading_images set status = 'ready', size_bytes = p_size, width = p_width, height = p_height, uploaded_at = pg_catalog.clock_timestamp()
    where id = p_id returning * into r;
  return pg_catalog.jsonb_build_object('id', r.id, 'status', r.status, 'width', r.width, 'height', r.height, 'size_bytes', r.size_bytes, 'unchanged', false);
end $$;

-- The ready pictures of one lesson, for the author's editor and the Owner's review. No file paths leave the database here.
create function public.mcy_reading_images_read(p_actor_id uuid, p_item_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare kind text; it private.mcy_content_items%rowtype;
begin
  if p_item_id is null or p_item_id !~ '^[a-z0-9_-]{1,80}$' then raise exception using errcode = '22023', message = 'invalid_image'; end if;
  kind := private.mcy_content_review_actor(p_actor_id);
  select * into it from private.mcy_content_items where item_id = p_item_id;
  if not found then raise exception using errcode = '22023', message = 'content_item_not_found'; end if;
  if kind <> 'owner' and not (kind = 'teacher' and it.kind = 'reading_unit' and it.author_kind = 'teacher' and it.author_id = p_actor_id) then
    raise exception using errcode = '42501', message = 'content_review_access_required';
  end if;
  return pg_catalog.jsonb_build_object('items', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', i.id, 'width', i.width,
      'height', i.height, 'size_bytes', i.size_bytes, 'created_at', i.created_at) order by i.created_at)
    from private.mcy_reading_images i where i.item_id = p_item_id and i.status = 'ready'), '[]'::jsonb));
end $$;

-- The facts a save needs to name pictures: only ready pictures of the caller's own lesson. A picture nobody names stops being
-- attachable after 23 hours (the sweep removes it after 24), so a save and the sweep can never meet on the same picture.
create function public.mcy_reading_images_resolve(p_actor_id uuid, p_item_id text, p_ids uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_item_id is null or p_item_id !~ '^[a-z0-9_-]{1,80}$' or p_ids is null or pg_catalog.cardinality(p_ids) > 12 then
    raise exception using errcode = '22023', message = 'invalid_image';
  end if;
  if private.mcy_content_review_actor(p_actor_id) <> 'teacher' then raise exception using errcode = '42501', message = 'active_teacher_required'; end if;
  return pg_catalog.jsonb_build_object('items', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', i.id, 'path', i.object_path,
      'public_name', i.public_name, 'width', i.width, 'height', i.height))
    from private.mcy_reading_images i
    join private.mcy_content_items it on it.item_id = i.item_id and it.kind = 'reading_unit' and it.author_kind = 'teacher' and it.author_id = p_actor_id
    where i.item_id = p_item_id and i.teacher_id = p_actor_id and i.status = 'ready' and i.id = any (p_ids)
      and (i.created_at > pg_catalog.clock_timestamp() - interval '23 hours' or private.mcy_reading_image_used(i.item_id, i.id))), '[]'::jsonb));
end $$;

-- A 5-minute look at one ready picture: its author, or the Owner (who sees it while reviewing the version).
create function public.mcy_reading_image_open(p_actor_id uuid, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare kind text; r private.mcy_reading_images%rowtype;
begin
  if p_id is null then raise exception using errcode = '22023', message = 'invalid_image'; end if;
  kind := private.mcy_content_review_actor(p_actor_id);
  select * into r from private.mcy_reading_images where id = p_id and status = 'ready';
  if not found then raise exception using errcode = '22023', message = 'image_not_found'; end if;
  if kind <> 'owner' and not (kind = 'teacher' and r.teacher_id = p_actor_id) then
    raise exception using errcode = '42501', message = 'content_review_access_required';
  end if;
  return pg_catalog.jsonb_build_object('path', r.object_path);
end $$;

-- Removes pictures that no version names after 24 hours (and uploads never finished). The file names go to the cleanup queue by the
-- trigger. Takes each lesson's lock without waiting, so it never overtakes a save.
create function public.mcy_reading_images_sweep(p_actor_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare kind text := private.mcy_content_review_actor(p_actor_id); r record; n integer := 0;
begin
  if kind not in ('owner', 'teacher') then raise exception using errcode = '42501', message = 'content_review_access_required'; end if;
  for r in select i.id, i.item_id from private.mcy_reading_images i
    where (kind = 'owner' or i.teacher_id = p_actor_id) and i.created_at < pg_catalog.clock_timestamp() - interval '24 hours'
    order by i.created_at limit 50 loop
    if pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('mcy-content-item:' || r.item_id, 0)) then
      delete from private.mcy_reading_images i where i.id = r.id and i.created_at < pg_catalog.clock_timestamp() - interval '24 hours'
        and (i.status = 'uploading' or not private.mcy_reading_image_used(i.item_id, i.id));
      if found then n := n + 1; end if;
    end if;
  end loop;
  return pg_catalog.jsonb_build_object('removed', n);
end $$;

-- The removal queue for these files: an author takes only their own private files, the Owner also the public copies.
create function public.mcy_reading_image_cleanup_claim(p_actor_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare kind text := private.mcy_content_review_actor(p_actor_id);
begin
  if kind not in ('owner', 'teacher') then raise exception using errcode = '42501', message = 'content_review_access_required'; end if;
  return pg_catalog.jsonb_build_object('items', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('bucket', q.bucket, 'path', q.path) order by q.queued_at)
    from (select s.bucket, s.path, s.queued_at from private.mcy_storage_cleanup s
      where (s.bucket = 'reading-images' and (kind = 'owner' or s.path like 'reading-images/' || p_actor_id::text || '/%'))
        or (s.bucket = 'reading-published' and kind = 'owner')
      order by s.queued_at limit 20) q), '[]'::jsonb));
end $$;

create function public.mcy_reading_image_cleanup_done(p_actor_id uuid, p_bucket text, p_paths text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare kind text := private.mcy_content_review_actor(p_actor_id); n integer;
begin
  if kind not in ('owner', 'teacher') then raise exception using errcode = '42501', message = 'content_review_access_required'; end if;
  if p_bucket is null or p_bucket not in ('reading-images', 'reading-published') or p_paths is null or pg_catalog.cardinality(p_paths) > 20 then
    raise exception using errcode = '22023', message = 'invalid_image';
  end if;
  delete from private.mcy_storage_cleanup s where s.bucket = p_bucket and s.path = any (p_paths)
    and (kind = 'owner' or (p_bucket = 'reading-images' and s.path like 'reading-images/' || p_actor_id::text || '/%'));
  get diagnostics n = row_count;
  return pg_catalog.jsonb_build_object('removed', n);
end $$;

revoke all on function public.mcy_reading_image_begin(uuid, text, integer), public.mcy_reading_image_finish(uuid, uuid, integer, text, integer, integer),
  public.mcy_reading_images_read(uuid, text), public.mcy_reading_images_resolve(uuid, text, uuid[]), public.mcy_reading_image_open(uuid, uuid),
  public.mcy_reading_images_sweep(uuid), public.mcy_reading_image_cleanup_claim(uuid), public.mcy_reading_image_cleanup_done(uuid, text, text[])
  from public, anon, authenticated;
grant execute on function public.mcy_reading_image_begin(uuid, text, integer), public.mcy_reading_image_finish(uuid, uuid, integer, text, integer, integer),
  public.mcy_reading_images_read(uuid, text), public.mcy_reading_images_resolve(uuid, text, uuid[]), public.mcy_reading_image_open(uuid, uuid),
  public.mcy_reading_images_sweep(uuid), public.mcy_reading_image_cleanup_claim(uuid), public.mcy_reading_image_cleanup_done(uuid, text, text[])
  to service_role;
