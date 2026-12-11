-- ROLLBACK for 20261211040058_lc3_execute_lock_timeout.sql (NOT a migration: kept outside supabase/migrations on purpose; apply only if the C1 fix misbehaves on staging, through the connector, after the Owner asks).
-- Restores the body applied by 20261210163215. Guard: runs only when the current body is the C1 fix (md5 597587c5...), and ends by checking the restored body md5 is 692b74ab...
-- This brings C1 (deadlock, raw 40P01) back; the Edge switch MCY_LIVE_TEACHER_DELETION_ENABLED=false stops the flow without touching the database.
do $guard$
begin
  if pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('public.mcy_owner_teacher_deletion_execute(uuid,uuid)')))
     is distinct from '597587c5c4a5a1e29ca1bed14c342d60' then
    raise exception 'lc3 c1 rollback: current body is not the C1 fix' using errcode = '55000';
  end if;
end $guard$;

create or replace function public.mcy_owner_teacher_deletion_execute(p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r private.mcy_teacher_deletion_requests;
  v_teacher uuid;
  v_counts jsonb;
  v_ids text[];
  v_ids_now text[];
  v_id text;
  v_hashes text[];
  v_hashes_now text[];
  v_hash text;
  v_gone boolean;
  v_step integer := 1;
  v_hidden integer;
  v_redacted integer;
  v_err text;
  v_guard text;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_request_id is null then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  select * into r from private.mcy_teacher_deletion_requests where id = p_request_id;
  if not found then raise exception using errcode = '22023', message = 'request_not_found'; end if;
  if r.status = 'done' then
    return jsonb_build_object('ok', true, 'replayed', true, 'request', private.mcy_td_request_json(r, true));
  end if;
  if r.status <> 'executing' or r.teacher_id is null then raise exception using errcode = 'PT409', message = 'request_not_approved'; end if;
  v_teacher := r.teacher_id;
  perform private.mcy_td_lock(v_teacher);
  select * into r from private.mcy_teacher_deletion_requests where id = p_request_id for update;
  perform private.mcy_live_require_owner(p_actor);
  if r.status = 'done' then
    return jsonb_build_object('ok', true, 'replayed', true, 'request', private.mcy_td_request_json(r, true));
  end if;
  if r.status <> 'executing' then raise exception using errcode = 'PT409', message = 'request_not_approved'; end if;

  -- A repeat after the account is already gone (the delete committed, or the account was removed elsewhere) only finishes step 6.
  -- Items and invites of an account that went elsewhere carry no author any more, so they cannot be found from here (plan: L1).
  v_gone := not exists (select 1 from auth.users u where u.id = v_teacher);
  if not v_gone then
    perform c.id from private.mcy_live_cohorts c where c.teacher_id = v_teacher order by c.id for update;
    -- R3 N1: the teacher's own writes take their advisory key first and insert a row that points at the account after; the Owner's
    -- open-a-class decision locks the proposal row first. Take the same keys, then the proposal rows, before the account row (fixed
    -- order: profile, certificates, portraits, quota, proposal rows by id), so the cascade of step 5 never waits on such a writer.
    -- Round 5: pending proposals are blockers; holding these rows (and the quota key a new proposal needs) before the step 1 recount
    -- means a decision or withdraw racing the recount is counted as it ended, never half way.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-teacher-profile:' || v_teacher::text, 0));
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-teacher-certificates:' || v_teacher::text, 0));
    -- Certificate finish and delete take NO advisory key: they lock the certificate row, update it and write an audit row for the teacher.
    perform c.id from private.mcy_teacher_certificates c where c.teacher_id = v_teacher order by c.id for update;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-teacher-portraits:' || v_teacher::text, 0));
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.live-quota:' || v_teacher::text, 0));
    -- LC1a notifications materialise under this key (same text as private.mcy_notify_lock; no dependency on the LC1a file).
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy_notify:' || v_teacher::text, 0));
    if pg_catalog.to_regclass('private.mcy_live_cohort_proposals') is not null then
      execute 'select p.id from private.mcy_live_cohort_proposals p where p.teacher_id = $1 order by p.id for update' using v_teacher;
    end if;
    perform private.mcy_live_teacher_lock(v_teacher);
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.consent-events:' || v_teacher::text, 0));
    -- R3 M3: a content save takes the item lock first and a key share on the account row after; an invite accept takes the account row
    -- first. So every advisory lock this run needs goes BEFORE the account row lock, in one fixed order (display config, items by id,
    -- invite hashes sorted). The sets are read now and compared again under the row lock.
    select pg_catalog.array_agg(i.item_id order by i.item_id) into v_ids from private.mcy_content_items i
      where i.author_kind = 'teacher' and i.author_id = v_teacher;
    select pg_catalog.array_agg(h.email_hash order by h.email_hash) into v_hashes from
      (select distinct a.email_hash from private.workspace_invites a where a.accepted_by = v_teacher) h;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-display-config', 0));
    if v_ids is not null then
      foreach v_id in array v_ids loop
        perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-content-item:' || v_id, 0));
      end loop;
    end if;
    if v_hashes is not null then
      foreach v_hash in array v_hashes loop
        perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_hash, 0));
      end loop;
    end if;
    perform 1 from auth.users u where u.id = v_teacher for update;
    v_gone := not found;
    if not v_gone then
      -- R3 M2: the roles may have changed since the approval; the row lock keeps a new role assignment (it needs a key share) out.
      if v_teacher = p_actor or private.mcy_live_is_owner(v_teacher) then
        raise exception using errcode = '42501', message = 'owner_cannot_be_subject';
      end if;
      select pg_catalog.array_agg(i.item_id order by i.item_id) into v_ids_now from private.mcy_content_items i
        where i.author_kind = 'teacher' and i.author_id = v_teacher;
      select pg_catalog.array_agg(h.email_hash order by h.email_hash) into v_hashes_now from
        (select distinct a.email_hash from private.workspace_invites a where a.accepted_by = v_teacher) h;
      if v_ids_now is distinct from v_ids or v_hashes_now is distinct from v_hashes then
        raise exception using errcode = 'PT409', message = 'teacher_state_changed';
      end if;
    end if;
  end if;

  if not v_gone then
    -- Step 1: the blockers again, now under the locks.
    v_counts := private.mcy_td_counts(v_teacher);
    if (v_counts ->> 'blockers')::integer > 0 then
      update private.mcy_teacher_deletion_requests set last_error_code = 'blockers_remain', executed_step = 1 where id = r.id returning * into r;
      perform private.mcy_live_audit(p_actor, 'teacher_deletion.failed', 'mcy_teacher_deletion_requests', r.id, 'blockers_remain',
        jsonb_build_object('request_id', r.id, 'step', 1, 'counts', v_counts));
      return jsonb_build_object('ok', false, 'error', 'blockers_remain', 'request', private.mcy_td_request_json(r, true), 'counts', v_counts);
    end if;
    begin
      -- Step 2: what is still shown goes off (the teacher's own content stays stored, unattributed after the account is gone).
      v_step := 2;
      v_hidden := case when v_ids is null then 0 else private.mcy_td_hide_items(p_actor, v_ids) end;
      -- The transfer log keeps no reference to the deleted account.
      update private.mcy_content_events e set payload = jsonb_set(e.payload, '{from,author_id}', 'null'::jsonb)
        where e.kind = 'transfer' and e.payload #>> '{from,author_id}' = v_teacher::text;
      update private.mcy_content_events e set payload = jsonb_set(e.payload, '{to,author_id}', 'null'::jsonb)
        where e.kind = 'transfer' and e.payload #>> '{to,author_id}' = v_teacher::text;
      -- Round 5 (L4): the audit log keeps no UUID of the account either. A metadata teacher_id of this teacher becomes JSON null (the
      -- key stays, so LC1a reads "no teacher"); an object_id that is this teacher becomes NULL. No guard on audit_events.
      update private.audit_events a set
        metadata = case when a.metadata ->> 'teacher_id' = v_teacher::text then jsonb_set(a.metadata, '{teacher_id}', 'null'::jsonb) else a.metadata end,
        object_id = case when a.object_id = v_teacher then null else a.object_id end
        where a.metadata ->> 'teacher_id' = v_teacher::text or a.object_id = v_teacher;
      get diagnostics v_redacted = row_count;
      perform private.mcy_live_audit(p_actor, 'teacher_deletion.execute_step', 'mcy_teacher_deletion_requests', r.id, null,
        jsonb_build_object('request_id', r.id, 'step', 2, 'hidden', v_hidden, 'redacted', v_redacted));
      -- Step 3: invitations of the same person cannot be used again, and no invitation row keeps a hash of that email (accepted or
      -- still pending: both get a random hash of their own; the hash locks were taken above).
      v_step := 3;
      update private.workspace_invites i set
        expires_at = case when i.accepted_at is null and i.expires_at > pg_catalog.now() then pg_catalog.now() else i.expires_at end,
        email_hash = pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(gen_random_uuid()::text, 'utf8')), 'hex')
        where i.email_hash = any (v_hashes);
      perform private.mcy_live_audit(p_actor, 'teacher_deletion.execute_step', 'mcy_teacher_deletion_requests', r.id, null,
        jsonb_build_object('request_id', r.id, 'step', 3));
      -- Step 4: the staff role ends and the teacher profile goes inactive.
      v_step := 4;
      update private.role_assignments a set status = 'revoked', revoked_at = pg_catalog.now(), ends_at = case when a.starts_at > pg_catalog.now() then a.starts_at else pg_catalog.now() end
        where a.user_id = v_teacher and a.status = 'active';
      update public.teachers t set active = false where t.user_id = v_teacher and t.active;
      perform private.mcy_live_audit(p_actor, 'teacher_deletion.execute_step', 'mcy_teacher_deletion_requests', r.id, null,
        jsonb_build_object('request_id', r.id, 'step', 4));
      -- Step 5: the account (every learner-style row of the teacher cascades; ended classes lose their teacher reference).
      v_step := 5;
      -- R3 N2: the marker the two guard exceptions require; transaction-local, set only here, cleared right after the delete.
      perform pg_catalog.set_config('mcy.teacher_deletion', r.id::text, true);
      delete from auth.users where id = v_teacher;
      perform pg_catalog.set_config('mcy.teacher_deletion', '', true);
      perform private.mcy_live_audit(p_actor, 'teacher_deletion.execute_step', 'mcy_teacher_deletion_requests', r.id, null,
        jsonb_build_object('request_id', r.id, 'step', 5));
    exception when foreign_key_violation or restrict_violation or check_violation or insufficient_privilege or deadlock_detected then
      -- R3 L2: a database blocker (a reference, a check) is 'blockers_remain'; an append-only guard that refused a cascade (42501) is
      -- 'guard_refused'. Both roll steps 2-5 back and are recorded on the request instead of vanishing with the transaction.
      -- R3 N3: a 42501 is recorded only when it carries one of the known append-only/immutable guard names (the audit keeps the name);
      -- any other 42501 (a role or consent check, a new unknown guard) is raised so nothing is hidden behind a recorded result.
      v_guard := sqlerrm;
      if sqlstate = '42501' and v_guard <> all (array['content_versions_are_immutable', 'cohort_change_not_allowed', 'ai_ledger_append_only',
        'program_audit_append_only', 'contact_copy_audit_append_only', 'session_change_not_allowed', 'proposal_change_not_allowed',
        'profile_versions_are_immutable', 'portrait_change_not_allowed', 'notification_change_not_allowed', 'entitlement_change_not_allowed',
        'certificate_change_not_allowed', 'certificate_public_change_not_allowed', 'deletion_request_change_not_allowed']) then
        raise;
      end if;
      -- A deadlock (40P01) with a teacher write path nobody traced is never shown as 40P01 (INC-002): it is the retryable answer
      -- 'teacher_busy'. Only this subtransaction is rolled back; the request stays 'executing' and the Owner presses execute again.
      v_err := case when sqlstate = '42501' then 'guard_refused' when sqlstate = '40P01' then 'teacher_busy' else 'blockers_remain' end;
      update private.mcy_teacher_deletion_requests set last_error_code = v_err, executed_step = 1 where id = r.id returning * into r;
      perform private.mcy_live_audit(p_actor, 'teacher_deletion.failed', 'mcy_teacher_deletion_requests', r.id, v_err,
        case when v_err = 'guard_refused' then jsonb_build_object('request_id', r.id, 'step', v_step, 'guard', v_guard)
          else jsonb_build_object('request_id', r.id, 'step', v_step) end);
      return jsonb_build_object('ok', false, 'error', v_err, 'request', private.mcy_td_request_json(r, true));
    end;
  end if;

  -- Round 5 (L4): an account that went another way skipped step 2; its audit UUIDs are cleared here, the same way.
  if v_gone then
    update private.audit_events a set
      metadata = case when a.metadata ->> 'teacher_id' = v_teacher::text then jsonb_set(a.metadata, '{teacher_id}', 'null'::jsonb) else a.metadata end,
      object_id = case when a.object_id = v_teacher then null else a.object_id end
      where a.metadata ->> 'teacher_id' = v_teacher::text or a.object_id = v_teacher;
    get diagnostics v_redacted = row_count;
  end if;
  -- Step 6: only the request code, the timestamps and the counts stay. The teacher's other requests lose the reference and the note too.
  update private.mcy_teacher_deletion_requests set teacher_id = null, refuse_note = null where teacher_id = v_teacher and id <> r.id;
  update private.mcy_teacher_deletion_requests set status = 'done', teacher_id = null, refuse_note = null, executed_step = 6,
    closed_by = p_actor, last_error_code = null, revision = revision + 1 where id = r.id returning * into r;
  perform private.mcy_live_audit(p_actor, 'teacher_deletion.done', 'mcy_teacher_deletion_requests', r.id, null,
    jsonb_build_object('request_id', r.id, 'step', 6, 'counts', r.counts_at_approval)
      || case when v_gone then jsonb_build_object('redacted', v_redacted) else '{}'::jsonb end);
  return jsonb_build_object('ok', true, 'request', private.mcy_td_request_json(r, true));
end $$;

revoke all on function public.mcy_owner_teacher_deletion_execute(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.mcy_owner_teacher_deletion_execute(uuid, uuid) to service_role;
comment on function public.mcy_owner_teacher_deletion_execute(uuid, uuid) is 'LC3: Owner executes an approved request (idempotent, resumable); blockers found by the database are recorded, not raised.';

do $check$
begin
  if pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('public.mcy_owner_teacher_deletion_execute(uuid,uuid)')))
     is distinct from '692b74abd90e03bde653a82b0c507b41' then
    raise exception 'lc3 c1 rollback: restored body md5 does not match the applied text' using errcode = '55000';
  end if;
end $check$;
