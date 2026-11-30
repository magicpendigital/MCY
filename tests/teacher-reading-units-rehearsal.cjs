// Replays the migration chain applied on mcy-staging (through the E1 guidance patch) and then the E2 migration
// 20261130021317_teacher_reading_units.sql LAST, with fictional platform scaffolding. A teacher may save new versions of a reading
// unit they own (never create one); a new version needs its own Owner approval; the new service-only read lists only approved
// reading versions; the shared review and publication tables carry a second approved version of the same unit.
// Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const { assert, read, one, newDb } = require('./support/pglite-chain.cjs');

const later = ['20261023171210_delete_my_account.sql', '20261102173348_reading_publication.sql', '20261102173513_add_glute_body_region.sql',
  '20261108111116_content_foundation.sql', '20261108162119_content_display.sql', '20261109022545_content_publication.sql',
  '20261110175347_content_snapshot_screens.sql', '20261127031613_teacher_control_plane_rpcs.sql', '20261127072022_teacher_invite_account_kind.sql',
  '20261128030007_teacher_course_groups.sql', '20261128043923_teacher_content_tracking.sql', '20261128053426_content_review_shares.sql',
  '20261128190142_owner_teacher_roster.sql', '20261129152639_transfer_content_to_teacher.sql', '20261129153729_transfer_reading_units.sql',
  '20261130015023_teacher_course_guidance.sql'];
const candidate = '20261130021317_teacher_reading_units.sql';

const id = n => `5b000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const O = id(1), T = id(2), U = id(3), S = id(4);
const checks = Object.fromEntries(['accessibility', 'actualDurationChecked', 'audienceScope', 'contentAccuracy', 'expertiseConfirmed', 'rightsConfirmed', 'stopGuidance', 'vietnameseAudioReady'].map(k => [k, true]));
const unit = (title, extra = {}) => ({ unitId: 'fictional.unit', revision: 'r1', locale: 'vi-VN', title, stopGuidance: 'Fictional stop guidance', steps: [{ id: 'step-1', order: 1, title: 'First', body: 'Fictional body' }], media: [], ...extra });
const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const imp = (db, item, kind, title, payload) => q(db, 'select public.mcy_content_import($1::uuid,$2,$3,$4,$5::jsonb,null) as v', [O, item, kind, title, JSON.stringify(payload)]);
const save = (db, actor, item, kind, title, payload, seq) => q(db, 'select public.mcy_content_save_version($1::uuid,$2,$3,$4,$5::jsonb,$6::int) as v', [actor, item, kind, title, JSON.stringify(payload), seq]);
const submit = (db, actor, item, seq) => q(db, 'select public.mcy_content_submit($1::uuid,$2,$3::int) as v', [actor, item, seq]);
const review = (db, item, seq, revision) => q(db, `select public.mcy_content_review_item($1::uuid,$2,$3::int,$4::int,'approved','Fictional qualification text','Fictional review basis text','Fictional rights basis text',$5::jsonb) as v`, [O, item, seq, revision, JSON.stringify(checks)]);
const move = (db, items) => q(db, 'select public.mcy_content_transfer_to_teacher($1::uuid,$2::uuid,$3::text[]) as v', [O, T, items]);
const versions = (db, actor = O) => q(db, 'select public.mcy_reading_unit_versions($1::uuid) as v', [actor]);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message));
const asAdmin = async (db, fn) => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };

const aclSnapshot = db => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname <> 'mcy_reading_unit_versions'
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
// reading-t is moved to teacher T and approved at version 1; reading-m stays MCY's; reading-u moves to the other teacher U.
async function seed(db) {
  await imp(db, 'reading-t', 'reading_unit', 'Unit T', unit('Unit T'));
  await imp(db, 'reading-m', 'reading_unit', 'Unit M', unit('Unit M'));
  await review(db, 'reading-t', 1, 0);
  await move(db, ['reading-t']);
}

test('before the candidate a teacher cannot save a reading unit; the patch widens only the kind checks and adds one service-only read', async () => {
  const old = await fixture({ apply: false });
  try {
    await seed(old.db);
    await refused(() => save(old.db, T, 'reading-t', 'reading_unit', 'Unit T', unit('Unit T', { intro: 'More' }), 1), '42501', 'content_kind_not_allowed');
  } finally { await old.db.close(); }
  const { db, before, after, bodyBefore, bodyAfter } = await fixture();
  try {
    assert.deepEqual(after, before, 'every other function, table and policy keeps its ACL, RLS, security definer and search_path');
    assert.notEqual(bodyAfter, bodyBefore);
    assert.equal(bodyAfter.split("p_kind = 'reading_unit' and p_item_id is null").length - 1, 2, 'both teacher kind checks (before and after the lock) were patched');
    await db.exec('reset role;');
    const fn = await one(db, `select p.prosecdef as definer, array_to_string(p.proconfig, ',') as config, p.proacl::text as acl,
      has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as auth, has_function_privilege('service_role', p.oid, 'execute') as service
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'mcy_reading_unit_versions'`);
    assert.deepEqual([fn.definer, fn.config, fn.anon, fn.auth, fn.service], [true, 'search_path=""', false, false, true]);
    assert.equal(/(^|[{,])=X\//.test(fn.acl), false, 'PUBLIC has no EXECUTE');
    await db.exec('set role authenticated;');
    await refused(() => versions(db), '42501');
    await db.exec('reset role;');
    await refused(() => db.exec(read(candidate)), 'P0001'); // the drift guard stops a second patch (the function would also already exist)
  } finally { await db.close(); }
});

test('a teacher saves new versions of a reading unit they own, never creates one, and nobody else can edit it', async () => {
  const { db } = await fixture();
  try {
    await seed(db);
    const next = unit('Unit T', { intro: 'Fictional intro written by the teacher' });
    const s2 = await save(db, T, 'reading-t', 'reading_unit', 'Unit T', next, 1);
    assert.deepEqual([s2.seq, s2.status, s2.unchanged], [2, 'draft', false]);
    assert.equal((await save(db, T, 'reading-t', 'reading_unit', 'Unit T', next, 2)).unchanged, true, 'an identical save adds no version');
    assert.equal((await submit(db, T, 'reading-t', 2)).status, 'submitted');
    // No creation, whatever the payload; screen texts stay MCY-only
    await refused(() => save(db, T, null, 'reading_unit', 'New unit', unit('New unit'), 0), '42501', 'content_kind_not_allowed');
    await refused(() => save(db, T, null, 'screen_text', 'x', { locale: 'vi-VN', entries: { a: 'b' } }, 0), '42501', 'content_kind_not_allowed');
    // MCY's unit, another teacher's access, the Owner on a teacher unit, a stranger and a size above the limit
    await refused(() => save(db, T, 'reading-m', 'reading_unit', 'Unit M', unit('Unit M', { intro: 'x' }), 1), '42501', 'content_access_required');
    await refused(() => save(db, U, 'reading-t', 'reading_unit', 'Unit T', unit('Unit T', { intro: 'y' }), 2), '42501', 'content_access_required');
    await refused(() => save(db, O, 'reading-t', 'reading_unit', 'Unit T', unit('Unit T', { intro: 'z' }), 2), '42501', 'teacher_content_is_reviewed_not_edited');
    await refused(() => save(db, S, 'reading-t', 'reading_unit', 'Unit T', next, 2), '42501');
    await refused(() => save(db, T, 'reading-t', 'reading_unit', 'Unit T', unit('Unit T', { intro: 'x'.repeat(24000) }), 2), '22023', 'invalid_content');
    await refused(() => save(db, T, 'reading-t', 'video_lesson', 'Unit T', next, 2), '22023', 'content_kind_mismatch');
    assert.equal((await q(db, 'select public.mcy_content_read_version($1::uuid,$2,null) as v', [T, 'reading-t'])).latest_seq, 2, 'refused saves add no version');
    // The Owner and the other teacher cannot create reading units differently from before: the Owner still creates them
    assert.equal((await save(db, O, null, 'reading_unit', 'Owner unit', unit('Owner unit'), 0)).seq, 1);
    // A removed teacher role stops reading-unit saves too
    await db.exec('reset role;'); await db.query('delete from private.role_assignments where user_id=$1', [T]); await db.exec('set role service_role;');
    await refused(() => save(db, T, 'reading-t', 'reading_unit', 'Unit T', unit('Unit T', { intro: 'later' }), 2), '42501');
  } finally { await db.close(); }
});

test('only approved reading versions are listed; a second approved version of the same unit can carry its own publication switch', async () => {
  const { db } = await fixture();
  try {
    await seed(db);
    await imp(db, 'video-v', 'video_lesson', 'Video', { youtubeId: 'AAAAAAAAAAA', summary: 'Fictional', durationLabel: '0:43', orientation: 'portrait' });
    await review(db, 'video-v', 1, 0);
    const first = await versions(db);
    assert.deepEqual(first.map(v => [v.item_id, v.seq, v.title]), [['reading-t', 1, 'Unit T']], 'unapproved reading-m and the approved video are not listed');
    assert.equal(first[0].payload.title, 'Unit T');
    const s2 = await save(db, T, 'reading-t', 'reading_unit', 'Unit T', unit('Unit T', { intro: 'Teacher text' }), 1);
    assert.equal((await versions(db)).length, 1, 'a saved or submitted version is not listed until approved');
    await submit(db, T, 'reading-t', 2);
    assert.equal((await versions(db)).length, 1);
    await review(db, 'reading-t', 2, 0);
    const both = await versions(db);
    assert.deepEqual(both.map(v => [v.item_id, v.seq, v.content_hash === s2.content_hash]), [['reading-t', 1, false], ['reading-t', 2, true]]);
    // The legacy switch RPC accepts the new version's candidate (shared review and publication tables), and the snapshot carries both
    const cand = { id: 'reading-t', version: s2.content_hash, scope: 'learning_reading', title: 'Unit T' };
    const set = await q(db, 'select public.mcy_reading_publication_set($1::uuid,$2::jsonb,true,$3) as v', [O, JSON.stringify(cand), 'inherit']);
    assert.deepEqual([set.content_version === s2.content_hash, set.visible], [true, true]);
    const snap = await q(db, 'select public.mcy_reading_publication_snapshot($1::uuid) as v', [O]);
    assert.deepEqual(snap.approved.filter(a => a.candidate_id === 'reading-t').length, 2);
    assert.deepEqual(snap.rows.filter(r => r.candidate_id === 'reading-t').map(r => [r.content_version === s2.content_hash, r.visible]), [[true, true]]);
    // Reading the list needs an active Owner or teacher; a stranger and a removed role are refused; it changes nothing
    await refused(() => versions(db, S), '42501');
    const counts = () => asAdmin(db, () => q(db, `select jsonb_build_object('v', (select count(*) from private.mcy_content_versions), 'e', (select count(*) from private.mcy_content_events), 's', (select count(*) from private.mcy_content_review_states)) as v`));
    const c1 = await counts(); await versions(db, T); assert.deepEqual(await counts(), c1);
  } finally { await db.close(); }
});
