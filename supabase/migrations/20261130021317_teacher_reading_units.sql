-- Applied on mcy-staging 2026-11-30 as remote version 20261130021317 (Owner asked for staging per slice).
-- E2 (plan plans/active/2026-11-29-teacher-editing-reading-units-guidance.md, Owner 2026-11-30): a teacher may save new versions of a
-- reading unit they OWN (the 14 units moved to them on 2026-11-29); they still cannot create one. The reading text a learner sees
-- is published from the approved database versions (Edge), so the publication code needs the approved reading versions in one read.
-- 1) One drift-guarded in-place patch of public.mcy_content_save_version (same pattern as 20261128030007): both teacher kind checks
--    now also accept 'reading_unit' but refuse it when p_item_id is null (no creation); ownership of an existing item is still
--    enforced by private.mcy_content_check_author. CREATE OR REPLACE keeps the ACL.
-- 2) public.mcy_reading_unit_versions(p_actor_id): the approved versions of every reading unit (item, seq, hash, title, payload).
--    security definer, empty search_path, EXECUTE for service_role only; the actor must be an active Owner or teacher
--    (private.mcy_content_review_actor). Returns only versions that already carry an approved review, i.e. content the Owner has
--    approved; it changes nothing. Local candidate.
do $migration$
declare
  v_oid oid; v_definition text; v_occurrences integer;
  v_kind_old constant text := E'  if r = ''teacher'' and p_kind not in (''video_lesson'', ''course_group'') then raise exception using errcode = ''42501'', message = ''content_kind_not_allowed''; end if;';
  v_kind_new constant text := E'  if r = ''teacher'' and (p_kind not in (''video_lesson'', ''course_group'', ''reading_unit'') or (p_kind = ''reading_unit'' and p_item_id is null)) then raise exception using errcode = ''42501'', message = ''content_kind_not_allowed''; end if;';
begin
  select p.oid into v_oid from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'mcy_content_save_version';
  if v_oid is null then raise exception 'public.mcy_content_save_version is missing; refusing to continue'; end if;
  v_definition := pg_catalog.pg_get_functiondef(v_oid);
  v_occurrences := (pg_catalog.length(v_definition) - pg_catalog.length(pg_catalog.replace(v_definition, v_kind_old, ''))) / pg_catalog.length(v_kind_old);
  if v_occurrences <> 2 then
    raise exception 'public.mcy_content_save_version changed (% teacher kind checks found, expected 2); refusing to continue', v_occurrences;
  end if;
  execute pg_catalog.replace(v_definition, v_kind_old, v_kind_new);
end
$migration$;

create function public.mcy_reading_unit_versions(p_actor_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text;
begin
  r := private.mcy_content_review_actor(p_actor_id);
  return coalesce((
    select jsonb_agg(jsonb_build_object('item_id', v.item_id, 'seq', v.seq, 'content_hash', v.content_hash, 'title', v.title, 'payload', v.payload) order by v.item_id, v.seq)
    from private.mcy_content_versions v
    join private.mcy_content_items i on i.item_id = v.item_id and i.kind = 'reading_unit'
    join private.mcy_content_review_states s on s.candidate_id = v.item_id and s.content_version = v.content_hash and s.scope = 'learning_reading' and s.decision = 'approved'
  ), '[]'::jsonb);
end $$;

revoke all on function public.mcy_reading_unit_versions(uuid) from public, anon, authenticated;
grant execute on function public.mcy_reading_unit_versions(uuid) to service_role;
