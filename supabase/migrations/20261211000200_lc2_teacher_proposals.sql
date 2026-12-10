-- LOCAL DRAFT, NOT APPLIED to any cloud project. Applying it needs the Owner's request in that task (skill mcy-supabase-rollout);
-- the file is then renamed to the remote version. Never `supabase db push`.
-- Plan: plans/active/2026-12-11-lc2-proposals-backend.md (R3), part 2 of plans/active/2026-12-05-lc2-teacher-created-classes.md
-- (Owner answers Q1-Q7 on 5/12: "all as proposed"). Rehearsal: tests/lc2-teacher-proposals-rehearsal.cjs (PGlite, one connection: it
-- cannot prove concurrent behaviour).
--
-- LC2 part 2: a teacher PROPOSES a class (group or PT 1-1) for their own reviewed online course; the Owner OPENS it or DECLINES it.
--  * private.mcy_live_cohort_proposals: one row per proposal, status pending | opened | declined | withdrawn. Only a pending row
--    changes; a closed row is frozen (the decider id may only become null when that account is deleted). The teacher id comes from
--    the verified actor, never from a parameter, and a proposal is deleted only by the cascade of its teacher's account deletion
--    (a cohort already opened from it keeps blocking that deletion, as in LC0, QC G-5).
--  * Every class waits for the Owner (Q1). Opening calls the applied LC0 RPC public.mcy_owner_live_cohort_save as the Owner, so the
--    new cohort goes through exactly the LC0 rules (teacher_not_active, PT 1-1 rules, paid_sessions, auto_max_days, audit
--    live.cohort_create): teacher_id = the proposer, not changeable at this step (Q3); created_by = the Owner. Opening creates no
--    session; the teacher adds sessions with mcy_live_session_save under the 24-hour rule (Q4, unchanged LC0).
--  * The course must be the teacher's own course_group (author_kind 'teacher', author_id = teacher) with a version the Owner approved
--    that is switched on (private.mcy_content_effective), checked when proposing, when editing and again when opening.
--    course_not_owned never says whether another teacher's course exists.
--  * Limits (Q5), constants: at most 10 pending proposals per teacher and 20 proposal writes (propose + edit) per 24 hours, counted
--    from private.audit_events under the LC0 per-actor quota lock: PT429 proposal_limit_reached. Withdrawing is never refused by the
--    limit and does not count. Decline reasons are a fixed list (Q6). The teacher's note (Q7) is for the Owner only: length-limited,
--    control and invisible characters removed, kept on the proposal row alone, returned only by the Owner's read (the teacher sees
--    has_note), never copied to the audit log.
--  * Idempotent repeats: propose carries an idempotency key (same key, same request = the first answer with replayed true; same key,
--    other request = PT409 idempotency_key_reused); an edit identical to the stored row, a second withdraw, the same decision again
--    and the same switch value again answer replayed true and write nothing.
--  * Switches: the new column private.mcy_live_settings.teacher_proposals_enabled (default false, set by the Owner through
--    mcy_owner_live_proposals_settings_set, sharing the settings revision) AND the LC0 switch enabled must both be on for any teacher
--    call; the Owner can read and decide while they are off (as LC0 lets the Owner prepare cohorts). Edge adds the env switch
--    MCY_LIVE_TEACHER_PROPOSALS_ENABLED.
--  * Audit (codes and flags only): live.cohort_propose, live.cohort_proposal_update, live.cohort_proposal_withdraw,
--    live.cohort_proposal_open, live.cohort_proposal_decline, live.proposals_settings_update. Metadata holds kind, has_note, the
--    decline reason code, the created cohort id or the switch value: never a title, a note, a name or an email.
-- Codes: business conflicts PT409 (never 40001/40P01, INC-002); limits PT429; actor/role/switch 42501; bad input or unknown 22023.
-- Lock order (never the other way round, extends LC0): idempotency key -> mcy.live-quota:<actor> -> proposal row -> (inside
-- mcy_owner_live_cohort_save) the new cohort row.
-- Expand-only: one table, one column with a default, private helpers, five service-only RPCs; no LC0 object is replaced. The table
-- lives in private with RLS on, no policy and every privilege revoked from public, anon, authenticated and service_role. RPCs are
-- security definer with an empty search_path and qualified objects, EXECUTE for service_role only; the actor id (from the caller's
-- verified JWT, passed by Edge) is re-checked inside every function.
do $guard$
declare
  v_drift text;
begin
  if to_regclass('private.mcy_live_settings') is null or to_regclass('private.mcy_live_cohorts') is null
    or to_regclass('private.mcy_content_items') is null or to_regclass('private.mcy_content_versions') is null
    or to_regclass('private.audit_events') is null or to_regclass('public.teachers') is null then
    raise exception 'lc2 proposals: prerequisites missing (20261203141401_entitlements_and_cohorts.sql must be applied first)' using errcode = '55000';
  end if;
  -- Drift guard: md5 of pg_get_functiondef of every applied function this migration calls, as replayed by the rehearsal (the first
  -- four equal the values 20261208172747 checked on staging). A changed or missing body stops the apply.
  select pg_catalog.string_agg(d.fn, ', ') into v_drift
  from (values
    ('private.mcy_live_actor(uuid)', 'c78f8ebf29d845ae7c5967925fea2c0c'),
    ('private.mcy_live_require_owner(uuid)', '2de48e46f493117e0ff075c9e2d82852'),
    ('private.mcy_live_is_owner(uuid)', '2b03840911448f2537e5c4d1b5d02346'),
    ('private.mcy_live_is_teacher(uuid)', '300e87f4c329252b49668023b67c6efa'),
    ('private.mcy_live_audit(uuid,text,text,uuid,text,jsonb)', '729f1caee0ace2543388356d5b288c64'),
    ('private.mcy_live_recent(uuid,text[])', '39c36f31ceaecc3aafe2cd544d421d3a'),
    ('private.mcy_live_no_truncate()', '36d7370b442e101e13cd916bceb0d79f'),
    ('private.mcy_live_cohort_json(private.mcy_live_cohorts)', 'e8754f8cedca60cb6b956521b25063db'),
    ('private.mcy_content_effective(text,text)', '7e0c9ddd92e6ac45505f3342f04684db'),
    ('public.mcy_owner_live_cohort_save(uuid,uuid,text,text,uuid,integer,text,integer,integer,text,integer)', '7793c73aba72cce60991d843c2bd7e5d')
  ) d(fn, h)
  where pg_catalog.to_regprocedure(d.fn) is null
    or pg_catalog.md5(pg_catalog.pg_get_functiondef(pg_catalog.to_regprocedure(d.fn))) is distinct from d.h;
  if v_drift is not null then
    raise exception 'lc2 proposals: drift in %', v_drift using errcode = '55000';
  end if;
  if to_regclass('private.mcy_live_cohort_proposals') is not null or exists (select 1 from information_schema.columns c
      where c.table_schema = 'private' and c.table_name = 'mcy_live_settings' and c.column_name = 'teacher_proposals_enabled') then
    raise exception 'lc2 proposals: already applied' using errcode = '55000';
  end if;
end $guard$;

-- 1. Switch and table.
alter table private.mcy_live_settings add column teacher_proposals_enabled boolean not null default false;

create table private.mcy_live_cohort_proposals (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('pt_1_1', 'group')),
  -- Stored NFC (lengths count NFC code points).
  title text not null check (char_length(btrim(title)) between 1 and 120 and title ~ '[[:alnum:]]' and title is nfc normalized),
  course_item_id text not null references private.mcy_content_items(item_id) on delete restrict,
  -- For the Owner only (Q7); cleaned of control and invisible characters, NFC; never audited.
  note text check (note is null or (char_length(note) between 1 and 300 and note is nfc normalized)),
  -- The teacher's wishes; the Owner sets the real limits when opening.
  desired_sessions integer check (desired_sessions between 1 and 200),
  desired_capacity integer check (desired_capacity between 1 and 500),
  planned_first_session_at timestamptz,
  duration_minutes integer check (duration_minutes between 15 and 240),
  status text not null default 'pending' check (status in ('pending', 'opened', 'declined', 'withdrawn')),
  decline_reason_code text check (decline_reason_code in ('schedule_conflict', 'course_not_ready', 'capacity', 'pricing_pending', 'other')),
  -- One-way link: the cohort table gets no column.
  cohort_id uuid unique references private.mcy_live_cohorts(id) on delete restrict,
  idempotency_key text not null unique check (idempotency_key ~ '^[A-Za-z0-9_-]{8,100}$'),
  -- sha256 of the whole cleaned create request (see mcy_teacher_live_proposal_save), fixed at creation: a create retried with
  -- the same key must carry the same request. A digest only; it is in no answer and no audit.
  request_hash text not null check (request_hash ~ '^[0-9a-f]{64}$'),
  revision integer not null default 1 check (revision >= 1),
  decided_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz,
  constraint mcy_live_cohort_proposals_pt_one check (kind <> 'pt_1_1' or desired_capacity is null or desired_capacity = 1),
  constraint mcy_live_cohort_proposals_opened check ((status = 'opened') = (cohort_id is not null)),
  constraint mcy_live_cohort_proposals_declined check ((status = 'declined') = (decline_reason_code is not null)),
  constraint mcy_live_cohort_proposals_closed check ((status = 'pending') = (closed_at is null))
);
create index mcy_live_cohort_proposals_teacher_idx on private.mcy_live_cohort_proposals (teacher_id, status);
create index mcy_live_cohort_proposals_status_idx on private.mcy_live_cohort_proposals (status, created_at desc);

alter table private.mcy_live_cohort_proposals enable row level security;
revoke all on table private.mcy_live_cohort_proposals from public, anon, authenticated, service_role;

-- 2. Guards: identity and history do not change in place; a closed row stays closed; nothing is deleted by hand.
create function private.mcy_live_cohort_proposals_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    -- Only the cascade of the teacher's account deletion removes a proposal: by then the account row is gone in this transaction.
    if exists (select 1 from auth.users u where u.id = old.teacher_id) then
      raise exception using errcode = '42501', message = 'proposal_change_not_allowed';
    end if;
    return old;
  end if;
  if new.id <> old.id or new.teacher_id <> old.teacher_id or new.idempotency_key <> old.idempotency_key or new.request_hash <> old.request_hash
    or new.created_at <> old.created_at
    or (new.decided_by is distinct from old.decided_by and new.decided_by is not null and old.status <> 'pending')
    or (old.status <> 'pending' and (new.status, new.kind, new.title, new.course_item_id, new.note, new.desired_sessions, new.desired_capacity,
        new.planned_first_session_at, new.duration_minutes, new.decline_reason_code, new.cohort_id, new.revision, new.updated_at, new.closed_at)
        is distinct from (old.status, old.kind, old.title, old.course_item_id, old.note, old.desired_sessions, old.desired_capacity,
        old.planned_first_session_at, old.duration_minutes, old.decline_reason_code, old.cohort_id, old.revision, old.updated_at, old.closed_at)) then
    raise exception using errcode = '42501', message = 'proposal_change_not_allowed';
  end if;
  return new;
end $$;
create trigger mcy_live_cohort_proposals_guard before update or delete on private.mcy_live_cohort_proposals
  for each row execute function private.mcy_live_cohort_proposals_guard();
-- Row triggers do not fire on TRUNCATE: refuse it at statement level with the LC0 function (even for the table owner).
create trigger mcy_live_cohort_proposals_no_truncate before truncate on private.mcy_live_cohort_proposals
  for each statement execute function private.mcy_live_no_truncate();

-- 3. Private helpers (no role may execute them directly).
-- Untrusted teacher text, in this order:
-- 1. CRLF -> LF.
-- 2. Dropped: C0 controls except tab/LF/CR, DEL, C1 except NEL (U+0085), soft hyphen, combining grapheme joiner (U+034F), Arabic
--    letter mark, Hangul fillers (U+115F, U+1160, U+3164, U+FFA0), Mongolian vowel separator, zero-width and bidi marks
--    (U+200B-U+200F), bidi embeddings and overrides (U+202A-U+202E), word joiner, invisible operators and bidi isolates
--    (U+2060-U+2069), braille blank (U+2800), variation selectors (U+FE00-U+FE0F, U+E0100-U+E01EF), BOM and tag characters
--    (U+E0000-U+E007F).
-- 3. NEL, line separator and paragraph separator (U+0085, U+2028, U+2029) -> LF.
-- 4. Tab, CR and the Unicode space separators (NBSP U+00A0, U+1680, U+2000-U+200A, U+202F, U+205F, U+3000) -> a plain space;
--    LF too on one-line text (titles).
-- 5. Unicode NFC (a decomposed "ớ" and a composed one are the same text, the same length and the same request hash). After the
--    drops, so a removed mark (e.g. U+034F) no longer blocks a composition.
-- 6. Spaces and line breaks trimmed from both ends; empty -> null.
-- cleanProposalText in supabase/functions/_shared/liveProposalsContract.ts is the same rule (the rehearsal compares both); Edge
-- cleans before the RPC and this is the second, authoritative pass. A title must also hold a letter or digit ([[:alnum:]]; under
-- the ICU locale of staging that is letters and decimal digits, not letter-numbers such as U+216B; Edge uses \p{L}\p{Nd}).
create function private.mcy_live_clean_text(p_text text, p_multiline boolean) returns text language sql immutable set search_path = '' as $$
  select nullif(pg_catalog.btrim(pg_catalog.normalize(pg_catalog.regexp_replace(pg_catalog.regexp_replace(pg_catalog.regexp_replace(
        pg_catalog.replace(p_text, E'\r\n', E'\n'),
        '[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F-\u0084\u0086-\u009F\u00AD\u034F\u061C\u115F\u1160\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\u2800\u3164\uFE00-\uFE0F\uFEFF\uFFA0\U000E0000-\U000E007F\U000E0100-\U000E01EF]', '', 'g'),
      '[\u0085\u2028\u2029]', E'\n', 'g'),
    case when p_multiline then '[\t\r\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]' else '[\n\t\r\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]' end,
    ' ', 'g'), 'NFC'), E' \n'), '')
$$;
create function private.mcy_live_proposals_open() returns boolean language sql stable set search_path = '' as $$
  select coalesce((select s.enabled and s.teacher_proposals_enabled from private.mcy_live_settings s where s.id = 1), false)
$$;
-- An active teacher (not the Owner, not an ended role), with both switches on.
create function private.mcy_live_require_proposer(p_actor uuid) returns void language plpgsql stable set search_path = '' as $$
begin
  if private.mcy_live_actor(p_actor) <> 'teacher' then
    raise exception using errcode = '42501', message = 'teacher_required';
  end if;
  if not private.mcy_live_proposals_open() then
    raise exception using errcode = '42501', message = 'teacher_proposals_disabled';
  end if;
end $$;
-- null when p_item is p_teacher's own course_group with an approved version that is switched on; otherwise the error name.
create function private.mcy_live_proposal_course_error(p_teacher uuid, p_item text) returns text language sql stable set search_path = '' as $$
  select case
    when not exists (select 1 from private.mcy_content_items i where i.item_id = p_item and i.kind = 'course_group'
        and i.author_kind = 'teacher' and i.author_id = p_teacher) then 'course_not_owned'
    when not exists (select 1 from private.mcy_content_versions v where v.item_id = p_item
        and private.mcy_content_effective(v.item_id, v.content_hash)) then 'course_not_reviewed'
  end
$$;
create function private.mcy_live_course_title(p_item text) returns text language sql stable set search_path = '' as $$
  select v.title from private.mcy_content_versions v where v.item_id = p_item and private.mcy_content_effective(v.item_id, v.content_hash)
  order by v.seq desc limit 1
$$;
-- p_owner adds the teacher id, the teacher's public name and the note; a teacher sees has_note only.
create function private.mcy_live_proposal_json(p private.mcy_live_cohort_proposals, p_owner boolean) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'kind', p.kind, 'title', p.title, 'course_item_id', p.course_item_id,
    'course_title', private.mcy_live_course_title(p.course_item_id), 'desired_sessions', p.desired_sessions,
    'desired_capacity', p.desired_capacity, 'planned_first_session_at', p.planned_first_session_at, 'duration_minutes', p.duration_minutes,
    'status', p.status, 'decline_reason_code', p.decline_reason_code, 'cohort_id', p.cohort_id, 'has_note', p.note is not null,
    'revision', p.revision, 'created_at', p.created_at, 'updated_at', p.updated_at, 'closed_at', p.closed_at)
  || case when p_owner then jsonb_build_object('teacher_id', p.teacher_id,
       'teacher_name', (select t.public_name from public.teachers t where t.user_id = p.teacher_id), 'note', p.note) else '{}'::jsonb end
$$;

-- 4. Teacher RPCs.
-- Create (p_proposal_id null, p_idempotency_key required, p_expected_revision 0) or edit a pending proposal of one's own
-- (p_idempotency_key null, p_expected_revision = its revision). p_note: on edit null = keep, '' = remove. No teacher parameter.
create function public.mcy_teacher_live_proposal_save(p_actor uuid, p_proposal_id uuid, p_kind text, p_title text, p_course_item_id text,
  p_note text, p_desired_sessions integer, p_desired_capacity integer, p_planned_first_session_at timestamptz, p_duration_minutes integer,
  p_idempotency_key text, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p private.mcy_live_cohort_proposals;
  v_title text := private.mcy_live_clean_text(p_title, false);
  v_note text := private.mcy_live_clean_text(p_note, true);
  v_new_note text;
  v_hash text;
  v_error text;
begin
  perform private.mcy_live_require_proposer(p_actor);
  if coalesce(p_kind, '') not in ('pt_1_1', 'group') or v_title is null or char_length(v_title) > 120 or v_title !~ '[[:alnum:]]'
    or coalesce(p_course_item_id, '') !~ '^[a-z0-9_-]{1,80}$' or (v_note is not null and char_length(v_note) > 300)
    or (p_desired_sessions is not null and p_desired_sessions not between 1 and 200)
    or (p_desired_capacity is not null and (p_desired_capacity not between 1 and 500 or (p_kind = 'pt_1_1' and p_desired_capacity <> 1)))
    or (p_duration_minutes is not null and p_duration_minutes not between 15 and 240)
    or (p_planned_first_session_at is not null and p_planned_first_session_at > pg_catalog.now() + interval '366 days')
    or p_expected_revision is null or (p_proposal_id is null) <> (p_idempotency_key is not null)
    or (p_idempotency_key is not null and p_idempotency_key !~ '^[A-Za-z0-9_-]{8,100}$') then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;

  if p_proposal_id is null then
    if p_expected_revision <> 0 then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
    -- The whole cleaned request: kind, title, course, note, wishes; the planned time as exact numeric epoch seconds with
    -- microseconds (extract, not the float date_part, so neither TimeZone nor extra_float_digits changes the hash).
    v_hash := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.jsonb_build_array(p_kind, v_title, p_course_item_id,
      v_note, p_desired_sessions, p_desired_capacity, pg_catalog.extract('epoch', p_planned_first_session_at), p_duration_minutes)::text,
      'UTF8')), 'hex');
    -- Same key, same teacher, same request hash: no write; the proposal as it is NOW, replayed true (also after a later edit,
    -- withdraw or decision: the key is spent and a late retry never makes a second proposal). Same key with any other request
    -- (another note, wish or date included) or by another teacher: PT409 idempotency_key_reused.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.live-proposal:' || p_idempotency_key, 0));
    select * into p from private.mcy_live_cohort_proposals where idempotency_key = p_idempotency_key;
    if found then
      if p.teacher_id = p_actor and p.request_hash = v_hash then
        return private.mcy_live_proposal_json(p, false) || jsonb_build_object('replayed', true);
      end if;
      raise exception using errcode = 'PT409', message = 'idempotency_key_reused';
    end if;
    if p_planned_first_session_at is not null and p_planned_first_session_at <= pg_catalog.now() then
      raise exception using errcode = '22023', message = 'invalid_request';
    end if;
    -- One quota lock per actor (the LC0 key), before any row: two proposals with different keys cannot both pass the counts.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.live-quota:' || p_actor::text, 0));
    if (select count(*) from private.mcy_live_cohort_proposals x where x.teacher_id = p_actor and x.status = 'pending') >= 10
      or private.mcy_live_recent(p_actor, array['live.cohort_propose', 'live.cohort_proposal_update']) >= 20 then
      raise exception using errcode = 'PT429', message = 'proposal_limit_reached';
    end if;
    v_error := private.mcy_live_proposal_course_error(p_actor, p_course_item_id);
    if v_error is not null then raise exception using errcode = '22023', message = v_error; end if;
    insert into private.mcy_live_cohort_proposals (teacher_id, kind, title, course_item_id, note, desired_sessions, desired_capacity,
      planned_first_session_at, duration_minutes, idempotency_key, request_hash)
    values (p_actor, p_kind, v_title, p_course_item_id, v_note, p_desired_sessions, p_desired_capacity, p_planned_first_session_at,
      p_duration_minutes, p_idempotency_key, v_hash)
    returning * into p;
    perform private.mcy_live_audit(p_actor, 'live.cohort_propose', 'mcy_live_cohort_proposals', p.id, null,
      jsonb_build_object('kind', p.kind, 'has_note', p.note is not null));
    return private.mcy_live_proposal_json(p, false) || jsonb_build_object('replayed', false);
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.live-quota:' || p_actor::text, 0));
  select * into p from private.mcy_live_cohort_proposals where id = p_proposal_id for update;
  if not found or p.teacher_id <> p_actor then raise exception using errcode = '22023', message = 'proposal_not_found'; end if;
  if p.status <> 'pending' then raise exception using errcode = 'PT409', message = 'proposal_closed'; end if;
  v_new_note := case when p_note is null then p.note else v_note end;
  -- A repeat of the stored values (e.g. a retried edit) changes nothing, whatever revision it carries.
  if (p.kind, p.title, p.course_item_id, p.note, p.desired_sessions, p.desired_capacity, p.planned_first_session_at, p.duration_minutes)
      is not distinct from (p_kind, v_title, p_course_item_id, v_new_note, p_desired_sessions, p_desired_capacity, p_planned_first_session_at,
        p_duration_minutes) then
    return private.mcy_live_proposal_json(p, false) || jsonb_build_object('replayed', true);
  end if;
  if p.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
  -- A planned date may stay as it was after it passed; a new one must be in the future.
  if p_planned_first_session_at is not null and p_planned_first_session_at <= pg_catalog.now()
    and p_planned_first_session_at is distinct from p.planned_first_session_at then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  if private.mcy_live_recent(p_actor, array['live.cohort_propose', 'live.cohort_proposal_update']) >= 20 then
    raise exception using errcode = 'PT429', message = 'proposal_limit_reached';
  end if;
  v_error := private.mcy_live_proposal_course_error(p_actor, p_course_item_id);
  if v_error is not null then raise exception using errcode = '22023', message = v_error; end if;
  update private.mcy_live_cohort_proposals set kind = p_kind, title = v_title, course_item_id = p_course_item_id, note = v_new_note,
    desired_sessions = p_desired_sessions, desired_capacity = p_desired_capacity, planned_first_session_at = p_planned_first_session_at,
    duration_minutes = p_duration_minutes, revision = revision + 1, updated_at = pg_catalog.now()
  where id = p.id returning * into p;
  perform private.mcy_live_audit(p_actor, 'live.cohort_proposal_update', 'mcy_live_cohort_proposals', p.id, null,
    jsonb_build_object('kind', p.kind, 'has_note', p.note is not null));
  return private.mcy_live_proposal_json(p, false) || jsonb_build_object('replayed', false);
end $$;

-- Withdraw a pending proposal of one's own. A second withdraw answers the withdrawn row again. Never refused by the limit.
create function public.mcy_teacher_live_proposal_withdraw(p_actor uuid, p_proposal_id uuid, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p private.mcy_live_cohort_proposals;
begin
  perform private.mcy_live_require_proposer(p_actor);
  if p_proposal_id is null or p_expected_revision is null then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  select * into p from private.mcy_live_cohort_proposals where id = p_proposal_id for update;
  if not found or p.teacher_id <> p_actor then raise exception using errcode = '22023', message = 'proposal_not_found'; end if;
  if p.status = 'withdrawn' then return private.mcy_live_proposal_json(p, false) || jsonb_build_object('replayed', true); end if;
  if p.status <> 'pending' then raise exception using errcode = 'PT409', message = 'proposal_closed'; end if;
  if p.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
  update private.mcy_live_cohort_proposals set status = 'withdrawn', closed_at = pg_catalog.now(), revision = revision + 1,
    updated_at = pg_catalog.now()
  where id = p.id returning * into p;
  perform private.mcy_live_audit(p_actor, 'live.cohort_proposal_withdraw', 'mcy_live_cohort_proposals', p.id, null,
    jsonb_build_object('kind', p.kind));
  return private.mcy_live_proposal_json(p, false) || jsonb_build_object('replayed', false);
end $$;

-- 5. Owner RPCs.
-- p_decision 'open': creates the cohort through mcy_owner_live_cohort_save (teacher = proposer, title/kind/course from the proposal,
-- status 'open'); p_max_learners (null: group unlimited, PT 1-1 one), p_paid_sessions (PT 1-1 required) and p_auto_max_days (null:
-- 120) are the Owner's. 'decline': p_reason_code from the fixed list, nothing else. The same decision again answers replayed true.
create function public.mcy_owner_live_proposal_decide(p_actor uuid, p_proposal_id uuid, p_decision text, p_reason_code text,
  p_max_learners integer, p_paid_sessions integer, p_auto_max_days integer, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p private.mcy_live_cohort_proposals;
  c private.mcy_live_cohorts;
  v_cohort jsonb;
  v_error text;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_proposal_id is null or coalesce(p_decision, '') not in ('open', 'decline') or p_expected_revision is null
    or (p_decision = 'decline') <> (p_reason_code is not null)
    or (p_reason_code is not null and p_reason_code not in ('schedule_conflict', 'course_not_ready', 'capacity', 'pricing_pending', 'other'))
    or (p_decision = 'decline' and (p_max_learners is not null or p_paid_sessions is not null or p_auto_max_days is not null)) then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  select * into p from private.mcy_live_cohort_proposals where id = p_proposal_id for update;
  if not found then raise exception using errcode = '22023', message = 'proposal_not_found'; end if;
  if p.status = 'opened' and p_decision = 'open' then
    select * into c from private.mcy_live_cohorts where id = p.cohort_id;
    return private.mcy_live_proposal_json(p, true) || jsonb_build_object('cohort', private.mcy_live_cohort_json(c), 'replayed', true);
  end if;
  if p.status = 'declined' and p_decision = 'decline' and p.decline_reason_code = p_reason_code then
    return private.mcy_live_proposal_json(p, true) || jsonb_build_object('replayed', true);
  end if;
  if p.status <> 'pending' then raise exception using errcode = 'PT409', message = 'proposal_closed'; end if;
  if p.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;

  if p_decision = 'decline' then
    update private.mcy_live_cohort_proposals set status = 'declined', decline_reason_code = p_reason_code, decided_by = p_actor,
      closed_at = pg_catalog.now(), revision = revision + 1, updated_at = pg_catalog.now()
    where id = p.id returning * into p;
    perform private.mcy_live_audit(p_actor, 'live.cohort_proposal_decline', 'mcy_live_cohort_proposals', p.id, p_reason_code,
      jsonb_build_object('kind', p.kind, 'reason_code', p_reason_code));
    return private.mcy_live_proposal_json(p, true) || jsonb_build_object('replayed', false);
  end if;

  -- The course may have been hidden or moved while the proposal waited.
  v_error := private.mcy_live_proposal_course_error(p.teacher_id, p.course_item_id);
  if v_error is not null then raise exception using errcode = '22023', message = v_error; end if;
  -- LC0 rules, LC0 audit row (live.cohort_create); its errors (teacher_not_active, paid_sessions_required, ...) roll everything back.
  v_cohort := public.mcy_owner_live_cohort_save(p_actor, null, p.kind, p.title, p.teacher_id, p_max_learners, p.course_item_id,
    p_paid_sessions, p_auto_max_days, 'open', 0);
  update private.mcy_live_cohort_proposals set status = 'opened', cohort_id = (v_cohort ->> 'id')::uuid, decided_by = p_actor,
    closed_at = pg_catalog.now(), revision = revision + 1, updated_at = pg_catalog.now()
  where id = p.id returning * into p;
  perform private.mcy_live_audit(p_actor, 'live.cohort_proposal_open', 'mcy_live_cohort_proposals', p.id, null,
    jsonb_build_object('kind', p.kind, 'cohort_id', p.cohort_id));
  return private.mcy_live_proposal_json(p, true) || jsonb_build_object('cohort', v_cohort, 'replayed', false);
end $$;

-- The proposal switch (the LC0 switch stays in mcy_owner_live_settings_set). Shares the settings revision.
create function public.mcy_owner_live_proposals_settings_set(p_actor uuid, p_enabled boolean, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s private.mcy_live_settings;
  v_replayed boolean := false;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_enabled is null or p_expected_revision is null then raise exception using errcode = '22023', message = 'invalid_request'; end if;
  select * into s from private.mcy_live_settings where id = 1 for update;
  if s.teacher_proposals_enabled = p_enabled then
    v_replayed := true;
  else
    if s.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'stale_revision'; end if;
    update private.mcy_live_settings set teacher_proposals_enabled = p_enabled, revision = revision + 1, updated_by = p_actor,
      updated_at = pg_catalog.now() where id = 1 returning * into s;
    perform private.mcy_live_audit(p_actor, 'live.proposals_settings_update', 'mcy_live_settings', null, null,
      jsonb_build_object('teacher_proposals_enabled', s.teacher_proposals_enabled));
  end if;
  return jsonb_build_object('live_enabled', s.enabled, 'teacher_proposals_enabled', s.teacher_proposals_enabled, 'revision', s.revision,
    'replayed', v_replayed);
end $$;

-- 6. Read. Owner: every proposal (pending first; note, teacher id and public name included) and the switches. Teacher: own proposals
-- (no note text), the limits and the courses they may propose for; {enabled: false} while a switch is off. Others: staff_required.
-- p_status: null = all, or one status. At most 200 proposals, 100 courses.
create function public.mcy_live_proposals_read(p_actor uuid, p_status text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.mcy_live_actor(p_actor);
  st private.mcy_live_settings;
begin
  if p_status is not null and p_status not in ('pending', 'opened', 'declined', 'withdrawn') then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  if v_role = 'learner' then raise exception using errcode = '42501', message = 'staff_required'; end if;
  select * into st from private.mcy_live_settings where id = 1;
  if v_role = 'teacher' then
    if not (st.enabled and st.teacher_proposals_enabled) then return jsonb_build_object('enabled', false, 'role', v_role); end if;
    return jsonb_build_object('enabled', true, 'role', v_role,
      'limits', jsonb_build_object('pending_max', 10, 'daily_writes_max', 20,
        'pending', (select count(*) from private.mcy_live_cohort_proposals x where x.teacher_id = p_actor and x.status = 'pending'),
        'writes_24h', private.mcy_live_recent(p_actor, array['live.cohort_propose', 'live.cohort_proposal_update'])),
      'courses', coalesce((select jsonb_agg(jsonb_build_object('item_id', y.item_id, 'title', y.title) order by y.item_id)
        from (select i.item_id, private.mcy_live_course_title(i.item_id) as title from private.mcy_content_items i
          where i.kind = 'course_group' and i.author_kind = 'teacher' and i.author_id = p_actor
            and private.mcy_live_proposal_course_error(p_actor, i.item_id) is null order by i.item_id limit 100) y), '[]'::jsonb),
      'proposals', coalesce((select jsonb_agg(private.mcy_live_proposal_json(x, false) order by x.created_at desc, x.id)
        from private.mcy_live_cohort_proposals x where x.id in (select z.id from private.mcy_live_cohort_proposals z
          where z.teacher_id = p_actor and (p_status is null or z.status = p_status) order by z.created_at desc, z.id limit 200)), '[]'::jsonb));
  end if;
  return jsonb_build_object('enabled', st.enabled and st.teacher_proposals_enabled, 'role', v_role,
    'settings', jsonb_build_object('live_enabled', st.enabled, 'teacher_proposals_enabled', st.teacher_proposals_enabled, 'revision', st.revision),
    'proposals', coalesce((select jsonb_agg(private.mcy_live_proposal_json(x, true) order by x.status = 'pending' desc, x.created_at desc, x.id)
      from private.mcy_live_cohort_proposals x where x.id in (select z.id from private.mcy_live_cohort_proposals z
        where p_status is null or z.status = p_status order by z.status = 'pending' desc, z.created_at desc, z.id limit 200)), '[]'::jsonb));
end $$;

-- 7. Privileges.
revoke all on function private.mcy_live_cohort_proposals_guard(), private.mcy_live_clean_text(text, boolean), private.mcy_live_proposals_open(),
  private.mcy_live_require_proposer(uuid), private.mcy_live_proposal_course_error(uuid, text), private.mcy_live_course_title(text),
  private.mcy_live_proposal_json(private.mcy_live_cohort_proposals, boolean)
  from public, anon, authenticated, service_role;
revoke all on function public.mcy_teacher_live_proposal_save(uuid, uuid, text, text, text, text, integer, integer, timestamptz, integer, text, integer),
  public.mcy_teacher_live_proposal_withdraw(uuid, uuid, integer),
  public.mcy_owner_live_proposal_decide(uuid, uuid, text, text, integer, integer, integer, integer),
  public.mcy_owner_live_proposals_settings_set(uuid, boolean, integer),
  public.mcy_live_proposals_read(uuid, text)
  from public, anon, authenticated;
grant execute on function public.mcy_teacher_live_proposal_save(uuid, uuid, text, text, text, text, integer, integer, timestamptz, integer, text, integer),
  public.mcy_teacher_live_proposal_withdraw(uuid, uuid, integer),
  public.mcy_owner_live_proposal_decide(uuid, uuid, text, text, integer, integer, integer, integer),
  public.mcy_owner_live_proposals_settings_set(uuid, boolean, integer),
  public.mcy_live_proposals_read(uuid, text)
  to service_role;
