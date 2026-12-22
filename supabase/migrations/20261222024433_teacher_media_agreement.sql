-- Teacher media agreement 'teacher-media-0.1' (plan plans/active/2026-12-20-teacher-media-agreement.md, steps 2-3; text and screens
-- approved by the Owner in chat on 21/12/2026). APPLIED to staging on 22/12/2026 as remote version 20261222024433 (the Owner asked for the
-- staging apply; skill mcy-supabase-rollout); any further change is a new migration. Expand-only, plus one in-place patch of mcy_teacher_accept_own_invite.
--
--   * private.mcy_teacher_agreement_versions: each approved text version, its canonical text (the same string as
--     teacherMediaAgreementCanonicalText() in supabase/functions/_shared/teacherMediaAgreementContract.ts) and its SHA-256, which a
--     trigger computes here from the stored text (the client never sends a hash). Rows never change and are never deleted.
--   * private.mcy_teacher_agreement_current: the one current version. A text change is a new version row plus a new pointer.
--   * private.mcy_teacher_agreements: append-only, one row per agree/withdraw (user id, version id, server hash, current version id,
--     part A, part B, event kind, source, request id, time). Agree rows always carry part A (part A is required to activate) and name
--     the current version and its hash. Withdraw rows name the parts withdrawn and carry the version and hash the teacher actually
--     agreed to (their last agree row), with the version that was current at the withdrawal in current_version_id; withdrawing A also
--     withdraws B (Owner Q4, 21/12). No update, no truncate; a row is deleted only by the account deletion cascade.
--   * private.feature_flags 'teacher_media_agreement_required' (default OFF): when ON, mcy_teacher_accept_own_invite refuses a NEW
--     activation (PT409 teacher_media_agreement_required) until the invitee agreed to part A of the current version. OFF keeps the old
--     activation exactly. Turning it on is an Owner decision and a separate reviewed write; nothing here turns it on.
--   * public.mcy_teacher_agreement_record / _status (teacher or invitee; a former teacher with rows may read and withdraw),
--     public.mcy_teacher_agreement_require (the write guard), public.mcy_teacher_agreement_list and
--     public.mcy_teacher_agreement_invite_notice (Owner): security definer, empty search_path, EXECUTE for service_role only, the actor
--     re-checked inside, an idempotent request id, PT409 agreement_version_stale when an agreement names another version and PT409
--     agreement_text_changed when it names another text hash (a withdrawal never depends on either), never 40001/40P01 (INC-002),
--     and one audit event per written row with role, scope and versions only (no email, no name, no text).
--   * Lock order (one per-user lock, no advisory lock): every writer for a user takes that user's auth.users row FIRST and nothing
--     before it. mcy_teacher_accept_own_invite already takes it FOR UPDATE as its first lock (then the invitation row);
--     mcy_teacher_agreement_record takes it FOR NO KEY UPDATE as its first lock (then only reads and inserts). Both modes conflict,
--     so a record and an activation of the same user run one after the other and can never wait on each other in a cycle.
--   * Write guard (Owner 21/12, plan section 15): public.mcy_teacher_agreement_require is the ONE server check every Edge write path
--     that creates or publishes content carrying a teacher's name, likeness or voice calls before its own RPC (one shared helper in
--     supabase/functions/_shared/teacherMediaAgreement.ts; list and reasons in plan section 14). Switch OFF: its first statement
--     answers 'off' before it reads anything else or takes any lock. Switch ON: PT409 media_agreement_required unless the teacher
--     concerned holds part A of the current version. It is enforced at the Edge, not inside each write RPC, because those RPCs are
--     spread over about nine applied migrations (several redefined more than once) and are EXECUTE service_role only, so the Edge is
--     their only caller; one guard there covers every path without text-patching each of them.
--     The Edge asks it only when MCY_TEACHER_MEDIA_AGREEMENT_GUARD_ENABLED is "true": apply this, deploy the Edge, set that variable
--     (this switch still OFF: one extra read, same replies), and only then turn the switch on.
--   * Former teachers (Owner 21/12): a confirmed user with at least one agreement row may read their state and withdraw (source
--     'personal') after their role ended, whatever the switch; that grants nothing else, and only teachers and invitees may agree.
--   * The Owner's review queue after a part-A withdrawal (Owner Q4 decided 21/12 and boards TM8-TM11 approved 21/12, plan sections
--     16-17): nothing is hidden automatically. private.mcy_teacher_agreement_after_withdraw_a (same transaction as the withdrawal,
--     never raises) opens ONE case per withdrawal with one item per lesson of that teacher learners can see now, per live class with
--     enrolled learners and per pending class proposal, all 'waiting'. The Owner decides each item with a mandatory reason
--     (public.mcy_teacher_agreement_withdrawal_decide): 'remove' hides a lesson through the LC3 hide path
--     (private.mcy_td_hide_items) in the same transaction; 'keep' only records; live classes and proposals take 'keep' only (their
--     own reviewed flows end them). Decisions are append-only (a changed mind is a new row with its own reason). A re-agreement to
--     part A marks the open case handled (reagreed_at) and changes no item. Reads: the Owner's list and counts (with reasons) and
--     the teacher's own items (results only, never the reasons), also for a former teacher holding agreement rows.

-- 0. Preconditions: nothing of this exists yet, and the function to patch is the one 20261127031613 created.
do $pre$
begin
  if pg_catalog.to_regclass('private.mcy_teacher_agreements') is not null
     or pg_catalog.to_regclass('private.mcy_teacher_agreement_versions') is not null
     or pg_catalog.to_regclass('private.mcy_teacher_agreement_current') is not null then
    raise exception 'teacher_agreement_drift: tables already exist' using errcode = '55000';
  end if;
  if exists (select 1 from private.feature_flags f where f.flag_key = 'teacher_media_agreement_required') then
    raise exception 'teacher_agreement_drift: the flag already exists' using errcode = '55000';
  end if;
  if pg_catalog.to_regprocedure('public.mcy_teacher_accept_own_invite(uuid,text,text)') is null then
    raise exception 'teacher_agreement_drift: mcy_teacher_accept_own_invite is missing' using errcode = '55000';
  end if;
  if pg_catalog.to_regclass('private.mcy_content_items') is null then
    raise exception 'teacher_agreement_drift: private.mcy_content_items is missing' using errcode = '55000';
  end if;
  -- The removal queue reads the live classes, enrolments and proposals, and hides through the LC3 hide path.
  if pg_catalog.to_regclass('private.mcy_live_cohorts') is null or pg_catalog.to_regclass('private.mcy_entitlements') is null
     or pg_catalog.to_regclass('private.mcy_live_cohort_proposals') is null
     or pg_catalog.to_regprocedure('private.mcy_td_hide_items(uuid,text[])') is null
     or pg_catalog.to_regprocedure('private.mcy_content_effective(text,text)') is null
     or pg_catalog.to_regprocedure('private.mcy_content_review_actor(uuid)') is null then
    raise exception 'teacher_agreement_drift: the live class, proposal or LC3 hide objects are missing' using errcode = '55000';
  end if;
  if pg_catalog.to_regclass('private.mcy_teacher_agreement_withdrawal_cases') is not null then
    raise exception 'teacher_agreement_drift: the withdrawal queue already exists' using errcode = '55000';
  end if;
end
$pre$;

-- 1. Tables.
create table private.mcy_teacher_agreement_versions (
  version_id text primary key check (version_id ~ '^teacher-media-[0-9]{1,3}\.[0-9]{1,3}$'),
  body text not null check (pg_catalog.char_length(body) between 200 and 8000),
  text_hash text not null check (text_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default pg_catalog.clock_timestamp()
);

create table private.mcy_teacher_agreement_current (
  singleton boolean primary key default true check (singleton),
  version_id text not null references private.mcy_teacher_agreement_versions(version_id),
  updated_at timestamptz not null default pg_catalog.clock_timestamp()
);

create table private.mcy_teacher_agreements (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity unique,
  user_id uuid not null references auth.users(id) on delete cascade,
  version_id text not null references private.mcy_teacher_agreement_versions(version_id),
  text_hash text not null check (text_hash ~ '^[0-9a-f]{64}$'),
  current_version_id text not null references private.mcy_teacher_agreement_versions(version_id),
  part_a boolean not null,
  part_b boolean not null,
  event_kind text not null check (event_kind in ('agree', 'withdraw')),
  source text not null check (source in ('first_screen', 'personal')),
  request_id uuid not null,
  created_at timestamptz not null default pg_catalog.clock_timestamp(),
  constraint mcy_teacher_agreements_request unique (user_id, request_id),
  constraint mcy_teacher_agreements_agree_current check (event_kind <> 'agree' or current_version_id = version_id),
  constraint mcy_teacher_agreements_parts check (
    (event_kind = 'agree' and part_a)
    or (event_kind = 'withdraw' and (part_a or part_b) and (not part_a or part_b)))
);
create index mcy_teacher_agreements_user_idx on private.mcy_teacher_agreements (user_id, seq);

alter table private.mcy_teacher_agreement_versions enable row level security;
alter table private.mcy_teacher_agreement_current enable row level security;
alter table private.mcy_teacher_agreements enable row level security;
revoke all on table private.mcy_teacher_agreement_versions, private.mcy_teacher_agreement_current, private.mcy_teacher_agreements
  from public, anon, authenticated, service_role;
revoke all on sequence private.mcy_teacher_agreements_seq_seq from public, anon, authenticated, service_role;
comment on table private.mcy_teacher_agreements is 'Append-only teacher media agreement events (agree/withdraw, parts A/B, version, server text hash, source). Never a name, an email or the text itself.';

-- The Owner's review queue after a part-A withdrawal. A case is never deleted (except with its account) and only ever gains its
-- re-agreement mark; an item never changes; a decision row never changes. Item state = its latest decision (none = waiting).
create table private.mcy_teacher_agreement_withdrawal_cases (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  agreement_id uuid not null unique references private.mcy_teacher_agreements(id) on delete cascade,
  created_at timestamptz not null default pg_catalog.clock_timestamp(),
  reagreed_at timestamptz,
  reagree_agreement_id uuid references private.mcy_teacher_agreements(id) on delete cascade,
  constraint mcy_teacher_agreement_withdrawal_cases_reagree check ((reagreed_at is null) = (reagree_agreement_id is null))
);
create index mcy_teacher_agreement_withdrawal_cases_teacher_idx on private.mcy_teacher_agreement_withdrawal_cases (teacher_id, created_at);
-- At most one case per teacher that no re-agreement has closed yet.
create unique index mcy_teacher_agreement_withdrawal_cases_open_idx on private.mcy_teacher_agreement_withdrawal_cases (teacher_id)
  where reagreed_at is null;

create table private.mcy_teacher_agreement_withdrawal_items (
  case_id uuid not null references private.mcy_teacher_agreement_withdrawal_cases(id) on delete cascade,
  -- A content item id for a lesson, the cohort id for a live class, the proposal id for a proposal (all match this pattern).
  item_id text not null check (item_id ~ '^[a-z0-9_-]{1,80}$'),
  kind text not null check (kind in ('lesson', 'live_class', 'proposal')),
  -- The title learners saw when the case opened (copied, so the Owner's list still reads after a later edit or deletion).
  title text not null check (pg_catalog.char_length(title) between 1 and 200),
  ord integer not null check (ord >= 1),
  primary key (case_id, item_id)
);

create table private.mcy_teacher_agreement_withdrawal_decisions (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity unique,
  case_id uuid not null,
  item_id text not null,
  decision text not null check (decision in ('remove', 'keep')),
  -- The Owner's reason (1-500 characters, not blank). Shown to the Owner only, never to the teacher, never audited.
  reason text not null check (pg_catalog.char_length(reason) between 1 and 500 and pg_catalog.btrim(reason) <> ''),
  previous_state text not null check (previous_state in ('waiting', 'removed', 'kept')),
  hidden integer not null check (hidden >= 0),
  actor_id uuid not null,
  request_id uuid not null unique,
  created_at timestamptz not null default pg_catalog.clock_timestamp(),
  foreign key (case_id, item_id) references private.mcy_teacher_agreement_withdrawal_items(case_id, item_id) on delete cascade
);
create index mcy_teacher_agreement_withdrawal_decisions_item_idx on private.mcy_teacher_agreement_withdrawal_decisions (case_id, item_id, seq);

alter table private.mcy_teacher_agreement_withdrawal_cases enable row level security;
alter table private.mcy_teacher_agreement_withdrawal_items enable row level security;
alter table private.mcy_teacher_agreement_withdrawal_decisions enable row level security;
revoke all on table private.mcy_teacher_agreement_withdrawal_cases, private.mcy_teacher_agreement_withdrawal_items,
  private.mcy_teacher_agreement_withdrawal_decisions from public, anon, authenticated, service_role;
revoke all on sequence private.mcy_teacher_agreement_withdrawal_decisions_seq_seq from public, anon, authenticated, service_role;
comment on table private.mcy_teacher_agreement_withdrawal_decisions is 'Append-only Owner decisions on the review queue after a teacher withdrew media agreement part A (remove/keep, reason, request id).';

-- 2. Guards.
create function private.mcy_teacher_agreement_no_truncate() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = '42501', message = 'teacher_agreement_append_only', detail = tg_table_name;
end $$;
create trigger mcy_teacher_agreements_no_truncate before truncate on private.mcy_teacher_agreements
  for each statement execute function private.mcy_teacher_agreement_no_truncate();
create trigger mcy_teacher_agreement_versions_no_truncate before truncate on private.mcy_teacher_agreement_versions
  for each statement execute function private.mcy_teacher_agreement_no_truncate();
create trigger mcy_teacher_agreement_current_no_truncate before truncate on private.mcy_teacher_agreement_current
  for each statement execute function private.mcy_teacher_agreement_no_truncate();

-- Agreement rows: never updated; deleted only when their account is gone (the ON DELETE CASCADE of account deletion).
create function private.mcy_teacher_agreement_row_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and not exists (select 1 from auth.users u where u.id = old.user_id) then return old; end if;
  raise exception using errcode = '42501', message = 'teacher_agreement_append_only';
end $$;
create trigger mcy_teacher_agreements_guard before update or delete on private.mcy_teacher_agreements
  for each row execute function private.mcy_teacher_agreement_row_guard();

-- Version rows: the hash is always computed here from the stored text; a version never changes and is never deleted.
create function private.mcy_teacher_agreement_version_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.text_hash := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(new.body, 'UTF8')), 'hex');
    new.created_at := pg_catalog.clock_timestamp();
    return new;
  end if;
  raise exception using errcode = '42501', message = 'teacher_agreement_version_immutable';
end $$;
create trigger mcy_teacher_agreement_versions_guard before insert or update or delete on private.mcy_teacher_agreement_versions
  for each row execute function private.mcy_teacher_agreement_version_guard();

create function private.mcy_teacher_agreement_current_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = '42501', message = 'teacher_agreement_current_not_deletable';
end $$;
create trigger mcy_teacher_agreement_current_guard before delete on private.mcy_teacher_agreement_current
  for each row execute function private.mcy_teacher_agreement_current_guard();

-- Queue rows: a case only gains its re-agreement mark (once); items and decisions never change. A row is deleted only by the
-- account deletion cascade (the teacher's account, then its case, then its items and decisions, are already gone).
create function private.mcy_teacher_agreement_withdrawal_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'mcy_teacher_agreement_withdrawal_cases' then
    if tg_op = 'UPDATE' and old.reagreed_at is null and new.reagreed_at is not null and new.reagree_agreement_id is not null
       and new.id = old.id and new.teacher_id = old.teacher_id and new.agreement_id = old.agreement_id
       and new.created_at = old.created_at then
      return new;
    end if;
    if tg_op = 'DELETE' and not exists (select 1 from auth.users u where u.id = old.teacher_id) then return old; end if;
  elsif tg_table_name = 'mcy_teacher_agreement_withdrawal_items' then
    if tg_op = 'DELETE' and not exists (select 1 from private.mcy_teacher_agreement_withdrawal_cases c where c.id = old.case_id) then
      return old;
    end if;
  elsif tg_op = 'DELETE' and not exists (select 1 from private.mcy_teacher_agreement_withdrawal_items i
      where i.case_id = old.case_id and i.item_id = old.item_id) then
    return old;
  end if;
  raise exception using errcode = '42501', message = 'teacher_agreement_append_only';
end $$;
create trigger mcy_teacher_agreement_withdrawal_cases_guard before update or delete on private.mcy_teacher_agreement_withdrawal_cases
  for each row execute function private.mcy_teacher_agreement_withdrawal_guard();
create trigger mcy_teacher_agreement_withdrawal_items_guard before update or delete on private.mcy_teacher_agreement_withdrawal_items
  for each row execute function private.mcy_teacher_agreement_withdrawal_guard();
create trigger mcy_teacher_agreement_withdrawal_decisions_guard before update or delete on private.mcy_teacher_agreement_withdrawal_decisions
  for each row execute function private.mcy_teacher_agreement_withdrawal_guard();
create trigger mcy_teacher_agreement_withdrawal_cases_no_truncate before truncate on private.mcy_teacher_agreement_withdrawal_cases
  for each statement execute function private.mcy_teacher_agreement_no_truncate();
create trigger mcy_teacher_agreement_withdrawal_items_no_truncate before truncate on private.mcy_teacher_agreement_withdrawal_items
  for each statement execute function private.mcy_teacher_agreement_no_truncate();
create trigger mcy_teacher_agreement_withdrawal_decisions_no_truncate before truncate on private.mcy_teacher_agreement_withdrawal_decisions
  for each statement execute function private.mcy_teacher_agreement_no_truncate();

-- 3. Version 0.1 (Owner approved the text on 21/12/2026) and the switch, OFF.
insert into private.mcy_teacher_agreement_versions (version_id, body, text_hash) values ('teacher-media-0.1', $agreement$Cho phép Một chút yoga dùng hình ảnh của bạn
Trước khi bắt đầu, xin bạn đọc và chọn. Bạn có thể đổi ý bất cứ lúc nào trong phần "Cá nhân".
Phần A. Cần để bài học của bạn hiện trong ứng dụng
Tôi đồng ý để Một chút yoga (do Magicpen Digital vận hành) hiển thị trong ứng dụng Một chút yoga, cho học viên (kể cả khách chưa đăng nhập), những nội dung tôi tạo ra và được Owner duyệt: tên hiển thị, lời giới thiệu, ảnh chân dung (nếu tôi đã tải lên và được duyệt), hình ảnh và giọng nói của tôi trong video và ảnh bài học, và tên tôi ghi là người dạy.
Việc hiển thị này chỉ trong ứng dụng và trang giảng viên của Một chút yoga, và chỉ với nội dung đã được duyệt và xuất bản.
Phần B. Không bắt buộc: giới thiệu và truyền thông
Tôi đồng ý để Một chút yoga dùng tên, ảnh chân dung và hình ảnh trích từ video bài học của tôi (không dùng giọng nói riêng ngoài video đã xuất bản) để giới thiệu ứng dụng và khoá học: trên trang cửa hàng ứng dụng (như Google Play), trang web và kênh mạng xã hội của Một chút yoga.
Tôi hiểu: nếu không chọn mục này, bài học của tôi vẫn hiện trong ứng dụng như phần A.
- Thời hạn: đến khi tôi rút lại.
- Rút lại: bạn rút phần B (hoặc cả A) trong "Cá nhân", hoặc gửi email cho đầu mối hỗ trợ. Sau khi rút: chúng tôi ngừng dùng cho nội dung mới và gỡ khỏi trang web, ứng dụng, cửa hàng trong thời gian hợp lý. Bản đã đăng/tải/chụp màn hình trước đó bởi người khác, hoặc đã nằm trong bài đăng cũ trên mạng xã hội, có thể không gỡ hết được.
- Không trả phí cho việc dùng này, trừ khi hai bên có thỏa thuận riêng bằng văn bản.
- Quyền tác giả nội dung bài học: theo quy định về quyền nội dung hiện có khi Owner duyệt phiên bản; thỏa thuận này không chuyển quyền tác giả.
- Không dùng hình ảnh, giọng nói của bạn để huấn luyện hay tạo nội dung bằng AI, và không tạo hình giả giống bạn.
- Liên kết: Chính sách quyền riêng tư (mục giảng viên) và Điều khoản.$agreement$, pg_catalog.repeat('0', 64));
do $hash$
begin
  if (select v.text_hash from private.mcy_teacher_agreement_versions v where v.version_id = 'teacher-media-0.1')
       <> 'b6b1331f07432234cc115fbfeb38d93149b55288f6f0ad5ee4600d4111cc02d7' then
    raise exception 'teacher_agreement_drift: the stored text is not the approved teacher-media-0.1 text' using errcode = '55000';
  end if;
end
$hash$;
insert into private.mcy_teacher_agreement_current (singleton, version_id) values (true, 'teacher-media-0.1');
insert into private.feature_flags (flag_key, description, enabled)
values ('teacher_media_agreement_required',
  'When on, a new teacher activation needs part A of the current teacher media agreement (mcy_teacher_accept_own_invite). Owner decision; default off.',
  false);

-- 4. Private helpers (no role may execute them directly).
create function private.mcy_teacher_agreement_required() returns boolean language sql stable set search_path = '' as $$
  select coalesce((select f.enabled and f.status = 'active' from private.feature_flags f
    where f.flag_key = 'teacher_media_agreement_required'), false)
$$;

-- The state of one user, replayed from their rows in order. Status: none (no row), withdrawn_a (part A withdrawn), needs_reagree
-- (part A agreed for an older version or text), agreed_a_b, agreed_a.
create function private.mcy_teacher_agreement_state(p_user uuid) returns jsonb language plpgsql stable set search_path = '' as $$
declare
  r record;
  v_any boolean := false;
  v_a boolean := false;
  v_b boolean := false;
  v_version text;
  v_hash text;
  v_last timestamptz;
  v_current text;
  v_current_hash text;
  v_status text;
begin
  select c.version_id, v.text_hash into v_current, v_current_hash
  from private.mcy_teacher_agreement_current c
  join private.mcy_teacher_agreement_versions v on v.version_id = c.version_id
  where c.singleton;
  if v_current is null then raise exception using errcode = '55000', message = 'teacher_agreement_unconfigured'; end if;
  for r in select a.event_kind, a.part_a, a.part_b, a.version_id, a.text_hash, a.created_at
      from private.mcy_teacher_agreements a where a.user_id = p_user order by a.seq loop
    v_any := true;
    v_last := r.created_at;
    if r.event_kind = 'agree' then
      v_a := true; v_b := r.part_b; v_version := r.version_id; v_hash := r.text_hash;
    elsif r.part_a then
      v_a := false; v_b := false;
    else
      v_b := false;
    end if;
  end loop;
  v_status := case
    when not v_any then 'none'
    when not v_a then 'withdrawn_a'
    when v_version <> v_current or v_hash <> v_current_hash then 'needs_reagree'
    when v_b then 'agreed_a_b'
    else 'agreed_a' end;
  return pg_catalog.jsonb_build_object('status', v_status, 'part_a', v_a, 'part_b', v_b, 'agreed_version', v_version,
    'current_version', v_current, 'current_text_hash', v_current_hash, 'required', private.mcy_teacher_agreement_required(),
    'last_event_at', v_last);
end $$;

-- Whether a user is an active global teacher now (role assignment in force and public.teachers.active). Reads only, takes no lock.
create function private.mcy_teacher_agreement_is_teacher(p_user uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from private.role_assignments r where r.user_id = p_user and r.role = 'teacher' and r.scope_type = 'global'
        and r.status = 'active' and r.starts_at <= pg_catalog.clock_timestamp()
        and (r.ends_at is null or r.ends_at > pg_catalog.clock_timestamp()))
     and exists (select 1 from public.teachers t where t.user_id = p_user and t.active)
$$;

-- Whether a user is the Owner now (active global owner assignment in force). Reads only, takes no lock.
create function private.mcy_teacher_agreement_is_owner(p_user uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from private.role_assignments r where r.user_id = p_user and r.role = 'owner' and r.scope_type = 'global'
        and r.status = 'active' and r.starts_at <= pg_catalog.clock_timestamp()
        and (r.ends_at is null or r.ends_at > pg_catalog.clock_timestamp()))
$$;

-- Who may record or read an agreement, in this order: 'teacher' (an active global teacher); 'invitee' (before activation, a confirmed
-- account with a delivered, unexpired, unaccepted teacher invitation for the same email hash, which the Edge computes from the
-- verified token as for accept_invite; never the Owner); 'holder' (Owner 21/12: any other confirmed account with at least one
-- agreement row, e.g. a former teacher, so they can still read and withdraw what they agreed to; mcy_teacher_agreement_record refuses
-- a holder's agreement). Everyone else is refused with 42501. Takes no lock itself: the writer (mcy_teacher_agreement_record) has
-- already locked this auth.users row as its first lock; the status read needs no lock.
create function private.mcy_teacher_agreement_actor(p_actor uuid, p_email_hash text) returns text
language plpgsql set search_path = '' as $$
begin
  if p_actor is null then raise exception using errcode = '42501', message = 'teacher_agreement_access_required'; end if;
  perform 1 from auth.users u where u.id = p_actor and u.email_confirmed_at is not null;
  if not found then raise exception using errcode = '42501', message = 'teacher_agreement_access_required'; end if;
  if private.mcy_teacher_agreement_is_teacher(p_actor) then
    return 'teacher';
  end if;
  if p_email_hash is not null and p_email_hash ~ '^[0-9a-f]{64}$'
     and not exists (select 1 from private.role_assignments r where r.user_id = p_actor and r.role = 'owner' and r.status = 'active')
     and exists (select 1 from private.workspace_invites i where i.email_hash = p_email_hash and i.role = 'teacher'
        and i.scope_type = 'global' and i.accepted_at is null and i.expires_at > pg_catalog.now() and i.delivery_state = 'sent') then
    return 'invitee';
  end if;
  if exists (select 1 from private.mcy_teacher_agreements a where a.user_id = p_actor) then
    return 'holder';
  end if;
  raise exception using errcode = '42501', message = 'teacher_agreement_access_required';
end $$;

-- One queue item as JSON. p_owner true adds decided_at and the reason (the Owner's view); the teacher's view never carries them.
create function private.mcy_teacher_agreement_withdrawal_item(p_case uuid, p_item text, p_owner boolean) returns jsonb
language sql stable set search_path = '' as $$
  select pg_catalog.jsonb_build_object('item_id', i.item_id, 'kind', i.kind, 'title', i.title,
      'state', coalesce(case d.decision when 'remove' then 'removed' when 'keep' then 'kept' end, 'waiting'))
    || case when p_owner then pg_catalog.jsonb_build_object('decided_at', d.created_at, 'reason', d.reason) else '{}'::jsonb end
  from private.mcy_teacher_agreement_withdrawal_items i
  left join lateral (select x.decision, x.created_at, x.reason from private.mcy_teacher_agreement_withdrawal_decisions x
    where x.case_id = i.case_id and x.item_id = i.item_id order by x.seq desc limit 1) d on true
  where i.case_id = p_case and i.item_id = p_item
$$;

-- 'pending' while no re-agreement closed the case and at least one item has no decision yet; else 'handled'.
create function private.mcy_teacher_agreement_withdrawal_case_status(p_case uuid) returns text
language sql stable set search_path = '' as $$
  select case
    when c.reagreed_at is not null then 'handled'
    when exists (select 1 from private.mcy_teacher_agreement_withdrawal_items i where i.case_id = c.id
        and not exists (select 1 from private.mcy_teacher_agreement_withdrawal_decisions d where d.case_id = i.case_id and d.item_id = i.item_id))
      then 'pending'
    else 'handled' end
  from private.mcy_teacher_agreement_withdrawal_cases c where c.id = p_case
$$;

-- Owner Q4 (decided 21/12/2026), boards TM8-TM11 (approved 21/12): when part A is withdrawn the Owner reviews each item of the
-- teacher's that learners can see; nothing is hidden here. Inputs: p_user = the teacher whose part A was withdrawn; p_agreement_id
-- = the id of the withdraw row just written. It runs in the same transaction as mcy_teacher_agreement_record, after that row and its
-- audit event, while the caller holds p_user's auth.users row FOR NO KEY UPDATE; it is called for every part-A withdrawal (teacher,
-- invitee or former teacher, switch ON or OFF). It only reads and inserts its own new rows: it takes no row lock and no advisory
-- lock, so it never waits on another user's row (the foreign keys of its inserts lock only p_user's own rows, already held).
-- It never raises: the withdrawal must always be written, so any failure here is caught, the queue rows of this call are rolled
-- back to the inner savepoint, and one audit event with outcome 'failure' (its SQLSTATE only) says the case is missing.
-- Idempotent: while a case of p_user is not closed by a re-agreement, no second case opens (a withdrawal of A needs A held, which
-- needs a re-agreement, which closes the case, so this is a safety net).
-- Items: (1) 'lesson': each video lesson, course group or reading unit the teacher authors with a version learners see now
-- (private.mcy_content_effective), titled by the newest such version; (2) 'live_class': each open or running class they teach with
-- at least one active enrolment; (3) 'proposal': each of their pending class proposals.
create function private.mcy_teacher_agreement_after_withdraw_a(p_user uuid, p_agreement_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_case uuid;
  v_lessons integer := 0;
  v_classes integer := 0;
  v_proposals integer := 0;
begin
  begin
    if exists (select 1 from private.mcy_teacher_agreement_withdrawal_cases c where c.teacher_id = p_user and c.reagreed_at is null) then
      return;
    end if;
    insert into private.mcy_teacher_agreement_withdrawal_cases (teacher_id, agreement_id) values (p_user, p_agreement_id)
    returning id into v_case;
    with lessons as (
      select i.item_id,
        (select v.title from private.mcy_content_versions v where v.item_id = i.item_id
          and private.mcy_content_effective(v.item_id, v.content_hash) order by v.seq desc limit 1) as title
      from private.mcy_content_items i
      where i.author_kind = 'teacher' and i.author_id = p_user and i.kind in ('video_lesson', 'course_group', 'reading_unit')),
    classes as (
      select c.id::text as item_id, c.title, c.created_at from private.mcy_live_cohorts c
      where c.teacher_id = p_user and c.status in ('open', 'active')
        and exists (select 1 from private.mcy_entitlements e where e.subject_kind = 'cohort' and e.cohort_id = c.id and e.status = 'active'
          and (e.valid_until is null or e.valid_until > pg_catalog.now()))),
    proposals as (
      select p.id::text as item_id, p.title, p.created_at from private.mcy_live_cohort_proposals p
      where p.teacher_id = p_user and p.status = 'pending'),
    all_items as (
      select l.item_id, 'lesson' as kind, l.title, 1 as grp, null::timestamptz as at from lessons l where l.title is not null
      union all select c.item_id, 'live_class', c.title, 2, c.created_at from classes c
      union all select p.item_id, 'proposal', p.title, 3, p.created_at from proposals p),
    ins as (
      insert into private.mcy_teacher_agreement_withdrawal_items (case_id, item_id, kind, title, ord)
      select v_case, a.item_id, a.kind, pg_catalog.left(pg_catalog.btrim(a.title), 200),
        (pg_catalog.row_number() over (order by a.grp, a.at, a.title, a.item_id))::integer
      from all_items a
      returning kind)
    select count(*) filter (where kind = 'lesson'), count(*) filter (where kind = 'live_class'), count(*) filter (where kind = 'proposal')
    into v_lessons, v_classes, v_proposals from ins;
    insert into private.audit_events (actor_id, actor_type, action, object_schema, object_table, object_id, outcome, metadata)
    values (p_user, 'user', 'teacher.media_agreement.withdrawal_case', 'private', 'mcy_teacher_agreement_withdrawal_cases', v_case,
      'success', pg_catalog.jsonb_build_object('lessons', v_lessons, 'live_classes', v_classes, 'proposals', v_proposals));
  exception when others then
    begin
      insert into private.audit_events (actor_id, actor_type, action, object_schema, object_table, object_id, outcome, metadata)
      values (p_user, 'system', 'teacher.media_agreement.withdrawal_case', 'private', 'mcy_teacher_agreements', p_agreement_id,
        'failure', pg_catalog.jsonb_build_object('sqlstate', sqlstate));
    exception when others then
      null;
    end;
  end;
end $$;

-- A re-agreement to part A (any agree row) closes the teacher's open case: reagreed_at is set, no item and no decision changes, and
-- nothing that was removed comes back (the Owner shows it again through the usual reviewed visibility switch). Same transaction and
-- same per-user lock as the agree row; it updates only p_user's own case rows.
create function private.mcy_teacher_agreement_after_agree(p_user uuid, p_agreement_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_case uuid;
begin
  update private.mcy_teacher_agreement_withdrawal_cases c
  set reagreed_at = pg_catalog.clock_timestamp(), reagree_agreement_id = p_agreement_id
  where c.teacher_id = p_user and c.reagreed_at is null
  returning c.id into v_case;
  if v_case is not null then
    insert into private.audit_events (actor_id, actor_type, action, object_schema, object_table, object_id, outcome, metadata)
    values (p_user, 'user', 'teacher.media_agreement.withdrawal_case_reagreed', 'private', 'mcy_teacher_agreement_withdrawal_cases',
      v_case, 'success', '{}'::jsonb);
  end if;
end $$;

-- Used by the patched mcy_teacher_accept_own_invite. Switch OFF: answers false before reading or locking anything else, so the
-- activation is the old one. Switch ON: takes no lock of its own; its caller already holds this user's auth.users row FOR UPDATE
-- (its first lock), which is the same per-user row a record call locks first, so a withdrawal cannot slip in between this check and
-- the activation, and the two never wait on each other in a cycle.
create function private.mcy_teacher_agreement_blocks_activation(p_user uuid) returns boolean
language plpgsql set search_path = '' as $$
begin
  if not private.mcy_teacher_agreement_required() then return false; end if;
  return (private.mcy_teacher_agreement_state(p_user) ->> 'status') not in ('agreed_a', 'agreed_a_b');
end $$;

-- 5. Service-only RPCs.
-- Record one agree or withdraw. p_event 'agree': p_part_a must be true, p_part_b is the optional part B. p_event 'withdraw':
-- p_part_a true withdraws A and B; p_part_a false with p_part_b true withdraws B only. A call that changes nothing writes nothing
-- (changed=false); a repeated p_request_id answers the current state without a second row. An invitee may only use source
-- 'first_screen'. p_version_id and p_text_hash name the text the screen showed: an agreement to another version is PT409
-- agreement_version_stale, to another text hash PT409 agreement_text_changed. A withdrawal checks neither (a teacher can always
-- withdraw, whatever text the build shows); its row carries the version and hash of the teacher's last agree row, and the version
-- current at that moment in current_version_id. Answer: {changed, agreement: state}.
create function public.mcy_teacher_agreement_record(p_actor_id uuid, p_email_hash text, p_event text, p_version_id text,
  p_text_hash text, p_part_a boolean, p_part_b boolean, p_source text, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_role text;
  v_state jsonb;
  v_current text;
  v_current_hash text;
  v_status text;
  v_a boolean;
  v_b boolean;
  v_write_a boolean;
  v_write_b boolean;
  v_row_version text;
  v_row_hash text;
  v_id uuid;
begin
  if p_event is null or p_event not in ('agree', 'withdraw') or p_version_id is null or p_part_a is null or p_part_b is null
     or p_source is null or p_source not in ('first_screen', 'personal') or p_request_id is null
     or (p_event = 'agree' and not p_part_a) or (p_event = 'withdraw' and not p_part_a and not p_part_b)
     or (p_event = 'agree' and (p_text_hash is null or p_text_hash !~ '^[0-9a-f]{64}$')) then
    raise exception using errcode = '22023', message = 'invalid_teacher_agreement';
  end if;
  -- First and only lock: this user's auth.users row (the order mcy_teacher_accept_own_invite also uses; see the header).
  perform 1 from auth.users u where u.id = p_actor_id for no key update;
  v_role := private.mcy_teacher_agreement_actor(p_actor_id, p_email_hash);
  if v_role = 'invitee' and p_source <> 'first_screen' then
    raise exception using errcode = '22023', message = 'invalid_teacher_agreement';
  end if;
  -- A former teacher (or anyone else holding rows without a teacher role or invitation) may only withdraw, from "Cá nhân".
  if v_role = 'holder' and p_event = 'agree' then
    raise exception using errcode = '42501', message = 'teacher_agreement_access_required';
  end if;
  if v_role = 'holder' and p_source <> 'personal' then
    raise exception using errcode = '22023', message = 'invalid_teacher_agreement';
  end if;
  if exists (select 1 from private.mcy_teacher_agreements a where a.user_id = p_actor_id and a.request_id = p_request_id) then
    return pg_catalog.jsonb_build_object('changed', false, 'agreement', private.mcy_teacher_agreement_state(p_actor_id));
  end if;
  select c.version_id, v.text_hash into v_current, v_current_hash
  from private.mcy_teacher_agreement_current c
  join private.mcy_teacher_agreement_versions v on v.version_id = c.version_id
  where c.singleton;
  if v_current is null then raise exception using errcode = '55000', message = 'teacher_agreement_unconfigured'; end if;
  if p_event = 'agree' and p_version_id <> v_current then
    raise exception using errcode = 'PT409', message = 'agreement_version_stale';
  end if;
  if p_event = 'agree' and p_text_hash <> v_current_hash then
    raise exception using errcode = 'PT409', message = 'agreement_text_changed';
  end if;

  v_state := private.mcy_teacher_agreement_state(p_actor_id);
  v_status := v_state ->> 'status';
  v_a := (v_state ->> 'part_a')::boolean;
  v_b := (v_state ->> 'part_b')::boolean;
  if p_event = 'agree' then
    if v_status in ('agreed_a', 'agreed_a_b') then
      if v_b = p_part_b then
        return pg_catalog.jsonb_build_object('changed', false, 'agreement', v_state);
      end if;
      if v_b and not p_part_b then
        -- Dropping B goes through a withdrawal, so the record says so.
        raise exception using errcode = 'PT409', message = 'agreement_withdraw_required';
      end if;
    end if;
    v_write_a := true;
    v_write_b := p_part_b;
    v_row_version := v_current;
    v_row_hash := v_current_hash;
  else
    if p_part_a then
      if not v_a then return pg_catalog.jsonb_build_object('changed', false, 'agreement', v_state); end if;
      v_write_a := true;
      v_write_b := true; -- Owner Q4: withdrawing A also withdraws B.
    else
      if not v_b then return pg_catalog.jsonb_build_object('changed', false, 'agreement', v_state); end if;
      v_write_a := false;
      v_write_b := true;
    end if;
    -- What is withdrawn is what the teacher agreed to: the version and hash of their last agree row (one exists, since A is held).
    select a.version_id, a.text_hash into v_row_version, v_row_hash
    from private.mcy_teacher_agreements a where a.user_id = p_actor_id and a.event_kind = 'agree' order by a.seq desc limit 1;
    if v_row_version is null then raise exception using errcode = '55000', message = 'teacher_agreement_inconsistent'; end if;
  end if;

  insert into private.mcy_teacher_agreements (user_id, version_id, text_hash, current_version_id, part_a, part_b, event_kind, source,
    request_id)
  values (p_actor_id, v_row_version, v_row_hash, v_current, v_write_a, v_write_b, p_event, p_source, p_request_id)
  returning id into v_id;
  insert into private.audit_events (actor_id, actor_type, action, object_schema, object_table, object_id, outcome, metadata)
  values (p_actor_id, 'user', 'teacher.media_agreement.' || p_event, 'private', 'mcy_teacher_agreements', v_id, 'success',
    pg_catalog.jsonb_build_object('role', v_role, 'scope_type', 'global', 'version', v_row_version, 'current_version', v_current));
  if p_event = 'withdraw' and v_write_a then
    perform private.mcy_teacher_agreement_after_withdraw_a(p_actor_id, v_id);
  elsif p_event = 'agree' then
    perform private.mcy_teacher_agreement_after_agree(p_actor_id, v_id);
  end if;
  return pg_catalog.jsonb_build_object('changed', true, 'agreement', private.mcy_teacher_agreement_state(p_actor_id));
end $$;

-- The caller's own state (teacher, invitee, or a former teacher holding agreement rows).
create function public.mcy_teacher_agreement_status(p_actor_id uuid, p_email_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.mcy_teacher_agreement_actor(p_actor_id, p_email_hash);
  return private.mcy_teacher_agreement_state(p_actor_id);
end $$;

-- The Owner's status list: every teacher row (active or not) and every user with an agreement row; ids, flags, version and times
-- only (the screen maps ids to the roster's labels). Owner only (private.mcy_content_review_actor; everyone else 42501).
create function public.mcy_teacher_agreement_list(p_actor_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_state jsonb;
  v_rows jsonb := '[]'::jsonb;
  v_current text;
  v_current_hash text;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then
    raise exception using errcode = '42501', message = 'owner_access_required';
  end if;
  select c.version_id, v.text_hash into v_current, v_current_hash
  from private.mcy_teacher_agreement_current c
  join private.mcy_teacher_agreement_versions v on v.version_id = c.version_id
  where c.singleton;
  if v_current is null then raise exception using errcode = '55000', message = 'teacher_agreement_unconfigured'; end if;
  for r in select u.user_id, coalesce(t.active, false) as active
      from (select t0.user_id from public.teachers t0 union select a.user_id from private.mcy_teacher_agreements a) u
      left join public.teachers t on t.user_id = u.user_id
      order by u.user_id limit 1000 loop
    v_state := private.mcy_teacher_agreement_state(r.user_id);
    v_rows := v_rows || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('user_id', r.user_id, 'active', r.active,
      'status', v_state -> 'status', 'part_a', v_state -> 'part_a', 'part_b', v_state -> 'part_b',
      'agreed_version', v_state -> 'agreed_version', 'last_event_at', v_state -> 'last_event_at'));
  end loop;
  return pg_catalog.jsonb_build_object('current_version', v_current, 'current_text_hash', v_current_hash,
    'required', private.mcy_teacher_agreement_required(), 'teachers', v_rows);
end $$;

-- Whether the Owner's invitation email carries the approved agreement line (board TM6, Owner Q9): true only while the switch is ON.
-- Owner only (private.mcy_content_review_actor; everyone else 42501). The Edge omits the line on any error (fail closed).
create function public.mcy_teacher_agreement_invite_notice(p_actor_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if private.mcy_content_review_actor(p_actor_id) is distinct from 'owner' then
    raise exception using errcode = '42501', message = 'owner_access_required';
  end if;
  return private.mcy_teacher_agreement_required();
end $$;

-- The write guard (Owner 21/12, plan sections 14-15). The Edge calls it once, after the B10 MFA gate and before the action's own RPC,
-- for every write that creates or publishes content carrying a teacher's name, likeness or voice. Answers:
--   'off'             the switch is OFF: the FIRST statement, before any other read, any validation or any lock, so OFF is the old
--                     behaviour exactly (the Edge then runs the action unchanged);
--   'not_applicable'  ON, but no teacher is concerned (an Owner write of MCY content, or a caller who is neither Owner nor teacher;
--                     the action's own RPC still decides who may act);
--   'agreed'          ON and the teacher concerned holds part A of the current version;
--   PT409 media_agreement_required  ON and they do not (status none, withdrawn_a or needs_reagree).
-- The teacher concerned: for the Owner, the author of p_item_id when that item is a teacher's (publishing a lesson), else p_subject_id
-- (approving or publishing that teacher's profile or portrait); for an active teacher, always themselves (p_subject_id and p_item_id
-- are ignored, so a teacher can never ask about someone else). Reads only and takes no lock: the switch, the role rows, the item row
-- and the agreement rows. A withdrawal that commits between this answer and the action's own transaction is not seen by that one
-- write (separate transactions at the Edge); the next guarded write is refused. Owner-reviewed removal handles what was published.
create function public.mcy_teacher_agreement_require(p_actor_id uuid, p_subject_id uuid, p_item_id text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_subject uuid;
begin
  if not private.mcy_teacher_agreement_required() then return 'off'; end if;
  if p_actor_id is null then raise exception using errcode = '42501', message = 'teacher_agreement_access_required'; end if;
  if private.mcy_teacher_agreement_is_owner(p_actor_id) then
    if p_item_id is not null then
      if p_item_id !~ '^[a-z0-9_-]{1,80}$' then
        raise exception using errcode = '22023', message = 'invalid_teacher_agreement';
      end if;
      select case when i.author_kind = 'teacher' then i.author_id end into v_subject
      from private.mcy_content_items i where i.item_id = p_item_id;
    else
      v_subject := p_subject_id;
    end if;
  elsif private.mcy_teacher_agreement_is_teacher(p_actor_id) then
    v_subject := p_actor_id;
  end if;
  if v_subject is null then return 'not_applicable'; end if;
  if (private.mcy_teacher_agreement_state(v_subject) ->> 'status') not in ('agreed_a', 'agreed_a_b') then
    raise exception using errcode = 'PT409', message = 'media_agreement_required';
  end if;
  return 'agreed';
end $$;

-- The Owner's review queue (plan section 16). Owner only (private.mcy_content_review_actor; everyone else 42501).
-- List: the cases of one filter ('pending' or 'handled'), newest first (at most 200), each with all its items in order, every item
-- with its state, the time of its latest decision and that decision's reason; plus the pending counts of the summary.
create function public.mcy_teacher_agreement_withdrawal_summary(p_actor_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if private.mcy_content_review_actor(p_actor_id) is distinct from 'owner' then
    raise exception using errcode = '42501', message = 'owner_access_required';
  end if;
  return (select pg_catalog.jsonb_build_object('pending_cases', count(*)::integer,
      'pending_items', coalesce(sum((select count(*) from private.mcy_teacher_agreement_withdrawal_items i where i.case_id = c.id
        and not exists (select 1 from private.mcy_teacher_agreement_withdrawal_decisions d where d.case_id = i.case_id and d.item_id = i.item_id))), 0)::integer)
    from private.mcy_teacher_agreement_withdrawal_cases c
    where private.mcy_teacher_agreement_withdrawal_case_status(c.id) = 'pending');
end $$;

create function public.mcy_teacher_agreement_withdrawal_list(p_actor_id uuid, p_filter text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_cases jsonb;
begin
  if private.mcy_content_review_actor(p_actor_id) is distinct from 'owner' then
    raise exception using errcode = '42501', message = 'owner_access_required';
  end if;
  if p_filter is null or p_filter not in ('pending', 'handled') then
    raise exception using errcode = '22023', message = 'invalid_withdrawal_request';
  end if;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('case_id', c.id, 'teacher_user_id', c.teacher_id,
      'withdrawn_at', c.created_at, 'status', c.status, 'reagreed_at', c.reagreed_at,
      'items', coalesce((select pg_catalog.jsonb_agg(private.mcy_teacher_agreement_withdrawal_item(i.case_id, i.item_id, true) order by i.ord)
        from private.mcy_teacher_agreement_withdrawal_items i where i.case_id = c.id), '[]'::jsonb)) order by c.created_at desc, c.id), '[]'::jsonb)
  into v_cases
  from (select c0.*, private.mcy_teacher_agreement_withdrawal_case_status(c0.id) as status
        from private.mcy_teacher_agreement_withdrawal_cases c0
        where private.mcy_teacher_agreement_withdrawal_case_status(c0.id) = p_filter
        order by c0.created_at desc, c0.id limit 200) c;
  return pg_catalog.jsonb_build_object('cases', v_cases) || public.mcy_teacher_agreement_withdrawal_summary(p_actor_id);
end $$;

-- One Owner decision on one item. p_decision 'remove' (lessons only) hides the lesson for learners through the LC3 hide path in this
-- transaction (Editor's choice entry dropped, a display event written; the Edge then republishes the learner snapshot); 'keep' only
-- records. p_reason is required (1-500 characters, not blank). p_expected_state is the state the Owner's screen showed: any other
-- current state is PT409 withdrawal_item_changed (nothing written). Deciding what the item already is writes nothing (changed false).
-- Both remove -> keep and keep -> remove are allowed, each as a new row with its own reason; keep after remove does NOT show the lesson
-- again (the Owner uses the usual reviewed visibility switch). A repeated p_request_id answers the item without a second row; the same
-- request id for another item or decision is 22023. Lock order: for 'remove', the display-config advisory lock and then the item's
-- content lock (the order of public.mcy_teacher_content_hide and the LC3 execute), then the queue item row FOR UPDATE, so two
-- decisions on one item run one after the other. Answer: {changed, replayed, hidden, item} (item with decided_at and reason).
create function public.mcy_teacher_agreement_withdrawal_decide(p_actor_id uuid, p_case_id uuid, p_item_id text, p_decision text,
  p_reason text, p_expected_state text, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_kind text;
  v_state text;
  v_prior record;
  v_hidden integer := 0;
  v_id uuid;
begin
  if private.mcy_content_review_actor(p_actor_id) is distinct from 'owner' then
    raise exception using errcode = '42501', message = 'owner_access_required';
  end if;
  if p_case_id is null or p_item_id is null or p_item_id !~ '^[a-z0-9_-]{1,80}$' or p_decision is null
     or p_decision not in ('remove', 'keep') or p_reason is null or pg_catalog.char_length(p_reason) not between 1 and 500
     or pg_catalog.btrim(p_reason) = '' or p_expected_state is null or p_expected_state not in ('waiting', 'removed', 'kept')
     or p_request_id is null then
    raise exception using errcode = '22023', message = 'invalid_withdrawal_request';
  end if;
  if p_decision = 'remove' then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-display-config', 0));
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-content-item:' || p_item_id, 0));
  end if;
  select i.kind into v_kind from private.mcy_teacher_agreement_withdrawal_items i
  where i.case_id = p_case_id and i.item_id = p_item_id for update;
  if v_kind is null then
    raise exception using errcode = 'PT404', message = 'withdrawal_item_not_found';
  end if;
  -- Re-checked after the wait: the Owner may have lost the role meanwhile.
  if private.mcy_content_review_actor(p_actor_id) is distinct from 'owner' then
    raise exception using errcode = '42501', message = 'owner_access_required';
  end if;
  select d.case_id, d.item_id, d.decision into v_prior from private.mcy_teacher_agreement_withdrawal_decisions d
  where d.request_id = p_request_id;
  if found then
    if v_prior.case_id <> p_case_id or v_prior.item_id <> p_item_id or v_prior.decision <> p_decision then
      raise exception using errcode = '22023', message = 'invalid_withdrawal_request';
    end if;
    return pg_catalog.jsonb_build_object('changed', false, 'replayed', true, 'hidden', 0,
      'item', private.mcy_teacher_agreement_withdrawal_item(p_case_id, p_item_id, true));
  end if;
  if p_decision = 'remove' and v_kind <> 'lesson' then
    raise exception using errcode = '22023', message = 'withdrawal_decision_not_allowed';
  end if;
  v_state := private.mcy_teacher_agreement_withdrawal_item(p_case_id, p_item_id, false) ->> 'state';
  if v_state <> p_expected_state then
    raise exception using errcode = 'PT409', message = 'withdrawal_item_changed';
  end if;
  if (p_decision = 'remove' and v_state = 'removed') or (p_decision = 'keep' and v_state = 'kept') then
    return pg_catalog.jsonb_build_object('changed', false, 'replayed', false, 'hidden', 0,
      'item', private.mcy_teacher_agreement_withdrawal_item(p_case_id, p_item_id, true));
  end if;
  if p_decision = 'remove' then
    v_hidden := private.mcy_td_hide_items(p_actor_id, array[p_item_id]);
  end if;
  insert into private.mcy_teacher_agreement_withdrawal_decisions (case_id, item_id, decision, reason, previous_state, hidden, actor_id,
    request_id)
  values (p_case_id, p_item_id, p_decision, p_reason, v_state, v_hidden, p_actor_id, p_request_id)
  returning id into v_id;
  insert into private.audit_events (actor_id, actor_type, action, object_schema, object_table, object_id, outcome, request_id, metadata)
  values (p_actor_id, 'user', 'teacher.media_agreement.withdrawal_decision', 'private', 'mcy_teacher_agreement_withdrawal_decisions',
    v_id, 'success', p_request_id::text, pg_catalog.jsonb_build_object('case_id', p_case_id, 'kind', v_kind, 'decision', p_decision,
      'previous_state', v_state, 'hidden', v_hidden));
  return pg_catalog.jsonb_build_object('changed', true, 'replayed', false, 'hidden', v_hidden,
    'item', private.mcy_teacher_agreement_withdrawal_item(p_case_id, p_item_id, true));
end $$;

-- The teacher's own items (board TM10): each item of their cases once (the newest case wins), with its state only; never the
-- Owner's reason or the decision time. An active teacher, an invitee or a former teacher holding agreement rows
-- (private.mcy_teacher_agreement_actor; everyone else 42501). At most 500 items.
create function public.mcy_teacher_agreement_withdrawal_mine(p_actor_id uuid, p_email_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.mcy_teacher_agreement_actor(p_actor_id, p_email_hash);
  return pg_catalog.jsonb_build_object('items', coalesce((select pg_catalog.jsonb_agg(x.j order by x.created_at desc, x.ord) from (
      select distinct on (i.item_id) private.mcy_teacher_agreement_withdrawal_item(i.case_id, i.item_id, false) as j, c.created_at, i.ord
      from private.mcy_teacher_agreement_withdrawal_items i
      join private.mcy_teacher_agreement_withdrawal_cases c on c.id = i.case_id
      where c.teacher_id = p_actor_id
      order by i.item_id, c.created_at desc
      limit 500) x), '[]'::jsonb));
end $$;

revoke all on function private.mcy_teacher_agreement_no_truncate(), private.mcy_teacher_agreement_row_guard(),
  private.mcy_teacher_agreement_version_guard(), private.mcy_teacher_agreement_current_guard(),
  private.mcy_teacher_agreement_required(), private.mcy_teacher_agreement_state(uuid), private.mcy_teacher_agreement_actor(uuid, text),
  private.mcy_teacher_agreement_after_withdraw_a(uuid, uuid), private.mcy_teacher_agreement_blocks_activation(uuid),
  private.mcy_teacher_agreement_is_teacher(uuid), private.mcy_teacher_agreement_is_owner(uuid),
  private.mcy_teacher_agreement_withdrawal_guard(), private.mcy_teacher_agreement_withdrawal_item(uuid, text, boolean),
  private.mcy_teacher_agreement_withdrawal_case_status(uuid), private.mcy_teacher_agreement_after_agree(uuid, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.mcy_teacher_agreement_record(uuid, text, text, text, text, boolean, boolean, text, uuid),
  public.mcy_teacher_agreement_status(uuid, text), public.mcy_teacher_agreement_list(uuid),
  public.mcy_teacher_agreement_invite_notice(uuid), public.mcy_teacher_agreement_require(uuid, uuid, text),
  public.mcy_teacher_agreement_withdrawal_summary(uuid), public.mcy_teacher_agreement_withdrawal_list(uuid, text),
  public.mcy_teacher_agreement_withdrawal_decide(uuid, uuid, text, text, text, text, uuid),
  public.mcy_teacher_agreement_withdrawal_mine(uuid, text)
  from public, anon, authenticated;
grant execute on function public.mcy_teacher_agreement_record(uuid, text, text, text, text, boolean, boolean, text, uuid),
  public.mcy_teacher_agreement_status(uuid, text), public.mcy_teacher_agreement_list(uuid),
  public.mcy_teacher_agreement_invite_notice(uuid), public.mcy_teacher_agreement_require(uuid, uuid, text),
  public.mcy_teacher_agreement_withdrawal_summary(uuid), public.mcy_teacher_agreement_withdrawal_list(uuid, text),
  public.mcy_teacher_agreement_withdrawal_decide(uuid, uuid, text, text, text, text, uuid),
  public.mcy_teacher_agreement_withdrawal_mine(uuid, text)
  to service_role;

-- 6. Patch mcy_teacher_accept_own_invite in place (drift guard): one check right before a NEW activation consumes the invitation.
-- The idempotent "already active" answer above it is unchanged. Owner, grants, security definer and the empty search_path are kept
-- because the live definition is re-executed with only this insertion.
do $patch$
declare
  v_oid oid := pg_catalog.to_regprocedure('public.mcy_teacher_accept_own_invite(uuid,text,text)')::oid;
  v_def text;
  v_anchor text := E'\n  update private.workspace_invites i\n  set accepted_at = pg_catalog.now(), accepted_by = p_actor_id, delivery_updated_at = pg_catalog.now()\n  where i.id = v_invite.id;\n';
  v_check text := E'\n  if private.mcy_teacher_agreement_blocks_activation(p_actor_id) then\n    raise exception using errcode = ''PT409'', message = ''teacher_media_agreement_required'';\n  end if;\n';
begin
  v_def := pg_catalog.pg_get_functiondef(v_oid);
  if (pg_catalog.char_length(v_def) - pg_catalog.char_length(pg_catalog.replace(v_def, v_anchor, ''))) / pg_catalog.char_length(v_anchor) <> 1
     or pg_catalog.strpos(v_def, 'teacher_media_agreement_required') > 0
     or pg_catalog.strpos(v_def, 'Invitation required') = 0 then
    raise exception 'teacher_agreement_drift: mcy_teacher_accept_own_invite does not hold the expected activation step exactly once'
      using errcode = '55000';
  end if;
  execute pg_catalog.replace(v_def, v_anchor, v_check || v_anchor);
end
$patch$;
