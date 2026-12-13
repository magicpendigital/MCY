// CL4 rehearsal (plan plans/active/2026-12-14-chut-lesson-pool.md, R3): the LOCAL DRAFT 20261214090000_chut_lesson_pool.sql on the
// staging chain through 20261213015031 (the same state staging has), with fictional people (example.test). Proves: the file only adds
// three private tables, one sequence, one private helper and three service_role-only definer RPCs, and changes one body in place
// (private.mcy_content_snapshot_build, one added key); it seeds nothing; only the Owner switches; a lesson goes on only for an approved
// version with the four required labels complete; a new version starts off; the snapshot key is true only with the lesson switch AND
// the global switch AND a shown version; nothing else in the snapshot, the review records, versions or the AI catalog changes; the
// drift guard refuses. LIMIT: ONE PGlite connection; not concurrency, real Auth, the Edge, or staging. Evidence only.
// Run: MCY_PGLITE_MODULE_PATH=<folder of @electric-sql/pglite> npm run test:chut-pool-rehearsal
const { test } = require('node:test');
const { assert, one } = require('./support/pglite-chain.cjs');
const { lc3Db, read } = require('./support/lc3d-chain.cjs');

const file = '20261214090000_chut_lesson_pool.sql';
const MD5_STAGING = '61d8a0f6c69e3c95f4d6da0e2971ff8b'; // private.mcy_content_snapshot_build() read on staging 14/12/2026
const applied = ['20261211190055_lc3d_owner_teacher_content_list.sql', '20261211190157_lc3d_transfer_reading_units_and_byline_flag.sql',
  '20261212122817_lc3d_content_list_leaver_id.sql', '20261213015031_content_list_labels_missing.sql'];
const id = n => `c4000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const O = id(1), T = id(2), U = id(3), L = id(4), O2 = id(5), NOBODY = id(99);
const lesson = { youtubeId: 'AAAAAAAAAAA', summary: 'Fictional lesson summary', durationLabel: '0:43', orientation: 'portrait' };
const full = { pace: 'slow', floorContact: false, guidance: 'more' };
const ok = { ...lesson, areas: ['back'], labels: full };
const checks = Object.fromEntries(['accessibility', 'actualDurationChecked', 'audienceScope', 'contentAccuracy', 'expertiseConfirmed', 'rightsConfirmed', 'stopGuidance', 'vietnameseAudioReady'].map(k => [k, true]));

const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
const save = (db, item, kind, title, payload, seq, actor = T) => q(db, 'select public.mcy_content_save_version($1::uuid,$2,$3,$4,$5::jsonb,$6::int) as v', [actor, item, kind, title, JSON.stringify(payload), seq]);
const submit = (db, item, seq) => q(db, 'select public.mcy_content_submit($1::uuid,$2,$3::int) as v', [T, item, seq]);
const review = (db, item, seq, revision) => q(db, `select public.mcy_content_review_item($1::uuid,$2,$3::int,$4::int,'approved','Fictional qualification text','Fictional review basis text','Fictional rights basis text',$5::jsonb) as v`,
  [O, item, seq, revision, JSON.stringify(checks)]);
const show = (db, item, seq = 1, on = true) => q(db, 'select public.mcy_content_set_visibility($1::uuid,$2,$3::int,$4) as v', [O, item, seq, on]);
const set = (db, actor, item, seq, on) => q(db, 'select public.mcy_chut_pool_set($1::uuid,$2,$3::int,$4::boolean) as v', [actor, item, seq, on]);
const glob = (db, actor, on) => q(db, 'select public.mcy_chut_pool_global_set($1::uuid,$2::boolean) as v', [actor, on]);
const list = (db, actor) => q(db, 'select public.mcy_chut_pool_list($1::uuid) as v', [actor]);
const snapshot = db => q(db, 'select public.mcy_content_snapshot($1::uuid) as v', [O]);
const admin = async (db, f) => { await db.exec('reset role;'); try { return await f(); } finally { await db.exec('set role service_role;'); } };
const fnMd5 = db => admin(db, () => q(db, `select md5(pg_get_functiondef('private.mcy_content_snapshot_build()'::regprocedure)) as v`));
const counts = db => admin(db, () => q(db, `select jsonb_build_object('items', (select count(*) from private.mcy_content_items), 'versions', (select count(*) from private.mcy_content_versions),
  'reviews', (select count(*) from private.mcy_content_review_states), 'visibility', (select count(*) from private.mcy_content_visibility),
  'ai', (select count(*) from private.mcy_ai_layer2_catalog)) as v`));

async function chainDb(withFile = true) {
  const db = await lc3Db();
  for (const f of applied) await db.exec(read(f));
  for (const u of [O, T, U, L, O2]) await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())', [u, `fictional-${u.slice(-1)}@example.test`]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture'),($2,'owner','global','Fictional fixture'),($3,'teacher','global','Fictional fixture'),($4,'teacher','global','Fictional fixture')`, [O, O2, T, U]);
  await db.query(`insert into public.teachers(user_id,public_name,active) values($1,'Fictional teacher T',true),($2,'Fictional teacher U',true)`, [T, U]);
  await db.exec('set role service_role;');
  if (withFile) await admin(db, () => db.exec(read(file)));
  return db;
}
// A teacher lesson: version 1 submitted, approved, shown. Returns the item id.
async function shownLesson(db, payload = ok, title = 'Lesson A') {
  const a = await save(db, null, 'video_lesson', title, payload, 0);
  await submit(db, a.item_id, 1); await review(db, a.item_id, 1, 0); await show(db, a.item_id);
  return a.item_id;
}
const poolFlag = (snap, item) => snap.items.find(i => i.item_id === item)?.chut_pool;

test('the staging snapshot md5 is the guard constant, and the file only adds: 3 tables + sequence, 1 helper, 3 service_role-only RPCs; ACL and RLS of everything else unchanged', async () => {
  const db = await chainDb(false);
  try {
    assert.equal(await fnMd5(db), MD5_STAGING, 'the PGlite chain and staging agree on the snapshot body');
    const acl = () => q(db, `select jsonb_object_agg(k, v) as v from (
      select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname in ('public', 'private') and c.relkind in ('r', 'p', 'v', 'm', 'S')
      union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '')
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')) s`);
    const before = await acl();
    await admin(db, () => db.exec(read(file)));
    const after = await acl();
    assert.deepEqual(Object.keys(after).filter(k => !(k in before)).sort(), [
      'fn:private.mcy_chut_labels_ok(p_payload jsonb)', 'fn:public.mcy_chut_pool_global_set(p_actor_id uuid, p_enabled boolean)', 'fn:public.mcy_chut_pool_list(p_actor_id uuid)',
      'fn:public.mcy_chut_pool_set(p_actor_id uuid, p_item_id text, p_seq integer, p_enabled boolean)',
      'rel:private.mcy_chut_pool_config', 'rel:private.mcy_chut_pool_events', 'rel:private.mcy_chut_pool_events_id_seq', 'rel:private.mcy_chut_pool_lessons']);
    assert.deepEqual(Object.keys(after).filter(k => k in before && after[k] !== before[k]), [], 'no existing ACL, RLS, owner flag or search_path changed (the patched body keeps them)');
    for (const k of Object.keys(after).filter(k => k.startsWith('fn:public.mcy_chut_pool_'))) assert.match(after[k], /^\{postgres=X\/postgres,service_role=X\/postgres\}\|true\|search_path=""$/, k);
    assert.match(after['fn:private.mcy_chut_labels_ok(p_payload jsonb)'], /^\{postgres=X\/postgres\}\|false\|search_path=""$/);
    for (const t of ['config', 'events', 'lessons']) assert.match(after[`rel:private.mcy_chut_pool_${t}`], /^\{postgres=arwdDxtm\/postgres\}\|rls=true$/, t);
    assert.equal(await q(db, `select count(*) as v from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.proname like 'mcy_chut_%' and a.grantee = 0`), 0, 'PUBLIC holds nothing');
    for (const role of ['anon', 'authenticated', 'service_role']) for (const t of ['lessons', 'config', 'events'])
      for (const priv of ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) assert.equal(await admin(db, () => q(db, 'select has_table_privilege($1,$2,$3) as v', [role, `private.mcy_chut_pool_${t}`, priv])), false, `${role} ${priv} ${t}`);
    assert.notEqual(await fnMd5(db), MD5_STAGING);
    await refused(() => admin(db, () => db.exec(read(file))), '55000', 'chut pool: already applied');
  } finally { await db.close(); }
});

test('it seeds nothing: no row, global off, and every item of the snapshot has chut_pool false', async () => {
  const db = await chainDb();
  try {
    await shownLesson(db);
    assert.deepEqual(await list(db, O), { global: false, rows: [], truncated: false, events: [] });
    const s = await snapshot(db);
    assert.ok(s.items.length >= 1);
    for (const i of s.items) assert.equal(i.chut_pool, false, i.item_id);
  } finally { await db.close(); }
});

test('only the Owner switches or reads: teacher, other teacher, learner, unknown and null are refused; the tables are out of reach', async () => {
  const db = await chainDb();
  try {
    const a = await shownLesson(db);
    for (const who of [T, U, L, NOBODY, null]) {
      // 42501 for everyone but the Owner; the message is owner_access_required or the review helper's own content_review_access_required.
      await refused(() => set(db, who, a, 1, true), '42501');
      await refused(() => glob(db, who, true), '42501');
      await refused(() => list(db, who), '42501');
    }
    await refused(() => q(db, 'select count(*) as v from private.mcy_chut_pool_lessons'), '42501');
    await refused(() => q(db, 'select count(*) as v from private.mcy_chut_pool_events'), '42501');
    await refused(() => q(db, 'select private.mcy_chut_labels_ok($1::jsonb) as v', [JSON.stringify(ok)]), '42501');
    assert.equal((await list(db, O)).rows.length, 0, 'nothing was written by a refused call');
  } finally { await db.close(); }
});

test('a lesson goes on only for an approved version with the four required labels complete; refusals write nothing', async () => {
  const db = await chainDb();
  try {
    const before = await counts(db);
    // not approved: submitted only
    const draft = await save(db, null, 'video_lesson', 'Draft', ok, 0); await submit(db, draft.item_id, 1);
    await refused(() => set(db, O, draft.item_id, 1, true), '22023', 'content_not_approved');
    // approved but each required label missing or wrong
    const bad = { 'areas empty': { ...ok, areas: [] }, 'areas key': (({ areas, ...r }) => r)(ok), pace: { ...ok, labels: { ...full, pace: undefined } }, floor: { ...ok, labels: { ...full, floorContact: undefined } },
      guidance: { ...ok, labels: { ...full, guidance: undefined } }, 'no labels': { ...lesson, areas: ['back'] }, 'floor as text': { ...ok, labels: { ...full, floorContact: 'false' } },
      'pace wrong': { ...ok, labels: { ...full, pace: 'fast' } }, 'area unknown': { ...ok, areas: ['knees'] }, 'areas object': { ...ok, areas: { a: 1 } } };
    for (const [name, payload] of Object.entries(bad)) {
      const a = await save(db, null, 'video_lesson', name, payload, 0);
      await submit(db, a.item_id, 1); await review(db, a.item_id, 1, 0);
      await refused(() => set(db, O, a.item_id, 1, true), '22023', 'labels_incomplete');
    }
    // unknown item / version / kind
    await refused(() => set(db, O, 'no-such-item', 1, true), '22023', 'content_item_not_found');
    const good = await shownLesson(db);
    await refused(() => set(db, O, good, 2, true), '22023', 'content_item_not_found');
    const course = await save(db, null, 'course_group', 'Course', { summary: 'Fictional', lessonIds: [good] }, 0);
    await refused(() => set(db, O, course.item_id, 1, true), '22023', 'content_item_not_found');
    // bad arguments
    for (const args of [[null, 1, true], ['A B', 1, true], [good, 0, true], [good, null, true], [good, 1, null], ['x'.repeat(81), 1, true]])
      await refused(() => set(db, O, ...args), '22023', 'invalid_chut_pool_entry');
    await refused(() => glob(db, O, null), '22023', 'invalid_chut_pool_entry');
    const after = await counts(db);
    assert.equal(after.reviews - before.reviews, 11, 'only the 11 approvals this test itself ran (10 payloads + the good lesson); a refused switch writes none');
    assert.deepEqual((await list(db, O)).rows, []);
    assert.deepEqual((await list(db, O)).events, []);
  } finally { await db.close(); }
});

test('switching on and off: a repeat is unchanged, the audit has one event per real change, a refused off for a lesson with no row is a no-op', async () => {
  const db = await chainDb();
  try {
    const a = await shownLesson(db);
    const off = await set(db, O, a, 1, false);
    assert.deepEqual([off.enabled, off.unchanged], [false, true], 'off for a lesson with no row is a no-op');
    const on = await set(db, O, a, 1, true);
    assert.equal(on.enabled, true); assert.equal(on.unchanged, false); assert.match(on.content_version, /^[a-f0-9]{64}$/);
    assert.equal((await set(db, O, a, 1, true)).unchanged, true);
    assert.equal((await set(db, O2, a, 1, false)).unchanged, false, 'another Owner may switch it off');
    assert.equal((await set(db, O, a, 1, false)).unchanged, true);
    const l = await list(db, O);
    assert.equal(l.rows.length, 1); assert.equal(l.rows[0].enabled, false); assert.equal(l.rows[0].effective, false); assert.deepEqual(l.rows[0].areas, ['back']);
    assert.deepEqual(l.events.map(e => [e.scope, e.enabled]), [['lesson', false], ['lesson', true]], 'newest first, one per real change');
    assert.equal((await glob(db, O, false)).unchanged, true, 'global is off by default');
    assert.deepEqual(await glob(db, O, true), { enabled: true, unchanged: false });
    assert.deepEqual(await glob(db, O, true), { enabled: true, unchanged: true });
    const g = await list(db, O);
    assert.equal(g.global, true); assert.deepEqual(g.events.map(e => e.scope), ['global', 'lesson', 'lesson']);
    assert.equal(g.events[0].item_id, null);
  } finally { await db.close(); }
});

test('the snapshot key chut_pool: true only with the lesson switch AND the global switch AND a shown version; nothing else in the snapshot changes', async () => {
  const db = await chainDb();
  try {
    const a = await shownLesson(db), b = await shownLesson(db, { ...ok, areas: ['hips-legs'] }, 'Lesson B');
    const course = await save(db, null, 'course_group', 'Course', { summary: 'Fictional', lessonIds: [a, b] }, 0);
    await submit(db, course.item_id, 1); await review(db, course.item_id, 1, 0); await show(db, course.item_id);
    const base = await snapshot(db);
    const strip = s => ({ ...s, items: s.items.map(({ chut_pool, ...r }) => r) });
    await set(db, O, a, 1, true);
    assert.equal(poolFlag(await snapshot(db), a), false, 'lesson on, global off');
    await glob(db, O, true);
    let s = await snapshot(db);
    assert.equal(poolFlag(s, a), true); assert.equal(poolFlag(s, b), false, 'a lesson that was not switched on');
    assert.equal(poolFlag(s, course.item_id), false, 'a course never');
    assert.deepEqual(strip(s), strip(base), 'only the chut_pool key differs from before the switches');
    assert.deepEqual(Object.keys(base.items[0]).sort(), Object.keys(s.items[0]).sort(), 'the key set is the same: chut_pool is the one key added by the file, present everywhere');
    await glob(db, O, false);
    assert.equal(poolFlag(await snapshot(db), a), false, 'global off withdraws every lesson at once');
    await glob(db, O, true);
    await show(db, a, 1, false);
    assert.equal((await snapshot(db)).items.some(i => i.item_id === a), false, 'a lesson no longer shown is not in the snapshot at all');
    assert.equal((await list(db, O)).rows.find(r => r.item_id === a).effective, false);
    await show(db, a, 1, true);
    assert.equal(poolFlag(await snapshot(db), a), true, 'shown again: back, the switch was kept for that version');
    await set(db, O, a, 1, false);
    assert.equal(poolFlag(await snapshot(db), a), false);
  } finally { await db.close(); }
});

test('a new version starts off: the switch belongs to the exact version, and the old version row does not carry over', async () => {
  const db = await chainDb();
  try {
    const a = await shownLesson(db);
    await glob(db, O, true); const v1 = await set(db, O, a, 1, true);
    assert.equal(poolFlag(await snapshot(db), a), true);
    // teacher saves version 2 (same labels), it is submitted, approved and shown: it has no row
    await save(db, a, 'video_lesson', 'Lesson A v2', { ...ok, summary: 'Fictional lesson summary, edited' }, 1);
    await submit(db, a, 2); await review(db, a, 2, 0); await show(db, a, 2);
    const s = await snapshot(db);
    assert.equal(s.items.find(i => i.item_id === a).seq, 2);
    assert.equal(poolFlag(s, a), false, 'version 2 is shown but the Owner has not switched it on');
    const l = await list(db, O);
    assert.deepEqual(l.rows.map(r => [r.seq, r.enabled, r.effective]), [[1, true, false]], 'the old row stays for audit and is not effective');
    const v2 = await set(db, O, a, 2, true);
    assert.notEqual(v2.content_version, v1.content_version);
    assert.equal(poolFlag(await snapshot(db), a), true);
  } finally { await db.close(); }
});

test('a lesson whose labels are no longer complete at the shown version is not published even with both switches on (the snapshot re-checks)', async () => {
  const db = await chainDb();
  try {
    const a = await shownLesson(db);
    await glob(db, O, true); await set(db, O, a, 1, true);
    // simulate a row switched on and a payload that is not complete (versions are immutable in the product; this proves the snapshot's own check)
    await admin(db, async () => { await db.exec('alter table private.mcy_content_versions disable trigger user'); await db.query(`update private.mcy_content_versions set payload = payload #- '{labels,guidance}' where item_id = $1`, [a]); });
    assert.equal(poolFlag(await snapshot(db), a), false);
    assert.equal((await list(db, O)).rows[0].effective, false);
  } finally { await db.close(); }
});

test('a newer review decision after the switch hides the lesson from the snapshot and from effective (the switch alone is not enough)', async () => {
  const db = await chainDb();
  try {
    const a = await shownLesson(db);
    await glob(db, O, true); await set(db, O, a, 1, true);
    assert.equal(poolFlag(await snapshot(db), a), true);
    await q(db, `select public.mcy_content_review_item($1::uuid,$2,1,1,'changes_requested','Fictional qualification text','Fictional review basis text','Fictional rights basis text',$3::jsonb) as v`, [O, a, JSON.stringify(checks)]);
    assert.equal((await snapshot(db)).items.some(i => i.item_id === a), false, 'no longer effectively shown');
    assert.equal((await list(db, O)).rows[0].effective, false);
    assert.equal((await list(db, O)).rows[0].enabled, true, 'the switch itself is kept');
  } finally { await db.close(); }
});

test('nothing else changed: no review record written, versions, visibility and the AI catalog untouched by the switches', async () => {
  const db = await chainDb();
  try {
    const a = await shownLesson(db);
    const before = await counts(db);
    await glob(db, O, true); await set(db, O, a, 1, true); await set(db, O, a, 1, false); await glob(db, O, false);
    assert.deepEqual(await counts(db), before);
  } finally { await db.close(); }
});

test('200 changes per 24 h per Owner (PT429); a second Owner has their own allowance; a repeat is not counted', async () => {
  const db = await chainDb();
  try {
    const a = await shownLesson(db);
    await admin(db, () => db.query(`insert into private.mcy_chut_pool_events(scope, item_id, content_version, enabled, actor_id, occurred_at)
      select 'lesson', 'fictional-' || g, pg_catalog.lpad(pg_catalog.to_hex(g), 64, '0'), true, $1, now() - interval '1 hour' from generate_series(1, 200) g`, [O]));
    await refused(() => set(db, O, a, 1, true), 'PT429', 'chut_pool_limit_reached');
    await refused(() => glob(db, O, true), 'PT429', 'chut_pool_limit_reached');
    assert.equal((await set(db, O2, a, 1, true)).unchanged, false);
    await admin(db, () => db.query(`update private.mcy_chut_pool_events set occurred_at = now() - interval '25 hours' where actor_id = $1`, [O]));
    assert.equal((await glob(db, O, true)).unchanged, false, 'the window is 24 h');
  } finally { await db.close(); }
});

test('the Owner list is bounded to 500 rows with a truncated flag, switched-on first, and events to 50', async () => {
  const db = await chainDb();
  try {
    const a = await shownLesson(db); await set(db, O, a, 1, true);
    await admin(db, async () => {
      await db.query(`insert into private.mcy_chut_pool_lessons(item_id, content_version, enabled, updated_at) select 'fictional-' || g, pg_catalog.lpad(pg_catalog.to_hex(g), 64, '0'), false, now() - interval '1 day' from generate_series(1, 500) g`);
      await db.query(`insert into private.mcy_chut_pool_events(scope, item_id, content_version, enabled, actor_id) select 'lesson', 'fictional-' || g, pg_catalog.lpad(pg_catalog.to_hex(g), 64, '0'), false, $1 from generate_series(1, 80) g`, [O2]);
    });
    const l = await list(db, O);
    assert.equal(l.rows.length, 500); assert.equal(l.truncated, true); assert.equal(l.rows[0].item_id, a, 'switched-on first');
    assert.equal(l.events.length, 50);
    for (const r of l.rows.slice(1)) assert.deepEqual(r.areas, null);
  } finally { await db.close(); }
});

test('deleting an account clears the actor on its events instead of blocking', async () => {
  const db = await chainDb();
  try {
    const a = await shownLesson(db); await set(db, O2, a, 1, true);
    await admin(db, async () => {
      await db.query(`delete from private.role_assignments where user_id = $1`, [O2]);
      await db.query('delete from auth.users where id = $1', [O2]);
    });
    assert.equal((await list(db, O)).events[0].enabled, true);
    assert.equal(await admin(db, () => q(db, 'select count(*) as v from private.mcy_chut_pool_events where actor_id is null')), 1);
  } finally { await db.close(); }
});

test('the drift guard refuses a changed snapshot body and a missing one, and changes nothing', async () => {
  const db = await chainDb(false);
  try {
    await admin(db, () => db.exec(`create or replace function private.mcy_content_snapshot_build() returns jsonb language sql volatile set search_path = '' as $$ select '{}'::jsonb $$;`));
    await refused(() => admin(db, () => db.exec(read(file))), '55000', 'chut pool: drift in private.mcy_content_snapshot_build');
    assert.equal(await admin(db, () => q(db, `select to_regclass('private.mcy_chut_pool_lessons') is null as v`)), true, 'nothing was created');
    await admin(db, () => db.exec('drop function private.mcy_content_snapshot_build() cascade;'));
    await refused(() => admin(db, () => db.exec(read(file))), '55000', 'chut pool: private.mcy_content_snapshot_build is missing');
  } finally { await db.close(); }
});
