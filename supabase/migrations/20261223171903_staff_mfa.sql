-- B10 staff MFA (plan plans/active/2026-12-19-staff-mfa.md, Owner approved 19/12/2026). APPLIED to staging on 23/12/2026 as remote
-- version 20261223171903 (the Owner asked for the staging apply; skill mcy-supabase-rollout); any further change is a new migration.
--
-- The aal2 check itself runs in Edge (supabase/functions/_shared/staffMfaGuard.ts): the staff RPCs run as service_role with a
-- p_actor_id, so no JWT reaches the database. This migration only adds what Edge needs and cannot keep itself:
--   * private.mcy_staff_mfa_state: per user, "revoke_before". An aal2 token issued before it is refused by the Edge gate, so a reset
--     also ends access tokens that are still within their lifetime.
--   * private.mcy_staff_mfa_resets: the audit log of resets (who, for whom, a reason code, status, times). No factor id, secret,
--     code, email or name is stored. Status: started → completed | failed (no device removed) | partial (some removed, then an error)
--     | unknown (the finish call never arrived; closed after seven minutes, above the Edge wall-clock limit of 150-400 s, because its
--     devices may already be gone). The starting Owner's finish may still upgrade an "unknown" row to its true outcome, and a repeated
--     finish with the identical outcome answers success, both within ten minutes of the start (round-2 review finding 3).
--   * A reset ends every session of the target (auth.sessions; their refresh tokens and MFA claims cascade) at begin and again at
--     every finish, whatever the Auth result, so a stolen refresh token cannot mint a fresh aal1 token and enrol the attacker's
--     authenticator first (B11 finding 1, round-2 finding 2). Edge calls finish once more after removing an authenticator that was
--     enrolled while the reset ran (round-2 finding 1), which is why a repeated identical finish ends the sessions again.
--     Whether GoTrue then refuses an access token whose session row is gone, and that the migration owner may delete from
--     auth.sessions on the live project, are CHƯA KIỂM until the Owner's staging check (docs/release/STAFF_MFA_OWNER_STEPS.vi.md).
--   * public.mcy_staff_mfa_policy: the caller's staff role (owner / teacher / none) and revoke_before, read by the Edge gate.
--   * public.mcy_staff_mfa_reset_begin / _finish: the Owner's audited two-phase reset (Edge deletes the factors between the two).
--   * public.mcy_staff_mfa_reset_log: the Owner's recent reset log.
-- Everything is private: RLS on, no policies, every table privilege revoked (including service_role), functions are security definer
-- with an empty search_path, EXECUTE for service_role only, the actor is re-checked inside, business conflicts raise PT409 (INC-002).

create table private.mcy_staff_mfa_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revoke_before timestamptz not null,
  updated_at timestamptz not null default now()
);

create table private.mcy_staff_mfa_resets (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  target_id uuid references auth.users(id) on delete set null,
  reason text not null check (reason in ('lost_device', 'changed_device', 'suspected_compromise')),
  status text not null default 'started' check (status in ('started', 'completed', 'failed', 'partial', 'unknown')),
  factors_removed integer check (factors_removed is null or factors_removed between 0 and 20),
  -- Authenticators enrolled after the reset began that the Edge sweep after finish removed (Owner 20/12); 0 when none.
  late_factors_removed integer not null default 0 check (late_factors_removed between 0 and 20),
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  check ((status = 'started') = (finished_at is null))
);
create index mcy_staff_mfa_resets_target_idx on private.mcy_staff_mfa_resets (target_id, created_at desc);
create index mcy_staff_mfa_resets_actor_idx on private.mcy_staff_mfa_resets (actor_id, created_at desc);

alter table private.mcy_staff_mfa_state enable row level security;
alter table private.mcy_staff_mfa_resets enable row level security;
revoke all on table private.mcy_staff_mfa_state, private.mcy_staff_mfa_resets from public, anon, authenticated, service_role;

-- The caller's staff role for the Edge gate. Never raises for a learner or an unknown id: it answers role null, and each action's
-- own RPC keeps refusing as before. An unconfirmed email has no staff role here (Edge refuses it earlier anyway).
create function public.mcy_staff_mfa_policy(p_actor_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_role text; v_revoke timestamptz;
begin
  if p_actor_id is null then raise exception using errcode = '22023', message = 'invalid_actor'; end if;
  if exists (select 1 from auth.users u where u.id = p_actor_id and u.email_confirmed_at is not null) then
    if exists (select 1 from private.role_assignments r where r.user_id = p_actor_id and r.role = 'owner' and r.scope_type = 'global'
        and r.status = 'active' and r.starts_at <= clock_timestamp() and (r.ends_at is null or r.ends_at > clock_timestamp())) then
      v_role := 'owner';
    -- Any active teacher assignment, whatever its scope: the gate is wider than any single teacher RPC, never narrower.
    elsif exists (select 1 from private.role_assignments r where r.user_id = p_actor_id and r.role = 'teacher'
        and r.status = 'active' and r.starts_at <= clock_timestamp() and (r.ends_at is null or r.ends_at > clock_timestamp())) then
      v_role := 'teacher';
    end if;
  end if;
  select s.revoke_before into v_revoke from private.mcy_staff_mfa_state s where s.user_id = p_actor_id;
  return jsonb_build_object('role', v_role, 'revoke_before', v_revoke);
end $$;

-- Phase 1 of a reset: Owner only (re-checked here), never on oneself, only for a user who holds a staff role, one at a time per target,
-- at most 10 per Owner in 24 hours. Writes the audit row, moves revoke_before to now and ends every session of the target, so even a
-- reset whose finish never arrives has already cut off a stolen refresh token.
create function public.mcy_staff_mfa_reset_begin(p_actor_id uuid, p_target_id uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_now timestamptz := clock_timestamp(); v_sessions integer;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then
    raise exception using errcode = '42501', message = 'owner_access_required';
  end if;
  if p_target_id is null or p_reason is null or p_reason not in ('lost_device', 'changed_device', 'suspected_compromise') then
    raise exception using errcode = '22023', message = 'invalid_staff_mfa_reset';
  end if;
  if p_target_id = p_actor_id then raise exception using errcode = 'PT409', message = 'staff_mfa_self_reset'; end if;
  perform pg_advisory_xact_lock(hashtextextended('mcy-staff-mfa-reset:' || p_target_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('mcy-staff-mfa-actor:' || p_actor_id::text, 0));
  if not exists (select 1 from private.role_assignments r where r.user_id = p_target_id and r.role in ('owner', 'teacher')
      and r.status = 'active' and r.starts_at <= v_now and (r.ends_at is null or r.ends_at > v_now)) then
    raise exception using errcode = 'PT409', message = 'staff_mfa_target_not_staff';
  end if;
  -- A reset left "started" by a crashed Edge call is closed as unknown after seven minutes, longer than any Edge call may run (its
  -- devices may already be deleted, so it is never called failed); a newer one blocks a second reset.
  update private.mcy_staff_mfa_resets set status = 'unknown', finished_at = v_now
    where target_id = p_target_id and status = 'started' and created_at < v_now - interval '7 minutes';
  if exists (select 1 from private.mcy_staff_mfa_resets where target_id = p_target_id and status = 'started') then
    raise exception using errcode = 'PT409', message = 'staff_mfa_reset_in_progress';
  end if;
  if (select count(*) from private.mcy_staff_mfa_resets where actor_id = p_actor_id and created_at > v_now - interval '24 hours') >= 10 then
    raise exception using errcode = 'PT409', message = 'staff_mfa_reset_limit';
  end if;
  insert into private.mcy_staff_mfa_resets (actor_id, target_id, reason) values (p_actor_id, p_target_id, p_reason) returning id into v_id;
  insert into private.mcy_staff_mfa_state (user_id, revoke_before, updated_at) values (p_target_id, v_now, v_now)
    on conflict (user_id) do update set revoke_before = excluded.revoke_before, updated_at = excluded.updated_at;
  delete from auth.sessions where user_id = p_target_id;
  get diagnostics v_sessions = row_count;
  return jsonb_build_object('reset_id', v_id, 'created_at', v_now, 'sessions_ended', v_sessions);
end $$;

-- Phase 2: the same Owner closes their own reset with the Auth result. Every finish, whatever the result, moves revoke_before again
-- and ends the target's sessions again, so a token or session issued while the factors were being deleted is refused too. Not ok with
-- at least one device removed is "partial", never "failed". Within ten minutes of the start the starting Owner may also close a row
-- the stale rule marked "unknown" (a slow Edge call), and may repeat a finish whose answer was lost: the identical outcome answers
-- success with the recorded time; a different outcome is refused. p_late_factors_removed is the number of late authenticators the Edge
-- sweep removed after the first finish (0 by default): the repeated finish that follows the sweep may only raise it, never lower it.
create function public.mcy_staff_mfa_reset_finish(p_actor_id uuid, p_reset_id uuid, p_ok boolean, p_factors_removed integer,
  p_late_factors_removed integer default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_row private.mcy_staff_mfa_resets%rowtype; v_now timestamptz := clock_timestamp(); v_status text; v_sessions integer := 0;
  v_finished timestamptz; v_late integer := coalesce(p_late_factors_removed, 0);
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then
    raise exception using errcode = '42501', message = 'owner_access_required';
  end if;
  if p_reset_id is null or p_ok is null or (p_factors_removed is not null and p_factors_removed not between 0 and 20)
      or v_late not between 0 and 20 then
    raise exception using errcode = '22023', message = 'invalid_staff_mfa_reset';
  end if;
  select * into v_row from private.mcy_staff_mfa_resets where id = p_reset_id for update;
  if not found or v_row.actor_id is distinct from p_actor_id then
    raise exception using errcode = 'PT409', message = 'staff_mfa_reset_not_open';
  end if;
  v_status := case when p_ok then 'completed' when coalesce(p_factors_removed, 0) > 0 then 'partial' else 'failed' end;
  if v_row.status = 'started' or (v_row.status = 'unknown' and v_row.created_at > v_now - interval '10 minutes') then
    update private.mcy_staff_mfa_resets set status = v_status, factors_removed = p_factors_removed,
      late_factors_removed = v_late, finished_at = v_now where id = p_reset_id;
    v_finished := v_now;
  elsif v_row.status = v_status and v_row.factors_removed is not distinct from p_factors_removed and v_late >= v_row.late_factors_removed
      and v_row.created_at > v_now - interval '10 minutes' then
    v_finished := v_row.finished_at; -- the same outcome again: already recorded; only a higher late count is written
    if v_late > v_row.late_factors_removed then
      update private.mcy_staff_mfa_resets set late_factors_removed = v_late where id = p_reset_id;
    end if;
  else
    raise exception using errcode = 'PT409', message = 'staff_mfa_reset_not_open';
  end if;
  if v_row.target_id is not null then
    insert into private.mcy_staff_mfa_state (user_id, revoke_before, updated_at) values (v_row.target_id, v_now, v_now)
      on conflict (user_id) do update set revoke_before = excluded.revoke_before, updated_at = excluded.updated_at;
    delete from auth.sessions where user_id = v_row.target_id;
    get diagnostics v_sessions = row_count;
  end if;
  return jsonb_build_object('reset_id', p_reset_id, 'status', v_status, 'finished_at', v_finished, 'sessions_ended', v_sessions,
    'late_factors_removed', greatest(v_late, coalesce(v_row.late_factors_removed, 0)));
end $$;

-- The Owner's recent reset log: ids, reason code, status and times only (the screen maps target ids to the roster's labels). A row
-- still "started" after seven minutes is closed as unknown here too, so the log never shows "in progress" forever.
create function public.mcy_staff_mfa_reset_log(p_actor_id uuid, p_limit integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_now timestamptz := clock_timestamp();
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then
    raise exception using errcode = '42501', message = 'owner_access_required';
  end if;
  if p_limit is null or p_limit not between 1 and 20 then raise exception using errcode = '22023', message = 'invalid_staff_mfa_reset'; end if;
  update private.mcy_staff_mfa_resets set status = 'unknown', finished_at = v_now
    where status = 'started' and created_at < v_now - interval '7 minutes';
  return coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'actor_id', x.actor_id, 'target_id', x.target_id, 'reason', x.reason,
      'status', x.status, 'created_at', x.created_at, 'finished_at', x.finished_at,
      'late_factors_removed', x.late_factors_removed) order by x.created_at desc)
    from (select * from private.mcy_staff_mfa_resets order by created_at desc limit p_limit) x), '[]'::jsonb);
end $$;

revoke all on function public.mcy_staff_mfa_policy(uuid), public.mcy_staff_mfa_reset_begin(uuid, uuid, text),
  public.mcy_staff_mfa_reset_finish(uuid, uuid, boolean, integer, integer), public.mcy_staff_mfa_reset_log(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.mcy_staff_mfa_policy(uuid), public.mcy_staff_mfa_reset_begin(uuid, uuid, text),
  public.mcy_staff_mfa_reset_finish(uuid, uuid, boolean, integer, integer), public.mcy_staff_mfa_reset_log(uuid, integer)
  to service_role;
