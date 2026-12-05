-- LOCAL DRAFT, NOT APPLIED to any cloud project. Applying it needs the Owner's request in that task (skill mcy-supabase-rollout);
-- the file is then renamed to the remote version. Never `supabase db push`.
-- Plan: plans/active/2026-12-05-ai-s7-layer2.md (R3), step S7 of plans/active/2026-12-05-ai-provider-gateway.md.
-- Rehearsal: tests/ai-layer2-catalog-rehearsal.cjs (PGlite).
--
-- Layer 2 of the assistant may only choose an id the Owner approved for it ("cho AI chọn"). This file adds that catalog and nothing
-- else; it changes no existing object and seeds NO row (an empty catalog means layer 2 does not run, the app keeps layer 1).
--  * private.mcy_ai_layer2_catalog: one row per (kind, item, content version). kind 'video_lesson' binds to the exact reviewed
--    version (content hash) of a lesson in the content store, so a new version of the lesson starts OFF; kind 'chut_sequence' binds
--    to the version the Edge computes from the Chút sequence list (src/chut/sequences.ts), so a changed sequence starts OFF too.
--    meta holds only enum labels the Owner declares for ranking (locale, duration, pace, guidance, floor, energy, intents, regions);
--    no free text ever reaches the model. Turning an entry off keeps its last labels for the audit trail.
--  * private.mcy_ai_layer2_events: audit of every change (who, what, when). It is kept intact by privileges, not by a trigger: no
--    API role holds any privilege on it and the only writer, mcy_ai_layer2_set, only inserts. There is deliberately no
--    update/delete guard trigger, because actor_id references auth.users ON DELETE SET NULL, so deleting an account must be able
--    to clear the actor on its events (a guard like ai_budget_ledger's would block account deletion). A database owner can still
--    change rows; this is an operational log, not tamper-proof evidence.
--  * public.mcy_ai_layer2_set / public.mcy_ai_layer2_list: Owner-only (identity re-checked after the lock), 100 changes per 24 h
--    (PT429). A lesson can be turned on only when that version is Owner-approved in Duyệt nội dung (22023 content_not_approved).
--    The list is bounded (500 rows, `truncated`) and marks a Chút row effective only at the current sequence version.
--  * public.mcy_ai_layer2_catalog(p_chut_versions): the server-side read for the Edge (service_role only). The Edge passes the
--    current version of each Chút sequence; only that version's row counts (so after a code rollback the matching older row is
--    used, never the newest stale one). Eligible lessons appear only while that version is approved AND shown to learners
--    (private.mcy_content_effective); at most 50 entries.
-- Every function: security definer, search_path '', EXECUTE for service_role only. Conflicts would use PT409; nothing here raises
-- 40001/40P01 (INC-002). Expand-only.

create table private.mcy_ai_layer2_catalog (
  kind text not null check (kind in ('video_lesson', 'chut_sequence')),
  item_id text not null check (item_id ~ '^[a-z0-9_-]{1,80}$'),
  content_version text not null check (content_version ~ '^[a-f0-9]{64}$'),
  ai_eligible boolean not null default false,
  meta jsonb check (meta is null or jsonb_typeof(meta) = 'object'),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (kind, item_id, content_version),
  check (not ai_eligible or meta is not null)
);
create table private.mcy_ai_layer2_events (
  id bigint generated always as identity primary key,
  kind text not null,
  item_id text not null,
  content_version text not null,
  ai_eligible boolean not null,
  meta jsonb,
  actor_id uuid references auth.users(id) on delete set null,
  occurred_at timestamptz not null default now()
);
create index mcy_ai_layer2_events_actor_time on private.mcy_ai_layer2_events(actor_id, occurred_at desc);
alter table private.mcy_ai_layer2_catalog enable row level security;
alter table private.mcy_ai_layer2_events enable row level security;
revoke all on private.mcy_ai_layer2_catalog, private.mcy_ai_layer2_events from public, anon, authenticated, service_role;
revoke all on sequence private.mcy_ai_layer2_events_id_seq from public, anon, authenticated, service_role;

-- Exactly the enum labels the practice contract knows; anything else (extra keys, free text, wrong types) is refused.
create function private.mcy_ai_layer2_meta_valid(p_meta jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare k text; n integer;
begin
  if p_meta is null or pg_catalog.jsonb_typeof(p_meta) <> 'object' then return false; end if;
  select pg_catalog.count(*) into n from pg_catalog.jsonb_object_keys(p_meta);
  if n <> 8 then return false; end if;
  for k in select pg_catalog.jsonb_object_keys(p_meta) loop
    if k not in ('locale', 'durationSeconds', 'pace', 'guidance', 'floorContact', 'energy', 'intents', 'regionCodes') then return false; end if;
  end loop;
  if pg_catalog.jsonb_typeof(p_meta -> 'locale') <> 'string' or p_meta ->> 'locale' not in ('vi-VN', 'en-US') then return false; end if;
  if pg_catalog.jsonb_typeof(p_meta -> 'durationSeconds') <> 'number' or (p_meta ->> 'durationSeconds') !~ '^[0-9]{1,4}$'
    or (p_meta ->> 'durationSeconds')::integer not between 10 and 3600 then return false; end if;
  if pg_catalog.jsonb_typeof(p_meta -> 'pace') <> 'string' or p_meta ->> 'pace' not in ('slow', 'steady') then return false; end if;
  if pg_catalog.jsonb_typeof(p_meta -> 'guidance') <> 'string' or p_meta ->> 'guidance' not in ('more', 'less') then return false; end if;
  if pg_catalog.jsonb_typeof(p_meta -> 'floorContact') <> 'boolean' then return false; end if;
  if pg_catalog.jsonb_typeof(p_meta -> 'energy') <> 'array' or pg_catalog.jsonb_array_length(p_meta -> 'energy') > 5
    or exists (select 1 from pg_catalog.jsonb_array_elements(p_meta -> 'energy') e
      where pg_catalog.jsonb_typeof(e) <> 'string' or e #>> '{}' not in ('Rất thấp', 'Thấp', 'Bình thường', 'Khá ổn', 'Tràn đầy'))
    or (select pg_catalog.count(distinct e) from pg_catalog.jsonb_array_elements(p_meta -> 'energy') e) <> pg_catalog.jsonb_array_length(p_meta -> 'energy') then return false; end if;
  if pg_catalog.jsonb_typeof(p_meta -> 'intents') <> 'array' or pg_catalog.jsonb_array_length(p_meta -> 'intents') > 3
    or exists (select 1 from pg_catalog.jsonb_array_elements(p_meta -> 'intents') e
      where pg_catalog.jsonb_typeof(e) <> 'string' or e #>> '{}' not in ('Thả lỏng', 'Bắt nhịp', 'Tập trung'))
    or (select pg_catalog.count(distinct e) from pg_catalog.jsonb_array_elements(p_meta -> 'intents') e) <> pg_catalog.jsonb_array_length(p_meta -> 'intents') then return false; end if;
  if pg_catalog.jsonb_typeof(p_meta -> 'regionCodes') <> 'array' or pg_catalog.jsonb_array_length(p_meta -> 'regionCodes') > 20
    or exists (select 1 from pg_catalog.jsonb_array_elements(p_meta -> 'regionCodes') e
      where pg_catalog.jsonb_typeof(e) <> 'string'
        or e #>> '{}' !~ '^(neck|upper_back|lower_back|(shoulder|upper_arm|elbow|forearm_wrist|hand|knee|foot|glute)_(left|right|unspecified))$')
    or (select pg_catalog.count(distinct e) from pg_catalog.jsonb_array_elements(p_meta -> 'regionCodes') e) <> pg_catalog.jsonb_array_length(p_meta -> 'regionCodes') then return false; end if;
  return true;
end $$;

create function public.mcy_ai_layer2_set(p_actor_id uuid, p_kind text, p_item_id text, p_seq integer, p_content_version text, p_eligible boolean, p_meta jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v private.mcy_content_versions%rowtype; cur private.mcy_ai_layer2_catalog%rowtype; had boolean; ver text; label text; secs integer;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  if p_kind is null or p_kind not in ('video_lesson', 'chut_sequence') or p_item_id is null or p_item_id !~ '^[a-z0-9_-]{1,80}$' or p_eligible is null
    or (p_kind = 'video_lesson' and (p_seq is null or p_seq < 1 or p_content_version is not null))
    or (p_kind = 'chut_sequence' and (p_seq is not null or p_content_version is null or p_content_version !~ '^[a-f0-9]{64}$'
      or p_item_id not in ('chut-neck-shoulders', 'chut-back', 'chut-hips-legs', 'chut-whole-body')))
    or (p_eligible and not private.mcy_ai_layer2_meta_valid(p_meta)) or (not p_eligible and p_meta is not null) then
    raise exception using errcode = '22023', message = 'invalid_ai_catalog_entry';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('mcy-ai-layer2:' || p_kind || ':' || p_item_id, 0));
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  if (select pg_catalog.count(*) from private.mcy_ai_layer2_events where actor_id = p_actor_id and occurred_at > clock_timestamp() - interval '24 hours') >= 100 then
    raise exception using errcode = 'PT429', message = 'ai_catalog_limit_reached';
  end if;
  if p_kind = 'video_lesson' then
    select x.* into v from private.mcy_content_versions x join private.mcy_content_items i on i.item_id = x.item_id and i.kind = 'video_lesson'
      where x.item_id = p_item_id and x.seq = p_seq;
    if not found then raise exception using errcode = '22023', message = 'content_item_not_found'; end if;
    ver := v.content_hash;
    if p_eligible then
      -- Only a version the Owner approved in Duyệt nội dung; this function never writes a review record.
      if not exists (select 1 from private.mcy_content_review_states s where s.candidate_id = v.item_id and s.content_version = v.content_hash and s.decision = 'approved') then
        raise exception using errcode = '22023', message = 'content_not_approved';
      end if;
      -- The declared duration must be the lesson's own (m:ss in the reviewed payload), so the model is never told a wrong length.
      label := v.payload ->> 'durationLabel';
      if label is null or label !~ '^[0-9]{1,2}:[0-5][0-9]$' then raise exception using errcode = '22023', message = 'duration_unknown'; end if;
      secs := pg_catalog.split_part(label, ':', 1)::integer * 60 + pg_catalog.split_part(label, ':', 2)::integer;
      if (p_meta ->> 'durationSeconds')::integer <> secs then raise exception using errcode = '22023', message = 'duration_mismatch'; end if;
    end if;
  else
    ver := p_content_version;
  end if;
  select * into cur from private.mcy_ai_layer2_catalog where kind = p_kind and item_id = p_item_id and content_version = ver for update;
  had := found;
  if (had and cur.ai_eligible = p_eligible and (not p_eligible or cur.meta = p_meta)) or (not had and not p_eligible) then
    return jsonb_build_object('kind', p_kind, 'item_id', p_item_id, 'seq', p_seq, 'content_version', ver, 'ai_eligible', p_eligible, 'unchanged', true);
  end if;
  insert into private.mcy_ai_layer2_catalog(kind, item_id, content_version, ai_eligible, meta, updated_by, updated_at)
    values (p_kind, p_item_id, ver, p_eligible, case when p_eligible then p_meta else cur.meta end, p_actor_id, clock_timestamp())
    on conflict (kind, item_id, content_version) do update set ai_eligible = excluded.ai_eligible, meta = excluded.meta,
      updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  insert into private.mcy_ai_layer2_events(kind, item_id, content_version, ai_eligible, meta, actor_id, occurred_at)
    values (p_kind, p_item_id, ver, p_eligible, p_meta, p_actor_id, clock_timestamp());
  return jsonb_build_object('kind', p_kind, 'item_id', p_item_id, 'seq', p_seq, 'content_version', ver, 'ai_eligible', p_eligible, 'unchanged', false);
end $$;

-- The Edge's current Chút versions: exactly the four sequence ids, each a sha256 hex. Anything else is refused.
create function private.mcy_ai_layer2_chut_versions_valid(p jsonb) returns boolean
language sql immutable set search_path = '' as $$
  -- CASE so the object functions never see a non-object; coalesce because an empty object aggregates to NULL, and NULL must mean
  -- "refused", never "not refused".
  select case when p is null or pg_catalog.jsonb_typeof(p) <> 'object' then false else coalesce(
    (select pg_catalog.array_agg(k order by k) from pg_catalog.jsonb_object_keys(p) k) = array['chut-back', 'chut-hips-legs', 'chut-neck-shoulders', 'chut-whole-body']
    and not exists (select 1 from pg_catalog.jsonb_each(p) e where pg_catalog.jsonb_typeof(e.value) <> 'string' or e.value #>> '{}' !~ '^[a-f0-9]{64}$'), false) end
$$;

create function public.mcy_ai_layer2_list(p_actor_id uuid, p_chut_versions jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  if not private.mcy_ai_layer2_chut_versions_valid(p_chut_versions) then raise exception using errcode = '22023', message = 'invalid_ai_catalog_entry'; end if;
  select pg_catalog.count(*) into n from private.mcy_ai_layer2_catalog;
  return jsonb_build_object(
    -- effective: would the Edge use this row now (a lesson approved and shown at this version; a Chút row at the current version).
    'rows', coalesce((select jsonb_agg(r.j order by r.kind, r.item_id, r.updated_at desc) from (
      select c.kind, c.item_id, c.updated_at, jsonb_build_object('kind', c.kind, 'item_id', c.item_id, 'content_version', c.content_version,
        'seq', (select x.seq from private.mcy_content_versions x where c.kind = 'video_lesson' and x.item_id = c.item_id and x.content_hash = c.content_version order by x.seq limit 1),
        'ai_eligible', c.ai_eligible, 'meta', c.meta, 'updated_at', c.updated_at,
        'effective', case when c.kind = 'chut_sequence' then c.content_version = p_chut_versions ->> c.item_id
          else private.mcy_content_effective(c.item_id, c.content_version) end) j
      from private.mcy_ai_layer2_catalog c order by c.ai_eligible desc, c.updated_at desc, c.kind, c.item_id limit 500) r), '[]'::jsonb),
    'truncated', n > 500,
    'events', coalesce((select jsonb_agg(e.j order by e.at desc) from (
      select jsonb_build_object('kind', x.kind, 'item_id', x.item_id, 'content_version', x.content_version, 'ai_eligible', x.ai_eligible,
        'meta', x.meta, 'at', x.occurred_at) j, x.occurred_at at
      from private.mcy_ai_layer2_events x order by x.occurred_at desc, x.id desc limit 50) e), '[]'::jsonb));
end $$;

-- The Edge reads this server-side; the request body can never add an id. Only entries switched on; a lesson only while that exact
-- version is approved and shown; a Chút sequence only at the version the Edge plays now (p_chut_versions). One entry per item
-- (the most recently changed eligible version among those), at most 50.
create function public.mcy_ai_layer2_catalog(p_chut_versions jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.mcy_ai_layer2_chut_versions_valid(p_chut_versions) then raise exception using errcode = '22023', message = 'invalid_ai_catalog_entry'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('kind', s.kind, 'id', s.item_id, 'version', s.content_version, 'meta', s.meta) order by s.kind, s.item_id)
    from (select distinct on (c.kind, c.item_id) c.kind, c.item_id, c.content_version, c.meta
      from private.mcy_ai_layer2_catalog c
      where c.ai_eligible and c.meta is not null
        and ((c.kind = 'chut_sequence' and c.content_version = p_chut_versions ->> c.item_id)
          or (c.kind = 'video_lesson' and private.mcy_content_effective(c.item_id, c.content_version)))
      order by c.kind, c.item_id, c.updated_at desc
      limit 50) s), '[]'::jsonb);
end $$;

revoke all on function private.mcy_ai_layer2_meta_valid(jsonb), private.mcy_ai_layer2_chut_versions_valid(jsonb) from public, anon, authenticated, service_role;
revoke all on function public.mcy_ai_layer2_set(uuid, text, text, integer, text, boolean, jsonb), public.mcy_ai_layer2_list(uuid, jsonb),
  public.mcy_ai_layer2_catalog(jsonb) from public, anon, authenticated;
grant execute on function public.mcy_ai_layer2_set(uuid, text, text, integer, text, boolean, jsonb), public.mcy_ai_layer2_list(uuid, jsonb),
  public.mcy_ai_layer2_catalog(jsonb) to service_role;
