// Replays the staging chain through the teacher media agreement, then 20261225180000_reading_web_publication.sql, with fictional
// users. Checks: preconditions, grants and RLS, the web switch (Owner only, needs the app switch, a named author and consent), live
// revocation (app off, new review, withdrawal, author deactivated) and the agreement moving to 0.2.
// Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const crypto = require('node:crypto');
const path = require('node:path');
const { assert, read, one, denied, hex, PGlite, pgcrypto } = require('./support/pglite-chain.cjs');
const { lc3Db } = require('./support/lc3d-chain.cjs');

const later = ['20261211190055_lc3d_owner_teacher_content_list.sql', '20261211190157_lc3d_transfer_reading_units_and_byline_flag.sql',
  '20261212122817_lc3d_content_list_leaver_id.sql', '20261213015031_content_list_labels_missing.sql', '20261214074758_chut_lesson_pool.sql',
  '20261222024433_teacher_media_agreement.sql'];
const candidate = '20261225180000_reading_web_publication.sql';
const O = '8a000000-0000-4000-8000-000000000001', T = '8a000000-0000-4000-8000-000000000002', L = '8a000000-0000-4000-8000-000000000003';
const unit = { id: 'reading-fictional-web', scope: 'learning_reading', title: 'Fictional web reading', version: hex('a') };
const checks = Object.fromEntries(['accessibility', 'actualDurationChecked', 'audienceScope', 'contentAccuracy', 'expertiseConfirmed', 'rightsConfirmed', 'stopGuidance', 'vietnameseAudioReady'].map(k => [k, true]));
const readingChecks = { ...checks, vietnameseAudioReady: false, actualDurationChecked: false };

const contract = () => import(require('node:url').pathToFileURL(path.join(__dirname, '../supabase/functions/_shared/teacherMediaAgreementContract.ts')).href);
let dump;
const chain = () => dump ??= (async () => {
  const d = await lc3Db();
  for (const f of later) await d.exec(read(f));
  const out = await d.dumpDataDir('none');
  await d.close();
  return out;
})();

async function fixture() {
  const db = new PGlite({ loadDataDir: await chain(), extensions: { pgcrypto } });
  await db.exec(read(candidate));
  for (const id of [O, T, L]) await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())`, [id, `web-${id.slice(-1)}@example.test`]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture'),($2,'teacher','global','Fictional fixture')`, [O, T]);
  await db.query(`insert into public.teachers(user_id,public_name,active) values($1,'Fictional Teacher Lan',true)`, [T]);
  await db.query(`insert into private.mcy_content_items(item_id,kind,author_kind,author_id,created_by) values($1,'reading_unit','teacher',$2,$2)`, [unit.id, T]);
  await db.query(`insert into private.mcy_content_versions(item_id,seq,content_hash,title,payload,status,created_by) values($1,1,$2,$3,'{}'::jsonb,'submitted',$4)`, [unit.id, unit.version, unit.title, T]);
  return db;
}

const asService = db => db.exec('set role service_role;');
const asOwner = db => db.exec('reset role;');
const review = (db, decision, revision, u = unit) => one(db, `select public.mcy_content_review_save($1::uuid,$2::jsonb,$3::int,$4,'Fictional qualification text','Fictional review basis text','Fictional rights basis text',$5::jsonb) as v`,
  [O, JSON.stringify(u), revision, decision, JSON.stringify(readingChecks)]);
const setApp = (db, visible, u = unit) => one(db, `select public.mcy_reading_publication_set($1::uuid,$2::jsonb,$3::boolean,'allow') as v`, [O, JSON.stringify(u), visible]).then(r => r.v);
const setWeb = (db, web, actor = O, u = unit) => one(db, 'select public.mcy_reading_publication_set_web($1::uuid,$2::jsonb,$3::boolean) as v', [actor, JSON.stringify(u), web]).then(r => r.v);
const allowed = db => one(db, 'select public.mcy_reading_web_allowed() as v').then(r => r.v);
const state = db => one(db, 'select public.mcy_reading_web_state($1::uuid) as v', [O]).then(r => r.v);
async function agreement(db, event, partA, partB, version = 'teacher-media-0.2') {
  const c = await contract();
  const hash = version === 'teacher-media-0.2' ? c.TEACHER_MEDIA_AGREEMENT_TEXT_HASH : 'b6b1331f07432234cc115fbfeb38d93149b55288f6f0ad5ee4600d4111cc02d7';
  return one(db, 'select public.mcy_teacher_agreement_record($1::uuid,null,$2,$3,$4,$5::boolean,$6::boolean,$7,$8::uuid) as v',
    [T, event, version, hash, partA, partB, 'personal', crypto.randomUUID()]);
}
const conflict = async (run, message) => assert.rejects(run, error => error.code === 'PT409' && error.message === message);

test('the migration stores the shared 0.2 text, makes it current and opens nothing to clients', async () => {
  const db = await fixture();
  try {
    const c = await contract();
    const stored = await one(db, `select v.body, v.text_hash, v.web_reading_clause, c.version_id from private.mcy_teacher_agreement_current c join private.mcy_teacher_agreement_versions v using(version_id)`);
    assert.equal(stored.version_id, 'teacher-media-0.2');
    assert.equal(stored.body, c.teacherMediaAgreementCanonicalText());
    assert.equal(stored.text_hash, c.TEACHER_MEDIA_AGREEMENT_TEXT_HASH);
    assert.equal(stored.web_reading_clause, true);
    assert.equal((await one(db, `select web_reading_clause as v from private.mcy_teacher_agreement_versions where version_id='teacher-media-0.1'`)).v, false);
    const publicFns = ['mcy_reading_web_allowed()', 'mcy_reading_web_state(uuid)', 'mcy_reading_publication_set_web(uuid,jsonb,boolean)'];
    const privateFns = ['mcy_reading_publication_web_guard()', 'mcy_reading_publication_web_one_version()', 'mcy_reading_web_after_withdraw()',
      'mcy_reading_web_consent(uuid)', 'mcy_reading_web_rows()'];
    for (const [schema, fns, service] of [['public', publicFns, true], ['private', privateFns, false]]) for (const fn of fns) {
      for (const role of ['anon', 'authenticated']) assert.equal((await one(db, `select has_function_privilege($1,$2,'execute') as ok`, [role, `${schema}.${fn}`])).ok, false, `${role} ${fn}`);
      assert.equal((await one(db, `select has_function_privilege('service_role',$1,'execute') as ok`, [`${schema}.${fn}`])).ok, service, `service_role ${fn}`);
      assert.equal((await one(db, `select p.proconfig::text like '%search_path=%' as ok from pg_proc p where p.oid=$1::regprocedure`, [`${schema}.${fn}`])).ok, true, `${fn} pins search_path`);
    }
    for (const role of ['anon', 'authenticated', 'service_role']) for (const privilege of ['select', 'insert', 'update', 'delete', 'truncate']) {
      assert.equal((await one(db, `select has_table_privilege($1,'private.mcy_reading_publication',$2) as ok`, [role, privilege])).ok, false, `${role} ${privilege}`);
    }
    await assert.rejects(() => db.exec(read(candidate)), /reading_web_drift/, 'a second apply is refused');
  } finally { await db.close(); }
});

test('the web switch needs the app switch, a named author and part B with the web clause; every revocation is immediate', async () => {
  const db = await fixture();
  try {
    await asService(db);
    await review(db, 'approved', 0);
    await conflict(() => setWeb(db, true), 'reading_web_app_off');
    await setApp(db, true);
    await denied(() => setWeb(db, true, T), '42501');
    await denied(() => setWeb(db, true, L), '42501');
    await conflict(() => setWeb(db, true), 'reading_web_consent_missing');
    await agreement(db, 'agree', true, false);
    await conflict(() => setWeb(db, true), 'reading_web_consent_missing');
    assert.deepEqual(await allowed(db), []);
    await agreement(db, 'agree', true, true);
    assert.equal((await state(db))[0].consent, true);
    assert.equal((await setWeb(db, true)).unchanged, false);
    assert.equal((await setWeb(db, true)).unchanged, true);
    assert.deepEqual((await allowed(db)).map(r => [r.candidate_id, r.content_version, r.author_name]), [[unit.id, unit.version, 'Fictional Teacher Lan']]);

    // Board BD-3 order: the author's consent is reported before a missing name.
    await asOwner(db); await db.query(`update public.teachers set public_name=' ' where user_id=$1`, [T]); await asService(db);
    await conflict(() => setWeb(db, true), 'reading_web_author_missing');
    await agreement(db, 'withdraw', false, true);
    await conflict(() => setWeb(db, true), 'reading_web_consent_missing');
    assert.equal((await state(db))[0].withdrawn, true, 'the withdrawal took a live page down');
    await asOwner(db); await db.query(`update public.teachers set public_name='Fictional Teacher Lan' where user_id=$1`, [T]); await asService(db);
    await agreement(db, 'agree', true, true);
    await setWeb(db, true);
    assert.equal((await state(db))[0].withdrawn, false);

    // Withdrawing part B (or A) takes the page away without any write by the Owner; agreeing again does not bring it back.
    for (const [partA, partB] of [[false, true], [true, true]]) {
      await agreement(db, 'withdraw', partA, partB);
      assert.deepEqual(await allowed(db), []);
      assert.equal((await state(db))[0].web_on, false);
      await agreement(db, 'agree', true, true);
      assert.deepEqual(await allowed(db), [], 'only the Owner switch brings a page back');
      await setWeb(db, true);
      assert.equal((await allowed(db)).length, 1);
    }

    // The author stops being an active teacher.
    await asOwner(db); await db.query(`update public.teachers set active=false where user_id=$1`, [T]); await asService(db);
    assert.deepEqual(await allowed(db), []);
    await conflict(() => setWeb(db, true), 'reading_web_author_missing');
    await asOwner(db); await db.query(`update public.teachers set active=true where user_id=$1`, [T]); await asService(db);
    assert.equal((await allowed(db)).length, 1);

    // A later review hides the page until both switches are set again.
    await review(db, 'approved', 1);
    assert.deepEqual(await allowed(db), []);
    await setApp(db, true);
    assert.deepEqual(await allowed(db), [], 'the web decision predates the review');
    assert.equal((await setWeb(db, true)).unchanged, false);
    assert.equal((await allowed(db)).length, 1);

    // Switching the app off switches the web off; switching it on again does not bring the web back.
    await setApp(db, false);
    assert.deepEqual(await allowed(db), []);
    await setApp(db, true);
    assert.deepEqual(await allowed(db), []);
    assert.equal((await state(db))[0].web_on, false);

    // Turning off is always allowed, and each real change is one audit event.
    await setWeb(db, true);
    assert.equal((await setWeb(db, false)).web_visible, false);
    assert.equal((await setWeb(db, false)).unchanged, true);
    assert.deepEqual(await allowed(db), []);
    await asOwner(db);
    assert.equal((await one(db, `select count(*)::int as n from private.mcy_reading_publication_events where kind='web'`)).n, 7);
  } finally { await db.close(); }
});

test('an older version does not come back on the web when the newer one is switched off', async () => {
  const db = await fixture();
  try {
    const next = { ...unit, version: hex('b') };
    await db.query(`insert into private.mcy_content_versions(item_id,seq,content_hash,title,payload,status,created_by) values($1,2,$2,$3,'{}'::jsonb,'submitted',$4)`, [next.id, next.version, next.title, T]);
    await asService(db);
    await agreement(db, 'agree', true, true);
    await review(db, 'approved', 0);
    await setApp(db, true);
    await setWeb(db, true);
    await review(db, 'approved', 0, next);
    await setApp(db, true, next);
    assert.deepEqual(await allowed(db), [], 'switching the newer version on in the app takes the older page off');
    await setWeb(db, true, O, next);
    assert.deepEqual((await allowed(db)).map(r => r.content_version), [next.version]);
    await setApp(db, false, next);
    assert.deepEqual(await allowed(db), []);
    // With both versions on in the app, putting one on the web takes the other off, and off means no version.
    await setWeb(db, true);
    await setApp(db, true, next);
    await setWeb(db, true);
    await setWeb(db, true, O, next);
    assert.deepEqual((await allowed(db)).map(r => r.content_version), [next.version]);
    await setWeb(db, false, O, next);
    assert.deepEqual(await allowed(db), []);
  } finally { await db.close(); }
});

test('the daily change limit never blocks switching a page off', async () => {
  const db = await fixture();
  try {
    await asService(db);
    await agreement(db, 'agree', true, true);
    await review(db, 'approved', 0);
    await setApp(db, true);
    await setWeb(db, true);
    await asOwner(db);
    await db.query(`insert into private.mcy_reading_publication_events(actor_id,kind,payload,occurred_at) select $1::uuid,'web','{}'::jsonb,now() from generate_series(1,200)`, [O]);
    await asService(db);
    assert.equal((await setWeb(db, false)).web_visible, false);
    await denied(() => setWeb(db, true), 'PT429');
  } finally { await db.close(); }
});

test('a part B agreed on 0.1 does not open the web', async () => {
  const db = await fixture();
  try {
    const version = await one(db, `select text_hash from private.mcy_teacher_agreement_versions where version_id='teacher-media-0.1'`);
    await db.query(`insert into private.mcy_teacher_agreements(user_id,version_id,text_hash,current_version_id,part_a,part_b,event_kind,source,request_id) values($1,'teacher-media-0.1',$2,'teacher-media-0.1',true,true,'agree','personal',$3)`,
      [T, version.text_hash, crypto.randomUUID()]);
    await asService(db);
    await review(db, 'approved', 0);
    await setApp(db, true);
    await conflict(() => setWeb(db, true), 'reading_web_consent_missing');
  } finally { await db.close(); }
});
