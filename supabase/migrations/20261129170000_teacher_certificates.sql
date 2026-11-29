-- Wave B, slice B2 (Owner 29/11, plan plans/active/2026-11-29-teacher-profile-wave-b.md): yoga certificates.
--  * A teacher adds a certificate (name, issuer, year, optional check link) and uploads a photo or PDF into the private bucket
--    teacher-private through a one-time signed upload URL the Edge function asks for. Consent to store the file is recorded with
--    the version of its wording. No expiry field (Owner 29/11). A certificate is not required to be invited (Owner 29/11).
--  * Only the Owner opens the file (5-minute signed URL, each view audited) and accepts it with a short note of what was checked
--    (Owner-only), or does not accept it with a note the teacher sees. The Owner can revoke an accepted certificate.
--  * The verify badge is on only while the teacher has at least one accepted certificate AND an approved public profile version
--    (private.mcy_teacher_verified). Learners see the badge only from slice B3; nothing here is published.
--  * Deleting a certificate (or the account) queues its file for removal from the bucket; the Edge function removes it.
-- Expand-only. New tables live in private with RLS on and every privilege revoked; the RPCs are security definer with an empty
-- search_path, EXECUTE for service_role only, and re-check the actor inside. Business conflicts use PT409, quotas PT429.

-- 1. Private bucket. No storage.objects policy: only the service role (the owner-control-plane Edge function) reads or writes it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('teacher-private', 'teacher-private', false, 10485760, array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do nothing;

do $$
begin
  if not exists (select 1 from storage.buckets where id = 'teacher-private' and not public and file_size_limit = 10485760) then
    raise exception 'teacher-private must be a private bucket limited to 10 MB' using errcode = '42501';
  end if;
end $$;

-- 2. Tables.
create table private.mcy_teacher_certificates (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  issuer text not null,
  issued_year integer not null,
  verify_url text not null default '',
  object_path text not null unique check (object_path ~ '^certificates/[0-9a-f-]{36}/[0-9a-f-]{36}$'),
  declared_mime text not null check (declared_mime in ('image/jpeg', 'image/png', 'application/pdf')),
  declared_size integer not null check (declared_size between 1 and 10485760),
  size_bytes integer check (size_bytes is null or size_bytes between 1 and 10485760),
  consent_version text not null,
  consented_at timestamptz not null,
  created_at timestamptz not null default now(),
  uploaded_at timestamptz,
  status text not null default 'uploading' check (status in ('uploading', 'pending', 'accepted', 'not_accepted', 'revoked', 'deleted')),
  decided_at timestamptz,
  decided_by uuid,
  owner_note text not null default '' check (char_length(owner_note) <= 500),
  teacher_note text not null default '' check (char_length(teacher_note) <= 1000),
  deleted_at timestamptz
);
create index mcy_teacher_certificates_teacher on private.mcy_teacher_certificates(teacher_id, created_at desc);
create index mcy_teacher_certificates_pending on private.mcy_teacher_certificates(status) where status = 'pending';

-- Files waiting to be removed from a private bucket (a deleted certificate or a deleted account). Holds no personal text.
create table private.mcy_storage_cleanup (
  bucket text not null,
  path text not null,
  queued_at timestamptz not null default now(),
  primary key (bucket, path)
);

alter table private.mcy_teacher_certificates enable row level security;
alter table private.mcy_storage_cleanup enable row level security;
revoke all on private.mcy_teacher_certificates, private.mcy_storage_cleanup from public, anon, authenticated, service_role;

-- What the teacher declared never changes; only the status moves forward along the allowed paths.
create function private.mcy_teacher_certificates_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.id is distinct from old.id or new.teacher_id is distinct from old.teacher_id or new.title is distinct from old.title
    or new.issuer is distinct from old.issuer or new.issued_year is distinct from old.issued_year or new.verify_url is distinct from old.verify_url
    or new.object_path is distinct from old.object_path or new.declared_mime is distinct from old.declared_mime
    or new.declared_size is distinct from old.declared_size or new.consent_version is distinct from old.consent_version
    or new.consented_at is distinct from old.consented_at or new.created_at is distinct from old.created_at
    or (old.size_bytes is not null and new.size_bytes is distinct from old.size_bytes)
    or (old.uploaded_at is not null and new.uploaded_at is distinct from old.uploaded_at)
    or not ((old.status = new.status and old.status <> 'deleted')
      or (old.status = 'uploading' and new.status in ('pending', 'deleted'))
      or (old.status = 'pending' and new.status in ('accepted', 'not_accepted', 'deleted'))
      or (old.status = 'accepted' and new.status in ('revoked', 'deleted'))
      or (old.status in ('not_accepted', 'revoked') and new.status = 'deleted'))
    or (new.status = 'pending' and (new.uploaded_at is null or new.size_bytes is null))
    or (new.status = 'deleted' and new.deleted_at is null) then
    raise exception using errcode = '42501', message = 'certificate_change_not_allowed';
  end if;
  return new;
end $$;
create trigger mcy_teacher_certificates_guard before update on private.mcy_teacher_certificates
  for each row execute function private.mcy_teacher_certificates_guard();

-- An account deletion cascades the rows away; keep the file path so the Edge function can still remove the file.
create function private.mcy_teacher_certificates_queue_file() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into private.mcy_storage_cleanup(bucket, path) values ('teacher-private', old.object_path) on conflict do nothing;
  return old;
end $$;
create trigger mcy_teacher_certificates_queue_file after delete on private.mcy_teacher_certificates
  for each row execute function private.mcy_teacher_certificates_queue_file();

-- 3. Helpers.
create function private.mcy_teacher_certificate_line_ok(p text, p_max integer) returns boolean language sql immutable set search_path = '' as $$
  select p is not null and char_length(p) between 1 and p_max and p = btrim(p) and p !~ '[<>]' and p !~ '[\x01-\x1f\x7f]'
$$;

-- The badge: at least one accepted certificate and an approved public profile version.
create function private.mcy_teacher_verified(p_teacher_id uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from private.mcy_teacher_certificates c where c.teacher_id = p_teacher_id and c.status = 'accepted')
    and exists (select 1 from private.mcy_teacher_profile_versions v where v.teacher_id = p_teacher_id and v.decision = 'approved')
$$;

create function private.mcy_teacher_badge_json(p_teacher_id uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('on', private.mcy_teacher_verified(p_teacher_id),
    'accepted', (select count(*) from private.mcy_teacher_certificates c where c.teacher_id = p_teacher_id and c.status = 'accepted'),
    'profile_approved', exists (select 1 from private.mcy_teacher_profile_versions v where v.teacher_id = p_teacher_id and v.decision = 'approved'))
$$;

create function private.mcy_teacher_certificate_json(c private.mcy_teacher_certificates, p_for_owner boolean) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'title', c.title, 'issuer', c.issuer, 'issued_year', c.issued_year, 'verify_url', c.verify_url,
    'mime', c.declared_mime, 'size_bytes', coalesce(c.size_bytes, c.declared_size), 'status', c.status, 'uploaded_at', c.uploaded_at,
    'decided_at', c.decided_at, 'teacher_note', c.teacher_note)
    || case when p_for_owner then jsonb_build_object('owner_note', c.owner_note, 'consent_version', c.consent_version, 'consented_at', c.consented_at)
       else '{}'::jsonb end
$$;

revoke all on function private.mcy_teacher_certificates_guard(), private.mcy_teacher_certificates_queue_file(),
  private.mcy_teacher_certificate_line_ok(text, integer), private.mcy_teacher_verified(uuid), private.mcy_teacher_badge_json(uuid),
  private.mcy_teacher_certificate_json(private.mcy_teacher_certificates, boolean)
  from public, anon, authenticated, service_role;

-- 4. Teacher RPCs (only an active teacher, only their own certificates).
create function public.mcy_teacher_certificates_read(p_actor_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'teacher' then raise exception using errcode = '42501', message = 'active_teacher_required'; end if;
  return jsonb_build_object(
    'items', coalesce((select jsonb_agg(private.mcy_teacher_certificate_json(c, false) order by c.created_at desc)
      from private.mcy_teacher_certificates c where c.teacher_id = p_actor_id and c.status not in ('uploading', 'deleted')), '[]'::jsonb),
    'badge', private.mcy_teacher_badge_json(p_actor_id));
end $$;

-- Reserves a certificate row and its file path; the Edge function then asks Storage for a one-time signed upload URL.
create function public.mcy_teacher_certificate_begin(p_actor_id uuid, p_title text, p_issuer text, p_issued_year integer, p_verify_url text,
  p_mime text, p_size integer, p_consent_version text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := gen_random_uuid(); v_path text;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'teacher' then raise exception using errcode = '42501', message = 'active_teacher_required'; end if;
  if p_consent_version is distinct from 'teacher-certificate-2026-11-29' then raise exception using errcode = '22023', message = 'consent_required'; end if;
  if not private.mcy_teacher_certificate_line_ok(p_title, 120) or not private.mcy_teacher_certificate_line_ok(p_issuer, 120)
    or p_issued_year is null or p_issued_year < 1950 or p_issued_year > extract(year from clock_timestamp())::integer
    or p_verify_url is null or (p_verify_url <> '' and (char_length(p_verify_url) > 300 or p_verify_url !~ '^https://[A-Za-z0-9.-]+\.[A-Za-z]{2,}(/[^[:space:]<>"]*)?$'))
    or p_mime is null or p_mime not in ('image/jpeg', 'image/png', 'application/pdf') or p_size is null or p_size < 1 or p_size > 10485760 then
    raise exception using errcode = '22023', message = 'invalid_certificate';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('mcy-teacher-certificates:' || p_actor_id::text, 0));
  if (select count(*) from private.mcy_teacher_certificates c where c.teacher_id = p_actor_id
      and (c.status in ('pending', 'accepted') or (c.status = 'uploading' and c.created_at > clock_timestamp() - interval '1 day'))) >= 5
    or (select count(*) from private.mcy_teacher_certificates c where c.teacher_id = p_actor_id and c.created_at > clock_timestamp() - interval '24 hours') >= 10 then
    raise exception using errcode = 'PT429', message = 'certificate_limit_reached';
  end if;
  v_path := 'certificates/' || p_actor_id::text || '/' || v_id::text;
  insert into private.mcy_teacher_certificates(id, teacher_id, title, issuer, issued_year, verify_url, object_path, declared_mime, declared_size,
    consent_version, consented_at, created_at)
  values (v_id, p_actor_id, p_title, p_issuer, p_issued_year, p_verify_url, v_path, p_mime, p_size, p_consent_version, clock_timestamp(), clock_timestamp());
  return jsonb_build_object('id', v_id, 'path', v_path);
end $$;

-- Called after the upload with what Storage reports about the file; the row becomes visible to the Owner.
create function public.mcy_teacher_certificate_finish(p_actor_id uuid, p_id uuid, p_size integer, p_mime text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c private.mcy_teacher_certificates%rowtype;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'teacher' then raise exception using errcode = '42501', message = 'active_teacher_required'; end if;
  select * into c from private.mcy_teacher_certificates where id = p_id and teacher_id = p_actor_id for update;
  if not found or c.status = 'deleted' then raise exception using errcode = '22023', message = 'certificate_not_found'; end if;
  if c.status <> 'uploading' then
    if c.size_bytes = p_size then return jsonb_build_object('id', c.id, 'status', c.status, 'unchanged', true); end if;
    raise exception using errcode = 'PT409', message = 'certificate_conflict';
  end if;
  if p_size is null or p_size < 1 or p_size > 10485760 or p_mime is distinct from c.declared_mime then
    raise exception using errcode = '22023', message = 'upload_mismatch';
  end if;
  update private.mcy_teacher_certificates set status = 'pending', uploaded_at = clock_timestamp(), size_bytes = p_size where id = p_id;
  insert into private.audit_events(actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata)
    values (p_actor_id, 'user', 'teacher.certificate.submitted', 'private', 'mcy_teacher_certificates', p_id, 'success',
      'Teacher uploaded a certificate for Owner review', jsonb_build_object('consent_version', c.consent_version));
  return jsonb_build_object('id', c.id, 'status', 'pending', 'unchanged', false);
end $$;

-- The teacher removes a certificate at any time; the badge follows at once and the file is queued for removal.
create function public.mcy_teacher_certificate_delete(p_actor_id uuid, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c private.mcy_teacher_certificates%rowtype;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'teacher' then raise exception using errcode = '42501', message = 'active_teacher_required'; end if;
  select * into c from private.mcy_teacher_certificates where id = p_id and teacher_id = p_actor_id for update;
  if not found then raise exception using errcode = '22023', message = 'certificate_not_found'; end if;
  if c.status <> 'deleted' then
    update private.mcy_teacher_certificates set status = 'deleted', deleted_at = clock_timestamp() where id = p_id;
    insert into private.audit_events(actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata)
      values (p_actor_id, 'user', 'teacher.certificate.deleted', 'private', 'mcy_teacher_certificates', p_id, 'success',
        'Teacher deleted a certificate', jsonb_build_object('previous_status', c.status));
  end if;
  insert into private.mcy_storage_cleanup(bucket, path) values ('teacher-private', c.object_path) on conflict do nothing;
  return jsonb_build_object('id', c.id, 'path', c.object_path, 'badge', private.mcy_teacher_badge_json(p_actor_id));
end $$;

-- The path of a file the actor may open: the Owner (any teacher's, audited) or the teacher (their own).
create function public.mcy_teacher_certificate_open(p_actor_id uuid, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare kind text := private.mcy_content_review_actor(p_actor_id); c private.mcy_teacher_certificates%rowtype;
begin
  if kind not in ('owner', 'teacher') then raise exception using errcode = '42501', message = 'certificate_access_required'; end if;
  select * into c from private.mcy_teacher_certificates where id = p_id;
  if not found or c.status in ('uploading', 'deleted') or (kind = 'teacher' and c.teacher_id <> p_actor_id) then
    raise exception using errcode = '22023', message = 'certificate_not_found';
  end if;
  if kind = 'owner' then
    insert into private.audit_events(actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata)
      values (p_actor_id, 'user', 'owner.teacher_certificate.viewed', 'private', 'mcy_teacher_certificates', p_id, 'success',
        'Owner opened a certificate file', '{}'::jsonb);
  end if;
  return jsonb_build_object('id', c.id, 'path', c.object_path, 'mime', c.declared_mime);
end $$;

-- 5. Owner RPCs.
create function public.mcy_owner_teacher_certificates_read(p_actor_id uuid, p_teacher_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  if not private.mcy_teacher_profile_subject(p_teacher_id) then raise exception using errcode = '22023', message = 'teacher_not_found'; end if;
  return jsonb_build_object('teacher_id', p_teacher_id,
    'items', coalesce((select jsonb_agg(private.mcy_teacher_certificate_json(c, true) order by c.created_at desc)
      from private.mcy_teacher_certificates c where c.teacher_id = p_teacher_id and c.status not in ('uploading', 'deleted')), '[]'::jsonb),
    'badge', private.mcy_teacher_badge_json(p_teacher_id));
end $$;

create function public.mcy_owner_teacher_certificates_pending(p_actor_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  return jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object('teacher_id', x.teacher_id, 'count', x.n) order by x.first_at)
    from (select c.teacher_id, count(*) as n, min(c.uploaded_at) as first_at from private.mcy_teacher_certificates c
      where c.status = 'pending' group by c.teacher_id limit 200) x), '[]'::jsonb));
end $$;

create function public.mcy_owner_teacher_certificate_decide(p_actor_id uuid, p_teacher_id uuid, p_id uuid, p_decision text, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c private.mcy_teacher_certificates%rowtype; note text := btrim(coalesce(p_note, ''));
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  if p_teacher_id is null or p_teacher_id = p_actor_id then raise exception using errcode = '42501', message = 'self_review_not_allowed'; end if;
  if p_decision is null or p_decision not in ('accepted', 'not_accepted', 'revoked') or note ~ '[<>]'
    or (p_decision = 'accepted' and char_length(note) not between 1 and 500)
    or (p_decision = 'not_accepted' and char_length(note) not between 1 and 1000)
    or (p_decision = 'revoked' and char_length(note) > 500) then
    raise exception using errcode = '22023', message = 'invalid_decision';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('mcy-teacher-certificates:' || p_teacher_id::text, 0));
  select * into c from private.mcy_teacher_certificates where id = p_id and teacher_id = p_teacher_id for update;
  if not found or c.status in ('uploading', 'deleted') then raise exception using errcode = '22023', message = 'certificate_not_found'; end if;
  if (p_decision in ('accepted', 'not_accepted') and c.status <> 'pending') or (p_decision = 'revoked' and c.status <> 'accepted') then
    raise exception using errcode = 'PT409', message = 'certificate_conflict';
  end if;
  update private.mcy_teacher_certificates set status = p_decision, decided_at = clock_timestamp(), decided_by = p_actor_id,
    owner_note = case when p_decision = 'not_accepted' then c.owner_note when p_decision = 'revoked' and note = '' then c.owner_note else note end,
    teacher_note = case when p_decision = 'not_accepted' then note else c.teacher_note end
    where id = p_id;
  insert into private.audit_events(actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata)
    values (p_actor_id, 'user', 'owner.teacher_certificate.' || p_decision, 'private', 'mcy_teacher_certificates', p_id, 'success',
      'Owner decided a teacher certificate', jsonb_build_object('teacher_id', p_teacher_id));
  return jsonb_build_object('id', p_id, 'status', p_decision, 'badge', private.mcy_teacher_badge_json(p_teacher_id));
end $$;

-- File removal queue: the Owner's Edge session claims a few paths, removes the files, then confirms.
create function public.mcy_owner_storage_cleanup_claim(p_actor_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  return jsonb_build_object('paths', coalesce((select jsonb_agg(q.path order by q.queued_at)
    from (select s.path, s.queued_at from private.mcy_storage_cleanup s where s.bucket = 'teacher-private' order by s.queued_at limit 20) q), '[]'::jsonb));
end $$;

create function public.mcy_storage_cleanup_done(p_actor_id uuid, p_paths text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare kind text := private.mcy_content_review_actor(p_actor_id); n integer;
begin
  if kind not in ('owner', 'teacher') then raise exception using errcode = '42501', message = 'certificate_access_required'; end if;
  if p_paths is null or pg_catalog.cardinality(p_paths) > 20 then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  -- A teacher confirms only files under their own folder; the Owner any queued file.
  delete from private.mcy_storage_cleanup s where s.bucket = 'teacher-private' and s.path = any (p_paths)
    and (kind = 'owner' or s.path like 'certificates/' || p_actor_id::text || '/%');
  get diagnostics n = row_count;
  return jsonb_build_object('removed', n);
end $$;

revoke all on function public.mcy_teacher_certificates_read(uuid),
  public.mcy_teacher_certificate_begin(uuid, text, text, integer, text, text, integer, text),
  public.mcy_teacher_certificate_finish(uuid, uuid, integer, text), public.mcy_teacher_certificate_delete(uuid, uuid),
  public.mcy_teacher_certificate_open(uuid, uuid), public.mcy_owner_teacher_certificates_read(uuid, uuid),
  public.mcy_owner_teacher_certificates_pending(uuid), public.mcy_owner_teacher_certificate_decide(uuid, uuid, uuid, text, text),
  public.mcy_owner_storage_cleanup_claim(uuid), public.mcy_storage_cleanup_done(uuid, text[])
  from public, anon, authenticated;
grant execute on function public.mcy_teacher_certificates_read(uuid),
  public.mcy_teacher_certificate_begin(uuid, text, text, integer, text, text, integer, text),
  public.mcy_teacher_certificate_finish(uuid, uuid, integer, text), public.mcy_teacher_certificate_delete(uuid, uuid),
  public.mcy_teacher_certificate_open(uuid, uuid), public.mcy_owner_teacher_certificates_read(uuid, uuid),
  public.mcy_owner_teacher_certificates_pending(uuid), public.mcy_owner_teacher_certificate_decide(uuid, uuid, uuid, text, text),
  public.mcy_owner_storage_cleanup_claim(uuid), public.mcy_storage_cleanup_done(uuid, text[])
  to service_role;
