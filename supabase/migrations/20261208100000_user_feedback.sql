-- E4 user feedback, backend (plan plans/active/2026-12-08-feedback-backend-1b.md, parent plan 2026-12-06-early-access-and-feedback.md;
-- Owner decisions 8/12 rows 11-14 and boards E0c learner screen / E0d Owner inbox). LOCAL DRAFT: not applied anywhere. The coordinator
-- renames this file to the remote version when the Owner asks for the staging apply (skill mcy-supabase-rollout).
--
-- What it stores and why:
--  * private.mcy_feedback: one row per idea / dislike / bug report. user_id is null for a guest and cascades with the account
--    (delete_my_account deletes auth.users, so feedback goes with it). Body 1..1000 characters after cleaning (control, invisible
--    format and bidi characters removed, tabs to spaces, CR to LF, trimmed); stored and shown as plain text only. screen_hint /
--    app_version / locale only when the learner left "gửi kèm phiên bản và tên màn" on; contact_email only when a signed-in learner
--    with a confirmed email switched "cho phép liên hệ" on, read here from the verified account (never from the request). Never sent
--    to AI, never to analytics.
--  * private.mcy_feedback_guest_buckets: daily counters per Vietnamese calendar day (Asia/Ho_Chi_Minh): how many guest submissions
--    each hashed-IP bucket made (3 per day), the shared 'unknown' bucket for requests without an IP (same cap), the 'all' row (200
--    guest rows per day in total) and the 'accounts' row (1000 signed-in rows per day in total); the two totals are circuit breakers.
--    Supabase anonymous users (auth.users.is_anonymous) count as guests here and cannot leave a contact email.
--  * private.mcy_feedback_daily_salt: a random salt per day, generated lazily. The Edge sends sha256 of the IP (an IPv6 address
--    reduced to its /64); the bucket is sha256(salt || that), so no raw IP reaches the database and yesterday's buckets cannot be
--    linked to an address once the salt is gone. No server secret.
-- Limits: an account 5 submissions per rolling 24 hours; guests per calendar day (the salt rotates daily). Repeating the same client
-- request id never creates a second row (unique per actor: (user_id, client_request_id) for accounts, client_request_id among
-- guests).
-- Deletion is LAZY, not on a timer (there is no background job): rows older than 12 months (up to 100 per call on submit, all of them
-- on an Owner inbox read), salts of past days and counters older than 48 hours are deleted by the next submit or Owner inbox read.
-- With no traffic at all they stay until that next call, so "12 months" and the Owner's "giữ ≤ 24 giờ" for the salt are upper bounds
-- only while the service is in use.
-- Owner actions: list (kind/status filters, 25 per page, total for the active filter), get, set status + note with an optimistic
-- revision (PT409 when stale), delete. Owner only (private.mcy_live_require_owner from 20261203141401: confirmed email, active global
-- owner role, not banned or deleted); teachers, reviewers and learners get 42501.
-- Expand-only. RLS on, every table privilege revoked from public, anon, authenticated, service_role; RPCs security definer with an
-- empty search_path, EXECUTE for service_role only; errors: 22023 invalid, 42501 forbidden, PT409 conflict, PT429 limit.

-- 1. Tables.
create table private.mcy_feedback (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  client_request_id uuid not null,
  kind text not null check (kind in ('idea', 'dislike', 'bug')),
  body text not null check (pg_catalog.char_length(body) between 1 and 1000
    and body !~ '[\x01-\x09\x0B-\x1F\x7F-\x9F\u00AD\u061C\u200B\u200E-\u200F\u2028-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]'
    and body = pg_catalog.btrim(body, E' \n')),
  screen_hint text check (screen_hint is null or screen_hint ~ '^[a-z0-9][a-z0-9._/-]{0,63}$'),
  app_version text check (app_version is null or app_version ~ '^[0-9A-Za-z][0-9A-Za-z.+-]{0,31}$'),
  locale text check (locale is null or locale ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8}){0,2}$'),
  contact_email text check (contact_email is null or (user_id is not null and pg_catalog.char_length(contact_email) between 3 and 320)),
  status text not null default 'new' check (status in ('new', 'triaged', 'done')),
  owner_note text check (owner_note is null or (pg_catalog.char_length(owner_note) between 1 and 2000
    and owner_note !~ '[\x01-\x09\x0B-\x1F\x7F-\x9F\u00AD\u061C\u200B\u200E-\u200F\u2028-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]')),
  revision integer not null default 1 check (revision >= 1),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);
create unique index mcy_feedback_account_request_idx on private.mcy_feedback (user_id, client_request_id) where user_id is not null;
create unique index mcy_feedback_guest_request_idx on private.mcy_feedback (client_request_id) where user_id is null;
create index mcy_feedback_user_created_idx on private.mcy_feedback (user_id, created_at desc) where user_id is not null;
create index mcy_feedback_created_idx on private.mcy_feedback (created_at desc, id desc);

create table private.mcy_feedback_guest_buckets (
  bucket text not null check (bucket ~ '^([0-9a-f]{64}|unknown|all|accounts)$'),
  day date not null,
  count integer not null check (count >= 1 and count <= case when bucket = 'accounts' then 1000 else 200 end),
  primary key (bucket, day)
);

create table private.mcy_feedback_daily_salt (
  day date primary key,
  salt text not null check (salt ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default pg_catalog.now()
);

alter table private.mcy_feedback enable row level security;
alter table private.mcy_feedback_guest_buckets enable row level security;
alter table private.mcy_feedback_daily_salt enable row level security;
revoke all on table private.mcy_feedback, private.mcy_feedback_guest_buckets, private.mcy_feedback_daily_salt
  from public, anon, authenticated, service_role;
comment on table private.mcy_feedback is 'Learner feedback (idea, dislike, bug). Plain text, never to AI or analytics. Cascades with the account; rows older than 12 months are deleted lazily by the next submit or Owner inbox read.';
comment on table private.mcy_feedback_guest_buckets is 'Feedback counts per day: salted hashed-IP guest buckets, the shared unknown bucket, the all-guests row and the all-accounts row. No raw IP.';
comment on table private.mcy_feedback_daily_salt is 'Random salt of the current day for guest IP buckets; deleted lazily by the first submit or Owner inbox read of a later day.';

-- 2. Private helpers (no role may execute them directly).
-- The same cleaning as cleanFeedbackText in supabase/functions/_shared/feedbackContract.ts (except Unicode NFC and lone surrogates,
-- done at the Edge). The class below, and the two in the table checks, are FEEDBACK_STRIPPED_RANGES of that file written as escapes;
-- tests/feedback-handler.test.mjs fails when they differ.
create function private.mcy_feedback_clean(p_text text) returns text language sql immutable set search_path = '' as $$
  select pg_catalog.btrim(pg_catalog.regexp_replace(
    pg_catalog.replace(pg_catalog.replace(pg_catalog.replace(p_text, E'\r\n', E'\n'), E'\r', E'\n'), E'\t', ' '),
    '[\x01-\x09\x0B-\x1F\x7F-\x9F\u00AD\u061C\u200B\u200E-\u200F\u2028-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]', '', 'g'), E' \n')
$$;

create function private.mcy_feedback_json(f private.mcy_feedback) returns jsonb language sql stable set search_path = '' as $$
  select pg_catalog.jsonb_build_object('id', f.id, 'kind', f.kind, 'body', f.body, 'status', f.status, 'owner_note', f.owner_note,
    'revision', f.revision, 'created_at', f.created_at, 'updated_at', f.updated_at, 'from_account', f.user_id is not null,
    'contact_email', f.contact_email, 'screen_hint', f.screen_hint, 'app_version', f.app_version, 'locale', f.locale)
$$;

-- Lazy deletion, run by every submit (p_limit 100) and every Owner inbox read (p_limit null = all). Nothing runs on a timer.
create function private.mcy_feedback_purge_expired(p_limit integer) returns integer language plpgsql set search_path = '' as $$
declare
  v_count integer;
begin
  -- Oldest first through mcy_feedback_created_idx; a bounded batch keeps a submit cheap even after a long quiet period.
  delete from private.mcy_feedback f where f.id in (
    select x.id from private.mcy_feedback x where x.created_at < pg_catalog.now() - interval '12 months'
    order by x.created_at, x.id limit p_limit);
  get diagnostics v_count = row_count;
  -- Past salts and old counters also go here, so either caller clears them, even on a day without submissions.
  delete from private.mcy_feedback_daily_salt s where s.day < (pg_catalog.now() at time zone 'Asia/Ho_Chi_Minh')::date;
  delete from private.mcy_feedback_guest_buckets b where b.day < (pg_catalog.now() at time zone 'Asia/Ho_Chi_Minh')::date - 1;
  return v_count;
end $$;

-- 3. Submission (Edge mcy-feedback, guests and signed-in learners). p_actor comes from the verified JWT or is null for a guest;
-- p_ip_digest is the hex sha256 the Edge made of the caller's IP (IPv6 by its /64), or null when the request carried none. A
-- Supabase anonymous user (auth.users.is_anonymous) keeps its user_id on the row (so it cascades with that user) but is limited as a
-- guest through p_ip_digest and cannot leave a contact email.
create function public.mcy_feedback_submit(p_actor uuid, p_request_id uuid, p_kind text, p_body text, p_include_context boolean,
  p_screen_hint text, p_app_version text, p_locale text, p_allow_contact boolean, p_ip_digest text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (pg_catalog.now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_body text := private.mcy_feedback_clean(p_body);
  v_found boolean;
  v_banned timestamptz;
  v_deleted timestamptz;
  v_anonymous boolean;
  v_guest boolean := p_actor is null;
  v_existing private.mcy_feedback;
  v_screen text;
  v_version text;
  v_locale text;
  v_email text;
  v_salt text;
  v_bucket text;
  v_count integer;
  v_row private.mcy_feedback;
begin
  if p_request_id is null or p_kind is null or p_kind not in ('idea', 'dislike', 'bug') or p_include_context is null
    or p_allow_contact is null or (p_ip_digest is not null and p_ip_digest !~ '^[0-9a-f]{64}$') then
    raise exception using errcode = '22023', message = 'invalid_feedback';
  end if;
  if v_body is null or v_body = '' then raise exception using errcode = '22023', message = 'feedback_body_empty'; end if;
  if pg_catalog.char_length(v_body) > 1000 then raise exception using errcode = '22023', message = 'feedback_body_too_long'; end if;
  if p_include_context then
    if (p_screen_hint is not null and p_screen_hint !~ '^[a-z0-9][a-z0-9._/-]{0,63}$')
      or (p_app_version is not null and p_app_version !~ '^[0-9A-Za-z][0-9A-Za-z.+-]{0,31}$')
      or (p_locale is not null and p_locale !~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8}){0,2}$') then
      raise exception using errcode = '22023', message = 'invalid_feedback';
    end if;
    v_screen := p_screen_hint; v_version := p_app_version; v_locale := p_locale;
  end if;

  if p_actor is not null then
    select true, u.banned_until, u.deleted_at, coalesce(u.is_anonymous, false) into v_found, v_banned, v_deleted, v_anonymous
    from auth.users u where u.id = p_actor;
    if v_found is null then raise exception using errcode = '42501', message = 'actor_required'; end if;
    if v_deleted is not null or (v_banned is not null and v_banned > pg_catalog.clock_timestamp()) then
      raise exception using errcode = '42501', message = 'account_blocked';
    end if;
    v_guest := v_anonymous;
    if v_guest and p_allow_contact then raise exception using errcode = '22023', message = 'contact_requires_account'; end if;
    -- One submission at a time per account, so the 24-hour count and the request id hold under concurrent calls.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.feedback:' || p_actor::text, 0));
    select * into v_existing from private.mcy_feedback f where f.user_id = p_actor and f.client_request_id = p_request_id;
  else
    if p_allow_contact then raise exception using errcode = '22023', message = 'contact_requires_account'; end if;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy.feedback-guest:' || p_request_id::text, 0));
    select * into v_existing from private.mcy_feedback f where f.user_id is null and f.client_request_id = p_request_id;
  end if;

  -- A repeat (double tap, retry after a lost answer) returns the first row and counts nothing; a different text under the same id is
  -- a conflict, never a second row.
  if v_existing.id is not null then
    if v_existing.kind <> p_kind or v_existing.body <> v_body then
      raise exception using errcode = 'PT409', message = 'feedback_request_conflict';
    end if;
    return pg_catalog.jsonb_build_object('id', v_existing.id, 'created_at', v_existing.created_at, 'duplicate', true,
      'contact_stored', v_existing.contact_email is not null,
      'context_stored', coalesce(v_existing.screen_hint, v_existing.app_version, v_existing.locale) is not null);
  end if;

  -- Lazy deletion: up to 100 expired feedback rows, past salts, counters older than 48 hours. A refused submit below rolls this back
  -- too, so deletion happens at the next accepted submit or Owner inbox read, never on a schedule.
  perform private.mcy_feedback_purge_expired(100);

  if not v_guest then
    if (select pg_catalog.count(*) from private.mcy_feedback f
        where f.user_id = p_actor and f.created_at > pg_catalog.now() - interval '24 hours') >= 5 then
      raise exception using errcode = 'PT429', message = 'feedback_rate_limited';
    end if;
    -- Every signed-in account together, per calendar day (circuit breaker; the Edge answers it like the personal limit).
    insert into private.mcy_feedback_guest_buckets as b (bucket, day, count) values ('accounts', v_today, 1)
    on conflict (bucket, day) do update set count = b.count + 1 where b.count < 1000
    returning b.count into v_count;
    if v_count is null then raise exception using errcode = 'PT429', message = 'feedback_account_daily_cap'; end if;
    -- An unconfirmed email may still send as an account, but its address is never stored.
    if p_allow_contact then
      select u.email into v_email from auth.users u
      where u.id = p_actor and u.email_confirmed_at is not null and pg_catalog.char_length(u.email) between 3 and 320;
    end if;
  else
    if p_ip_digest is null then
      v_bucket := 'unknown';
    else
      insert into private.mcy_feedback_daily_salt (day, salt)
      values (v_today, pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '') || pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''))
      on conflict (day) do nothing;
      select s.salt into v_salt from private.mcy_feedback_daily_salt s where s.day = v_today;
      v_bucket := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(v_salt || ':' || p_ip_digest, 'UTF8')), 'hex');
    end if;
    insert into private.mcy_feedback_guest_buckets as b (bucket, day, count) values (v_bucket, v_today, 1)
    on conflict (bucket, day) do update set count = b.count + 1 where b.count < 3
    returning b.count into v_count;
    if v_count is null then raise exception using errcode = 'PT429', message = 'feedback_rate_limited'; end if;
    v_count := null;
    insert into private.mcy_feedback_guest_buckets as b (bucket, day, count) values ('all', v_today, 1)
    on conflict (bucket, day) do update set count = b.count + 1 where b.count < 200
    returning b.count into v_count;
    if v_count is null then raise exception using errcode = 'PT429', message = 'feedback_guest_daily_cap'; end if;
  end if;

  insert into private.mcy_feedback (user_id, client_request_id, kind, body, screen_hint, app_version, locale, contact_email)
  values (p_actor, p_request_id, p_kind, v_body, v_screen, v_version, v_locale, v_email)
  returning * into v_row;
  return pg_catalog.jsonb_build_object('id', v_row.id, 'created_at', v_row.created_at, 'duplicate', false,
    'contact_stored', v_row.contact_email is not null,
    'context_stored', coalesce(v_row.screen_hint, v_row.app_version, v_row.locale) is not null);
end $$;

-- 4. Owner inbox (owner-control-plane).
create function public.mcy_owner_feedback_list(p_actor uuid, p_kind text, p_status text, p_page integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_purged integer;
  v_total integer;
  v_items jsonb;
  v_counts jsonb;
begin
  perform private.mcy_live_require_owner(p_actor);
  if (p_kind is not null and p_kind not in ('idea', 'dislike', 'bug')) or (p_status is not null and p_status not in ('new', 'triaged', 'done'))
    or p_page is null or p_page not between 1 and 10000 then
    raise exception using errcode = '22023', message = 'invalid_filter';
  end if;
  v_purged := private.mcy_feedback_purge_expired(null);
  select pg_catalog.count(*) into v_total from private.mcy_feedback f
  where (p_kind is null or f.kind = p_kind) and (p_status is null or f.status = p_status);
  select pg_catalog.jsonb_build_object(
      'new', pg_catalog.count(*) filter (where f.status = 'new'),
      'triaged', pg_catalog.count(*) filter (where f.status = 'triaged'),
      'done', pg_catalog.count(*) filter (where f.status = 'done'))
    into v_counts from private.mcy_feedback f where p_kind is null or f.kind = p_kind;
  select coalesce(pg_catalog.jsonb_agg(private.mcy_feedback_json(x) order by x.created_at desc, x.id desc), '[]'::jsonb) into v_items
  from (select f.* from private.mcy_feedback f
        where (p_kind is null or f.kind = p_kind) and (p_status is null or f.status = p_status)
        order by f.created_at desc, f.id desc limit 25 offset (p_page - 1) * 25) x;
  return pg_catalog.jsonb_build_object('items', v_items, 'total', v_total, 'page', p_page, 'page_size', 25,
    'status_counts', v_counts, 'purged', v_purged);
end $$;

create function public.mcy_owner_feedback_get(p_actor uuid, p_feedback_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_row private.mcy_feedback;
begin
  perform private.mcy_live_require_owner(p_actor);
  perform private.mcy_feedback_purge_expired(null);
  select * into v_row from private.mcy_feedback f where f.id = p_feedback_id;
  if v_row.id is null then raise exception using errcode = '22023', message = 'feedback_not_found'; end if;
  return private.mcy_feedback_json(v_row);
end $$;

create function public.mcy_owner_feedback_update(p_actor uuid, p_feedback_id uuid, p_status text, p_owner_note text, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_row private.mcy_feedback;
  v_before private.mcy_feedback;
  v_note text := nullif(private.mcy_feedback_clean(p_owner_note), '');
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_feedback_id is null or p_status is null or p_status not in ('new', 'triaged', 'done') or p_expected_revision is null then
    raise exception using errcode = '22023', message = 'invalid_feedback_update';
  end if;
  if v_note is not null and pg_catalog.char_length(v_note) > 2000 then
    raise exception using errcode = '22023', message = 'owner_note_too_long';
  end if;
  select * into v_row from private.mcy_feedback f where f.id = p_feedback_id for update;
  if v_row.id is null then raise exception using errcode = '22023', message = 'feedback_not_found'; end if;
  if v_row.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'feedback_changed'; end if;
  v_before := v_row;
  update private.mcy_feedback f set status = p_status, owner_note = v_note, revision = f.revision + 1, updated_at = pg_catalog.now()
  where f.id = p_feedback_id returning * into v_row;
  -- Audit like other Owner actions: ids, kind, status change and revision only; never the body, the note or the contact email.
  insert into private.audit_events (
    actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata
  ) values (
    p_actor, 'user', 'feedback.updated', 'private', 'mcy_feedback', v_row.id, 'success', 'Owner updated a feedback status or note',
    pg_catalog.jsonb_build_object('kind', v_row.kind, 'status_from', v_before.status, 'status_to', v_row.status,
      'note_changed', coalesce(v_before.owner_note, '') <> coalesce(v_row.owner_note, ''), 'revision', v_row.revision)
  );
  return private.mcy_feedback_json(v_row);
end $$;

create function public.mcy_owner_feedback_delete(p_actor uuid, p_feedback_id uuid, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_row private.mcy_feedback;
begin
  perform private.mcy_live_require_owner(p_actor);
  if p_feedback_id is null or p_expected_revision is null then
    raise exception using errcode = '22023', message = 'invalid_feedback_update';
  end if;
  select * into v_row from private.mcy_feedback f where f.id = p_feedback_id for update;
  if v_row.id is null then raise exception using errcode = '22023', message = 'feedback_not_found'; end if;
  if v_row.revision <> p_expected_revision then raise exception using errcode = 'PT409', message = 'feedback_changed'; end if;
  delete from private.mcy_feedback f where f.id = p_feedback_id;
  insert into private.audit_events (
    actor_id, actor_type, action, object_schema, object_table, object_id, outcome, reason, metadata
  ) values (
    p_actor, 'user', 'feedback.deleted', 'private', 'mcy_feedback', p_feedback_id, 'success', 'Owner deleted a feedback',
    pg_catalog.jsonb_build_object('kind', v_row.kind, 'status', v_row.status, 'revision', v_row.revision,
      'from_account', v_row.user_id is not null)
  );
  return pg_catalog.jsonb_build_object('id', p_feedback_id, 'deleted', true);
end $$;

-- 5. Privileges.
revoke all on function private.mcy_feedback_clean(text), private.mcy_feedback_json(private.mcy_feedback), private.mcy_feedback_purge_expired(integer)
  from public, anon, authenticated, service_role;
revoke all on function public.mcy_feedback_submit(uuid, uuid, text, text, boolean, text, text, text, boolean, text),
  public.mcy_owner_feedback_list(uuid, text, text, integer),
  public.mcy_owner_feedback_get(uuid, uuid),
  public.mcy_owner_feedback_update(uuid, uuid, text, text, integer),
  public.mcy_owner_feedback_delete(uuid, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.mcy_feedback_submit(uuid, uuid, text, text, boolean, text, text, text, boolean, text),
  public.mcy_owner_feedback_list(uuid, text, text, integer),
  public.mcy_owner_feedback_get(uuid, uuid),
  public.mcy_owner_feedback_update(uuid, uuid, text, text, integer),
  public.mcy_owner_feedback_delete(uuid, uuid, integer)
  to service_role;
comment on function public.mcy_feedback_submit(uuid, uuid, text, text, boolean, text, text, text, boolean, text)
  is 'Stores one learner feedback (guest when p_actor is null or anonymous). Service role only (Edge mcy-feedback). Limits: account 5/24 h, 1000 account rows/day in total, guest 3/day per salted IP bucket, 200 guest rows/day. Lazily deletes up to 100 expired rows.';
comment on function public.mcy_owner_feedback_list(uuid, text, text, integer) is 'Owner inbox page (25 rows) with the total for the filter; deletes rows older than 12 months first.';
comment on function public.mcy_owner_feedback_update(uuid, uuid, text, text, integer) is 'Owner sets status and note with an expected revision; writes private.audit_events without body or note text.';
comment on function public.mcy_owner_feedback_delete(uuid, uuid, integer) is 'Owner deletes one feedback with an expected revision; writes private.audit_events without body text.';
