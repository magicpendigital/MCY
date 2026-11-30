-- Applied on mcy-staging (mhumbczqrzutdnraafhs) as remote version 20261130065700 on 2026-11-30 (Owner approval for this slice, same day). Readback: docs/status/receipts/2026-11-30-course-expert-review-staging.md.
-- Owner 2026-11-30 (plan plans/active/2026-11-30-course-expert-reviewed-switch.md): a per-course-version switch "expert reviewed" for the
-- guidance (benefits / cautions) of a course. Only the Owner sets it, it defaults to off, and it is bound to the exact version (item, hash)
-- the expert saw, so a new version starts off. It is NOT part of the content hash and is NOT a condition for showing the course.
-- 1) private.mcy_content_expert_review: one row per (item, content hash); the expert's name is private to the Owner (never in the snapshot).
-- 2) public.mcy_content_expert_set / public.mcy_content_expert_read: Owner-only security definer RPCs, empty search_path, EXECUTE for
--    service_role only.
-- 3) One drift-guarded in-place patch of public.mcy_content_snapshot: for a course version with a guidance object the snapshot payload
--    carries guidance.reviewed from this table (false when there is no row), so the public manifest and the app need no new field.
--    CREATE OR REPLACE keeps the ACL. Expand-only. Local candidate.

create table private.mcy_content_expert_review (
  item_id text not null references private.mcy_content_items(item_id),
  content_hash text not null check (content_hash ~ '^[a-f0-9]{64}$'),
  reviewed boolean not null default false,
  expert_name text check (expert_name is null or char_length(expert_name) between 2 and 80),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (item_id, content_hash),
  check (not reviewed or expert_name is not null)
);
create index mcy_content_expert_review_actor_time on private.mcy_content_expert_review(updated_by, updated_at desc);
alter table private.mcy_content_expert_review enable row level security;
revoke all on private.mcy_content_expert_review from public, anon, authenticated, service_role;

create function public.mcy_content_expert_set(p_actor_id uuid, p_item_id text, p_seq integer, p_reviewed boolean, p_expert_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v private.mcy_content_versions%rowtype; cur private.mcy_content_expert_review%rowtype; had boolean; n text;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  n := nullif(pg_catalog.btrim(coalesce(p_expert_name, '')), '');
  if p_item_id is null or p_item_id !~ '^[a-z0-9_-]{1,80}$' or p_seq is null or p_seq < 1 or p_reviewed is null
    or (p_reviewed and (n is null or pg_catalog.char_length(n) < 2 or pg_catalog.char_length(n) > 80 or n ~ '[<>]|https?:|www\.'))
    or (n is not null and (pg_catalog.char_length(n) > 80 or n ~ '[<>]|https?:|www\.')) then
    raise exception using errcode = '22023', message = 'invalid_expert_review';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('mcy-content-item:' || p_item_id, 0));
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  if (select count(*) from private.mcy_content_expert_review where updated_by = p_actor_id and updated_at > clock_timestamp() - interval '24 hours') >= 100 then
    raise exception using errcode = 'PT429', message = 'display_limit_reached';
  end if;
  select * into v from private.mcy_content_versions where item_id = p_item_id and seq = p_seq;
  if not found then raise exception using errcode = '22023', message = 'content_item_not_found'; end if;
  if not exists (select 1 from private.mcy_content_items i where i.item_id = v.item_id and i.kind = 'course_group')
    or pg_catalog.jsonb_typeof(v.payload -> 'guidance') is distinct from 'object' then
    raise exception using errcode = '22023', message = 'expert_review_not_applicable';
  end if;
  select * into cur from private.mcy_content_expert_review where item_id = v.item_id and content_hash = v.content_hash for update;
  had := found;
  -- Turning it off keeps the earlier name for the audit trail; turning it on needs a name.
  if had and cur.reviewed = p_reviewed and (not p_reviewed or cur.expert_name = n) then
    return jsonb_build_object('item_id', v.item_id, 'seq', v.seq, 'reviewed', cur.reviewed, 'unchanged', true);
  end if;
  insert into private.mcy_content_expert_review(item_id, content_hash, reviewed, expert_name, updated_by, updated_at)
    values (v.item_id, v.content_hash, p_reviewed, case when p_reviewed then n else coalesce(cur.expert_name, n) end, p_actor_id, clock_timestamp())
    on conflict (item_id, content_hash) do update set reviewed = excluded.reviewed, expert_name = excluded.expert_name, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  return jsonb_build_object('item_id', v.item_id, 'seq', v.seq, 'reviewed', p_reviewed, 'unchanged', false);
end $$;

create function public.mcy_content_expert_read(p_actor_id uuid, p_item_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  if p_item_id is null or p_item_id !~ '^[a-z0-9_-]{1,80}$' then raise exception using errcode = '22023', message = 'invalid_expert_review'; end if;
  return jsonb_build_object('rows', coalesce((
    select jsonb_agg(jsonb_build_object('seq', v.seq, 'content_hash', e.content_hash, 'reviewed', e.reviewed, 'expert_name', e.expert_name, 'updated_at', e.updated_at) order by v.seq)
    from private.mcy_content_expert_review e join private.mcy_content_versions v on v.item_id = e.item_id and v.content_hash = e.content_hash
    where e.item_id = p_item_id), '[]'::jsonb));
end $$;

revoke all on function public.mcy_content_expert_set(uuid, text, integer, boolean, text), public.mcy_content_expert_read(uuid, text) from public, anon, authenticated;
grant execute on function public.mcy_content_expert_set(uuid, text, integer, boolean, text), public.mcy_content_expert_read(uuid, text) to service_role;

do $migration$
declare
  v_oid oid; v_definition text; v_occurrences integer;
  v_old constant text := $old$'payload', v.payload,$old$;
  v_new constant text := $new$'payload', case when i.kind = 'course_group' and pg_catalog.jsonb_typeof(v.payload -> 'guidance') = 'object'
        then pg_catalog.jsonb_set(v.payload, '{guidance,reviewed}', to_jsonb(coalesce((select e.reviewed from private.mcy_content_expert_review e where e.item_id = v.item_id and e.content_hash = v.content_hash), false)))
        else v.payload end,$new$;
begin
  select p.oid into v_oid from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'mcy_content_snapshot';
  if v_oid is null then raise exception 'public.mcy_content_snapshot is missing; refusing to continue'; end if;
  v_definition := pg_catalog.pg_get_functiondef(v_oid);
  v_occurrences := (pg_catalog.length(v_definition) - pg_catalog.length(pg_catalog.replace(v_definition, v_old, ''))) / pg_catalog.length(v_old);
  if v_occurrences <> 1 then
    raise exception 'public.mcy_content_snapshot changed (% payload expressions found, expected 1); refusing to continue', v_occurrences;
  end if;
  execute pg_catalog.replace(v_definition, v_old, v_new);
end
$migration$;
