-- Bài đã lưu theo tài khoản (plan 2026-12-01-bai-da-luu-tai-khoan; Owner 1/12 approved Q1–Q6 and board R2c).
-- A signed-in learner's saved lessons always go to the account; the "Lưu vào tài khoản" on/off choice of R3 is retired.
--   * Q6: the choices recorded on staging (two test accounts) are removed; nobody is asked again.
--   * mcy_saved_lessons_put needs only the authenticated actor (identity from the verified JWT in Edge), as before.
--   * mcy_account_sync_set refuses with 22023 account_sync_retired (Edge answers 400); the app no longer calls it.
--   * The session journal (X3) goes back to its own rule: wellbeing consent 0.2 only. The account_sync_off check that
--     20261130173337 inserted into mcy_practice_entries_save is removed again (drift guard); the consent check stays.
-- Tables, the 200 cap, unsave markers, list, combined delete and every grant are unchanged. No data is moved.

delete from private.account_sync_choice;

create or replace function private.mcy_account_sync_on(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select p_user_id is not null;
$function$;
revoke all on function private.mcy_account_sync_on(uuid) from public, anon, authenticated, service_role;

create or replace function public.mcy_account_sync_set(p_user_id uuid, p_enabled boolean, p_copy_version text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.mcy_practice_actor(p_user_id);
  raise exception using errcode = '22023', message = 'account_sync_retired';
end;
$function$;
revoke all on function public.mcy_account_sync_set(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.mcy_account_sync_set(uuid, boolean, text) to service_role;

comment on table private.account_sync_choice is 'Retired 2026-12-01 (saved lessons always follow the account). Kept empty for Edge sync_get; drop in a later cleanup.';
comment on table private.saved_lessons is 'Saved lessons of a signed-in learner; saved=false rows are unsave markers kept 90 days. Service-only RPCs.';

-- Drift guard: remove the check only if it occurs exactly once; the wellbeing consent check itself is not touched.
do $migration$
declare
  v_oid oid := 'public.mcy_practice_entries_save(uuid,jsonb)'::regprocedure;
  v_def text := pg_catalog.pg_get_functiondef(v_oid);
  v_check constant text := $t$if exists (select 1 from private.account_sync_choice c where c.user_id = p_user_id and not c.enabled) then raise exception using errcode = 'PT409', message = 'account_sync_off'; end if; $t$;
  v_count int := (pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, v_check, ''))) / pg_catalog.length(v_check);
begin
  if v_count <> 1 or pg_catalog.strpos(v_def, 'if not private.mcy_practice_consent_ok(p_user_id) then') = 0 then
    raise exception 'drift guard: practice writer text changed (account_sync_off check found % times)', v_count;
  end if;
  execute pg_catalog.replace(v_def, v_check, '');
end;
$migration$;
