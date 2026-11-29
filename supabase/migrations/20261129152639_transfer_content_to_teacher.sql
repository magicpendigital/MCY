-- Owner 29/11 (plan plans/active/2026-11-29-transfer-lectures-to-teacher.md): the video lessons and courses the Owner imported
-- as MCY content only to test the app belong to the first teacher, who maintains and writes them from now on.
-- One Owner-only RPC moves MCY-authored video lessons and course groups to one active teacher. Nothing about the versions changes:
-- the content hash covers kind + title + payload only, so every existing review decision and visibility switch (both keyed by item id
-- and hash) keeps working exactly as before; this function never writes a review record. Active comment shares on a moved item end,
-- because the teacher is now its author. Every move is audited as a 'transfer' content event that carries the previous author, so the
-- move can be reversed from the audit rows. Expand-only: one CHECK widened (drift guarded); RPC security definer, empty search_path,
-- EXECUTE for service_role only, actor re-checked inside. Reading units and screen texts stay MCY content (a teacher may not author them).

do $migration$
declare v_constraint constant text := 'mcy_content_events_kind_check'; v_definition text;
begin
  select pg_catalog.pg_get_constraintdef(c.oid) into v_definition from pg_catalog.pg_constraint c
  where c.conrelid = 'private.mcy_content_events'::regclass and c.conname = v_constraint and c.contype = 'c';
  if v_definition is null or v_definition <> $$CHECK ((kind = ANY (ARRAY['save'::text, 'submit'::text, 'import'::text])))$$ then
    raise exception 'private.mcy_content_events kind check changed or missing; refusing to continue';
  end if;
  alter table private.mcy_content_events drop constraint mcy_content_events_kind_check;
  alter table private.mcy_content_events add constraint mcy_content_events_kind_check check (kind in ('save','submit','import','transfer'));
end
$migration$;

create function public.mcy_content_transfer_to_teacher(p_actor_id uuid, p_teacher_id uuid, p_item_ids text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare it private.mcy_content_items%rowtype; latest private.mcy_content_versions%rowtype; id text; ids text[]; moved integer := 0; same integer := 0;
  closed integer := 0; n integer; moved_ids text[] := '{}';
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  if p_teacher_id is null or p_teacher_id = p_actor_id or p_item_ids is null or pg_catalog.cardinality(p_item_ids) not between 1 and 100
    or exists (select 1 from pg_catalog.unnest(p_item_ids) x where x is null or x !~ '^[a-z0-9_-]{1,80}$')
    or (select count(distinct x) from pg_catalog.unnest(p_item_ids) x) <> pg_catalog.cardinality(p_item_ids) then
    raise exception using errcode = '22023', message = 'invalid_transfer';
  end if;
  select pg_catalog.array_agg(x order by x) into ids from pg_catalog.unnest(p_item_ids) x;
  perform pg_advisory_xact_lock(hashtextextended('mcy-content-actor:' || p_actor_id::text, 0));
  -- Lock in sorted order so two overlapping transfers cannot deadlock.
  foreach id in array ids loop perform pg_advisory_xact_lock(hashtextextended('mcy-content-item:' || id, 0)); end loop;
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  -- Verified, active teacher profile and role, and not an Owner.
  if not private.mcy_content_is_teacher(p_teacher_id) then raise exception using errcode = '22023', message = 'teacher_not_active'; end if;
  foreach id in array ids loop
    select * into it from private.mcy_content_items where item_id = id for update;
    if not found then raise exception using errcode = '22023', message = 'content_item_not_found'; end if;
    if it.kind not in ('video_lesson', 'course_group') then raise exception using errcode = '22023', message = 'content_kind_not_transferable'; end if;
    if it.author_kind = 'teacher' and it.author_id = p_teacher_id then same := same + 1; continue; end if;
    if it.author_kind <> 'mcy' then raise exception using errcode = '22023', message = 'content_not_mcy_authored'; end if;
    select * into latest from private.mcy_content_versions where item_id = id order by seq desc limit 1;
    update private.mcy_content_items set author_kind = 'teacher', author_id = p_teacher_id where item_id = id;
    insert into private.mcy_content_events(actor_id, item_id, seq, kind, payload)
      values (p_actor_id, id, latest.seq, 'transfer', jsonb_build_object('content_hash', latest.content_hash, 'kind', it.kind,
        'from', jsonb_build_object('author_kind', it.author_kind, 'author_id', it.author_id), 'to', jsonb_build_object('author_kind', 'teacher', 'author_id', p_teacher_id)));
    insert into private.mcy_content_share_events(actor_id, item_id, reviewer_id, active, expires_at)
      select p_actor_id, s.item_id, s.reviewer_id, false, s.expires_at from private.mcy_content_shares s where s.item_id = id and s.active;
    update private.mcy_content_shares set active = false, updated_at = clock_timestamp() where item_id = id and active;
    get diagnostics n = row_count; closed := closed + n;
    moved := moved + 1; moved_ids := moved_ids || id;
  end loop;
  return jsonb_build_object('moved', moved, 'already_theirs', same, 'shares_closed', closed, 'item_ids', moved_ids);
end $$;

revoke all on function public.mcy_content_transfer_to_teacher(uuid, uuid, text[]) from public, anon, authenticated;
grant execute on function public.mcy_content_transfer_to_teacher(uuid, uuid, text[]) to service_role;
