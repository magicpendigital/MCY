// Replays the migration chain applied on mcy-staging (ledger through 20261203141401), then 20261009181735 (the first file of the AI
// chain; 20261003031137 and 20261005004000 remain deliberately unapplied on staging and are NOT replayed), with staging's consent ACL,
// and then the LOCAL DRAFT 20261205090000_ai_free_tier_test_consent.sql LAST, with fictional people (example.test). Plan:
// plans/active/2026-12-05-ai-free-tier-consent.md (R3); Owner 5/12 (AI6 Bản A): a new optional purpose 'ai_free_tier_test' with text
// 'ai-free-tier-test-review-1.0', enforced at the authenticated write boundary (public.record_my_consent). Proves: unauthenticated,
// anonymous and stale-version calls write nothing; grant / decline / withdraw semantics; every other purpose keeps its old rules;
// the two reads return the new key; owner, ACL, security definer and search_path are kept; a drifted function or a second run is
// refused. Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const { assert, read, one, newDb, identity, aiChainFirst, stagingConsent, stagingConsentAcl } = require('./support/pglite-chain.cjs');

const stagingExtras = [aiChainFirst];
const consentLimit = '20261003031137_limit_my_consent_events.sql';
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
const candidate = '20261205090000_ai_free_tier_test_consent.sql';
const draft = '20261203183103_ai_providers_and_budget.sql';
const V = 'ai-free-tier-test-review-1.0';
const P = 'ai_free_tier_test';

const id = n => `a6000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const L = id(1), M = id(2);
const fns = ['public.record_my_consent(text,text,text,text,text,text)', 'public.get_my_consent_state()', 'public.get_my_consent_policy_versions()'];

const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
const asAdmin = async (db, fn) => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('reset role;'); } };
const record = (db, purpose, action, version, key = randomUUID()) =>
  q(db, 'select public.record_my_consent($1,$2,$3,$4,$5,$6) as v', [purpose, action, version, 'settings', key, 'web']);
const events = (db, u, purpose = P) => asAdmin(db, () => db.query(`select action, policy_version from private.consent_events
  where user_id = $1 and purpose = $2 order by occurred_at, created_at, id`, [u, purpose]).then(r => r.rows.map(x => `${x.action}:${x.policy_version}`)));
const fnMeta = db => q(db, `select jsonb_object_agg(f, jsonb_build_object('acl', coalesce(p.proacl::text, ''), 'definer', p.prosecdef,
  'owner', p.proowner::regrole::text, 'config', coalesce(array_to_string(p.proconfig, ','), ''))) as v
  from unnest($1::text[]) f join pg_proc p on p.oid = f::regprocedure`, [fns]);
const aclSnapshot = db => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || p.proowner::regrole::text || '|' || coalesce(array_to_string(p.proconfig, ','), '')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
) s`);
const defOf = (db, sig) => q(db, 'select pg_get_functiondef($1::regprocedure) as v', [sig]);

async function chainDb() {
  const db = await newDb();
  for (const f of later) await db.exec(read(f));
  await db.exec('alter default privileges in schema public grant all on functions to anon, authenticated, service_role;');
  await db.exec('alter default privileges in schema private grant all on functions to anon, authenticated, service_role;');
  await stagingConsentAcl(db);
  for (const f of stagingExtras) await db.exec(read(f));
  await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'learner.l.fictional@example.test',now()),($2,'learner.m.fictional@example.test',now())`, [L, M]);
  return db;
}

test('the rehearsal chain reproduces staging\'s learner consent boundary (read-only 5/12): same bodies (md5), ACL, comment, purposes, no grant cap', async () => {
  const db = await chainDb();
  try {
    for (const [i, f] of stagingConsent.fns.entries()) {
      assert.equal(await q(db, 'select md5(pg_get_functiondef($1::regprocedure)) as v', [f]), stagingConsent.md5[i], f);
      assert.equal(await q(db, 'select proacl::text as v from pg_proc where oid = $1::regprocedure', [f]), stagingConsent.acl, f);
    }
    assert.equal(await q(db, `select obj_description($1::regprocedure, 'pg_proc') as v`, [fns[0]]), stagingConsent.comment);
    assert.doesNotMatch(await defOf(db, fns[0]), /Consent event limit reached/);
    assert.equal(await q(db, `select to_regclass('private.consent_events_user_occurred_idx') is null as v`), true, 'no 20261003031137 index');
    assert.equal(await q(db, `select pg_get_constraintdef(oid) as v from pg_constraint where conname = 'consent_events_purpose_check'`),
      "CHECK ((purpose = ANY (ARRAY['terms'::text, 'privacy'::text, 'wellbeing_data'::text, 'ai_processing'::text, 'teacher_sharing'::text, 'notifications'::text, 'marketing'::text])))");
    assert.equal(await q(db, `select to_regprocedure('public.mcy_ai_read_admission_state(uuid)') is not null as v`), true, 'the AI chain starts with 20261009181735');
  } finally { await db.close(); }
});

test('before the migration the purpose does not exist (sanity), so what changes is really the migration', async () => {
  const db = await chainDb();
  try {
    await identity(db, L);
    await refused(() => record(db, P, 'granted', V), '22023', 'Unsupported consent purpose');
    const state = await q(db, 'select public.get_my_consent_state() as v');
    assert.equal(P in state, false);
  } finally { await db.close(); }
});

test('the migration keeps owner, ACL, security definer and search_path of the three functions and every other object; only the reviewed texts change', async () => {
  const db = await chainDb();
  try {
    const before = await aclSnapshot(db);
    const metaBefore = await fnMeta(db);
    const defsBefore = await Promise.all(fns.map(f => defOf(db, f)));
    await db.exec(read(candidate));
    assert.deepEqual(await aclSnapshot(db), before, 'no table, function or policy privilege changed');
    assert.deepEqual(await fnMeta(db), metaBefore);
    const defsAfter = await Promise.all(fns.map(f => defOf(db, f)));
    // record_my_consent: purpose list, the stale-version stop before the lock, the first-decline rule. Nothing else.
    const strip = d => d.replace(", 'ai_free_tier_test')", ')')
      .replace(/  -- Owner 5\/12 \(AI6\)[\s\S]*?end if;\n\n/, '')
      .replace("\n    and not (p_purpose = 'ai_free_tier_test' and v_current_action is null) then", ' then');
    assert.equal(strip(defsAfter[0]), defsBefore[0]);
    assert.ok(defsAfter[0].indexOf('consent_version_stale') < defsAfter[0].indexOf('pg_advisory_xact_lock'), 'stale version refused before the lock');
    for (const i of [1, 2]) assert.equal(defsAfter[i].replace(", ('ai_free_tier_test')", ''), defsBefore[i]);
    const check = await q(db, `select pg_get_constraintdef(oid) as v from pg_constraint where conname = 'consent_events_purpose_check'`);
    assert.match(check, /'ai_free_tier_test'/);
    // The ACL stays exactly staging's (authenticated and service_role; a service_role call has no auth.uid() and is refused 28000).
    for (const f of fns) assert.equal(await q(db, 'select proacl::text as v from pg_proc where oid = $1::regprocedure', [f]), stagingConsent.acl, f);
    assert.equal(await q(db, `select has_function_privilege('anon',$1,'EXECUTE') as v`, [fns[0]]), false, 'anon');
    assert.equal(await q(db, `select has_function_privilege('authenticated',$1,'EXECUTE') as v`, [fns[0]]), true);
    assert.equal(await q(db, `select obj_description($1::regprocedure, 'pg_proc') as v`, [fns[0]]),
      `${stagingConsent.comment} ai_free_tier_test: grants need the current text version (PT409 consent_version_stale) and a first decline is recorded.`);
    assert.doesNotMatch(await q(db, `select obj_description($1::regprocedure, 'pg_proc') as v`, [fns[0]]), /caps|20 per/, 'the comment claims no cap');
    assert.equal(await q(db, `select exists(select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
      where p.oid = $1::regprocedure and a.grantee = 0 and a.privilege_type = 'EXECUTE') as v`, [fns[0]]), false, 'PUBLIC');
  } finally { await db.close(); }
});

test('write boundary: unauthenticated and anonymous calls write nothing; a grant needs the current text (PT409 consent_version_stale); grant, decline once, withdraw', async () => {
  const db = await chainDb();
  try {
    await db.exec(read(candidate));
    // No identity: the authenticated role without a subject.
    await db.exec(`set role authenticated; set request.jwt.claim.sub=''; set request.jwt.claim.role='authenticated';`);
    await refused(() => record(db, P, 'granted', V), '28000', 'Authentication required');
    await db.exec('set role anon;');
    await refused(() => record(db, P, 'granted', V), '42501');
    // service_role holds EXECUTE on staging, but has no subject: refused before any write.
    await db.exec(`reset role; set role service_role; set request.jwt.claim.sub=''; set request.jwt.claim.role='service_role';`);
    await refused(() => record(db, P, 'granted', V), '28000', 'Authentication required');
    await db.exec('reset role;');
    assert.deepEqual(await events(db, L), []);

    await identity(db, L);
    await refused(() => record(db, P, 'granted', 'ai-free-tier-test-review-0.9'), 'PT409', 'consent_version_stale');
    await refused(() => record(db, P, 'granted', 'ai-processing-review-1.0'), 'PT409', 'consent_version_stale');
    assert.deepEqual(await events(db, L), [], 'a stale grant writes nothing');
    // First decision "không đồng ý" is recorded once; a second decline writes nothing.
    const declined = await record(db, P, 'revoked', V);
    assert.equal(typeof declined, 'string');
    assert.equal(await record(db, P, 'revoked', V), null);
    assert.deepEqual(await events(db, L), [`revoked:${V}`]);
    let state = await q(db, 'select public.get_my_consent_state() as v');
    assert.equal(state[P], false);
    // Grant, then withdraw, then a repeated withdraw writes nothing.
    const key = randomUUID();
    const granted = await record(db, P, 'granted', V, key);
    assert.equal(await record(db, P, 'granted', V, key), granted, 'idempotent repeat returns the same event');
    state = await q(db, 'select public.get_my_consent_state() as v');
    assert.equal(state[P], true);
    assert.equal((await q(db, 'select public.get_my_consent_policy_versions() as v'))[P], V);
    assert.equal(typeof await record(db, P, 'revoked', V), 'string');
    assert.equal(await record(db, P, 'revoked', V), null);
    assert.deepEqual(await events(db, L), [`revoked:${V}`, `granted:${V}`, `revoked:${V}`]);
    // A withdrawal may name any well-formed version (a learner on an older build can always say no).
    await record(db, P, 'granted', V);
    assert.equal(typeof await record(db, P, 'revoked', 'ai-free-tier-test-review-0.9'), 'string');
    // The actor comes from the JWT only: L's events never land on M.
    assert.deepEqual(await events(db, M), []);
    await identity(db, M);
    assert.equal((await q(db, 'select public.get_my_consent_state() as v'))[P], false);
  } finally { await db.close(); }
});

test('every other purpose keeps its old rules: a revoke without a grant writes nothing, any version may be granted, unknown purposes refused', async () => {
  const db = await chainDb();
  try {
    await db.exec(read(candidate));
    await identity(db, L);
    for (const purpose of ['ai_processing', 'marketing', 'notifications', 'teacher_sharing', 'wellbeing_data']) {
      assert.equal(await record(db, purpose, 'revoked', `${purpose}-review-0.1`), null, purpose);
    }
    assert.equal(typeof await record(db, 'ai_processing', 'granted', 'any-version-0.1'), 'string');
    await refused(() => record(db, 'ai_free_tier', 'granted', V), '22023', 'Unsupported consent purpose');
    const state = await q(db, 'select public.get_my_consent_state() as v');
    assert.deepEqual(Object.keys(state).sort(), ['ai_free_tier_test', 'ai_processing', 'marketing', 'notifications', 'privacy', 'teacher_sharing', 'terms', 'wellbeing_data']);
    // Staging's boundary has no grant cap (20261003031137 is not applied there) and this migration adds none: after 20 more
    // grants within 24 h the new purpose can still be granted.
    for (let i = 0; i < 20; i += 1) await record(db, 'marketing', 'granted', 'marketing-review-0.1');
    assert.equal(typeof await record(db, P, 'granted', V), 'string', 'no cap on staging\'s chain');
  } finally { await db.close(); }
});

test('drift guard: a changed purpose check, write boundary or read stops it before it changes anything; a second run is refused', async () => {
  const cases = [
    ['purpose check', `alter table private.consent_events drop constraint consent_events_purpose_check;
      alter table private.consent_events add constraint consent_events_purpose_check check (purpose in ('terms','privacy'));`, /drift in consent_events_purpose_check/],
    ['write boundary revoke rule', `do $x$ begin execute replace(pg_get_functiondef('public.record_my_consent(text,text,text,text,text,text)'::regprocedure),
      'v_current_action is distinct from ''granted'' then', 'v_current_action is distinct from ''granted'' and true then'); end $x$;`, /drift in public\.record_my_consent/],
    ['write boundary lock', `do $x$ begin execute replace(pg_get_functiondef('public.record_my_consent(text,text,text,text,text,text)'::regprocedure),
      '  perform pg_catalog.pg_advisory_xact_lock(', '  perform  pg_catalog.pg_advisory_xact_lock('); end $x$;`, /drift in public\.record_my_consent/],
    ['state read', `do $x$ begin execute replace(pg_get_functiondef('public.get_my_consent_state()'::regprocedure),
      '(''teacher_sharing''), (''notifications''), (''marketing'')', '(''teacher_sharing''),(''notifications''),(''marketing'')'); end $x$;`, /drift in public\.get_my_consent_state/],
    // A change outside the patched texts (the snippets still occur once) is refused by the md5 anchor to staging's body.
    ['write boundary elsewhere', `do $x$ begin execute replace(pg_get_functiondef('public.record_my_consent(text,text,text,text,text,text)'::regprocedure),
      'Invalid consent event metadata', 'Invalid consent metadata'); end $x$;`, /drift in public\.record_my_consent \(definition differs from staging/],
    ['policy versions read elsewhere', `do $x$ begin execute replace(pg_get_functiondef('public.get_my_consent_policy_versions()'::regprocedure),
      'limit 1', 'limit 2'); end $x$;`, /drift in public\.get_my_consent_policy_versions/],
    // Unsupported chain: one that has the 20261003031137 grant-cap body (never on staging, never rehearsed for this patch).
    ['20261003031137 applied', read(consentLimit), /20261003031137 grant-cap body; this chain is not supported/],
  ];
  for (const [name, change, message] of cases) {
    const db = await chainDb();
    try {
      await db.exec(change);
      const before = await Promise.all(fns.map(f => defOf(db, f)));
      await assert.rejects(db.exec(read(candidate)), message, name);
      assert.deepEqual(await Promise.all(fns.map(f => defOf(db, f))), before, `${name}: nothing changed`);
      assert.doesNotMatch(await q(db, `select pg_get_constraintdef(oid) as v from pg_constraint where conname = 'consent_events_purpose_check'`), /ai_free_tier_test/);
    } finally { await db.close(); }
  }
  const db = await chainDb();
  try {
    await db.exec(read(candidate));
    await assert.rejects(db.exec(read(candidate)), /already applied/);
  } finally { await db.close(); }
});

test('the migration applies before or after the AI gateway draft, and the draft reads the learner consent it records', async () => {
  for (const order of [[draft, candidate], [candidate, draft]]) {
    const db = await chainDb();
    try {
      for (const f of order) await db.exec(read(f));
      await identity(db, L);
      await record(db, P, 'granted', V);
      await db.exec('reset role;');
      assert.equal(await q(db, 'select private.mcy_ai_free_tier_consent_current($1::uuid) as v', [L]), true, order.join(' then '));
      assert.equal(await q(db, 'select private.mcy_ai_free_tier_consent_current($1::uuid) as v', [M]), false);
    } finally { await db.close(); }
  }
});
