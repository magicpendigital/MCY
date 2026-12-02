-- Teacher trust, slice C1 (Owner 2/12, plan plans/active/2026-12-02-teacher-certificates-public.md): yoga certificates shown to learners.
-- Decision of 2/12 (replaces the slice B2 rule "learners see no file"): learners see the certificate text AND its image or PDF, but only
-- for a certificate the teacher ticked ("show on my teacher page") and the Owner accepted and did not block from public view.
--  * The original file never moves: it stays in the private bucket teacher-private and is opened only by the Owner (5-minute link).
--  * What learners get is a PUBLIC COPY under a random 32-hex name in the new public bucket teacher-certificates-public (no listing,
--    same idea as the portrait in teacher-public). The copy is either the original file or a second file the teacher uploaded with
--    personal details covered (kept in teacher-private under the teacher's certificate folder; the Owner opens it before accepting).
--  * The public copy is made only while: Owner accepted + teacher ticked + not blocked by the Owner + page shown. The snapshot names the
--    file only after the copy is confirmed. Untick, block, revoke, delete or account deletion retires the copy at once (the snapshot
--    stops listing it in the same transaction) and queues the public file for removal.
--  * mcy_teacher_public_json gains the key 'certificates': at most 5 entries of {title, issuer, year, month_seen, verify_url?, file,
--    kind}. No original path, no Owner note, no email, no account id. The verify badge (mcy_teacher_verified) is unchanged.
-- Expand-only. New tables live in private with RLS on and every privilege revoked; RPCs are security definer with an empty search_path,
-- EXECUTE for service_role only, the actor is re-checked inside. Business conflicts use PT409, quotas PT429.
-- Patches private.mcy_teacher_public_json in place, so it carries a DRIFT GUARD (the slice B4 version, nothing else, exactly once).
do $guard$
declare src text;
begin
  select p.prosecdef::text || p.prosrc into src from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and p.proname = 'mcy_teacher_public_json';
  if src is null
    or (char_length(src) - char_length(replace(src, '''verified_month''', ''))) / char_length('''verified_month''') <> 1
    or (char_length(src) - char_length(replace(src, 'private.mcy_teacher_verified(p_teacher_id)', ''))) / char_length('private.mcy_teacher_verified(p_teacher_id)') <> 2
    or (char_length(src) - char_length(replace(src, 'private.mcy_teacher_portrait_shown(p_teacher_id)', ''))) / char_length('private.mcy_teacher_portrait_shown(p_teacher_id)') <> 1
    or position('''certificates''' in src) > 0 then
    raise exception 'mcy_teacher_public_json is not the slice B4 version; refusing to replace it' using errcode = '55000';
  end if;
  if to_regclass('private.mcy_teacher_certificates') is null or to_regclass('private.mcy_storage_cleanup') is null
    or to_regprocedure('private.mcy_teacher_public_page(uuid)') is null or to_regprocedure('private.mcy_content_review_actor(uuid)') is null then
    raise exception 'certificate slice B2 or teacher page slice B3 is missing' using errcode = '55000';
  end if;
end $guard$;

-- 1. Public bucket for certificate copies only. No storage.objects policy: only the service role writes it; a file is read by its name
-- and nothing can list it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('teacher-certificates-public', 'teacher-certificates-public', true, 10485760, array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do nothing;

do $$
begin
  if not exists (select 1 from storage.buckets where id = 'teacher-certificates-public' and public and file_size_limit = 10485760
      and allowed_mime_types = array['image/jpeg', 'image/png', 'application/pdf']) then
    raise exception 'teacher-certificates-public must be a public bucket limited to 10 MB of jpeg, png or pdf' using errcode = '42501';
  end if;
  if not exists (select 1 from storage.buckets where id = 'teacher-private' and not public) then
    raise exception 'teacher-private must be private' using errcode = '42501';
  end if;
end $$;

-- 2. Tables.
-- One row per certificate: the teacher's choice, the Owner's block, and the optional second (covered) file.
create table private.mcy_teacher_certificate_public (
  certificate_id uuid primary key references private.mcy_teacher_certificates(id) on delete cascade,
  teacher_id uuid not null references auth.users(id) on delete cascade,
  show boolean not null default false,
  source text not null default 'original' check (source in ('original', 'redacted')),
  consent_version text,
  consented_at timestamptz,
  blocked boolean not null default false,
  block_note text not null default '' check (char_length(block_note) <= 500),
  blocked_at timestamptz,
  blocked_by uuid,
  redacted_path text unique check (redacted_path is null or redacted_path ~ '^certificates/[0-9a-f-]{36}/r-[0-9a-f-]{36}$'),
  redacted_mime text check (redacted_mime is null or redacted_mime in ('image/jpeg', 'image/png', 'application/pdf')),
  redacted_declared_size integer check (redacted_declared_size is null or redacted_declared_size between 1 and 10485760),
  redacted_size integer check (redacted_size is null or redacted_size between 1 and 10485760),
  redacted_ready boolean not null default false,
  updated_at timestamptz not null default now(),
  check (not show or (consent_version is not null and consented_at is not null)),
  check (not blocked or (char_length(block_note) >= 1 and blocked_at is not null)),
  check (not redacted_ready or (redacted_path is not null and redacted_mime is not null and redacted_size is not null))
);
create index mcy_teacher_certificate_public_teacher on private.mcy_teacher_certificate_public(teacher_id);

-- One row per public copy ever made (a name is never reused). At most one is active (not retired) for a certificate.
create table private.mcy_teacher_certificate_public_files (
  public_path text primary key check (public_path ~ '^[0-9a-f]{32}\.(jpg|png|pdf)$'),
  certificate_id uuid not null references private.mcy_teacher_certificates(id) on delete cascade,
  teacher_id uuid not null references auth.users(id) on delete cascade,
  mime text not null check (mime in ('image/jpeg', 'image/png', 'application/pdf')),
  source text not null check (source in ('original', 'redacted')),
  from_path text not null,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  retired_at timestamptz,
  removed_at timestamptz,   -- the Edge function confirmed the file is gone from the public bucket
  check (removed_at is null or retired_at is not null),
  check ((mime = 'image/jpeg' and public_path ~ '\.jpg$') or (mime = 'image/png' and public_path ~ '\.png$')
    or (mime = 'application/pdf' and public_path ~ '\.pdf$'))
);
create unique index mcy_teacher_certificate_public_files_active on private.mcy_teacher_certificate_public_files(certificate_id) where retired_at is null;
create index mcy_teacher_certificate_public_files_teacher on private.mcy_teacher_certificate_public_files(teacher_id);

alter table private.mcy_teacher_certificate_public enable row level security;
alter table private.mcy_teacher_certificate_public_files enable row level security;
revoke all on private.mcy_teacher_certificate_public, private.mcy_teacher_certificate_public_files from public, anon, authenticated, service_role;

-- 3. Guards and triggers.
create function private.mcy_teacher_certificate_public_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.certificate_id is distinct from old.certificate_id or new.teacher_id is distinct from old.teacher_id then
    raise exception using errcode = '42501', message = 'certificate_public_change_not_allowed';
  end if;
  return new;
end $$;
create trigger mcy_teacher_certificate_public_guard before update on private.mcy_teacher_certificate_public
  for each row execute function private.mcy_teacher_certificate_public_guard();

-- What a public copy is never changes; it is published once (only while active), retired once and marked removed once.
create function private.mcy_teacher_certificate_public_files_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.public_path is distinct from old.public_path or new.certificate_id is distinct from old.certificate_id
    or new.teacher_id is distinct from old.teacher_id or new.mime is distinct from old.mime or new.source is distinct from old.source
    or new.from_path is distinct from old.from_path or new.created_at is distinct from old.created_at
    or (old.published_at is not null and new.published_at is distinct from old.published_at)
    or (old.published_at is null and new.published_at is not null and (old.retired_at is not null or new.retired_at is not null))
    or (old.retired_at is not null and new.retired_at is distinct from old.retired_at)
    or (old.removed_at is not null and new.removed_at is distinct from old.removed_at)
    or (old.removed_at is null and new.removed_at is not null and new.retired_at is null) then
    raise exception using errcode = '42501', message = 'certificate_public_change_not_allowed';
  end if;
  return new;
end $$;
create trigger mcy_teacher_certificate_public_files_guard before update on private.mcy_teacher_certificate_public_files
  for each row execute function private.mcy_teacher_certificate_public_files_guard();

-- Retires the active public copy of a certificate and queues its public file for removal. Safe to repeat.
create function private.mcy_certificate_public_retire(p_certificate_id uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  with r as (
    update private.mcy_teacher_certificate_public_files f set retired_at = clock_timestamp()
    where f.certificate_id = p_certificate_id and f.retired_at is null returning f.public_path),
  q as (
    insert into private.mcy_storage_cleanup(bucket, path) select 'teacher-certificates-public', r.public_path from r on conflict do nothing returning 1)
  select count(*) into n from r;
  return n;
end $$;

-- Untick or Owner block: the copy leaves at once, in the same transaction.
create function private.mcy_teacher_certificate_public_follow() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (old.show and not new.show) or (new.blocked and not old.blocked) then
    perform private.mcy_certificate_public_retire(new.certificate_id);
  end if;
  return new;
end $$;
create trigger mcy_teacher_certificate_public_follow after update on private.mcy_teacher_certificate_public
  for each row execute function private.mcy_teacher_certificate_public_follow();

-- Revoked or deleted certificate: the copy leaves at once; a deleted one also queues the covered private file.
create function private.mcy_certificate_public_status_follow() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('revoked', 'deleted') and old.status is distinct from new.status then
    perform private.mcy_certificate_public_retire(new.id);
    if new.status = 'deleted' then
      insert into private.mcy_storage_cleanup(bucket, path)
        select 'teacher-private', p.redacted_path from private.mcy_teacher_certificate_public p
        where p.certificate_id = new.id and p.redacted_path is not null on conflict do nothing;
    end if;
  end if;
  return new;
end $$;
create trigger mcy_certificate_public_status_follow after update of status on private.mcy_teacher_certificates
  for each row execute function private.mcy_certificate_public_status_follow();

-- An account deletion cascades the rows away; keep every file path so the Edge function can still remove the files.
create function private.mcy_teacher_certificate_public_queue_file() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.redacted_path is not null then
    insert into private.mcy_storage_cleanup(bucket, path) values ('teacher-private', old.redacted_path) on conflict do nothing;
  end if;
  return old;
end $$;
create trigger mcy_teacher_certificate_public_queue_file after delete on private.mcy_teacher_certificate_public
  for each row execute function private.mcy_teacher_certificate_public_queue_file();

create function private.mcy_teacher_certificate_public_files_queue_file() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.removed_at is null then
    insert into private.mcy_storage_cleanup(bucket, path) values ('teacher-certificates-public', old.public_path) on conflict do nothing;
  end if;
  return old;
end $$;
create trigger mcy_teacher_certificate_public_files_queue_file after delete on private.mcy_teacher_certificate_public_files
  for each row execute function private.mcy_teacher_certificate_public_files_queue_file();

-- 4. Helpers.
-- The one rule for "learners see this certificate": accepted, ticked, not blocked, the teacher page is shown, and a confirmed live copy.
create function private.mcy_certificate_public_shown(p_certificate_id uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from private.mcy_teacher_certificates c
      join private.mcy_teacher_certificate_public p on p.certificate_id = c.id
      join private.mcy_teacher_certificate_public_files f on f.certificate_id = c.id and f.retired_at is null and f.published_at is not null
    where c.id = p_certificate_id and c.status = 'accepted' and p.show and not p.blocked and private.mcy_teacher_public_page(c.teacher_id))
$$;

create function private.mcy_certificate_public_state(p_certificate_id uuid) returns text language sql stable set search_path = '' as $$
  select case
    when c.status not in ('pending', 'accepted') then 'unavailable'
    when p.certificate_id is null or not p.show then 'off'
    when p.blocked then 'blocked'
    when c.status = 'pending' then 'waiting_owner'
    when not private.mcy_teacher_public_page(c.teacher_id) then 'profile_not_shown'
    when private.mcy_certificate_public_shown(c.id) then 'shown'
    else 'copying' end
  from private.mcy_teacher_certificates c left join private.mcy_teacher_certificate_public p on p.certificate_id = c.id
  where c.id = p_certificate_id
$$;

-- What the teacher and the Owner see about a certificate's public choice. Never a file path, never the Owner's note.
create function private.mcy_certificate_public_json(c private.mcy_teacher_certificates) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('certificate_id', c.id, 'state', private.mcy_certificate_public_state(c.id),
    'show', coalesce(p.show, false), 'source', coalesce(p.source, 'original'), 'blocked', coalesce(p.blocked, false),
    'block_note', coalesce(p.block_note, ''), 'consent_version', p.consent_version, 'consented_at', p.consented_at,
    'redacted', jsonb_build_object('ready', coalesce(p.redacted_ready, false), 'mime', p.redacted_mime, 'size_bytes', p.redacted_size),
    'line', jsonb_build_object('title', c.title, 'issuer', c.issuer, 'year', c.issued_year,
      'month_seen', to_char(c.decided_at at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM'),
      'verify_url', nullif(c.verify_url, ''),
      'kind', case when coalesce(case when coalesce(p.source, 'original') = 'redacted' then p.redacted_mime end, c.declared_mime) = 'application/pdf' then 'pdf' else 'image' end))
  from (select 1) one left join private.mcy_teacher_certificate_public p on p.certificate_id = c.id
$$;

create function private.mcy_certificate_public_items(p_teacher_id uuid) returns jsonb language sql stable set search_path = '' as $$
  select coalesce((select jsonb_agg(private.mcy_certificate_public_json(c) order by c.created_at desc)
    from private.mcy_teacher_certificates c where c.teacher_id = p_teacher_id and c.status not in ('uploading', 'deleted')), '[]'::jsonb)
$$;

revoke all on function private.mcy_teacher_certificate_public_guard(), private.mcy_teacher_certificate_public_files_guard(),
  private.mcy_certificate_public_retire(uuid), private.mcy_teacher_certificate_public_follow(), private.mcy_certificate_public_status_follow(),
  private.mcy_teacher_certificate_public_queue_file(), private.mcy_teacher_certificate_public_files_queue_file(),
  private.mcy_certificate_public_shown(uuid), private.mcy_certificate_public_state(uuid),
  private.mcy_certificate_public_json(private.mcy_teacher_certificates), private.mcy_certificate_public_items(uuid)
  from public, anon, authenticated, service_role;

-- 5. The snapshot's teacher page gains the certificates (the slice B4 function, nothing else changed).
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
      where c.teacher_id = p_teacher_id and c.status = 'accepted') end,
    -- Certificates the teacher ticked, the Owner accepted and did not block, with a confirmed live public copy. At most 5.
    'certificates', coalesce((select jsonb_agg(jsonb_build_object('title', x.title, 'issuer', x.issuer, 'year', x.issued_year,
        'month_seen', to_char(x.decided_at at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM'), 'file', x.public_path,
        'kind', case when x.mime = 'application/pdf' then 'pdf' else 'image' end)
        || case when x.verify_url <> '' then jsonb_build_object('verify_url', x.verify_url) else '{}'::jsonb end
        order by x.decided_at, x.public_path)
      from (select c.title, c.issuer, c.issued_year, c.decided_at, c.verify_url, f.public_path, f.mime
        from private.mcy_teacher_certificates c
          join private.mcy_teacher_certificate_public_files f on f.certificate_id = c.id and f.retired_at is null and f.published_at is not null
        where c.teacher_id = p_teacher_id and private.mcy_certificate_public_shown(c.id)
        order by c.decided_at, f.public_path limit 5) x), '[]'::jsonb))
  from private.mcy_teacher_profile_versions v
  where v.teacher_id = p_teacher_id and v.decision = 'approved'
  order by v.seq desc limit 1
$$;
revoke all on function private.mcy_teacher_public_json(uuid) from public, anon, authenticated, service_role;

-- 6. Teacher RPCs (only an active teacher, only their own certificates).
create function public.mcy_teacher_certificate_public_read(p_actor_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'teacher' then raise exception using errcode = '42501', message = 'active_teacher_required'; end if;
  return jsonb_build_object('items', private.mcy_certificate_public_items(p_actor_id));
end $$;

-- Ticks or unticks "show on my teacher page" for one certificate, with the version of the consent wording. Repeating it changes nothing.
-- snapshot_changed tells the Edge function whether learners' file must be rebuilt now (a copy left) or later (after the copy is confirmed).
create function public.mcy_teacher_certificate_public_set(p_actor_id uuid, p_certificate_id uuid, p_show boolean, p_source text, p_consent_version text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c private.mcy_teacher_certificates%rowtype; p private.mcy_teacher_certificate_public%rowtype; had boolean; before_shown boolean; changed boolean := false; chosen text;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'teacher' then raise exception using errcode = '42501', message = 'active_teacher_required'; end if;
  if p_show is null or (p_show and (p_source is null or p_source not in ('original', 'redacted'))) then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  if p_show and p_consent_version is distinct from 'teacher-certificate-public-2026-12-02' then
    raise exception using errcode = '22023', message = 'consent_required';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('mcy-teacher-certificates:' || p_actor_id::text, 0));
  select * into c from private.mcy_teacher_certificates where id = p_certificate_id and teacher_id = p_actor_id for update;
  if not found or c.status = 'uploading' then raise exception using errcode = '22023', message = 'certificate_not_found'; end if;
  if p_show and c.status not in ('pending', 'accepted') then raise exception using errcode = 'PT409', message = 'certificate_conflict'; end if;
  select * into p from private.mcy_teacher_certificate_public where certificate_id = c.id for update;
  had := found;
  if p_show and p_source = 'redacted' and (not had or not p.redacted_ready) then
    raise exception using errcode = '22023', message = 'redacted_file_required';
  end if;
  before_shown := private.mcy_certificate_public_shown(c.id);

  if not p_show then
    if had and p.show then
      update private.mcy_teacher_certificate_public set show = false, updated_at = clock_timestamp() where certificate_id = c.id;
      insert into private.audit_events(actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata)
        values (p_actor_id, 'user', 'teacher.certificate_public.hidden', 'private', 'mcy_teacher_certificate_public', c.id, 'success',
          'Teacher stopped showing a certificate on the teacher page', '{}'::jsonb);
    end if;
  else
    if not had then
      insert into private.mcy_teacher_certificate_public(certificate_id, teacher_id, show, source, consent_version, consented_at)
        values (c.id, p_actor_id, true, p_source, p_consent_version, clock_timestamp());
      changed := true;
    elsif not p.show or p.source <> p_source then
      update private.mcy_teacher_certificate_public set show = true, source = p_source, consent_version = p_consent_version,
        consented_at = clock_timestamp(), updated_at = clock_timestamp() where certificate_id = c.id;
      changed := true;
    end if;
    select * into p from private.mcy_teacher_certificate_public where certificate_id = c.id;
    chosen := case p.source when 'redacted' then p.redacted_path else c.object_path end;
    -- A different file is chosen than the one copied: the old copy leaves; the new one is made by the next plan call.
    if exists (select 1 from private.mcy_teacher_certificate_public_files f where f.certificate_id = c.id and f.retired_at is null and f.from_path <> chosen) then
      perform private.mcy_certificate_public_retire(c.id);
    end if;
    if changed then
      insert into private.audit_events(actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata)
        values (p_actor_id, 'user', 'teacher.certificate_public.shown', 'private', 'mcy_teacher_certificate_public', c.id, 'success',
          'Teacher chose to show a certificate on the teacher page', jsonb_build_object('source', p_source, 'consent_version', p_consent_version));
    end if;
  end if;
  return jsonb_build_object('certificate_id', c.id, 'state', private.mcy_certificate_public_state(c.id),
    'snapshot_changed', before_shown is distinct from private.mcy_certificate_public_shown(c.id));
end $$;

-- Reserves the second file's private path (the copy with personal details covered); the Edge function then asks Storage for a one-time
-- signed upload URL. A file reserved earlier is queued for removal. A public copy made from the file being replaced leaves at once, in
-- this transaction (the covered file may be the one that has to be replaced); the new one goes public only after finish + plan + published.
create function public.mcy_teacher_certificate_redacted_begin(p_actor_id uuid, p_certificate_id uuid, p_mime text, p_size integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c private.mcy_teacher_certificates%rowtype; p private.mcy_teacher_certificate_public%rowtype; had boolean; v_path text; before_shown boolean;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'teacher' then raise exception using errcode = '42501', message = 'active_teacher_required'; end if;
  if p_mime is null or p_mime not in ('image/jpeg', 'image/png', 'application/pdf') or p_size is null or p_size < 1 or p_size > 10485760 then
    raise exception using errcode = '22023', message = 'invalid_certificate';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('mcy-teacher-certificates:' || p_actor_id::text, 0));
  select * into c from private.mcy_teacher_certificates where id = p_certificate_id and teacher_id = p_actor_id for update;
  if not found or c.status = 'uploading' then raise exception using errcode = '22023', message = 'certificate_not_found'; end if;
  if c.status not in ('pending', 'accepted') then raise exception using errcode = 'PT409', message = 'certificate_conflict'; end if;
  if (select count(*) from private.audit_events e where e.actor_id = p_actor_id and e.action = 'teacher.certificate_public.redacted_begun'
      and e.occurred_at > clock_timestamp() - interval '24 hours') >= 10 then
    raise exception using errcode = 'PT429', message = 'certificate_limit_reached';
  end if;
  select * into p from private.mcy_teacher_certificate_public where certificate_id = c.id for update;
  had := found;
  before_shown := private.mcy_certificate_public_shown(c.id);
  v_path := 'certificates/' || p_actor_id::text || '/r-' || gen_random_uuid()::text;
  if had and p.redacted_path is not null then
    insert into private.mcy_storage_cleanup(bucket, path) values ('teacher-private', p.redacted_path) on conflict do nothing;
  end if;
  if had then
    update private.mcy_teacher_certificate_public set redacted_path = v_path, redacted_mime = p_mime, redacted_declared_size = p_size,
      redacted_size = null, redacted_ready = false, updated_at = clock_timestamp() where certificate_id = c.id;
  else
    insert into private.mcy_teacher_certificate_public(certificate_id, teacher_id, redacted_path, redacted_mime, redacted_declared_size)
      values (c.id, p_actor_id, v_path, p_mime, p_size);
  end if;
  -- The live public copy made from the file just replaced leaves now; the queue gets its public name.
  if had and p.redacted_path is not null and exists (
      select 1 from private.mcy_teacher_certificate_public_files f where f.certificate_id = c.id and f.retired_at is null and f.from_path = p.redacted_path) then
    perform private.mcy_certificate_public_retire(c.id);
  end if;
  insert into private.audit_events(actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata)
    values (p_actor_id, 'user', 'teacher.certificate_public.redacted_begun', 'private', 'mcy_teacher_certificate_public', c.id, 'success',
      'Teacher reserved a covered copy of a certificate', '{}'::jsonb);
  return jsonb_build_object('certificate_id', c.id, 'path', v_path,
    'snapshot_changed', before_shown is distinct from private.mcy_certificate_public_shown(c.id));
end $$;

-- Called after the upload with what Storage reports about the file; the covered copy becomes usable (and visible to the Owner).
create function public.mcy_teacher_certificate_redacted_finish(p_actor_id uuid, p_certificate_id uuid, p_size integer, p_mime text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p private.mcy_teacher_certificate_public%rowtype;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'teacher' then raise exception using errcode = '42501', message = 'active_teacher_required'; end if;
  perform pg_advisory_xact_lock(hashtextextended('mcy-teacher-certificates:' || p_actor_id::text, 0));
  select p0.* into p from private.mcy_teacher_certificate_public p0 join private.mcy_teacher_certificates c on c.id = p0.certificate_id
    where p0.certificate_id = p_certificate_id and p0.teacher_id = p_actor_id and c.status in ('pending', 'accepted') and p0.redacted_path is not null for update of p0;
  if not found then raise exception using errcode = '22023', message = 'certificate_not_found'; end if;
  if p.redacted_ready then
    if p.redacted_size = p_size then return jsonb_build_object('certificate_id', p.certificate_id, 'unchanged', true); end if;
    raise exception using errcode = 'PT409', message = 'certificate_conflict';
  end if;
  if p_size is null or p_size < 1 or p_size > 10485760 or p_mime is distinct from p.redacted_mime then
    raise exception using errcode = '22023', message = 'upload_mismatch';
  end if;
  update private.mcy_teacher_certificate_public set redacted_ready = true, redacted_size = p_size, updated_at = clock_timestamp()
    where certificate_id = p.certificate_id;
  return jsonb_build_object('certificate_id', p.certificate_id, 'unchanged', false);
end $$;

-- 7. Owner RPCs.
create function public.mcy_owner_teacher_certificate_public_read(p_actor_id uuid, p_teacher_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  if not private.mcy_teacher_profile_subject(p_teacher_id) then raise exception using errcode = '22023', message = 'teacher_not_found'; end if;
  return jsonb_build_object('teacher_id', p_teacher_id, 'items', private.mcy_certificate_public_items(p_teacher_id));
end $$;

-- "Accepted but not shown publicly": allow = false blocks a certificate from learners' view (a note the teacher sees is required);
-- allow = true lifts the block. The block works before or after the Owner accepts, and retires a live copy at once.
create function public.mcy_owner_teacher_certificate_public_decide(p_actor_id uuid, p_teacher_id uuid, p_certificate_id uuid, p_allow boolean, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c private.mcy_teacher_certificates%rowtype; p private.mcy_teacher_certificate_public%rowtype; note text := btrim(coalesce(p_note, '')); before_shown boolean; had boolean;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  if p_teacher_id is null or p_teacher_id = p_actor_id then raise exception using errcode = '42501', message = 'self_review_not_allowed'; end if;
  if p_allow is null or (not p_allow and (char_length(note) not between 1 and 500 or note ~ '[<>]')) then
    raise exception using errcode = '22023', message = 'invalid_decision';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('mcy-teacher-certificates:' || p_teacher_id::text, 0));
  select * into c from private.mcy_teacher_certificates where id = p_certificate_id and teacher_id = p_teacher_id for update;
  if not found or c.status in ('uploading', 'deleted') then raise exception using errcode = '22023', message = 'certificate_not_found'; end if;
  before_shown := private.mcy_certificate_public_shown(c.id);
  select * into p from private.mcy_teacher_certificate_public where certificate_id = c.id for update;
  had := found;
  if had and p.blocked = not p_allow then
    null;  -- already in that state: repeating changes nothing
  elsif had then
    update private.mcy_teacher_certificate_public set blocked = not p_allow, block_note = case when p_allow then '' else note end,
      blocked_at = case when p_allow then null else clock_timestamp() end, blocked_by = case when p_allow then null else p_actor_id end,
      updated_at = clock_timestamp() where certificate_id = c.id;
  elsif not p_allow then
    insert into private.mcy_teacher_certificate_public(certificate_id, teacher_id, blocked, block_note, blocked_at, blocked_by)
      values (c.id, p_teacher_id, true, note, clock_timestamp(), p_actor_id);
  end if;
  if (had and p.blocked = p_allow) or (not had and not p_allow) then
    insert into private.audit_events(actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata)
      values (p_actor_id, 'user', 'owner.teacher_certificate_public.' || case when p_allow then 'allowed' else 'blocked' end, 'private',
        'mcy_teacher_certificate_public', c.id, 'success', 'Owner decided whether a certificate may be shown on the teacher page',
        jsonb_build_object('teacher_id', p_teacher_id));
  end if;
  return jsonb_build_object('certificate_id', c.id, 'state', private.mcy_certificate_public_state(c.id),
    'snapshot_changed', before_shown is distinct from private.mcy_certificate_public_shown(c.id));
end $$;

-- 8. Both roles: the copy plan, its confirmation, the covered file's private path and the public file removal queue.
-- What to copy next for one certificate: only while it is accepted, ticked, not blocked and the page is shown. The public name is drawn
-- here, once per copy. A teacher plans their own certificates, the Owner any teacher's.
create function public.mcy_certificate_public_plan(p_actor_id uuid, p_certificate_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare kind text := private.mcy_content_review_actor(p_actor_id); c private.mcy_teacher_certificates%rowtype; p private.mcy_teacher_certificate_public%rowtype;
  f private.mcy_teacher_certificate_public_files%rowtype; chosen text; v_mime text; v_name text; st text;
begin
  if kind not in ('owner', 'teacher') then raise exception using errcode = '42501', message = 'certificate_access_required'; end if;
  select * into c from private.mcy_teacher_certificates where id = p_certificate_id;
  if not found or c.status in ('uploading', 'deleted') or (kind = 'teacher' and c.teacher_id <> p_actor_id) then
    raise exception using errcode = '22023', message = 'certificate_not_found';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('mcy-teacher-certificates:' || c.teacher_id::text, 0));
  select * into c from private.mcy_teacher_certificates where id = p_certificate_id for update;
  st := private.mcy_certificate_public_state(c.id);
  if st <> 'copying' then return jsonb_build_object('action', 'none', 'state', st); end if;
  select * into p from private.mcy_teacher_certificate_public where certificate_id = c.id for update;
  if p.source = 'redacted' and not p.redacted_ready then return jsonb_build_object('action', 'none', 'state', 'redacted_missing'); end if;
  chosen := case p.source when 'redacted' then p.redacted_path else c.object_path end;
  v_mime := case p.source when 'redacted' then p.redacted_mime else c.declared_mime end;
  select * into f from private.mcy_teacher_certificate_public_files x where x.certificate_id = c.id and x.retired_at is null for update;
  if found and f.from_path <> chosen then
    perform private.mcy_certificate_public_retire(c.id);
    f := null;
  end if;
  if f.public_path is null then
    v_name := replace(gen_random_uuid()::text, '-', '') || case v_mime when 'image/jpeg' then '.jpg' when 'image/png' then '.png' else '.pdf' end;
    insert into private.mcy_teacher_certificate_public_files(public_path, certificate_id, teacher_id, mime, source, from_path)
      values (v_name, c.id, c.teacher_id, v_mime, p.source, chosen) returning * into f;
  end if;
  return jsonb_build_object('action', 'copy', 'state', 'copying', 'from_path', f.from_path, 'public_path', f.public_path, 'mime', f.mime,
    'kind', case when f.mime = 'application/pdf' then 'pdf' else 'image' end);
end $$;

-- The Edge function copied the file to its public name: the snapshot may now name it. Repeating the call changes nothing.
-- A copy retired in the meantime (untick, block, revoke, delete) is refused with PT409 and the Edge function removes the file it made.
create function public.mcy_certificate_public_published(p_actor_id uuid, p_certificate_id uuid, p_public_path text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare kind text := private.mcy_content_review_actor(p_actor_id); c private.mcy_teacher_certificates%rowtype; f private.mcy_teacher_certificate_public_files%rowtype;
begin
  if kind not in ('owner', 'teacher') then raise exception using errcode = '42501', message = 'certificate_access_required'; end if;
  select * into c from private.mcy_teacher_certificates where id = p_certificate_id;
  if not found or (kind = 'teacher' and c.teacher_id <> p_actor_id) then raise exception using errcode = '22023', message = 'certificate_not_found'; end if;
  perform pg_advisory_xact_lock(hashtextextended('mcy-teacher-certificates:' || c.teacher_id::text, 0));
  select * into f from private.mcy_teacher_certificate_public_files x where x.public_path = p_public_path and x.certificate_id = c.id for update;
  if not found or f.retired_at is not null then raise exception using errcode = 'PT409', message = 'certificate_conflict'; end if;
  if f.published_at is null then
    update private.mcy_teacher_certificate_public_files set published_at = clock_timestamp() where public_path = f.public_path;
    insert into private.audit_events(actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata)
      values (p_actor_id, 'user', 'certificate.public.published', 'private', 'mcy_teacher_certificate_public_files', c.id, 'success',
        'Certificate copied to its public name', jsonb_build_object('source', f.source));
  end if;
  return jsonb_build_object('certificate_id', c.id, 'state', private.mcy_certificate_public_state(c.id),
    'snapshot_changed', private.mcy_certificate_public_shown(c.id));
end $$;

-- The private path of the covered file the actor may open: the Owner (any teacher's, audited) or the teacher (their own).
create function public.mcy_certificate_public_redacted_open(p_actor_id uuid, p_certificate_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare kind text := private.mcy_content_review_actor(p_actor_id); p private.mcy_teacher_certificate_public%rowtype; c private.mcy_teacher_certificates%rowtype;
begin
  if kind not in ('owner', 'teacher') then raise exception using errcode = '42501', message = 'certificate_access_required'; end if;
  select * into c from private.mcy_teacher_certificates where id = p_certificate_id;
  select * into p from private.mcy_teacher_certificate_public where certificate_id = p_certificate_id;
  if c.id is null or p.certificate_id is null or not p.redacted_ready or c.status in ('uploading', 'deleted') or (kind = 'teacher' and c.teacher_id <> p_actor_id) then
    raise exception using errcode = '22023', message = 'certificate_not_found';
  end if;
  if kind = 'owner' then
    insert into private.audit_events(actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata)
      values (p_actor_id, 'user', 'owner.teacher_certificate_redacted.viewed', 'private', 'mcy_teacher_certificate_public', c.id, 'success',
        'Owner opened a covered certificate file', '{}'::jsonb);
  end if;
  return jsonb_build_object('certificate_id', c.id, 'path', p.redacted_path, 'mime', p.redacted_mime);
end $$;

-- Public file removal queue: the Owner claims any queued public copy, a teacher only their own. The Edge function removes the files,
-- then confirms. (Covered private files wait in the existing teacher-private queue.)
create function public.mcy_certificate_public_cleanup_claim(p_actor_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare kind text := private.mcy_content_review_actor(p_actor_id);
begin
  if kind not in ('owner', 'teacher') then raise exception using errcode = '42501', message = 'certificate_access_required'; end if;
  return jsonb_build_object('paths', coalesce((select jsonb_agg(q.path order by q.queued_at)
    from (select s.path, s.queued_at from private.mcy_storage_cleanup s
      where s.bucket = 'teacher-certificates-public'
        and (kind = 'owner' or exists (select 1 from private.mcy_teacher_certificate_public_files f where f.public_path = s.path and f.teacher_id = p_actor_id))
      order by s.queued_at limit 20) q), '[]'::jsonb));
end $$;

create function public.mcy_certificate_public_cleanup_done(p_actor_id uuid, p_paths text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare kind text := private.mcy_content_review_actor(p_actor_id); n integer;
begin
  if kind not in ('owner', 'teacher') then raise exception using errcode = '42501', message = 'certificate_access_required'; end if;
  if p_paths is null or pg_catalog.cardinality(p_paths) > 20 then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  with d as (
    delete from private.mcy_storage_cleanup s where s.bucket = 'teacher-certificates-public' and s.path = any (p_paths)
      and (kind = 'owner' or exists (select 1 from private.mcy_teacher_certificate_public_files f where f.public_path = s.path and f.teacher_id = p_actor_id))
    returning s.path),
  m as (
    update private.mcy_teacher_certificate_public_files f set removed_at = clock_timestamp()
    from d where f.public_path = d.path and f.retired_at is not null and f.removed_at is null returning 1)
  select count(*) into n from d;
  return jsonb_build_object('removed', n);
end $$;

revoke all on function public.mcy_teacher_certificate_public_read(uuid),
  public.mcy_teacher_certificate_public_set(uuid, uuid, boolean, text, text),
  public.mcy_teacher_certificate_redacted_begin(uuid, uuid, text, integer),
  public.mcy_teacher_certificate_redacted_finish(uuid, uuid, integer, text),
  public.mcy_owner_teacher_certificate_public_read(uuid, uuid),
  public.mcy_owner_teacher_certificate_public_decide(uuid, uuid, uuid, boolean, text),
  public.mcy_certificate_public_plan(uuid, uuid), public.mcy_certificate_public_published(uuid, uuid, text),
  public.mcy_certificate_public_redacted_open(uuid, uuid), public.mcy_certificate_public_cleanup_claim(uuid),
  public.mcy_certificate_public_cleanup_done(uuid, text[])
  from public, anon, authenticated;
grant execute on function public.mcy_teacher_certificate_public_read(uuid),
  public.mcy_teacher_certificate_public_set(uuid, uuid, boolean, text, text),
  public.mcy_teacher_certificate_redacted_begin(uuid, uuid, text, integer),
  public.mcy_teacher_certificate_redacted_finish(uuid, uuid, integer, text),
  public.mcy_owner_teacher_certificate_public_read(uuid, uuid),
  public.mcy_owner_teacher_certificate_public_decide(uuid, uuid, uuid, boolean, text),
  public.mcy_certificate_public_plan(uuid, uuid), public.mcy_certificate_public_published(uuid, uuid, text),
  public.mcy_certificate_public_redacted_open(uuid, uuid), public.mcy_certificate_public_cleanup_claim(uuid),
  public.mcy_certificate_public_cleanup_done(uuid, text[])
  to service_role;
