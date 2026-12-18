// Replays the migration chain applied on mcy-staging (through 20261129161719 is not needed here: only the save function matters,
// so the chain runs through 20261128190142) and then the E1 migration 20261130015023_teacher_course_guidance.sql LAST, with
// fictional platform scaffolding. A teacher may write and edit the guidance (benefits/cautions) of their own course, always stored as
// reviewed:false and bounded; every other S1 rule stays; an approved and switched-on version reaches the public snapshot with
// reviewed:false. Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const { assert, read, one, newDb } = require('./support/pglite-chain.cjs');

const later = ['20261023171210_delete_my_account.sql', '20261102173348_reading_publication.sql', '20261102173513_add_glute_body_region.sql',
  '20261108111116_content_foundation.sql', '20261108162119_content_display.sql', '20261109022545_content_publication.sql',
  '20261110175347_content_snapshot_screens.sql', '20261127031613_teacher_control_plane_rpcs.sql', '20261127072022_teacher_invite_account_kind.sql',
  '20261128030007_teacher_course_groups.sql', '20261128043923_teacher_content_tracking.sql', '20261128053426_content_review_shares.sql',
  '20261128190142_owner_teacher_roster.sql'];
const candidate = '20261130015023_teacher_course_guidance.sql';

const id = n => `5a000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const O = id(1), T = id(2), U = id(3), S = id(4);
const checks = Object.fromEntries(['accessibility', 'actualDurationChecked', 'audienceScope', 'contentAccuracy', 'expertiseConfirmed', 'rightsConfirmed', 'stopGuidance', 'vietnameseAudioReady'].map(k => [k, true]));
const lesson = { youtubeId: 'AAAAAAAAAAA', summary: 'Fictional lesson summary', durationLabel: '0:43', orientation: 'portrait' };
const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const save = (db, actor, item, kind, title, payload, seq) => q(db, 'select public.mcy_content_save_version($1::uuid,$2,$3,$4,$5::jsonb,$6::int) as v', [actor, item, kind, title, JSON.stringify(payload), seq]);
const submit = (db, actor, item, seq) => q(db, 'select public.mcy_content_submit($1::uuid,$2,$3::int) as v', [actor, item, seq]);
const review = (db, item, seq, revision) => q(db, `select public.mcy_content_review_item($1::uuid,$2,$3::int,$4::int,'approved','Fictional qualification text','Fictional review basis text','Fictional rights basis text',$5::jsonb) as v`, [O, item, seq, revision, JSON.stringify(checks)]);
const show = (db, item, seq = 1) => q(db, 'select public.mcy_content_set_visibility($1::uuid,$2,$3::int,true) as v', [O, item, seq]);
const snapshot = db => q(db, 'select public.mcy_content_snapshot($1::uuid) as v', [O]);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message));

const aclSnapshot = db => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
) s`);
const body = db => q(db, `select p.prosrc as v from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'mcy_content_save_version'`);

async function fixture({ apply = true } = {}) {
  const db = await newDb();
  for (const f of later) await db.exec(read(f));
  await db.exec('alter default privileges in schema public grant all on functions to anon, authenticated, service_role;');
  const before = await aclSnapshot(db), bodyBefore = await body(db);
  if (apply) await db.exec(read(candidate));
  const after = await aclSnapshot(db), bodyAfter = await body(db);
  for (const u of [O, T, U, S]) await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())', [u, `fictional-${u.slice(-1)}@example.test`]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture'),($2,'teacher','global','Fictional fixture'),($3,'teacher','global','Fictional fixture')`, [O, T, U]);
  await db.query(`insert into public.teachers(user_id,public_name,active) values($1,'Fictional teacher T',true),($2,'Fictional teacher U',true)`, [T, U]);
  await db.exec('set role service_role;');
  return { db, before, after, bodyBefore, bodyAfter };
}

const guidance = { reviewed: false, benefits: ['Fictional benefit one', 'Fictional benefit two'], cautions: ['Fictional caution'] };

test('before the candidate a teacher course with guidance is refused; the patch changes only the save function body, never a privilege', async () => {
  const old = await fixture({ apply: false });
  try {
    const a = await save(old.db, T, null, 'video_lesson', 'Lesson', lesson, 0);
    await refused(() => save(old.db, T, null, 'course_group', 'Course', { summary: 'Fictional course', lessonIds: [a.item_id], guidance }, 0), '22023', 'course_lessons_not_own');
  } finally { await old.db.close(); }
  const { db, before, after, bodyBefore, bodyAfter } = await fixture();
  try {
    assert.deepEqual(after, before, 'ACL, RLS, security definer and search_path are unchanged');
    assert.notEqual(bodyAfter, bodyBefore);
    assert.equal(bodyAfter.includes("p_payload ? 'guidance' or jsonb_typeof"), false);
    assert.equal(bodyAfter.split('course_lessons_not_own').length - 1, 1);
    await db.exec('reset role;');
    await refused(() => db.exec(read(candidate)), 'P0001'); // drift guard: it does not patch twice
  } finally { await db.close(); }
});

test('a teacher writes, keeps, edits and removes guidance on their own course; it is always unreviewed', async () => {
  const { db } = await fixture();
  try {
    const a = await save(db, T, null, 'video_lesson', 'Lesson A', lesson, 0);
    const b = await save(db, T, null, 'video_lesson', 'Lesson B', { ...lesson, youtubeId: 'BBBBBBBBBBB' }, 0);
    const base = { summary: 'Fictional course', lessonIds: [a.item_id, b.item_id] };
    const c1 = await save(db, T, null, 'course_group', 'Course of T', { ...base, guidance }, 0);        // new course with guidance
    assert.deepEqual([c1.seq, c1.status, c1.unchanged], [1, 'draft', false]);
    const same = await save(db, T, c1.item_id, 'course_group', 'Course of T', { ...base, guidance }, 1);   // saved again unchanged
    assert.equal(same.unchanged, true, 'an identical save makes no new version');
    const edited = await save(db, T, c1.item_id, 'course_group', 'Course of T', { ...base, guidance: { ...guidance, cautions: ['Fictional caution', 'Fictional second caution'] } }, 1);
    assert.deepEqual([edited.seq, edited.unchanged], [2, false]);
    const kept = await save(db, T, c1.item_id, 'course_group', 'Course of T renamed', { ...base, guidance: { ...guidance, cautions: ['Fictional caution', 'Fictional second caution'] } }, 2);
    assert.equal(kept.seq, 3);                                                                               // renaming keeps the guidance
    const emptyLists = await save(db, T, c1.item_id, 'course_group', 'Course of T renamed', { ...base, guidance: { reviewed: false, benefits: [], cautions: [] } }, 3);
    assert.equal(emptyLists.seq, 4);
    const none = await save(db, T, c1.item_id, 'course_group', 'Course of T renamed', base, 4);              // removing guidance is allowed
    assert.equal(none.seq, 5);
    const read5 = await q(db, 'select public.mcy_content_read_version($1::uuid,$2,5) as v', [T, c1.item_id]);
    assert.equal('guidance' in read5.payload, false);
    const read3 = await q(db, 'select public.mcy_content_read_version($1::uuid,$2,3) as v', [T, c1.item_id]);
    assert.deepEqual(read3.payload.guidance.cautions, ['Fictional caution', 'Fictional second caution']);
    const edge = { reviewed: false, benefits: Array.from({ length: 8 }, (_, n) => 'b' + n), cautions: ['x'.repeat(300)] };
    assert.equal((await save(db, T, null, 'course_group', 'Edge limits', { ...base, guidance: edge }, 0)).seq, 1, '8 items and 300 characters are accepted');
  } finally { await db.close(); }
});

test('the author can never mark guidance reviewed or send a malformed shape; the lesson rule still holds', async () => {
  const { db } = await fixture();
  try {
    const a = await save(db, T, null, 'video_lesson', 'Lesson A', lesson, 0);
    const other = await save(db, U, null, 'video_lesson', 'Lesson of U', lesson, 0);
    const base = { summary: 'Fictional course', lessonIds: [a.item_id] };
    const bad = [
      { ...guidance, reviewed: true }, { benefits: guidance.benefits, cautions: guidance.cautions }, { ...guidance, reviewed: 'false' }, { ...guidance, reviewed: null },
      { ...guidance, extra: 'x' }, { reviewed: false, benefits: ['x'] }, { reviewed: false, cautions: ['x'] },
      { ...guidance, benefits: Array.from({ length: 9 }, (_, n) => 'b' + n) }, { ...guidance, cautions: ['x'.repeat(301)] },
      { ...guidance, benefits: [''] }, { ...guidance, benefits: ['   '] }, { ...guidance, benefits: [1] }, { ...guidance, benefits: [null] }, { ...guidance, benefits: 'x' },
      { ...guidance, cautions: { a: 'x' } }, null, [], 'x', 1, true,
    ];
    for (const g of bad) await refused(() => save(db, T, null, 'course_group', 'Bad', { ...base, guidance: g }, 0), '22023', 'course_lessons_not_own');
    for (const lessonIds of [[a.item_id, other.item_id], [], ['video-missing']]) await refused(() => save(db, T, null, 'course_group', 'Bad', { summary: 'Fictional course', lessonIds, guidance }, 0), '22023', 'course_lessons_not_own');
    // A refused save adds nothing; another teacher and the Owner still cannot write this course
    const c = await save(db, T, null, 'course_group', 'Course of T', { ...base, guidance }, 0);
    await refused(() => save(db, T, c.item_id, 'course_group', 'x', { ...base, guidance: { ...guidance, reviewed: true } }, 1), '22023', 'course_lessons_not_own');
    assert.equal((await q(db, 'select public.mcy_content_read_version($1::uuid,$2,null) as v', [T, c.item_id])).latest_seq, 1);
    await refused(() => save(db, U, c.item_id, 'course_group', 'x', { summary: 'Fictional course', lessonIds: [other.item_id], guidance }, 1), '42501', 'content_access_required');
    await refused(() => save(db, O, c.item_id, 'course_group', 'x', { ...base, guidance }, 1), '42501', 'teacher_content_is_reviewed_not_edited');
    // Other kinds stay MCY-only for a teacher; the Owner's own courses keep accepting reviewed guidance
    await refused(() => save(db, T, null, 'reading_unit', 'x', lesson, 0), '42501', 'content_kind_not_allowed');
    await refused(() => save(db, T, null, 'screen_text', 'x', { locale: 'vi-VN', entries: { a: 'b' } }, 0), '42501', 'content_kind_not_allowed');
    const mcy = await save(db, O, null, 'video_lesson', 'MCY lesson', lesson, 0);
    const g = await save(db, O, null, 'course_group', 'MCY course', { summary: 'Fictional group', lessonIds: [mcy.item_id, a.item_id], guidance: { ...guidance, reviewed: true } }, 0);
    assert.equal(g.seq, 1);
  } finally { await db.close(); }
});

test('an approved and switched-on teacher course reaches learners with its guidance still marked unreviewed; nothing shows before approval', async () => {
  const { db } = await fixture();
  try {
    const { buildManifest } = await import('../supabase/functions/_shared/contentPublication.ts');
    const a = await save(db, T, null, 'video_lesson', 'Lesson A', lesson, 0);
    const c = await save(db, T, null, 'course_group', 'Course of T', { summary: 'Fictional course', lessonIds: [a.item_id], guidance }, 0);
    await submit(db, T, a.item_id, 1); await review(db, a.item_id, 1, 0); await show(db, a.item_id);
    await submit(db, T, c.item_id, 1);
    assert.deepEqual(buildManifest(await snapshot(db), new Date('2026-11-30T00:00:00Z')).groups, [], 'submitted but not approved: nothing is published');
    await review(db, c.item_id, 1, 0);
    assert.deepEqual(buildManifest(await snapshot(db), new Date('2026-11-30T00:00:00Z')).groups, [], 'approved but not switched on: nothing is published');
    await show(db, c.item_id);
    const [g] = buildManifest(await snapshot(db), new Date('2026-11-30T00:00:00Z')).groups;
    assert.deepEqual(g.guidance, { reviewed: false, benefits: guidance.benefits, cautions: guidance.cautions });
    assert.equal(g.byline, null, 'no verified public page, so no name reaches learners (Owner 3/12, ce4b39e); the shown-byline case is covered by tests/content-publication.test.mjs and tests/teacher-profile-rehearsal.cjs');
  } finally { await db.close(); }
});
