-- Wave B, slice B4 (Owner 29/11, plan plans/active/2026-11-29-teacher-profile-wave-b.md): the teacher's portrait.
--  * The teacher picks a photo; the staff page crops it to a square and re-encodes it as a small JPEG (which also drops the photo's
--    metadata, such as its location) and uploads it into the private bucket teacher-private through a one-time signed upload URL.
--    Consent to show the approved photo publicly is recorded with the version of its wording.
--  * The Owner opens it (5-minute signed URL, each view audited) and approves it, or does not approve it with a note the teacher
--    sees, exactly like profile text. Only an approved portrait is copied, under a random file name that carries no account id, into
--    the public bucket teacher-public; the snapshot names it only after the copy is confirmed. The Owner can remove it later.
--  * A newer approved portrait replaces the older one; the teacher can delete theirs at any time; an account deletion removes the
--    rows. Every file no longer needed (private or public) is queued and the Edge function removes it.
--  * mcy_teacher_public_json gains the key 'portrait' (the public file name or null); nothing else in the snapshot changes.
-- Expand-only. The new table lives in private with RLS on and every privilege revoked; the RPCs are security definer with an empty
-- search_path, EXECUTE for service_role only, and re-check the actor inside. Business conflicts use PT409, quotas PT429.

-- 1. Public bucket for approved portraits only. No storage.objects policy: only the service role writes it; anyone reads a file by name.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('teacher-public', 'teacher-public', true, 1048576, array['image/jpeg'])
on conflict (id) do nothing;

do $$
begin
  if not exists (select 1 from storage.buckets where id = 'teacher-public' and public and file_size_limit = 1048576
      and allowed_mime_types = array['image/jpeg']) then
    raise exception 'teacher-public must be a public bucket limited to 1 MB of image/jpeg' using errcode = '42501';
  end if;
  if not exists (select 1 from storage.buckets where id = 'teacher-private' and not public and 'image/jpeg' = any (allowed_mime_types)) then
    raise exception 'teacher-private must be private and accept image/jpeg' using errcode = '42501';
  end if;
end $$;

-- 2. Table.
create table private.mcy_teacher_portraits (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  object_path text not null unique check (object_path ~ '^portraits/[0-9a-f-]{36}/[0-9a-f-]{36}$'),
  declared_size integer not null check (declared_size between 1 and 1048576),
  size_bytes integer check (size_bytes is null or size_bytes between 1 and 1048576),
  consent_version text not null,
  consented_at timestamptz not null,
  created_at timestamptz not null default now(),
  uploaded_at timestamptz,
  status text not null default 'uploading'
    check (status in ('uploading', 'pending', 'approved', 'not_approved', 'replaced', 'removed', 'deleted')),
  decided_at timestamptz,
  decided_by uuid,
  owner_note text not null default '' check (char_length(owner_note) <= 500),
  teacher_note text not null default '' check (char_length(teacher_note) <= 1000),
  public_path text unique check (public_path is null or public_path ~ '^[0-9a-f]{32}\.jpg$'),
  published_at timestamptz,
  deleted_at timestamptz
);
create index mcy_teacher_portraits_teacher on private.mcy_teacher_portraits(teacher_id, created_at desc);
create index mcy_teacher_portraits_pending on private.mcy_teacher_portraits(status) where status = 'pending';

alter table private.mcy_teacher_portraits enable row level security;
revoke all on private.mcy_teacher_portraits from public, anon, authenticated, service_role;

-- What the teacher uploaded never changes; the status moves forward only along the allowed paths; the public name is given once, at
-- approval, and the publish time is set once, after the copy.
create function private.mcy_teacher_portraits_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.id is distinct from old.id or new.teacher_id is distinct from old.teacher_id or new.object_path is distinct from old.object_path
    or new.declared_size is distinct from old.declared_size or new.consent_version is distinct from old.consent_version
    or new.consented_at is distinct from old.consented_at or new.created_at is distinct from old.created_at
    or (old.size_bytes is not null and new.size_bytes is distinct from old.size_bytes)
    or (old.uploaded_at is not null and new.uploaded_at is distinct from old.uploaded_at)
    or (old.public_path is not null and new.public_path is distinct from old.public_path)
    or (old.public_path is null and new.public_path is not null and not (old.status = 'pending' and new.status = 'approved'))
    or (old.published_at is not null and new.published_at is distinct from old.published_at)
    or (old.published_at is null and new.published_at is not null and not (old.status = 'approved' and new.status = 'approved'))
    or not ((old.status = new.status and old.status <> 'deleted')
      or (old.status = 'uploading' and new.status in ('pending', 'deleted'))
      or (old.status = 'pending' and new.status in ('approved', 'not_approved', 'deleted'))
      or (old.status = 'approved' and new.status in ('replaced', 'removed', 'deleted'))
      or (old.status in ('not_approved', 'replaced', 'removed') and new.status = 'deleted'))
    or (new.status = 'pending' and (new.uploaded_at is null or new.size_bytes is null))
    or (new.status = 'approved' and new.public_path is null)
    or (new.status = 'deleted' and new.deleted_at is null) then
    raise exception using errcode = '42501', message = 'portrait_change_not_allowed';
  end if;
  return new;
end $$;
create trigger mcy_teacher_portraits_guard before update on private.mcy_teacher_portraits
  for each row execute function private.mcy_teacher_portraits_guard();

-- An account deletion cascades the rows away; keep both file paths so the Edge function can still remove the files.
create function private.mcy_teacher_portraits_queue_file() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into private.mcy_storage_cleanup(bucket, path) values ('teacher-private', old.object_path) on conflict do nothing;
  if old.public_path is not null then
    insert into private.mcy_storage_cleanup(bucket, path) values ('teacher-public', old.public_path) on conflict do nothing;
  end if;
  return old;
end $$;
create trigger mcy_teacher_portraits_queue_file after delete on private.mcy_teacher_portraits
  for each row execute function private.mcy_teacher_portraits_queue_file();

-- 3. Helpers.
-- Queues a row's files for removal: the private file always, the public copy when there is one.
create function private.mcy_teacher_portrait_queue(p private.mcy_teacher_portraits, p_private boolean) returns void
language sql volatile set search_path = '' as $$
  insert into private.mcy_storage_cleanup(bucket, path)
  select f.bkt, f.pth from (values ('teacher-private', case when p_private then p.object_path end), ('teacher-public', p.public_path)) f(bkt, pth)
  where f.pth is not null
  on conflict do nothing
$$;

-- The portrait learners see: the latest approved one whose public copy is confirmed.
create function private.mcy_teacher_portrait_shown(p_teacher_id uuid) returns text language sql stable set search_path = '' as $$
  select p.public_path from private.mcy_teacher_portraits p
  where p.teacher_id = p_teacher_id and p.status = 'approved' and p.published_at is not null
  order by p.published_at desc, p.decided_at desc limit 1
$$;

create function private.mcy_teacher_portrait_json(p private.mcy_teacher_portraits, p_for_owner boolean) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'status', p.status, 'size_bytes', coalesce(p.size_bytes, p.declared_size), 'uploaded_at', p.uploaded_at,
    'decided_at', p.decided_at, 'teacher_note', p.teacher_note, 'published', p.published_at is not null,
    'shown', p.status = 'approved' and p.public_path is not distinct from private.mcy_teacher_portrait_shown(p.teacher_id))
    || case when p_for_owner then jsonb_build_object('owner_note', p.owner_note, 'consent_version', p.consent_version, 'consented_at', p.consented_at)
       else '{}'::jsonb end
$$;

create function private.mcy_teacher_portraits_list(p_teacher_id uuid, p_for_owner boolean) returns jsonb language sql stable set search_path = '' as $$
  select coalesce((select jsonb_agg(private.mcy_teacher_portrait_json(x, p_for_owner) order by x.created_at desc)
    from (select * from private.mcy_teacher_portraits p where p.teacher_id = p_teacher_id and p.status not in ('uploading', 'deleted')
      order by p.created_at desc limit 6) x), '[]'::jsonb)
$$;

revoke all on function private.mcy_teacher_portraits_guard(), private.mcy_teacher_portraits_queue_file(),
  private.mcy_teacher_portrait_queue(private.mcy_teacher_portraits, boolean), private.mcy_teacher_portrait_shown(uuid),
  private.mcy_teacher_portrait_json(private.mcy_teacher_portraits, boolean), private.mcy_teacher_portraits_list(uuid, boolean)
  from public, anon, authenticated, service_role;

-- 4. The snapshot's teacher page gains the portrait. Replaces the slice B3 function only if it is still exactly that version.
do $$
declare src text;
begin
  select p.prosrc into src from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and p.proname = 'mcy_teacher_public_json';
  if src is null or (char_length(src) - char_length(replace(src, '''verified_month''', ''))) / char_length('''verified_month''') <> 1
    or (char_length(src) - char_length(replace(src, 'private.mcy_teacher_verified(p_teacher_id)', ''))) / char_length('private.mcy_teacher_verified(p_teacher_id)') <> 2
    or position('portrait' in src) > 0 then
    raise exception 'mcy_teacher_public_json is not the slice B3 version; refusing to replace it' using errcode = '42501';
  end if;
end $$;

create or replace function private.mcy_teacher_public_json(p_teacher_id uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'ref', (select x.public_ref from private.mcy_teacher_public_refs x where x.teacher_id = p_teacher_id),
    'name', (select btrim(t.public_name) from public.teachers t where t.user_id = p_teacher_id),
    'tagline', v.payload -> 'tagline', 'story', v.payload -> 'story', 'style', v.payload -> 'style',
    'suited_for', v.payload -> 'suitedFor', 'cautions', v.payload -> 'cautions', 'years_teaching', v.payload -> 'yearsTeaching',
    'languages', v.payload -> 'languages', 'expertise', v.payload -> 'expertise', 'intro_video_id', v.payload -> 'introVideoId',
    'portrait', private.mcy_teacher_portrait_shown(p_teacher_id),
    'verified', private.mcy_teacher_verified(p_teacher_id),
    'verified_month', case when private.mcy_teacher_verified(p_teacher_id) then (
      select to_char(max(c.decided_at) at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM') from private.mcy_teacher_certificates c
      where c.teacher_id = p_teacher_id and c.status = 'accepted') end)
  from private.mcy_teacher_profile_versions v
  where v.teacher_id = p_teacher_id and v.decision = 'approved'
  order by v.seq desc limit 1
$$;
revoke all on function private.mcy_teacher_public_json(uuid) from public, anon, authenticated, service_role;

-- 5. Teacher RPCs (only an active teacher, only their own portraits).
create function public.mcy_teacher_portrait_read(p_actor_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'teacher' then raise exception using errcode = '42501', message = 'active_teacher_required'; end if;
  return jsonb_build_object('items', private.mcy_teacher_portraits_list(p_actor_id, false));
end $$;

-- Reserves a portrait row and its private path; the Edge function then asks Storage for a one-time signed upload URL.
create function public.mcy_teacher_portrait_begin(p_actor_id uuid, p_size integer, p_consent_version text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := gen_random_uuid(); v_path text;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'teacher' then raise exception using errcode = '42501', message = 'active_teacher_required'; end if;
  if p_consent_version is distinct from 'teacher-portrait-2026-11-30' then raise exception using errcode = '22023', message = 'consent_required'; end if;
  if p_size is null or p_size < 1 or p_size > 1048576 then raise exception using errcode = '22023', message = 'invalid_portrait'; end if;
  perform pg_advisory_xact_lock(hashtextextended('mcy-teacher-portraits:' || p_actor_id::text, 0));
  if (select count(*) from private.mcy_teacher_portraits p where p.teacher_id = p_actor_id
      and (p.status = 'pending' or (p.status = 'uploading' and p.created_at > clock_timestamp() - interval '1 day'))) >= 3
    or (select count(*) from private.mcy_teacher_portraits p where p.teacher_id = p_actor_id and p.created_at > clock_timestamp() - interval '24 hours') >= 10 then
    raise exception using errcode = 'PT429', message = 'portrait_limit_reached';
  end if;
  v_path := 'portraits/' || p_actor_id::text || '/' || v_id::text;
  insert into private.mcy_teacher_portraits(id, teacher_id, object_path, declared_size, consent_version, consented_at, created_at)
  values (v_id, p_actor_id, v_path, p_size, p_consent_version, clock_timestamp(), clock_timestamp());
  return jsonb_build_object('id', v_id, 'path', v_path);
end $$;

-- Called after the upload with what Storage reports about the file. A portrait already waiting is withdrawn: the Owner sees only the latest.
create function public.mcy_teacher_portrait_finish(p_actor_id uuid, p_id uuid, p_size integer, p_mime text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p private.mcy_teacher_portraits%rowtype; old_paths text[];
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'teacher' then raise exception using errcode = '42501', message = 'active_teacher_required'; end if;
  perform pg_advisory_xact_lock(hashtextextended('mcy-teacher-portraits:' || p_actor_id::text, 0));
  select * into p from private.mcy_teacher_portraits where id = p_id and teacher_id = p_actor_id for update;
  if not found or p.status = 'deleted' then raise exception using errcode = '22023', message = 'portrait_not_found'; end if;
  if p.status <> 'uploading' then
    if p.size_bytes = p_size then return jsonb_build_object('id', p.id, 'status', p.status, 'unchanged', true, 'superseded', '[]'::jsonb); end if;
    raise exception using errcode = 'PT409', message = 'portrait_conflict';
  end if;
  if p_size is null or p_size < 1 or p_size > 1048576 or p_mime is distinct from 'image/jpeg' then
    raise exception using errcode = '22023', message = 'upload_mismatch';
  end if;
  select coalesce(array_agg(x.object_path), '{}') into old_paths from private.mcy_teacher_portraits x
    where x.teacher_id = p_actor_id and x.status = 'pending';
  update private.mcy_teacher_portraits set status = 'deleted', deleted_at = clock_timestamp() where teacher_id = p_actor_id and status = 'pending';
  insert into private.mcy_storage_cleanup(bucket, path) select 'teacher-private', unnest(old_paths) on conflict do nothing;
  update private.mcy_teacher_portraits set status = 'pending', uploaded_at = clock_timestamp(), size_bytes = p_size where id = p_id;
  insert into private.audit_events(actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata)
    values (p_actor_id, 'user', 'teacher.portrait.submitted', 'private', 'mcy_teacher_portraits', p_id, 'success',
      'Teacher uploaded a portrait for Owner review', jsonb_build_object('consent_version', p.consent_version, 'withdrawn', pg_catalog.cardinality(old_paths)));
  return jsonb_build_object('id', p.id, 'status', 'pending', 'unchanged', false, 'superseded', to_jsonb(old_paths));
end $$;

-- The teacher removes a portrait at any time; a shown one leaves the teacher page at the next snapshot, which the Edge function asks for.
create function public.mcy_teacher_portrait_delete(p_actor_id uuid, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p private.mcy_teacher_portraits%rowtype; was_shown boolean;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'teacher' then raise exception using errcode = '42501', message = 'active_teacher_required'; end if;
  perform pg_advisory_xact_lock(hashtextextended('mcy-teacher-portraits:' || p_actor_id::text, 0));
  select * into p from private.mcy_teacher_portraits where id = p_id and teacher_id = p_actor_id for update;
  if not found then raise exception using errcode = '22023', message = 'portrait_not_found'; end if;
  was_shown := p.public_path is not null and p.public_path is not distinct from private.mcy_teacher_portrait_shown(p_actor_id);
  if p.status <> 'deleted' then
    update private.mcy_teacher_portraits set status = 'deleted', deleted_at = clock_timestamp() where id = p_id;
    insert into private.audit_events(actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata)
      values (p_actor_id, 'user', 'teacher.portrait.deleted', 'private', 'mcy_teacher_portraits', p_id, 'success',
        'Teacher deleted a portrait', jsonb_build_object('previous_status', p.status));
  end if;
  perform private.mcy_teacher_portrait_queue(p, true);
  return jsonb_build_object('id', p.id, 'path', p.object_path, 'public_path', p.public_path, 'was_shown', was_shown);
end $$;

-- The private file the actor may open: the Owner (any teacher's, audited) or the teacher (their own).
create function public.mcy_teacher_portrait_open(p_actor_id uuid, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare kind text := private.mcy_content_review_actor(p_actor_id); p private.mcy_teacher_portraits%rowtype;
begin
  if kind not in ('owner', 'teacher') then raise exception using errcode = '42501', message = 'portrait_access_required'; end if;
  select * into p from private.mcy_teacher_portraits where id = p_id;
  if not found or p.status in ('uploading', 'deleted') or (kind = 'teacher' and p.teacher_id <> p_actor_id) then
    raise exception using errcode = '22023', message = 'portrait_not_found';
  end if;
  if kind = 'owner' then
    insert into private.audit_events(actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata)
      values (p_actor_id, 'user', 'owner.teacher_portrait.viewed', 'private', 'mcy_teacher_portraits', p_id, 'success',
        'Owner opened a portrait file', '{}'::jsonb);
  end if;
  return jsonb_build_object('id', p.id, 'path', p.object_path);
end $$;

-- 6. Owner RPCs.
create function public.mcy_owner_teacher_portrait_read(p_actor_id uuid, p_teacher_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  if not private.mcy_teacher_profile_subject(p_teacher_id) then raise exception using errcode = '22023', message = 'teacher_not_found'; end if;
  return jsonb_build_object('teacher_id', p_teacher_id, 'items', private.mcy_teacher_portraits_list(p_teacher_id, true));
end $$;

create function public.mcy_owner_teacher_portraits_pending(p_actor_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  return jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object('teacher_id', x.teacher_id, 'id', x.id) order by x.uploaded_at)
    from (select p.teacher_id, p.id, p.uploaded_at from private.mcy_teacher_portraits p where p.status = 'pending' order by p.uploaded_at limit 200) x), '[]'::jsonb),
    -- Approved portraits whose public copy is not confirmed yet: the Owner's page offers to publish them again.
    'unpublished', coalesce((select jsonb_agg(jsonb_build_object('teacher_id', x.teacher_id, 'id', x.id))
    from (select p.teacher_id, p.id from private.mcy_teacher_portraits p where p.status = 'approved' and p.published_at is null limit 50) x), '[]'::jsonb));
end $$;

-- approved: the public name is chosen now; the copy happens next and is confirmed with mcy_owner_teacher_portrait_published.
-- not_approved: a note the teacher sees. removed: an approved portrait leaves the teacher page and its public copy is queued for removal.
create function public.mcy_owner_teacher_portrait_decide(p_actor_id uuid, p_teacher_id uuid, p_id uuid, p_decision text, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p private.mcy_teacher_portraits%rowtype; note text := btrim(coalesce(p_note, '')); pub text;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  if p_teacher_id is null or p_teacher_id = p_actor_id then raise exception using errcode = '42501', message = 'self_review_not_allowed'; end if;
  if p_decision is null or p_decision not in ('approved', 'not_approved', 'removed') or note ~ '[<>]'
    or (p_decision = 'approved' and char_length(note) > 500)
    or (p_decision = 'not_approved' and char_length(note) not between 1 and 1000)
    or (p_decision = 'removed' and char_length(note) not between 1 and 1000) then
    raise exception using errcode = '22023', message = 'invalid_decision';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('mcy-teacher-portraits:' || p_teacher_id::text, 0));
  select * into p from private.mcy_teacher_portraits where id = p_id and teacher_id = p_teacher_id for update;
  if not found or p.status in ('uploading', 'deleted') then raise exception using errcode = '22023', message = 'portrait_not_found'; end if;
  if (p_decision in ('approved', 'not_approved') and p.status <> 'pending') or (p_decision = 'removed' and p.status <> 'approved') then
    raise exception using errcode = 'PT409', message = 'portrait_conflict';
  end if;
  pub := case when p_decision = 'approved' then replace(gen_random_uuid()::text, '-', '') || '.jpg' else p.public_path end;
  update private.mcy_teacher_portraits set status = p_decision, decided_at = clock_timestamp(), decided_by = p_actor_id, public_path = pub,
    owner_note = case when p_decision = 'approved' then note else p.owner_note end,
    teacher_note = case when p_decision = 'approved' then p.teacher_note else note end
    where id = p_id;
  if p_decision = 'removed' then perform private.mcy_teacher_portrait_queue(p, false); end if;
  insert into private.audit_events(actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata)
    values (p_actor_id, 'user', 'owner.teacher_portrait.' || p_decision, 'private', 'mcy_teacher_portraits', p_id, 'success',
      'Owner decided a teacher portrait', jsonb_build_object('teacher_id', p_teacher_id));
  return jsonb_build_object('id', p_id, 'status', p_decision, 'path', p.object_path, 'public_path', pub);
end $$;

-- The Edge function copied the approved file to its public name: the snapshot may now name it, and older approved portraits are
-- replaced (their files queued). Repeating the call changes nothing.
create function public.mcy_owner_teacher_portrait_published(p_actor_id uuid, p_teacher_id uuid, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p private.mcy_teacher_portraits%rowtype; old private.mcy_teacher_portraits%rowtype; n integer := 0;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  perform pg_advisory_xact_lock(hashtextextended('mcy-teacher-portraits:' || p_teacher_id::text, 0));
  select * into p from private.mcy_teacher_portraits where id = p_id and teacher_id = p_teacher_id for update;
  if not found or p.status <> 'approved' then raise exception using errcode = 'PT409', message = 'portrait_conflict'; end if;
  if p.published_at is null then
    update private.mcy_teacher_portraits set published_at = clock_timestamp() where id = p_id;
    for old in select * from private.mcy_teacher_portraits x where x.teacher_id = p_teacher_id and x.status = 'approved' and x.id <> p_id for update loop
      update private.mcy_teacher_portraits set status = 'replaced' where id = old.id;
      perform private.mcy_teacher_portrait_queue(old, true);
      n := n + 1;
    end loop;
    insert into private.audit_events(actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata)
      values (p_actor_id, 'user', 'owner.teacher_portrait.published', 'private', 'mcy_teacher_portraits', p_id, 'success',
        'Approved portrait copied to its public name', jsonb_build_object('teacher_id', p_teacher_id, 'replaced', n));
  end if;
  return jsonb_build_object('id', p_id, 'public_path', p.public_path, 'replaced', n);
end $$;

-- The files of an approved portrait whose public copy is not confirmed yet, so the Edge function can retry the copy. Read-only.
create function public.mcy_owner_teacher_portrait_unpublished(p_actor_id uuid, p_teacher_id uuid, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p private.mcy_teacher_portraits%rowtype;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  select * into p from private.mcy_teacher_portraits where id = p_id and teacher_id = p_teacher_id;
  if not found or p.status <> 'approved' or p.published_at is not null then raise exception using errcode = 'PT409', message = 'portrait_conflict'; end if;
  return jsonb_build_object('id', p.id, 'path', p.object_path, 'public_path', p.public_path);
end $$;

-- Portrait file removal queue (both buckets). The Owner's Edge session claims a few, removes the files, then confirms.
create function public.mcy_owner_portrait_cleanup_claim(p_actor_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  return jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object('bucket', q.bucket, 'path', q.path) order by q.queued_at)
    from (select s.bucket, s.path, s.queued_at from private.mcy_storage_cleanup s
      where s.bucket = 'teacher-public' or (s.bucket = 'teacher-private' and s.path like 'portraits/%') order by s.queued_at limit 20) q), '[]'::jsonb));
end $$;

create function public.mcy_portrait_cleanup_done(p_actor_id uuid, p_bucket text, p_paths text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare kind text := private.mcy_content_review_actor(p_actor_id); n integer;
begin
  if kind not in ('owner', 'teacher') then raise exception using errcode = '42501', message = 'portrait_access_required'; end if;
  if p_bucket is null or p_bucket not in ('teacher-private', 'teacher-public') or p_paths is null or pg_catalog.cardinality(p_paths) > 20 then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  -- A teacher confirms only the files of their own portraits; the Owner any queued portrait file.
  delete from private.mcy_storage_cleanup s where s.bucket = p_bucket and s.path = any (p_paths)
    and (p_bucket = 'teacher-public' or s.path like 'portraits/%')
    and (kind = 'owner' or exists (select 1 from private.mcy_teacher_portraits x where x.teacher_id = p_actor_id
      and ((p_bucket = 'teacher-private' and x.object_path = s.path) or (p_bucket = 'teacher-public' and x.public_path = s.path))));
  get diagnostics n = row_count;
  return jsonb_build_object('removed', n);
end $$;

revoke all on function public.mcy_teacher_portrait_read(uuid), public.mcy_teacher_portrait_begin(uuid, integer, text),
  public.mcy_teacher_portrait_finish(uuid, uuid, integer, text), public.mcy_teacher_portrait_delete(uuid, uuid),
  public.mcy_teacher_portrait_open(uuid, uuid), public.mcy_owner_teacher_portrait_read(uuid, uuid),
  public.mcy_owner_teacher_portraits_pending(uuid), public.mcy_owner_teacher_portrait_decide(uuid, uuid, uuid, text, text),
  public.mcy_owner_teacher_portrait_published(uuid, uuid, uuid), public.mcy_owner_teacher_portrait_unpublished(uuid, uuid, uuid),
  public.mcy_owner_portrait_cleanup_claim(uuid),
  public.mcy_portrait_cleanup_done(uuid, text, text[])
  from public, anon, authenticated;
grant execute on function public.mcy_teacher_portrait_read(uuid), public.mcy_teacher_portrait_begin(uuid, integer, text),
  public.mcy_teacher_portrait_finish(uuid, uuid, integer, text), public.mcy_teacher_portrait_delete(uuid, uuid),
  public.mcy_teacher_portrait_open(uuid, uuid), public.mcy_owner_teacher_portrait_read(uuid, uuid),
  public.mcy_owner_teacher_portraits_pending(uuid), public.mcy_owner_teacher_portrait_decide(uuid, uuid, uuid, text, text),
  public.mcy_owner_teacher_portrait_published(uuid, uuid, uuid), public.mcy_owner_teacher_portrait_unpublished(uuid, uuid, uuid),
  public.mcy_owner_portrait_cleanup_claim(uuid),
  public.mcy_portrait_cleanup_done(uuid, text, text[])
  to service_role;
