-- APPLIED to staging mhumbczqrzutdnraafhs on 12/12/2026 (remote version 20261211190157; apply content md5 850a0493ea15a0f67c45195b3fc67ffb before this header edit), never `supabase db push`; Owner asked 'Có, áp và deploy' on 12/12. Independent R3 review: OK TO APPLY (plans/backlog/2026-12-12-lc3d-r3-review-findings.md).
-- Was local placeholder 20261212090100, remote version 20261211190157 (does not need the other one). Plan: plans/active/2026-12-12-lc3d-backend-r3.md
-- (R3); design approved by the Owner on 12/12/2026 (plans/active/2026-12-12-lc3-owner-content-list-and-q7.md, Q3 option a, Q5, Q7).
-- Rehearsal: tests/lc3d-content-rehearsal.cjs.
--
-- LC3d L2, two in-place body changes (create or replace keeps owner, ACL, security definer and search_path), one helper, one index:
-- 1. public.mcy_content_transfer_owner (20261210163215, applied): Q5, the Owner moves a teacher's READING UNITS to MCY in the same
--    batch as lessons and courses. Only the kind check changes: 'reading_unit' is accepted when the target is MCY (p_to_teacher_id
--    null) and still refused (content_kind_not_transferable) toward another teacher, which Q5 did not ask for. Every other line is the
--    applied text: same quota, same locks in the same order (quota key -> mcy-content-actor key -> sorted mcy-content-item keys -> item
--    rows FOR UPDATE), same events, same answers. Lock behaviour is UNCHANGED.
-- 2. private.mcy_content_snapshot_build (20261130140259, applied; no later file patches it): Q3 option a. Each item of the learner
--    snapshot gets one boolean key byline_mcy_teacher, read by the Edge byline(): true for
--      - an MCY item whose latest content 'transfer' event came FROM a teacher (moved teacher -> MCY), and
--      - a teacher item whose author is deleted (author_id null) or ended (no active public.teachers row, or no active, in-time global
--        teacher role: private.mcy_content_teacher_ended, new, callable by nobody).
--    Every MCY-authored item that never belonged to a teacher, and every item of an active teacher, gets false: their byline is
--    unchanged. Why this path (least invasive): the flag is DERIVED at snapshot time from rows that already exist (content items,
--    transfer events, teacher rows, role assignments); no column, no new write path, no change to any version, hash, review record,
--    visibility switch or Owner declaration, and no change to the transfer or execute functions. A teacher who comes back reads as
--    before on the next snapshot. Approved unit JSON and its hash are not touched (reading units are not in this snapshot at all).
--    Execute (20261210163215/20261211040058) clears from.author_id in transfer events but keeps from.author_kind, which is all this reads.
-- 3. A partial index on private.mcy_content_events(item_id, occurred_at desc) where kind = 'transfer', for the per-item "latest transfer"
--    read above and the LC3d L1 list (the table had only an actor index).
-- Drift guards: each body must have the md5 of pg_get_functiondef read from the applied chain (PGlite 0.5.17; C1 found Postgres 17
-- agrees), else 55000 drift; both bodies already at the new md5 -> 55000 already applied. Re-read both md5 on staging before the apply.
do $guard$
declare
  v_transfer text := pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('public.mcy_content_transfer_owner(uuid,text[],uuid)')));
  v_snapshot text := pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('private.mcy_content_snapshot_build()')));
begin
  if pg_catalog.to_regprocedure('public.mcy_content_transfer_owner(uuid,text[],uuid)') is null
    or pg_catalog.to_regprocedure('private.mcy_content_snapshot_build()') is null then
    raise exception 'lc3d l2: public.mcy_content_transfer_owner or private.mcy_content_snapshot_build is missing' using errcode = '55000';
  end if;
  if v_transfer = '35b50b36798b47ab20abf4def020ccb7' and v_snapshot = '61d8a0f6c69e3c95f4d6da0e2971ff8b' then
    raise exception 'lc3d l2: already applied' using errcode = '55000';
  end if;
  if v_transfer is distinct from 'aea5523c73d3b816a06078306fc35101' then
    raise exception 'lc3d l2: drift in public.mcy_content_transfer_owner' using errcode = '55000';
  end if;
  if v_snapshot is distinct from '2027dc21981b10b9b296f23d3b2d661c' then
    raise exception 'lc3d l2: drift in private.mcy_content_snapshot_build' using errcode = '55000';
  end if;
  if pg_catalog.to_regprocedure('private.mcy_content_teacher_ended(uuid)') is not null then
    raise exception 'lc3d l2: private.mcy_content_teacher_ended already exists' using errcode = '55000';
  end if;
end $guard$;

create index if not exists mcy_content_events_item_transfer on private.mcy_content_events (item_id, occurred_at desc) where kind = 'transfer';

-- A teacher author is gone or ended: the account is deleted (null), or it has no active teachers row, or no active in-time teacher role.
create function private.mcy_content_teacher_ended(p_teacher uuid) returns boolean language sql stable set search_path = '' as $$
  select p_teacher is null
    or not exists (select 1 from public.teachers t where t.user_id = p_teacher and t.active)
    or not exists (select 1 from private.role_assignments a where a.user_id = p_teacher and a.role = 'teacher' and a.scope_type = 'global'
      and a.status = 'active' and a.starts_at <= pg_catalog.clock_timestamp() and (a.ends_at is null or a.ends_at > pg_catalog.clock_timestamp()))
$$;
revoke all on function private.mcy_content_teacher_ended(uuid) from public, anon, authenticated, service_role;

-- 1. Transfer: only the kind check differs from 20261210163215.
create or replace function public.mcy_content_transfer_owner(p_actor_id uuid, p_item_ids text[], p_to_teacher_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  it private.mcy_content_items%rowtype;
  latest private.mcy_content_versions%rowtype;
  v_ids text[];
  v_id text;
  v_moved integer := 0;
  v_same integer := 0;
  v_closed integer := 0;
  n integer;
  v_moved_ids text[] := '{}';
begin
  perform private.mcy_live_require_owner(p_actor_id);
  if p_item_ids is null or pg_catalog.cardinality(p_item_ids) not between 1 and 100
    or exists (select 1 from pg_catalog.unnest(p_item_ids) x where x is null or x !~ '^[a-z0-9_-]{1,80}$')
    or (select count(distinct x) from pg_catalog.unnest(p_item_ids) x) <> pg_catalog.cardinality(p_item_ids)
    or p_to_teacher_id = p_actor_id then
    raise exception using errcode = '22023', message = 'invalid_transfer';
  end if;
  select pg_catalog.array_agg(x order by x) into v_ids from pg_catalog.unnest(p_item_ids) x;
  perform private.mcy_td_quota(p_actor_id, array['teacher_deletion.refuse', 'teacher_deletion.approve', 'content.transfer_owner',
    'live.cohort_intake_set'], 100);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-content-actor:' || p_actor_id::text, 0));
  -- Sorted, as mcy_content_transfer_to_teacher does, so two overlapping transfers cannot deadlock.
  foreach v_id in array v_ids loop
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-content-item:' || v_id, 0));
  end loop;
  perform private.mcy_live_require_owner(p_actor_id);
  if p_to_teacher_id is not null and not private.mcy_content_is_teacher(p_to_teacher_id) then
    raise exception using errcode = '22023', message = 'teacher_not_active';
  end if;
  foreach v_id in array v_ids loop
    select * into it from private.mcy_content_items where item_id = v_id for update;
    if not found then raise exception using errcode = '22023', message = 'content_item_not_found'; end if;
    if it.kind not in ('video_lesson', 'course_group', 'reading_unit') or (it.kind = 'reading_unit' and p_to_teacher_id is not null) then
      raise exception using errcode = '22023', message = 'content_kind_not_transferable';
    end if;
    if p_to_teacher_id is null and it.author_kind = 'mcy' then v_same := v_same + 1; continue; end if;
    if p_to_teacher_id is not null and it.author_kind = 'teacher' and it.author_id = p_to_teacher_id then v_same := v_same + 1; continue; end if;
    if it.author_kind <> 'teacher' and p_to_teacher_id is not null then
      raise exception using errcode = '22023', message = 'content_not_teacher_authored';
    end if;
    select * into latest from private.mcy_content_versions where item_id = v_id order by seq desc limit 1;
    update private.mcy_content_items set author_kind = case when p_to_teacher_id is null then 'mcy' else 'teacher' end,
      author_id = p_to_teacher_id where item_id = v_id;
    insert into private.mcy_content_events (actor_id, item_id, seq, kind, payload)
      values (p_actor_id, v_id, latest.seq, 'transfer', jsonb_build_object('content_hash', latest.content_hash, 'kind', it.kind,
        'from', jsonb_build_object('author_kind', it.author_kind, 'author_id', it.author_id),
        'to', jsonb_build_object('author_kind', case when p_to_teacher_id is null then 'mcy' else 'teacher' end, 'author_id', p_to_teacher_id)));
    if p_to_teacher_id is not null then
      insert into private.mcy_content_share_events (actor_id, item_id, reviewer_id, active, expires_at)
        select p_actor_id, s.item_id, s.reviewer_id, false, s.expires_at from private.mcy_content_shares s where s.item_id = v_id and s.active;
      update private.mcy_content_shares set active = false, updated_at = pg_catalog.clock_timestamp() where item_id = v_id and active;
      get diagnostics n = row_count;
      v_closed := v_closed + n;
    end if;
    v_moved := v_moved + 1;
    v_moved_ids := v_moved_ids || v_id;
  end loop;
  perform private.mcy_live_audit(p_actor_id, 'content.transfer_owner', 'mcy_content_items', null, null,
    jsonb_build_object('moved', v_moved, 'already_there', v_same, 'to', case when p_to_teacher_id is null then 'mcy' else 'teacher' end));
  return jsonb_build_object('ok', true, 'moved', v_moved, 'already_there', v_same, 'shares_closed', v_closed, 'item_ids', v_moved_ids);
end $$;

-- 2. Snapshot: only the byline_mcy_teacher key differs from 20261130140259.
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
        else private.mcy_content_teacher_ended(i.author_id) end)
      order by i.item_id)
    from private.mcy_content_items i join private.mcy_content_versions v on v.item_id = i.item_id
    where i.kind in ('video_lesson', 'course_group', 'screen_text') and private.mcy_content_effective(v.item_id, v.content_hash)), '[]'::jsonb),
    'teachers', coalesce((select jsonb_agg(private.mcy_teacher_public_json(a) order by a) from unnest(authors) a), '[]'::jsonb));
end $$;
