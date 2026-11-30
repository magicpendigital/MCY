-- Wellbeing-data consent version 0.2 (Owner 30/11): the reviewed text now also covers syncing practice sessions and
-- after-session answers to the account (X3). Practice sync requires 0.2 (20261130100100_practice_entries.sql).
-- Check-in saves keep accepting the 0.1 grant as well, so a learner on an older app build (which still asks for 0.1)
-- does not lose check-in sync; the current app asks again and records 0.2.
-- Drift guard: patch the actor-bound check-in writer only if each expected text occurs exactly once.
do $migration$
declare
  v_oid oid := 'public.save_my_checkin_for_current_user_with_current_consent(uuid,date,text,smallint,text,text,jsonb,text)'::regprocedure;
  v_def text := pg_catalog.pg_get_functiondef(v_oid);
  v_row constant text := $t$('wellbeing_data', 'wellbeing-data-review-0.1')$t$;
  v_cond constant text := $t$and e.policy_version = v_required.policy_version$t$;
  v_count int;
begin
  foreach v_count in array array[
    (pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, v_row, ''))) / pg_catalog.length(v_row),
    (pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, v_cond, ''))) / pg_catalog.length(v_cond)
  ] loop
    if v_count <> 1 then
      raise exception 'drift guard: check-in writer text changed (expected text found % times)', v_count;
    end if;
  end loop;
  v_def := pg_catalog.replace(v_def, v_row, $t$('wellbeing_data', 'wellbeing-data-review-0.2')$t$);
  v_def := pg_catalog.replace(v_def, v_cond,
    $t$and (e.policy_version = v_required.policy_version or (v_required.purpose = 'wellbeing_data' and e.policy_version = 'wellbeing-data-review-0.1'))$t$);
  execute v_def;
end;
$migration$;
