// Replays the migration chain applied on mcy-staging (through 20261203141401_entitlements_and_cohorts.sql) and then the LOCAL DRAFT
// 20261203183103_ai_providers_and_budget.sql LAST, with fictional platform scaffolding, fictional people (example.test), a fictional
// model price and a fictional key fingerprint. Plan: plans/active/2026-12-05-ai-provider-gateway.md, slice S3 (R3), section 7 and the
// Owner answers of 5/12: provider column, 64-2048 output bound, acknowledgements bound to a key fingerprint, price table (30-day
// staleness), daily cap (default 1,000,000 micro-USD), worst-case reservation x 1.2 under the 'mcy-ai-global' lock, settlement with
// real tokens at the locked price, Vietnam day, Owner-ordered providers and models, audit, drift guard. After the R3 review (S3):
// a closed request cannot be reserved again, price plausibility confirmations (no coded money ceiling), clock_timestamp() after the
// lock, the ledger trigger's settle marker, column and lock-position drift checks, and object-level revokes proven with USAGE given.
// Owner 5/12 follow-ups: the "no cap" switch, per-attempt ledger rows tied to one learner turn (automatic failover: one open hold,
// at most 4 attempts), and Gemini test mode (free_tier_test acknowledgement, one mode at a time, free rows only in free mode).
// LIMIT: this is ONE PGlite connection. It proves the arithmetic, the gates, the codes and the privileges, NOT concurrent behaviour:
// two Edge requests racing for the last cents of the cap must be tried on staging (two parallel requests, with the Owner's leave).
// Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH); not in run-suite for that reason.
// Run: MCY_PGLITE_MODULE_PATH=<folder of @electric-sql/pglite> npm run test:ai-budget-rehearsal
const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const { assert, read, one, newDb, aiChainFirst, stagingConsentAcl } = require('./support/pglite-chain.cjs');

const later = ['20261023171210_delete_my_account.sql', '20261102173348_reading_publication.sql', '20261102173513_add_glute_body_region.sql',
  '20261108111116_content_foundation.sql', '20261108162119_content_display.sql', '20261109022545_content_publication.sql',
  '20261110175347_content_snapshot_screens.sql', '20261127031613_teacher_control_plane_rpcs.sql', '20261127072022_teacher_invite_account_kind.sql',
  '20261128030007_teacher_course_groups.sql', '20261128043923_teacher_content_tracking.sql', '20261128053426_content_review_shares.sql',
  '20261128190142_owner_teacher_roster.sql', '20261129152639_transfer_content_to_teacher.sql', '20261129153526_teacher_profiles.sql',
  '20261129153729_transfer_reading_units.sql', '20261129161719_teacher_certificates.sql', '20261130015023_teacher_course_guidance.sql',
  '20261130021317_teacher_reading_units.sql', '20261130030511_invite_open_count.sql', '20261130030555_practice_entries.sql',
  '20261130030610_wellbeing_consent_0_2.sql', '20261130065700_course_expert_review.sql', '20261130140259_teacher_public_pages.sql',
  '20261130161223_teacher_portraits.sql', '20261130173337_account_sync.sql', '20261201025248_content_review_limit_50.sql',
  '20261201044104_saved_lessons_by_account.sql', '20261201095044_teacher_profile_save_send.sql', '20261202163418_teacher_certificates_public.sql',
  '20261203062431_teacher_consent_versions_1203.sql', '20261203141401_entitlements_and_cohorts.sql'];
// The first file of the AI chain on staging (applied before this draft). 20261003031137 and 20261005004000 remain deliberately
// unapplied on staging; the AI chain does not depend on them, so they are not replayed. The draft must also apply without it.
const stagingExtras = [aiChainFirst];
const candidate = '20261203183103_ai_providers_and_budget.sql';
// LOCAL DRAFT (Owner 5/12, AI6): the learner's 'ai_free_tier_test' consent purpose; the fixture applies it after the candidate.
const consentMigration = '20261205090000_ai_free_tier_test_consent.sql';
const FREE_CONSENT = 'ai-free-tier-test-review-1.0';

const id = n => `a1000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
// Owner, teacher, learners L/M, confirmed account without role, Owner roles ended / revoked / not started, unconfirmed, banned and
// deleted accounts (each holds an owner role so the account check is what refuses), learner K whose account is deleted later, unknown id.
const O = id(1), T = id(2), L = id(3), M = id(4), X = id(5), E = id(6), R = id(7), F = id(8), N = id(9), B = id(10), D = id(11), K = id(12), Z = id(99);
// Fictional models and prices (micro-USD per 1M tokens). The Haiku-like pair reproduces the plan's section 7 example:
// (3,000 + 2,000) x 100,000 + 512 x 500,000 = 756,000,000 / 1e6 = 756 x 1.2 = 907.2 -> 908 micro-USD.
const HAIKU = 'claude-fixture-haiku', ORM = 'fixture/model-a', ORM2 = 'fixture/model-b', GEM = 'gemini-fixture-flash';
const IN = 100000, OUT = 500000, SRC = 'https://prices.example.test/fixture';
const FP = 'a1b2c3d4e5f6', FP2 = '0123456789ab', ACKV = 'fixture-privacy-1.0';
const PROMPT = 'Fictional fixture system prompt for the AI budget rehearsal only.';
const newPublic = ['mcy_ai_save_owner_config_v2', 'mcy_ai_reserve_budget', 'mcy_ai_settle_budget', 'mcy_ai_get_budget_status', 'mcy_ai_set_budget_cap',
  'mcy_ai_set_provider_ack', 'mcy_ai_set_model_price', 'mcy_ai_get_priority_order', 'mcy_ai_set_priority_order', 'mcy_ai_read_free_tier_test_state'];
const services = ['public.mcy_ai_save_owner_config_v2(uuid,integer,boolean,text,text,text,numeric,integer,integer,integer)',
  'public.mcy_ai_reserve_budget(uuid,uuid,uuid,text,text,integer,text,text,text)', 'public.mcy_ai_settle_budget(uuid,uuid,boolean,integer,integer)',
  'public.mcy_ai_get_budget_status(uuid)', 'public.mcy_ai_set_budget_cap(uuid,integer,bigint,boolean,boolean)',
  'public.mcy_ai_set_provider_ack(uuid,text,text,text,text,boolean)', 'public.mcy_ai_set_model_price(uuid,text,text,bigint,bigint,text,date,integer,boolean,boolean,boolean)',
  'public.mcy_ai_get_priority_order(uuid)', 'public.mcy_ai_set_priority_order(uuid,integer,text[],jsonb)',
  'public.mcy_ai_read_free_tier_test_state(uuid,text,text)'];
const newPrivate = ['mcy_ai_model_id_ok', 'mcy_ai_fee_factor', 'mcy_ai_budget_day', 'mcy_ai_free_tier_test_expires_at', 'mcy_ai_ledger_guard', 'mcy_ai_require_actor', 'mcy_ai_require_owner',
  'mcy_ai_audit', 'mcy_ai_day_totals', 'mcy_ai_ledger_json', 'mcy_ai_priority_json', 'mcy_ai_free_tier_consent_current'];
const newTables = ['ai_provider_acknowledgements', 'ai_model_prices', 'ai_budget_settings', 'ai_priority_order', 'ai_budget_ledger'];
const kept = ['public.mcy_ai_save_owner_config(uuid,integer,boolean,text,text,numeric,integer,integer,integer)', 'public.mcy_ai_begin_request(uuid,uuid)',
  'public.mcy_ai_finish_request(uuid,uuid,text,integer,integer,text,text)', 'public.mcy_ai_get_owner_config(uuid)'];

const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
const asAdmin = async (db, fn) => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };
const day = (db, back = 0) => q(db, `select ((now() at time zone 'Asia/Ho_Chi_Minh')::date - $1::int)::text as v`, [back]);

// RPC wrappers (Edge makes the same calls with the actor taken from the verified JWT).
const saveV2 = (db, a, version, o = {}) => q(db, 'select public.mcy_ai_save_owner_config_v2($1::uuid,$2::int,$3::boolean,$4,$5,$6,$7::numeric,$8::int,$9::int,$10::int) as v',
  [a, version, o.enabled ?? true, o.provider ?? 'anthropic', o.model ?? HAIKU, o.prompt ?? PROMPT, o.temperature ?? 0.3, o.max ?? 512, o.perUser ?? 50, o.global ?? 500]);
const saveOld = (db, a, version, o = {}) => q(db, 'select public.mcy_ai_save_owner_config($1::uuid,$2::int,$3::boolean,$4,$5,$6::numeric,$7::int,$8::int,$9::int) as v',
  [a, version, o.enabled ?? true, o.model ?? ORM, o.prompt ?? PROMPT, o.temperature ?? 0.3, o.max ?? 320, o.perUser ?? 10, o.global ?? 100]);
const config = db => asAdmin(db, () => one(db, 'select * from private.ai_configurations'));
// req is the attempt id; o.turn the admitted learner turn (defaults to req: a turn whose single attempt reuses the turn id).
// o.freeAck: the Gemini free-tier test text version Edge sends (null unless a test says so).
const reserve = (db, a, req, o = {}) => q(db, 'select public.mcy_ai_reserve_budget($1::uuid,$2::uuid,$3::uuid,$4,$5,$6::int,$7,$8,$9) as v',
  [a, req, 'turn' in o ? o.turn : req, o.provider ?? 'anthropic', o.model ?? HAIKU, o.bytes ?? 3000, o.fp ?? FP, o.ack ?? ACKV, o.freeAck ?? null]);
const settle = (db, a, req, sent, input = null, output = null) => q(db, 'select public.mcy_ai_settle_budget($1::uuid,$2::uuid,$3::boolean,$4::int,$5::int) as v',
  [a, req, sent, input, output]);
const status = (db, a) => q(db, 'select public.mcy_ai_get_budget_status($1::uuid) as v', [a]);
// o.enabled / o.confirm: the cap switch and the Owner's explicit "no cap" confirmation (cap on, not confirmed unless a test says so).
const setCap = (db, a, rev, cap, o = {}) => q(db, 'select public.mcy_ai_set_budget_cap($1::uuid,$2::int,$3::bigint,$4::boolean,$5::boolean) as v',
  [a, rev, cap, 'enabled' in o ? o.enabled : true, 'confirm' in o ? o.confirm : false]);
const setAck = (db, a, provider, kind, version, fp, acknowledged = true) => q(db, 'select public.mcy_ai_set_provider_ack($1::uuid,$2,$3,$4,$5,$6::boolean) as v',
  [a, provider, kind, version, fp, acknowledged]);
// o.large / o.reverified: the Owner's explicit confirmations (false unless a test says otherwise; null only to test the refusal).
// o.free: the Gemini free-tier flag (false unless a test says otherwise).
const setPrice = (db, a, provider, model, input, output, observed, rev, url = SRC, o = {}) => q(db,
  'select public.mcy_ai_set_model_price($1::uuid,$2,$3,$4::bigint,$5::bigint,$6,$7::date,$8::int,$9::boolean,$10::boolean,$11::boolean) as v',
  [a, provider, model, input, output, url, observed, rev, 'large' in o ? o.large : false, 'reverified' in o ? o.reverified : false,
    'free' in o ? o.free : false]);
const getOrder = (db, a) => q(db, 'select public.mcy_ai_get_priority_order($1::uuid) as v', [a]);
const setOrder = (db, a, rev, providers, models) => q(db, 'select public.mcy_ai_set_priority_order($1::uuid,$2::int,$3::text[],$4::jsonb) as v',
  [a, rev, providers, JSON.stringify(models)]);
// Admission through the existing boundary: a 'started' usage row the reservation must find.
const admit = async (db, a) => { const req = randomUUID(); await db.query('select public.mcy_ai_begin_request($1::uuid,$2::uuid)', [a, req]); return req; };
const finish = (db, a, req, code) => db.query(`select public.mcy_ai_finish_request($1::uuid,$2::uuid,'',null,null,'failed',$3)`, [a, req, code]);
const ledger = (db, req) => asAdmin(db, () => one(db, `select status, fee_factor::text as fee_factor, max_output_tokens, prompt_bytes,
  input_micro_usd_per_mtok::int as in_price, output_micro_usd_per_mtok::int as out_price, reserved_micro_usd::int as reserved
  from private.ai_budget_ledger where request_id = $1`, [req]));
const audits = db => asAdmin(db, () => db.query(`select actor_id, action, object_table, outcome, metadata from private.audit_events
  where action like 'ai\\_%' order by occurred_at, created_at`).then(r => r.rows));
// Test-only clock moves on the ledger: the append-only trigger is switched off around the admin update and back on at once.
const ledgerAdmin = (db, sql, args) => asAdmin(db, async () => {
  await db.exec('alter table private.ai_budget_ledger disable trigger ai_budget_ledger_guard;');
  try { await db.query(sql, args); } finally { await db.exec('alter table private.ai_budget_ledger enable trigger ai_budget_ledger_guard;'); }
});

const aclSnapshot = db => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
) s`);
const isNew = k => { const m = /^(?:rel|fn):(?:public|private)\.([a-z0-9_]+)/.exec(k); return !!m && [...newPublic, ...newPrivate, ...newTables].includes(m[1]); };
const strip = snap => Object.fromEntries(Object.entries(snap).filter(([k]) => !isNew(k)));
const defs = db => q(db, `select jsonb_object_agg(f, md5(pg_get_functiondef(f::regprocedure))) as v from unnest($1::text[]) f`, [kept]);

async function chainDb({ extras = false } = {}) {
  const db = await newDb();
  for (const f of later) await db.exec(read(f));
  await db.exec('alter default privileges in schema public grant all on functions to anon, authenticated, service_role;');
  await db.exec('alter default privileges in schema private grant all on functions to anon, authenticated, service_role;');
  await stagingConsentAcl(db);
  if (extras) for (const f of stagingExtras) await db.exec(read(f));
  return db;
}
const notApplied = async db => {
  const r = await one(db, `select to_regclass('private.ai_budget_ledger') is null and to_regclass('private.ai_model_prices') is null
    and to_regprocedure('public.mcy_ai_reserve_budget(uuid,uuid,uuid,text,text,integer,text,text,text)') is null
    and to_regprocedure('private.mcy_ai_model_id_ok(text,text)') is null
    and not exists (select 1 from information_schema.columns where table_schema = 'private' and table_name = 'ai_configurations' and column_name = 'provider')
    and (select pg_get_constraintdef(oid) from pg_constraint where conname = 'ai_configurations_max_output_tokens_check') not like '%2048%' as v`);
  assert.equal(r.v, true, 'nothing of the candidate was created');
};
// Staging's chain: 20261009181735 first, then this draft, then the consent migration (on staging's baseline record_my_consent).
async function fixture() {
  const db = await chainDb({ extras: true });
  const before = await aclSnapshot(db);
  const defsBefore = await defs(db);
  await db.exec(read(candidate));
  const after = await aclSnapshot(db);
  const defsAfter = await defs(db);
  await db.exec(read(consentMigration));
  const confirmed = [[O, 'owner'], [T, 'teacher'], [L, 'learner.l'], [M, 'learner.m'], [X, 'other'], [E, 'ended'], [R, 'revoked'], [F, 'future'], [K, 'learner.k']];
  for (const [u, n] of confirmed) await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())`, [u, `${n}.fictional@example.test`]);
  await db.query(`insert into auth.users(id,email) values($1,'unconfirmed.fictional@example.test')`, [N]);
  await db.query(`insert into auth.users(id,email,email_confirmed_at,banned_until) values($1,'banned.fictional@example.test',now(),now()+interval '30 days')`, [B]);
  await db.query(`insert into auth.users(id,email,email_confirmed_at,deleted_at) values($1,'deleted.fictional@example.test',now(),now())`, [D]);
  for (const u of [O, N, B, D]) await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture')`, [u]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'teacher','global','Fictional fixture')`, [T]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason,starts_at,ends_at) values($1,'owner','global','Fictional fixture',now()-interval '3 days',now()-interval '1 day')`, [E]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason,status,revoked_at) values($1,'owner','global','Fictional fixture','revoked',now())`, [R]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason,starts_at) values($1,'owner','global','Fictional fixture',now()+interval '1 day')`, [F]);
  for (const u of [O, T, L, M, X, K]) {
    for (const [purpose, version] of [['terms', 'terms-review-0.1'], ['privacy', 'privacy-review-0.1'], ['ai_processing', 'ai-processing-review-1.0']]) {
      await db.query(`insert into private.consent_events(user_id,purpose,action,policy_version,source,occurred_at) values($1,$2,'granted',$3,'settings',clock_timestamp())`, [u, purpose, version]);
    }
  }
  // Learner L agreed to the Gemini free-tier test (AI6); M and the others did not.
  await freeConsent(db, L, 'granted');
  await db.exec('set role service_role;');
  return { db, before, after, defsBefore, defsAfter };
}
// One learner consent event for the free-tier test, written as admin (the learner write boundary is rehearsed in
// tests/ai-free-tier-consent-rehearsal.cjs). Callable from the service role: switches to admin and back.
const freeConsent = async (db, u, action, version = FREE_CONSENT) => {
  const admin = (await one(db, 'select current_user::text as v')).v !== 'service_role';
  const write = () => db.query(`insert into private.consent_events(user_id,purpose,action,policy_version,source,occurred_at)
    values($1,'ai_free_tier_test',$2,$3,'settings',clock_timestamp())`, [u, action, version]);
  return admin ? write() : asAdmin(db, write);
};
// Owner turns AI on with the fictional Haiku-like model, acknowledges the provider for key FP and records today's price.
async function ready(db, o = {}) {
  const version = (await config(db)).version_no;
  const cfg = await saveV2(db, O, version, o);
  await setAck(db, O, cfg.provider, 'privacy', ACKV, FP);
  await setPrice(db, O, cfg.provider, cfg.model_id, IN, OUT, await day(db), 0);
  return cfg;
}

test('the draft adds five locked tables and nine service-only definer RPCs, changes nothing else, and keeps the old functions byte for byte', async () => {
  const { db, before, after, defsBefore, defsAfter } = await fixture();
  try {
    assert.deepEqual(strip(after), strip(before), 'existing tables, functions and policies keep their ACL, definer flag and search_path');
    assert.deepEqual(defsAfter, defsBefore, 'the old save, begin, finish and read RPCs are not touched');
    assert.equal(defsAfter[kept[0]], '5ad67fe52caf79bd07c51caa0c30db92', 'old save is still the 20261007174155 definition');
    await db.exec('reset role;');
    for (const t of newTables) {
      const r = await one(db, `select c.relrowsecurity as rls from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'private' and c.relname = $1`, [t]);
      assert.equal(r.rls, true, `${t} RLS`);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        for (const p of ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) {
          assert.equal((await one(db, 'select has_table_privilege($1,$2,$3) as v', [role, `private.${t}`, p])).v, false, `${t} ${role} ${p}`);
        }
        for (const p of ['SELECT', 'INSERT', 'UPDATE', 'REFERENCES']) {
          assert.equal((await one(db, 'select has_any_column_privilege($1,$2,$3) as v', [role, `private.${t}`, p])).v, false, `${t} ${role} column ${p}`);
        }
      }
      assert.equal((await one(db, `select exists(select 1 from pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a where c.oid = $1::regclass and a.grantee = 0) as v`, [`private.${t}`])).v, false, `${t} PUBLIC`);
    }
    assert.equal((await one(db, `select count(*)::int as v from pg_policies where schemaname = 'private' and tablename = any($1)`, [newTables])).v, 0, 'no policy: RLS denies all');
    assert.equal((await one(db, `select count(*)::int as v from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = any($1)`, [newPublic])).v,
      services.length, 'one signature per new RPC');
    for (const fn of services) {
      const f = await one(db, `select p.prosecdef as d, array_to_string(p.proconfig,',') as c from pg_proc p where p.oid = $1::regprocedure`, [fn]);
      assert.deepEqual([f.d, f.c], [true, 'search_path=""'], fn);
      for (const [role, want] of [['public', false], ['anon', false], ['authenticated', false], ['service_role', true]]) {
        const r = role === 'public' ? await one(db, `select exists(select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = $1::regprocedure and a.grantee = 0 and a.privilege_type = 'EXECUTE') as v`, [fn])
          : await one(db, `select has_function_privilege($1,$2,'EXECUTE') as v`, [role, fn]);
        assert.equal(r.v, want, `${fn} ${role}`);
      }
    }
    const helpers = await db.query(`select p.oid::regprocedure::text as f, p.prosecdef as d, array_to_string(p.proconfig,',') as c from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'private' and p.proname = any($1)`, [newPrivate]);
    assert.equal(helpers.rows.length, newPrivate.length);
    for (const { f, d, c } of helpers.rows) {
      assert.deepEqual([d, c], [false, 'search_path=""'], f);
      for (const role of ['public', 'anon', 'authenticated', 'service_role']) {
        const r = role === 'public' ? await one(db, `select exists(select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = $1::regprocedure and a.grantee = 0) as v`, [f])
          : await one(db, `select has_function_privilege($1,$2,'EXECUTE') as v`, [role, f]);
        assert.equal(r.v, false, `${f} ${role}`);
      }
    }
    // Defaults: OpenRouter, 320 tokens kept, US$1.00 cap, OpenRouter-only order, nothing acknowledged or priced.
    const c = await one(db, 'select provider, max_output_tokens as m, enabled from private.ai_configurations');
    assert.deepEqual([c.provider, c.m, c.enabled], ['openrouter', 320, false]);
    const s = await one(db, 'select daily_cap_micro_usd::text as cap, cap_enabled, revision from private.ai_budget_settings');
    assert.deepEqual([s.cap, s.cap_enabled, s.revision], ['1000000', true, 1], 'Owner default 5/12: US$1.00 per Vietnam day, cap on');
    const o = await one(db, 'select providers, models, revision from private.ai_priority_order');
    assert.deepEqual([o.providers, o.models, o.revision], [['openrouter'], [], 1]);
    for (const t of ['ai_provider_acknowledgements', 'ai_model_prices', 'ai_budget_ledger']) assert.equal((await one(db, `select count(*)::int as v from private.${t}`)).v, 0, t);
    assert.equal((await one(db, `select pg_get_constraintdef(oid) as v from pg_constraint where conname = 'ai_configurations_max_output_tokens_check'`)).v,
      'CHECK (((max_output_tokens >= 64) AND (max_output_tokens <= 2048)))');
    // Browser roles are refused by Postgres before any code runs.
    await db.exec('set role authenticated;');
    await refused(() => status(db, O), '42501');
    await refused(() => reserve(db, L, randomUUID()), '42501');
    await db.exec('set role anon;');
    await refused(() => getOrder(db, L), '42501');
    await refused(() => setCap(db, O, 1, 0), '42501');
    // The service role cannot touch the tables or helpers directly, and that is the object revokes, not a missing schema USAGE:
    // give it USAGE on private for this check, then each object still refuses with "permission denied for table/function".
    await db.exec('reset role;');
    const hadUsage = (await one(db, `select has_schema_privilege('service_role', 'private', 'USAGE') as v`)).v;
    if (!hadUsage) await db.exec('grant usage on schema private to service_role;');
    await db.exec('set role service_role;');
    const objectDenied = kind => e => e.code === '42501' && new RegExp(`permission denied for ${kind}`).test(e.message);
    for (const t of newTables) await assert.rejects(db.query(`select * from private.${t}`), objectDenied('table'), t);
    await assert.rejects(db.query('truncate private.ai_budget_ledger'), objectDenied('table'));
    await assert.rejects(db.query(`insert into private.ai_budget_settings (singleton) values (false)`), objectDenied('table'));
    await assert.rejects(db.query('select private.mcy_ai_budget_day(now())'), objectDenied('function'));
    await assert.rejects(db.query(`select private.mcy_ai_require_owner('${O}'::uuid)`), objectDenied('function'));
    await db.exec('reset role;');
    if (!hadUsage) await db.exec('revoke usage on schema private from service_role;');
    await db.exec('set role service_role;');
  } finally { await db.close(); }
});

test('drift guard: a changed old save, admission lock (text, count or position), output bound or a missing column the draft reads stops it before it creates anything; a second run is refused', async () => {
  const cases = [
    ['old save', `do $x$ begin execute replace(pg_get_functiondef('public.mcy_ai_save_owner_config(uuid,integer,boolean,text,text,numeric,integer,integer,integer)'::regprocedure),
      'Choose a supported model', 'Choose another model'); end $x$;`, /drift in public\.mcy_ai_save_owner_config/],
    ['admission lock', `do $x$ begin execute replace(pg_get_functiondef('public.mcy_ai_begin_request(uuid,uuid)'::regprocedure),
      'hashtextextended(''mcy-ai-global'', 0)', 'hashtextextended(''mcy-ai-other'', 0)'); end $x$;`, /drift in public\.mcy_ai_begin_request/],
    ['admission lock twice', `do $x$ begin execute replace(pg_get_functiondef('public.mcy_ai_begin_request(uuid,uuid)'::regprocedure),
      'perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_actor_id::text, 0));',
      'perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(''mcy-ai-global'', 0));'); end $x$;`, /drift in public\.mcy_ai_begin_request/],
    // Same lock text once, but taken after the admitted row is inserted: the reservation could see a row written without the lock.
    ['admission lock after the insert', `do $x$ begin execute replace(replace(pg_get_functiondef('public.mcy_ai_begin_request(uuid,uuid)'::regprocedure),
      'perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(''mcy-ai-global'', 0));', ''),
      'return pg_catalog.to_jsonb(v_config) - ''singleton'';',
      'perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(''mcy-ai-global'', 0)); return pg_catalog.to_jsonb(v_config) - ''singleton'';'); end $x$;`,
      /drift in public\.mcy_ai_begin_request/,
      // The change really moved the single lock after the insert (so the refusal is about position, not count).
      `select (length(d) - length(replace(d, 'hashtextextended(''mcy-ai-global'', 0)', ''))) / length('hashtextextended(''mcy-ai-global'', 0)') = 1
         and strpos(d, 'hashtextextended(''mcy-ai-global'', 0)') > strpos(lower(d), 'insert into') as v
       from pg_get_functiondef('public.mcy_ai_begin_request(uuid,uuid)'::regprocedure) d`],
    ['usage error_code renamed', 'alter table private.ai_usage_events rename column error_code to error_kind;', /prerequisite columns are missing: ai_usage_events\.error_code/],
    ['usage created_at renamed', 'alter table private.ai_usage_events rename column created_at to made_at;', /prerequisite columns are missing: ai_usage_events\.created_at/],
    ['role ends_at renamed', 'alter table private.role_assignments rename column ends_at to finished_at;', /prerequisite columns are missing: role_assignments\.ends_at/],
    ['role scope_type renamed', 'alter table private.role_assignments rename column scope_type to scope_kind;', /prerequisite columns are missing: role_assignments\.scope_type/],
    ['audit metadata renamed', 'alter table private.audit_events rename column metadata to details;', /prerequisite columns are missing: audit_events\.metadata/],
    ['consent policy_version renamed', 'alter table private.consent_events rename column policy_version to text_version;', /prerequisite columns are missing: consent_events\.policy_version/],
    ['output bound', `alter table private.ai_configurations drop constraint ai_configurations_max_output_tokens_check;
      alter table private.ai_configurations add constraint ai_configurations_max_output_tokens_check check (max_output_tokens between 64 and 1024);`, /drift in ai_configurations_max_output_tokens_check/],
    ['auth.users without deleted_at', 'alter table auth.users drop column deleted_at;', /auth\.users lacks/],
    ['two configuration rows', `alter table private.ai_configurations drop constraint ai_configurations_pkey;
      insert into private.ai_configurations (singleton, system_prompt) values (true, '${PROMPT}');`, /exactly one AI configuration row/],
  ];
  for (const [name, change, message, check] of cases) {
    const db = await chainDb();
    try {
      await db.exec(change);
      if (check) assert.equal((await one(db, check)).v, true, `${name}: the fixture change took effect`);
      await assert.rejects(db.exec(read(candidate)), message, name);
      await notApplied(db);
    } finally { await db.close(); }
  }
  const db = await chainDb();
  try {
    await db.exec(read(candidate));
    await assert.rejects(db.exec(read(candidate)), /already applied/);
  } finally { await db.close(); }
});

test('the draft also applies after 20261009181735 (the AI chain on staging), and the AI read RPC keeps working', async () => {
  const db = await chainDb({ extras: true });
  try {
    const before = await aclSnapshot(db);
    await db.exec(read(candidate));
    assert.deepEqual(strip(await aclSnapshot(db)), strip(before));
    await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'reader.fictional@example.test',now())`, [L]);
    const r = await q(db, 'select public.mcy_ai_read_admission_state($1::uuid) as v', [L]);
    assert.equal(r.enabled, false);
  } finally { await db.close(); }
});

test('configuration: the old save is unchanged (512 cap, provider left alone); v2 adds the provider, its model shape and the 64-2048 bound', async () => {
  const { db } = await fixture();
  try {
    const v1 = (await config(db)).version_no;
    await refused(() => saveOld(db, O, v1, { max: 1024 }), '22023');
    const old = await saveOld(db, O, v1, { max: 512 });
    assert.deepEqual([old.provider, old.model_id, old.max_output_tokens, old.version_no], ['openrouter', ORM, 512, v1 + 1]);
    await refused(() => saveOld(db, O, v1, {}), 'PT409');
    // v2 bounds and shapes.
    for (const max of [63, 2049]) await refused(() => saveV2(db, O, v1 + 1, { max }), '22023', 'invalid_limits');
    await refused(() => saveV2(db, O, v1 + 1, { provider: 'anthropic', model: ORM }), '22023', 'invalid_model');
    await refused(() => saveV2(db, O, v1 + 1, { provider: 'gemini', model: HAIKU }), '22023', 'invalid_model');
    await refused(() => saveV2(db, O, v1 + 1, { provider: 'openai', model: 'gpt-fixture' }), '22023', 'invalid_request');
    await refused(() => saveV2(db, O, v1 + 1, { prompt: 'short' }), '22023', 'invalid_system_prompt');
    await refused(() => saveV2(db, O, v1 + 1, { temperature: 0.71 }), '22023', 'invalid_limits');
    await refused(() => saveV2(db, O, v1, {}), 'PT409', 'ai_config_changed');
    const big = await saveV2(db, O, v1 + 1, { max: 2048 });
    assert.deepEqual([big.provider, big.model_id, big.max_output_tokens, big.version_no, 'singleton' in big], ['anthropic', HAIKU, 2048, v1 + 2, false]);
    const off = await saveV2(db, O, v1 + 2, { enabled: false, provider: 'gemini', model: '' });
    assert.deepEqual([off.enabled, off.provider, off.model_id], [false, 'gemini', '']);
    const gem = await saveV2(db, O, v1 + 3, { provider: 'gemini', model: GEM, max: 64 });
    assert.deepEqual([gem.provider, gem.model_id, gem.max_output_tokens], ['gemini', GEM, 64]);
    // The old save cannot put an OpenRouter-shaped id under a direct provider: the table check refuses it (fail closed).
    await refused(() => saveOld(db, O, v1 + 4, { model: ORM }), '23514');
    // The old save above 512 still refuses even though the table now allows 2048; the Owner reads the new config through the old read RPC.
    const read1 = await q(db, 'select public.mcy_ai_get_owner_config($1::uuid) as v', [O]);
    assert.deepEqual([read1.provider, read1.model_id, read1.version_no], ['gemini', GEM, v1 + 4]);
    const rows = (await audits(db)).filter(r => r.action === 'ai_config.updated');
    assert.equal(rows.length, 4);
    assert.deepEqual(rows.slice(1).map(r => r.metadata.provider), ['anthropic', 'gemini', 'gemini'], 'v2 audit names the provider');
    assert.equal(rows[0].metadata.provider, undefined, 'the old save audit is unchanged');
  } finally { await db.close(); }
});

test('only an Owner in force runs Owner actions: teacher, learner, other account, ended / revoked / future roles, unconfirmed, banned, deleted and unknown ids are refused', async () => {
  const { db } = await fixture();
  try {
    const v = (await config(db)).version_no;
    const owners = [
      ['save', a => saveV2(db, a, v)], ['status', a => status(db, a)], ['cap', a => setCap(db, a, 1, 5)],
      ['ack', a => setAck(db, a, 'anthropic', 'privacy', ACKV, FP)], ['price', async a => setPrice(db, a, 'anthropic', HAIKU, IN, OUT, await day(db), 0)],
      ['order', a => setOrder(db, a, 1, ['openrouter'], [])]];
    for (const [name, call] of owners) {
      for (const a of [T, L, X, E, R, F]) await refused(() => call(a), '42501', 'owner_required').catch(e => { throw new Error(`${name} ${a}: ${e.message}`); });
      for (const a of [N, B, D]) await refused(() => call(a), '42501', 'account_blocked').catch(e => { throw new Error(`${name} ${a}: ${e.message}`); });
      for (const a of [Z, null]) await refused(() => call(a), '42501', 'actor_required').catch(e => { throw new Error(`${name} ${a}: ${e.message}`); });
    }
    assert.equal((await audits(db)).length, 0, 'a refused call writes nothing');
    // The priority order is read by Edge for the request it serves: any confirmed account, never an unknown or blocked one.
    for (const a of [O, T, L, X, E]) assert.deepEqual((await getOrder(db, a)).providers, ['openrouter']);
    for (const a of [N, B, D]) await refused(() => getOrder(db, a), '42501', 'account_blocked');
    await refused(() => getOrder(db, Z), '42501', 'actor_required');
    // Reservation: the actor is checked before anything is read.
    await refused(() => reserve(db, Z, randomUUID()), '42501', 'actor_required');
    await refused(() => reserve(db, N, randomUUID()), '42501', 'account_blocked');
    await refused(() => reserve(db, B, randomUUID()), '42501', 'account_blocked');
    // A ban that ended counts as not banned.
    await asAdmin(db, () => db.query(`update auth.users set banned_until = now() - interval '1 minute' where id = $1`, [B]));
    assert.equal((await status(db, B)).daily_cap_micro_usd, 1000000);
  } finally { await db.close(); }
});

test('reserve and settle: the plan example reserves 908; exactly at the cap is allowed, one micro-USD over is PT429; holds add up; OpenRouter carries its 5.5% fee', async () => {
  const { db } = await fixture();
  try {
    await ready(db);
    const r1 = await admit(db, L);
    await setCap(db, O, 1, 907);
    await refused(() => reserve(db, L, r1), 'PT429', 'ai_budget_exhausted');
    assert.equal(await ledger(db, r1), undefined, 'a refused reservation leaves no row');
    await setCap(db, O, 2, 908);
    const a = await reserve(db, L, r1);
    assert.deepEqual([a.reserved_micro_usd, a.status, a.repeat, a.max_output_tokens, a.provider], [908, 'reserved', false, 512, 'anthropic']);
    assert.equal(a.budget_day, await day(db));
    const row = await ledger(db, r1);
    assert.deepEqual([row.in_price, row.out_price, row.fee_factor, row.prompt_bytes, row.reserved], [IN, OUT, '1.0000', 3000, 908], 'price locked at reservation');
    const r2 = await admit(db, M);
    await refused(() => reserve(db, M, r2), 'PT429', 'ai_budget_exhausted');
    let s = await status(db, O);
    assert.deepEqual([s.spent_micro_usd, s.held_micro_usd, s.remaining_micro_usd, s.held_count, s.warning], [0, 908, 0, 1, true]);
    // Real usage 600 in / 150 out: (600 x 100,000 + 150 x 500,000) / 1e6 = 135.
    const done = await settle(db, L, r1, true, 600, 150);
    assert.deepEqual([done.status, done.settled_micro_usd, done.usage_missing, done.repeat], ['settled', 135, false, false]);
    s = await status(db, O);
    assert.deepEqual([s.spent_micro_usd, s.held_micro_usd, s.remaining_micro_usd, s.settled_count], [135, 0, 773, 1]);
    await refused(() => reserve(db, M, r2), 'PT429', 'ai_budget_exhausted');
    await setCap(db, O, 3, 135 + 908);
    assert.equal((await reserve(db, M, r2)).reserved_micro_usd, 908, 'spent + held + new = cap exactly');
    const r3 = await admit(db, L);
    await refused(() => reserve(db, L, r3, { bytes: 1 }), 'PT429', 'ai_budget_exhausted');
    // Holds add up: two open reservations count together.
    await setCap(db, O, 4, 135 + 908 + 908);
    await reserve(db, L, r3);
    const r4 = await admit(db, L);
    await refused(() => reserve(db, L, r4), 'PT429', 'ai_budget_exhausted');
    s = await status(db, O);
    assert.deepEqual([s.spent_micro_usd, s.held_micro_usd, s.held_count, s.remaining_micro_usd], [135, 1816, 2, 0]);
    // A cap of 0 stops every new reservation.
    await setCap(db, O, 5, 0);
    await refused(() => reserve(db, L, r4, { bytes: 1 }), 'PT429', 'ai_budget_exhausted');
    // OpenRouter: list price x 1.055. Worst case 756 x 1.055 x 1.2 = 957.1 -> 958; real 135 x 1.055 = 142.4 -> 143.
    await setCap(db, O, 6, 1000000);
    await ready(db, { provider: 'openrouter', model: ORM });
    const r5 = await admit(db, L);
    const orr = await reserve(db, L, r5, { provider: 'openrouter', model: ORM });
    assert.equal(orr.reserved_micro_usd, 958);
    assert.equal((await ledger(db, r5)).fee_factor, '1.0550');
    assert.equal((await settle(db, L, r5, true, 600, 150)).settled_micro_usd, 143);
    // The configured max_output_tokens is used, not a client value: 2048 tokens raises the worst case.
    await saveV2(db, O, (await config(db)).version_no, { provider: 'openrouter', model: ORM, max: 2048 });
    const r6 = await admit(db, L);
    // (5,000 x 100,000 + 2,048 x 500,000) / 1e6 = 1,524 x 1.055 x 1.2 = 1,929.4 -> 1,930.
    assert.deepEqual([(await reserve(db, L, r6, { provider: 'openrouter', model: ORM })).reserved_micro_usd, (await ledger(db, r6)).max_output_tokens], [1930, 2048]);
    const caps = (await audits(db)).filter(r => r.action === 'ai_budget.cap_updated');
    assert.deepEqual(caps.map(r => [r.metadata.old_daily_cap_micro_usd, r.metadata.daily_cap_micro_usd, r.metadata.revision]),
      [[1000000, 907, 2], [907, 908, 3], [908, 1043, 4], [1043, 1951, 5], [1951, 0, 6], [0, 1000000, 7]]);
    assert.ok(caps.every(r => r.actor_id === O && r.outcome === 'success'));
  } finally { await db.close(); }
});

test('no cap (Owner 5/12 follow-up): off needs an explicit confirmation, is audited, keeps the amount; reservations still ledger, price and acknowledgement still gate; re-enabling restores the cap; no coded maximum', async () => {
  const { db } = await fixture();
  try {
    await ready(db);
    assert.deepEqual(await setCap(db, O, 1, 908).then(c => [c.daily_cap_micro_usd, c.cap_enabled, c.revision]), [908, true, 2]);
    const r1 = await admit(db, L);
    await reserve(db, L, r1);
    const r2 = await admit(db, M);
    await refused(() => reserve(db, M, r2), 'PT429', 'ai_budget_exhausted');
    // Off without the confirmation: PT409 with a stable message, nothing changes, nothing is audited.
    const auditsBefore = (await audits(db)).length;
    await refused(() => setCap(db, O, 2, 908, { enabled: false }), 'PT409', 'ai_no_cap_unconfirmed');
    await refused(() => setCap(db, O, 2, 908, { enabled: false, confirm: null }), '22023', 'invalid_request');
    await refused(() => setCap(db, O, 2, 908, { enabled: null, confirm: true }), '22023', 'invalid_request');
    let s = await status(db, O);
    assert.deepEqual([s.cap_enabled, s.cap_revision, s.daily_cap_micro_usd], [true, 2, 908]);
    assert.equal((await audits(db)).length, auditsBefore, 'a refused switch writes nothing');
    // Off with the confirmation; the amount is kept.
    const off = await setCap(db, O, 2, 908, { enabled: false, confirm: true });
    assert.deepEqual([off.daily_cap_micro_usd, off.cap_enabled, off.revision], [908, false, 3]);
    // The cap comparison is skipped, nothing else: the hold is a ledger row at the worst case, and it settles normally.
    const held = await reserve(db, M, r2);
    assert.deepEqual([held.reserved_micro_usd, held.status, held.repeat], [908, 'reserved', false]);
    assert.deepEqual([(await ledger(db, r2)).status, (await ledger(db, r2)).reserved], ['reserved', 908]);
    s = await status(db, O);
    assert.deepEqual([s.cap_enabled, s.daily_cap_micro_usd, s.spent_micro_usd, s.held_micro_usd, s.held_count, s.remaining_micro_usd, s.warning],
      [false, 908, 0, 1816, 2, null, false], 'no cap: spent and held reported, nothing remaining, no 80% line');
    assert.equal((await settle(db, M, r2, true, 600, 150)).settled_micro_usd, 135);
    assert.equal((await settle(db, L, r1, true, null, null)).settled_micro_usd, 908, 'missing usage still costs the worst case');
    // Acknowledgement and price staleness still refuse with no cap.
    const r3 = await admit(db, L);
    await refused(() => reserve(db, L, r3, { fp: FP2 }), 'PT412', 'ai_provider_not_acknowledged');
    await setPrice(db, O, 'anthropic', HAIKU, IN, OUT, await day(db, 31), 1);
    await refused(() => reserve(db, L, r3), 'PT412', 'ai_price_stale');
    await setPrice(db, O, 'anthropic', HAIKU, IN, OUT, await day(db), 2, SRC, { reverified: true });
    assert.equal(await ledger(db, r3), undefined, 'a refused reservation leaves no row');
    // Changing the stored amount while the cap stays off needs no confirmation (nothing is being switched off).
    assert.deepEqual(await setCap(db, O, 3, 500, { enabled: false }).then(c => [c.daily_cap_micro_usd, c.cap_enabled, c.revision]), [500, false, 4]);
    // Re-enabling: the stored amount applies again at once, to what was spent while there was no cap.
    assert.deepEqual(await setCap(db, O, 4, 500).then(c => [c.daily_cap_micro_usd, c.cap_enabled]), [500, true]);
    await refused(() => reserve(db, L, r3), 'PT429', 'ai_budget_exhausted');
    s = await status(db, O);
    assert.deepEqual([s.cap_enabled, s.spent_micro_usd, s.remaining_micro_usd, s.warning], [true, 1043, 0, true]);
    // No coded maximum: the largest bigint is accepted (the amount is the Owner's).
    assert.equal((await setCap(db, O, 5, '9223372036854775807')).daily_cap_micro_usd, 9223372036854775807);
    assert.equal((await reserve(db, L, r3)).reserved_micro_usd, 908);
    const caps = (await audits(db)).filter(r => r.action === 'ai_budget.cap_updated');
    assert.deepEqual(caps.map(r => [r.metadata.revision, r.metadata.old_cap_enabled, r.metadata.cap_enabled, r.metadata.confirmed_no_cap,
      r.metadata.old_daily_cap_micro_usd, r.metadata.daily_cap_micro_usd]),
      [[2, true, true, false, 1000000, 908], [3, true, false, true, 908, 908], [4, false, false, false, 908, 500], [5, false, true, false, 500, 500],
        [6, true, true, false, 500, 9223372036854775807]]);
    assert.ok(caps.every(r => r.actor_id === O && r.outcome === 'success'));
  } finally { await db.close(); }
});

test('an absurd price never overflows (R3 review): the worst case is clamped to the largest bigint; the cap refuses it, no cap holds it, status still reads', async () => {
  const { db } = await fixture();
  const MAX = '9223372036854775807';
  // The largest prompt the RPC accepts: at the largest price, (1 002 000 + 512) tokens x price x 1.2 / 1e6 is above the bigint range.
  const BIG = { bytes: 1000000 };
  const reservedText = req => asAdmin(db, () => one(db, 'select reserved_micro_usd::text as v from private.ai_budget_ledger where request_id = $1', [req]));
  try {
    await ready(db);
    await setPrice(db, O, 'anthropic', HAIKU, MAX, MAX, await day(db), 1, SRC, { large: true });
    const r1 = await admit(db, L), r2 = await admit(db, M);
    // Cap on (default US$1): refused as exhausted, not a 22003 numeric overflow.
    await refused(() => reserve(db, L, r1, BIG), 'PT429', 'ai_budget_exhausted');
    // No cap: held at the clamped worst case, twice; the day totals and the status read stay in range.
    await setCap(db, O, 1, 1000000, { enabled: false, confirm: true });
    await reserve(db, L, r1, BIG);
    await reserve(db, M, r2, BIG);
    assert.equal((await reservedText(r1)).v, MAX);
    assert.equal((await reservedText(r2)).v, MAX);
    let s = await status(db, O);
    assert.deepEqual([s.held_count, s.held_micro_usd, s.spent_micro_usd, s.remaining_micro_usd], [2, 9223372036854775807, 0, null]);
    assert.equal((await settle(db, L, r1, true, null, null)).settled_micro_usd, 9223372036854775807);
    s = await status(db, O);
    assert.deepEqual([s.spent_micro_usd, s.held_micro_usd], [9223372036854775807, 9223372036854775807]);
    // Cap back on: everything is refused for the rest of the day.
    await setCap(db, O, 2, 1000000);
    const r3 = await admit(db, L);
    await refused(() => reserve(db, L, r3, BIG), 'PT429', 'ai_budget_exhausted');
  } finally { await db.close(); }
});

test('the budget day starts at 00:00 Vietnam time: yesterday\'s spending does not count today', async () => {
  const { db } = await fixture();
  try {
    await asAdmin(db, async () => {
      assert.equal((await one(db, `select private.mcy_ai_budget_day('2026-12-04T16:59:59Z')::text as v`)).v, '2026-12-04');
      assert.equal((await one(db, `select private.mcy_ai_budget_day('2026-12-04T17:00:00Z')::text as v`)).v, '2026-12-05');
      assert.equal((await one(db, `select private.mcy_ai_budget_day('2026-12-31T23:30:00+07:00')::text as v`)).v, '2026-12-31');
    });
    await ready(db);
    await setCap(db, O, 1, 908);
    const r1 = await admit(db, L);
    await reserve(db, L, r1);
    await settle(db, L, r1, true, null, null);
    const r2 = await admit(db, L);
    await refused(() => reserve(db, L, r2), 'PT429', 'ai_budget_exhausted');
    await ledgerAdmin(db, `update private.ai_budget_ledger set budget_day = budget_day - 1`);
    const s = await status(db, O);
    assert.deepEqual([s.spent_micro_usd, s.remaining_micro_usd, s.timezone], [0, 908, 'Asia/Ho_Chi_Minh']);
    assert.equal((await reserve(db, L, r2)).reserved_micro_usd, 908, 'a new Vietnam day has the full cap');
  } finally { await db.close(); }
});

test('settlement: missing usage keeps the worst case; a call that never left is released; repeats are idempotent; a closed request cannot be reserved again; a hold older than 5 minutes is spent and final', async () => {
  const { db } = await fixture();
  try {
    await ready(db);
    // Missing usage (either count) = worst case.
    const r1 = await admit(db, L);
    await reserve(db, L, r1);
    const miss = await settle(db, L, r1, true, 600, null);
    assert.deepEqual([miss.status, miss.settled_micro_usd, miss.usage_missing], ['settled', 908, true]);
    assert.equal((await settle(db, L, r1, true, 600, null)).repeat, true);
    await refused(() => settle(db, L, r1, true, 600, 150), 'PT409', 'already_settled');
    await refused(() => settle(db, L, r1, false), 'PT409', 'already_settled');
    // Idempotent settle with real usage; different numbers later are a conflict, not a second charge.
    const r2 = await admit(db, L);
    await reserve(db, L, r2);
    const s1 = await settle(db, L, r2, true, 600, 150);
    const s2 = await settle(db, L, r2, true, 600, 150);
    assert.deepEqual([s1.settled_micro_usd, s1.repeat, s2.settled_micro_usd, s2.repeat], [135, false, 135, true]);
    await refused(() => settle(db, L, r2, true, 601, 150), 'PT409', 'already_settled');
    // Release: costs nothing, repeat is idempotent, cannot be settled afterwards.
    const r3 = await admit(db, L);
    await reserve(db, L, r3);
    const rel = await settle(db, L, r3, false);
    assert.deepEqual([rel.status, rel.settled_micro_usd], ['released', 0]);
    assert.equal((await settle(db, L, r3, false)).repeat, true);
    await refused(() => settle(db, L, r3, true, 1, 1), 'PT409', 'already_settled');
    // A closed request cannot be reserved again: a repeat after settle (usage known or missing) or after release would let a
    // provider call go out with nothing held.
    await refused(() => reserve(db, L, r1), 'PT409', 'request_closed');
    await refused(() => reserve(db, L, r2), 'PT409', 'request_closed');
    await refused(() => reserve(db, L, r3), 'PT409', 'request_closed');
    // Reservation repeats: same request, same model = the stored row, no second hold; anything else is a conflict.
    const r4 = await admit(db, L);
    const first = await reserve(db, L, r4);
    const again = await reserve(db, L, r4, { bytes: 9000 });
    assert.deepEqual([again.repeat, again.reserved_micro_usd], [true, first.reserved_micro_usd]);
    await refused(() => reserve(db, L, r4, { provider: 'openrouter', model: ORM }), 'PT409', 'request_conflict');
    await refused(() => reserve(db, M, r4), 'PT409', 'request_conflict');
    // Only the reserving actor settles.
    await refused(() => settle(db, M, r4, true, 1, 1), '22023', 'reservation_not_found');
    await refused(() => settle(db, L, randomUUID(), true, 1, 1), '22023', 'reservation_not_found');
    // Malformed settlement.
    await refused(() => settle(db, L, r4, false, 1, null), '22023', 'invalid_request');
    await refused(() => settle(db, L, r4, true, -1, 1), '22023', 'invalid_request');
    await refused(() => settle(db, L, r4, true, 1, 1000001), '22023', 'invalid_request');
    await refused(() => settle(db, L, r4, null), '22023', 'invalid_request');
    // A hold not settled within 5 minutes counts as spent and is final.
    let s = await status(db, O);
    assert.deepEqual([s.spent_micro_usd, s.held_micro_usd, s.expired_hold_count], [908 + 135, 908, 0]);
    await ledgerAdmin(db, `update private.ai_budget_ledger set reserved_at = now() - interval '6 minutes' where request_id = $1`, [r4]);
    s = await status(db, O);
    assert.deepEqual([s.spent_micro_usd, s.held_micro_usd, s.held_count, s.expired_hold_count], [908 + 135 + 908, 0, 0, 1]);
    await refused(() => settle(db, L, r4, true, 1, 1), 'PT409', 'reservation_expired');
    await refused(() => settle(db, L, r4, false), 'PT409', 'reservation_expired');
    await refused(() => reserve(db, L, r4), 'PT409', 'request_closed');
    assert.equal((await ledger(db, r4)).status, 'reserved', 'the expired hold stays at its worst case');
    assert.equal((await status(db, O)).spent_micro_usd, 908 + 135 + 908, 'refused repeats hold nothing new');
  } finally { await db.close(); }
});

test('failover attempts (Owner 5/12 rules): each attempt is its own ledger row tied to the admitted turn; one open hold per turn; at most 4 attempts; admission is checked on the turn', async () => {
  const { db } = await fixture();
  try {
    await ready(db);
    // A second gateway the turn may fail over to: OpenRouter model B in the Owner's order, acknowledged and priced.
    await setOrder(db, O, 1, ['anthropic', 'openrouter'], [{ provider: 'openrouter', model_id: ORM2 }]);
    await setAck(db, O, 'openrouter', 'privacy', ACKV, FP);
    await setPrice(db, O, 'openrouter', ORM2, IN, OUT, await day(db), 0);
    const t = await admit(db, L);
    const [a1, a2, a3, a4, a5] = [1, 2, 3, 4, 5].map(() => randomUUID());
    await refused(() => reserve(db, L, a1, { turn: null }), '22023', 'invalid_request');
    // Admission is the turn's: an attempt id is never admitted on its own; another learner's or a finished turn is refused.
    await refused(() => reserve(db, L, a1, { turn: randomUUID() }), '55000', 'request_not_admitted');
    const forM = await admit(db, M);
    await refused(() => reserve(db, L, a1, { turn: forM }), '55000', 'request_not_admitted');
    const h1 = await reserve(db, L, a1, { turn: t });
    assert.deepEqual([h1.request_id, h1.turn_request_id, h1.status, h1.repeat, h1.reserved_micro_usd], [a1, t, 'reserved', false, 908]);
    // Sequential: while attempt 1 holds money, attempt 2 of the same turn is refused (nothing written).
    await refused(() => reserve(db, L, a2, { turn: t, provider: 'openrouter', model: ORM2 }), 'PT409', 'attempt_open');
    // A repeat of attempt 1 is the stored hold; the same attempt id under another turn is a conflict.
    assert.equal((await reserve(db, L, a1, { turn: t })).repeat, true);
    const otherTurn = await admit(db, L);
    await refused(() => reserve(db, L, a1, { turn: otherTurn }), 'PT409', 'request_conflict');
    // Attempt 1 failed after the call left (no usage): settled at the worst case. Attempt 2 (another gateway) may now hold.
    assert.equal((await settle(db, L, a1, true)).settled_micro_usd, 908);
    const h2 = await reserve(db, L, a2, { turn: t, provider: 'openrouter', model: ORM2 });
    assert.deepEqual([h2.turn_request_id, h2.provider, h2.status], [t, 'openrouter', 'reserved']);
    // Attempt 2 never left (model not listed): released. Attempts 3 and 4 settle with real usage.
    assert.equal((await settle(db, L, a2, false)).status, 'released');
    await reserve(db, L, a3, { turn: t, provider: 'openrouter', model: ORM2 });
    assert.equal((await settle(db, L, a3, true, 600, 150)).status, 'settled');
    await reserve(db, L, a4, { turn: t });
    assert.equal((await settle(db, L, a4, true, 600, 150)).settled_micro_usd, 135);
    // A fifth attempt is refused even though nothing is open (released attempts count too): the code bound has a database backstop.
    await refused(() => reserve(db, L, a5, { turn: t }), 'PT409', 'attempt_limit');
    const rows = await asAdmin(db, () => db.query(`select request_id, status from private.ai_budget_ledger where turn_request_id = $1 order by reserved_at`, [t]).then(r => r.rows));
    assert.deepEqual(rows.map(r => [r.request_id, r.status]), [[a1, 'settled'], [a2, 'released'], [a3, 'settled'], [a4, 'settled']], 'one row per attempt, none for refusals');
    // One usage row for the whole turn: the ledger never writes ai_usage_events.
    assert.equal((await asAdmin(db, () => one(db, `select count(*)::int as v from private.ai_usage_events where request_id = $1`, [t]))).v, 1);
    // Money: each attempt counts on its own (worst case, nothing, real usage).
    const s = await status(db, O);
    const settledSum = (await asAdmin(db, () => one(db, `select sum(settled_micro_usd)::int as v from private.ai_budget_ledger where turn_request_id = $1`, [t]))).v;
    assert.equal(s.spent_micro_usd, settledSum, 'spent = the sum of the turn\'s settled attempts');
    assert.equal(s.held_micro_usd, 0);
    // An expired hold that was never settled also blocks the next attempt: it already counts as spent and the turn stops.
    const t2 = await admit(db, L);
    const b1 = randomUUID();
    await reserve(db, L, b1, { turn: t2 });
    await ledgerAdmin(db, `update private.ai_budget_ledger set reserved_at = now() - interval '6 minutes' where request_id = $1`, [b1]);
    await refused(() => reserve(db, L, randomUUID(), { turn: t2 }), 'PT409', 'attempt_open');
  } finally { await db.close(); }
});

test('gates before money: admitted request, AI switch, selected model, provider acknowledgement for this key and text, fresh price', async () => {
  const { db } = await fixture();
  try {
    await ready(db);
    // Malformed input.
    const bad = [{ provider: 'openai' }, { model: ORM }, { bytes: 0 }, { bytes: 1000001 }, { fp: 'A1B2C3D4E5F6' }, { fp: 'abc' }, { ack: 'Bad Version' }];
    for (const o of bad) await refused(() => reserve(db, L, randomUUID(), o), '22023', 'invalid_request');
    await refused(() => reserve(db, L, null), '22023', 'invalid_request');
    // Not admitted: unknown request, or a request admitted for someone else.
    await refused(() => reserve(db, L, randomUUID()), '55000', 'request_not_admitted');
    const forM = await admit(db, M);
    await refused(() => reserve(db, L, forM), '55000', 'request_not_admitted');
    const done = await admit(db, L);
    await finish(db, L, done, null);
    await refused(() => reserve(db, L, done), '55000', 'request_not_admitted');
    // AI switched off after admission.
    const r1 = await admit(db, L);
    let v = (await config(db)).version_no;
    await saveV2(db, O, v, { enabled: false });
    await refused(() => reserve(db, L, r1), '55000', 'ai_not_enabled');
    await saveV2(db, O, v + 1, {});
    // A model that is neither configured nor in the Owner's order.
    await refused(() => reserve(db, L, r1, { provider: 'openrouter', model: ORM2 }), 'PT409', 'ai_model_not_selected');
    await setOrder(db, O, 1, ['anthropic', 'openrouter'], [{ provider: 'openrouter', model_id: ORM2 }]);
    // Selected now; next gate is the OpenRouter acknowledgement, then its price.
    await refused(() => reserve(db, L, r1, { provider: 'openrouter', model: ORM2 }), 'PT412', 'ai_provider_not_acknowledged');
    await setAck(db, O, 'openrouter', 'privacy', ACKV, FP);
    await refused(() => reserve(db, L, r1, { provider: 'openrouter', model: ORM2 }), 'PT412', 'ai_price_stale');
    // A provider removed from the order no longer qualifies its models.
    await setOrder(db, O, 2, ['anthropic'], []);
    await refused(() => reserve(db, L, r1, { provider: 'openrouter', model: ORM2 }), 'PT409', 'ai_model_not_selected');
    // Acknowledgement must match the key fingerprint and text version Edge passes; a withdrawn one blocks.
    await refused(() => reserve(db, L, r1, { fp: FP2 }), 'PT412', 'ai_provider_not_acknowledged');
    await refused(() => reserve(db, L, r1, { ack: 'fixture-privacy-2.0' }), 'PT412', 'ai_provider_not_acknowledged');
    await setAck(db, O, 'anthropic', 'privacy', null, null, false);
    await refused(() => reserve(db, L, r1), 'PT412', 'ai_provider_not_acknowledged');
    const re = await setAck(db, O, 'anthropic', 'privacy', ACKV, FP2);
    assert.deepEqual([re.changed, re.key_fingerprint], [true, FP2]);
    assert.equal((await setAck(db, O, 'anthropic', 'privacy', ACKV, FP2)).changed, false, 'the same acknowledgement again changes nothing');
    await refused(() => reserve(db, L, r1), 'PT412', 'ai_provider_not_acknowledged');
    // Price older than 30 Vietnam days blocks; exactly 30 days is still fresh.
    await setPrice(db, O, 'anthropic', HAIKU, IN, OUT, await day(db, 31), 1);
    await refused(() => reserve(db, L, r1, { fp: FP2 }), 'PT412', 'ai_price_stale');
    assert.equal((await status(db, O)).prices[0].stale, true);
    await setPrice(db, O, 'anthropic', HAIKU, IN, OUT, await day(db, 30), 2, SRC, { reverified: true });
    assert.equal((await reserve(db, L, r1, { fp: FP2 })).reserved_micro_usd, 908);
    // Price input rules: no future date, https source, positive amounts, revision 0 = new row only.
    const today = await day(db), tomorrow = await day(db, -1);
    await refused(() => setPrice(db, O, 'anthropic', HAIKU, IN, OUT, tomorrow, 3), '22023', 'invalid_request');
    await refused(() => setPrice(db, O, 'anthropic', HAIKU, IN, OUT, today, 3, 'http://prices.example.test/x'), '22023', 'invalid_request');
    await refused(() => setPrice(db, O, 'anthropic', HAIKU, 0, OUT, today, 3), '22023', 'invalid_request');
    await refused(() => setPrice(db, O, 'anthropic', ORM, IN, OUT, today, 0), '22023', 'invalid_request');
    await refused(() => setPrice(db, O, 'anthropic', HAIKU, IN, OUT, today, 0), 'PT409', 'stale_revision');
    await refused(() => setPrice(db, O, 'anthropic', HAIKU, IN, OUT, today, 2), 'PT409', 'stale_revision');
    // Gemini needs both the privacy and the paid-project acknowledgement for the same key and text.
    v = (await config(db)).version_no;
    await saveV2(db, O, v, { provider: 'gemini', model: GEM });
    await setPrice(db, O, 'gemini', GEM, IN, OUT, await day(db), 0);
    await setAck(db, O, 'gemini', 'privacy', ACKV, FP);
    const g1 = await admit(db, L);
    await refused(() => reserve(db, L, g1, { provider: 'gemini', model: GEM }), 'PT412', 'ai_provider_not_acknowledged');
    await setAck(db, O, 'gemini', 'paid_project', ACKV, FP2);
    await refused(() => reserve(db, L, g1, { provider: 'gemini', model: GEM }), 'PT412', 'ai_provider_not_acknowledged');
    await setAck(db, O, 'gemini', 'paid_project', ACKV, FP);
    assert.equal((await reserve(db, L, g1, { provider: 'gemini', model: GEM })).reserved_micro_usd, 908);
    await refused(() => setAck(db, O, 'anthropic', 'paid_project', ACKV, FP), '22023', 'invalid_request');
    await refused(() => setAck(db, O, 'gemini', 'privacy', ACKV, 'not-a-print'), '22023', 'invalid_request');
    const acks = (await audits(db)).filter(r => r.action.startsWith('ai_provider.'));
    assert.deepEqual(acks.map(r => r.action), ['ai_provider.acknowledged', 'ai_provider.acknowledged', 'ai_provider.ack_revoked', 'ai_provider.acknowledged',
      'ai_provider.acknowledged', 'ai_provider.acknowledged', 'ai_provider.acknowledged']);
    assert.equal((await asAdmin(db, () => one(db, `select count(*)::int as v from private.ai_provider_acknowledgements where revoked_at is null`))).v, 4,
      'one current acknowledgement per provider and kind');
  } finally { await db.close(); }
});

test('Gemini test mode (Owner 5/12): free_tier_test is a separate Gemini-only acknowledgement with its own text; one mode at a time; free rows (0/0) only in free mode, priced rows only in paid mode; free attempts ledgered at 0', async () => {
  const { db } = await fixture();
  const FREEV = 'fixture-free-tier-test-1.0';
  const gem = (req, o = {}) => reserve(db, L, req, { provider: 'gemini', model: GEM, freeAck: FREEV, ...o });
  const current = () => asAdmin(db, () => db.query(`select provider, ack_kind, text_version from private.ai_provider_acknowledgements
    where revoked_at is null order by provider, ack_kind`).then(r => r.rows.map(x => `${x.provider}:${x.ack_kind}:${x.text_version}`)));
  try {
    await ready(db);
    const v = (await config(db)).version_no;
    await saveV2(db, O, v, { provider: 'gemini', model: GEM });
    await setAck(db, O, 'gemini', 'privacy', ACKV, FP);
    // free_tier_test exists for Gemini only, with the same text and fingerprint rules as the other kinds.
    for (const p of ['anthropic', 'openrouter']) await refused(() => setAck(db, O, p, 'free_tier_test', FREEV, FP), '22023', 'invalid_request');
    await refused(() => setAck(db, O, 'gemini', 'free_tier_test', 'Bad Version', FP), '22023', 'invalid_request');
    await refused(() => setAck(db, O, 'gemini', 'free_tier_test', FREEV, 'nope'), '22023', 'invalid_request');
    await refused(() => setAck(db, T, 'gemini', 'free_tier_test', FREEV, FP), '42501', 'owner_required');
    // Price rules: 0/0 only on a Gemini free_tier row; a free_tier row must be 0/0; no other provider has free rows.
    const today = await day(db);
    await refused(() => setPrice(db, O, 'gemini', GEM, 0, 0, today, 0), '22023', 'invalid_request');
    await refused(() => setPrice(db, O, 'gemini', GEM, 0, OUT, today, 0, SRC, { free: true }), '22023', 'invalid_request');
    await refused(() => setPrice(db, O, 'anthropic', HAIKU, 0, 0, today, 1, SRC, { free: true }), '22023', 'invalid_request');
    await refused(() => setPrice(db, O, 'gemini', GEM, 0, 0, today, 0, SRC, { free: null }), '22023', 'invalid_request');
    await asAdmin(db, async () => {
      await assert.rejects(db.query(`insert into private.ai_model_prices(provider,model_id,input_micro_usd_per_mtok,output_micro_usd_per_mtok,free_tier,source_url,observed_on)
        values('anthropic','claude-fixture-x',0,0,true,$1,current_date)`, [SRC]), e => e.code === '23514', 'table check: free rows are Gemini only');
      await assert.rejects(db.query(`insert into private.ai_model_prices(provider,model_id,input_micro_usd_per_mtok,output_micro_usd_per_mtok,free_tier,source_url,observed_on)
        values('gemini','gemini-fixture-x',0,0,false,$1,current_date)`, [SRC]), e => e.code === '23514', 'table check: a priced row cannot be 0');
    });
    const free = await setPrice(db, O, 'gemini', GEM, 0, 0, today, 0, SRC, { free: true });
    assert.deepEqual([free.free_tier, free.input_micro_usd_per_mtok, free.output_micro_usd_per_mtok, free.revision], [true, 0, 0, 1]);

    // Privacy alone is not enough: Gemini needs a mode.
    const g1 = await admit(db, L);
    await refused(() => gem(g1), 'PT412', 'ai_provider_not_acknowledged');
    // Free test mode: the free row is usable, at 0, with the free-tier text version Edge sends and this key only.
    const f = await setAck(db, O, 'gemini', 'free_tier_test', FREEV, FP);
    assert.deepEqual([f.changed, f.withdrawn_kind], [true, null]);
    await refused(() => gem(g1, { freeAck: null }), 'PT412', 'ai_provider_not_acknowledged');
    await refused(() => gem(g1, { freeAck: 'fixture-free-tier-test-2.0' }), 'PT412', 'ai_provider_not_acknowledged');
    await refused(() => gem(g1, { fp: FP2 }), 'PT412', 'ai_provider_not_acknowledged');
    await refused(() => reserve(db, L, g1, { freeAck: FREEV }), '22023', 'invalid_request');
    const held = await gem(g1);
    assert.deepEqual([held.free_tier, held.reserved_micro_usd, held.status], [true, 0, 'reserved']);
    const settled = await settle(db, L, g1, true, 4000, 900);
    assert.deepEqual([settled.status, settled.settled_micro_usd, settled.input_tokens], ['settled', 0, 4000]);
    let s = await status(db, O);
    assert.deepEqual([s.spent_micro_usd, s.held_micro_usd, s.settled_count, s.free_tier_attempt_count], [0, 0, 1, 1]);
    assert.equal(s.prices.find(p => p.provider === 'gemini').free_tier, true);
    // Free attempts still count toward the turn limits (sequential, at most 4).
    const g2 = await admit(db, L);
    const a1 = randomUUID();
    await gem(a1, { turn: g2 });
    await refused(() => gem(randomUUID(), { turn: g2 }), 'PT409', 'attempt_open');
    await settle(db, L, a1, false);
    // Budget exhausted stops the whole day, free attempts included (R3 review; Owner rule "hết ngân sách → lớp 1, dừng cả
    // ngày"): a cap of 0 stops every attempt, and once spent + held has reached the cap a free attempt is refused like a paid one.
    await setCap(db, O, 1, 0);
    await refused(() => gem(randomUUID(), { turn: g2 }), 'PT429', 'ai_budget_exhausted');
    await setCap(db, O, 2, 908);
    await setOrder(db, O, 1, ['gemini', 'anthropic'], [{ provider: 'anthropic', model_id: HAIKU }]);
    const p1 = await admit(db, M), p2 = await admit(db, M);
    assert.equal((await reserve(db, M, p1, { provider: 'anthropic', model: HAIKU })).reserved_micro_usd, 908, 'paid money exactly at the cap');
    await refused(() => reserve(db, M, p2, { provider: 'anthropic', model: HAIKU }), 'PT429', 'ai_budget_exhausted');
    await refused(() => gem(randomUUID(), { turn: g2 }), 'PT429', 'ai_budget_exhausted'); // held == cap: a free attempt stops too
    // No-cap mode (the Owner's explicit, audited choice) keeps free attempts allowed: only the comparison is skipped.
    await setCap(db, O, 3, 908, { enabled: false, confirm: true });
    const nocap = randomUUID();
    assert.equal((await gem(nocap, { turn: g2 })).reserved_micro_usd, 0, 'no cap: a free attempt is held at 0');
    await settle(db, L, nocap, false);
    await setCap(db, O, 4, 908);
    // spent == cap (the held paid attempt settled at its worst case): free stops.
    await settle(db, M, p1, true, null, null);
    assert.equal((await status(db, O)).spent_micro_usd, 908);
    await refused(() => gem(randomUUID(), { turn: g2 }), 'PT429', 'ai_budget_exhausted'); // spent == cap: a free attempt stops too
    // Below the cap a free attempt adds 0 and passes even when no paid attempt would fit (cap raised to 1 000: 908 + 908 > 1 000).
    await setCap(db, O, 5, 1000);
    await refused(() => reserve(db, M, p2, { provider: 'anthropic', model: HAIKU }), 'PT429', 'ai_budget_exhausted');
    assert.equal((await gem(randomUUID(), { turn: g2 })).reserved_micro_usd, 0, 'below the cap a free attempt adds nothing');

    // One mode at a time: paid_project withdraws free_tier_test (same transaction, audited), and the other way round.
    const p = await setAck(db, O, 'gemini', 'paid_project', ACKV, FP);
    assert.deepEqual([p.changed, p.withdrawn_kind], [true, 'free_tier_test']);
    assert.deepEqual(await current(db), ['anthropic:privacy:' + ACKV, 'gemini:paid_project:' + ACKV, 'gemini:privacy:' + ACKV]);
    // Paid mode cannot run on the free (0/0) row: a paid key never runs on a recorded price of 0.
    const g3 = await admit(db, L);
    await refused(() => gem(g3), 'PT412', 'ai_price_stale');
    // Switching the row from free to priced is a "more than 5x" change: it needs the Owner's confirmation.
    await refused(() => setPrice(db, O, 'gemini', GEM, IN, OUT, today, 1), 'PT409', 'ai_price_change_unconfirmed');
    await setPrice(db, O, 'gemini', GEM, IN, OUT, today, 1, SRC, { large: true });
    await setCap(db, O, 6, 1000000);
    const paid = await gem(g3);
    assert.deepEqual([paid.free_tier, paid.reserved_micro_usd], [false, 908], 'priced row in paid mode');
    await settle(db, L, g3, false);
    // Back to free test mode: paid_project is withdrawn, and the priced row is now refused (a free key never holds paid money).
    const back = await setAck(db, O, 'gemini', 'free_tier_test', FREEV, FP);
    assert.deepEqual([back.changed, back.withdrawn_kind], [true, 'paid_project']);
    assert.deepEqual(await current(db), ['anthropic:privacy:' + ACKV, 'gemini:free_tier_test:' + FREEV, 'gemini:privacy:' + ACKV]);
    const g4 = await admit(db, L), g5 = await admit(db, L), g6 = await admit(db, L);
    await refused(() => gem(g4), 'PT412', 'ai_price_stale');
    await refused(() => setPrice(db, O, 'gemini', GEM, 0, 0, today, 2, SRC, { free: true }), 'PT409', 'ai_price_change_unconfirmed');
    await setPrice(db, O, 'gemini', GEM, 0, 0, today, 2, SRC, { free: true, large: true });
    // Re-saving 0/0 with a newer date resets staleness, so it needs the re-verified confirmation like any other price.
    await setPrice(db, O, 'gemini', GEM, 0, 0, await day(db, 3), 3, SRC, { free: true });
    await refused(() => setPrice(db, O, 'gemini', GEM, 0, 0, today, 4, SRC, { free: true }), 'PT409', 'ai_price_reverify_unconfirmed');
    // A free row older than 30 days is stale like any other.
    await setPrice(db, O, 'gemini', GEM, 0, 0, await day(db, 31), 4, SRC, { free: true });
    await refused(() => gem(g5), 'PT412', 'ai_price_stale');
    // Withdrawing free_tier_test leaves Gemini with no mode.
    await setAck(db, O, 'gemini', 'free_tier_test', null, null, false);
    await setPrice(db, O, 'gemini', GEM, 0, 0, today, 5, SRC, { free: true, reverified: true });
    await refused(() => gem(g6), 'PT412', 'ai_provider_not_acknowledged');
    // Two current modes cannot exist even through direct SQL.
    await setAck(db, O, 'gemini', 'paid_project', ACKV, FP);
    await asAdmin(db, () => assert.rejects(db.query(`insert into private.ai_provider_acknowledgements(provider,ack_kind,text_version,key_fingerprint)
      values('gemini','free_tier_test',$1,$2)`, [FREEV, FP]), e => e.code === '23505', 'unique index: one current mode'));
    await asAdmin(db, () => assert.rejects(db.query(`insert into private.ai_provider_acknowledgements(provider,ack_kind,text_version,key_fingerprint)
      values('anthropic','free_tier_test',$1,$2)`, [FREEV, FP]), e => e.code === '23514', 'table check: modes are Gemini only'));
    // Audit: every mode switch writes the withdrawal (mode_switched) and the new acknowledgement. Both rows of one call share
    // the transaction time, so the withdrawal (written first) is ordered first explicitly.
    const rows = await asAdmin(db, () => db.query(`select action, metadata from private.audit_events
      where action like 'ai\\_provider.%' and metadata ->> 'provider' = 'gemini'
      order by occurred_at, (action = 'ai_provider.acknowledged')`).then(r => r.rows));
    assert.deepEqual(rows.map(r => [r.action, r.metadata.ack_kind, r.metadata.withdrawn_because ?? null]), [
      ['ai_provider.acknowledged', 'privacy', null],
      ['ai_provider.acknowledged', 'free_tier_test', null],
      ['ai_provider.ack_revoked', 'free_tier_test', 'mode_switched'], ['ai_provider.acknowledged', 'paid_project', null],
      ['ai_provider.ack_revoked', 'paid_project', 'mode_switched'], ['ai_provider.acknowledged', 'free_tier_test', null],
      ['ai_provider.ack_revoked', 'free_tier_test', null],
      ['ai_provider.acknowledged', 'paid_project', null]]);
    const prices = (await audits(db)).filter(r => r.action === 'ai_budget.price_set' && r.metadata.provider === 'gemini');
    assert.deepEqual(prices.map(r => [r.metadata.free_tier, r.metadata.old_free_tier ?? null, r.metadata.confirmed_large_change]),
      [[true, null, false], [false, true, true], [true, false, true], [true, true, false], [true, true, false], [true, true, false]]);
    s = await status(db, O);
    assert.equal(s.free_tier_attempt_count, 4, 'four free attempts today (one settled, two released, one held); refused ones are not attempts');
  } finally { await db.close(); }
});

test('Gemini test mode expires 30 days after the Owner recorded it (Owner 4/12): current at day 29, refused from day 30 whatever price row exists, other providers keep working, re-recording restarts the 30 days (audited), paid_project never expires', async () => {
  const { db } = await fixture();
  const FREEV = 'fixture-free-tier-test-1.0';
  const gem = (req, o = {}) => reserve(db, L, req, { provider: 'gemini', model: GEM, freeAck: FREEV, ...o });
  // Test-only clock move: the current free_tier_test row is backdated by an admin update (the acknowledgement table has no
  // append-only trigger; production code never updates acknowledged_at).
  const age = (kind, interval) => asAdmin(db, () => db.query(`update private.ai_provider_acknowledgements set acknowledged_at = clock_timestamp() - $1::interval
    where provider = 'gemini' and ack_kind = $2 and revoked_at is null`, [interval, kind]));
  const gemAck = async kind => (await status(db, O)).acknowledgements.find(a => a.provider === 'gemini' && a.ack_kind === kind);
  const thirtyDays = (from, to) => q(db, `select ($2::timestamptz - $1::timestamptz) = interval '720 hours' as v`, [from, to]);
  const ledgerRows = async req => asAdmin(db, () => one(db, 'select count(*)::int as v from private.ai_budget_ledger where request_id = $1', [req])).then(r => r.v);
  try {
    await ready(db);
    const v = (await config(db)).version_no;
    await saveV2(db, O, v, { provider: 'gemini', model: GEM });
    await setOrder(db, O, 1, ['gemini', 'anthropic'], [{ provider: 'anthropic', model_id: HAIKU }]);
    await setAck(db, O, 'gemini', 'privacy', ACKV, FP);
    const today = await day(db);
    await setPrice(db, O, 'gemini', GEM, 0, 0, today, 0, SRC, { free: true });

    // Recording the test returns its expiry: exactly 30 days after acknowledged_at.
    const first = await setAck(db, O, 'gemini', 'free_tier_test', FREEV, FP);
    assert.deepEqual([first.changed, first.renewed], [true, false]);
    assert.equal(await thirtyDays(first.acknowledged_at, first.expires_at), true, 'expires_at = acknowledged_at + 30 days');
    let a = await gemAck('free_tier_test');
    assert.deepEqual([a.expired, a.expires_at === null], [false, false]);
    assert.equal(await thirtyDays(a.acknowledged_at, a.expires_at), true);
    const privacy = await gemAck('privacy');
    assert.deepEqual([privacy.expires_at, privacy.expired], [null, false], 'privacy never expires');

    // Day 29 and one minute before the end: still current.
    await age('free_tier_test', '29 days');
    const d29 = await admit(db, L);
    assert.deepEqual([(await gem(d29)).free_tier, (await gemAck('free_tier_test')).expired], [true, false]);
    await settle(db, L, d29, true, 1000, 100);
    await age('free_tier_test', '719 hours 59 minutes');
    const edge = await admit(db, L);
    assert.equal((await gem(edge)).reserved_micro_usd, 0, 'one minute before the 30 days: still current');
    await settle(db, L, edge, false);

    // Day 30 (and later): no mode. Refused before the price check (the fresh free row does not matter), nothing held, nothing
    // ledgered; the same learner turn goes on to the next provider (Edge failover: ai_provider_not_acknowledged -> next_provider).
    for (const interval of ['720 hours', '30 days 1 second', '45 days']) {
      await age('free_tier_test', interval);
      const turn = await admit(db, L);
      await refused(() => gem(turn), 'PT412', 'ai_provider_not_acknowledged');
      assert.equal(await ledgerRows(turn), 0, `${interval}: a refused attempt writes no ledger row`);
      a = await gemAck('free_tier_test');
      assert.equal(a.expired, true, `${interval}: status shows the row expired`);
      const next = randomUUID();
      const paid = await reserve(db, L, next, { turn, provider: 'anthropic', model: HAIKU });
      assert.deepEqual([paid.free_tier, paid.reserved_micro_usd], [false, 908], `${interval}: the next provider still runs`);
      await settle(db, L, next, false);
    }
    // The expired row still holds the one-mode slot: a second current mode row cannot be inserted.
    await asAdmin(db, () => assert.rejects(db.query(`insert into private.ai_provider_acknowledgements(provider,ack_kind,text_version,key_fingerprint)
      values('gemini','paid_project',$1,$2)`, [ACKV, FP]), e => e.code === '23505', 'unique index: the expired row still counts'));

    // Re-recording (same text and key) is the only way to continue: it replaces the row and restarts the 30 days.
    const expiredAt = a.acknowledged_at;
    const renewed = await setAck(db, O, 'gemini', 'free_tier_test', FREEV, FP);
    assert.deepEqual([renewed.changed, renewed.renewed, renewed.withdrawn_kind], [true, true, null]);
    assert.equal(await thirtyDays(renewed.acknowledged_at, renewed.expires_at), true);
    assert.equal(await q(db, `select $1::timestamptz > clock_timestamp() + interval '29 days 23 hours' as v`, [renewed.expires_at]), true, 'a fresh 30 days');
    assert.equal((await gemAck('free_tier_test')).expired, false);
    const again = await admit(db, L);
    assert.equal((await gem(again)).free_tier, true, 'free test runs again after the re-recording');
    await settle(db, L, again, false);
    // Re-recording while still current also restarts (never a silent no-op), and the text/key rules still apply.
    await age('free_tier_test', '10 days');
    const early = await setAck(db, O, 'gemini', 'free_tier_test', FREEV, FP);
    assert.deepEqual([early.changed, early.renewed], [true, true]);
    await refused(() => setAck(db, O, 'gemini', 'free_tier_test', 'Bad Version', FP), '22023', 'invalid_request');
    await refused(() => setAck(db, O, 'gemini', 'free_tier_test', FREEV, 'nope'), '22023', 'invalid_request');
    await refused(() => setAck(db, T, 'gemini', 'free_tier_test', FREEV, FP), '42501', 'owner_required');
    const rows = await asAdmin(db, () => db.query(`select acknowledged_at, revoked_at from private.ai_provider_acknowledgements
      where provider = 'gemini' and ack_kind = 'free_tier_test' order by acknowledged_at`).then(r => r.rows));
    assert.deepEqual([rows.length, rows.filter(r => r.revoked_at === null).length], [3, 1], 'each recording is its own row; one current');
    // Audit: the renewals say so, with the replaced row's time and whether it had expired.
    const acks = (await audits(db)).filter(r => r.action === 'ai_provider.acknowledged' && r.metadata.ack_kind === 'free_tier_test');
    assert.deepEqual(acks.map(r => [r.metadata.renewed, r.metadata.replaced_expired ?? null, r.metadata.expires_at === null]),
      [[false, null, false], [true, true, false], [true, false, false]]);
    assert.equal(await q(db, 'select $1::timestamptz = $2::timestamptz as v', [acks[1].metadata.replaced_acknowledged_at, expiredAt]), true);

    // An expired free test does not block the paid mode: recording paid_project withdraws it, and paid_project never expires.
    await age('free_tier_test', '31 days');
    await setPrice(db, O, 'gemini', GEM, IN, OUT, today, 1, SRC, { large: true });
    const paidAck = await setAck(db, O, 'gemini', 'paid_project', ACKV, FP);
    assert.deepEqual([paidAck.withdrawn_kind, paidAck.expires_at, paidAck.renewed], ['free_tier_test', null, false]);
    await age('paid_project', '60 days');
    await asAdmin(db, () => db.query(`update private.ai_provider_acknowledgements set acknowledged_at = clock_timestamp() - interval '60 days'
      where provider = 'gemini' and ack_kind = 'privacy' and revoked_at is null`));
    const old = await admit(db, L);
    const paidRun = await gem(old);
    assert.deepEqual([paidRun.free_tier, paidRun.reserved_micro_usd], [false, 908], '60-day-old paid_project and privacy still run');
    await settle(db, L, old, false);
    assert.deepEqual([(await gemAck('paid_project')).expires_at, (await gemAck('paid_project')).expired], [null, false]);
    // Back to free test mode: a fresh 30 days from that recording (not a renewal: it replaces the paid mode).
    const back = await setAck(db, O, 'gemini', 'free_tier_test', FREEV, FP);
    assert.deepEqual([back.withdrawn_kind, back.renewed], ['paid_project', false]);
    assert.equal(await thirtyDays(back.acknowledged_at, back.expires_at), true);
    // Audit of each mode-switch withdrawal: when the withdrawn row was recorded and whether it had already expired.
    const switched = (await audits(db)).filter(r => r.action === 'ai_provider.ack_revoked' && r.metadata.withdrawn_because === 'mode_switched'
      && r.metadata.provider === 'gemini');
    assert.deepEqual(switched.map(r => [r.metadata.ack_kind, r.metadata.expired, typeof r.metadata.acknowledged_at]),
      [['free_tier_test', true, 'string'], ['paid_project', false, 'string']], 'expired 31-day test, then a never-expiring paid mode');
  } finally { await db.close(); }
});

test('Gemini test-mode expiry is measured on the clock read after the global lock (v_now), not the transaction start; exact boundary as far as one connection allows', async () => {
  // LIMIT (stated honestly): PGlite is ONE connection, so another session cannot hold 'mcy-ai-global' while this one waits.
  // The wait is emulated inside one transaction: the lock is taken first (re-entrant for the same transaction, as a waiting
  // caller would finally get it), then 3 s pass, then reserve runs. now() stays at the transaction start, so a now()-based
  // expiry check would still allow the attempt; the draft must refuse it. The lock-before-clock order is checked on the
  // function text. A real two-session wait belongs to the staging concurrency check (CHƯA CHẠY).
  const { db } = await fixture();
  const FREEV = 'fixture-free-tier-test-1.0';
  const gem = (req, o = {}) => reserve(db, L, req, { provider: 'gemini', model: GEM, freeAck: FREEV, ...o });
  const age = sql => asAdmin(db, () => db.query(`update private.ai_provider_acknowledgements set acknowledged_at = ${sql}
    where provider = 'gemini' and ack_kind = 'free_tier_test' and revoked_at is null`));
  try {
    await ready(db);
    const v = (await config(db)).version_no;
    await saveV2(db, O, v, { provider: 'gemini', model: GEM });
    await setAck(db, O, 'gemini', 'privacy', ACKV, FP);
    await setPrice(db, O, 'gemini', GEM, 0, 0, await day(db), 0, SRC, { free: true });
    await setAck(db, O, 'gemini', 'free_tier_test', FREEV, FP);

    // 720 h minus 2 s before the clock: 2 s of the test left when the transaction starts; 3 s of waiting for the lock later it is over.
    const r1 = await admit(db, L);
    await db.exec('begin');
    await age(`clock_timestamp() - interval '720 hours' + interval '2 seconds'`);
    await asAdmin(db, () => db.query(`select pg_advisory_xact_lock(hashtextextended('mcy-ai-global', 0))`));
    await db.query('select pg_sleep(3)');
    const nowBased = await asAdmin(db, () => one(db, `select private.mcy_ai_free_tier_test_expires_at(acknowledged_at) > now() as v
      from private.ai_provider_acknowledgements where provider = 'gemini' and ack_kind = 'free_tier_test' and revoked_at is null`));
    assert.equal(nowBased.v, true, 'a now()-based check would still see the test as current');
    await refused(() => gem(r1), 'PT412', 'ai_provider_not_acknowledged');
    await db.exec('rollback');
    // Control: the same setup with no wait is still current (2 s left), so the refusal above came from the clock.
    const r2 = await admit(db, L);
    await db.exec('begin');
    await age(`clock_timestamp() - interval '720 hours' + interval '2 seconds'`);
    assert.equal((await gem(r2)).free_tier, true, 'no wait: still inside the 30 days');
    await db.exec('rollback');

    // Boundary: expiry equal to the clock is expired (strict "> v_now" in reserve, "<= v_now" in status). One connection cannot
    // make the RPC's own clock read land on a chosen instant, so equality is checked on the helper and the function text, and
    // the nearest observable points around it (2 s inside without wait above; exactly 720 h at the transaction start below).
    assert.equal(await asAdmin(db, () => q(db, `select private.mcy_ai_free_tier_test_expires_at('2026-12-04T10:00:00Z')
      = '2027-01-03T10:00:00Z'::timestamptz as v`)), true, '30 days = 720 hours, no calendar or time-zone shift');
    const r3 = await admit(db, L);
    await db.exec('begin');
    await age(`now() - interval '720 hours'`);
    assert.equal((await status(db, O)).acknowledgements.find(a => a.ack_kind === 'free_tier_test').expired, true);
    await refused(() => gem(r3), 'PT412', 'ai_provider_not_acknowledged'); // the refusal aborts the transaction: last statement before rollback
    await db.exec('rollback');
    const defs = await asAdmin(db, () => one(db, `select pg_get_functiondef('public.mcy_ai_reserve_budget(uuid,uuid,uuid,text,text,integer,text,text,text)'::regprocedure) as r,
      pg_get_functiondef('public.mcy_ai_get_budget_status(uuid)'::regprocedure) as s`));
    const lock = defs.r.indexOf(`pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-ai-global', 0))`);
    const clock = defs.r.indexOf('v_now := pg_catalog.clock_timestamp();');
    const check = defs.r.indexOf('private.mcy_ai_free_tier_test_expires_at(a.acknowledged_at) > v_now');
    assert.ok(lock > 0 && clock > lock && check > clock, 'lock, then clock, then the expiry check');
    assert.ok(defs.s.includes('private.mcy_ai_free_tier_test_expires_at(a.acknowledged_at) <= v_now'), 'status: equal is expired');
  } finally { await db.close(); }
});

test('priority order: Owner-only, validated, revisioned (PT409 on a stale revision) and audited', async () => {
  const { db } = await fixture();
  try {
    const d = await getOrder(db, L);
    assert.deepEqual([d.providers, d.models, d.revision], [['openrouter'], [], 1]);
    const models = [{ provider: 'anthropic', model_id: HAIKU }, { model_id: ORM, provider: 'openrouter' }, { provider: 'gemini', model_id: GEM }];
    const set = await setOrder(db, O, 1, ['anthropic', 'openrouter', 'gemini'], models);
    assert.deepEqual([set.providers, set.models.map(m => m.model_id), set.revision], [['anthropic', 'openrouter', 'gemini'], [HAIKU, ORM, GEM], 2]);
    await refused(() => setOrder(db, O, 1, ['openrouter'], []), 'PT409', 'stale_revision');
    const invalid = [
      [[], []], [['openrouter', 'openrouter'], []], [['openai'], []], [['openrouter', null], []], [['openrouter', 'anthropic', 'gemini', 'openrouter'], []],
      [['openrouter'], [{ provider: 'anthropic', model_id: HAIKU }]], [['anthropic'], [{ provider: 'anthropic', model_id: ORM }]],
      [['anthropic'], [{ provider: 'anthropic', model_id: HAIKU }, { provider: 'anthropic', model_id: HAIKU }]],
      [['anthropic'], [{ provider: 'anthropic', model_id: HAIKU, note: 'x' }]], [['anthropic'], [{ provider: 'anthropic' }]],
      [['anthropic'], ['claude-fixture-haiku']], [['anthropic'], [{ provider: 'anthropic', model_id: 7 }]],
      [['openrouter'], Array.from({ length: 31 }, (_, i) => ({ provider: 'openrouter', model_id: `fixture/m-${i}` }))]];
    for (const [providers, list] of invalid) await refused(() => setOrder(db, O, 2, providers, list), '22023', 'invalid_request');
    await refused(() => q(db, `select public.mcy_ai_set_priority_order($1::uuid,2,array['openrouter'],'{"a":1}'::jsonb) as v`, [O]), '22023', 'invalid_request');
    const back = await setOrder(db, O, 2, ['openrouter'], []);
    assert.equal(back.revision, 3);
    assert.deepEqual((await getOrder(db, T)).providers, ['openrouter']);
    const rows = (await audits(db)).filter(r => r.action === 'ai_priority.updated');
    assert.deepEqual(rows.map(r => [r.metadata.revision, r.metadata.providers, r.metadata.old_providers]),
      [[2, ['anthropic', 'openrouter', 'gemini'], ['openrouter']], [3, ['openrouter'], ['anthropic', 'openrouter', 'gemini']]]);
    assert.equal((await status(db, O)).priority.revision, 3);
  } finally { await db.close(); }
});

test('Owner status: spent, held, remaining, 80% warning, blocked turns from the usage ledger, prices and acknowledgements; nothing about learners', async () => {
  const { db } = await fixture();
  try {
    await ready(db);
    await setCap(db, O, 1, 1000);
    let s = await status(db, O);
    assert.deepEqual([s.daily_cap_micro_usd, s.cap_revision, s.spent_micro_usd, s.held_micro_usd, s.remaining_micro_usd, s.warning, s.blocked_count],
      [1000, 2, 0, 0, 1000, false, 0]);
    assert.deepEqual([s.provider, s.model_id, s.prices.length, s.prices[0].fee_factor, s.prices[0].stale, s.acknowledgements.length], ['anthropic', HAIKU, 1, 1.0, false, 1]);
    const r1 = await admit(db, L);
    await reserve(db, L, r1, { bytes: 1 });
    // (2,001 x 100,000 + 512 x 500,000) / 1e6 = 456.1 x 1.2 = 547.32 -> 548 held: 54.8%, no warning.
    s = await status(db, O);
    assert.deepEqual([s.held_micro_usd, s.warning], [548, false]);
    await settle(db, L, r1, true, 3000, 1000);
    // 3,000 x 0.1 + 1,000 x 0.5 = 800 = 80% exactly: warning.
    s = await status(db, O);
    assert.deepEqual([s.spent_micro_usd, s.remaining_micro_usd, s.warning], [800, 200, true]);
    // Blocked turns come from the error codes Edge writes through mcy_ai_finish_request (S4); other failures do not count.
    const r2 = await admit(db, M);
    await refused(() => reserve(db, M, r2), 'PT429', 'ai_budget_exhausted');
    await finish(db, M, r2, 'ai_budget_exhausted');
    const r3 = await admit(db, M);
    await finish(db, M, r3, 'provider_timeout');
    s = await status(db, O);
    assert.equal(s.blocked_count, 1);
    // The count covers the Vietnam day [00:00, next 00:00): one second before midnight is yesterday, midnight itself is today.
    const midnight = `((clock_timestamp() at time zone 'Asia/Ho_Chi_Minh')::date::timestamp at time zone 'Asia/Ho_Chi_Minh')`;
    await asAdmin(db, () => db.query(`update private.ai_usage_events set created_at = ${midnight} - interval '1 second' where request_id = $1`, [r2]));
    assert.equal((await status(db, O)).blocked_count, 0, 'yesterday (Vietnam) is not counted');
    await asAdmin(db, () => db.query(`update private.ai_usage_events set created_at = ${midnight} where request_id = $1`, [r2]));
    assert.equal((await status(db, O)).blocked_count, 1, 'Vietnam midnight starts today');
    // Failover limits and gateway conditions also end a turn as "blocked" (R3 review); provider errors still do not.
    for (const code of ['ai_attempt_limit', 'ai_turn_deadline', 'ai_models_list_unavailable', 'ai_model_unavailable', 'admission_changed',
      'provider_unavailable', 'provider_response_too_large', 'request_aborted']) await finish(db, M, await admit(db, M), code);
    assert.equal((await status(db, O)).blocked_count, 6);
    s = await status(db, O);
    const text = JSON.stringify(s);
    for (const leak of [L, M, O, '@example.test', PROMPT]) assert.ok(!text.includes(leak), `status leaks ${leak}`);
    // Every Owner action of this test is in the audit log; no prompt or key appears there.
    const rows = await audits(db);
    assert.deepEqual([...new Set(rows.map(r => r.action))].sort(), ['ai_budget.cap_updated', 'ai_budget.price_set', 'ai_config.updated', 'ai_provider.acknowledged']);
    assert.ok(rows.every(r => r.actor_id === O && r.outcome === 'success'));
    assert.ok(!JSON.stringify(rows).includes(PROMPT));
    const price = rows.find(r => r.action === 'ai_budget.price_set');
    assert.deepEqual([price.metadata.provider, price.metadata.model_id, price.metadata.revision, price.metadata.source_url], ['anthropic', HAIKU, 1, SRC]);
  } finally { await db.close(); }
});

// The trigger stays ON in this test (asAdmin only resets the role). It guards direct SQL by any role, the table owner included; it
// does not stop a superuser who sets the settle marker (shown below, rolled back) or disables the trigger (the test-only clock moves
// in ledgerAdmin do exactly that).
test('the ledger is append-only for direct SQL while its trigger is on: no delete, truncate, rewrite, or closing a hold outside settle; deleting an account keeps the money row', async () => {
  const { db } = await fixture();
  try {
    await ready(db);
    const r1 = await admit(db, K);
    await reserve(db, K, r1);
    const r2 = await admit(db, K);
    await reserve(db, K, r2);
    await settle(db, K, r2, true, 600, 150);
    await asAdmin(db, async () => {
      const append = e => e.code === '42501' && e.message === 'ai_ledger_append_only';
      await assert.rejects(db.query('delete from private.ai_budget_ledger where request_id = $1', [r1]), append);
      await assert.rejects(db.query('truncate private.ai_budget_ledger'), append);
      await assert.rejects(db.query('update private.ai_budget_ledger set reserved_micro_usd = 1 where request_id = $1', [r1]), append);
      await assert.rejects(db.query('update private.ai_budget_ledger set budget_day = budget_day - 1 where request_id = $1', [r1]), append);
      // Moving an attempt to another turn (which would free its turn's attempt count) is a rewrite too.
      await assert.rejects(db.query('update private.ai_budget_ledger set turn_request_id = $2 where request_id = $1', [r1, r2]), append);
      await assert.rejects(db.query(`update private.ai_budget_ledger set settled_micro_usd = 0 where request_id = $1`, [r2]), append);
      await assert.rejects(db.query(`update private.ai_budget_ledger set actor_id = $2 where request_id = $1`, [r2, L]), append);
      // A held reservation is closed only by mcy_ai_settle_budget: releasing it for free, settling it, or changing its usage
      // while it stays reserved is refused from plain SQL, and a settle marker for another request does not help.
      await assert.rejects(db.query(`update private.ai_budget_ledger set status = 'released', settled_micro_usd = 0, settled_at = now() where request_id = $1`, [r1]), append);
      await assert.rejects(db.query(`update private.ai_budget_ledger set status = 'settled', settled_micro_usd = 1, settled_at = now() where request_id = $1`, [r1]), append);
      await assert.rejects(db.query(`update private.ai_budget_ledger set input_tokens = 5 where request_id = $1`, [r1]), append);
      await db.exec('begin');
      await db.query(`select set_config('mcy.ai_ledger_settle', $1, true)`, [r2]);
      await assert.rejects(db.query(`update private.ai_budget_ledger set status = 'released', settled_micro_usd = 0, settled_at = now() where request_id = $1`, [r1]), append);
      await db.exec('rollback');
      // Documented limit: whoever can write the table and sets the marker to this request can close it; then it is final.
      await db.exec('begin');
      await db.query(`select set_config('mcy.ai_ledger_settle', $1, true)`, [r1]);
      await db.query(`update private.ai_budget_ledger set status = 'released', settled_micro_usd = 0, settled_at = now() where request_id = $1`, [r1]);
      await assert.rejects(db.query(`update private.ai_budget_ledger set status = 'settled', settled_micro_usd = 1 where request_id = $1`, [r1]), append);
      await db.exec('rollback');
      assert.equal((await one(db, 'select status from private.ai_budget_ledger where request_id = $1', [r1])).status, 'reserved', 'rolled back');
      // Deleting the account: usage rows go (existing cascade), the money rows stay with no actor.
      await db.query('delete from auth.users where id = $1', [K]);
      const rows = (await db.query('select request_id, actor_id, status, reserved_micro_usd::int as r, settled_micro_usd::int as s from private.ai_budget_ledger order by reserved_at')).rows;
      assert.deepEqual(rows.map(r => [r.actor_id, r.status, r.r, r.s]), [[null, 'reserved', 908, null], [null, 'settled', 908, 135]]);
      assert.equal((await one(db, 'select count(*)::int as v from private.ai_usage_events where user_id = $1', [K])).v, 0);
    });
    const s = await status(db, O);
    assert.deepEqual([s.spent_micro_usd, s.held_micro_usd], [135, 908], 'deleted accounts do not free budget');
    // Settlement matches the reserving actor on the row and does not re-check account status (a ban between reserve and settle must
    // still record the real cost); a deleted actor no longer matches, so the hold stays and becomes spent after 5 minutes.
    await refused(() => settle(db, K, r1, true, 1, 1), '22023', 'reservation_not_found');
  } finally { await db.close(); }
});

test('price plausibility without a coded ceiling: more than 5x either way needs the Owner\'s confirmation; the same price with a newer date needs a re-verified confirmation', async () => {
  const { db } = await fixture();
  try {
    const d12 = await day(db, 12), d10 = await day(db, 10), d5 = await day(db, 5), d2 = await day(db, 2), today = await day(db);
    const price = (input, output, observed, rev, o) => setPrice(db, O, 'anthropic', HAIKU, input, output, observed, rev, SRC, o);
    const amounts = p => [p.input_micro_usd_per_mtok, p.output_micro_usd_per_mtok, p.observed_on, p.revision];
    // A first price for a model needs no confirmation, whatever the amount.
    assert.deepEqual(amounts(await price(IN, OUT, d10, 0)), [IN, OUT, d10, 1]);
    // Exactly 5x up (input 100,000 -> 500,000) and exactly 5x down (output 500,000 -> 100,000) is allowed as it is.
    assert.deepEqual(amounts(await price(IN * 5, OUT / 5, d10, 1)), [500000, 100000, d10, 2]);
    // More than 5x up or down, on either price, needs p_confirm_large_change.
    for (const [input, output] of [[2500001, 100000], [99999, 100000], [500000, 500001], [500000, 19999]]) {
      await refused(() => price(input, output, d10, 2), 'PT409', 'ai_price_change_unconfirmed');
    }
    assert.deepEqual(amounts(await price(2500001, 100000, d10, 2, { large: true })), [2500001, 100000, d10, 3]);
    // Same price with a newer observed date: the Owner must say it was checked again (resets the 30-day staleness clock).
    await refused(() => price(2500001, 100000, d5, 3), 'PT409', 'ai_price_reverify_unconfirmed');
    // Same price with the same or an older date does not make it look fresher: allowed as it is.
    assert.deepEqual(amounts(await price(2500001, 100000, d10, 3)), [2500001, 100000, d10, 4]);
    assert.deepEqual(amounts(await price(2500001, 100000, d12, 4)), [2500001, 100000, d12, 5]);
    assert.deepEqual(amounts(await price(2500001, 100000, d5, 5, { reverified: true })), [2500001, 100000, d5, 6]);
    // A changed price (within 5x) with a newer date is a new observation, not a blind re-save.
    assert.deepEqual(amounts(await price(2500000, 100000, d2, 6)), [2500000, 100000, d2, 7]);
    // The confirmations are explicit booleans; a refusal changes nothing.
    await refused(() => price(2500000, 100000, today, 7, { large: null }), '22023', 'invalid_request');
    await refused(() => price(2500000, 100000, today, 7, { reverified: null }), '22023', 'invalid_request');
    const rows = (await audits(db)).filter(r => r.action === 'ai_budget.price_set');
    assert.deepEqual(rows.map(r => [r.metadata.revision, r.metadata.confirmed_large_change, r.metadata.confirmed_unchanged_reverified, r.metadata.old_observed_on ?? null]),
      [[1, false, false, null], [2, false, false, d10], [3, true, false, d10], [4, false, false, d10], [5, false, false, d10], [6, false, true, d12], [7, false, false, d5]]);
  } finally { await db.close(); }
});

// Within one PGlite connection a transaction can be made older than its own now(): pg_sleep inside it moves clock_timestamp() on
// while now() stays at the transaction start. That shows which clock the RPCs read; it does not show waiting on the lock itself,
// which needs two connections (staging, CHƯA CHẠY).
test('time is clock_timestamp() read after the lock, not the transaction start: holds are stamped, aged, expired and settled on the real clock', async () => {
  const { db } = await fixture();
  try {
    await ready(db);
    const r1 = await admit(db, L);
    await db.exec('begin');
    await db.query('select pg_sleep(0.3)');
    await reserve(db, L, r1);
    const stamp = await asAdmin(db, () => one(db, `select reserved_at > now() + interval '250 milliseconds' as late,
      budget_day = (clock_timestamp() at time zone 'Asia/Ho_Chi_Minh')::date as today from private.ai_budget_ledger where request_id = $1`, [r1]));
    await db.exec('commit');
    assert.deepEqual([stamp.late, stamp.today], [true, true], 'reserved_at is the clock after the wait, not now()');
    // A hold 4 min 59.7 s old at the transaction start is more than 5 minutes old after a 0.6 s wait inside the transaction. With
    // now() each of these would still see a live hold.
    const aged = `update private.ai_budget_ledger set reserved_at = now() - interval '5 minutes' + interval '300 milliseconds' where request_id = $1`;
    await db.exec('begin');
    await ledgerAdmin(db, aged, [r1]);
    await db.query('select pg_sleep(0.6)');
    const s = await status(db, O);
    assert.deepEqual([s.held_count, s.expired_hold_count, s.held_micro_usd, s.spent_micro_usd], [0, 1, 0, 908], 'status ages the hold on the clock');
    await refused(() => settle(db, L, r1, true, 1, 1), 'PT409', 'reservation_expired');
    await db.exec('rollback');
    await db.exec('begin');
    await ledgerAdmin(db, aged, [r1]);
    await db.query('select pg_sleep(0.6)');
    await refused(() => reserve(db, L, r1), 'PT409', 'request_closed');
    await db.exec('rollback');
    // Rolled back: the hold is fresh again; settled_at is also the clock after the wait.
    await db.exec('begin');
    await db.query('select pg_sleep(0.3)');
    assert.equal((await settle(db, L, r1, true, 600, 150)).settled_micro_usd, 135);
    const settled = await asAdmin(db, () => one(db, `select settled_at > now() + interval '250 milliseconds' as late from private.ai_budget_ledger where request_id = $1`, [r1]));
    await db.exec('commit');
    assert.equal(settled.late, true);
  } finally { await db.close(); }
});

test('learner free-tier test consent (Owner 5/12, AI6): free test mode reserves only for a learner whose latest event is a grant of the current text; withdrawn, declined, stale or missing consent is PT412 ai_free_tier_consent_required with nothing held; paid mode needs none; other providers unaffected', async () => {
  const { db } = await fixture();
  const FREEV = 'fixture-free-tier-test-1.0';
  const gem = (a, req, o = {}) => reserve(db, a, req, { provider: 'gemini', model: GEM, freeAck: FREEV, ...o });
  const rows = req => asAdmin(db, () => one(db, 'select count(*)::int as v from private.ai_budget_ledger where turn_request_id = $1', [req])).then(r => r.v);
  try {
    await ready(db);
    const v = (await config(db)).version_no;
    await saveV2(db, O, v, { provider: 'gemini', model: GEM });
    await setOrder(db, O, 1, ['gemini', 'anthropic'], [{ provider: 'anthropic', model_id: HAIKU }]);
    await setAck(db, O, 'gemini', 'privacy', ACKV, FP);
    await setPrice(db, O, 'gemini', GEM, 0, 0, await day(db), 0, SRC, { free: true });
    await setAck(db, O, 'gemini', 'free_tier_test', FREEV, FP);

    // L agreed (fixture): reserved at 0.
    const l1 = await admit(db, L);
    assert.equal((await gem(L, l1)).free_tier, true);
    await settle(db, L, l1, true, 100, 10);
    // M never answered: refused, nothing ledgered, and the turn may still try another provider.
    const m1 = await admit(db, M);
    await refused(() => gem(M, m1), 'PT412', 'ai_free_tier_consent_required');
    assert.equal(await rows(m1), 0, 'a refused reserve writes no row');
    const other = await reserve(db, M, randomUUID(), { turn: m1 });
    assert.equal(other.provider, 'anthropic', 'the next provider still reserves for the same turn');
    await settle(db, M, other.request_id, false);
    // Declined (first decision is a revoke), an older text, then a current grant, then withdrawn.
    await freeConsent(db, M, 'revoked');
    await refused(() => gem(M, m1), 'PT412', 'ai_free_tier_consent_required');
    await freeConsent(db, M, 'granted', 'ai-free-tier-test-review-0.9');
    await refused(() => gem(M, m1), 'PT412', 'ai_free_tier_consent_required');
    await freeConsent(db, M, 'granted');
    const m2 = randomUUID();
    assert.equal((await reserve(db, M, m2, { turn: m1, provider: 'gemini', model: GEM, freeAck: FREEV })).free_tier, true);
    await settle(db, M, m2, false);
    await freeConsent(db, M, 'revoked');
    const m3 = await admit(db, M);
    await refused(() => gem(M, m3), 'PT412', 'ai_free_tier_consent_required');
    // The Owner's acknowledgement is checked first: without a current mode the code stays ai_provider_not_acknowledged.
    await refused(() => gem(M, m3, { freeAck: null }), 'PT412', 'ai_provider_not_acknowledged');
    // Paid mode: no learner free-tier consent is needed (M has withdrawn).
    await setAck(db, O, 'gemini', 'paid_project', ACKV, FP);
    await setPrice(db, O, 'gemini', GEM, IN, OUT, await day(db), 1, SRC, { large: true });
    const paid = await reserve(db, M, randomUUID(), { turn: m3, provider: 'gemini', model: GEM });
    assert.deepEqual([paid.free_tier, paid.reserved_micro_usd > 0], [false, true]);
  } finally { await db.close(); }
});

test('mcy_ai_read_free_tier_test_state: mode on / ended / none from the Owner acknowledgement (key and text bound), the learner consent state and time; validated; service only', async () => {
  const { db } = await fixture();
  const FREEV = 'fixture-free-tier-test-1.0';
  const read = (a, fp = FP, ver = FREEV) => q(db, 'select public.mcy_ai_read_free_tier_test_state($1::uuid,$2,$3) as v', [a, fp, ver]);
  try {
    await ready(db);
    let r = await read(M);
    assert.deepEqual([r.mode, r.ends_at, r.ended_at, r.policy_version, r.consent.state, r.consent.at], ['none', null, null, FREE_CONSENT, 'none', null]);
    assert.equal((await read(L)).consent.state, 'granted');
    await setAck(db, O, 'gemini', 'privacy', ACKV, FP);
    await setAck(db, O, 'gemini', 'free_tier_test', FREEV, FP);
    r = await read(L);
    assert.equal(r.mode, 'on');
    const ends = await asAdmin(db, () => one(db, `select private.mcy_ai_free_tier_test_expires_at(acknowledged_at) as v from private.ai_provider_acknowledgements
      where ack_kind = 'free_tier_test' and revoked_at is null`));
    assert.equal(new Date(r.ends_at).getTime(), new Date(ends.v).getTime(), 'ends_at = acknowledged_at + 720 h');
    // Another key or text version: Edge is not using this test mode, so the learner is not asked (fail closed).
    assert.equal((await read(L, FP2)).mode, 'none');
    assert.equal((await read(L, FP, 'fixture-free-tier-test-2.0')).mode, 'none');
    assert.equal((await read(L, null, null)).mode, 'none');
    // Consent states: declined (revoke first), stale (older text), granted, withdrawn.
    await freeConsent(db, M, 'revoked');
    assert.equal((await read(M)).consent.state, 'declined');
    await freeConsent(db, M, 'granted', 'ai-free-tier-test-review-0.9');
    assert.equal((await read(M)).consent.state, 'stale');
    await freeConsent(db, M, 'granted');
    r = await read(M);
    assert.equal(r.consent.state, 'granted');
    assert.equal(typeof r.consent.at, 'string');
    await freeConsent(db, M, 'revoked');
    assert.equal((await read(M)).consent.state, 'withdrawn');
    // Ended: expired after 30 days, or withdrawn by the Owner (paid mode replaces it).
    await asAdmin(db, () => db.query(`update private.ai_provider_acknowledgements set acknowledged_at = clock_timestamp() - interval '31 days'
      where ack_kind = 'free_tier_test' and revoked_at is null`));
    r = await read(L);
    assert.deepEqual([r.mode, r.ends_at, typeof r.ended_at], ['ended', null, 'string']);
    await setAck(db, O, 'gemini', 'free_tier_test', FREEV, FP);
    assert.equal((await read(L)).mode, 'on', 'renewal: on again, consent kept (no re-ask)');
    assert.equal((await read(L)).consent.state, 'granted');
    await setAck(db, O, 'gemini', 'paid_project', ACKV, FP);
    r = await read(L);
    assert.equal(r.mode, 'ended');
    const revokedAt = await asAdmin(db, () => one(db, `select revoked_at as v from private.ai_provider_acknowledgements
      where ack_kind = 'free_tier_test' order by acknowledged_at desc limit 1`));
    assert.equal(new Date(r.ended_at).getTime(), new Date(revokedAt.v).getTime());
    // Validation and accounts.
    await refused(() => read(null), '22023', 'invalid_request');
    await refused(() => read(L, 'NOPE'), '22023', 'invalid_request');
    await refused(() => read(L, FP, 'Bad Version'), '22023', 'invalid_request');
    for (const u of [Z, N, B, D]) await refused(() => read(u), '42501');
    // Browser roles cannot call it.
    await db.exec('set role authenticated;');
    await refused(() => read(L), '42501');
    await db.exec('set role anon;');
    await refused(() => read(L), '42501');
    await db.exec('set role service_role;');
  } finally { await db.close(); }
});
