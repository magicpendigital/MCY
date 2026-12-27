-- Teachers write new reading lessons, drop drafts they never sent, and the Owner can remove a lesson learners never saw
-- (plan plans/active/2026-12-26-bai-doc-moi-giang-vien.md, boards BD-5 and BD-6, Owner 26/12). Text only; images are a later change.
--
-- What changes:
--   * flag `teacher_reading_create` (off): while off, nobody can create a reading lesson and the button stays hidden.
--   * mcy_reading_create_state / mcy_reading_unit_create: an active teacher creates their own lesson. The database sets the lesson id,
--     revision, language and an empty media list; a repeated request id never makes a second lesson.
--   * mcy_content_discard_draft: the teacher removes the drafts above their last sent version (the whole lesson when none was sent).
--     Deleting versions stays refused everywhere else.
--   * mcy_content_delete_unshown: the Owner removes a reading lesson that no learner could ever have seen.
-- Expand-only for tables and functions. It edits one trigger function in place (drift guard below) and widens one check.

do $pre$
begin
  if pg_catalog.to_regclass('private.mcy_content_items') is null or pg_catalog.to_regclass('private.mcy_content_versions') is null
     or pg_catalog.to_regclass('private.mcy_reading_publication') is null or pg_catalog.to_regclass('private.feature_flags') is null
     or pg_catalog.to_regprocedure('public.mcy_content_save_version(uuid,text,text,text,jsonb,integer)') is null
     or pg_catalog.to_regprocedure('private.mcy_content_versions_guard()') is null
     or not exists (select 1 from pg_catalog.pg_attribute a where a.attrelid = 'private.mcy_reading_publication'::pg_catalog.regclass
       and a.attname = 'web_visible' and not a.attisdropped) then
    raise exception 'teacher_reading_new_drift: a required object is missing' using errcode = '55000';
  end if;
  if pg_catalog.to_regprocedure('public.mcy_reading_unit_create(uuid,text,jsonb,uuid)') is not null then
    raise exception 'teacher_reading_new_drift: already applied' using errcode = '55000';
  end if;
end
$pre$;

-- 1. The switch. The Owner turns it on after trying the screen (plan section 12).
insert into private.feature_flags (flag_key, description, enabled)
values ('teacher_reading_create', 'When on, an active teacher can create a new reading lesson. Owner decision; default off.', false);

-- 2. The history keeps who removed what and when, without any text of the lesson.
do $kind$
begin
  if (select pg_catalog.pg_get_constraintdef(c.oid) from pg_catalog.pg_constraint c
      where c.conrelid = 'private.mcy_content_events'::pg_catalog.regclass and c.conname = 'mcy_content_events_kind_check')
     is distinct from $def$CHECK ((kind = ANY (ARRAY['save'::text, 'submit'::text, 'import'::text, 'transfer'::text])))$def$ then
    raise exception 'teacher_reading_new_drift: the content event kinds changed' using errcode = '55000';
  end if;
end
$kind$;
alter table private.mcy_content_events drop constraint mcy_content_events_kind_check;
alter table private.mcy_content_events add constraint mcy_content_events_kind_check
  check (kind in ('save', 'submit', 'import', 'transfer', 'discard'));

-- 3. The one narrow way to delete a version: the two functions below name the lesson for this transaction only. Clients and
--    service_role have no table privilege at all, so naming it is not a permission by itself.
do $guard$
declare def text; old_line text; new_block text;
begin
  old_line := $t$if tg_op = 'DELETE' then raise exception using errcode = '42501', message = 'content_versions_are_immutable'; end if;$t$;
  new_block := $t$if tg_op = 'DELETE' then
    if pg_catalog.current_setting('mcy.content_remove', true) = old.item_id
       and exists (select 1 from private.mcy_content_items i where i.item_id = old.item_id and i.kind = 'reading_unit')
       and (old.status = 'draft' or pg_catalog.current_setting('mcy.content_remove_mode', true) = 'unshown') then return old; end if;
    raise exception using errcode = '42501', message = 'content_versions_are_immutable';
  end if;$t$;
  def := pg_catalog.pg_get_functiondef('private.mcy_content_versions_guard()'::pg_catalog.regprocedure);
  if (pg_catalog.length(def) - pg_catalog.length(pg_catalog.replace(def, old_line, ''))) <> pg_catalog.length(old_line) then
    raise exception 'teacher_reading_new_drift: the version guard changed' using errcode = '55000';
  end if;
  execute pg_catalog.replace(def, old_line, new_block);
end
$guard$;

-- 4. Helpers (no role may execute them directly).
create function private.mcy_reading_create_enabled() returns boolean language sql stable set search_path = '' as $$
  select coalesce((select f.enabled and f.status = 'active' from private.feature_flags f where f.flag_key = 'teacher_reading_create'), false)
$$;

-- Lessons one teacher may hold. Removing a draft lesson gives the place back.
create function private.mcy_reading_unit_limit() returns integer language sql immutable set search_path = '' as $$ select 30 $$;

-- Whether a learner could ever have seen the lesson: shipped with the app, switched on in the app or on the web at any time,
-- or saved by a learner.
create function private.mcy_reading_ever_shown(p_item_id text) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from private.mcy_content_versions v where v.item_id = p_item_id and v.origin = 'imported')
    or exists (select 1 from private.mcy_reading_publication p where p.candidate_id = p_item_id and (p.visible or p.web_visible))
    or exists (select 1 from private.mcy_reading_publication_events e where e.candidate_id = p_item_id
      and (e.payload->>'visible' = 'true' or e.payload->>'web_visible' = 'true'))
    or exists (select 1 from private.mcy_content_visibility c where c.item_id = p_item_id and c.visible)
    or exists (select 1 from private.saved_lessons s where s.lesson_id = p_item_id)
$$;

-- 5. RPCs.
create function public.mcy_reading_create_state(p_actor_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text; sent jsonb; shown jsonb;
begin
  r := private.mcy_content_review_actor(p_actor_id);
  if r <> 'teacher' then return pg_catalog.jsonb_build_object('allowed', false); end if;
  -- The last version of each own lesson that reached the Owner, so the screen can say what dropping a draft removes.
  select coalesce(pg_catalog.jsonb_object_agg(x.item_id, x.seq), '{}'::jsonb) into sent from (
    select v.item_id, pg_catalog.max(v.seq) as seq from private.mcy_content_versions v
    join private.mcy_content_items i on i.item_id = v.item_id
    where i.kind = 'reading_unit' and i.author_kind = 'teacher' and i.author_id = p_actor_id and v.status = 'submitted'
    group by v.item_id) x;
  -- And the version readers have now, if any.
  select coalesce(pg_catalog.jsonb_object_agg(x.item_id, x.seq), '{}'::jsonb) into shown from (
    select v.item_id, pg_catalog.max(v.seq) as seq from private.mcy_content_versions v
    join private.mcy_content_items i on i.item_id = v.item_id
    join private.mcy_reading_publication p on p.candidate_id = v.item_id and p.content_version = v.content_hash and (p.visible or p.web_visible)
    where i.kind = 'reading_unit' and i.author_kind = 'teacher' and i.author_id = p_actor_id and v.status = 'submitted'
    group by v.item_id) x;
  if not private.mcy_reading_create_enabled() then return pg_catalog.jsonb_build_object('allowed', false, 'sent', sent, 'shown', shown); end if;
  return pg_catalog.jsonb_build_object('allowed', true, 'sent', sent, 'shown', shown,
    'author_name', (select nullif(pg_catalog.btrim(t.public_name), '') from public.teachers t where t.user_id = p_actor_id and t.active),
    'count', (select pg_catalog.count(*) from private.mcy_content_items i where i.kind = 'reading_unit' and i.author_kind = 'teacher' and i.author_id = p_actor_id),
    'limit', private.mcy_reading_unit_limit());
end $$;

create function public.mcy_reading_unit_create(p_actor_id uuid, p_title text, p_payload jsonb, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text; id text; h text; body jsonb; prior text; cur integer;
begin
  r := private.mcy_content_review_actor(p_actor_id);
  if r <> 'teacher' then raise exception using errcode = '42501', message = 'content_kind_not_allowed'; end if;
  if p_request_id is null or p_title is null or pg_catalog.length(pg_catalog.btrim(p_title)) not between 1 and 200
     or p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object'
     or pg_catalog.jsonb_typeof(p_payload->'steps') is distinct from 'array'
     or pg_catalog.jsonb_array_length(p_payload->'steps') not between 1 and 40
     or coalesce(p_payload->'stopGuidance', '""'::jsonb) in ('""'::jsonb, '[]'::jsonb, 'null'::jsonb)
     or p_payload ?| array['unitId', 'revision', 'locale', 'media', 'readTimeNote', 'productionStatus', 'blockers']
     or pg_catalog.jsonb_path_exists(p_payload, '$.steps[*].mediaIds') then
    raise exception using errcode = '22023', message = 'invalid_content';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-content-actor:' || p_actor_id::text, 0));
  r := private.mcy_content_review_actor(p_actor_id);
  if r <> 'teacher' then raise exception using errcode = '42501', message = 'content_kind_not_allowed'; end if;
  if not private.mcy_reading_create_enabled() then raise exception using errcode = '42501', message = 'reading_create_disabled'; end if;
  -- A repeated request (the answer was lost, the teacher pressed again) writes to the lesson it already made.
  select e.item_id into prior from private.mcy_content_events e join private.mcy_content_items i on i.item_id = e.item_id
    where e.actor_id = p_actor_id and e.kind = 'save' and e.payload->>'request_id' = p_request_id::text limit 1;
  id := coalesce(prior, private.mcy_content_prefix('reading_unit') || pg_catalog.substr(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 16));
  body := p_payload || pg_catalog.jsonb_build_object('unitId', id, 'revision', 'r1', 'locale', 'vi-VN', 'media', '[]'::jsonb, 'title', pg_catalog.btrim(p_title));
  -- The same limit a later save applies to the stored text.
  if pg_catalog.octet_length(body::text) > 24000 then raise exception using errcode = '22023', message = 'invalid_content'; end if;
  if prior is not null then
    select coalesce(pg_catalog.max(v.seq), 0) into cur from private.mcy_content_versions v where v.item_id = prior;
    return public.mcy_content_save_version(p_actor_id, prior, 'reading_unit', p_title, body, cur);
  end if;
  perform private.mcy_content_event_limit(p_actor_id, 200);
  if (select pg_catalog.count(*) from private.mcy_content_events e where e.actor_id = p_actor_id and e.kind = 'save'
      and e.occurred_at > pg_catalog.clock_timestamp() - interval '24 hours') >= 40 then
    raise exception using errcode = 'PT429', message = 'content_limit_reached';
  end if;
  if (select pg_catalog.count(*) from private.mcy_content_items i where i.kind = 'reading_unit' and i.author_kind = 'teacher'
      and i.author_id = p_actor_id) >= private.mcy_reading_unit_limit() then
    raise exception using errcode = 'PT429', message = 'reading_unit_limit_reached';
  end if;
  h := private.mcy_content_hash('reading_unit', pg_catalog.btrim(p_title), body);
  insert into private.mcy_content_items(item_id, kind, author_kind, author_id, created_by) values (id, 'reading_unit', 'teacher', p_actor_id, p_actor_id);
  insert into private.mcy_content_versions(item_id, seq, content_hash, title, payload, created_by)
    values (id, 1, h, pg_catalog.btrim(p_title), body, p_actor_id);
  insert into private.mcy_content_events(actor_id, item_id, seq, kind, payload)
    values (p_actor_id, id, 1, 'save', pg_catalog.jsonb_build_object('content_hash', h, 'kind', 'reading_unit', 'request_id', p_request_id));
  return pg_catalog.jsonb_build_object('item_id', id, 'kind', 'reading_unit', 'seq', 1, 'content_hash', h, 'status', 'draft', 'unchanged', false);
end $$;

-- Removes the drafts above the last sent version; the whole lesson when nothing was ever sent. Sent versions are never touched.
create function public.mcy_content_discard_draft(p_actor_id uuid, p_item_id text, p_expected_seq integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text; it private.mcy_content_items%rowtype; v private.mcy_content_versions%rowtype; floor_seq integer; removed integer; whole boolean;
begin
  r := private.mcy_content_review_actor(p_actor_id);
  if p_item_id is null or p_item_id !~ '^[a-z0-9_-]{1,80}$' or p_expected_seq is null or p_expected_seq < 1 then
    raise exception using errcode = '22023', message = 'invalid_content';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-content-actor:' || p_actor_id::text, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-content-item:' || p_item_id, 0));
  r := private.mcy_content_review_actor(p_actor_id);
  select * into it from private.mcy_content_items where item_id = p_item_id for update;
  if not found then raise exception using errcode = '22023', message = 'content_item_not_found'; end if;
  if r <> 'teacher' or it.kind <> 'reading_unit' or it.author_kind <> 'teacher' or it.author_id is distinct from p_actor_id then
    raise exception using errcode = '42501', message = 'content_review_access_required';
  end if;
  select * into v from private.mcy_content_versions where item_id = p_item_id order by seq desc limit 1 for update;
  if not found or v.seq <> p_expected_seq then raise exception using errcode = 'PT409', message = 'content_conflict'; end if;
  if v.status <> 'draft' then raise exception using errcode = '22023', message = 'draft_already_sent'; end if;
  perform private.mcy_content_event_limit(p_actor_id, 200);
  select coalesce(pg_catalog.max(x.seq), 0) into floor_seq from private.mcy_content_versions x where x.item_id = p_item_id and x.status = 'submitted';
  whole := floor_seq = 0;
  -- A lesson learners could have seen (shipped with the app, switched on, saved) is switched off by the Owner, never removed.
  if whole and private.mcy_reading_ever_shown(p_item_id) then raise exception using errcode = 'PT409', message = 'content_was_shown'; end if;
  -- A review decision for text that only these drafts hold means it did reach the Owner: keep it.
  if exists (select 1 from private.mcy_content_review_states s
      join private.mcy_content_versions d on d.item_id = s.candidate_id and d.content_hash = s.content_version and d.seq > floor_seq
      where s.candidate_id = p_item_id
        and not exists (select 1 from private.mcy_content_versions k where k.item_id = p_item_id and k.content_hash = s.content_version and k.seq <= floor_seq)) then
    raise exception using errcode = '22023', message = 'draft_already_sent';
  end if;
  delete from private.mcy_content_notes n where n.item_id = p_item_id and (whole or n.seq > floor_seq);
  delete from private.mcy_content_share_notes n where n.item_id = p_item_id and n.seq > floor_seq;
  perform pg_catalog.set_config('mcy.content_remove', p_item_id, true);
  delete from private.mcy_content_versions x where x.item_id = p_item_id and x.seq > floor_seq;
  get diagnostics removed = row_count;
  perform pg_catalog.set_config('mcy.content_remove', '', true);
  if whole then
    -- What the Owner may have attached to a draft they had not been sent (never shown: checked above).
    delete from private.mcy_content_share_events e where e.item_id = p_item_id;
    delete from private.mcy_content_shares s where s.item_id = p_item_id;
    delete from private.mcy_content_expert_review x where x.item_id = p_item_id;
    delete from private.mcy_content_visibility c where c.item_id = p_item_id;
    delete from private.mcy_content_items i where i.item_id = p_item_id;
  end if;
  insert into private.mcy_content_events(actor_id, item_id, seq, kind, payload)
    values (p_actor_id, p_item_id, floor_seq + 1, 'discard',
      pg_catalog.jsonb_build_object('versions', removed, 'images', 0, 'item_removed', whole));
  return pg_catalog.jsonb_build_object('item_id', p_item_id, 'removed_versions', removed, 'item_removed', whole, 'latest_seq', floor_seq);
end $$;

-- The Owner removes a reading lesson no learner could ever have seen. Review decisions and their history stay.
create function public.mcy_content_delete_unshown(p_actor_id uuid, p_item_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare it private.mcy_content_items%rowtype; removed integer;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  if p_item_id is null or p_item_id !~ '^[a-z0-9_-]{1,80}$' then raise exception using errcode = '22023', message = 'invalid_content'; end if;
  -- Same order as the functions that switch a lesson on, so it cannot be switched on while it is being removed.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-display-config', 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-reading-publication', 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-content-item:' || p_item_id, 0));
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  select * into it from private.mcy_content_items where item_id = p_item_id for update;
  if not found then raise exception using errcode = '22023', message = 'content_item_not_found'; end if;
  if it.kind <> 'reading_unit' then raise exception using errcode = '22023', message = 'invalid_content'; end if;
  if private.mcy_reading_ever_shown(p_item_id) then raise exception using errcode = 'PT409', message = 'content_was_shown'; end if;
  perform private.mcy_content_event_limit(p_actor_id, 200);
  delete from private.mcy_content_notes n where n.item_id = p_item_id;
  delete from private.mcy_content_share_notes n where n.item_id = p_item_id;
  delete from private.mcy_content_share_events e where e.item_id = p_item_id;
  delete from private.mcy_content_shares s where s.item_id = p_item_id;
  delete from private.mcy_content_expert_review x where x.item_id = p_item_id;
  delete from private.mcy_content_visibility c where c.item_id = p_item_id;
  delete from private.mcy_reading_publication p where p.candidate_id = p_item_id;
  perform pg_catalog.set_config('mcy.content_remove', p_item_id, true);
  perform pg_catalog.set_config('mcy.content_remove_mode', 'unshown', true);
  delete from private.mcy_content_versions v where v.item_id = p_item_id;
  get diagnostics removed = row_count;
  perform pg_catalog.set_config('mcy.content_remove', '', true);
  perform pg_catalog.set_config('mcy.content_remove_mode', '', true);
  delete from private.mcy_content_items i where i.item_id = p_item_id;
  insert into private.mcy_content_events(actor_id, item_id, seq, kind, payload)
    values (p_actor_id, p_item_id, 1, 'discard', pg_catalog.jsonb_build_object('versions', removed, 'images', 0, 'item_removed', true, 'by', 'owner'));
  return pg_catalog.jsonb_build_object('item_id', p_item_id, 'removed_versions', removed, 'item_removed', true);
end $$;

revoke all on function private.mcy_reading_create_enabled(), private.mcy_reading_unit_limit(), private.mcy_reading_ever_shown(text)
  from public, anon, authenticated, service_role;
revoke all on function public.mcy_reading_create_state(uuid), public.mcy_reading_unit_create(uuid,text,jsonb,uuid),
  public.mcy_content_discard_draft(uuid,text,integer), public.mcy_content_delete_unshown(uuid,text) from public, anon, authenticated;
grant execute on function public.mcy_reading_create_state(uuid), public.mcy_reading_unit_create(uuid,text,jsonb,uuid),
  public.mcy_content_discard_draft(uuid,text,integer), public.mcy_content_delete_unshown(uuid,text) to service_role;
