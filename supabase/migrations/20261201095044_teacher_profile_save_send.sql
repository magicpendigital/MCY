-- Wave B, fix B5 (Owner 1/12, plan plans/active/2026-12-01-teacher-profile-save-is-send.md, canvas B5/B6 approved 1/12):
-- "save is send". A teacher no longer has a separate submit step:
--  * mcy_teacher_profile_save_send saves the draft and, when the draft holds every required field, submits it in the same call
--    (the waiting version is replaced by the newest, as before). Past the daily limit (10 versions in 24 hours, Owner decision 3)
--    the draft is still saved and the caller is told to send again later. Nothing is approved here: the Owner still decides.
--  * mcy_teacher_profile_status answers "is my page shown to learners, and what is missing": profile state, portrait, certificates,
--    and how many shown courses carry the teacher's name. Flags and counts only: no profile text beyond the Owner's note to the
--    teacher, no learner data, no email, no file path. A teacher reads their own; the Owner reads any teacher's.
--  * One data step (Owner decision 2): a saved draft that holds every required field, from an active teacher who never submitted
--    any version, becomes a pending version, with an audit event per teacher. Nothing is approved or shown by it.
-- Expand-only: two new functions, security definer with an empty search_path, EXECUTE for service_role only, actor re-checked
-- inside. It calls the B1 save and submit functions unchanged, so a DRIFT GUARD checks the submit function still holds the
-- Owner's limit and the error names this change relies on.
do $guard$
declare def text;
begin
  select pg_get_functiondef('public.mcy_teacher_profile_submit(uuid,integer)'::regprocedure) into def;
  if def is null
    or length(def) - length(replace(def, 'interval ''24 hours'') >= 10', '')) <> length('interval ''24 hours'') >= 10')
    or position('profile_limit_reached' in def) = 0 or position('profile_unchanged' in def) = 0
    or to_regprocedure('public.mcy_teacher_profile_save(uuid,jsonb,integer)') is null
    or to_regprocedure('private.mcy_teacher_profile_valid(jsonb,boolean)') is null then
    raise exception using errcode = '55000', message = 'profile_submit_drift';
  end if;
end $guard$;

-- 1. Save, then send when complete. One call, one transaction; only the send part is undone when the send is refused.
create function public.mcy_teacher_profile_save_send(p_actor_id uuid, p_payload jsonb, p_expected_revision integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare saved jsonb; sent jsonb; rev integer;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'teacher' then raise exception using errcode = '42501', message = 'active_teacher_required'; end if;
  saved := public.mcy_teacher_profile_save(p_actor_id, p_payload, p_expected_revision);
  rev := (saved ->> 'revision')::integer;
  if not private.mcy_teacher_profile_valid(p_payload, true) then
    return saved || jsonb_build_object('sent', 'incomplete');
  end if;
  begin
    sent := public.mcy_teacher_profile_submit(p_actor_id, rev);
  exception
    when sqlstate 'PT429' then return saved || jsonb_build_object('sent', 'limit_reached');
    when sqlstate '22023' then
      if sqlerrm = 'profile_unchanged' then return saved || jsonb_build_object('sent', 'same_as_shown'); end if;
      raise;
  end;
  return saved || jsonb_build_object('seq', sent -> 'seq',
    'sent', case when (sent ->> 'withdrawn')::boolean then 'withdrawn' when (sent ->> 'unchanged')::boolean then 'already_waiting' else 'sent' end);
end $$;

-- 2. The checklist "Trang của bạn trên app học viên".
create function public.mcy_teacher_profile_status(p_actor_id uuid, p_teacher_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare who text; t uuid; d private.mcy_teacher_profile_drafts%rowtype; shown private.mcy_teacher_profile_versions%rowtype;
  pend private.mcy_teacher_profile_versions%rowtype; last private.mcy_teacher_profile_versions%rowtype;
  state text; complete boolean; unsent boolean; names boolean; courses integer; portrait text;
begin
  who := private.mcy_content_review_actor(p_actor_id);
  if who = 'owner' then
    if not private.mcy_teacher_profile_subject(p_teacher_id) then raise exception using errcode = '22023', message = 'teacher_not_found'; end if;
    t := p_teacher_id;
  elsif who = 'teacher' then
    if p_teacher_id is not null and p_teacher_id <> p_actor_id then raise exception using errcode = '42501', message = 'active_teacher_required'; end if;
    t := p_actor_id;
  else
    raise exception using errcode = '42501', message = 'active_teacher_required';
  end if;

  select * into d from private.mcy_teacher_profile_drafts where teacher_id = t;
  select * into shown from private.mcy_teacher_profile_versions where teacher_id = t and decision = 'approved' order by seq desc limit 1;
  select * into pend from private.mcy_teacher_profile_versions where teacher_id = t and decision = 'pending' order by seq desc limit 1;
  select * into last from private.mcy_teacher_profile_versions where teacher_id = t and decision in ('approved', 'changes_requested') order by seq desc limit 1;
  state := case when pend.teacher_id is not null then 'pending'
    when last.decision = 'changes_requested' then 'changes_requested'
    when shown.teacher_id is not null then 'approved'
    when d.teacher_id is not null then 'draft'
    else 'none' end;
  complete := d.teacher_id is not null and private.mcy_teacher_profile_valid(d.payload, true);
  -- A complete draft that differs from what waits (or, with nothing waiting, from what is shown): saved but not delivered.
  unsent := complete and private.mcy_teacher_profile_hash(d.payload) is distinct from coalesce(pend.content_hash, shown.content_hash);

  select coalesce((dc.config -> 'policies' ->> 'show_teacher_names')::boolean, false) into names from private.mcy_display_config dc where dc.singleton;
  -- Shown courses (groups with at least one shown lesson) that carry this teacher: the group is theirs, or a shown lesson in it is.
  select count(distinct g.item_id)::integer into courses
    from private.mcy_content_items g join private.mcy_content_versions gv on gv.item_id = g.item_id
    where g.kind = 'course_group' and private.mcy_content_effective(gv.item_id, gv.content_hash)
      and jsonb_typeof(gv.payload -> 'lessonIds') = 'array'
      and exists (select 1 from jsonb_array_elements_text(gv.payload -> 'lessonIds') l(lesson_id)
        join private.mcy_content_items li on li.item_id = l.lesson_id and li.kind = 'video_lesson'
        join private.mcy_content_versions lv on lv.item_id = li.item_id
        where private.mcy_content_effective(lv.item_id, lv.content_hash)
          and ((g.author_kind = 'teacher' and g.author_id = t) or (li.author_kind = 'teacher' and li.author_id = t)));
  portrait := case
    when exists (select 1 from private.mcy_teacher_portraits p where p.teacher_id = t and p.status = 'approved' and p.published_at is not null) then 'approved'
    when exists (select 1 from private.mcy_teacher_portraits p where p.teacher_id = t and p.status in ('pending', 'approved')) then 'pending'
    else 'none' end;

  return jsonb_build_object(
    'public_name', (select x.public_name from public.teachers x where x.user_id = t),
    'profile', jsonb_build_object('state', state,
      'seq', case state when 'pending' then pend.seq when 'changes_requested' then last.seq when 'approved' then shown.seq end,
      'submitted_at', case when state = 'pending' then pend.submitted_at end,
      'owner_note', case when state = 'changes_requested' then last.owner_note end,
      'has_shown', shown.teacher_id is not null, 'draft_complete', complete, 'draft_unsent', unsent),
    'portrait', portrait,
    'certificates', jsonb_build_object(
      'accepted', (select count(*)::integer from private.mcy_teacher_certificates c where c.teacher_id = t and c.status = 'accepted'),
      'pending', (select count(*)::integer from private.mcy_teacher_certificates c where c.teacher_id = t and c.status = 'pending')),
    'verified', private.mcy_teacher_verified(t),
    'names_shown', names,
    'live_courses', courses,
    'page_live', names and courses > 0 and private.mcy_teacher_public_page(t));
end $$;

revoke all on function public.mcy_teacher_profile_save_send(uuid, jsonb, integer), public.mcy_teacher_profile_status(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.mcy_teacher_profile_save_send(uuid, jsonb, integer), public.mcy_teacher_profile_status(uuid, uuid) to service_role;

-- 3. Data step (Owner decision 2, 1/12): complete drafts that were never sent become pending versions. Runs once, here.
do $backfill$
declare r record; h text;
begin
  for r in select x.teacher_id, x.payload from private.mcy_teacher_profile_drafts x
    where private.mcy_teacher_profile_valid(x.payload, true)
      and exists (select 1 from public.teachers t where t.user_id = x.teacher_id and t.active)
      and not exists (select 1 from private.mcy_teacher_profile_versions v where v.teacher_id = x.teacher_id)
    order by x.teacher_id
  loop
    h := private.mcy_teacher_profile_hash(r.payload);
    insert into private.mcy_teacher_profile_versions(teacher_id, seq, payload, content_hash, submitted_at)
      values (r.teacher_id, 1, r.payload, h, clock_timestamp());
    insert into private.audit_events(actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata)
      values (null, 'system', 'teacher.profile.submitted', 'private', 'mcy_teacher_profile_versions', r.teacher_id, 'success',
        'Owner 1/12: a saved complete draft becomes a pending version (save is send)', jsonb_build_object('seq', 1, 'content_hash', h, 'migration', true));
  end loop;
end $backfill$;
