// Replays the review chain staging has and then 20261201090000_content_review_limit_50.sql LAST, with fictional platform scaffolding.
// Owner 30/11 (decision 9): the review limit rises from 20 to 50 per account per 24 hours. Proves the patch changes only that
// constant (function grants and every other function body unchanged), that 20 still refused before it and 50 is the new cap after it,
// that withdrawal is never limited, and that it refuses to run on a function it does not recognise.
// Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const { assert, read, one, newDb } = require('./support/pglite-chain.cjs');

const candidateFile = '20261201090000_content_review_limit_50.sql';
const owner = '61000000-0000-4000-8000-000000000001', teacher = '61000000-0000-4000-8000-000000000002';
const checks = Object.fromEntries(['contentAccuracy', 'audienceScope', 'stopGuidance', 'accessibility', 'rightsConfirmed', 'expertiseConfirmed', 'vietnameseAudioReady', 'actualDurationChecked'].map(k => [k, true]));
const item = (id, version = 'a'.repeat(64)) => ({ id, scope: 'learning_intro', version, title: 'Fictional technical review fixture only' });
const q = async (db, sql, args = []) => (await db.query(sql, args)).rows[0];
const save = async (db, c, revision, decision = 'approved') => (await q(db, 'select public.mcy_content_review_save($1::uuid,$2::jsonb,$3,$4,$5,$6,$7,$8::jsonb) as value',
  [owner, JSON.stringify(c), revision, decision, 'Fictional qualification; not an expert approval', 'Fictional technical test basis only', 'Fictional rights evidence; not real media rights', JSON.stringify(checks)])).value;
const assign = async (db, c, revision) => (await q(db, 'select public.mcy_content_reviewer_assign($1::uuid,$2::jsonb,$3,$4::uuid,true,7) as value', [owner, JSON.stringify(c), revision, teacher])).value;
const events = async db => (await q(db, 'select count(*)::integer as n from private.mcy_content_review_events where actor_id=$1', [owner])).n;
const fillTo = async (db, c, total) => { for (let i = await events(db); i < total; i++) await db.query(`insert into private.mcy_content_review_events(actor_id,candidate_id,content_version,revision,kind,payload) values($1,$2,$3,$4,'review','{}')`, [owner, c.id, c.version, 1000 + i]); };
const lockDef = db => q(db, `select pg_get_functiondef(p.oid) as d, p.proacl::text as acl, p.prosecdef as definer, array_to_string(p.proconfig, ',') as config
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = 'mcy_content_review_lock'`);
const functionsExceptLock = db => q(db, `select jsonb_object_agg(n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', md5(pg_get_functiondef(p.oid)) || coalesce(p.proacl::text, '')) as v
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.prokind = 'f' and p.proname <> 'mcy_content_review_lock'`).then(r => r.v);

async function fixture() {
  const db = await newDb();
  await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'owner.fictional@example.test',now()),($2,'teacher.fictional@example.test',now())`, [owner, teacher]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture'),($2,'teacher','global','Fictional fixture')`, [owner, teacher]);
  await db.query(`insert into public.teachers(user_id,public_name,active) values($1,'Fictional teacher',true) on conflict do nothing`, [teacher]).catch(() => {});
  return db;
}

test('the patch changes only the limit constant: grants, security settings and every other function stay as they were', async () => {
  const db = await fixture();
  try {
    const before = await lockDef(db), others = await functionsExceptLock(db);
    assert.match(before.d, /interval '24 hours'\)>=20 then/);
    await db.exec(read(candidateFile));
    const after = await lockDef(db);
    assert.match(after.d, /interval '24 hours'\)>=50 then/);
    assert.doesNotMatch(after.d, />=20/);
    assert.deepEqual([after.acl, after.definer, after.config], [before.acl, before.definer, before.config]);
    assert.equal(after.d.replace('>=50', '>=20'), before.d, 'nothing but the constant differs');
    assert.deepEqual(await functionsExceptLock(db), others);
  } finally { await db.close(); }
});

test('before the patch the 21st review in 24 hours is refused; after it 50 are allowed, the 51st is refused, and withdrawal is never limited', async () => {
  const db = await fixture();
  try {
    const c = item('limit-50');
    await assign(db, c, 0); await save(db, c, 1);
    await fillTo(db, c, 20);
    await assert.rejects(() => save(db, c, 2, 'changes_requested'), e => e.code === 'PT429' && e.message === 'content_review_limit_reached');
    await db.exec(read(candidateFile));
    assert.equal((await save(db, c, 2, 'changes_requested')).revision, 3, 'review 21 now goes through');
    await fillTo(db, c, 49);
    assert.equal((await save(db, c, 3, 'approved')).revision, 4, 'the 50th review in the window is the last one allowed');
    assert.equal(await events(db), 50);
    await assert.rejects(() => save(db, c, 4, 'changes_requested'), e => e.code === 'PT429' && e.message === 'content_review_limit_reached');
    assert.equal(await events(db), 50, 'a refused review writes nothing');
    assert.equal((await save(db, c, 4, 'withdrawn')).revision, 5, 'withdrawing still works at the cap');
  } finally { await db.close(); }
});

test('reviews older than 24 hours stop counting, so the window slides', async () => {
  const db = await fixture();
  try {
    await db.exec(read(candidateFile));
    const c = item('window');
    await assign(db, c, 0); await save(db, c, 1);
    await fillTo(db, c, 50);
    await assert.rejects(() => save(db, c, 2, 'changes_requested'), e => e.code === 'PT429');
    await db.query(`update private.mcy_content_review_events set occurred_at = clock_timestamp() - interval '25 hours' where actor_id=$1 and revision >= 1000 and revision < 1010`, [owner]);
    assert.equal((await save(db, c, 2, 'changes_requested')).revision, 3);
  } finally { await db.close(); }
});

test('the migration refuses to run on a lock function it does not recognise, and on a missing one', async () => {
  const db = await fixture();
  try {
    await db.exec(read(candidateFile));
    await assert.rejects(() => db.exec(read(candidateFile)), /changed \(0 limit expressions found, expected 1\)/, 'a second run finds nothing to patch');
    await db.exec(`drop function private.mcy_content_review_lock(uuid, jsonb, integer, boolean)`);
    await assert.rejects(() => db.exec(read(candidateFile)), /mcy_content_review_lock is missing/);
  } finally { await db.close(); }
});
