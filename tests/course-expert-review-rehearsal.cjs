// Replays the migration chain applied on mcy-staging (through 20261130015023, the E1 course-guidance patch) and then the candidate
// 20261130065700_course_expert_review.sql LAST, with fictional platform scaffolding. The Owner alone sets a per-course-version
// "expert reviewed" switch; it defaults to off, is bound to the version (hash), is not a condition for showing the course, never leaks
// the expert's name, and reaches the public snapshot as guidance.reviewed. Supplements, and is not, live Supabase evidence.
// Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const { assert, read, one, newDb } = require('./support/pglite-chain.cjs');

const later = ['20261023171210_delete_my_account.sql', '20261102173348_reading_publication.sql', '20261102173513_add_glute_body_region.sql',
  '20261108111116_content_foundation.sql', '20261108162119_content_display.sql', '20261109022545_content_publication.sql',
  '20261110175347_content_snapshot_screens.sql', '20261127031613_teacher_control_plane_rpcs.sql', '20261127072022_teacher_invite_account_kind.sql',
  '20261128030007_teacher_course_groups.sql', '20261128043923_teacher_content_tracking.sql', '20261128053426_content_review_shares.sql',
  '20261128190142_owner_teacher_roster.sql', '20261130015023_teacher_course_guidance.sql'];
const candidate = '20261130065700_course_expert_review.sql';

const id = n => `5b000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const O = id(1), T = id(2), U = id(3), S = id(4);
const lesson = { youtubeId: 'AAAAAAAAAAA', summary: 'Fictional lesson summary', durationLabel: '0:43', orientation: 'portrait' };
const guidance = { reviewed: false, benefits: ['Fictional benefit one'], cautions: ['Fictional caution'] };
const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const save = (db, actor, item, kind, title, payload, seq) => q(db, 'select public.mcy_content_save_version($1::uuid,$2,$3,$4,$5::jsonb,$6::int) as v', [actor, item, kind, title, JSON.stringify(payload), seq]);
const submit = (db, actor, item, seq) => q(db, 'select public.mcy_content_submit($1::uuid,$2,$3::int) as v', [actor, item, seq]);
const review = (db, item, seq, revision) => q(db, `select public.mcy_content_review_item($1::uuid,$2,$3::int,$4::int,'approved','Fictional qualification text','Fictional review basis text','Fictional rights basis text',$5::jsonb) as v`,
  [O, item, seq, revision, JSON.stringify(Object.fromEntries(['accessibility', 'actualDurationChecked', 'audienceScope', 'contentAccuracy', 'expertiseConfirmed', 'rightsConfirmed', 'stopGuidance', 'vietnameseAudioReady'].map(k => [k, true])))]);
const show = (db, item, seq = 1) => q(db, 'select public.mcy_content_set_visibility($1::uuid,$2,$3::int,true) as v', [O, item, seq]);
const snapshot = db => q(db, 'select public.mcy_content_snapshot($1::uuid) as v', [O]);
const expert = (db, actor, item, seq, on, name) => q(db, 'select public.mcy_content_expert_set($1::uuid,$2,$3::int,$4::boolean,$5) as v', [actor, item, seq, on, name]);
const expertRead = (db, actor, item) => q(db, 'select public.mcy_content_expert_read($1::uuid,$2) as v', [actor, item]);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message));
const manifest = async (db, date = new Date('2026-11-30T00:00:00Z')) => (await import('../supabase/functions/_shared/contentPublication.ts')).buildManifest(await snapshot(db), date);

const aclSnapshot = db => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
) s`);

async function fixture({ apply = true } = {}) {
  const db = await newDb();
  for (const f of later) await db.exec(read(f));
  await db.exec('alter default privileges in schema public grant all on functions to anon, authenticated, service_role;');
  const before = await aclSnapshot(db);
  if (apply) await db.exec(read(candidate));
  const after = await aclSnapshot(db);
  for (const u of [O, T, U, S]) await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())', [u, `fictional-${u.slice(-1)}@example.test`]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture'),($2,'teacher','global','Fictional fixture'),($3,'teacher','global','Fictional fixture')`, [O, T, U]);
  await db.query(`insert into public.teachers(user_id,public_name,active) values($1,'Fictional teacher T',true),($2,'Fictional teacher U',true)`, [T, U]);
  await db.exec('set role service_role;');
  return { db, before, after };
}

// A teacher course with guidance, its lesson approved and shown, the course approved and shown.
async function shownCourse(db) {
  const a = await save(db, T, null, 'video_lesson', 'Lesson A', lesson, 0);
  const c = await save(db, T, null, 'course_group', 'Course of T', { summary: 'Fictional course', lessonIds: [a.item_id], guidance }, 0);
  await submit(db, T, a.item_id, 1); await review(db, a.item_id, 1, 0); await show(db, a.item_id);
  await submit(db, T, c.item_id, 1); await review(db, c.item_id, 1, 0); await show(db, c.item_id);
  return { a, c };
}

test('the candidate only adds: a private table and two Owner-only functions; the snapshot function keeps its owner, ACL and search_path', async () => {
  const { db, before, after } = await fixture();
  try {
    const added = Object.keys(after).filter(k => !(k in before)).sort();
    assert.deepEqual(added, ['fn:public.mcy_content_expert_read(p_actor_id uuid, p_item_id text)',
      'fn:public.mcy_content_expert_set(p_actor_id uuid, p_item_id text, p_seq integer, p_reviewed boolean, p_expert_name text)', 'rel:private.mcy_content_expert_review']);
    assert.deepEqual(Object.keys(before).filter(k => !(k in after)), []);
    assert.deepEqual(Object.keys(after).filter(k => k in before && after[k] !== before[k]), [], 'no existing ACL, RLS, owner or search_path changed');
    for (const k of added.filter(k => k.startsWith('fn:'))) assert.match(after[k], /^\{postgres=X\/postgres,service_role=X\/postgres\}\|true\|search_path=""$/);
    assert.match(after['rel:private.mcy_content_expert_review'], /^\{postgres=arwdDxtm\/postgres\}\|rls=true$/, 'only the owner holds table privileges, RLS on');
    await db.exec('reset role;');
    await refused(() => db.exec(read(candidate)), '42P07'); // a second run fails at the table
    const patch = read(candidate).slice(read(candidate).indexOf('do $migration$'));
    await refused(() => db.exec(patch), 'P0001'); // and the drift guard alone refuses to patch the snapshot twice
  } finally { await db.close(); }
});

test('only the Owner sets or reads it; teachers, learners and API roles cannot; the table is unreachable', async () => {
  const { db } = await fixture();
  try {
    const { c } = await shownCourse(db);
    for (const actor of [T, U]) {
      await refused(() => expert(db, actor, c.item_id, 1, true, 'Fictional expert'), '42501', 'owner_access_required');
      await refused(() => expertRead(db, actor, c.item_id), '42501', 'owner_access_required');
    }
    for (const actor of [S, id(99)]) {   // a learner and an unknown id are refused by the shared actor check
      await refused(() => expert(db, actor, c.item_id, 1, true, 'Fictional expert'), '42501');
      await refused(() => expertRead(db, actor, c.item_id), '42501');
    }
    for (const role of ['authenticated', 'anon']) {
      await db.exec(`set role ${role};`);
      await refused(() => expert(db, O, c.item_id, 1, true, 'Fictional expert'), '42501');
      await refused(() => expertRead(db, O, c.item_id), '42501');
      await refused(() => db.query('select * from private.mcy_content_expert_review'), '42501');
    }
    await db.exec('set role service_role;');
    await refused(() => db.query('select * from private.mcy_content_expert_review'), '42501');
    assert.deepEqual((await expertRead(db, O, c.item_id)).rows, [], 'nothing was set: off by default');
  } finally { await db.close(); }
});

test('the Owner switches it per course version; a name is required to turn it on; only courses with guidance qualify', async () => {
  const { db } = await fixture();
  try {
    const { a, c } = await shownCourse(db);
    for (const bad of [[c.item_id, 1, true, null], [c.item_id, 1, true, ''], [c.item_id, 1, true, ' x '], [c.item_id, 1, true, 'x'.repeat(81)], [c.item_id, 1, true, 'Fake <b>'],
      [c.item_id, 1, true, 'see https://x.example'], [c.item_id, 1, true, 'www.example.test'], ['Bad Id', 1, true, 'Fictional expert'], [c.item_id, 0, true, 'Fictional expert'],
      [c.item_id, 1, null, 'Fictional expert'], [c.item_id, 1, false, 'x'.repeat(81)], [null, 1, true, 'Fictional expert']])
      await refused(() => expert(db, O, ...bad), '22023', 'invalid_expert_review');
    await refused(() => expert(db, O, c.item_id, 7, true, 'Fictional expert'), '22023', 'content_item_not_found');
    await refused(() => expert(db, O, a.item_id, 1, true, 'Fictional expert'), '22023', 'expert_review_not_applicable'); // a lesson
    const plain = await save(db, T, null, 'course_group', 'No guidance', { summary: 'Fictional course', lessonIds: [a.item_id] }, 0);
    await refused(() => expert(db, O, plain.item_id, 1, true, 'Fictional expert'), '22023', 'expert_review_not_applicable');
    const on = await expert(db, O, c.item_id, 1, true, '  Fictional expert  ');
    assert.deepEqual([on.reviewed, on.unchanged], [true, false]);
    assert.equal((await expert(db, O, c.item_id, 1, true, 'Fictional expert')).unchanged, true, 'same value and name: no change');
    assert.equal((await expert(db, O, c.item_id, 1, true, 'Another expert')).unchanged, false);
    const off = await expert(db, O, c.item_id, 1, false, null);
    assert.deepEqual([off.reviewed, off.unchanged], [false, false]);
    assert.equal((await expert(db, O, c.item_id, 1, false, null)).unchanged, true);
    const [row] = (await expertRead(db, O, c.item_id)).rows;
    assert.deepEqual([row.seq, row.reviewed, row.expert_name], [1, false, 'Another expert'], 'the name is kept for audit when switched off');
  } finally { await db.close(); }
});

test('a shown course stays shown whether the switch is off or on; the snapshot carries it as guidance.reviewed and never the name', async () => {
  const { db } = await fixture();
  try {
    const { c } = await shownCourse(db);
    let [g] = (await manifest(db)).groups;
    assert.deepEqual([g.id, g.guidance.reviewed], [c.item_id, false], 'off by default and still published');
    await expert(db, O, c.item_id, 1, true, 'Fictional expert');
    [g] = (await manifest(db)).groups;
    assert.deepEqual(g.guidance, { reviewed: true, benefits: guidance.benefits, cautions: guidance.cautions });
    const snap = await snapshot(db);
    assert.equal(JSON.stringify(snap).includes('Fictional expert'), false, 'the expert name never reaches the snapshot');
    assert.equal(JSON.stringify(await manifest(db)).includes('Fictional expert'), false);
    await expert(db, O, c.item_id, 1, false, null);
    [g] = (await manifest(db)).groups;
    assert.equal(g.guidance.reviewed, false);
    // the stored version, its hash and the author's view are untouched by the switch
    const v = await q(db, 'select public.mcy_content_read_version($1::uuid,$2,1) as v', [T, c.item_id]);
    assert.equal(v.payload.guidance.reviewed, false);
  } finally { await db.close(); }
});

test('a new version of the course starts off; the old one keeps its state until the new one is shown; an Owner course with reviewed:true in its text does not bypass the switch', async () => {
  const { db } = await fixture();
  try {
    const { a, c } = await shownCourse(db);
    await expert(db, O, c.item_id, 1, true, 'Fictional expert');
    const v2 = await save(db, T, c.item_id, 'course_group', 'Course of T', { summary: 'Fictional course', lessonIds: [a.item_id], guidance: { ...guidance, cautions: ['Fictional caution', 'Fictional new caution'] } }, 1);
    assert.equal(v2.seq, 2);
    assert.deepEqual((await expertRead(db, O, c.item_id)).rows.map(r => [r.seq, r.reviewed]), [[1, true]], 'no row for the new version: it is off');
    let [g] = (await manifest(db)).groups;
    assert.equal(g.guidance.reviewed, true, 'version 1 is still the shown one');
    await submit(db, T, c.item_id, 2); await review(db, c.item_id, 2, 0); await show(db, c.item_id, 2);
    [g] = (await manifest(db)).groups;
    assert.deepEqual([g.guidance.cautions.length, g.guidance.reviewed], [2, false], 'the new shown version is off until the Owner switches it');
    await expert(db, O, c.item_id, 2, true, 'Fictional expert');
    [g] = (await manifest(db)).groups;
    assert.equal(g.guidance.reviewed, true);
    // an Owner-authored course that wrote reviewed:true into its own text is still off until the switch is used
    const mcy = await save(db, O, null, 'course_group', 'MCY course', { summary: 'Fictional group', lessonIds: [a.item_id], guidance: { ...guidance, reviewed: true } }, 0);
    await submit(db, O, mcy.item_id, 1); await review(db, mcy.item_id, 1, 0); await show(db, mcy.item_id);
    const groups = (await manifest(db)).groups;
    assert.equal(groups.find(x => x.id === mcy.item_id).guidance.reviewed, false);
  } finally { await db.close(); }
});
