-- PL-03 Part 2 (Owner 24/12/2026: "Đồng ý privacy.html, terms.html và áp staging"): the required consent ids now name the public
-- pages the consent screen links to: terms 0.2 (public/terms.html) and privacy 0.8 (public/privacy.html), ids
-- `terms-review-0.2` and `privacy-review-0.8`. Review text, not legal approval.
--   * Every server check that hardcodes the 0.1 ids is patched in place: private.mcy_practice_consent_ok,
--     public.mcy_ai_begin_request, public.mcy_ai_read_admission_state and the two check-in writers
--     (public.save_my_checkin_with_current_consent, public.save_my_checkin_for_current_user_with_current_consent).
--   * A person whose latest terms or privacy grant is still the 0.1 id is asked again by the app and cannot write a check-in,
--     a practice entry or an AI request until they agree to the new ids. This is intended (Owner 24/12, answer 3: older app builds,
--     which still send 0.1, are asked again and stop writing until they update).
--   * No consent event is rewritten: the ledger is append-only and the 0.1 grants stay as the record of what was agreed then.
--   * record_my_consent and get_my_consent_policy_versions do not name these ids and are not touched; wellbeing and the optional
--     purposes keep their own ids (wellbeing 0.1 stays accepted by the check-in writer, 0.2 required for practice entries).
-- Drift guard: each function is patched only if both old ids occur exactly once in its current text, and the migration refuses to
-- finish if any public or private function still names an old id afterwards. `create or replace` keeps owner, ACL and search_path.
do $migration$
declare
  v_old_terms constant text := 'terms-review-0.1';
  v_old_privacy constant text := 'privacy-review-0.1';
  v_new_terms constant text := 'terms-review-0.2';
  v_new_privacy constant text := 'privacy-review-0.8';
  v_regprocs constant text[] := array[
    'private.mcy_practice_consent_ok(uuid)',
    'public.mcy_ai_begin_request(uuid,uuid)',
    'public.mcy_ai_read_admission_state(uuid)',
    'public.save_my_checkin_with_current_consent(date,text,smallint,text,text,jsonb,text)',
    'public.save_my_checkin_for_current_user_with_current_consent(uuid,date,text,smallint,text,text,jsonb,text)'
  ];
  v_sig text;
  v_def text;
  v_count int;
  v_left int;
begin
  foreach v_sig in array v_regprocs loop
    v_def := pg_catalog.pg_get_functiondef(v_sig::regprocedure);
    foreach v_count in array array[
      (pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, v_old_terms, ''))) / pg_catalog.length(v_old_terms),
      (pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, v_old_privacy, ''))) / pg_catalog.length(v_old_privacy)
    ] loop
      if v_count <> 1 then
        raise exception 'drift guard: % changed (an old consent id was found % times, expected 1)', v_sig, v_count;
      end if;
    end loop;
    v_def := pg_catalog.replace(pg_catalog.replace(v_def, v_old_terms, v_new_terms), v_old_privacy, v_new_privacy);
    execute v_def;
  end loop;

  select pg_catalog.count(*) into v_left
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private')
    and (p.prosrc like '%' || v_old_terms || '%' or p.prosrc like '%' || v_old_privacy || '%');
  if v_left <> 0 then
    raise exception 'drift guard: % function(s) still name an old terms or privacy consent id', v_left;
  end if;
end;
$migration$;
