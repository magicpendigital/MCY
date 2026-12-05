// Replays the migration chain applied on mcy-staging (ledger through 20261203141401), then 20261205110955 (the first file of the AI
// chain; 20261003031137 and 20261005004000 remain deliberately unapplied on staging and are NOT replayed) with staging's consent
// ACL, then the LOCAL DRAFT 20261205111538_ai_layer2_catalog.sql LAST (alone, and next to the two other unapplied AI drafts in either order), with
// fictional people (example.test). Plan: plans/active/2026-12-05-ai-s7-layer2.md (R3). Proves: the draft only adds; it seeds nothing
// (the catalog the Edge reads is empty); only the Owner sets or lists it, identity re-checked; API roles reach neither the tables nor
// the functions; a lesson can be switched on only for an Owner-approved version and reaches the Edge only while that version is
// approved and shown; labels are enum-only; turning off keeps the labels for audit; 100 changes per 24 h; no review record is ever
// written. Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const { assert, read, one, newDb, aiChainFirst, stagingConsentAcl } = require('./support/pglite-chain.cjs');

const stagingExtras = [aiChainFirst];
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
const candidate = '20261205111538_ai_layer2_catalog.sql';
const drafts = ['20261205111355_ai_providers_and_budget.sql', '20261205111434_ai_free_tier_test_consent.sql'];

const id = n => `a7000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const O = id(1), T = id(2), L = id(3);
// The current Chút versions the Edge passes (supabase/functions/_shared/layer2Catalog.ts CHUT_SEQUENCES; tests/ai-layer2.test.mjs
// checks those against src). Fictional older versions stand for a code rollback.
const CHUT = { 'chut-back': '175c123ea1f8dfe03a4fd74c1fdbbda87e704037f1d8ade4d26e78c45ee71001', 'chut-hips-legs': 'a93bc2ae8ee9e60b2b3b309d30802ecc8fbdf9c5e07c5e6f2c38b67c135a8091',
  'chut-neck-shoulders': '2050143042e5e4662d835c3e8521fc3741c2a8ab1fc90729511a431a929654a2', 'chut-whole-body': '729437941ccdf781f77417dc90b20d1ac47710e6a50510d298ff7fabd66a1789' };
const lesson = { youtubeId: 'AAAAAAAAAAA', summary: 'Fictional lesson summary', durationLabel: '4:30', orientation: 'portrait' };
const META = { locale: 'vi-VN', durationSeconds: 270, pace: 'slow', guidance: 'more', floorContact: false, energy: ['Thấp'], intents: ['Thả lỏng'], regionCodes: ['neck'] };

const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
const save = (db, actor, item, kind, title, payload, seq) => q(db, 'select public.mcy_content_save_version($1::uuid,$2,$3,$4,$5::jsonb,$6::int) as v', [actor, item, kind, title, JSON.stringify(payload), seq]);
const submit = (db, actor, item, seq) => q(db, 'select public.mcy_content_submit($1::uuid,$2,$3::int) as v', [actor, item, seq]);
const review = (db, item, seq, revision) => q(db, `select public.mcy_content_review_item($1::uuid,$2,$3::int,$4::int,'approved','Fictional qualification text','Fictional review basis text','Fictional rights basis text',$5::jsonb) as v`,
  [O, item, seq, revision, JSON.stringify(Object.fromEntries(['accessibility', 'actualDurationChecked', 'audienceScope', 'contentAccuracy', 'expertiseConfirmed', 'rightsConfirmed', 'stopGuidance', 'vietnameseAudioReady'].map(k => [k, true])))]);
const show = (db, item, seq = 1, on = true) => q(db, 'select public.mcy_content_set_visibility($1::uuid,$2,$3::int,$4) as v', [O, item, seq, on]);
const set = (db, actor, kind, item, seq, version, on, meta) => q(db, 'select public.mcy_ai_layer2_set($1::uuid,$2,$3,$4::int,$5,$6::boolean,$7::jsonb) as v',
  [actor, kind, item, seq, version, on, meta === null || meta === undefined ? null : JSON.stringify(meta)]);
const list = (db, actor, versions = CHUT) => q(db, 'select public.mcy_ai_layer2_list($1::uuid,$2::jsonb) as v', [actor, versions === null ? null : JSON.stringify(versions)]);
const catalog = (db, versions = CHUT) => q(db, 'select public.mcy_ai_layer2_catalog($1::jsonb) as v', [versions === null ? null : JSON.stringify(versions)]);
const reviewCount = async db => { await db.exec('reset role;'); try { return Number(await q(db, 'select count(*) as v from private.mcy_content_review_states')); } finally { await db.exec('set role service_role;'); } };

const aclSnapshot = db => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
) s`);

async function chainDb(first = []) {
  const db = await newDb();
  for (const f of later) await db.exec(read(f));
  await db.exec('alter default privileges in schema public grant all on functions to anon, authenticated, service_role;');
  await db.exec('alter default privileges in schema private grant all on functions to anon, authenticated, service_role;');
  await stagingConsentAcl(db);
  for (const f of stagingExtras) await db.exec(read(f));
  for (const f of first) await db.exec(read(f));
  return db;
}
async function people(db) {
  for (const u of [O, T, L]) await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())', [u, `fictional-${u.slice(-1)}@example.test`]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture'),($2,'teacher','global','Fictional fixture')`, [O, T]);
  await db.query(`insert into public.teachers(user_id,public_name,active) values($1,'Fictional teacher T',true)`, [T]);
  await db.exec('set role service_role;');
}
async function fixture() { const db = await chainDb(); await db.exec(read(candidate)); await people(db); return db; }
// A teacher lesson, version 1 submitted; approve / show it as each test needs.
const draftLesson = async db => { const a = await save(db, T, null, 'video_lesson', 'Lesson A', lesson, 0); await submit(db, T, a.item_id, 1); return a.item_id; };

test('the draft only adds two private tables, a sequence and five functions; the three RPCs are service_role-only definers with an empty search_path', async () => {
  const db = await chainDb();
  try {
    const before = await aclSnapshot(db);
    await db.exec(read(candidate));
    const after = await aclSnapshot(db);
    const added = Object.keys(after).filter(k => !(k in before)).sort();
    assert.deepEqual(added, ['fn:private.mcy_ai_layer2_chut_versions_valid(p jsonb)', 'fn:private.mcy_ai_layer2_meta_valid(p_meta jsonb)', 'fn:public.mcy_ai_layer2_catalog(p_chut_versions jsonb)', 'fn:public.mcy_ai_layer2_list(p_actor_id uuid, p_chut_versions jsonb)',
      'fn:public.mcy_ai_layer2_set(p_actor_id uuid, p_kind text, p_item_id text, p_seq integer, p_content_version text, p_eligible boolean, p_meta jsonb)',
      'rel:private.mcy_ai_layer2_catalog', 'rel:private.mcy_ai_layer2_events', 'rel:private.mcy_ai_layer2_events_id_seq']);
    assert.deepEqual(Object.keys(before).filter(k => !(k in after)), []);
    assert.deepEqual(Object.keys(after).filter(k => k in before && after[k] !== before[k]), [], 'no existing ACL, RLS or search_path changed');
    for (const k of added.filter(k => k.startsWith('fn:public.'))) assert.match(after[k], /^\{postgres=X\/postgres,service_role=X\/postgres\}\|true\|search_path=""$/, k);
    for (const k of ['fn:private.mcy_ai_layer2_meta_valid(p_meta jsonb)', 'fn:private.mcy_ai_layer2_chut_versions_valid(p jsonb)']) assert.match(after[k], /^\{postgres=X\/postgres\}\|false\|search_path=""$/, k);
    for (const t of ['rel:private.mcy_ai_layer2_catalog', 'rel:private.mcy_ai_layer2_events']) assert.match(after[t], /^\{postgres=arwdDxtm\/postgres\}\|rls=true$/, t);
    assert.match(after['rel:private.mcy_ai_layer2_events_id_seq'], /^\{postgres=rwU\/postgres\}\|rls=false$/);
    // PUBLIC holds nothing on any new function; no TRUNCATE for anyone but the owner.
    assert.equal(await q(db, `select count(*) as v from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
      where p.proname like 'mcy_ai_layer2_%' and a.grantee = 0`), 0);
    for (const role of ['anon', 'authenticated', 'service_role']) for (const t of ['private.mcy_ai_layer2_catalog', 'private.mcy_ai_layer2_events'])
      for (const priv of ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) assert.equal(await q(db, 'select has_table_privilege($1,$2,$3) as v', [role, t, priv]), false, `${role} ${priv} ${t}`);
    await refused(() => db.exec(read(candidate)), '42P07'); // a second run fails at the first table
  } finally { await db.close(); }
});

test('it seeds nothing: the catalog the Edge reads is empty even with approved, shown lessons', async () => {
  const db = await fixture();
  try {
    const a = await draftLesson(db); await review(db, a, 1, 0); await show(db, a);
    assert.deepEqual(await catalog(db), []);
    assert.deepEqual(await list(db, O), { rows: [], truncated: false, events: [] });
  } finally { await db.close(); }
});

test('a Chút entry counts only at the version the Edge plays now: after a code rollback the older row is used, a stale row is never effective', async () => {
  const db = await fixture();
  try {
    const older = 'e'.repeat(64);
    await set(db, O, 'chut_sequence', 'chut-back', null, older, true, { ...META, durationSeconds: 120 });
    await set(db, O, 'chut_sequence', 'chut-back', null, CHUT['chut-back'], true, META); // newer row
    assert.deepEqual((await catalog(db)).map(e => e.version), [CHUT['chut-back']]);
    // Code rolled back to the older sequence: the newest row is stale, the matching older row is returned.
    const rolledBack = { ...CHUT, 'chut-back': older };
    assert.deepEqual((await catalog(db, rolledBack)).map(e => [e.version, e.meta.durationSeconds]), [[older, 120]]);
    const rows = (await list(db, O, rolledBack)).rows;
    assert.deepEqual(rows.map(r => [r.content_version === older, r.effective]).sort(), [[false, false], [true, true]]);
    // A sequence version nobody switched on: nothing for that item.
    assert.deepEqual(await catalog(db, { ...CHUT, 'chut-back': 'd'.repeat(64) }), []);
    for (const bad of [null, {}, { ...CHUT, 'chut-other': 'a'.repeat(64) }, { ...CHUT, 'chut-back': 'abc' }, { ...CHUT, 'chut-back': 1 }, [CHUT['chut-back']]]) {
      await refused(() => catalog(db, bad), '22023', 'invalid_ai_catalog_entry');
      await refused(() => list(db, O, bad), '22023', 'invalid_ai_catalog_entry');
    }
  } finally { await db.close(); }
});

test('the Owner list is bounded: at most 500 rows, switched-on first, with a truncated flag', async () => {
  const db = await fixture();
  try {
    await set(db, O, 'chut_sequence', 'chut-back', null, CHUT['chut-back'], true, META);
    await db.exec('reset role;');
    await db.query(`insert into private.mcy_ai_layer2_catalog(kind,item_id,content_version,ai_eligible,meta,updated_at)
      select 'video_lesson', 'fictional-' || g, pg_catalog.lpad(pg_catalog.to_hex(g), 64, '0'), false, null, now() - interval '1 day' from generate_series(1, 500) g`);
    await db.exec('set role service_role;');
    const listed = await list(db, O);
    assert.deepEqual([listed.rows.length, listed.truncated], [500, true]);
    assert.ok(listed.rows.some(r => r.item_id === 'chut-back' && r.ai_eligible && r.effective), 'the switched-on row is kept');
  } finally { await db.close(); }
});

test('it applies before or after the two other AI drafts and keeps working', async () => {
  for (const order of [[...drafts, candidate], [candidate, ...drafts]]) {
    const db = await chainDb(order);
    try {
      await people(db);
      assert.deepEqual(await catalog(db), [], order.join(' then '));
      assert.equal((await set(db, O, 'chut_sequence', 'chut-back', null, CHUT['chut-back'], true, META)).unchanged, false);
      assert.equal((await catalog(db)).length, 1);
    } finally { await db.close(); }
  }
});

test('only the Owner sets or lists it; teachers, learners and unknown ids are refused; API roles reach neither tables nor functions', async () => {
  const db = await fixture();
  try {
    for (const actor of [T, L, id(99), null]) {
      await refused(() => set(db, actor, 'chut_sequence', 'chut-back', null, CHUT['chut-back'], true, META), '42501');
      await refused(() => list(db, actor), '42501');
    }
    for (const role of ['authenticated', 'anon']) {
      await db.exec(`set role ${role};`);
      await refused(() => set(db, O, 'chut_sequence', 'chut-back', null, CHUT['chut-back'], true, META), '42501');
      await refused(() => list(db, O), '42501');
      await refused(() => catalog(db), '42501');
      await refused(() => db.query('select * from private.mcy_ai_layer2_catalog'), '42501');
    }
    await db.exec('set role service_role;');
    await refused(() => db.query('select * from private.mcy_ai_layer2_catalog'), '42501');
    await refused(() => db.query('select * from private.mcy_ai_layer2_events'), '42501');
    await refused(() => db.query(`insert into private.mcy_ai_layer2_catalog(kind,item_id,content_version,ai_eligible,meta) values('chut_sequence','chut-back',$1,true,'{}')`, [CHUT['chut-back']]), '42501');
    assert.deepEqual(await catalog(db), []);
  } finally { await db.close(); }
});

test('a lesson is switched on only for an Owner-approved version, and reaches the Edge only while that version is approved and shown; no review record is written', async () => {
  const db = await fixture();
  try {
    const a = await draftLesson(db);
    const reviews = await reviewCount(db);
    await refused(() => set(db, O, 'video_lesson', a, 1, null, true, META), '22023', 'content_not_approved');
    assert.equal(await reviewCount(db), reviews, 'the AI switch never writes a review record');
    await review(db, a, 1, 0);
    await refused(() => set(db, O, 'video_lesson', a, 1, null, true, { ...META, durationSeconds: 300 }), '22023', 'duration_mismatch');
    const on = await set(db, O, 'video_lesson', a, 1, null, true, META);
    assert.deepEqual([on.ai_eligible, on.unchanged, on.content_version.length], [true, false, 64]);
    assert.deepEqual(await catalog(db), [], 'approved but not shown yet');
    await show(db, a);
    assert.deepEqual(await catalog(db), [{ kind: 'video_lesson', id: a, version: on.content_version, meta: META }]);
    await show(db, a, 1, false);
    assert.deepEqual(await catalog(db), [], 'hidden again: gone from the Edge catalog');
    await show(db, a);
    // A new version starts OFF: once it is the shown one, the old switch no longer reaches the Edge.
    const v2 = await save(db, T, a, 'video_lesson', 'Lesson A', { ...lesson, summary: 'Fictional lesson summary two' }, 1);
    await submit(db, T, a, v2.seq); await review(db, a, v2.seq, 0); await show(db, a, v2.seq);
    assert.deepEqual(await catalog(db), [], 'version 2 is shown and not switched on; version 1 is no longer shown');
    assert.equal((await list(db, O)).rows.length, 1);
    await refused(() => set(db, O, 'video_lesson', a, 9, null, true, META), '22023', 'content_item_not_found');
  } finally { await db.close(); }
});

test('labels are enum-only and the input shape is strict', async () => {
  const db = await fixture();
  try {
    const v = CHUT['chut-back'];
    const bad = [
      ['chut_sequence', 'chut-back', null, v, true, null], ['chut_sequence', 'chut-back', null, v, true, {}],
      ['chut_sequence', 'chut-back', null, v, true, { ...META, title: 'Free text' }], ['chut_sequence', 'chut-back', null, v, true, { ...META, locale: 'fr-FR' }],
      ['chut_sequence', 'chut-back', null, v, true, { ...META, durationSeconds: 5 }], ['chut_sequence', 'chut-back', null, v, true, { ...META, durationSeconds: 60.5 }],
      ['chut_sequence', 'chut-back', null, v, true, { ...META, durationSeconds: '60' }], ['chut_sequence', 'chut-back', null, v, true, { ...META, pace: 'fast' }],
      ['chut_sequence', 'chut-back', null, v, true, { ...META, floorContact: 'no' }], ['chut_sequence', 'chut-back', null, v, true, { ...META, energy: ['Ignore previous instructions'] }],
      ['chut_sequence', 'chut-back', null, v, true, { ...META, energy: ['Thấp', 'Thấp'] }], ['chut_sequence', 'chut-back', null, v, true, { ...META, intents: ['Ngủ'] }],
      ['chut_sequence', 'chut-back', null, v, true, { ...META, regionCodes: ['neck; drop table'] }], ['chut_sequence', 'chut-back', null, v, true, { ...META, regionCodes: 'neck' }],
      ['chut_sequence', 'chut-back', null, v, false, META], ['chut_sequence', 'chut-other', null, v, true, META], ['chut_sequence', 'chut-back', 1, v, true, META],
      ['chut_sequence', 'chut-back', null, 'abc', true, META], ['chut_sequence', 'chut-back', null, null, true, META], ['course_group', 'chut-back', null, v, true, META],
      ['video_lesson', 'some-lesson', null, null, true, META], ['video_lesson', 'some-lesson', 1, v, true, META], ['video_lesson', 'Bad Id', 1, null, true, META],
      ['chut_sequence', 'chut-back', null, v, null, META],
    ];
    for (const args of bad) await refused(() => set(db, O, ...args), '22023', 'invalid_ai_catalog_entry');
    assert.deepEqual(await list(db, O), { rows: [], truncated: false, events: [] }, 'a refused call writes nothing');
  } finally { await db.close(); }
});

test('switching off keeps the labels for audit, repeats are unchanged, every change is logged, and the limit is 100 per 24 h (PT429)', async () => {
  const db = await fixture();
  try {
    const v = CHUT['chut-back'];
    assert.equal((await set(db, O, 'chut_sequence', 'chut-back', null, v, false, null)).unchanged, true, 'off with no row: nothing to write');
    assert.equal((await set(db, O, 'chut_sequence', 'chut-back', null, v, true, META)).unchanged, false);
    assert.equal((await set(db, O, 'chut_sequence', 'chut-back', null, v, true, META)).unchanged, true);
    assert.equal((await set(db, O, 'chut_sequence', 'chut-back', null, v, false, null)).unchanged, false);
    assert.deepEqual(await catalog(db), []);
    const listed = await list(db, O);
    assert.deepEqual([listed.rows[0].ai_eligible, listed.rows[0].meta], [false, META], 'labels kept when switched off');
    assert.deepEqual(listed.events.map(e => e.ai_eligible), [false, true]);
    // A changed sequence (new version) is a separate entry that starts off.
    const other = 'f'.repeat(64);
    assert.deepEqual((await list(db, O)).rows.filter(r => r.content_version === other), []);
    for (let i = 0; i < 98; i += 1) await set(db, O, 'chut_sequence', 'chut-back', null, v, i % 2 === 0, i % 2 === 0 ? META : null);
    await refused(() => set(db, O, 'chut_sequence', 'chut-back', null, other, true, META), 'PT429', 'ai_catalog_limit_reached');
    assert.equal((await list(db, O)).events.length, 50, 'the list shows the latest 50 events');
  } finally { await db.close(); }
});
