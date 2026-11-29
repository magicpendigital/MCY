-- Owner 29/11 (plan plans/active/2026-11-29-transfer-lectures-to-teacher.md, follow-up): the 14 MCY reading units move to the first teacher
-- too. One drift-guarded in-place patch of public.mcy_content_transfer_to_teacher (20261129152639): reading units become transferable.
-- Nothing else changes: the review decisions of reading units are keyed by item id and content hash, which do not include the author, so
-- they carry over; no review record is written. A teacher still cannot save a reading unit (content_kind_not_allowed stays in
-- mcy_content_save_version) and the Owner can no longer re-import one (the import refuses teacher-authored items). Screen texts stay MCY.
-- CREATE OR REPLACE keeps the ACL (EXECUTE for service_role only).
do $migration$
declare
  v_oid oid; v_definition text; v_occurrences integer;
  v_old constant text := E'  if it.kind not in (''video_lesson'', ''course_group'') then raise exception using errcode = ''22023'', message = ''content_kind_not_transferable''; end if;';
  v_new constant text := E'  if it.kind not in (''video_lesson'', ''course_group'', ''reading_unit'') then raise exception using errcode = ''22023'', message = ''content_kind_not_transferable''; end if;';
begin
  select p.oid into v_oid from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'mcy_content_transfer_to_teacher';
  if v_oid is null then raise exception 'public.mcy_content_transfer_to_teacher is missing; refusing to continue'; end if;
  v_definition := pg_catalog.pg_get_functiondef(v_oid);
  v_occurrences := (pg_catalog.length(v_definition) - pg_catalog.length(pg_catalog.replace(v_definition, v_old, ''))) / pg_catalog.length(v_old);
  if v_occurrences <> 1 then
    raise exception 'public.mcy_content_transfer_to_teacher changed (% kind checks found, expected 1); refusing to continue', v_occurrences;
  end if;
  execute pg_catalog.replace(v_definition, v_old, v_new);
end
$migration$;
