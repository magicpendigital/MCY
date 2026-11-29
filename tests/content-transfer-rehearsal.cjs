// Replays the migration chain applied on mcy-staging (through 20261128190142, Owner teacher roster) and then
// 20261129152639_transfer_content_to_teacher.sql LAST, with fictional platform scaffolding. Owner 29/11: the MCY-authored video lessons
// and courses imported for testing move to the first teacher. Proves the move keeps every review decision and visibility switch,
// closes comment shares, is Owner-only and audited, and refuses reading units, other authors and inactive targets.
// Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const { assert, read, one, newDb } = require('./support/pglite-chain.cjs');

const later = ['20261023171210_delete_my_account.sql', '20261102173348_reading_publication.sql', '20261102173513_add_glute_body_region.sql',
  '20261108111116_content_foundation.sql', '20261108162119_content_display.sql', '20261109022545_content_publication.sql',
  '20261110175347_content_snapshot_screens.sql', '20261127031613_teacher_control_plane_rpcs.sql', '20261127072022_teacher_invite_account_kind.sql',
  '20261128030007_teacher_course_groups.sql', '20261128043923_teacher_content_tracking.sql', '20261128053426_content_review_shares.sql',
  '20261128190142_owner_teacher_roster.sql'];
const candidate = '20261129152639_transfer_content_to_teacher.sql';
const candidate2 = '20261129160000_transfer_reading_units.sql'; // reading units become transferable

const id = n => `59000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const O = id(1), T = id(2), U = id(3), E = id(4), L = id(5), O2 = id(6);
const lesson = { youtubeId: 'AAAAAAAAAAA', summary: 'Fictional lesson summary', durationLabel: '0:43', orientation: 'portrait', areas: ['back'] };
const checks = Object.fromEntries(['accessibility', 'actualDurationChecked', 'audienceScope', 'contentAccuracy', 'expertiseConfirmed', 'rightsConfirmed', 'stopGuidance', 'vietnameseAudioReady'].map(k => [k, true]));
const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const imp = (db, item, kind, title, payload) => q(db, 'select public.mcy_content_import($1::uuid,$2,$3,$4,$5::jsonb,null) as v', [O, item, kind, title, JSON.stringify(payload)]);
const save = (db, actor, item, kind, title, payload, seq) => q(db, 'select public.mcy_content_save_version($1::uuid,$2,$3,$4,$5::jsonb,$6::int) as v', [actor, item, kind, title, JSON.stringify(payload), seq]);
const review = (db, actor, item, seq, revision) => q(db, `select public.mcy_content_review_item($1::uuid,$2,$3::int,$4::int,'approved','Fictional qualification text','Fictional review basis text','Fictional rights basis text',$5::jsonb) as v`, [actor, item, seq, revision, JSON.stringify(checks)]);
const setVis = (db, item, seq, visible) => q(db, 'select public.mcy_content_set_visibility($1::uuid,$2,$3::int,$4::boolean) as v', [O, item, seq, visible]);
const share = (db, item, reviewer) => q(db, 'select public.mcy_content_share_set($1::uuid,$2,$3::uuid,true,7) as v', [O, item, reviewer]);
const move = (db, actor, teacher, items) => q(db, 'select public.mcy_content_transfer_to_teacher($1::uuid,$2::uuid,$3::text[]) as v', [actor, teacher, items]);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message));
const asAdmin = async (db, fn) => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };
const counts = db => asAdmin(db, () => q(db, `select jsonb_build_object('items', (select count(*) from private.mcy_content_items), 'versions', (select count(*) from private.mcy_content_versions),
  'states', (select count(*) from private.mcy_content_review_states), 'vis', (select count(*) from private.mcy_content_visibility)) as v`));

const aclSnapshot = db => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname <> 'mcy_content_transfer_to_teacher'
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
) s`);

async function chain() {
  const db = await newDb();
  for (const f of later) await db.exec(read(f));
  await db.exec('alter default privileges in schema public grant all on functions to anon, authenticated, service_role;');
  return db;
}
async function fixture() {
  const db = await chain();
  const before = await aclSnapshot(db);
  await db.exec(read(candidate));
  await db.exec(read(candidate2));
  const after = await aclSnapshot(db);
  await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'owner.fictional@example.test',now()),($2,'teacher.fictional@example.test',now()),
    ($3,'teacher2.fictional@example.test',now()),($4,'ended.fictional@example.test',now()),($5,'learner.fictional@example.test',now()),($6,'owner2.fictional@example.test',now())`, [O, T, U, E, L, O2]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture'),($2,'teacher','global','Fictional fixture'),
    ($3,'teacher','global','Fictional fixture'),($4,'owner','global','Fictional fixture'),($4,'teacher','global','Fictional fixture')`, [O, T, U, O2]);
  await db.query(`insert into public.teachers(user_id,public_name,active) values($1,'Fictional teacher T',true),($2,'Fictional teacher U',true),($3,'Fictional ended teacher',false),($4,'Fictional owner teacher',true)`, [T, U, E, O2]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason,starts_at,ends_at) values($1,'teacher','global','Fictional fixture',now()-interval '3 days',now()-interval '1 day')`, [E]);
  await db.exec('set role service_role;');
  return { db, before, after };
}
// Two lessons (one approved + shown, one pending), a course with MCY guidance, a reading unit; all shared with T for comments.
async function seed(db) {
  await imp(db, 'video-aaa', 'video_lesson', 'Lesson A', lesson);
  await imp(db, 'video-bbb', 'video_lesson', 'Lesson B', { ...lesson, youtubeId: 'BBBBBBBBBBB' });
  await imp(db, 'group-ccc', 'course_group', 'Course C', { summary: 'Fictional course', lessonIds: ['video-aaa', 'video-bbb'], guidance: { benefits: [], cautions: [] } });
  await imp(db, 'reading-ddd', 'reading_unit', 'Reading D', { summary: 'Fictional reading' });
  await imp(db, 'text-eee', 'screen_text', 'Text E', { key: 'discover.freeCourses', value: 'Fictional text' });
  await review(db, O, 'video-aaa', 1, 0);
  await setVis(db, 'video-aaa', 1, true);
  for (const item of ['video-aaa', 'video-bbb', 'group-ccc']) await share(db, item, T);
}

test('the candidate adds one service-only definer function and widens one check; nothing else changes', async () => {
  const { db, before, after } = await fixture();
  try {
    assert.deepEqual(after, before);
    await db.exec('reset role;');
    const fn = await one(db, `select p.prosecdef as definer, array_to_string(p.proconfig, ',') as config, p.proacl::text as acl,
      has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as auth,
      has_function_privilege('service_role', p.oid, 'execute') as service
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'mcy_content_transfer_to_teacher'`);
    assert.deepEqual([fn.definer, fn.config, fn.anon, fn.auth, fn.service], [true, 'search_path=""', false, false, true]);
    assert.equal(/(^|[{,])=X\//.test(fn.acl), false, 'PUBLIC has no EXECUTE');
    const c = await one(db, `select pg_get_constraintdef(c.oid) as d from pg_constraint c where c.conrelid = 'private.mcy_content_events'::regclass and c.contype = 'c' and c.conname = 'mcy_content_events_kind_check'`);
    assert.match(c.d, /transfer/);
    await db.exec('set role authenticated;');
    await refused(() => move(db, O, T, ['video-aaa']), '42501');
  } finally { await db.close(); }
});

test('the move keeps versions, review decisions and visibility, ends the shares, audits each item, and the teacher then owns the content', async () => {
  const { db } = await fixture();
  try {
    await seed(db);
    const base = await counts(db);
    const hashes = await asAdmin(db, () => q(db, `select jsonb_object_agg(item_id || '#' || seq, content_hash) as v from private.mcy_content_versions`));
    const r = await move(db, O, T, ['group-ccc', 'video-bbb', 'video-aaa']);
    assert.deepEqual([r.moved, r.already_theirs, r.shares_closed, [...r.item_ids].sort()], [3, 0, 3, ['group-ccc', 'video-aaa', 'video-bbb']]);
    assert.deepEqual(await counts(db), base, 'no row added or removed in items, versions, review states or visibility');
    assert.deepEqual(await asAdmin(db, () => q(db, `select jsonb_object_agg(item_id || '#' || seq, content_hash) as v from private.mcy_content_versions`)), hashes);
    const rows = await asAdmin(db, () => db.query(`select item_id, author_kind, author_id from private.mcy_content_items order by item_id`).then(x => x.rows));
    assert.deepEqual(rows.map(x => [x.item_id, x.author_kind, x.author_id]), [['group-ccc', 'teacher', T], ['reading-ddd', 'mcy', null], ['text-eee', 'mcy', null], ['video-aaa', 'teacher', T], ['video-bbb', 'teacher', T]]);
    // The earlier decision still applies to the unchanged version; the pending one stays pending. No review record was written.
    const list = await q(db, 'select public.mcy_content_list($1::uuid) as v', [O]);
    const by = Object.fromEntries(list.items.map(i => [i.item_id, i]));
    assert.deepEqual([by['video-aaa'].review.decision, by['video-aaa'].approved_seq, by['video-bbb'].review.decision, by['video-bbb'].approved_seq], ['approved', 1, 'pending', null]);
    assert.equal(by['video-aaa'].author_kind, 'teacher');
    assert.equal(by['video-aaa'].author_label, 'Fictional teacher T');
    assert.equal(by['text-eee'].author_kind, 'mcy');
    const vis = await asAdmin(db, () => db.query(`select item_id, visible from private.mcy_content_visibility`).then(x => x.rows));
    assert.deepEqual(vis.map(x => [x.item_id, x.visible]), [['video-aaa', true]]);
    // Audit: one 'transfer' event per item with the previous author; shares closed with audit rows.
    const ev = await asAdmin(db, () => db.query(`select item_id, actor_id, seq, payload from private.mcy_content_events where kind = 'transfer' order by item_id`).then(x => x.rows));
    assert.deepEqual(ev.map(x => [x.item_id, x.actor_id, x.seq, x.payload.from.author_kind, x.payload.from.author_id, x.payload.to.author_id]),
      [['group-ccc', O, 1, 'mcy', null, T], ['video-aaa', O, 1, 'mcy', null, T], ['video-bbb', O, 1, 'mcy', null, T]]);
    assert.equal(ev[0].payload.content_hash, hashes['group-ccc#1']);
    const sh = await asAdmin(db, () => one(db, `select (select count(*) from private.mcy_content_shares where active)::int as active, (select count(*) from private.mcy_content_share_events where not active)::int as closed`));
    assert.deepEqual([sh.active, sh.closed], [0, 3]);
    // The teacher now sees and edits them; the Owner no longer edits them but still reviews.
    const mine = await q(db, 'select public.mcy_content_list($1::uuid) as v', [T]);
    assert.deepEqual(mine.items.map(i => i.item_id).sort(), ['group-ccc', 'video-aaa', 'video-bbb']);
    const v2 = await save(db, T, 'video-aaa', 'video_lesson', 'Lesson A edited by teacher', lesson, 1);
    assert.deepEqual([v2.seq, v2.status], [2, 'draft']);
    await refused(() => save(db, O, 'video-bbb', 'video_lesson', 'Owner edit', lesson, 1), '42501', 'teacher_content_is_reviewed_not_edited');
    await refused(() => share(db, 'video-bbb', T), '22023', 'invalid_share');
  } finally { await db.close(); }
});

test('a transferred course keeps MCY guidance until the teacher drops it (teacher save rule stays unchanged)', async () => {
  const { db } = await fixture();
  try {
    await seed(db);
    await move(db, O, T, ['group-ccc', 'video-aaa', 'video-bbb']);
    await refused(() => save(db, T, 'group-ccc', 'course_group', 'Course C', { summary: 'Fictional course', lessonIds: ['video-aaa', 'video-bbb'], guidance: { benefits: [], cautions: [] } }, 1), '22023', 'course_lessons_not_own');
    const ok = await save(db, T, 'group-ccc', 'course_group', 'Course C', { summary: 'Fictional course', lessonIds: ['video-aaa', 'video-bbb'] }, 1);
    assert.equal(ok.seq, 2);
  } finally { await db.close(); }
});

test('only the verified Owner moves content, and only valid MCY lessons and courses to an active, verified teacher who is not an Owner', async () => {
  const { db } = await fixture();
  try {
    await seed(db);
    for (const actor of [T, U, L, id(99), null]) await refused(() => move(db, actor, T, ['video-aaa']), '42501');
    await refused(() => move(db, O, U, ['text-eee']), '22023', 'content_kind_not_transferable');
    await refused(() => move(db, O, U, ['video-zzz']), '22023', 'content_item_not_found');
    for (const target of [L, E, O2, id(98)]) await refused(() => move(db, O, target, ['video-aaa']), '22023', 'teacher_not_active');
    for (const target of [null, O]) await refused(() => move(db, O, target, ['video-aaa']), '22023', 'invalid_transfer');
    for (const items of [null, [], ['video-aaa', 'video-aaa'], ['Bad Id'], [null], Array.from({ length: 101 }, (_, i) => `video-${i}`)]) await refused(() => move(db, O, T, items), '22023', 'invalid_transfer');
    // Atomic: one bad item among good ones moves nothing.
    await refused(() => move(db, O, T, ['video-aaa', 'text-eee']), '22023', 'content_kind_not_transferable');
    assert.equal(await asAdmin(db, () => q(db, `select count(*)::int as v from private.mcy_content_items where author_kind = 'teacher'`)), 0);
    // Another teacher's item is not movable; an ended Owner role is refused.
    await move(db, O, T, ['video-bbb']);
    await refused(() => move(db, O, U, ['video-bbb']), '22023', 'content_not_mcy_authored');
    await asAdmin(db, () => db.query(`update private.role_assignments set ends_at = now() - interval '1 minute', starts_at = now() - interval '1 day' where user_id = $1 and role = 'owner'`, [O]));
    await refused(() => move(db, O, T, ['video-aaa']), '42501');
  } finally { await db.close(); }
});

test('repeating a move is idempotent and writes no second audit row', async () => {
  const { db } = await fixture();
  try {
    await seed(db);
    await move(db, O, T, ['video-aaa']);
    const again = await move(db, O, T, ['video-aaa', 'video-bbb']);
    assert.deepEqual([again.moved, again.already_theirs, again.shares_closed], [1, 1, 1]);
    const n = await asAdmin(db, () => q(db, `select count(*)::int as v from private.mcy_content_events where kind = 'transfer'`));
    assert.equal(n, 2);
  } finally { await db.close(); }
});

test('the drift guard refuses a changed events check', async () => {
  const db = await chain();
  try {
    await db.exec(`alter table private.mcy_content_events drop constraint mcy_content_events_kind_check; alter table private.mcy_content_events add constraint mcy_content_events_kind_check check (kind in ('save','submit','import','other'));`);
    await assert.rejects(() => db.exec(read(candidate)), /kind check changed or missing/);
  } finally { await db.close(); }
});

test('reading units move too: their approval and switch carry over, the teacher can read but not save them, the Owner can no longer re-import them', async () => {
  const { db } = await fixture();
  try {
    await seed(db);
    await review(db, O, 'reading-ddd', 1, 0);
    const base = await counts(db);
    const r = await move(db, O, T, ['reading-ddd']);
    assert.deepEqual([r.moved, r.shares_closed], [1, 0]);
    assert.deepEqual(await counts(db), base);
    const list = await q(db, 'select public.mcy_content_list($1::uuid) as v', [O]);
    const item = list.items.find(i => i.item_id === 'reading-ddd');
    assert.deepEqual([item.author_kind, item.review.decision, item.approved_seq], ['teacher', 'approved', 1]);
    const read = await q(db, 'select public.mcy_content_read_version($1::uuid,$2,null) as v', [T, 'reading-ddd']);
    assert.equal(read.kind, 'reading_unit');
    await refused(() => save(db, T, 'reading-ddd', 'reading_unit', 'Reading D edited', { summary: 'Fictional reading' }, 1), '42501', 'content_kind_not_allowed');
    await refused(() => imp(db, 'reading-ddd', 'reading_unit', 'Reading D again', { summary: 'Changed' }), '42501', 'teacher_content_is_reviewed_not_edited');
  } finally { await db.close(); }
});

test('the reading-unit patch refuses a changed transfer function', async () => {
  const db = await chain();
  try {
    await db.exec(read(candidate));
    await db.exec(`do $$ declare d text; begin select pg_get_functiondef(p.oid) into d from pg_proc p where p.proname = 'mcy_content_transfer_to_teacher'; execute replace(d, 'content_kind_not_transferable', 'something_else'); end $$;`);
    await assert.rejects(() => db.exec(read(candidate2)), /kind checks found, expected 1/);
  } finally { await db.close(); }
});
