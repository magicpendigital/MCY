-- LOCAL DRAFT, NOT APPLIED to any cloud project. Applying it needs the Owner's request in that task (skill mcy-supabase-rollout);
-- the file is then renamed to the remote version. Never `supabase db push`.
-- Plan: plans/active/2026-12-09-contact-copy-log-viewer.md (R3 backend: an Owner-privileged read of audit rows tied to learner
-- accounts). Board E0f and the plan's §12 were approved by the Owner on 10/12: a separate tab "Nhật ký email"; the learner's display
-- name only while that member is still live (active or waitlist) AND has "cho phép liên hệ" on, otherwise a short code; feedback
-- shows its code and kind, never an excerpt; reading the log is NOT logged; no CSV export.
-- Rehearsal: tests/owner-contact-copy-log-rehearsal.cjs (PGlite, one connection).
-- Depends on 20261209015848_owner_contact_copy_audit.sql (private.mcy_owner_contact_copies, applied on mcy-staging 9/12) and on the
-- tables of 20261208172747 / 20261208172917. Nothing in them is replaced or patched here: one new read-only RPC, nothing else.
-- It does NOT call private.mcy_program_member_json (another draft changes that function): the name rule is computed here from the
-- member row itself.
--
-- public.mcy_owner_contact_copy_log(actor, limit, before_at, before_id, source, since, owner): one page of the "Chép email" audit,
-- newest first (created_at desc, id desc), keyset cursor (before_at, before_id), 50 rows by default, 1..100.
--  * Owner only: private.mcy_live_require_owner (confirmed email, active global owner role, not banned or deleted; everyone else
--    42501), pinned by the same md5 drift guard as 20261209015848. The actor comes from the caller's verified JWT (Edge).
--  * Input: limit 1..100 (null = 50); source null, program_member or feedback; since null (= 12 months) or not earlier than
--    12 months ago; before_at and before_id together or not at all; owner null or the actor itself ("Chỉ bạn"). Anything else
--    22023 invalid_request.
--  * The answer NEVER holds an email (auth.users.email and mcy_feedback.contact_email are not read), never feedback text, never a
--    full account id. Per row: id, time, source, programme id + title (null when the programme is gone), feedback id + kind (null
--    when the feedback is gone or past its 12-month retention), target_gone, the learner's short code (first 8 hex of the account
--    id; null once the account is deleted), the learner's display name ONLY for a programme member whose row still exists, is
--    active or waiting and allows contact (and only a name of 1..80 characters without "@" or control/invisible characters),
--    subject_contact_off when that live member has since switched contact off, by_me, the other Owner's short code, owner_deleted.
--    Page totals in the window (per source, ignoring the source filter), the actor's copies in the last 24 hours against the limit
--    of 200, whether anyone else copied in the last 12 months (the "Người chép" filter), and the window start.
--  * Read-only (stable): no write, no purge (rows past 12 months are only skipped; the next copy purges them), no log of the read.
-- Codes: actor/role 42501; malformed input 22023 invalid_request. security definer, empty search_path, qualified objects, EXECUTE
-- for service_role only.
do $guard$
begin
  if to_regprocedure('private.mcy_live_require_owner(uuid)') is null
    or to_regclass('private.mcy_owner_contact_copies') is null or to_regclass('private.mcy_programs') is null
    or to_regclass('private.mcy_program_members') is null or to_regclass('private.mcy_feedback') is null then
    raise exception 'owner contact copy log: prerequisites missing (20261209015848_owner_contact_copy_audit.sql must be applied first)'
      using errcode = '55000';
  end if;
  -- Drift guard: same helper and md5 as 20261209015848 (pg_get_functiondef as replayed by the rehearsal).
  if pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure('private.mcy_live_require_owner(uuid)'))) is distinct from '2de48e46f493117e0ff075c9e2d82852' then
    raise exception 'owner contact copy log: drift in private.mcy_live_require_owner' using errcode = '55000';
  end if;
  if to_regprocedure('public.mcy_owner_contact_copy_log(uuid, integer, timestamptz, uuid, text, timestamptz, uuid)') is not null then
    raise exception 'owner contact copy log: public.mcy_owner_contact_copy_log already exists' using errcode = '55000';
  end if;
end $guard$;

create function public.mcy_owner_contact_copy_log(p_actor uuid, p_limit integer, p_before_at timestamptz, p_before_id uuid,
  p_source text, p_since timestamptz, p_owner uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit integer := coalesce(p_limit, 50);
  v_floor timestamptz := pg_catalog.now() - interval '12 months';
  v_since timestamptz;
  v_items jsonb;
  v_last jsonb;
  v_next jsonb := null;
  v_program integer;
  v_feedback integer;
  v_mine integer;
  v_others boolean;
begin
  perform private.mcy_live_require_owner(p_actor);
  if v_limit not between 1 and 100
    or (p_source is not null and p_source not in ('program_member', 'feedback'))
    or (p_since is not null and p_since < v_floor)
    or ((p_before_at is null) <> (p_before_id is null))
    or (p_owner is not null and p_owner <> p_actor) then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  v_since := coalesce(p_since, v_floor);

  -- One row more than the page, to know whether a next page exists.
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', c.id,
      'created_at', c.created_at,
      'source', c.source,
      'program_id', c.program_id,
      'program_title', p.title,
      'feedback_id', c.feedback_id,
      'feedback_kind', f.kind,
      'target_gone', case when c.source = 'program_member' then p.id is null else f.id is null end,
      'subject_code', case when c.subject_user_id is not null then pg_catalog.left(c.subject_user_id::text, 8) end,
      'subject_name', case when m.id is not null and m.status in ('active', 'waitlist') and m.allow_contact
          and pg_catalog.char_length(n.name) between 1 and 80
          and n.name !~ '[@\x01-\x1F\x7F-\x9F\u00AD\u061C\u200B\u200E-\u200F\u2028-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]'
        then n.name end,
      'subject_contact_off', coalesce(m.id is not null and m.status in ('active', 'waitlist') and not m.allow_contact, false),
      'by_me', coalesce(c.owner_id = p_actor, false),
      'owner_code', case when c.owner_id is not null and c.owner_id <> p_actor then pg_catalog.left(c.owner_id::text, 8) end,
      'owner_deleted', c.owner_id is null)
    order by c.created_at desc, c.id desc), '[]'::jsonb)
  into v_items
  from (select x.* from private.mcy_owner_contact_copies x
      where x.created_at >= v_since
        and (p_source is null or x.source = p_source)
        and (p_owner is null or x.owner_id = p_owner)
        and (p_before_at is null or (x.created_at, x.id) < (p_before_at, p_before_id))
      order by x.created_at desc, x.id desc
      limit v_limit + 1) c
  left join private.mcy_programs p on c.source = 'program_member' and p.id = c.program_id
  -- The member row only while it is still this learner's (a deleted account cascades it away).
  left join private.mcy_program_members m on c.source = 'program_member' and m.id = c.member_id and m.user_id = c.subject_user_id
  left join public.profiles pr on pr.user_id = m.user_id
  -- The name with Unicode spaces trimmed at both edges (the same set the reader refuses there; char_length counts code points
  -- like the reader does), so a name the learner may write is either emitted as the reader accepts it or not at all.
  left join lateral (select pg_catalog.regexp_replace(pr.display_name, '^[ \u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]+|[ \u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]+$', '', 'g') as name) n on true
  -- Past the 12-month feedback retention counts as gone, as in the Owner inbox.
  left join private.mcy_feedback f on c.source = 'feedback' and f.id = c.feedback_id and f.created_at >= v_floor;

  if pg_catalog.jsonb_array_length(v_items) > v_limit then
    v_items := v_items - v_limit;
    v_last := v_items -> (v_limit - 1);
    v_next := pg_catalog.jsonb_build_object('before_at', v_last -> 'created_at', 'before_id', v_last -> 'id');
  end if;

  select pg_catalog.count(*) filter (where c.source = 'program_member')::integer, pg_catalog.count(*) filter (where c.source = 'feedback')::integer
    into v_program, v_feedback
    from private.mcy_owner_contact_copies c
    where c.created_at >= v_since and (p_owner is null or c.owner_id = p_owner);
  -- Same window as the limit in private.mcy_contact_copy_admit (rolling 24 hours, per Owner).
  select pg_catalog.count(*)::integer into v_mine from private.mcy_owner_contact_copies c
    where c.owner_id = p_actor and c.created_at > pg_catalog.now() - interval '24 hours';
  select exists (select 1 from private.mcy_owner_contact_copies c where c.created_at >= v_floor and c.owner_id is not null and c.owner_id <> p_actor)
    into v_others;

  return pg_catalog.jsonb_build_object('items', v_items, 'next', v_next, 'mine_24h', v_mine, 'per_day', 200,
    'totals', pg_catalog.jsonb_build_object('program_member', v_program, 'feedback', v_feedback),
    'other_copiers', v_others, 'since', v_since);
end $$;

comment on function public.mcy_owner_contact_copy_log(uuid, integer, timestamptz, uuid, text, timestamptz, uuid) is 'Owner reads one page of the "Chép email" audit (newest first, keyset cursor). Never an email, feedback text or full account id; the learner name only while the member is live and allows contact. Read-only and not itself logged.';

revoke all on function public.mcy_owner_contact_copy_log(uuid, integer, timestamptz, uuid, text, timestamptz, uuid)
  from public, anon, authenticated;
grant execute on function public.mcy_owner_contact_copy_log(uuid, integer, timestamptz, uuid, text, timestamptz, uuid)
  to service_role;
