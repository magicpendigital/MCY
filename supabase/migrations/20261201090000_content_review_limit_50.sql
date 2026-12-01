-- Owner 30/11 (product review 9a, decision 9): the review limit rises from 20 to 50 reviews per account per 24 hours.
-- Plan plans/active/2026-12-01-review-limit-50-owner-list.md. One in-place patch of the single constant inside
-- private.mcy_content_review_lock; nothing else changes. create or replace keeps the function's grants (revoked from every client role,
-- not callable except through the reviewed definer RPCs that perform it). Withdrawing a review or revoking access is not limited
-- (p_limited = false) and stays that way. Drift guarded: the old text must occur exactly once, or the migration refuses to run.

do $migration$
declare
  v_oid oid;
  v_definition text;
  v_old constant text := 'interval ''24 hours'')>=20 then';
  v_new constant text := 'interval ''24 hours'')>=50 then';
  v_occurrences integer;
begin
  select p.oid into v_oid
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private' and p.proname = 'mcy_content_review_lock' and p.pronargs = 4;
  if v_oid is null then
    raise exception 'private.mcy_content_review_lock is missing; refusing to continue';
  end if;
  v_definition := pg_catalog.pg_get_functiondef(v_oid);
  v_occurrences := (pg_catalog.length(v_definition) - pg_catalog.length(pg_catalog.replace(v_definition, v_old, ''))) / pg_catalog.length(v_old);
  if v_occurrences <> 1 then
    raise exception 'private.mcy_content_review_lock changed (% limit expressions found, expected 1); refusing to continue', v_occurrences;
  end if;
  execute pg_catalog.replace(v_definition, v_old, v_new);
  v_definition := pg_catalog.pg_get_functiondef(v_oid);
  if pg_catalog.strpos(v_definition, v_new) = 0 or pg_catalog.strpos(v_definition, v_old) <> 0 then
    raise exception 'private.mcy_content_review_lock was not patched as expected';
  end if;
end
$migration$;
