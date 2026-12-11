-- APPLIED to staging mhumbczqrzutdnraafhs on 12/12/2026 (remote version 20261211190055; apply content md5 08278a775f641db19b3983a7a3f7b8b0 before this header edit), never `supabase db push`; Owner asked 'Có, áp và deploy' on 12/12. Independent R3 review: OK TO APPLY (plans/backlog/2026-12-12-lc3d-r3-review-findings.md).
-- Was local placeholder 20261212090000, remote version 20261211190055 (after 20261211040058). Plan: plans/active/2026-12-12-lc3d-backend-r3.md (R3); design approved by
-- the Owner on 12/12/2026 (plans/active/2026-12-12-lc3-owner-content-list-and-q7.md, Q1-Q7). Rehearsal: tests/lc3d-content-rehearsal.cjs.
--
-- LC3d L1: ONE read-only Owner RPC that lists the content of the teacher named by a deletion request, so the Owner can see what is
-- left and move it to MCY before execute (the 12/12 board "Nội dung của giảng viên"). Nothing else changes: no table, no column, no
-- write path, no other function, no grant on anything existing.
--  * public.mcy_owner_teacher_deletion_content(p_actor, p_request_id, p_cursor, p_limit): security definer, STABLE (the planner refuses
--    any write inside), empty search_path, EXECUTE for service_role only. The Owner is re-checked inside (private.mcy_live_require_owner,
--    42501 for anyone else: teacher, other teacher, learner, expired role, unknown). It takes no lock (C1 rules: a read needs none).
--  * The teacher is found ONLY through the request row (there is no teacher parameter). A request that is not open (done, withdrawn,
--    refused) or whose teacher_id is already cleared answers open:false with empty lists: after execute there is no one to list.
--  * Rows are the TOP-LEVEL items the teacher authors now (author_kind 'teacher', author_id = the teacher; Q4: an ended but not yet
--    deleted teacher is still listed): courses (rank 0), lessons that are in none of the teacher's courses (rank 1), reading units
--    (rank 2); within a rank by the latest version title, then item_id. Stable keyset paging: p_limit 1..50 (null = 20), p_cursor =
--    the item_id of the last row of the previous page. A cursor that is not one of the teacher's current top-level rows (moved away
--    meanwhile, or any foreign or unknown id: the same answer, so nothing leaks) answers PT409 content_list_changed: reload from the start.
--  * A course row carries its own lessons in the course order of its latest version (Q2: selecting a course selects them; at most 100)
--    and other_lessons, a COUNT of the course's lessons that belong to MCY or another author (no id, no title, no name).
--  * Each row: item_id, kind, title (latest version), latest_seq, latest_status (draft|submitted), latest_decision (review decision of
--    the latest version or null), approved_seq (highest approved version), shown_seq (highest version learners can see now,
--    private.mcy_content_effective), visible (a visibility switch is on), learner_visible (shown_seq is not null). item_id + seq are what
--    the existing Owner preview and mcy_content_transfer_owner take.
--  * Q6: transferred (first page only, at most 100, newest first): items moved away from this teacher since the request was submitted
--    (content 'transfer' events whose from.author_id is the teacher, the item no longer theirs): item_id, kind, title, to ('mcy' or
--    'teacher', never who) and at. Execute later clears from.author_id in those events, together with the request's teacher_id.
--  * summary counts every item of the teacher (courses, lessons, reading_units, visible, hidden, pending_review) and transferred.
--  * No email, no account id, no learner record, nothing about another teacher's items.
do $guard$
begin
  if pg_catalog.to_regclass('private.mcy_teacher_deletion_requests') is null
    or pg_catalog.to_regprocedure('private.mcy_live_require_owner(uuid)') is null
    or pg_catalog.to_regprocedure('private.mcy_content_effective(text,text)') is null
    or pg_catalog.to_regprocedure('public.mcy_content_transfer_owner(uuid,text[],uuid)') is null then
    raise exception 'lc3d l1: prerequisites missing (20261210163215 first)' using errcode = '55000';
  end if;
  if pg_catalog.to_regprocedure('public.mcy_owner_teacher_deletion_content(uuid,uuid,text,integer)') is not null then
    raise exception 'lc3d l1: already applied' using errcode = '55000';
  end if;
end $guard$;

-- Helpers: callable by nobody (revoked below), used only by the RPC.
-- The teacher's top-level rows with their rank and sort title (latest version title; '' when an item has no version).
create function private.mcy_lc3d_top(p_teacher uuid) returns table (item_id text, kind text, rank integer, title text)
language sql stable set search_path = '' as $$
  with mine as (
    select i.item_id, i.kind, coalesce(v.title, '') as title, v.payload
    from private.mcy_content_items i
    left join lateral (select w.title, w.payload from private.mcy_content_versions w where w.item_id = i.item_id order by w.seq desc limit 1) v on true
    where i.author_kind = 'teacher' and i.author_id = p_teacher and i.kind in ('video_lesson', 'course_group', 'reading_unit')),
  in_course as (
    select distinct l.value as item_id from mine c
    cross join lateral pg_catalog.jsonb_array_elements_text(case when pg_catalog.jsonb_typeof(c.payload -> 'lessonIds') = 'array'
      then c.payload -> 'lessonIds' else '[]'::jsonb end) l
    where c.kind = 'course_group')
  select m.item_id, m.kind, case m.kind when 'course_group' then 0 when 'video_lesson' then 1 else 2 end, m.title
  from mine m
  where m.kind <> 'video_lesson' or not exists (select 1 from in_course x where x.item_id = m.item_id)
$$;

-- One row: the latest version, its review decision, the highest approved and the highest learner-visible version, the switch.
-- A course row also carries the teacher's own lessons in course order (at most 100) and a count of the other lessons.
create function private.mcy_lc3d_row(p_item text, p_teacher uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('item_id', i.item_id, 'kind', i.kind, 'title', coalesce(v.title, ''), 'latest_seq', v.seq,
      'latest_status', v.status,
      'latest_decision', (select s.decision from private.mcy_content_review_states s where s.candidate_id = v.item_id and s.content_version = v.content_hash),
      'approved_seq', (select max(a.seq) from private.mcy_content_versions a join private.mcy_content_review_states s
        on s.candidate_id = a.item_id and s.content_version = a.content_hash and s.decision = 'approved' where a.item_id = i.item_id),
      'shown_seq', x.shown_seq, 'learner_visible', x.shown_seq is not null,
      'visible', exists (select 1 from private.mcy_content_visibility z where z.item_id = i.item_id and z.visible))
    || case when i.kind = 'course_group' then jsonb_build_object(
      'lessons', coalesce((select jsonb_agg(private.mcy_lc3d_row(l.value, p_teacher) order by l.ord)
        from pg_catalog.jsonb_array_elements_text(c.ids) with ordinality l(value, ord)
        where l.ord <= 100 and exists (select 1 from private.mcy_content_items o where o.item_id = l.value and o.kind = 'video_lesson'
          and o.author_kind = 'teacher' and o.author_id = p_teacher)), '[]'::jsonb),
      'other_lessons', (select count(*)::integer from pg_catalog.jsonb_array_elements_text(c.ids) l
        where not exists (select 1 from private.mcy_content_items o where o.item_id = l.value and o.kind = 'video_lesson'
          and o.author_kind = 'teacher' and o.author_id = p_teacher)))
      else '{}'::jsonb end
  from private.mcy_content_items i
  left join lateral (select w.* from private.mcy_content_versions w where w.item_id = i.item_id order by w.seq desc limit 1) v on true
  cross join lateral (select max(a.seq) as shown_seq from private.mcy_content_versions a
    where a.item_id = i.item_id and private.mcy_content_effective(a.item_id, a.content_hash)) x
  cross join lateral (select case when pg_catalog.jsonb_typeof(v.payload -> 'lessonIds') = 'array' then v.payload -> 'lessonIds'
    else '[]'::jsonb end as ids) c
  where i.item_id = p_item
$$;

create function public.mcy_owner_teacher_deletion_content(p_actor uuid, p_request_id uuid, p_cursor text, p_limit integer) returns jsonb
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
    return jsonb_build_object('ok', true, 'request_id', r.id, 'open', false, 'rows', '[]'::jsonb, 'next_cursor', null,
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
  return jsonb_build_object('ok', true, 'request_id', r.id, 'open', true,
    'rows', coalesce((select jsonb_agg(private.mcy_lc3d_row(x.id, r.teacher_id) order by x.ord)
      from pg_catalog.unnest(v_ids) with ordinality x(id, ord)), '[]'::jsonb),
    'next_cursor', v_next,
    'transferred', case when p_cursor is null then v_transferred else '[]'::jsonb end,
    'summary', v_summary || jsonb_build_object('transferred', v_moved));
end $$;

revoke all on function private.mcy_lc3d_top(uuid), private.mcy_lc3d_row(text, uuid) from public, anon, authenticated, service_role;
revoke all on function public.mcy_owner_teacher_deletion_content(uuid, uuid, text, integer) from public, anon, authenticated, service_role;
grant execute on function public.mcy_owner_teacher_deletion_content(uuid, uuid, text, integer) to service_role;
comment on function public.mcy_owner_teacher_deletion_content(uuid, uuid, text, integer) is
  'LC3d: Owner reads, page by page, the content the teacher of an open deletion request still authors, and what moved away since it was submitted. Read only.';
