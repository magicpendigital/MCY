-- Teacher consent wording of 3/12/2026 (Owner): the three teacher consent texts now name "Một chút yoga" instead of "MCY", so their
-- version strings move to 2026-12-03 and the server accepts only the new ones.
--   teacher-certificate-2026-11-29        -> teacher-certificate-2026-12-03         (mcy_teacher_certificate_begin)
--   teacher-portrait-2026-11-30           -> teacher-portrait-2026-12-03            (mcy_teacher_portrait_begin)
--   teacher-certificate-public-2026-12-02 -> teacher-certificate-public-2026-12-03  (mcy_teacher_certificate_public_set)
-- Rows already stored keep the version they were given (the consent record of what that teacher agreed to). Only the three function
-- bodies change, nothing else: each is patched in place from its live definition (drift guard: the old literal must occur exactly once
-- and the new one not at all), so owner, grants, security definer and the empty search_path are kept. Expand-only, no data touched.
do $migration$
declare
  r record;
  v_oid oid;
  v_def text;
  v_new text;
begin
  for r in select * from (values
    ('public.mcy_teacher_certificate_begin(uuid,text,text,integer,text,text,integer,text)', 'teacher-certificate-2026-11-29', 'teacher-certificate-2026-12-03'),
    ('public.mcy_teacher_portrait_begin(uuid,integer,text)', 'teacher-portrait-2026-11-30', 'teacher-portrait-2026-12-03'),
    ('public.mcy_teacher_certificate_public_set(uuid,uuid,boolean,text,text)', 'teacher-certificate-public-2026-12-02', 'teacher-certificate-public-2026-12-03')
  ) as t(signature, old_version, new_version) loop
    v_oid := pg_catalog.to_regprocedure(r.signature)::oid;
    if v_oid is null then raise exception 'consent_version_drift: % is missing', r.signature using errcode = '55000'; end if;
    v_def := pg_catalog.pg_get_functiondef(v_oid);
    if (pg_catalog.char_length(v_def) - pg_catalog.char_length(pg_catalog.replace(v_def, '''' || r.old_version || '''', '')))
         / pg_catalog.char_length('''' || r.old_version || '''') <> 1
       or position(r.new_version in v_def) > 0 then
      raise exception 'consent_version_drift: % does not hold % exactly once', r.signature, r.old_version using errcode = '55000';
    end if;
    v_new := pg_catalog.replace(v_def, '''' || r.old_version || '''', '''' || r.new_version || '''');
    execute v_new;
  end loop;
end
$migration$;
