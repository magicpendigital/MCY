-- LOCAL CANDIDATE, not applied. Plan plans/active/2026-12-26-bai-doc-moi-giang-vien.md, PR A (Owner "Duyệt theo đề xuất" 26/12/2026 for
-- boards BD-5 and BD-6, questions 3 and 4: "Thêm nút bỏ nháp, và có thể xóa luôn khỏi hệ thống để giải phóng không gian lưu trữ trên server").
-- Apply only on the Owner's request in that task, after the exact-target review in docs/release/RELEASE_RUNBOOK.md; never `supabase db push`.
-- Rename this file to the remote version after the apply. Expand-only: nothing is dropped except the content-event CHECK, which is widened.
--
--   1) A teacher may CREATE a reading unit. The drift-guarded patch of public.mcy_content_save_version removes only the refusal
--      "reading unit and p_item_id is null" added by 20261130021317; the id is still generated here ('reading-' + 16 hex), the author is the
--      verified actor, the Owner still cannot create one here, and a new trigger caps the teacher at 20 reading units that have no sent version yet (PT429 content_limit_reached).
--   2) "Bỏ nháp": public.mcy_content_discard_draft deletes the versions of a reading unit the teacher owns that were never sent (status
--      'draft' and seq above the last submitted one), and the unit itself when no version was ever sent. A sent version can never be deleted:
--      private.mcy_content_versions_guard keeps refusing DELETE except for exactly that case, and only while the calling function has set the
--      transaction-local marker mcy.content_discard to the item id. public.mcy_content_discard_preview reads what a discard would remove.
--   3) "Xóa hẳn" (Owner only): public.mcy_content_purge removes a reading unit that was NEVER shown to learners: no publication row, no
--      publication event and no approved review for it. The guard re-checks those three conditions itself (marker mcy.content_purge), so a
--      wrong call of the function still cannot delete a shown unit. Review decisions that are not approvals and their audit rows are kept.
--   4) Both write one content event ('discard' / 'purge') with counts only: no title, no text.
-- All new functions: security definer, empty search_path, actor re-checked after the locks, EXECUTE for service_role only.

do $pre$
declare v_definition text; v_save text; v_old constant text := E'  if r = ''teacher'' and (p_kind not in (''video_lesson'', ''course_group'', ''reading_unit'') or (p_kind = ''reading_unit'' and p_item_id is null)) then raise exception using errcode = ''42501'', message = ''content_kind_not_allowed''; end if;';
  v_count integer;
begin
  if pg_catalog.to_regclass('private.mcy_content_items') is null or pg_catalog.to_regclass('private.mcy_content_versions') is null
     or pg_catalog.to_regclass('private.mcy_content_events') is null or pg_catalog.to_regclass('private.mcy_content_notes') is null
     or pg_catalog.to_regclass('private.mcy_content_shares') is null or pg_catalog.to_regclass('private.mcy_content_share_events') is null
     or pg_catalog.to_regclass('private.mcy_content_share_notes') is null or pg_catalog.to_regclass('private.mcy_content_visibility') is null
     or pg_catalog.to_regclass('private.mcy_content_expert_review') is null or pg_catalog.to_regclass('private.mcy_reading_publication') is null
     or pg_catalog.to_regclass('private.mcy_reading_publication_events') is null or pg_catalog.to_regclass('private.mcy_content_review_states') is null
     or pg_catalog.to_regprocedure('private.mcy_content_review_actor(uuid)') is null or pg_catalog.to_regprocedure('private.mcy_content_check_author(uuid,text,private.mcy_content_items)') is null
     or pg_catalog.to_regprocedure('private.mcy_content_event_limit(uuid,integer)') is null
     or pg_catalog.to_regprocedure('public.mcy_content_save_version(uuid,text,text,text,jsonb,integer)') is null
     or pg_catalog.to_regprocedure('private.mcy_content_versions_guard()') is null then
    raise exception 'teacher_reading_discard_drift: a required object is missing' using errcode = '55000';
  end if;
  if pg_catalog.to_regprocedure('public.mcy_content_discard_draft(uuid,text,integer)') is not null or pg_catalog.to_regprocedure('public.mcy_content_purge(uuid,text)') is not null then
    raise exception 'teacher_reading_discard_drift: the discard functions already exist' using errcode = '55000';
  end if;
  select pg_catalog.pg_get_constraintdef(c.oid) into v_definition from pg_catalog.pg_constraint c
  where c.conrelid = 'private.mcy_content_events'::regclass and c.conname = 'mcy_content_events_kind_check' and c.contype = 'c';
  if v_definition is distinct from $$CHECK ((kind = ANY (ARRAY['save'::text, 'submit'::text, 'import'::text, 'transfer'::text])))$$ then
    raise exception 'teacher_reading_discard_drift: the content event kind check changed' using errcode = '55000';
  end if;
  -- The guard is replaced below; refuse unless it is exactly the text this migration extends (as left by 20261210163215).
  if pg_catalog.md5(pg_catalog.pg_get_functiondef('private.mcy_content_versions_guard()'::regprocedure)) is distinct from '33aae2d5f4d9408250b86836d062f2e3' then
    raise exception 'teacher_reading_discard_drift: private.mcy_content_versions_guard changed' using errcode = '55000';
  end if;
  v_save := pg_catalog.pg_get_functiondef('public.mcy_content_save_version(uuid,text,text,text,jsonb,integer)'::regprocedure);
  v_count := (pg_catalog.length(v_save) - pg_catalog.length(pg_catalog.replace(v_save, v_old, ''))) / pg_catalog.length(v_old);
  if v_count <> 2 then
    raise exception 'teacher_reading_discard_drift: public.mcy_content_save_version changed (% teacher kind checks found, expected 2)', v_count using errcode = '55000';
  end if;
end
$pre$;

-- 1. Event kinds: 'discard' and 'purge'.
alter table private.mcy_content_events drop constraint mcy_content_events_kind_check;
alter table private.mcy_content_events add constraint mcy_content_events_kind_check check (kind in ('save','submit','import','transfer','discard','purge'));

-- 2. A teacher may create a reading unit (the refusal of a null item id goes; ownership of an existing item is still enforced).
do $patch$
declare
  v_oid oid := 'public.mcy_content_save_version(uuid,text,text,text,jsonb,integer)'::regprocedure; v_definition text;
  v_old constant text := E'  if r = ''teacher'' and (p_kind not in (''video_lesson'', ''course_group'', ''reading_unit'') or (p_kind = ''reading_unit'' and p_item_id is null)) then raise exception using errcode = ''42501'', message = ''content_kind_not_allowed''; end if;';
  -- A teacher may create a reading unit; nobody else may (the Owner imports reading units, as before).
  v_new constant text := E'  if (r = ''teacher'' and p_kind not in (''video_lesson'', ''course_group'', ''reading_unit'')) or (r <> ''teacher'' and p_kind = ''reading_unit'' and p_item_id is null) then raise exception using errcode = ''42501'', message = ''content_kind_not_allowed''; end if;';
begin
  v_definition := pg_catalog.pg_get_functiondef(v_oid);
  execute pg_catalog.replace(v_definition, v_old, v_new);
end
$patch$;

-- A teacher cannot pile up unsent lessons: at most 20 reading units without a sent version.
create function private.mcy_content_reading_draft_limit() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.kind = 'reading_unit' and new.author_kind = 'teacher' and (
    select count(*) from private.mcy_content_items i
    where i.kind = 'reading_unit' and i.author_id = new.author_id
      and not exists (select 1 from private.mcy_content_versions v where v.item_id = i.item_id and v.status = 'submitted')) >= 20 then
    raise exception using errcode = 'PT429', message = 'content_limit_reached';
  end if;
  return new;
end $$;
create trigger mcy_content_reading_draft_limit before insert on private.mcy_content_items
  for each row execute function private.mcy_content_reading_draft_limit();

-- 3. The guard: the original text, plus exactly two DELETE cases (each needs the function's own transaction-local marker).
create or replace function private.mcy_content_versions_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    -- Discard: a version that was never sent, above the last sent one.
    if old.status = 'draft' and old.submitted_at is null and pg_catalog.current_setting('mcy.content_discard', true) = old.item_id
      and old.seq > coalesce((select max(v.seq) from private.mcy_content_versions v where v.item_id = old.item_id and v.status = 'submitted'), 0) then
      return old;
    end if;
    -- Purge: a reading unit never shown to learners (no publication row or event, no approved review).
    if pg_catalog.current_setting('mcy.content_purge', true) = old.item_id
      and exists (select 1 from private.mcy_content_items i where i.item_id = old.item_id and i.kind = 'reading_unit')
      and not exists (select 1 from private.mcy_reading_publication p where p.candidate_id = old.item_id)
      and not exists (select 1 from private.mcy_reading_publication_events e where e.candidate_id = old.item_id)
      and not exists (select 1 from private.mcy_content_review_states s where s.candidate_id = old.item_id and s.decision = 'approved') then
      return old;
    end if;
    raise exception using errcode = '42501', message = 'content_versions_are_immutable';
  end if;
  if new.item_id is distinct from old.item_id or new.seq is distinct from old.seq or new.content_hash is distinct from old.content_hash
    or new.title is distinct from old.title or new.payload is distinct from old.payload or new.origin is distinct from old.origin
    or (new.created_by is distinct from old.created_by
        and not (new.created_by is null and old.created_by is not null
          and not exists (select 1 from auth.users u where u.id = old.created_by)
          and exists (select 1 from private.mcy_teacher_deletion_requests r where r.teacher_id = old.created_by and r.status = 'executing'
            and r.id::text = pg_catalog.current_setting('mcy.teacher_deletion', true))))
    or new.created_at is distinct from old.created_at
    or not (old.status = new.status or (old.status = 'draft' and new.status = 'submitted')) then
    raise exception using errcode = '42501', message = 'content_versions_are_immutable';
  end if;
  return new;
end $$;

-- 4. What a discard would remove (read only; the same actor and ownership rules as the discard itself).
create function public.mcy_content_discard_preview(p_actor_id uuid, p_item_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text; it private.mcy_content_items%rowtype; cur integer; sent integer;
begin
  r := private.mcy_content_review_actor(p_actor_id);
  if r <> 'teacher' then raise exception using errcode = '42501', message = 'content_access_required'; end if;
  if p_item_id is null or p_item_id !~ '^[a-z0-9_-]{1,80}$' then raise exception using errcode = '22023', message = 'invalid_content'; end if;
  select * into it from private.mcy_content_items where item_id = p_item_id;
  if not found then raise exception using errcode = '22023', message = 'content_item_not_found'; end if;
  perform private.mcy_content_check_author(p_actor_id, r, it);
  if it.kind <> 'reading_unit' then raise exception using errcode = '22023', message = 'content_kind_mismatch'; end if;
  select coalesce(max(seq), 0) into cur from private.mcy_content_versions where item_id = p_item_id;
  select coalesce(max(seq), 0) into sent from private.mcy_content_versions where item_id = p_item_id and status = 'submitted';
  return jsonb_build_object('item_id', p_item_id, 'latest_seq', cur, 'sent_seq', sent, 'drafts', cur - sent, 'removes_item', sent = 0 and cur > 0);
end $$;

-- 5. "Bỏ nháp".
create function public.mcy_content_discard_draft(p_actor_id uuid, p_item_id text, p_expected_seq integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text; it private.mcy_content_items%rowtype; cur integer; sent integer; n integer; removed boolean := false;
begin
  r := private.mcy_content_review_actor(p_actor_id);
  if r <> 'teacher' then raise exception using errcode = '42501', message = 'content_access_required'; end if;
  if p_item_id is null or p_item_id !~ '^[a-z0-9_-]{1,80}$' or p_expected_seq is null or p_expected_seq < 1 then
    raise exception using errcode = '22023', message = 'invalid_content';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('mcy-content-actor:' || p_actor_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('mcy-content-item:' || p_item_id, 0));
  r := private.mcy_content_review_actor(p_actor_id);
  if r <> 'teacher' then raise exception using errcode = '42501', message = 'content_access_required'; end if;
  select * into it from private.mcy_content_items where item_id = p_item_id for update;
  if not found then raise exception using errcode = '22023', message = 'content_item_not_found'; end if;
  perform private.mcy_content_check_author(p_actor_id, r, it);
  if it.kind <> 'reading_unit' then raise exception using errcode = '22023', message = 'content_kind_mismatch'; end if;
  select coalesce(max(seq), 0) into cur from private.mcy_content_versions where item_id = p_item_id;
  if cur <> p_expected_seq then raise exception using errcode = 'PT409', message = 'content_conflict'; end if;
  select coalesce(max(seq), 0) into sent from private.mcy_content_versions where item_id = p_item_id and status = 'submitted';
  if sent >= cur then raise exception using errcode = '22023', message = 'content_not_draft'; end if;
  perform private.mcy_content_event_limit(p_actor_id, 200);
  perform pg_catalog.set_config('mcy.content_discard', p_item_id, true);
  begin
    delete from private.mcy_content_versions where item_id = p_item_id and seq > sent and status = 'draft';
    get diagnostics n = row_count;
    if sent = 0 then
      delete from private.mcy_content_items where item_id = p_item_id;
      removed := true;
    end if;
  exception when foreign_key_violation then
    raise exception using errcode = 'PT409', message = 'content_has_history';
  end;
  perform pg_catalog.set_config('mcy.content_discard', '', true);
  insert into private.mcy_content_events(actor_id, item_id, seq, kind, payload)
    values (p_actor_id, p_item_id, cur, 'discard', jsonb_build_object('versions', n, 'removed_item', removed, 'sent_seq', sent));
  return jsonb_build_object('item_id', p_item_id, 'versions_removed', n, 'removed_item', removed, 'latest_seq', sent);
end $$;

-- 6. "Xóa hẳn" (Owner only): a reading unit that learners never saw.
create function public.mcy_content_purge(p_actor_id uuid, p_item_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare it private.mcy_content_items%rowtype; cur integer; sent integer; n integer;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  if p_item_id is null or p_item_id !~ '^[a-z0-9_-]{1,80}$' then raise exception using errcode = '22023', message = 'invalid_content'; end if;
  perform pg_advisory_xact_lock(hashtextextended('mcy-content-actor:' || p_actor_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('mcy-content-item:' || p_item_id, 0));
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  select * into it from private.mcy_content_items where item_id = p_item_id for update;
  if not found then raise exception using errcode = '22023', message = 'content_item_not_found'; end if;
  if it.kind <> 'reading_unit' then raise exception using errcode = '22023', message = 'content_kind_mismatch'; end if;
  if exists (select 1 from private.mcy_reading_publication p where p.candidate_id = p_item_id)
    or exists (select 1 from private.mcy_reading_publication_events e where e.candidate_id = p_item_id)
    or exists (select 1 from private.mcy_content_review_states s where s.candidate_id = p_item_id and s.decision = 'approved') then
    raise exception using errcode = 'PT409', message = 'content_was_shown';
  end if;
  perform private.mcy_content_event_limit(p_actor_id, 200);
  select coalesce(max(seq), 0), coalesce(max(seq) filter (where status = 'submitted'), 0) into cur, sent from private.mcy_content_versions where item_id = p_item_id;
  perform pg_catalog.set_config('mcy.content_purge', p_item_id, true);
  begin
    delete from private.mcy_content_share_notes where item_id = p_item_id;
    delete from private.mcy_content_notes where item_id = p_item_id;
    delete from private.mcy_content_share_events where item_id = p_item_id;
    delete from private.mcy_content_shares where item_id = p_item_id;
    delete from private.mcy_content_visibility where item_id = p_item_id;
    delete from private.mcy_content_expert_review where item_id = p_item_id;
    delete from private.mcy_content_versions where item_id = p_item_id;
    get diagnostics n = row_count;
    delete from private.mcy_content_items where item_id = p_item_id;
  exception when foreign_key_violation then
    raise exception using errcode = 'PT409', message = 'content_has_history';
  end;
  perform pg_catalog.set_config('mcy.content_purge', '', true);
  insert into private.mcy_content_events(actor_id, item_id, seq, kind, payload)
    values (p_actor_id, p_item_id, cur, 'purge', jsonb_build_object('versions', n, 'sent_seq', sent, 'author_kind', it.author_kind));
  return jsonb_build_object('item_id', p_item_id, 'versions_removed', n);
end $$;

revoke all on function private.mcy_content_reading_draft_limit() from public, anon, authenticated, service_role;
revoke all on function public.mcy_content_discard_preview(uuid, text), public.mcy_content_discard_draft(uuid, text, integer), public.mcy_content_purge(uuid, text)
  from public, anon, authenticated;
grant execute on function public.mcy_content_discard_preview(uuid, text), public.mcy_content_discard_draft(uuid, text, integer), public.mcy_content_purge(uuid, text)
  to service_role;
