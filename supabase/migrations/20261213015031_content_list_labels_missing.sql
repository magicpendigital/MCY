-- APPLIED to staging mhumbczqrzutdnraafhs on 13/12/2026 on the Owner's request (remote version 20261213015031; staging md5 of the function after the apply 0e16f39e91bf3d52851a66e6548a9d27;
-- readback: security definer, search_path "", EXECUTE service_role only, counts unchanged 71/77/77/63, Owner call answers 71 items, 51 video lessons with labels_missing, no payload).
-- CL3 follow-up (Owner 13/12/2026: "Có làm migration nhỏ"). Plan: plans/active/2026-12-13-lesson-labels-for-chut.md. Risk R2.
-- The teacher's and the Owner's content list answers, for each VIDEO LESSON, which of the four things Chút needs the lesson still lacks
-- (key labels_missing: a subset of ["areas","pace","floorContact","guidance"]; null for other kinds), so the list can show
-- "Đủ nhãn" / "Chưa đủ nhãn · thiếu …" without opening each lesson. Read-only: no table, no write, no new function, no grant change.
-- The rule is the one in supabase/functions/_shared/contentWorkspaceContract.ts missingForChut (areas non-empty array; labels.pace in
-- slow|steady; labels.floorContact boolean; labels.guidance in more|less), read from the latest version's payload.
-- ONE in-place body change with create or replace (keeps owner, ACL): same signature, security definer, empty search_path, same
-- actor check first. Every other line is the applied text.
-- Drift guard: the body must have the md5 of pg_get_functiondef of the function as it is on staging, 23d9cd724ce4b143032b490a3d21e92d
-- (read on staging 13/12/2026 before writing this file). Any other value -> 55000, no change; already patched -> 55000.
-- Order: the client tolerates a missing labels_missing key (no tag), so the apply did not depend on the client push. Rollback: re-create the function with the body of 20261108111116 (no key).
do $guard$
declare
  v_fn regprocedure := pg_catalog.to_regprocedure('public.mcy_content_list(uuid)');
  v_md5 text;
begin
  if v_fn is null then
    raise exception 'content list labels: public.mcy_content_list is missing' using errcode = '55000';
  end if;
  v_md5 := pg_catalog.md5(pg_catalog.pg_get_functiondef(v_fn));
  if v_md5 is distinct from '23d9cd724ce4b143032b490a3d21e92d' then
    raise exception 'content list labels: drift in public.mcy_content_list (or already patched)' using errcode = '55000';
  end if;
end $guard$;

create or replace function public.mcy_content_list(p_actor_id uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r text; items jsonb;
begin
  r := private.mcy_content_review_actor(p_actor_id);
  select coalesce(jsonb_agg(x.item order by x.sort desc), '[]'::jsonb) into items from (
    select v.created_at as sort, jsonb_build_object(
      'item_id', i.item_id, 'kind', i.kind, 'author_kind', i.author_kind,
      'author_label', case when i.author_kind = 'teacher' then (select t.public_name from public.teachers t where t.user_id = i.author_id and t.active) end,
      'seq', v.seq, 'content_hash', v.content_hash, 'title', v.title, 'status', v.status, 'origin', v.origin, 'updated_at', v.created_at,
      'versions', (select count(*) from private.mcy_content_versions a where a.item_id = i.item_id),
      'review', jsonb_build_object('decision', coalesce(s.decision, 'pending'), 'revision', coalesce(s.revision, 0), 'reviewed_at', s.updated_at),
      'approved_seq', (select max(a.seq) from private.mcy_content_versions a join private.mcy_content_review_states ss
        on ss.candidate_id = a.item_id and ss.content_version = a.content_hash where a.item_id = i.item_id and ss.decision = 'approved'),
      'labels_missing', case when i.kind = 'video_lesson' then pg_catalog.to_jsonb(pg_catalog.array_remove(array[
        case when coalesce(pg_catalog.jsonb_array_length(case when pg_catalog.jsonb_typeof(v.payload -> 'areas') = 'array' then v.payload -> 'areas' end), 0) = 0 then 'areas' end,
        case when v.payload #>> '{labels,pace}' in ('slow', 'steady') then null else 'pace' end,
        case when pg_catalog.jsonb_typeof(v.payload #> '{labels,floorContact}') = 'boolean' then null else 'floorContact' end,
        case when v.payload #>> '{labels,guidance}' in ('more', 'less') then null else 'guidance' end], null)) end
    ) as item
    from private.mcy_content_items i
    join lateral (select * from private.mcy_content_versions x where x.item_id = i.item_id order by x.seq desc limit 1) v on true
    left join private.mcy_content_review_states s on s.candidate_id = i.item_id and s.content_version = v.content_hash
    where r = 'owner' or (i.author_kind = 'teacher' and i.author_id = p_actor_id)
    order by v.created_at desc limit 300
  ) x;
  return jsonb_build_object('role', r, 'items', items);
end $$;

-- create or replace keeps the ACL; restated so the end state does not depend on it (service_role only).
revoke all on function public.mcy_content_list(uuid) from public, anon, authenticated, service_role;
grant execute on function public.mcy_content_list(uuid) to service_role;
