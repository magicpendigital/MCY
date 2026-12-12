-- ROLLBACK of supabase/migrations/20261212122817_lc3d_content_list_leaver_id.sql (plan plans/active/2026-12-12-lc3d-leaver-id-and-republish.md).
-- NOT a migration; run only on the Owner's request. The Edge need not be reverted with it: the new Edge accepts the answer with or without teacher_id.
-- It restores the body applied by 20261211190055 (key teacher_id gone). create or replace keeps owner, ACL and comment.
-- Guard (R3 review L-1): runs only over the body C installs (md5 a5188a1689c52e8fc22fabf9d6c94d3a); anything else -> 55000, no change.
-- Rolling back the database does not need the client or Edge reverted: both accept the answer with or without teacher_id.
do $guard$
declare
  v_fn regprocedure := pg_catalog.to_regprocedure('public.mcy_owner_teacher_deletion_content(uuid,uuid,text,integer)');
begin
  if v_fn is null or pg_catalog.md5(pg_catalog.pg_get_functiondef(v_fn)) is distinct from 'a5188a1689c52e8fc22fabf9d6c94d3a' then
    raise exception 'lc3d c rollback: public.mcy_owner_teacher_deletion_content is not the body of 20261212122817' using errcode = '55000';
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
