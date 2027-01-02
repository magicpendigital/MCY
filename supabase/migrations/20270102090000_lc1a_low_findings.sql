-- LOCAL DRAFT, NOT APPLIED to any environment. Apply only on the Owner's request (skill mcy-supabase-rollout), then rename this
-- file to the remote version. Never `supabase db push`.
-- Plan: plans/active/2027-01-02-chut-va-lop-truc-tuyen-van-hanh.md (P3 d). Findings: plans/backlog/2026-12-10-lc1a-low-findings.md.
-- Rehearsal: tests/lc1a-notifications-rehearsal.cjs (PGlite, one connection: it cannot prove concurrent behaviour).
--
-- Three low findings of the LC1a in-app notifications (20261210105531), fixed before real people use them:
--  1. A cohort CREATED for a teacher told that teacher nothing ("assigned" needed an earlier audit row). The first row
--     (live.cohort_create) naming them now counts. Only an update row without an earlier one still counts for nothing.
--  2. class.pt_left stayed "unread" after the Owner raised the paid sessions. It is cancelled once more sessions are left than it
--     says. Lowering them again does not bring the same item back (same anchor, same dedupe key).
--  3. public.mcy_notify_purge_expired waited on rows a reader had locked. It now skips them (they go at the next sweep).
-- No table, column, grant or signature changes: both functions are replaced in place and keep their owner and privileges.
do $patch$
declare
  v_def text;
  v_old text;
  v_new text;
  v_pair text[];
begin
  v_def := pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('private.mcy_notify_materialise(uuid,text)'));
  -- Drift guard on the code only: mcy-staging holds this body without its comment lines, the repository replay holds it with them.
  if pg_catalog.md5(pg_catalog.regexp_replace(pg_catalog.regexp_replace(v_def, '--[^\n]*', '', 'g'), '\s+', ' ', 'g'))
    is distinct from '2a6d6af940b40a31910cbd81ffbee50e' then
    raise exception 'notifications: drift in private.mcy_notify_materialise' using errcode = '55000';
  end if;
  if pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('public.mcy_notify_purge_expired(integer)')))
    is distinct from '311ab0c69a67688ae679ce4fa339dbfa' then
    raise exception 'notifications: drift in public.mcy_notify_purge_expired' using errcode = '55000';
  end if;

  foreach v_pair slice 1 in array array[
    array[$o$or (n.kind = 'class.pt_left' and not v_pt)$o$,
      $n$or (n.kind = 'class.pt_left' and (not v_pt or not exists (select 1 from private.mcy_notify_ent(p_user) en
        where en.entitlement_id = n.subject_id and en.paid_sessions is not null
          and greatest(private.mcy_notify_pt_remaining(en.cohort_id, en.paid_sessions), 0) <= (n.payload ->> 'remaining')::integer)))$n$],
    array[$o$from (select a.id, a.object_id, a.occurred_at, a.actor_id, a.metadata,$o$,
      $n$from (select a.id, a.object_id, a.occurred_at, a.actor_id, a.action, a.metadata,$n$],
    array[$o$where x.prev is not null and x.occurred_at >= v_since and x.actor_id is distinct from p_user$o$,
      $n$where (x.prev is not null or x.action = 'live.cohort_create') and x.occurred_at >= v_since and x.actor_id is distinct from p_user$n$]
  ] loop
    v_old := v_pair[1];
    v_new := v_pair[2];
    if (pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, v_old, ''))) <> pg_catalog.length(v_old) then
      raise exception 'notifications: expected text not found exactly once: %', v_old using errcode = '55000';
    end if;
    v_def := pg_catalog.replace(v_def, v_old, v_new);
  end loop;
  execute v_def;
end $patch$;

create or replace function public.mcy_notify_purge_expired(p_limit integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_deleted integer;
begin
  if p_limit is null or p_limit not between 1 and 10000 then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  delete from private.mcy_notifications n where n.id in (select x.id from private.mcy_notifications x
    where x.created_at < pg_catalog.now() - interval '90 days' order by x.created_at limit p_limit for update skip locked);
  get diagnostics v_deleted = row_count;
  return jsonb_build_object('ok', true, 'deleted', v_deleted);
end $$;
