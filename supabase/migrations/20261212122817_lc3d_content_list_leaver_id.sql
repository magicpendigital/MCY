-- APPLIED to staging mhumbczqrzutdnraafhs on 12/12/2026 (remote version 20261212122817; apply content md5 3691cf11fffc415595e462f760c962d0 = this file as applied,
-- before this header was edited; staging md5 of the function after the apply a5188a1689c52e8fc22fabf9d6c94d3a). Plan: plans/active/2026-12-12-lc3d-leaver-id-and-republish.md (R3;
-- independent review done; applied on the Owner's request of 12/12/2026 after the deploy order below).
-- Rehearsal: tests/lc3d-content-rehearsal.cjs. Rollback: plans/backlog/2026-12-12-lc3d-leaver-id-rollback.sql (the previous body).
--
-- LC3d C: the Owner's read-only list public.mcy_owner_teacher_deletion_content (20261211190055, applied) also answers the leaving
-- teacher's account id, key teacher_id, so the Owner screen can leave exactly that teacher out of "Chuyển cho giảng viên khác"
-- (two teachers may share a public name). teacher_id is the request row's teacher_id while the request is open (submitted|executing)
-- and null otherwise (done, withdrawn, refused: there is no one to list). It is the same id as teacher_roster's user_id (both are
-- auth.users ids). The Owner already sees it through teacher_roster; still no email, no name, no learner record.
-- ONE in-place body change with create or replace (keeps owner, ACL, comment): same signature, STABLE, security definer, empty
-- search_path, the same Owner re-check first, no lock, no write. Every other line is the applied text; no other function is touched.
-- Drift guard: the body must have the md5 of pg_get_functiondef of the APPLIED function, d73b9117e70cb138d023fdc05a946deb. That md5 was
-- computed by installing the applied chain (through 20261211190157) in PGlite
-- 0.5.17 (Postgres 18.7 wasm). Evidence so far: at the A apply the file md5 of A matched the stored text, and after B the staging md5 of
-- the transfer and snapshot bodies matched the PGlite constants; on 12/12/2026, before this apply, staging's md5 of this STABLE function was read and equalled d73b9117e70cb138d023fdc05a946deb.
-- So ALWAYS read the md5 on staging before the apply (it must be d73b9117e70cb138d023fdc05a946deb); any other value -> 55000, no change.
-- Deploy order (R3 review M-1): the Edge contract isDeletionContentList is shared with the web client, and the old one (Edge and
-- client on main before this change) refuses the unknown key teacher_id. So: (1) merge + push main so the new client is on Preview AND
-- deploy the Edge owner-control-plane (either order: both accept the answer with or without the key); (2) only then apply this file;
-- (3) the Owner reloads the staff page. A tab still running the old client shows the load error on step 2 until it is reloaded.
do $guard$
declare
  v_fn regprocedure := pg_catalog.to_regprocedure('public.mcy_owner_teacher_deletion_content(uuid,uuid,text,integer)');
  v_md5 text;
begin
  if v_fn is null then
    raise exception 'lc3d c: public.mcy_owner_teacher_deletion_content is missing (20261211190055 first)' using errcode = '55000';
  end if;
  v_md5 := pg_catalog.md5(pg_catalog.pg_get_functiondef(v_fn));
  if v_md5 = 'a5188a1689c52e8fc22fabf9d6c94d3a' then
    raise exception 'lc3d c: already applied' using errcode = '55000';
  end if;
  if v_md5 is distinct from 'd73b9117e70cb138d023fdc05a946deb' then
    raise exception 'lc3d c: drift in public.mcy_owner_teacher_deletion_content' using errcode = '55000';
  end if;
end $guard$;

create or replace function public.mcy_owner_teacher_deletion_content(p_actor uuid, p_request_id uuid, p_cursor text, p_limit integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r private.mcy_teacher_deletion_requests;
  v_limit integer := coalesce(p_limit, 20);
  v_rank integer;
  v_title text;
  v_ids text[];
  v_next text;
  v_summary jsonb;
  v_transferred jsonb := '[]'::jsonb;
  v_moved integer;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_request_id is null or v_limit not between 1 and 50 or (p_cursor is not null and p_cursor !~ '^[a-z0-9_-]{1,80}$') then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  select * into r from private.mcy_teacher_deletion_requests where id = p_request_id;
  if not found then raise exception using errcode = '22023', message = 'request_not_found'; end if;
  if r.status not in ('submitted', 'executing') or r.teacher_id is null then
    return jsonb_build_object('ok', true, 'request_id', r.id, 'teacher_id', null, 'open', false, 'rows', '[]'::jsonb, 'next_cursor', null,
      'transferred', '[]'::jsonb, 'summary', jsonb_build_object('courses', 0, 'lessons', 0, 'reading_units', 0, 'visible', 0, 'hidden', 0,
        'pending_review', 0, 'transferred', 0));
  end if;
  if p_cursor is not null then
    select t.rank, t.title into v_rank, v_title from private.mcy_lc3d_top(r.teacher_id) t where t.item_id = p_cursor;
    if not found then raise exception using errcode = 'PT409', message = 'content_list_changed'; end if;
  end if;
  select coalesce(pg_catalog.array_agg(p.item_id order by p.rank, p.title, p.item_id), '{}') into v_ids
  from (select t.item_id, t.rank, t.title from private.mcy_lc3d_top(r.teacher_id) t
    where p_cursor is null or (t.rank, t.title, t.item_id) > (v_rank, v_title, p_cursor)
    order by t.rank, t.title, t.item_id limit v_limit + 1) p;
  if pg_catalog.cardinality(v_ids) > v_limit then
    v_ids := v_ids[1:v_limit];
    v_next := v_ids[v_limit];
  end if;
  select jsonb_build_object(
      'courses', count(*) filter (where i.kind = 'course_group'),
      'lessons', count(*) filter (where i.kind = 'video_lesson'),
      'reading_units', count(*) filter (where i.kind = 'reading_unit'),
      'visible', count(*) filter (where z.lit),
      'hidden', count(*) filter (where not z.lit),
      'pending_review', count(*) filter (where v.status = 'submitted' and coalesce((select s.decision from private.mcy_content_review_states s
        where s.candidate_id = v.item_id and s.content_version = v.content_hash), 'pending') = 'pending'))
    into v_summary
  from private.mcy_content_items i
  left join lateral (select w.* from private.mcy_content_versions w where w.item_id = i.item_id order by w.seq desc limit 1) v on true
  cross join lateral (select exists (select 1 from private.mcy_content_visibility y where y.item_id = i.item_id and y.visible) as lit) z
  where i.author_kind = 'teacher' and i.author_id = r.teacher_id and i.kind in ('video_lesson', 'course_group', 'reading_unit');
  -- Items moved away from this teacher since the request was submitted (latest such move per item).
  with moves as (
    select distinct on (e.item_id) e.item_id, i.kind, e.payload #>> '{to,author_kind}' as to_kind, e.occurred_at
    from private.mcy_content_events e
    join private.mcy_content_items i on i.item_id = e.item_id
    where e.kind = 'transfer' and e.occurred_at >= r.submitted_at and e.payload #>> '{from,author_kind}' = 'teacher'
      and e.payload #>> '{from,author_id}' = r.teacher_id::text
      and not (i.author_kind = 'teacher' and i.author_id is not distinct from r.teacher_id)
    order by e.item_id, e.occurred_at desc, e.id)
  select count(*)::integer,
    coalesce((select jsonb_agg(jsonb_build_object('item_id', m.item_id, 'kind', m.kind,
        'title', coalesce((select w.title from private.mcy_content_versions w where w.item_id = m.item_id order by w.seq desc limit 1), ''),
        'to', case when m.to_kind = 'mcy' then 'mcy' else 'teacher' end, 'at', m.occurred_at) order by m.occurred_at desc, m.item_id)
      from (select * from moves order by occurred_at desc, item_id limit 100) m), '[]'::jsonb)
    into v_moved, v_transferred
  from moves;
  return jsonb_build_object('ok', true, 'request_id', r.id, 'teacher_id', r.teacher_id, 'open', true,
    'rows', coalesce((select jsonb_agg(private.mcy_lc3d_row(x.id, r.teacher_id) order by x.ord)
      from pg_catalog.unnest(v_ids) with ordinality x(id, ord)), '[]'::jsonb),
    'next_cursor', v_next,
    'transferred', case when p_cursor is null then v_transferred else '[]'::jsonb end,
    'summary', v_summary || jsonb_build_object('transferred', v_moved));
end $$;

-- create or replace keeps the ACL; restated so the end state does not depend on it (service_role only).
revoke all on function public.mcy_owner_teacher_deletion_content(uuid, uuid, text, integer) from public, anon, authenticated, service_role;
grant execute on function public.mcy_owner_teacher_deletion_content(uuid, uuid, text, integer) to service_role;
