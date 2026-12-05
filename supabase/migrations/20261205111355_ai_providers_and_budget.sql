-- LOCAL DRAFT, NOT APPLIED to any cloud project. Applying it needs the Owner's request in that task (skill mcy-supabase-rollout);
-- the file is then renamed to the remote version. Never `supabase db push`.
-- Plan: plans/active/2026-12-05-ai-provider-gateway.md, slice S3 (R3), sections 6, 7 ("Thiết kế ngân sách") and 12 (Owner answers 5/12).
-- Rehearsal: tests/ai-budget-rehearsal.cjs (PGlite, one connection: it cannot prove concurrent behaviour).
--
-- What it adds (expand-only; no existing row is rewritten, no existing function body is changed, no grant is widened):
--  * private.ai_configurations: column provider (default 'openrouter') with a per-provider model id check; max_output_tokens bounds
--    loosened from 64-512 to 64-2048 (default stays 320). The old 9-argument mcy_ai_save_owner_config stays exactly as it is (it still
--    refuses > 512 and leaves provider alone); mcy_ai_save_owner_config_v2 adds p_provider.
--  * private.ai_provider_acknowledgements: the Owner's privacy acknowledgement per provider (and, for Gemini, the paid-project
--    acknowledgement), bound to a 12-hex key fingerprint computed by Edge. A new key or a new text version needs a new acknowledgement.
--    Gemini test mode (Owner 5/12): a separate, explicit 'free_tier_test' acknowledgement (Gemini only, its own text version) lets
--    the pilot use Gemini's free tier, where Google may use prompts to improve its products and people may review them. Gemini is
--    usable when 'privacy' is current AND exactly one mode is current: 'paid_project' (paid mode) or 'free_tier_test' (free test
--    mode). One mode at a time: recording one withdraws the other in the same transaction, both audited; a unique index enforces it.
--    Free test mode expires on its own (Owner, "Đồng ý đề xuất"): a free_tier_test row is current only while acknowledged_at + 30
--    days (a constant here, private.mcy_ai_free_tier_test_expires_at, never Owner configuration) is later than the clock the RPC
--    reads (reserve: clock_timestamp() after the global lock). Expired, Gemini has no mode: reserve refuses with PT412
--    ai_provider_not_acknowledged before any price check, so Edge moves on to the next provider. The expired row stays (it still
--    holds the one-mode slot, shown as expired in the status) until the Owner records a mode again. The only way to continue is to
--    record free_tier_test again (same text version and key fingerprint rules): that replaces the row and restarts the 30 days,
--    audited as a renewal. paid_project never expires.
--    The learner's own consent (Owner 5/12, board AI6; plans/active/2026-12-05-ai-free-tier-consent.md): a free test mode attempt
--    is reserved only when the actor's latest 'ai_free_tier_test' consent event is a grant of 'ai-free-tier-test-review-1.0'
--    (private.mcy_ai_free_tier_consent_current; the purpose is added by 20261205090000_ai_free_tier_test_consent.sql). Otherwise
--    PT412 'ai_free_tier_consent_required', nothing held: Edge skips Gemini for that learner only and moves on to the next
--    provider or the rule-based answer. Paid mode needs no such consent. Without that migration no such event can exist, so free
--    test mode is refused for everyone (fail closed). public.mcy_ai_read_free_tier_test_state (service only) tells Edge whether
--    the free test is on, has ended, and the learner's consent state, for the learner screens.
--  * private.ai_model_prices: provider list price per model in micro-USD per 1M tokens, source URL, observed date, who recorded it.
--    Only the Owner records a price. Missing, or observed more than 30 days before today (Vietnam time), blocks with ai_price_stale.
--    A Gemini row may be flagged free_tier (price 0/0, the only rows where 0 is allowed). A free_tier row is usable only while the
--    current Gemini mode is free test, a priced row only while it is paid (otherwise ai_price_stale), so a paid key never runs on
--    a recorded price of 0. Free-tier attempts are still reserved and settled (amount 0) so counts and the turn limits hold.
--    OpenRouter rows are multiplied by its 5.5% credit fee (factor 1.055) when money is computed (plan section 7).
--    No money ceiling is coded (amounts are the Owner's): a change of more than 5x either way from the stored price needs
--    p_confirm_large_change, and re-saving the same price with a newer observed date needs p_confirm_unchanged_reverified, so the
--    30-day staleness check is never reset without the Owner saying the price was checked again.
--  * private.ai_budget_settings: one row, daily cap in micro-USD, default 1,000,000 (US$1.00, Owner 5/12, all providers together),
--    no coded maximum, and cap_enabled (default true). The Owner may switch the cap off ("no cap", explicit confirmation, audited);
--    then only the cap comparison is skipped: price, acknowledgement and staleness checks, holds and settlement are unchanged.
--  * private.ai_budget_ledger: one row per provider attempt (its own request_id), tied to the learner turn by turn_request_id
--    (= the ai_usage_events request admitted by mcy_ai_begin_request; Owner 5/12 automatic failover rules). A turn may hold at most
--    one open reservation at a time (the previous attempt must be settled or released first) and at most 4 attempts in all (the
--    same bound as AI_TURN_LIMITS.maxAttempts in supabase/functions/_shared/aiFailover.ts). Reservation = worst case [(prompt bytes + 2,000) x input price + max output
--    tokens x output price] x fee x 1.2, taken under the same advisory lock as mcy_ai_begin_request ('mcy-ai-global'). Settlement =
--    real tokens x the price locked at reservation; missing usage keeps the worst case; a reservation not settled within 5 minutes
--    counts as spent and can no longer be settled, released or repeated. Day = (t at time zone 'Asia/Ho_Chi_Minh')::date, where t is
--    clock_timestamp() read AFTER the global lock is held (reserve, settle) or at the call (status), never the transaction start
--    now(): a call that waited on the lock must not use the time it started waiting.
--    A ledger row is append-only: never deleted or truncated; a reserved row is closed (settled or released) only by
--    mcy_ai_settle_budget, which marks its own update with a transaction-local setting the trigger checks; a closed row never changes
--    again except actor_id -> null on account deletion. This guards against accidental or out-of-path SQL; it does not stop a
--    superuser, who can set the marker or disable the trigger.
--  * private.ai_priority_order: the Owner-ordered list of providers and of (provider, model) pairs (Owner 5/12 answer 1), revision,
--    Owner-only, audited. Default: OpenRouter only, no model entry (the configured provider/model pair is always allowed).
-- Codes: business conflicts PT409 (never 40001/40P01, INC-002); budget exhausted PT429 'ai_budget_exhausted'; missing/stale price
-- or missing provider acknowledgement or missing learner free-tier test consent PT412; actor/role 42501; malformed input 22023; AI off or request not admitted 55000.
-- Owner actions write private.audit_events: ai_config.updated, ai_budget.cap_updated, ai_budget.price_set,
-- ai_provider.acknowledged, ai_provider.ack_revoked, ai_priority.updated (no prompt, no learner data, no key).
-- Tables: RLS on, every privilege revoked from public, anon, authenticated, service_role. RPCs: security definer, empty search_path,
-- qualified objects, actor re-checked inside, EXECUTE for service_role only. Private helpers: EXECUTE for nobody.

-- 0. Preconditions and drift guard. Nothing is patched in place; the guard refuses to build on functions or constraints that
--    differ from the reviewed local text this migration relies on.
do $guard$
declare
  v_oid oid;
  v_def text;
  v_lock constant text := 'pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(''mcy-ai-global'', 0))';
  v_check text;
  v_missing text;
  v_lock_at integer;
  v_insert_at integer;
begin
  if to_regclass('private.ai_configurations') is null or to_regclass('private.ai_usage_events') is null
    or to_regclass('private.audit_events') is null or to_regclass('private.role_assignments') is null
    or to_regclass('private.consent_events') is null then
    raise exception 'ai budget: prerequisite tables are missing' using errcode = '55000';
  end if;
  -- Every existing column the new code reads or writes.
  select pg_catalog.string_agg(v.t || '.' || v.c, ', ' order by v.t, v.c) into v_missing
  from (values
    ('ai_configurations', 'singleton'), ('ai_configurations', 'enabled'), ('ai_configurations', 'model_id'),
    ('ai_configurations', 'system_prompt'), ('ai_configurations', 'temperature'), ('ai_configurations', 'max_output_tokens'),
    ('ai_configurations', 'per_user_daily_limit'), ('ai_configurations', 'global_daily_limit'), ('ai_configurations', 'version_no'),
    ('ai_configurations', 'updated_by'), ('ai_configurations', 'updated_at'),
    ('ai_usage_events', 'request_id'), ('ai_usage_events', 'user_id'), ('ai_usage_events', 'status'),
    ('ai_usage_events', 'error_code'), ('ai_usage_events', 'created_at'),
    ('role_assignments', 'user_id'), ('role_assignments', 'role'), ('role_assignments', 'scope_type'),
    ('role_assignments', 'status'), ('role_assignments', 'starts_at'), ('role_assignments', 'ends_at'),
    ('audit_events', 'actor_id'), ('audit_events', 'actor_type'), ('audit_events', 'action'), ('audit_events', 'object_schema'),
    ('audit_events', 'object_table'), ('audit_events', 'outcome'), ('audit_events', 'reason'), ('audit_events', 'metadata'),
    ('consent_events', 'id'), ('consent_events', 'user_id'), ('consent_events', 'purpose'), ('consent_events', 'action'),
    ('consent_events', 'policy_version'), ('consent_events', 'occurred_at'), ('consent_events', 'created_at')
  ) v(t, c)
  where not exists (select 1 from pg_catalog.pg_attribute a
    where a.attrelid = pg_catalog.to_regclass('private.' || v.t) and a.attname = v.c and a.attnum > 0 and not a.attisdropped);
  if v_missing is not null then
    raise exception 'ai budget: prerequisite columns are missing: %', v_missing using errcode = '55000';
  end if;
  if (select pg_catalog.count(*) from information_schema.columns c
      where c.table_schema = 'auth' and c.table_name = 'users'
        and c.column_name in ('email_confirmed_at', 'banned_until', 'deleted_at')) <> 3 then
    raise exception 'ai budget: auth.users lacks email_confirmed_at, banned_until or deleted_at' using errcode = '55000';
  end if;
  if exists (select 1 from information_schema.columns c
      where c.table_schema = 'private' and c.table_name = 'ai_configurations' and c.column_name = 'provider')
    or to_regclass('private.ai_budget_ledger') is not null or to_regclass('private.ai_model_prices') is not null
    or to_regclass('private.ai_budget_settings') is not null or to_regclass('private.ai_provider_acknowledgements') is not null
    or to_regclass('private.ai_priority_order') is not null
    or exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname in ('mcy_ai_save_owner_config_v2', 'mcy_ai_reserve_budget', 'mcy_ai_settle_budget',
        'mcy_ai_get_budget_status', 'mcy_ai_set_budget_cap', 'mcy_ai_set_provider_ack', 'mcy_ai_set_model_price',
        'mcy_ai_get_priority_order', 'mcy_ai_set_priority_order', 'mcy_ai_read_free_tier_test_state')) then
    raise exception 'ai budget: already applied' using errcode = '55000';
  end if;
  -- The old Owner save stays in service; it must be the 20261007174155 definition (PT409 substituted), byte for byte.
  v_oid := pg_catalog.to_regprocedure('public.mcy_ai_save_owner_config(uuid,integer,boolean,text,text,numeric,integer,integer,integer)');
  if v_oid is null or pg_catalog.md5(pg_catalog.pg_get_functiondef(v_oid)) <> '5ad67fe52caf79bd07c51caa0c30db92' then
    raise exception 'ai budget: drift in public.mcy_ai_save_owner_config; reconcile 20261007174155 first' using errcode = '55000';
  end if;
  -- The reservation shares the admission lock: the exact lock text must occur exactly once in mcy_ai_begin_request, before its
  -- first insert (the admitted 'started' row the reservation looks for is written while the lock is held).
  v_oid := pg_catalog.to_regprocedure('public.mcy_ai_begin_request(uuid,uuid)');
  if v_oid is null then
    raise exception 'ai budget: drift in public.mcy_ai_begin_request' using errcode = '55000';
  end if;
  v_def := pg_catalog.pg_get_functiondef(v_oid);
  v_lock_at := pg_catalog.strpos(v_def, v_lock);
  v_insert_at := pg_catalog.strpos(pg_catalog.lower(v_def), 'insert into');
  if (pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, v_lock, ''))) / pg_catalog.length(v_lock) <> 1
     or v_insert_at = 0 or v_lock_at > v_insert_at then
    raise exception 'ai budget: drift in public.mcy_ai_begin_request' using errcode = '55000';
  end if;
  -- The bound being loosened must be the reviewed one.
  select pg_catalog.pg_get_constraintdef(c.oid) into v_check from pg_catalog.pg_constraint c
  where c.conrelid = 'private.ai_configurations'::regclass and c.conname = 'ai_configurations_max_output_tokens_check';
  if v_check is distinct from 'CHECK (((max_output_tokens >= 64) AND (max_output_tokens <= 512)))' then
    raise exception 'ai budget: drift in ai_configurations_max_output_tokens_check' using errcode = '55000';
  end if;
  if (select pg_catalog.count(*) from private.ai_configurations) <> 1 then
    raise exception 'ai budget: expected exactly one AI configuration row' using errcode = '55000';
  end if;
end $guard$;

-- 1. Pure helpers used by table checks and RPCs.
-- Model id shapes per provider (plan section 6). OpenRouter keeps the shape the existing RPC accepts.
create function private.mcy_ai_model_id_ok(p_provider text, p_model_id text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(case p_provider
    when 'openrouter' then p_model_id ~ '^[a-z0-9][a-z0-9._/-]{1,200}$'
    when 'anthropic' then p_model_id ~ '^claude-[a-z0-9-]{1,100}$'
    when 'gemini' then p_model_id ~ '^gemini-[a-z0-9.-]{1,100}$'
    else false end, false)
$$;
-- Credit fee on top of the list price: OpenRouter 5.5% (plan section 7, research [O6]); direct providers none.
create function private.mcy_ai_fee_factor(p_provider text) returns numeric
language sql immutable set search_path = '' as $$
  select case p_provider when 'openrouter' then 1.055 else 1.0 end::numeric
$$;
-- Budget day: midnight in Vietnam (UTC+7, no daylight saving).
create function private.mcy_ai_budget_day(p_at timestamptz) returns date
language sql stable set search_path = '' as $$
  select (p_at at time zone 'Asia/Ho_Chi_Minh')::date
$$;
-- Gemini free-tier test mode lifetime (Owner, "Đồng ý đề xuất", point 5): 30 days from the recorded acknowledgement. A constant
-- in code, never Owner configuration. Written as 720 hours so the result never depends on the session time zone. Edge mirrors it
-- (AI_FREE_TIER_TEST_DAYS in supabase/functions/_shared/aiProviderSelection.ts) only as a pre-filter; this function decides.
create function private.mcy_ai_free_tier_test_expires_at(p_acknowledged_at timestamptz) returns timestamptz
language sql stable set search_path = '' as $$
  select p_acknowledged_at + interval '720 hours'
$$;

-- 2. Configuration: provider column, per-provider model check, wider output bound.
alter table private.ai_configurations
  add column provider text not null default 'openrouter',
  add constraint ai_configurations_provider_check check (provider in ('openrouter', 'anthropic', 'gemini')),
  add constraint ai_configurations_provider_model_check check (model_id = '' or private.mcy_ai_model_id_ok(provider, model_id));
alter table private.ai_configurations drop constraint ai_configurations_max_output_tokens_check;
alter table private.ai_configurations
  add constraint ai_configurations_max_output_tokens_check check (max_output_tokens between 64 and 2048);
comment on column private.ai_configurations.provider is
  'Owner-selected provider for the configured model; Edge never takes it from a client. API keys live only in Edge secrets.';

-- 3. Tables.
create table private.ai_provider_acknowledgements (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('openrouter', 'anthropic', 'gemini')),
  ack_kind text not null check (ack_kind in ('privacy', 'paid_project', 'free_tier_test')),
  text_version text not null check (text_version ~ '^[a-z0-9][a-z0-9.-]{2,80}$'),
  -- First 12 hex characters of SHA-256 of the provider key, computed by Edge; never the key itself.
  key_fingerprint text not null check (key_fingerprint ~ '^[0-9a-f]{12}$'),
  acknowledged_by uuid references auth.users(id) on delete set null,
  acknowledged_at timestamptz not null default now(),
  revoked_by uuid references auth.users(id) on delete set null,
  revoked_at timestamptz,
  -- The mode kinds (paid project, free-tier test) exist for Gemini only.
  constraint ai_provider_ack_mode_gemini check (ack_kind = 'privacy' or provider = 'gemini')
);
create unique index ai_provider_ack_current_idx on private.ai_provider_acknowledgements (provider, ack_kind) where revoked_at is null;
-- One mode at a time per provider: at most one current paid_project or free_tier_test row.
create unique index ai_provider_ack_one_mode_idx on private.ai_provider_acknowledgements (provider)
  where revoked_at is null and ack_kind in ('paid_project', 'free_tier_test');
create index ai_provider_ack_acknowledged_by_idx on private.ai_provider_acknowledgements (acknowledged_by);
create index ai_provider_ack_revoked_by_idx on private.ai_provider_acknowledgements (revoked_by);

create table private.ai_model_prices (
  provider text not null check (provider in ('openrouter', 'anthropic', 'gemini')),
  model_id text not null,
  -- Provider list price, micro-USD per 1,000,000 tokens (no fee added here).
  input_micro_usd_per_mtok bigint not null check (input_micro_usd_per_mtok >= 0),
  output_micro_usd_per_mtok bigint not null check (output_micro_usd_per_mtok >= 0),
  -- Gemini free-tier test (Owner 5/12): 0/0 only here, and only for Gemini. Usable only in free test mode (see reserve).
  free_tier boolean not null default false,
  source_url text not null check (pg_catalog.char_length(source_url) between 12 and 500 and source_url ~ '^https://[!-~]+$'),
  observed_on date not null,
  recorded_by uuid references auth.users(id) on delete set null,
  recorded_at timestamptz not null default now(),
  revision integer not null default 1 check (revision >= 1),
  primary key (provider, model_id),
  constraint ai_model_prices_model_check check (private.mcy_ai_model_id_ok(provider, model_id)),
  constraint ai_model_prices_free_tier_check check (
    (free_tier and provider = 'gemini' and input_micro_usd_per_mtok = 0 and output_micro_usd_per_mtok = 0)
    or (not free_tier and input_micro_usd_per_mtok > 0 and output_micro_usd_per_mtok > 0))
);
create index ai_model_prices_recorded_by_idx on private.ai_model_prices (recorded_by);

create table private.ai_budget_settings (
  singleton boolean primary key default true check (singleton),
  -- Owner-approved default (5/12): US$1.00 per Vietnam day, all providers together. Only the Owner changes it.
  -- No coded maximum (Owner 5/12): the amount is the Owner's.
  daily_cap_micro_usd bigint not null default 1000000 check (daily_cap_micro_usd >= 0),
  -- Owner 5/12 follow-up: the cap can be switched off ("no cap"). Off keeps daily_cap_micro_usd, so switching it on again
  -- restores the last amount. Off skips only the cap comparison in mcy_ai_reserve_budget: prices, acknowledgements, staleness,
  -- the ledger row, the hold and its settlement all still happen. Turning it off needs p_confirm_no_cap and is audited.
  cap_enabled boolean not null default true,
  revision integer not null default 1 check (revision >= 1),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into private.ai_budget_settings (singleton) values (true);
create index ai_budget_settings_updated_by_idx on private.ai_budget_settings (updated_by);

create table private.ai_priority_order (
  singleton boolean primary key default true check (singleton),
  providers text[] not null default array['openrouter']::text[] check (
    pg_catalog.cardinality(providers) between 1 and 3
    and providers <@ array['openrouter', 'anthropic', 'gemini']::text[]
    and pg_catalog.array_position(providers, null) is null),
  -- Ordered [{"provider": ..., "model_id": ...}]; validated by mcy_ai_set_priority_order.
  models jsonb not null default '[]'::jsonb check (pg_catalog.jsonb_typeof(models) = 'array' and pg_catalog.jsonb_array_length(models) <= 30),
  revision integer not null default 1 check (revision >= 1),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into private.ai_priority_order (singleton) values (true);
create index ai_priority_order_updated_by_idx on private.ai_priority_order (updated_by);

create table private.ai_budget_ledger (
  -- One provider attempt. turn_request_id is the learner turn (ai_usage_events.request_id); a turn's attempts share it.
  request_id uuid primary key,
  turn_request_id uuid not null,
  budget_day date not null,
  -- Kept for the settle actor check only; set null when the account is deleted, the money row stays.
  actor_id uuid references auth.users(id) on delete set null,
  provider text not null check (provider in ('openrouter', 'anthropic', 'gemini')),
  model_id text not null check (pg_catalog.char_length(model_id) between 2 and 201),
  -- Price locked at reservation.
  input_micro_usd_per_mtok bigint not null check (input_micro_usd_per_mtok >= 0),
  output_micro_usd_per_mtok bigint not null check (output_micro_usd_per_mtok >= 0),
  -- Gemini free-tier test attempt (price 0/0, amount 0); every other attempt is priced and holds at least 1 micro-USD.
  free_tier boolean not null default false,
  fee_factor numeric(6,4) not null check (fee_factor >= 1),
  price_observed_on date not null,
  prompt_bytes integer not null check (prompt_bytes between 1 and 1000000),
  max_output_tokens integer not null check (max_output_tokens between 64 and 2048),
  reserved_micro_usd bigint not null check (reserved_micro_usd >= 0),
  status text not null default 'reserved' check (status in ('reserved', 'settled', 'released')),
  input_tokens integer check (input_tokens is null or input_tokens between 0 and 1000000),
  output_tokens integer check (output_tokens is null or output_tokens between 0 and 1000000),
  usage_missing boolean not null default false,
  settled_micro_usd bigint check (settled_micro_usd is null or settled_micro_usd >= 0),
  reserved_at timestamptz not null default now(),
  settled_at timestamptz,
  constraint ai_budget_ledger_settled_at check ((status = 'reserved') = (settled_at is null)),
  constraint ai_budget_ledger_free_tier check (
    (free_tier and provider = 'gemini' and input_micro_usd_per_mtok = 0 and output_micro_usd_per_mtok = 0 and reserved_micro_usd = 0)
    or (not free_tier and input_micro_usd_per_mtok > 0 and output_micro_usd_per_mtok > 0 and reserved_micro_usd >= 1)),
  constraint ai_budget_ledger_amounts check (
    (status = 'reserved' and settled_micro_usd is null)
    or (status = 'settled' and settled_micro_usd is not null)
    or (status = 'released' and settled_micro_usd = 0))
);
create index ai_budget_ledger_day_idx on private.ai_budget_ledger (budget_day, status);
create index ai_budget_ledger_actor_idx on private.ai_budget_ledger (actor_id);
create index ai_budget_ledger_turn_idx on private.ai_budget_ledger (turn_request_id, status);

alter table private.ai_provider_acknowledgements enable row level security;
alter table private.ai_model_prices enable row level security;
alter table private.ai_budget_settings enable row level security;
alter table private.ai_priority_order enable row level security;
alter table private.ai_budget_ledger enable row level security;
revoke all on table private.ai_provider_acknowledgements from public, anon, authenticated, service_role;
revoke all on table private.ai_model_prices from public, anon, authenticated, service_role;
revoke all on table private.ai_budget_settings from public, anon, authenticated, service_role;
revoke all on table private.ai_priority_order from public, anon, authenticated, service_role;
revoke all on table private.ai_budget_ledger from public, anon, authenticated, service_role;

-- What the trigger guarantees while it is enabled (for any role, the table owner included):
--  * no DELETE, no TRUNCATE;
--  * request, turn, day, provider, model, locked price, fee, prompt size, max tokens, reserved amount and reserved_at never change;
--  * actor_id only ever becomes null (account deletion), never another id;
--  * every other change is the one-way close of a 'reserved' row to 'settled' or 'released', and only inside an update that
--    mcy_ai_settle_budget marked with the transaction-local setting mcy.ai_ledger_settle = that request_id; a closed row never
--    changes again (the row checks then also hold: released means 0, settled means an amount).
-- It is a guard against accidental or out-of-path SQL, not against a superuser, who can set the marker or disable the trigger.
create function private.mcy_ai_ledger_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'TRUNCATE' or tg_op = 'DELETE' then
    raise exception using errcode = '42501', message = 'ai_ledger_append_only';
  end if;
  if (pg_catalog.to_jsonb(new) - 'actor_id' - 'status' - 'input_tokens' - 'output_tokens' - 'usage_missing'
        - 'settled_micro_usd' - 'settled_at')
     is distinct from (pg_catalog.to_jsonb(old) - 'actor_id' - 'status' - 'input_tokens' - 'output_tokens' - 'usage_missing'
        - 'settled_micro_usd' - 'settled_at') then
    raise exception using errcode = '42501', message = 'ai_ledger_append_only';
  end if;
  if new.actor_id is distinct from old.actor_id and new.actor_id is not null then
    raise exception using errcode = '42501', message = 'ai_ledger_append_only';
  end if;
  if (pg_catalog.to_jsonb(new) - 'actor_id') is distinct from (pg_catalog.to_jsonb(old) - 'actor_id')
     and (old.status <> 'reserved' or new.status = 'reserved'
          or pg_catalog.current_setting('mcy.ai_ledger_settle', true) is distinct from old.request_id::text) then
    raise exception using errcode = '42501', message = 'ai_ledger_append_only';
  end if;
  return new;
end $$;
create trigger ai_budget_ledger_guard before update or delete on private.ai_budget_ledger
  for each row execute function private.mcy_ai_ledger_guard();
create trigger ai_budget_ledger_no_truncate before truncate on private.ai_budget_ledger
  for each statement execute function private.mcy_ai_ledger_guard();

-- 4. Private helpers (no role may execute them directly).
-- Any known, confirmed, not banned, not deleted account.
create function private.mcy_ai_require_actor(p_actor uuid) returns void
language plpgsql stable set search_path = '' as $$
declare
  v_found boolean;
  v_confirmed timestamptz;
  v_banned timestamptz;
  v_deleted timestamptz;
begin
  select true, u.email_confirmed_at, u.banned_until, u.deleted_at into v_found, v_confirmed, v_banned, v_deleted
  from auth.users u where u.id = p_actor;
  if p_actor is null or v_found is null then
    raise exception using errcode = '42501', message = 'actor_required';
  end if;
  if v_confirmed is null or v_deleted is not null or (v_banned is not null and v_banned > pg_catalog.clock_timestamp()) then
    raise exception using errcode = '42501', message = 'account_blocked';
  end if;
end $$;
create function private.mcy_ai_require_owner(p_actor uuid) returns void
language plpgsql stable set search_path = '' as $$
begin
  perform private.mcy_ai_require_actor(p_actor);
  if not exists (select 1 from private.role_assignments r where r.user_id = p_actor and r.role = 'owner' and r.scope_type = 'global'
      and r.status = 'active' and r.starts_at <= pg_catalog.clock_timestamp()
      and (r.ends_at is null or r.ends_at > pg_catalog.clock_timestamp())) then
    raise exception using errcode = '42501', message = 'owner_required';
  end if;
end $$;
create function private.mcy_ai_audit(p_actor uuid, p_action text, p_table text, p_reason text, p_metadata jsonb) returns void
language sql set search_path = '' as $$
  insert into private.audit_events (actor_id, actor_type, action, object_schema, object_table, outcome, reason, metadata)
  values (p_actor, 'user', p_action, 'private', p_table, 'success', p_reason, coalesce(p_metadata, '{}'::jsonb))
$$;
-- Money committed on one budget day at time p_now (the caller's clock_timestamp()). spent = settled + reservations older than
-- 5 minutes (worst case, never released); held = reservations younger than 5 minutes.
create function private.mcy_ai_day_totals(p_day date, p_now timestamptz,
  out spent_micro_usd bigint, out held_micro_usd bigint, out settled_count integer, out held_count integer, out expired_count integer)
language sql stable set search_path = '' as $$
  -- Sums are clamped to the largest bigint (several clamped holds with the cap off must not overflow the status read).
  select
    least(coalesce(pg_catalog.sum(case when l.status = 'settled' then l.settled_micro_usd
      when l.status = 'reserved' and l.reserved_at <= p_now - interval '5 minutes' then l.reserved_micro_usd else 0 end), 0),
      9223372036854775807::numeric)::bigint,
    least(coalesce(pg_catalog.sum(case when l.status = 'reserved' and l.reserved_at > p_now - interval '5 minutes'
      then l.reserved_micro_usd else 0 end), 0), 9223372036854775807::numeric)::bigint,
    (pg_catalog.count(*) filter (where l.status = 'settled'))::integer,
    (pg_catalog.count(*) filter (where l.status = 'reserved' and l.reserved_at > p_now - interval '5 minutes'))::integer,
    (pg_catalog.count(*) filter (where l.status = 'reserved' and l.reserved_at <= p_now - interval '5 minutes'))::integer
  from private.ai_budget_ledger l
  where l.budget_day = p_day
$$;
create function private.mcy_ai_ledger_json(p_row private.ai_budget_ledger, p_repeat boolean) returns jsonb
language sql stable set search_path = '' as $$
  select pg_catalog.jsonb_build_object('request_id', p_row.request_id, 'turn_request_id', p_row.turn_request_id, 'budget_day', p_row.budget_day, 'provider', p_row.provider,
    'model_id', p_row.model_id, 'free_tier', p_row.free_tier, 'max_output_tokens', p_row.max_output_tokens, 'reserved_micro_usd', p_row.reserved_micro_usd,
    'status', p_row.status, 'usage_missing', p_row.usage_missing, 'settled_micro_usd', p_row.settled_micro_usd,
    'input_tokens', p_row.input_tokens, 'output_tokens', p_row.output_tokens, 'repeat', p_repeat)
$$;
-- The learner's Gemini free-tier test consent (Owner 5/12, AI6): current only when the latest 'ai_free_tier_test' event is a grant
-- of the current reviewed text. A withdrawal, a decline or an older text version is not consent.
create function private.mcy_ai_free_tier_consent_current(p_actor uuid) returns boolean
language sql stable set search_path = '' as $$
  select coalesce((select e.action = 'granted' and e.policy_version = 'ai-free-tier-test-review-1.0'
    from private.consent_events e where e.user_id = p_actor and e.purpose = 'ai_free_tier_test'
    order by e.occurred_at desc, e.created_at desc, e.id desc limit 1), false)
$$;
create function private.mcy_ai_priority_json() returns jsonb
language sql stable set search_path = '' as $$
  select pg_catalog.jsonb_build_object('providers', pg_catalog.to_jsonb(o.providers), 'models', o.models, 'revision', o.revision,
    'updated_at', o.updated_at)
  from private.ai_priority_order o where o.singleton = true
$$;

-- 5. Owner configuration save with provider. Same rules as the old RPC, plus the provider, the per-provider model shape and the
--    wider output bound. Conflicts are PT409.
create function public.mcy_ai_save_owner_config_v2(
  p_actor_id uuid,
  p_expected_version integer,
  p_enabled boolean,
  p_provider text,
  p_model_id text,
  p_system_prompt text,
  p_temperature numeric,
  p_max_output_tokens integer,
  p_per_user_daily_limit integer,
  p_global_daily_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_config private.ai_configurations%rowtype;
begin
  perform private.mcy_ai_require_owner(p_actor_id);
  if p_enabled is null or p_provider is null or p_provider not in ('openrouter', 'anthropic', 'gemini') then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  if p_model_id is null
     or (p_enabled and not private.mcy_ai_model_id_ok(p_provider, p_model_id))
     or (not p_enabled and p_model_id <> '' and not private.mcy_ai_model_id_ok(p_provider, p_model_id)) then
    raise exception using errcode = '22023', message = 'invalid_model';
  end if;
  if p_system_prompt is null or pg_catalog.length(p_system_prompt) not between 40 and 6000 then
    raise exception using errcode = '22023', message = 'invalid_system_prompt';
  end if;
  if p_temperature is null or p_temperature not between 0 and 0.70
     or p_max_output_tokens is null or p_max_output_tokens not between 64 and 2048
     or p_per_user_daily_limit is null or p_per_user_daily_limit not between 1 and 50
     or p_global_daily_limit is null or p_global_daily_limit not between 1 and 500 then
    raise exception using errcode = '22023', message = 'invalid_limits';
  end if;

  select c.* into strict v_config from private.ai_configurations c where c.singleton = true for update;
  if p_expected_version is distinct from v_config.version_no then
    raise exception using errcode = 'PT409', message = 'ai_config_changed';
  end if;

  update private.ai_configurations c
  set enabled = p_enabled,
      provider = p_provider,
      model_id = p_model_id,
      system_prompt = p_system_prompt,
      temperature = p_temperature,
      max_output_tokens = p_max_output_tokens,
      per_user_daily_limit = p_per_user_daily_limit,
      global_daily_limit = p_global_daily_limit,
      version_no = c.version_no + 1,
      updated_by = p_actor_id,
      updated_at = pg_catalog.now()
  where c.singleton = true
  returning c.* into v_config;

  perform private.mcy_ai_audit(p_actor_id, 'ai_config.updated', 'ai_configurations', 'Owner updated staging AI controls',
    pg_catalog.jsonb_build_object(
      'version_no', v_config.version_no,
      'enabled', v_config.enabled,
      'provider', v_config.provider,
      'model_id', v_config.model_id,
      'temperature', v_config.temperature,
      'max_output_tokens', v_config.max_output_tokens,
      'per_user_daily_limit', v_config.per_user_daily_limit,
      'global_daily_limit', v_config.global_daily_limit));

  return pg_catalog.to_jsonb(v_config) - 'singleton';
end
$$;

-- 6. Reserve the worst case before a provider call. Order inside: input check, actor, global AI lock (shared with
--    mcy_ai_begin_request), clock read, repeat of an open hold (a closed or expired request is PT409 request_closed),
--    admitted turn, one open attempt per turn (PT409 attempt_open), at most 4 attempts per turn (PT409 attempt_limit), switch,
--    selected model, acknowledgement and mode, the learner's free-tier test consent (free test mode only), price (matching the
--    mode), cap.
--    p_request_id is this attempt (one per provider call, Owner 5/12 failover rules); p_turn_request_id is the learner turn that
--    mcy_ai_begin_request admitted. A refused reserve writes no row and so is not an attempt.
--    p_ack_version is the provider's acknowledgement text (privacy, and Gemini's paid project); p_free_tier_ack_version is the
--    separate Gemini free-tier test text (null for other providers, or when Edge has none).
create function public.mcy_ai_reserve_budget(
  p_actor_id uuid,
  p_request_id uuid,
  p_turn_request_id uuid,
  p_provider text,
  p_model_id text,
  p_prompt_bytes integer,
  p_key_fingerprint text,
  p_ack_version text,
  p_free_tier_ack_version text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing private.ai_budget_ledger%rowtype;
  v_row private.ai_budget_ledger%rowtype;
  v_config private.ai_configurations%rowtype;
  v_order private.ai_priority_order%rowtype;
  v_price private.ai_model_prices%rowtype;
  v_cap bigint;
  v_cap_enabled boolean;
  v_now timestamptz;
  v_day date;
  v_totals record;
  v_fee numeric := private.mcy_ai_fee_factor(p_provider);
  v_worst numeric;
  v_free_test boolean := false;
begin
  if p_actor_id is null or p_request_id is null or p_turn_request_id is null
     or p_provider is null or p_provider not in ('openrouter', 'anthropic', 'gemini')
     or p_model_id is null or not private.mcy_ai_model_id_ok(p_provider, p_model_id)
     or p_prompt_bytes is null or p_prompt_bytes not between 1 and 1000000
     or p_key_fingerprint is null or p_key_fingerprint !~ '^[0-9a-f]{12}$'
     or p_ack_version is null or p_ack_version !~ '^[a-z0-9][a-z0-9.-]{2,80}$'
     or (p_free_tier_ack_version is not null
         and (p_provider <> 'gemini' or p_free_tier_ack_version !~ '^[a-z0-9][a-z0-9.-]{2,80}$')) then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  perform private.mcy_ai_require_actor(p_actor_id);

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-ai-global', 0));
  -- Time is read after the lock is held, so a call that waited does not count with the time it started waiting.
  v_now := pg_catalog.clock_timestamp();
  v_day := private.mcy_ai_budget_day(v_now);

  -- A repeat returns the open hold only while it still holds money (reserved, younger than 5 minutes). A settled, released or
  -- expired request is closed: repeating it would let a call go out with nothing held, so it is a conflict.
  select l.* into v_existing from private.ai_budget_ledger l where l.request_id = p_request_id;
  if found then
    if v_existing.actor_id is distinct from p_actor_id or v_existing.turn_request_id <> p_turn_request_id
       or v_existing.provider <> p_provider or v_existing.model_id <> p_model_id then
      raise exception using errcode = 'PT409', message = 'request_conflict';
    end if;
    if v_existing.status <> 'reserved' or v_existing.reserved_at <= v_now - interval '5 minutes' then
      raise exception using errcode = 'PT409', message = 'request_closed';
    end if;
    return private.mcy_ai_ledger_json(v_existing, true);
  end if;

  if not exists (select 1 from private.ai_usage_events u
      where u.request_id = p_turn_request_id and u.user_id = p_actor_id and u.status = 'started') then
    raise exception using errcode = '55000', message = 'request_not_admitted';
  end if;
  -- Failover is sequential: the previous attempt of this turn must be settled or released before the next one may hold money
  -- (an expired, never-settled hold also blocks: it already counts as spent and the turn stops). Bounded attempts per turn.
  if exists (select 1 from private.ai_budget_ledger l where l.turn_request_id = p_turn_request_id and l.status = 'reserved') then
    raise exception using errcode = 'PT409', message = 'attempt_open';
  end if;
  if (select pg_catalog.count(*) from private.ai_budget_ledger l where l.turn_request_id = p_turn_request_id) >= 4 then
    raise exception using errcode = 'PT409', message = 'attempt_limit';
  end if;

  select c.* into strict v_config from private.ai_configurations c where c.singleton = true;
  if not v_config.enabled or v_config.model_id = '' then
    raise exception using errcode = '55000', message = 'ai_not_enabled';
  end if;
  select o.* into strict v_order from private.ai_priority_order o where o.singleton = true;
  if not ((v_config.provider = p_provider and v_config.model_id = p_model_id)
      or (p_provider = any (v_order.providers) and exists (select 1 from pg_catalog.jsonb_array_elements(v_order.models) e
        where e ->> 'provider' = p_provider and e ->> 'model_id' = p_model_id))) then
    raise exception using errcode = 'PT409', message = 'ai_model_not_selected';
  end if;

  -- Privacy acknowledgement for this provider, this text version and this key.
  if not exists (select 1 from private.ai_provider_acknowledgements a where a.provider = p_provider and a.ack_kind = 'privacy'
        and a.revoked_at is null and a.text_version = p_ack_version and a.key_fingerprint = p_key_fingerprint) then
    raise exception using errcode = 'PT412', message = 'ai_provider_not_acknowledged';
  end if;
  -- Gemini also needs its current mode for this key: paid project (same text version as privacy) or the free-tier test
  -- (its own text version). At most one mode row is current (unique index), so the mode is unambiguous. The free-tier test
  -- also expires 30 days after it was recorded, measured on v_now (the clock read after the global lock): an expired one is no
  -- mode at all, so the attempt is refused here, before the price check, whatever price row exists.
  if p_provider = 'gemini' then
    if exists (select 1 from private.ai_provider_acknowledgements a where a.provider = 'gemini' and a.ack_kind = 'paid_project'
        and a.revoked_at is null and a.text_version = p_ack_version and a.key_fingerprint = p_key_fingerprint) then
      v_free_test := false;
    elsif p_free_tier_ack_version is not null and exists (select 1 from private.ai_provider_acknowledgements a
        where a.provider = 'gemini' and a.ack_kind = 'free_tier_test' and a.revoked_at is null
          and a.text_version = p_free_tier_ack_version and a.key_fingerprint = p_key_fingerprint
          and private.mcy_ai_free_tier_test_expires_at(a.acknowledged_at) > v_now) then
      v_free_test := true;
    else
      raise exception using errcode = 'PT412', message = 'ai_provider_not_acknowledged';
    end if;
  end if;
  -- Free test mode also needs the learner's own current consent (AI6). Without it this learner's Gemini attempt is refused before
  -- any price check or hold; Edge moves on to the next provider (the turn does not fail on this alone).
  if v_free_test and not private.mcy_ai_free_tier_consent_current(p_actor_id) then
    raise exception using errcode = 'PT412', message = 'ai_free_tier_consent_required';
  end if;

  -- The price row must match the mode: a free_tier (0/0) row only in free test mode, a priced row only otherwise. A mismatch is
  -- treated as a missing price, so a paid key never runs on a recorded price of 0 and a free-test key never holds paid money.
  select p.* into v_price from private.ai_model_prices p where p.provider = p_provider and p.model_id = p_model_id;
  if not found or v_price.observed_on < v_day - 30 or v_price.free_tier is distinct from v_free_test then
    raise exception using errcode = 'PT412', message = 'ai_price_stale';
  end if;

  v_worst := pg_catalog.ceil(((p_prompt_bytes + 2000)::numeric * v_price.input_micro_usd_per_mtok
    + v_config.max_output_tokens::numeric * v_price.output_micro_usd_per_mtok) * v_fee * 1.2 / 1000000);
  -- Prices have no coded ceiling, so an absurd price is clamped to the largest bigint here (never a 22003 overflow on the cast
  -- below); with the cap on such a hold is refused by the comparison, with the cap off it is held and ledgered like any other.
  v_worst := least(v_worst, 9223372036854775807::numeric);
  if v_free_test then v_worst := 0; elsif v_worst < 1 then v_worst := 1; end if;

  -- With the cap switched off (Owner's explicit, audited choice) only this comparison is skipped; the hold below is still written.
  -- Budget exhausted stops the whole day, free attempts included (R3 review): a free-test attempt adds 0 but is refused once
  -- spent + held has reached the cap (>=, so spent == cap and a cap of 0 both stop it), exactly like a paid one.
  select s.daily_cap_micro_usd, s.cap_enabled into strict v_cap, v_cap_enabled from private.ai_budget_settings s where s.singleton = true;
  if v_cap_enabled then
    select * into strict v_totals from private.mcy_ai_day_totals(v_day, v_now);
    if v_cap = 0 or v_totals.spent_micro_usd::numeric + v_totals.held_micro_usd + v_worst > v_cap
       or (v_free_test and v_totals.spent_micro_usd::numeric + v_totals.held_micro_usd >= v_cap) then
      raise exception using errcode = 'PT429', message = 'ai_budget_exhausted';
    end if;
  end if;

  insert into private.ai_budget_ledger (request_id, turn_request_id, budget_day, actor_id, provider, model_id, input_micro_usd_per_mtok,
    output_micro_usd_per_mtok, free_tier, fee_factor, price_observed_on, prompt_bytes, max_output_tokens, reserved_micro_usd, reserved_at)
  values (p_request_id, p_turn_request_id, v_day, p_actor_id, p_provider, p_model_id, v_price.input_micro_usd_per_mtok,
    v_price.output_micro_usd_per_mtok, v_free_test, v_fee, v_price.observed_on, p_prompt_bytes, v_config.max_output_tokens, v_worst::bigint, v_now)
  returning * into v_row;
  return private.mcy_ai_ledger_json(v_row, false);
end
$$;

-- 7. Settle with real usage (p_sent true) or release a call that never left the server (p_sent false, no tokens).
--    Missing usage keeps the worst case. A repeat with the same values returns the stored row; different values are PT409.
--    After 5 minutes a reservation is spent and is no longer settled or released. The actor must be the one on the reservation;
--    the account status is not re-checked here, so a ban between reserve and settle still records the real cost.
create function public.mcy_ai_settle_budget(
  p_actor_id uuid,
  p_request_id uuid,
  p_sent boolean,
  p_input_tokens integer,
  p_output_tokens integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row private.ai_budget_ledger%rowtype;
  v_cost numeric;
  v_now timestamptz;
begin
  if p_actor_id is null or p_request_id is null or p_sent is null
     or (p_input_tokens is not null and p_input_tokens not between 0 and 1000000)
     or (p_output_tokens is not null and p_output_tokens not between 0 and 1000000)
     or (not p_sent and (p_input_tokens is not null or p_output_tokens is not null)) then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-ai-global', 0));
  v_now := pg_catalog.clock_timestamp();
  select l.* into v_row from private.ai_budget_ledger l where l.request_id = p_request_id for update;
  if not found or v_row.actor_id is distinct from p_actor_id then
    raise exception using errcode = '22023', message = 'reservation_not_found';
  end if;

  if v_row.status <> 'reserved' then
    if (v_row.status = 'released' and not p_sent)
       or (v_row.status = 'settled' and p_sent and v_row.input_tokens is not distinct from p_input_tokens
           and v_row.output_tokens is not distinct from p_output_tokens) then
      return private.mcy_ai_ledger_json(v_row, true);
    end if;
    raise exception using errcode = 'PT409', message = 'already_settled';
  end if;
  if v_row.reserved_at <= v_now - interval '5 minutes' then
    raise exception using errcode = 'PT409', message = 'reservation_expired';
  end if;

  -- Marks this update for the ledger trigger (transaction-local), cleared right after.
  perform pg_catalog.set_config('mcy.ai_ledger_settle', p_request_id::text, true);
  if not p_sent then
    update private.ai_budget_ledger l set status = 'released', settled_micro_usd = 0, settled_at = v_now
    where l.request_id = p_request_id returning * into v_row;
  elsif p_input_tokens is null or p_output_tokens is null then
    update private.ai_budget_ledger l set status = 'settled', usage_missing = true, input_tokens = p_input_tokens,
      output_tokens = p_output_tokens, settled_micro_usd = l.reserved_micro_usd, settled_at = v_now
    where l.request_id = p_request_id returning * into v_row;
  else
    v_cost := pg_catalog.ceil((p_input_tokens::numeric * v_row.input_micro_usd_per_mtok
      + p_output_tokens::numeric * v_row.output_micro_usd_per_mtok) * v_row.fee_factor / 1000000);
    update private.ai_budget_ledger l set status = 'settled', input_tokens = p_input_tokens, output_tokens = p_output_tokens,
      settled_micro_usd = least(v_cost, 9223372036854775807::numeric)::bigint, settled_at = v_now
    where l.request_id = p_request_id returning * into v_row;
  end if;
  perform pg_catalog.set_config('mcy.ai_ledger_settle', '', true);
  return private.mcy_ai_ledger_json(v_row, false);
end
$$;

-- 8. Owner read: today's money, cap, blocked turns (from the usage ledger, error codes written by Edge), prices,
--    current acknowledgements and the priority order.
-- Volatile (not stable): it reads clock_timestamp().
create function public.mcy_ai_get_budget_status(p_actor_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_day date := private.mcy_ai_budget_day(v_now);
  v_settings private.ai_budget_settings%rowtype;
  v_config private.ai_configurations%rowtype;
  v_totals record;
  v_committed bigint;
  v_blocked integer;
begin
  perform private.mcy_ai_require_owner(p_actor_id);
  select s.* into strict v_settings from private.ai_budget_settings s where s.singleton = true;
  select c.* into strict v_config from private.ai_configurations c where c.singleton = true;
  select * into strict v_totals from private.mcy_ai_day_totals(v_day, v_now);
  v_committed := least(v_totals.spent_micro_usd::numeric + v_totals.held_micro_usd, 9223372036854775807::numeric)::bigint;
  -- Range on created_at (Vietnam midnight to midnight) so the existing created_at index can serve it. Blocked = the turn ended
  -- on a budget/price/acknowledgement refusal or on a failover limit or gateway condition (attempt limit, turn deadline, model
  -- list unreadable, model no longer listed, consent/switch changed mid-turn); provider errors are not "blocked".
  select pg_catalog.count(*)::integer into v_blocked from private.ai_usage_events u
  where u.error_code in ('ai_budget_exhausted', 'ai_price_stale', 'ai_provider_not_acknowledged',
      'ai_attempt_limit', 'ai_turn_deadline', 'ai_models_list_unavailable', 'ai_model_unavailable', 'admission_changed')
    and u.created_at >= (v_day::timestamp at time zone 'Asia/Ho_Chi_Minh')
    and u.created_at < ((v_day + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh');
  return pg_catalog.jsonb_build_object(
    'budget_day', v_day,
    'timezone', 'Asia/Ho_Chi_Minh',
    'daily_cap_micro_usd', v_settings.daily_cap_micro_usd,
    'cap_enabled', v_settings.cap_enabled,
    'cap_revision', v_settings.revision,
    'cap_updated_at', v_settings.updated_at,
    'spent_micro_usd', v_totals.spent_micro_usd,
    'held_micro_usd', v_totals.held_micro_usd,
    -- No cap: nothing "remains" and there is no 80% line; spent and held are still reported.
    'remaining_micro_usd', case when v_settings.cap_enabled
      then greatest(v_settings.daily_cap_micro_usd - v_committed, 0::bigint) end,
    'warning', v_settings.cap_enabled and v_committed::numeric * 5 >= v_settings.daily_cap_micro_usd::numeric * 4,
    'settled_count', v_totals.settled_count,
    'held_count', v_totals.held_count,
    'expired_hold_count', v_totals.expired_count,
    'blocked_count', v_blocked,
    -- Gemini free-tier test attempts today (amount 0; also inside settled/held counts).
    'free_tier_attempt_count', (select pg_catalog.count(*)::integer from private.ai_budget_ledger l
      where l.budget_day = v_day and l.free_tier),
    'provider', v_config.provider,
    'model_id', v_config.model_id,
    'prices', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('provider', p.provider, 'model_id', p.model_id,
        'free_tier', p.free_tier,
        'input_micro_usd_per_mtok', p.input_micro_usd_per_mtok, 'output_micro_usd_per_mtok', p.output_micro_usd_per_mtok,
        'fee_factor', private.mcy_ai_fee_factor(p.provider), 'source_url', p.source_url, 'observed_on', p.observed_on,
        'stale', p.observed_on < v_day - 30, 'revision', p.revision, 'recorded_at', p.recorded_at)
        order by p.provider, p.model_id) from private.ai_model_prices p), '[]'::jsonb),
    -- Not withdrawn acknowledgements. A free_tier_test row carries its expiry (acknowledged_at + 30 days) and whether it has
    -- passed on this call's clock; an expired one is listed (it still holds the one-mode slot) but gives no mode. Other kinds
    -- never expire (expires_at null, expired false).
    'acknowledgements', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('provider', a.provider,
        'ack_kind', a.ack_kind, 'text_version', a.text_version, 'key_fingerprint', a.key_fingerprint,
        'acknowledged_at', a.acknowledged_at,
        'expires_at', case when a.ack_kind = 'free_tier_test' then private.mcy_ai_free_tier_test_expires_at(a.acknowledged_at) end,
        'expired', a.ack_kind = 'free_tier_test' and private.mcy_ai_free_tier_test_expires_at(a.acknowledged_at) <= v_now)
        order by a.provider, a.ack_kind)
        from private.ai_provider_acknowledgements a where a.revoked_at is null), '[]'::jsonb),
    'priority', private.mcy_ai_priority_json());
end
$$;

-- 9. Owner: daily cap (micro-USD, >= 0; 0 stops every new reservation; no coded maximum) and whether it applies at all.
--    p_cap_enabled false = "no cap" (Owner 5/12 follow-up): switching it off from on needs p_confirm_no_cap = true, else PT409
--    ai_no_cap_unconfirmed and nothing changes. The amount is stored either way, so switching the cap on again restores it.
--    Both booleans are explicit (null = 22023).
create function public.mcy_ai_set_budget_cap(
  p_actor_id uuid,
  p_expected_revision integer,
  p_daily_cap_micro_usd bigint,
  p_cap_enabled boolean,
  p_confirm_no_cap boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old private.ai_budget_settings%rowtype;
  v_new private.ai_budget_settings%rowtype;
begin
  perform private.mcy_ai_require_owner(p_actor_id);
  if p_expected_revision is null or p_daily_cap_micro_usd is null or p_daily_cap_micro_usd < 0
     or p_cap_enabled is null or p_confirm_no_cap is null then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-ai-global', 0));
  select s.* into strict v_old from private.ai_budget_settings s where s.singleton = true for update;
  if v_old.revision <> p_expected_revision then
    raise exception using errcode = 'PT409', message = 'stale_revision';
  end if;
  if v_old.cap_enabled and not p_cap_enabled and not p_confirm_no_cap then
    raise exception using errcode = 'PT409', message = 'ai_no_cap_unconfirmed';
  end if;
  update private.ai_budget_settings s set daily_cap_micro_usd = p_daily_cap_micro_usd, cap_enabled = p_cap_enabled,
    revision = s.revision + 1, updated_by = p_actor_id, updated_at = pg_catalog.now()
  where s.singleton = true returning * into v_new;
  perform private.mcy_ai_audit(p_actor_id, 'ai_budget.cap_updated', 'ai_budget_settings', 'Owner changed the daily AI budget',
    pg_catalog.jsonb_build_object('revision', v_new.revision, 'old_daily_cap_micro_usd', v_old.daily_cap_micro_usd,
      'daily_cap_micro_usd', v_new.daily_cap_micro_usd, 'old_cap_enabled', v_old.cap_enabled, 'cap_enabled', v_new.cap_enabled,
      'confirmed_no_cap', v_old.cap_enabled and not v_new.cap_enabled));
  return pg_catalog.jsonb_build_object('daily_cap_micro_usd', v_new.daily_cap_micro_usd, 'cap_enabled', v_new.cap_enabled,
    'revision', v_new.revision, 'updated_at', v_new.updated_at);
end
$$;

-- 10. Owner: acknowledge (p_acknowledged true) or withdraw (false) a provider statement for one key fingerprint.
--     A new acknowledgement replaces the current one of the same provider and kind; an identical one changes nothing.
--     Kinds: 'privacy' (every provider); Gemini modes 'paid_project' and 'free_tier_test' (Owner 5/12 test mode). One mode at a
--     time: recording one mode withdraws the other mode's current row in the same transaction (audited ai_provider.ack_revoked
--     with reason mode_switched). One lock per provider serialises every kind of that provider.
--     free_tier_test expires 30 days after acknowledged_at (private.mcy_ai_free_tier_test_expires_at). Recording it again, even
--     identical, replaces the row and restarts the 30 days (audited with renewed true); there is no other way to extend it.
--     The reply carries expires_at (free_tier_test only, else null) and renewed.
create function public.mcy_ai_set_provider_ack(
  p_actor_id uuid,
  p_provider text,
  p_ack_kind text,
  p_text_version text,
  p_key_fingerprint text,
  p_acknowledged boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current private.ai_provider_acknowledgements%rowtype;
  v_row private.ai_provider_acknowledgements%rowtype;
  v_other private.ai_provider_acknowledgements%rowtype;
  v_expires timestamptz;
  v_renewed boolean;
begin
  perform private.mcy_ai_require_owner(p_actor_id);
  if p_provider is null or p_provider not in ('openrouter', 'anthropic', 'gemini')
     or p_ack_kind is null or p_ack_kind not in ('privacy', 'paid_project', 'free_tier_test')
     or (p_ack_kind <> 'privacy' and p_provider <> 'gemini') or p_acknowledged is null
     or (p_acknowledged and (p_text_version is null or p_text_version !~ '^[a-z0-9][a-z0-9.-]{2,80}$'
         or p_key_fingerprint is null or p_key_fingerprint !~ '^[0-9a-f]{12}$')) then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-ai-ack:' || p_provider, 0));
  select a.* into v_current from private.ai_provider_acknowledgements a
  where a.provider = p_provider and a.ack_kind = p_ack_kind and a.revoked_at is null for update;

  if not p_acknowledged then
    if v_current.id is null then
      return pg_catalog.jsonb_build_object('provider', p_provider, 'ack_kind', p_ack_kind, 'acknowledged', false, 'changed', false);
    end if;
    update private.ai_provider_acknowledgements a set revoked_at = pg_catalog.now(), revoked_by = p_actor_id where a.id = v_current.id;
    perform private.mcy_ai_audit(p_actor_id, 'ai_provider.ack_revoked', 'ai_provider_acknowledgements',
      'Owner withdrew a provider acknowledgement', pg_catalog.jsonb_build_object('provider', p_provider, 'ack_kind', p_ack_kind,
        'text_version', v_current.text_version, 'key_fingerprint', v_current.key_fingerprint));
    return pg_catalog.jsonb_build_object('provider', p_provider, 'ack_kind', p_ack_kind, 'acknowledged', false, 'changed', true);
  end if;

  -- An identical acknowledgement changes nothing, except free_tier_test: recording it again is the Owner's re-verification and
  -- the only way to continue test mode, so it always replaces the row and restarts the 30 days (audited as a renewal).
  if v_current.id is not null and v_current.text_version = p_text_version and v_current.key_fingerprint = p_key_fingerprint
     and p_ack_kind <> 'free_tier_test' then
    return pg_catalog.jsonb_build_object('provider', p_provider, 'ack_kind', p_ack_kind, 'acknowledged', true, 'changed', false,
      'text_version', v_current.text_version, 'key_fingerprint', v_current.key_fingerprint, 'acknowledged_at', v_current.acknowledged_at,
      'expires_at', null, 'renewed', false);
  end if;
  if v_current.id is not null then
    update private.ai_provider_acknowledgements a set revoked_at = pg_catalog.now(), revoked_by = p_actor_id where a.id = v_current.id;
  end if;
  -- One mode at a time: the other mode's current row is withdrawn first (the unique index would refuse two).
  if p_ack_kind in ('paid_project', 'free_tier_test') then
    select a.* into v_other from private.ai_provider_acknowledgements a
    where a.provider = p_provider and a.ack_kind in ('paid_project', 'free_tier_test') and a.ack_kind <> p_ack_kind
      and a.revoked_at is null for update;
    if v_other.id is not null then
      update private.ai_provider_acknowledgements a set revoked_at = pg_catalog.now(), revoked_by = p_actor_id where a.id = v_other.id;
      perform private.mcy_ai_audit(p_actor_id, 'ai_provider.ack_revoked', 'ai_provider_acknowledgements',
        'Owner switched the provider mode; the other mode was withdrawn', pg_catalog.jsonb_build_object('provider', p_provider,
          'ack_kind', v_other.ack_kind, 'text_version', v_other.text_version, 'key_fingerprint', v_other.key_fingerprint,
          'withdrawn_because', 'mode_switched', 'replaced_by_kind', p_ack_kind,
          -- When the withdrawn row was recorded and whether it had already expired (only a free_tier_test can).
          'acknowledged_at', v_other.acknowledged_at,
          'expired', v_other.ack_kind = 'free_tier_test'
            and private.mcy_ai_free_tier_test_expires_at(v_other.acknowledged_at) <= pg_catalog.clock_timestamp()));
    end if;
  end if;
  -- acknowledged_at is the clock read now (after the provider lock), the start of a free-tier test's 30 days.
  insert into private.ai_provider_acknowledgements (provider, ack_kind, text_version, key_fingerprint, acknowledged_by, acknowledged_at)
  values (p_provider, p_ack_kind, p_text_version, p_key_fingerprint, p_actor_id, pg_catalog.clock_timestamp()) returning * into v_row;
  v_expires := case when p_ack_kind = 'free_tier_test' then private.mcy_ai_free_tier_test_expires_at(v_row.acknowledged_at) end;
  v_renewed := p_ack_kind = 'free_tier_test' and v_current.id is not null;
  perform private.mcy_ai_audit(p_actor_id, 'ai_provider.acknowledged', 'ai_provider_acknowledgements',
    case when v_renewed then 'Owner recorded the Gemini free-tier test again (30 days restart)'
      else 'Owner acknowledged a provider statement' end,
    pg_catalog.jsonb_build_object('provider', p_provider, 'ack_kind', p_ack_kind,
      'text_version', p_text_version, 'key_fingerprint', p_key_fingerprint,
      'replaced_key_fingerprint', v_current.key_fingerprint, 'replaced_text_version', v_current.text_version,
      'withdrawn_kind', v_other.ack_kind, 'expires_at', v_expires, 'renewed', v_renewed,
      'replaced_acknowledged_at', case when v_renewed then v_current.acknowledged_at end,
      'replaced_expired', case when v_renewed
        then private.mcy_ai_free_tier_test_expires_at(v_current.acknowledged_at) <= v_row.acknowledged_at end));
  return pg_catalog.jsonb_build_object('provider', p_provider, 'ack_kind', p_ack_kind, 'acknowledged', true, 'changed', true,
    'text_version', v_row.text_version, 'key_fingerprint', v_row.key_fingerprint, 'acknowledged_at', v_row.acknowledged_at,
    'withdrawn_kind', v_other.ack_kind, 'expires_at', v_expires, 'renewed', v_renewed);
end
$$;

-- 11. Owner: record a model's list price with its source and observed date. p_expected_revision 0 = new row.
--     No amount ceiling is coded. Plausibility instead: a new input or output price more than 5x above or below the stored one
--     needs p_confirm_large_change = true (PT409 ai_price_change_unconfirmed otherwise); the same input and output price with a
--     newer observed date needs p_confirm_unchanged_reverified = true (PT409 ai_price_reverify_unconfirmed otherwise), so the
--     30-day staleness check is not reset by a blind re-save. A first price for a model needs neither.
--     p_free_tier (Gemini only, Owner 5/12 test mode) records the model as free tier: input and output must both be 0, and 0 is
--     refused everywhere else. Switching a stored row between free tier and priced is a change "more than 5x" (0 against a price)
--     and so needs p_confirm_large_change; re-saving 0/0 with a newer observed date needs p_confirm_unchanged_reverified.
create function public.mcy_ai_set_model_price(
  p_actor_id uuid,
  p_provider text,
  p_model_id text,
  p_input_micro_usd_per_mtok bigint,
  p_output_micro_usd_per_mtok bigint,
  p_source_url text,
  p_observed_on date,
  p_expected_revision integer,
  p_confirm_large_change boolean,
  p_confirm_unchanged_reverified boolean,
  p_free_tier boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old private.ai_model_prices%rowtype;
  v_new private.ai_model_prices%rowtype;
  v_today date := private.mcy_ai_budget_day(pg_catalog.now());
begin
  perform private.mcy_ai_require_owner(p_actor_id);
  if p_provider is null or p_provider not in ('openrouter', 'anthropic', 'gemini')
     or p_model_id is null or not private.mcy_ai_model_id_ok(p_provider, p_model_id)
     or p_input_micro_usd_per_mtok is null or p_output_micro_usd_per_mtok is null or p_free_tier is null
     or (p_free_tier and (p_provider <> 'gemini' or p_input_micro_usd_per_mtok <> 0 or p_output_micro_usd_per_mtok <> 0))
     or (not p_free_tier and (p_input_micro_usd_per_mtok <= 0 or p_output_micro_usd_per_mtok <= 0))
     or p_source_url is null or pg_catalog.char_length(p_source_url) not between 12 and 500 or p_source_url !~ '^https://[!-~]+$'
     or p_observed_on is null or p_observed_on > v_today or p_expected_revision is null or p_expected_revision < 0
     or p_confirm_large_change is null or p_confirm_unchanged_reverified is null then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-ai-price:' || p_provider || ':' || p_model_id, 0));
  select p.* into v_old from private.ai_model_prices p where p.provider = p_provider and p.model_id = p_model_id for update;
  if coalesce(v_old.revision, 0) <> p_expected_revision then
    raise exception using errcode = 'PT409', message = 'stale_revision';
  end if;
  if v_old.revision is not null then
    if not p_confirm_large_change
       and (p_free_tier <> v_old.free_tier
         or p_input_micro_usd_per_mtok::numeric > v_old.input_micro_usd_per_mtok::numeric * 5
         or p_input_micro_usd_per_mtok::numeric * 5 < v_old.input_micro_usd_per_mtok::numeric
         or p_output_micro_usd_per_mtok::numeric > v_old.output_micro_usd_per_mtok::numeric * 5
         or p_output_micro_usd_per_mtok::numeric * 5 < v_old.output_micro_usd_per_mtok::numeric) then
      raise exception using errcode = 'PT409', message = 'ai_price_change_unconfirmed';
    end if;
    if not p_confirm_unchanged_reverified
       and p_input_micro_usd_per_mtok = v_old.input_micro_usd_per_mtok
       and p_output_micro_usd_per_mtok = v_old.output_micro_usd_per_mtok
       and p_observed_on > v_old.observed_on then
      raise exception using errcode = 'PT409', message = 'ai_price_reverify_unconfirmed';
    end if;
  end if;
  if v_old.revision is null then
    insert into private.ai_model_prices (provider, model_id, input_micro_usd_per_mtok, output_micro_usd_per_mtok, free_tier, source_url,
      observed_on, recorded_by)
    values (p_provider, p_model_id, p_input_micro_usd_per_mtok, p_output_micro_usd_per_mtok, p_free_tier, p_source_url, p_observed_on, p_actor_id)
    returning * into v_new;
  else
    update private.ai_model_prices p set input_micro_usd_per_mtok = p_input_micro_usd_per_mtok,
      output_micro_usd_per_mtok = p_output_micro_usd_per_mtok, free_tier = p_free_tier, source_url = p_source_url, observed_on = p_observed_on,
      recorded_by = p_actor_id, recorded_at = pg_catalog.now(), revision = p.revision + 1
    where p.provider = p_provider and p.model_id = p_model_id returning * into v_new;
  end if;
  perform private.mcy_ai_audit(p_actor_id, 'ai_budget.price_set', 'ai_model_prices', 'Owner recorded a model price',
    pg_catalog.jsonb_build_object('provider', v_new.provider, 'model_id', v_new.model_id, 'revision', v_new.revision,
      'input_micro_usd_per_mtok', v_new.input_micro_usd_per_mtok, 'output_micro_usd_per_mtok', v_new.output_micro_usd_per_mtok,
      'old_input_micro_usd_per_mtok', v_old.input_micro_usd_per_mtok, 'old_output_micro_usd_per_mtok', v_old.output_micro_usd_per_mtok,
      'free_tier', v_new.free_tier, 'old_free_tier', v_old.free_tier,
      'source_url', v_new.source_url, 'observed_on', v_new.observed_on, 'old_observed_on', v_old.observed_on,
      'confirmed_large_change', p_confirm_large_change, 'confirmed_unchanged_reverified', p_confirm_unchanged_reverified));
  return pg_catalog.jsonb_build_object('provider', v_new.provider, 'model_id', v_new.model_id, 'free_tier', v_new.free_tier,
    'input_micro_usd_per_mtok', v_new.input_micro_usd_per_mtok, 'output_micro_usd_per_mtok', v_new.output_micro_usd_per_mtok,
    'source_url', v_new.source_url, 'observed_on', v_new.observed_on, 'revision', v_new.revision, 'recorded_at', v_new.recorded_at);
end
$$;

-- 12. Priority order. Read: any known, confirmed account (Edge reads it for the request it is serving). Write: Owner only.
create function public.mcy_ai_get_priority_order(p_actor_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.mcy_ai_require_actor(p_actor_id);
  return private.mcy_ai_priority_json();
end
$$;

create function public.mcy_ai_set_priority_order(p_actor_id uuid, p_expected_revision integer, p_providers text[], p_models jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old private.ai_priority_order%rowtype;
  v_new private.ai_priority_order%rowtype;
  v_entry jsonb;
  v_pairs text[] := array[]::text[];
begin
  perform private.mcy_ai_require_owner(p_actor_id);
  if p_expected_revision is null or p_providers is null or pg_catalog.cardinality(p_providers) not between 1 and 3
     or pg_catalog.array_position(p_providers, null) is not null
     or not (p_providers <@ array['openrouter', 'anthropic', 'gemini']::text[])
     or (select pg_catalog.count(distinct x) from pg_catalog.unnest(p_providers) x) <> pg_catalog.cardinality(p_providers)
     or p_models is null or pg_catalog.jsonb_typeof(p_models) <> 'array' or pg_catalog.jsonb_array_length(p_models) > 30 then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  for v_entry in select e from pg_catalog.jsonb_array_elements(p_models) e loop
    if pg_catalog.jsonb_typeof(v_entry) <> 'object'
       or (select pg_catalog.array_agg(k order by k) from pg_catalog.jsonb_object_keys(v_entry) k) <> array['model_id', 'provider']::text[]
       or pg_catalog.jsonb_typeof(v_entry -> 'provider') <> 'string' or pg_catalog.jsonb_typeof(v_entry -> 'model_id') <> 'string'
       or not ((v_entry ->> 'provider') = any (p_providers))
       or not private.mcy_ai_model_id_ok(v_entry ->> 'provider', v_entry ->> 'model_id')
       or ((v_entry ->> 'provider') || ' ' || (v_entry ->> 'model_id')) = any (v_pairs) then
      raise exception using errcode = '22023', message = 'invalid_request';
    end if;
    v_pairs := v_pairs || ((v_entry ->> 'provider') || ' ' || (v_entry ->> 'model_id'));
  end loop;

  select o.* into strict v_old from private.ai_priority_order o where o.singleton = true for update;
  if v_old.revision <> p_expected_revision then
    raise exception using errcode = 'PT409', message = 'stale_revision';
  end if;
  update private.ai_priority_order o set providers = p_providers, models = p_models, revision = o.revision + 1,
    updated_by = p_actor_id, updated_at = pg_catalog.now()
  where o.singleton = true returning * into v_new;
  perform private.mcy_ai_audit(p_actor_id, 'ai_priority.updated', 'ai_priority_order', 'Owner changed the AI provider and model order',
    pg_catalog.jsonb_build_object('revision', v_new.revision, 'providers', pg_catalog.to_jsonb(v_new.providers), 'models', v_new.models,
      'old_providers', pg_catalog.to_jsonb(v_old.providers), 'old_models', v_old.models));
  return private.mcy_ai_priority_json();
end
$$;

-- 12b. Learner-facing state of the Gemini free-tier test (Owner 5/12, AI6). Edge calls it for a pilot actor's capability read, with
--     the fingerprint of its Gemini key and its free-tier text version (both null when it has no Gemini key: mode 'none').
--     mode: 'on' = the latest free_tier_test acknowledgement is current, unexpired and matches the key and text version (ends_at =
--     its expiry); 'ended' = the latest one was withdrawn or has expired (ended_at = when); 'none' = never recorded, or current but
--     for another key or text (Edge is not using it, fail closed). consent.state: 'granted' (latest event a grant of the current
--     text), 'stale' (a grant of an older text: ask again), 'withdrawn' (latest a revoke after an earlier grant), 'declined' (latest
--     a revoke, never granted), 'none'; consent.at = the latest event time. Reads only; no learner text, no key.
create function public.mcy_ai_read_free_tier_test_state(p_actor_id uuid, p_key_fingerprint text, p_free_tier_ack_version text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_ack private.ai_provider_acknowledgements%rowtype;
  v_expires timestamptz;
  v_mode text := 'none';
  v_ends timestamptz;
  v_ended timestamptz;
  v_action text;
  v_version text;
  v_at timestamptz;
  v_state text := 'none';
begin
  if p_actor_id is null
     or (p_key_fingerprint is not null and p_key_fingerprint !~ '^[0-9a-f]{12}$')
     or (p_free_tier_ack_version is not null and p_free_tier_ack_version !~ '^[a-z0-9][a-z0-9.-]{2,80}$') then
    raise exception using errcode = '22023', message = 'invalid_request';
  end if;
  perform private.mcy_ai_require_actor(p_actor_id);

  select a.* into v_ack from private.ai_provider_acknowledgements a
  where a.provider = 'gemini' and a.ack_kind = 'free_tier_test'
  order by a.acknowledged_at desc, a.id desc limit 1;
  if found then
    v_expires := private.mcy_ai_free_tier_test_expires_at(v_ack.acknowledged_at);
    if v_ack.revoked_at is null and v_expires > v_now then
      if p_key_fingerprint is not null and p_free_tier_ack_version is not null
         and v_ack.key_fingerprint = p_key_fingerprint and v_ack.text_version = p_free_tier_ack_version then
        v_mode := 'on';
        v_ends := v_expires;
      end if;
    else
      v_mode := 'ended';
      v_ended := least(coalesce(v_ack.revoked_at, v_expires), v_expires);
    end if;
  end if;

  select e.action, e.policy_version, e.occurred_at into v_action, v_version, v_at
  from private.consent_events e where e.user_id = p_actor_id and e.purpose = 'ai_free_tier_test'
  order by e.occurred_at desc, e.created_at desc, e.id desc limit 1;
  if v_action = 'granted' then
    v_state := case when private.mcy_ai_free_tier_consent_current(p_actor_id) then 'granted' else 'stale' end;
  elsif v_action = 'revoked' then
    v_state := case when exists (select 1 from private.consent_events e where e.user_id = p_actor_id
      and e.purpose = 'ai_free_tier_test' and e.action = 'granted') then 'withdrawn' else 'declined' end;
  end if;

  return pg_catalog.jsonb_build_object('mode', v_mode, 'ends_at', v_ends, 'ended_at', v_ended,
    'policy_version', 'ai-free-tier-test-review-1.0',
    'consent', pg_catalog.jsonb_build_object('state', v_state, 'at', v_at));
end
$$;

-- 13. Privileges: service_role executes the public RPCs; nobody executes the private helpers directly.
revoke all on function private.mcy_ai_model_id_ok(text, text) from public, anon, authenticated, service_role;
revoke all on function private.mcy_ai_fee_factor(text) from public, anon, authenticated, service_role;
revoke all on function private.mcy_ai_budget_day(timestamptz) from public, anon, authenticated, service_role;
revoke all on function private.mcy_ai_free_tier_test_expires_at(timestamptz) from public, anon, authenticated, service_role;
revoke all on function private.mcy_ai_ledger_guard() from public, anon, authenticated, service_role;
revoke all on function private.mcy_ai_require_actor(uuid) from public, anon, authenticated, service_role;
revoke all on function private.mcy_ai_require_owner(uuid) from public, anon, authenticated, service_role;
revoke all on function private.mcy_ai_audit(uuid, text, text, text, jsonb) from public, anon, authenticated, service_role;
revoke all on function private.mcy_ai_day_totals(date, timestamptz) from public, anon, authenticated, service_role;
revoke all on function private.mcy_ai_ledger_json(private.ai_budget_ledger, boolean) from public, anon, authenticated, service_role;
revoke all on function private.mcy_ai_priority_json() from public, anon, authenticated, service_role;
revoke all on function private.mcy_ai_free_tier_consent_current(uuid) from public, anon, authenticated, service_role;

revoke all on function public.mcy_ai_save_owner_config_v2(uuid, integer, boolean, text, text, text, numeric, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.mcy_ai_reserve_budget(uuid, uuid, uuid, text, text, integer, text, text, text) from public, anon, authenticated;
revoke all on function public.mcy_ai_settle_budget(uuid, uuid, boolean, integer, integer) from public, anon, authenticated;
revoke all on function public.mcy_ai_get_budget_status(uuid) from public, anon, authenticated;
revoke all on function public.mcy_ai_set_budget_cap(uuid, integer, bigint, boolean, boolean) from public, anon, authenticated;
revoke all on function public.mcy_ai_set_provider_ack(uuid, text, text, text, text, boolean) from public, anon, authenticated;
revoke all on function public.mcy_ai_set_model_price(uuid, text, text, bigint, bigint, text, date, integer, boolean, boolean, boolean) from public, anon, authenticated;
revoke all on function public.mcy_ai_get_priority_order(uuid) from public, anon, authenticated;
revoke all on function public.mcy_ai_set_priority_order(uuid, integer, text[], jsonb) from public, anon, authenticated;
revoke all on function public.mcy_ai_read_free_tier_test_state(uuid, text, text) from public, anon, authenticated;
grant execute on function public.mcy_ai_save_owner_config_v2(uuid, integer, boolean, text, text, text, numeric, integer, integer, integer) to service_role;
grant execute on function public.mcy_ai_reserve_budget(uuid, uuid, uuid, text, text, integer, text, text, text) to service_role;
grant execute on function public.mcy_ai_settle_budget(uuid, uuid, boolean, integer, integer) to service_role;
grant execute on function public.mcy_ai_get_budget_status(uuid) to service_role;
grant execute on function public.mcy_ai_set_budget_cap(uuid, integer, bigint, boolean, boolean) to service_role;
grant execute on function public.mcy_ai_set_provider_ack(uuid, text, text, text, text, boolean) to service_role;
grant execute on function public.mcy_ai_set_model_price(uuid, text, text, bigint, bigint, text, date, integer, boolean, boolean, boolean) to service_role;
grant execute on function public.mcy_ai_get_priority_order(uuid) to service_role;
grant execute on function public.mcy_ai_set_priority_order(uuid, integer, text[], jsonb) to service_role;
grant execute on function public.mcy_ai_read_free_tier_test_state(uuid, text, text) to service_role;

comment on table private.ai_provider_acknowledgements is 'Owner privacy acknowledgements per provider and the Gemini mode (paid project or free-tier test, one at a time), bound to a key fingerprint; never the key.';
comment on table private.ai_model_prices is 'Owner-recorded provider list prices (micro-USD per 1M tokens) with source URL and observed date; older than 30 days blocks AI. free_tier (Gemini only, 0/0) rows are usable only in free test mode.';
comment on table private.ai_budget_settings is 'Daily AI budget cap in micro-USD for all providers together, Vietnam day, and whether it applies (cap_enabled; off only with the Owner''s confirmation); Owner-only.';
comment on table private.ai_priority_order is 'Owner-ordered AI providers and (provider, model) pairs: the order in which a learner turn tries gateways (and models inside each) under the Owner 5/12 automatic failover rules.';
comment on table private.ai_budget_ledger is 'Append-only AI money ledger, one row per provider attempt tied to its learner turn: worst-case reservation, then real-usage settlement; no prompt, output or learner content.';
comment on function public.mcy_ai_reserve_budget(uuid, uuid, uuid, text, text, integer, text, text, text) is
  'Service-only: reserves the worst-case cost of one provider attempt of an admitted learner turn under the mcy-ai-global lock; PT429 ai_budget_exhausted, PT412 ai_price_stale (also a price row that does not match the Gemini mode) / ai_provider_not_acknowledged / ai_free_tier_consent_required (free test mode without the learner''s current consent), PT409 request_closed for a settled, released or expired attempt, attempt_open while an earlier attempt of the turn still holds money, attempt_limit after 4 attempts.';
comment on function public.mcy_ai_settle_budget(uuid, uuid, boolean, integer, integer) is
  'Service-only: settles a reservation with real usage (missing usage keeps the worst case) or releases a call that never left the server; idempotent; refused after 5 minutes.';
