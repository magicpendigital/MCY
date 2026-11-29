-- Wave B, slice B1 (Owner 29/11, plan plans/active/2026-11-29-teacher-profile-wave-b.md): the teacher's public profile.
--  * A teacher writes a draft of their own profile and submits it; every submission is an immutable version.
--  * The Owner reads the submitted versions, approves or asks for changes (with a note the teacher sees). The latest approved
--    version is the one shown; approving also sets public.teachers.public_name to the approved display name (the byline).
--  * The Owner keeps an internal note and "why MCY invited this teacher" per teacher. Nothing here is published: the learner
--    snapshot only gains teacher pages in slice B3.
-- Expand-only. New tables live in private with RLS on and every privilege revoked; the RPCs are security definer with an empty
-- search_path, EXECUTE for service_role only, and re-check the actor inside. Business conflicts use PT409, quotas PT429.

-- 1. Tables.
create table private.mcy_teacher_profile_drafts (
  teacher_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null,
  revision integer not null check (revision >= 1),
  updated_at timestamptz not null default now()
);

create table private.mcy_teacher_profile_versions (
  teacher_id uuid not null references auth.users(id) on delete cascade,
  seq integer not null check (seq >= 1),
  payload jsonb not null,
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  submitted_at timestamptz not null default now(),
  decision text not null default 'pending' check (decision in ('pending', 'approved', 'changes_requested', 'superseded')),
  decided_at timestamptz,
  decided_by uuid,
  owner_note text check (owner_note is null or char_length(owner_note) between 1 and 1000),
  primary key (teacher_id, seq)
);
create index mcy_teacher_profile_versions_time on private.mcy_teacher_profile_versions(teacher_id, submitted_at desc);

create table private.mcy_teacher_profile_internal (
  teacher_id uuid primary key references auth.users(id) on delete cascade,
  owner_note text not null default '' check (char_length(owner_note) <= 2000),
  invite_reason text not null default '' check (char_length(invite_reason) <= 500),
  revision integer not null check (revision >= 1),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table private.mcy_teacher_profile_drafts enable row level security;
alter table private.mcy_teacher_profile_versions enable row level security;
alter table private.mcy_teacher_profile_internal enable row level security;
revoke all on private.mcy_teacher_profile_drafts, private.mcy_teacher_profile_versions, private.mcy_teacher_profile_internal
  from public, anon, authenticated, service_role;

-- A submitted version never changes. The only update is the one decision: pending -> approved | changes_requested | superseded,
-- recorded with its time (and, for an Owner decision, who and an optional note). Rows go away only with the account (cascade).
create function private.mcy_teacher_profile_versions_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.teacher_id is distinct from old.teacher_id or new.seq is distinct from old.seq or new.payload is distinct from old.payload
    or new.content_hash is distinct from old.content_hash or new.submitted_at is distinct from old.submitted_at
    or old.decision <> 'pending' or new.decision = 'pending' or new.decided_at is null then
    raise exception using errcode = '42501', message = 'profile_versions_are_immutable';
  end if;
  return new;
end $$;
create trigger mcy_teacher_profile_versions_guard before update on private.mcy_teacher_profile_versions
  for each row execute function private.mcy_teacher_profile_versions_guard();

-- 2. Validation. The Edge layer normalises the payload; this is the last line and rejects anything outside the contract
-- (supabase/functions/_shared/teacherProfileContract.ts). Every key is always present so the hash is stable.
create function private.mcy_teacher_profile_text_ok(p jsonb, p_key text, p_max integer, p_required boolean) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(p -> p_key) = 'string'
    and char_length(p ->> p_key) <= p_max
    and (p ->> p_key) = btrim(p ->> p_key)
    and (p ->> p_key) !~ '[<>]'
    and (p ->> p_key) !~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]'
    and (not p_required or char_length(p ->> p_key) >= 1)
$$;

create function private.mcy_teacher_profile_valid(p jsonb, p_submit boolean) returns boolean
language plpgsql immutable set search_path = '' as $$
declare keys text[] := array['displayName','tagline','story','style','suitedFor','cautions','yearsTeaching','languages','expertise','introVideoId','socialLinks'];
begin
  if p is null or jsonb_typeof(p) <> 'object' or pg_column_size(p) > 12000 then return false; end if;
  if (select count(*) from jsonb_object_keys(p)) <> array_length(keys, 1)
    or exists (select 1 from jsonb_object_keys(p) k where k <> all (keys)) then return false; end if;
  if not (private.mcy_teacher_profile_text_ok(p, 'displayName', 80, p_submit)
    and private.mcy_teacher_profile_text_ok(p, 'tagline', 120, p_submit)
    and private.mcy_teacher_profile_text_ok(p, 'story', 1200, false)
    and private.mcy_teacher_profile_text_ok(p, 'style', 500, false)
    and private.mcy_teacher_profile_text_ok(p, 'suitedFor', 500, false)
    and private.mcy_teacher_profile_text_ok(p, 'cautions', 500, false)) then return false; end if;
  if (p -> 'displayName' #>> '{}') ~ '\n' or (p ->> 'tagline') ~ '\n' then return false; end if;
  if not (jsonb_typeof(p -> 'yearsTeaching') = 'null'
    or (jsonb_typeof(p -> 'yearsTeaching') = 'number' and (p ->> 'yearsTeaching') ~ '^[0-9]{1,2}$' and (p ->> 'yearsTeaching')::integer <= 60)) then
    return false;
  end if;
  if jsonb_typeof(p -> 'languages') <> 'array' or jsonb_array_length(p -> 'languages') > 2
    or exists (select 1 from jsonb_array_elements(p -> 'languages') e where jsonb_typeof(e) <> 'string' or (e #>> '{}') not in ('vi', 'en'))
    or (select count(distinct e #>> '{}') from jsonb_array_elements(p -> 'languages') e) <> jsonb_array_length(p -> 'languages') then
    return false;
  end if;
  if jsonb_typeof(p -> 'expertise') <> 'array' or jsonb_array_length(p -> 'expertise') > 6
    or exists (select 1 from jsonb_array_elements(p -> 'expertise') e where jsonb_typeof(e) <> 'string'
      or (e #>> '{}') not in ('hatha', 'gentle', 'yin', 'desk', 'breath', 'short_meditation'))
    or (select count(distinct e #>> '{}') from jsonb_array_elements(p -> 'expertise') e) <> jsonb_array_length(p -> 'expertise') then
    return false;
  end if;
  if not (jsonb_typeof(p -> 'introVideoId') = 'null'
    or (jsonb_typeof(p -> 'introVideoId') = 'string' and (p ->> 'introVideoId') ~ '^[A-Za-z0-9_-]{11}$')) then
    return false;
  end if;
  if jsonb_typeof(p -> 'socialLinks') <> 'array' or jsonb_array_length(p -> 'socialLinks') > 3
    or exists (select 1 from jsonb_array_elements(p -> 'socialLinks') e where jsonb_typeof(e) <> 'string'
      or char_length(e #>> '{}') > 200 or (e #>> '{}') !~ '^https://[A-Za-z0-9.-]+\.[A-Za-z]{2,}(/[^[:space:]<>"]*)?$') then
    return false;
  end if;
  if p_submit and jsonb_array_length(p -> 'languages') < 1 then return false; end if;
  return true;
end $$;

create function private.mcy_teacher_profile_hash(p jsonb) returns text language sql immutable set search_path = '' as $$
  select pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p::text, 'UTF8')), 'hex')
$$;

-- The teacher whose profile the Owner reads or decides: someone who holds (or held) a global teacher role or a teacher profile.
create function private.mcy_teacher_profile_subject(p_teacher_id uuid) returns boolean language sql stable set search_path = '' as $$
  select p_teacher_id is not null and (
    exists (select 1 from private.role_assignments a where a.user_id = p_teacher_id and a.role = 'teacher' and a.scope_type = 'global')
    or exists (select 1 from public.teachers t where t.user_id = p_teacher_id))
$$;

create function private.mcy_teacher_profile_version_json(v private.mcy_teacher_profile_versions, p_with_payload boolean)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('seq', v.seq, 'decision', v.decision, 'submitted_at', v.submitted_at, 'decided_at', v.decided_at,
    'owner_note', v.owner_note, 'content_hash', v.content_hash)
    || case when p_with_payload then jsonb_build_object('payload', v.payload) else '{}'::jsonb end
$$;

revoke all on function private.mcy_teacher_profile_versions_guard(), private.mcy_teacher_profile_text_ok(jsonb, text, integer, boolean),
  private.mcy_teacher_profile_valid(jsonb, boolean), private.mcy_teacher_profile_hash(jsonb), private.mcy_teacher_profile_subject(uuid),
  private.mcy_teacher_profile_version_json(private.mcy_teacher_profile_versions, boolean)
  from public, anon, authenticated, service_role;

-- 3. Teacher RPCs (only an active teacher, only their own profile).
create function public.mcy_teacher_profile_read(p_actor_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d private.mcy_teacher_profile_drafts%rowtype; shown private.mcy_teacher_profile_versions%rowtype;
  pend private.mcy_teacher_profile_versions%rowtype;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'teacher' then raise exception using errcode = '42501', message = 'active_teacher_required'; end if;
  select * into d from private.mcy_teacher_profile_drafts where teacher_id = p_actor_id;
  select * into shown from private.mcy_teacher_profile_versions where teacher_id = p_actor_id and decision = 'approved' order by seq desc limit 1;
  select * into pend from private.mcy_teacher_profile_versions where teacher_id = p_actor_id and decision = 'pending' order by seq desc limit 1;
  return jsonb_build_object(
    'public_name', (select t.public_name from public.teachers t where t.user_id = p_actor_id),
    'draft', case when d.teacher_id is null then null else jsonb_build_object('payload', d.payload, 'revision', d.revision, 'updated_at', d.updated_at) end,
    'shown', case when shown.teacher_id is null then null else private.mcy_teacher_profile_version_json(shown, true) end,
    'pending', case when pend.teacher_id is null then null else private.mcy_teacher_profile_version_json(pend, true) end,
    'versions', coalesce((select jsonb_agg(q.j order by q.s desc)
      from (select x.seq as s, private.mcy_teacher_profile_version_json(x, false) as j from private.mcy_teacher_profile_versions x
        where x.teacher_id = p_actor_id order by x.seq desc limit 10) q), '[]'::jsonb));
end $$;

create function public.mcy_teacher_profile_save(p_actor_id uuid, p_payload jsonb, p_expected_revision integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d private.mcy_teacher_profile_drafts%rowtype;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'teacher' then raise exception using errcode = '42501', message = 'active_teacher_required'; end if;
  if p_expected_revision is null or p_expected_revision < 0 or not private.mcy_teacher_profile_valid(p_payload, false) then
    raise exception using errcode = '22023', message = 'invalid_profile';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('mcy-teacher-profile:' || p_actor_id::text, 0));
  select * into d from private.mcy_teacher_profile_drafts where teacher_id = p_actor_id for update;
  if coalesce(d.revision, 0) <> p_expected_revision then raise exception using errcode = 'PT409', message = 'profile_conflict'; end if;
  insert into private.mcy_teacher_profile_drafts(teacher_id, payload, revision, updated_at)
    values (p_actor_id, p_payload, p_expected_revision + 1, clock_timestamp())
    on conflict (teacher_id) do update set payload = excluded.payload, revision = excluded.revision, updated_at = excluded.updated_at;
  return jsonb_build_object('revision', p_expected_revision + 1, 'updated_at', clock_timestamp());
end $$;

create function public.mcy_teacher_profile_submit(p_actor_id uuid, p_expected_revision integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d private.mcy_teacher_profile_drafts%rowtype; shown private.mcy_teacher_profile_versions%rowtype;
  pend private.mcy_teacher_profile_versions%rowtype; h text; next_seq integer;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'teacher' then raise exception using errcode = '42501', message = 'active_teacher_required'; end if;
  if p_expected_revision is null or p_expected_revision < 1 then raise exception using errcode = '22023', message = 'invalid_profile'; end if;
  perform pg_advisory_xact_lock(hashtextextended('mcy-teacher-profile:' || p_actor_id::text, 0));
  select * into d from private.mcy_teacher_profile_drafts where teacher_id = p_actor_id for update;
  if not found or d.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'profile_conflict'; end if;
  if not private.mcy_teacher_profile_valid(d.payload, true) then raise exception using errcode = '22023', message = 'profile_incomplete'; end if;
  h := private.mcy_teacher_profile_hash(d.payload);
  select * into pend from private.mcy_teacher_profile_versions where teacher_id = p_actor_id and decision = 'pending' order by seq desc limit 1;
  -- Repeating the same submission returns the version already waiting (a retried request after a lost response).
  if pend.teacher_id is not null and pend.content_hash = h then
    return jsonb_build_object('seq', pend.seq, 'content_hash', h, 'unchanged', true);
  end if;
  select * into shown from private.mcy_teacher_profile_versions where teacher_id = p_actor_id and decision = 'approved' order by seq desc limit 1;
  if shown.teacher_id is not null and shown.content_hash = h and pend.teacher_id is null then
    raise exception using errcode = '22023', message = 'profile_unchanged';
  end if;
  if (select count(*) from private.mcy_teacher_profile_versions where teacher_id = p_actor_id and submitted_at > clock_timestamp() - interval '24 hours') >= 10 then
    raise exception using errcode = 'PT429', message = 'profile_limit_reached';
  end if;
  update private.mcy_teacher_profile_versions set decision = 'superseded', decided_at = clock_timestamp()
    where teacher_id = p_actor_id and decision = 'pending';
  -- Going back to exactly the shown version withdraws the waiting one; nothing new is queued for the Owner.
  if shown.teacher_id is not null and shown.content_hash = h then
    insert into private.audit_events(actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata)
      values (p_actor_id, 'user', 'teacher.profile.withdrawn', 'private', 'mcy_teacher_profile_versions', p_actor_id, 'success',
        'Teacher went back to the shown profile', jsonb_build_object('withdrawn_seq', pend.seq));
    return jsonb_build_object('seq', shown.seq, 'content_hash', h, 'unchanged', true, 'withdrawn', true);
  end if;
  select coalesce(max(seq), 0) + 1 into next_seq from private.mcy_teacher_profile_versions where teacher_id = p_actor_id;
  insert into private.mcy_teacher_profile_versions(teacher_id, seq, payload, content_hash, submitted_at)
    values (p_actor_id, next_seq, d.payload, h, clock_timestamp());
  insert into private.audit_events(actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata)
    values (p_actor_id, 'user', 'teacher.profile.submitted', 'private', 'mcy_teacher_profile_versions', p_actor_id, 'success',
      'Teacher submitted a profile version', jsonb_build_object('seq', next_seq, 'content_hash', h));
  return jsonb_build_object('seq', next_seq, 'content_hash', h, 'unchanged', false);
end $$;

-- 4. Owner RPCs.
create function public.mcy_owner_teacher_profile_read(p_actor_id uuid, p_teacher_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare shown private.mcy_teacher_profile_versions%rowtype; pend private.mcy_teacher_profile_versions%rowtype;
  i private.mcy_teacher_profile_internal%rowtype;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  if not private.mcy_teacher_profile_subject(p_teacher_id) then raise exception using errcode = '22023', message = 'teacher_not_found'; end if;
  select * into shown from private.mcy_teacher_profile_versions where teacher_id = p_teacher_id and decision = 'approved' order by seq desc limit 1;
  select * into pend from private.mcy_teacher_profile_versions where teacher_id = p_teacher_id and decision = 'pending' order by seq desc limit 1;
  select * into i from private.mcy_teacher_profile_internal where teacher_id = p_teacher_id;
  return jsonb_build_object(
    'teacher_id', p_teacher_id,
    'public_name', (select t.public_name from public.teachers t where t.user_id = p_teacher_id),
    'shown', case when shown.teacher_id is null then null else private.mcy_teacher_profile_version_json(shown, true) end,
    'pending', case when pend.teacher_id is null then null else private.mcy_teacher_profile_version_json(pend, true) end,
    'versions', coalesce((select jsonb_agg(q.j order by q.s desc)
      from (select x.seq as s, private.mcy_teacher_profile_version_json(x, false) as j from private.mcy_teacher_profile_versions x
        where x.teacher_id = p_teacher_id order by x.seq desc limit 20) q), '[]'::jsonb),
    'internal', jsonb_build_object('owner_note', coalesce(i.owner_note, ''), 'invite_reason', coalesce(i.invite_reason, ''),
      'revision', coalesce(i.revision, 0), 'updated_at', i.updated_at));
end $$;

-- Which teachers have a version waiting for the Owner (for the roster badge). No profile text.
create function public.mcy_owner_teacher_profiles_pending(p_actor_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  return jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object('teacher_id', v.teacher_id, 'seq', v.seq, 'submitted_at', v.submitted_at)
      order by v.submitted_at)
    from (select distinct on (x.teacher_id) x.teacher_id, x.seq, x.submitted_at from private.mcy_teacher_profile_versions x
      where x.decision = 'pending' order by x.teacher_id, x.seq desc limit 200) v), '[]'::jsonb));
end $$;

create function public.mcy_owner_teacher_profile_decide(p_actor_id uuid, p_teacher_id uuid, p_seq integer, p_decision text, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v private.mcy_teacher_profile_versions%rowtype; note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  if p_teacher_id is null or p_teacher_id = p_actor_id then raise exception using errcode = '42501', message = 'self_review_not_allowed'; end if;
  if p_seq is null or p_seq < 1 or p_decision is null or p_decision not in ('approved', 'changes_requested')
    or (note is not null and char_length(note) > 1000) or (p_decision = 'changes_requested' and note is null) then
    raise exception using errcode = '22023', message = 'invalid_decision';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('mcy-teacher-profile:' || p_teacher_id::text, 0));
  if not private.mcy_teacher_profile_subject(p_teacher_id) then raise exception using errcode = '22023', message = 'teacher_not_found'; end if;
  select * into v from private.mcy_teacher_profile_versions where teacher_id = p_teacher_id and seq = p_seq for update;
  if not found or v.decision <> 'pending'
    or v.seq <> (select max(x.seq) from private.mcy_teacher_profile_versions x where x.teacher_id = p_teacher_id) then
    raise exception using errcode = 'PT409', message = 'profile_conflict';
  end if;
  if p_decision = 'approved' and not private.mcy_teacher_profile_valid(v.payload, true) then
    raise exception using errcode = '22023', message = 'profile_incomplete';
  end if;
  update private.mcy_teacher_profile_versions set decision = p_decision, decided_at = clock_timestamp(), decided_by = p_actor_id, owner_note = note
    where teacher_id = p_teacher_id and seq = p_seq;
  if p_decision = 'approved' then
    update public.teachers set public_name = v.payload ->> 'displayName', updated_at = clock_timestamp() where user_id = p_teacher_id;
  end if;
  insert into private.audit_events(actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata)
    values (p_actor_id, 'user', 'owner.teacher_profile.' || p_decision, 'private', 'mcy_teacher_profile_versions', p_teacher_id, 'success',
      'Owner decided a teacher profile version', jsonb_build_object('seq', p_seq, 'content_hash', v.content_hash));
  return jsonb_build_object('teacher_id', p_teacher_id, 'seq', p_seq, 'decision', p_decision);
end $$;

create function public.mcy_owner_teacher_internal_save(p_actor_id uuid, p_teacher_id uuid, p_owner_note text, p_invite_reason text, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare cur integer; n text := btrim(coalesce(p_owner_note, '')); r text := btrim(coalesce(p_invite_reason, ''));
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  if p_teacher_id is null or p_owner_note is null or p_invite_reason is null or char_length(n) > 2000 or char_length(r) > 500
    or r ~ '[<>]' or p_expected_revision is null or p_expected_revision < 0 then
    raise exception using errcode = '22023', message = 'invalid_note';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('mcy-teacher-profile:' || p_teacher_id::text, 0));
  if not private.mcy_teacher_profile_subject(p_teacher_id) then raise exception using errcode = '22023', message = 'teacher_not_found'; end if;
  select revision into cur from private.mcy_teacher_profile_internal where teacher_id = p_teacher_id for update;
  if coalesce(cur, 0) <> p_expected_revision then raise exception using errcode = 'PT409', message = 'profile_conflict'; end if;
  insert into private.mcy_teacher_profile_internal(teacher_id, owner_note, invite_reason, revision, updated_at, updated_by)
    values (p_teacher_id, n, r, p_expected_revision + 1, clock_timestamp(), p_actor_id)
    on conflict (teacher_id) do update set owner_note = excluded.owner_note, invite_reason = excluded.invite_reason,
      revision = excluded.revision, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
  insert into private.audit_events(actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata)
    values (p_actor_id, 'user', 'owner.teacher_internal.saved', 'private', 'mcy_teacher_profile_internal', p_teacher_id, 'success',
      'Owner saved internal teacher notes', jsonb_build_object('revision', p_expected_revision + 1));
  return jsonb_build_object('teacher_id', p_teacher_id, 'revision', p_expected_revision + 1);
end $$;

revoke all on function public.mcy_teacher_profile_read(uuid), public.mcy_teacher_profile_save(uuid, jsonb, integer),
  public.mcy_teacher_profile_submit(uuid, integer), public.mcy_owner_teacher_profile_read(uuid, uuid),
  public.mcy_owner_teacher_profiles_pending(uuid), public.mcy_owner_teacher_profile_decide(uuid, uuid, integer, text, text),
  public.mcy_owner_teacher_internal_save(uuid, uuid, text, text, integer)
  from public, anon, authenticated;
grant execute on function public.mcy_teacher_profile_read(uuid), public.mcy_teacher_profile_save(uuid, jsonb, integer),
  public.mcy_teacher_profile_submit(uuid, integer), public.mcy_owner_teacher_profile_read(uuid, uuid),
  public.mcy_owner_teacher_profiles_pending(uuid), public.mcy_owner_teacher_profile_decide(uuid, uuid, integer, text, text),
  public.mcy_owner_teacher_internal_save(uuid, uuid, text, text, integer)
  to service_role;
