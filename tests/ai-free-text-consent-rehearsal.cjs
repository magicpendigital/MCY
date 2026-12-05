// Replays the migration chain applied on mcy-staging (ledger through 20261203141401), then 20261009181735 (the first file of the AI
// chain; 20261003031137 and 20261005004000 remain deliberately unapplied on staging and are NOT replayed) with staging's consent
// ACL, then the LOCAL DRAFT 20261205090000 (free-tier test consent, which this one builds on) and then the LOCAL DRAFT
// 20261205150000_ai_free_text_consent.sql, with fictional people (example.test). Plan: plans/active/2026-12-05-ai-s9-layer3b.md (R3).
// Proves: unauthenticated, anonymous and stale-version calls write nothing; grant / decline once / withdraw; every other purpose
// (ai_processing and ai_free_tier_test included) keeps its rules; the reads return the new key; the service-only read answers only
// service_role, re-checks the actor and reports granted/stale/withdrawn/declined/none; owner, ACL, security definer and search_path
// are kept; a drifted function, a missing 090000 or a second run is refused; any order with the gateway draft (20261203183103)
// and the layer-2 catalogue draft (20261205120000) works. The version 'ai-free-text-review-1.0' is a placeholder, not Owner-approved.
// Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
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
const freeTier = '20261205090000_ai_free_tier_test_consent.sql';
const candidate = '20261205150000_ai_free_text_consent.sql';
const gateway = '20261203183103_ai_providers_and_budget.sql';
const layer2 = '20261205120000_ai_layer2_catalog.sql';
const V = 'ai-free-text-review-1.0';
const P = 'ai_free_text';
const FT = 'ai_free_tier_test';
const FTV = 'ai-free-tier-test-review-1.0';
const READ = 'public.mcy_ai_read_free_text_consent_state(uuid)';

const id = n => `a9000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const L = id(1), M = id(2), U = id(3), B = id(4), D = id(5), X = id(6);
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
const readState = (db, u) => asAdmin(db, async () => { await db.exec('set role service_role;'); return q(db, `select ${READ.replace('(uuid)', '($1::uuid)')} as v`, [u]); });

async function chainDb({ withFreeTier = true } = {}) {
  const db = await newDb();
  for (const f of later) await db.exec(read(f));
  await db.exec('alter default privileges in schema public grant all on functions to anon, authenticated, service_role;');
  await db.exec('alter default privileges in schema private grant all on functions to anon, authenticated, service_role;');
  await stagingConsentAcl(db);
  for (const f of stagingExtras) await db.exec(read(f));
  await db.query(`insert into auth.users(id,email,email_confirmed_at,banned_until,deleted_at) values
    ($1,'learner.l.fictional@example.test',now(),null,null),($2,'learner.m.fictional@example.test',now(),null,null),
    ($3,'learner.u.fictional@example.test',null,null,null),($4,'learner.b.fictional@example.test',now(),now() + interval '1 day',null),
    ($5,'learner.d.fictional@example.test',now(),null,now())`, [L, M, U, B, D]);
  if (withFreeTier) await db.exec(read(freeTier));
  return db;
}

test('before the migration the purpose and the read do not exist (sanity), so what changes is really the migration', async () => {
  const db = await chainDb();
  try {
    await identity(db, L);
    await refused(() => record(db, P, 'granted', V), '22023', 'Unsupported consent purpose');
    assert.equal(P in await q(db, 'select public.get_my_consent_state() as v'), false);
    await db.exec('reset role;');
    assert.equal(await q(db, `select to_regprocedure($1) is null as v`, [READ]), true);
  } finally { await db.close(); }
});

test('only the reviewed texts change; owner, ACL, security definer and search_path of the three functions and every other object are kept', async () => {
  const db = await chainDb();
  try {
    const before = await aclSnapshot(db);
    const metaBefore = await fnMeta(db);
    const defsBefore = await Promise.all(fns.map(f => defOf(db, f)));
    await db.exec(read(candidate));
    const after = await aclSnapshot(db);
    const added = Object.keys(after).filter(k => !(k in before)).sort();
    assert.deepEqual(added, ['fn:private.mcy_ai_free_text_consent_current(p_actor uuid)', 'fn:public.mcy_ai_read_free_text_consent_state(p_actor_id uuid)']);
    for (const k of Object.keys(before)) assert.equal(after[k], before[k], `${k} unchanged`);
    assert.deepEqual(await fnMeta(db), metaBefore);
    const defsAfter = await Promise.all(fns.map(f => defOf(db, f)));
    const strip = d => d.replace(", 'ai_free_tier_test', 'ai_free_text')", ", 'ai_free_tier_test')")
      .replace(/  -- S9 \(layer 3b\)[\s\S]*?end if;\n\n/, '')
      .replace("p_purpose in ('ai_free_tier_test', 'ai_free_text') and v_current_action is null", "p_purpose = 'ai_free_tier_test' and v_current_action is null");
    assert.equal(strip(defsAfter[0]), defsBefore[0]);
    assert.ok(defsAfter[0].indexOf("p_policy_version <> 'ai-free-text-review-1.0'") < defsAfter[0].indexOf('pg_advisory_xact_lock'), 'stale version refused before the lock');
    for (const i of [1, 2]) assert.equal(defsAfter[i].replace(", ('ai_free_text')", ''), defsBefore[i]);
    assert.match(await q(db, `select pg_get_constraintdef(oid) as v from pg_constraint where conname = 'consent_events_purpose_check'`), /'ai_free_text'/);
    // The write boundary: authenticated only. The new read: service_role only, PUBLIC never; the helper: nobody.
    assert.equal(await q(db, `select has_function_privilege('authenticated',$1,'EXECUTE') as v`, [fns[0]]), true);
    for (const f of fns) assert.equal(await q(db, 'select proacl::text as v from pg_proc where oid = $1::regprocedure', [f]), stagingConsent.acl, f);
    assert.equal(await q(db, `select obj_description($1::regprocedure, 'pg_proc') as v`, [fns[0]]),
      `${stagingConsent.comment} ai_free_tier_test and ai_free_text: grants need the current text version (PT409 consent_version_stale) and a first decline is recorded.`);
    for (const role of ['anon', 'authenticated']) assert.equal(await q(db, `select has_function_privilege($1,$2,'EXECUTE') as v`, [role, READ]), false, role);
    assert.equal(await q(db, `select has_function_privilege('service_role',$1,'EXECUTE') as v`, [READ]), true);
    for (const role of ['anon', 'authenticated', 'service_role']) assert.equal(await q(db, `select has_function_privilege($1,'private.mcy_ai_free_text_consent_current(uuid)','EXECUTE') as v`, [role]), false, role);
    for (const sig of [READ, 'private.mcy_ai_free_text_consent_current(uuid)']) {
      assert.equal(await q(db, `select exists(select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
        where p.oid = $1::regprocedure and a.grantee = 0 and a.privilege_type = 'EXECUTE') as v`, [sig]), false, `PUBLIC on ${sig}`);
    }
    const meta = await q(db, `select jsonb_build_object('definer', prosecdef, 'config', array_to_string(proconfig, ',')) as v from pg_proc where oid = $1::regprocedure`, [READ]);
    assert.deepEqual(meta, { definer: true, config: 'search_path=""' });
    // No table was created; consent_events keeps RLS and its grants (checked by the snapshot above), TRUNCATE included.
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal(await q(db, `select has_table_privilege($1,'private.consent_events','TRUNCATE') as v`, [role]), false, role);
    }
  } finally { await db.close(); }
});

test('write boundary: unauthenticated and anonymous calls write nothing; a grant needs the current text (PT409 consent_version_stale); decline once, grant, withdraw', async () => {
  const db = await chainDb();
  try {
    await db.exec(read(candidate));
    await db.exec(`set role authenticated; set request.jwt.claim.sub=''; set request.jwt.claim.role='authenticated';`);
    await refused(() => record(db, P, 'granted', V), '28000', 'Authentication required');
    await db.exec('set role anon;');
    await refused(() => record(db, P, 'granted', V), '42501');
    assert.deepEqual(await events(db, L), []);

    await identity(db, L);
    for (const stale of ['ai-free-text-review-0.9', 'ai-processing-review-1.0', FTV]) await refused(() => record(db, P, 'granted', stale), 'PT409', 'consent_version_stale');
    assert.deepEqual(await events(db, L), [], 'a stale grant writes nothing');
    assert.equal(typeof await record(db, P, 'revoked', V), 'string', 'a first decline is recorded');
    assert.equal(await record(db, P, 'revoked', V), null, 'a second decline writes nothing');
    assert.equal((await q(db, 'select public.get_my_consent_state() as v'))[P], false);
    const key = randomUUID();
    const granted = await record(db, P, 'granted', V, key);
    assert.equal(await record(db, P, 'granted', V, key), granted, 'idempotent repeat returns the same event');
    assert.equal((await q(db, 'select public.get_my_consent_state() as v'))[P], true);
    assert.equal((await q(db, 'select public.get_my_consent_policy_versions() as v'))[P], V);
    assert.equal(typeof await record(db, P, 'revoked', V), 'string');
    assert.equal(await record(db, P, 'revoked', V), null);
    assert.deepEqual(await events(db, L), [`revoked:${V}`, `granted:${V}`, `revoked:${V}`]);
    assert.deepEqual(await events(db, M), [], 'the actor comes from the JWT only');
  } finally { await db.close(); }
});

test('every other purpose keeps its rules: ai_processing is untouched, the free-tier test consent keeps its own version and first-decline rule', async () => {
  const db = await chainDb();
  try {
    await db.exec(read(candidate));
    await identity(db, L);
    for (const purpose of ['ai_processing', 'marketing', 'notifications', 'teacher_sharing', 'wellbeing_data']) assert.equal(await record(db, purpose, 'revoked', `${purpose}-review-0.1`), null, purpose);
    assert.equal(typeof await record(db, 'ai_processing', 'granted', 'ai-processing-review-1.0'), 'string');
    assert.equal(typeof await record(db, 'ai_processing', 'granted', 'any-version-0.1'), 'string', 'ai_processing accepts any version, as before');
    await refused(() => record(db, FT, 'granted', V), 'PT409', 'consent_version_stale');
    assert.equal(typeof await record(db, FT, 'revoked', FTV), 'string', 'free-tier first decline still recorded');
    assert.equal(typeof await record(db, FT, 'granted', FTV), 'string');
    await refused(() => record(db, 'ai_free', 'granted', V), '22023', 'Unsupported consent purpose');
    const state = await q(db, 'select public.get_my_consent_state() as v');
    assert.deepEqual(Object.keys(state).sort(), ['ai_free_text', 'ai_free_tier_test', 'ai_processing', 'marketing', 'notifications', 'privacy', 'teacher_sharing', 'terms', 'wellbeing_data']);
    assert.equal(state[FT], true); assert.equal(state[P], false);
    // Staging's boundary has no grant cap (20261003031137 is not applied there) and this migration adds none.
    for (let i = 0; i < 20; i += 1) await record(db, 'marketing', 'granted', 'marketing-review-0.1');
    assert.equal(typeof await record(db, P, 'granted', V), 'string', 'no cap on staging\'s chain');
  } finally { await db.close(); }
});

test('service-only read: states granted / stale / withdrawn / declined / none, actor re-checked inside, no learner caller', async () => {
  const db = await chainDb();
  try {
    await db.exec(read(candidate));
    const state = async u => (await readState(db, u)).consent.state;
    assert.deepEqual(await readState(db, L), { policy_version: V, consent: { state: 'none', at: null } });
    await identity(db, L); await record(db, P, 'revoked', V);
    assert.equal(await state(L), 'declined');
    await identity(db, L); await record(db, P, 'granted', V);
    assert.equal(await state(L), 'granted');
    assert.match((await readState(db, L)).consent.at, /^\d{4}-\d{2}-\d{2}T/);
    await identity(db, L); await record(db, P, 'revoked', V);
    assert.equal(await state(L), 'withdrawn');
    // A grant of an older text (written before the text changed) reads as stale, never as granted.
    await asAdmin(db, () => db.query(`insert into private.consent_events(user_id, purpose, action, policy_version, source, evidence, idempotency_key, occurred_at)
      values ($1, 'ai_free_text', 'granted', 'ai-free-text-review-0.9', 'settings', '{"channel":"web"}'::jsonb, $2, now())`, [M, randomUUID()]));
    assert.equal(await state(M), 'stale');
    await asAdmin(db, async () => {
      assert.equal(await q(db, 'select private.mcy_ai_free_text_consent_current($1::uuid) as v', [M]), false);
      assert.equal(await q(db, 'select private.mcy_ai_free_text_consent_current($1::uuid) as v', [L]), false);
    });
    for (const [u, message] of [[U, 'account_blocked'], [B, 'account_blocked'], [D, 'account_blocked'], [X, 'actor_required']]) {
      await assert.rejects(readState(db, u), e => e.code === '42501' && e.message === message, u);
    }
    await assert.rejects(readState(db, null), e => e.code === '22023');
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role};`);
      await assert.rejects(db.query(`select ${READ.replace('(uuid)', '($1::uuid)')}`, [L]), e => e.code === '42501', role);
      await db.exec('reset role;');
    }
  } finally { await db.close(); }
});

test('drift guard: a changed purpose check, write boundary or read, or a missing 090000, stops it before it changes anything; a second run is refused', async () => {
  const cases = [
    ['purpose check', `alter table private.consent_events drop constraint consent_events_purpose_check;
      alter table private.consent_events add constraint consent_events_purpose_check check (purpose in ('terms','privacy'));`, /drift in consent_events_purpose_check/],
    ['write boundary first-decline rule', `do $x$ begin execute replace(pg_get_functiondef('public.record_my_consent(text,text,text,text,text,text)'::regprocedure),
      'and not (p_purpose = ''ai_free_tier_test'' and v_current_action is null) then', 'and true then'); end $x$;`, /drift in public\.record_my_consent/],
    ['write boundary lock', `do $x$ begin execute replace(pg_get_functiondef('public.record_my_consent(text,text,text,text,text,text)'::regprocedure),
      '  perform pg_catalog.pg_advisory_xact_lock(', '  perform  pg_catalog.pg_advisory_xact_lock('); end $x$;`, /drift in public\.record_my_consent/],
    ['write boundary free-tier stale check', `do $x$ begin execute replace(pg_get_functiondef('public.record_my_consent(text,text,text,text,text,text)'::regprocedure),
      'p_policy_version <> ''ai-free-tier-test-review-1.0''', 'p_policy_version <> ''ai-free-tier-test-review-1.1'''); end $x$;`, /drift in public\.record_my_consent/],
    ['policy versions read', `do $x$ begin execute replace(pg_get_functiondef('public.get_my_consent_policy_versions()'::regprocedure),
      '(''marketing''), (''ai_free_tier_test'')', '(''marketing''),(''ai_free_tier_test'')'); end $x$;`, /drift in public\.get_my_consent_policy_versions/],
    // A change outside the patched texts (every snippet still occurs once) is refused by the md5 anchor.
    ['write boundary elsewhere', `do $x$ begin execute replace(pg_get_functiondef('public.record_my_consent(text,text,text,text,text,text)'::regprocedure),
      'Invalid consent event metadata', 'Invalid consent metadata'); end $x$;`, /drift in public\.record_my_consent \(definition differs from the 20261205090000 result/],
    ['state read elsewhere', `do $x$ begin execute replace(pg_get_functiondef('public.get_my_consent_state()'::regprocedure),
      'coalesce(l.action = ''granted'', false)', 'coalesce(l.action = ''granted'', null)'); end $x$;`, /drift in public\.get_my_consent_state/],
    // Unsupported chain: a body with the 20261003031137 grant cap (never on staging, never rehearsed for this patch).
    ['grant-cap body', `do $x$ begin execute replace(pg_get_functiondef('public.record_my_consent(text,text,text,text,text,text)'::regprocedure),
      E'    return null;\\n  end if;\\n', E'    return null;\\n  end if;\\n  if false then raise exception using errcode = ''54000'', message = ''Consent event limit reached''; end if;\\n'); end $x$;`,
      /20261003031137 grant-cap body; this chain is not supported/],
  ];
  for (const [name, change, message] of cases) {
    const db = await chainDb();
    try {
      await db.exec(change);
      const before = await Promise.all(fns.map(f => defOf(db, f)));
      await assert.rejects(db.exec(read(candidate)), message, name);
      assert.deepEqual(await Promise.all(fns.map(f => defOf(db, f))), before, `${name}: nothing changed`);
      assert.doesNotMatch(await q(db, `select pg_get_constraintdef(oid) as v from pg_constraint where conname = 'consent_events_purpose_check'`), /ai_free_text/);
      assert.equal(await q(db, `select to_regprocedure($1) is null as v`, [READ]), true, `${name}: no read created`);
    } finally { await db.close(); }
  }
  const missing = await chainDb({ withFreeTier: false });
  try { await assert.rejects(missing.exec(read(candidate)), /drift in consent_events_purpose_check/, 'needs 20261205090000 first'); } finally { await missing.close(); }
  // A chain with 20261003031137 (not staging's) is refused by both consent drafts; nothing changes.
  const capped = await chainDb({ withFreeTier: false });
  try {
    await capped.exec(read(consentLimit));
    const before = await Promise.all(fns.map(f => defOf(capped, f)));
    await assert.rejects(capped.exec(read(freeTier)), /20261003031137 grant-cap body; this chain is not supported/);
    await assert.rejects(capped.exec(read(candidate)), /drift in consent_events_purpose_check/);
    assert.deepEqual(await Promise.all(fns.map(f => defOf(capped, f))), before, '20261003031137 chain: nothing changed');
  } finally { await capped.close(); }
  const db = await chainDb();
  try {
    await db.exec(read(candidate));
    await assert.rejects(db.exec(read(candidate)), /already applied/);
  } finally { await db.close(); }
});

test('every order with the gateway draft and the layer-2 catalogue draft applies, and both consents work afterwards', async () => {
  const orders = [[gateway, layer2, candidate], [gateway, candidate, layer2], [candidate, gateway, layer2], [layer2, candidate, gateway], [candidate, layer2, gateway], [layer2, gateway, candidate]];
  for (const order of orders) {
    const db = await chainDb();
    try {
      for (const f of order) await db.exec(read(f));
      await identity(db, L);
      await record(db, P, 'granted', V);
      await record(db, FT, 'granted', FTV);
      assert.equal((await readState(db, L)).consent.state, 'granted', order.join(' then '));
      assert.equal((await readState(db, M)).consent.state, 'none');
      await db.exec('reset role;');
      assert.equal(await q(db, 'select private.mcy_ai_free_tier_consent_current($1::uuid) as v', [L]), true, order.join(' then '));
      assert.equal(await q(db, 'select private.mcy_ai_free_text_consent_current($1::uuid) as v', [L]), true, order.join(' then '));
    } finally { await db.close(); }
  }
});
