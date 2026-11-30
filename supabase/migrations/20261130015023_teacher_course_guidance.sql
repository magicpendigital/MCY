-- Applied on mcy-staging 2026-11-30 as remote version 20261130015023 (Owner asked for staging per slice).
-- E1 (plan plans/active/2026-11-29-teacher-editing-reading-units-guidance.md, Owner 2026-11-30): a teacher may write and edit the
-- "benefits / cautions" (guidance) of their OWN course. The text never counts as reviewed by the author: the stored flag must be
-- exactly `false`, so the learner screen keeps its "waiting for review" note, and nothing reaches learners until the Owner approves
-- and switches on that course version (the content hash covers the guidance). One drift-guarded in-place patch of
-- public.mcy_content_save_version (same pattern as 20261128030007): no new object, no grant change (CREATE OR REPLACE keeps the ACL).
-- Accepted guidance of a teacher course: an object with only `reviewed` (= false), `benefits` and `cautions`; each list has at most
-- 8 plain strings of 1..300 characters. Refusals use 22023 course_lessons_not_own as before (the Edge reports invalid_content).
-- The lesson rule is unchanged: 1..80 video lessons that this same teacher authored. Owner/MCY courses are not affected. Local candidate.
do $migration$
declare
  v_oid oid; v_definition text; v_occurrences integer;
  v_cond_old constant text := $old$and (p_payload ? 'guidance' or jsonb_typeof(p_payload->'lessonIds') is distinct from 'array'$old$;
  v_cond_new constant text := $new$and ((p_payload ? 'guidance' and case when jsonb_typeof(p_payload->'guidance') <> 'object' then true
    else (p_payload->'guidance'->'reviewed') is distinct from 'false'::jsonb
      or exists (select 1 from jsonb_object_keys(p_payload->'guidance') gk where gk not in ('reviewed', 'benefits', 'cautions'))
      or exists (select 1 from unnest(array['benefits', 'cautions']) gf
        where case when jsonb_typeof(p_payload->'guidance'->gf) = 'array' then jsonb_array_length(p_payload->'guidance'->gf) > 8
          or exists (select 1 from jsonb_array_elements(p_payload->'guidance'->gf) ge
            where jsonb_typeof(ge) <> 'string' or btrim(ge #>> '{}') = '' or char_length(ge #>> '{}') > 300)
          else true end) end)
    or jsonb_typeof(p_payload->'lessonIds') is distinct from 'array'$new$;
  v_note_old constant text := $old$-- S1: a teacher course holds only the teacher's own video lessons and no guidance (checked after the role recheck and item lock).$old$;
  v_note_new constant text := $new$-- S1/E1: a teacher course holds only the teacher's own video lessons and optional bounded guidance that is always reviewed:false (checked after the role recheck and item lock).$new$;
begin
  select p.oid into v_oid from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'mcy_content_save_version';
  if v_oid is null then raise exception 'public.mcy_content_save_version is missing; refusing to continue'; end if;
  v_definition := pg_catalog.pg_get_functiondef(v_oid);
  v_occurrences := (pg_catalog.length(v_definition) - pg_catalog.length(pg_catalog.replace(v_definition, v_cond_old, ''))) / pg_catalog.length(v_cond_old);
  if v_occurrences <> 1 then
    raise exception 'public.mcy_content_save_version changed (% S1 guidance conditions found, expected 1); refusing to continue', v_occurrences;
  end if;
  v_occurrences := (pg_catalog.length(v_definition) - pg_catalog.length(pg_catalog.replace(v_definition, v_note_old, ''))) / pg_catalog.length(v_note_old);
  if v_occurrences <> 1 then
    raise exception 'public.mcy_content_save_version changed (% S1 notes found, expected 1); refusing to continue', v_occurrences;
  end if;
  execute pg_catalog.replace(pg_catalog.replace(v_definition, v_cond_old, v_cond_new), v_note_old, v_note_new);
end
$migration$;
