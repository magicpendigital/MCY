// Replays the staging chain through 20261226083959_reading_web_publication.sql, then the candidate
// 20261227000000_teacher_new_reading_and_discard.sql, with fictional users. Checks: a teacher creates a reading unit (limit, ownership),
// "Bỏ nháp" (never-sent unit, draft of a sent unit, wrong sequence, other teacher, Owner, learner), that a SENT version can never be
// deleted (not by the function, not by a direct DELETE even with a marker), the Owner's "Xóa hẳn" (only a unit learners never saw),
// the audit rows (counts only), grants/RLS/search_path and the drift guards.
// Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const { assert, read, one, denied, hex, PGlite, pgcrypto } = require('./support/pglite-chain.cjs');
const { lc3Db } = require('./support/lc3d-chain.cjs');

const later = ['20261211190055_lc3d_owner_teacher_content_list.sql', '20261211190157_lc3d_transfer_reading_units_and_byline_flag.sql',
  '20261212122817_lc3d_content_list_leaver_id.sql', '20261213015031_content_list_labels_missing.sql', '20261214074758_chut_lesson_pool.sql',
  '20261222024433_teacher_media_agreement.sql', '20261226083959_reading_web_publication.sql'];
const candidate = '20261227000000_teacher_new_reading_and_discard.sql';
const O = '8b000000-0000-4000-8000-000000000001', T = '8b000000-0000-4000-8000-000000000002', T2 = '8b000000-0000-4000-8000-000000000003',
  L = '8b000000-0000-4000-8000-000000000004';
const checks = Object.fromEntries(['accessibility', 'actualDurationChecked', 'audienceScope', 'contentAccuracy', 'expertiseConfirmed', 'rightsConfirmed', 'stopGuidance', 'vietnameseAudioReady'].map(k => [k, true]));
const readingChecks = { ...checks, vietnameseAudioReady: false, actualDurationChecked: false };

let dump;
const chain = () => dump ??= (async () => {
  const d = await lc3Db();
  for (const f of later) await d.exec(read(f));
  const out = await d.dumpDataDir('none');
  await d.close();
  return out;
})();

async function fixture(apply = true) {
  const db = new PGlite({ loadDataDir: await chain(), extensions: { pgcrypto } });
  for (const [id, n] of [[O, 'o'], [T, 't'], [T2, 't2'], [L, 'l']]) await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())`, [id, `new-reading-${n}@example.test`]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture'),($2,'teacher','global','Fictional fixture'),($3,'teacher','global','Fictional fixture')`, [O, T, T2]);
  await db.query(`insert into public.teachers(user_id,public_name,active) values($1,'Fictional Teacher Lan',true),($2,'Fictional Teacher Minh',true)`, [T, T2]);
  if (apply) await db.exec(read(candidate));
  return db;
}

const save = (db, actor, item, n, seq, kind = 'reading_unit') => one(db, `select public.mcy_content_save_version($1::uuid,$2,$3,$4,$5::jsonb,$6::int) as v`,
  [actor, item, kind, `Fictional lesson ${n}`, JSON.stringify({ n }), seq]).then(r => r.v);
const submit = (db, actor, item, seq) => one(db, 'select public.mcy_content_submit($1::uuid,$2,$3::int) as v', [actor, item, seq]).then(r => r.v);
const preview = (db, actor, item) => one(db, 'select public.mcy_content_discard_preview($1::uuid,$2) as v', [actor, item]).then(r => r.v);
const discard = (db, actor, item, seq) => one(db, 'select public.mcy_content_discard_draft($1::uuid,$2,$3::int) as v', [actor, item, seq]).then(r => r.v);
const purge = (db, actor, item) => one(db, 'select public.mcy_content_purge($1::uuid,$2) as v', [actor, item]).then(r => r.v);
// Reads of private tables run as the table owner (the clients and service_role have no privilege there), then the role is restored.
const asOwnerRead = async (db, fn) => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };
const versions = (db, item) => asOwnerRead(db, () => db.query('select seq,status from private.mcy_content_versions where item_id=$1 order by seq', [item]).then(r => r.rows.map(x => `${x.seq}:${x.status}`)));
const itemExists = (db, item) => asOwnerRead(db, () => one(db, 'select count(*)::int as n from private.mcy_content_items where item_id=$1', [item]).then(r => r.n === 1));
const rows = (db, sql, args) => asOwnerRead(db, () => one(db, sql, args));
const message = (run, code, text) => assert.rejects(run, error => error.code === code && error.message === text, `${code} ${text}`);
const candidateOf = async (db, item, seq) => {
  const v = await rows(db, 'select content_hash,title from private.mcy_content_versions where item_id=$1 and seq=$2', [item, seq]);
  return { id: item, scope: 'learning_reading', title: v.title, version: v.content_hash };
};
const review = (db, u, decision, revision) => one(db, `select public.mcy_content_review_save($1::uuid,$2::jsonb,$3::int,$4,'Fictional qualification text','Fictional review basis text','Fictional rights basis text',$5::jsonb) as v`,
  [O, JSON.stringify(u), revision, decision, JSON.stringify(readingChecks)]);

test('the migration refuses to apply twice or on a changed database, and opens nothing to clients', async () => {
  const db = await fixture(false);
  try {
    const md5 = (await one(db, `select md5(pg_get_functiondef('private.mcy_content_versions_guard()'::regprocedure)) as v`)).v;
    assert.equal(md5, '33aae2d5f4d9408250b86836d062f2e3', 'the guard text the migration extends is the one staging has');
    await db.exec(read(candidate));
    await assert.rejects(() => db.exec(read(candidate)), /teacher_reading_discard_drift/, 'a second apply is refused');
    const publicFns = ['mcy_content_discard_preview(uuid,text)', 'mcy_content_discard_draft(uuid,text,integer)', 'mcy_content_purge(uuid,text)'];
    for (const fn of publicFns) {
      for (const role of ['anon', 'authenticated']) assert.equal((await one(db, `select has_function_privilege($1,$2,'execute') as ok`, [role, `public.${fn}`])).ok, false, `${role} ${fn}`);
      assert.equal((await one(db, `select has_function_privilege('service_role',$1,'execute') as ok`, [`public.${fn}`])).ok, true, `service_role ${fn}`);
      const row = await one(db, `select p.prosecdef, p.proconfig::text like '%search_path=%' as pinned from pg_proc p where p.oid=$1::regprocedure`, [`public.${fn}`]);
      assert.equal(row.prosecdef, true); assert.equal(row.pinned, true, `${fn} pins search_path`);
    }
    for (const role of ['anon', 'authenticated']) assert.equal((await one(db, `select has_function_privilege($1,'public.mcy_content_save_version(uuid,text,text,text,jsonb,integer)','execute') as ok`, [role])).ok, false, `the patched save function stays closed to ${role}`);
    assert.equal((await one(db, `select has_function_privilege('service_role','public.mcy_content_save_version(uuid,text,text,text,jsonb,integer)','execute') as ok`)).ok, true);
    for (const role of ['anon', 'authenticated', 'service_role']) assert.equal((await one(db, `select has_function_privilege($1,'private.mcy_content_reading_draft_limit()','execute') as ok`, [role])).ok, false);
  } finally { await db.close(); }

  const drifted = await fixture(false);
  try {
    const def = (await one(drifted, `select pg_get_functiondef('public.mcy_content_save_version(uuid,text,text,text,jsonb,integer)'::regprocedure) as v`)).v;
    await drifted.exec(def.replace("(p_kind = 'reading_unit' and p_item_id is null)", "(p_kind = 'reading_unit' and p_item_id is null and true)"));
    await assert.rejects(() => drifted.exec(read(candidate)), /teacher_reading_discard_drift/, 'a changed save function stops the apply');
  } finally { await drifted.close(); }
});

test('a teacher creates a reading unit; others cannot touch it; the draft limit holds', async () => {
  const db = await fixture();
  try {
    await db.exec('set role service_role;');
    const made = await save(db, T, null, 1, 0);
    assert.match(made.item_id, /^reading-[0-9a-f]{16}$/);
    const own = await rows(db, 'select author_kind, author_id from private.mcy_content_items where item_id=$1', [made.item_id]);
    assert.deepEqual([own.author_kind, own.author_id], ['teacher', T]);
    assert.equal((await save(db, T, made.item_id, 2, 1)).seq, 2);
    await denied(() => save(db, T2, made.item_id, 3, 2), '42501');
    await denied(() => save(db, L, null, 1, 0), '42501');
    await message(() => save(db, O, null, 1, 0), '42501', 'content_kind_not_allowed');
    await message(() => save(db, O, made.item_id, 3, 2), '42501', 'teacher_content_is_reviewed_not_edited');
    // A video lesson and a group still work as before; a screen text is still not a teacher's.
    await denied(() => save(db, T, null, 1, 0, 'screen_text'), '42501');
    // 20 units with no sent version is the cap; a sent unit no longer counts.
    const ids = [made.item_id];
    for (let i = 2; i <= 20; i++) ids.push((await save(db, T, null, 100 + i, 0)).item_id);
    await message(() => save(db, T, null, 200, 0), 'PT429', 'content_limit_reached');
    await submit(db, T, ids[0], 2);
    assert.equal((await save(db, T, null, 201, 0)).seq, 1, 'sending one frees one place');
    assert.equal((await save(db, T2, null, 1, 0)).seq, 1, 'the cap is per teacher');
  } finally { await db.close(); }
});

test('Bỏ nháp removes a never-sent unit, or only the unsent drafts of a sent one', async () => {
  const db = await fixture();
  try {
    await db.exec('set role service_role;');
    // Never sent: three drafts, the unit goes with them.
    const a = (await save(db, T, null, 1, 0)).item_id;
    await save(db, T, a, 2, 1); await save(db, T, a, 3, 2);
    assert.deepEqual(await preview(db, T, a), { item_id: a, latest_seq: 3, sent_seq: 0, drafts: 3, removes_item: true });
    await message(() => discard(db, T, a, 2), 'PT409', 'content_conflict');
    await denied(() => discard(db, T2, a, 3), '42501');
    await denied(() => preview(db, T2, a), '42501');
    await denied(() => discard(db, L, a, 3), '42501');
    await denied(() => discard(db, O, a, 3), '42501');
    assert.deepEqual(await versions(db, a), ['1:draft', '2:draft', '3:draft'], 'refusals changed nothing');
    const receipt = await discard(db, T, a, 3);
    assert.deepEqual(receipt, { item_id: a, versions_removed: 3, removed_item: true, latest_seq: 0 });
    assert.equal(await itemExists(db, a), false);
    await message(() => discard(db, T, a, 3), '22023', 'content_item_not_found');
    const event = await rows(db, `select actor_id, seq, payload from private.mcy_content_events where item_id=$1 and kind='discard'`, [a]);
    assert.equal(event.actor_id, T);
    assert.deepEqual(event.payload, { versions: 3, removed_item: true, sent_seq: 0 }, 'counts only, no title and no text');

    // Sent once, then two more drafts: only the drafts go; the sent version and the unit stay.
    const b = (await save(db, T, null, 10, 0)).item_id;
    await submit(db, T, b, 1);
    await save(db, T, b, 11, 1); await save(db, T, b, 12, 2);
    assert.deepEqual(await preview(db, T, b), { item_id: b, latest_seq: 3, sent_seq: 1, drafts: 2, removes_item: false });
    assert.deepEqual(await discard(db, T, b, 3), { item_id: b, versions_removed: 2, removed_item: false, latest_seq: 1 });
    assert.deepEqual(await versions(db, b), ['1:submitted']);
    await message(() => discard(db, T, b, 1), '22023', 'content_not_draft');
    assert.equal((await save(db, T, b, 13, 1)).seq, 2, 'saving after a discard continues from the sent version');

    // A unit with a draft below a sent version keeps that old draft (history of the sent version); only newer drafts go.
    const c = (await save(db, T, null, 20, 0)).item_id;
    await save(db, T, c, 21, 1); await submit(db, T, c, 2);
    await save(db, T, c, 22, 2);
    assert.deepEqual(await discard(db, T, c, 3), { item_id: c, versions_removed: 1, removed_item: false, latest_seq: 2 });
    assert.deepEqual(await versions(db, c), ['1:draft', '2:submitted']);

    // A video lesson is not discarded by this function (reading units only).
    const video = (await save(db, T, null, 30, 0, 'video_lesson')).item_id;
    await message(() => discard(db, T, video, 1), '22023', 'content_kind_mismatch');
    await message(() => preview(db, T, video), '22023', 'content_kind_mismatch');
  } finally { await db.close(); }
});

test('a sent version can never be deleted, whatever marker is set', async () => {
  const db = await fixture();
  try {
    await db.exec('set role service_role;');
    const a = (await save(db, T, null, 1, 0)).item_id;
    await save(db, T, a, 2, 1); await submit(db, T, a, 2);
    await save(db, T, a, 3, 2);
    await db.exec('reset role;');
    // Directly: no marker, the discard marker on a sent version, on a draft that lies below a sent version, and the marker of another item.
    for (const [seq, marker, value] of [[2, 'mcy.nothing', a], [2, 'mcy.content_discard', a], [1, 'mcy.content_discard', a], [3, 'mcy.content_discard', 'reading-0000000000000000']]) {
      await db.exec(`select pg_catalog.set_config('mcy.content_discard', '', false); select pg_catalog.set_config('mcy.content_purge', '', false);`);
      await db.exec(`select pg_catalog.set_config('${marker}', '${value}', false);`);
      await assert.rejects(() => db.exec(`delete from private.mcy_content_versions where item_id='${a}' and seq=${seq};`), /content_versions_are_immutable/, `seq ${seq} with ${marker}`);
    }
    await db.exec(`select pg_catalog.set_config('mcy.content_discard', '', false); select pg_catalog.set_config('mcy.content_purge', '', false);`);
    await assert.rejects(() => db.exec(`update private.mcy_content_versions set title='Changed' where item_id='${a}' and seq=2;`), /content_versions_are_immutable/);
    // The one allowed direct case: the newest draft above the last sent version, with the discard marker for that item.
    await db.exec(`select pg_catalog.set_config('mcy.content_discard', '${a}', false);`);
    await db.exec(`delete from private.mcy_content_versions where item_id='${a}' and seq=3;`);
    await db.exec(`select pg_catalog.set_config('mcy.content_discard', '', false);`);
    assert.deepEqual(await versions(db, a), ['1:draft', '2:submitted']);
  } finally { await db.close(); }
});

test('Xóa hẳn removes only a unit learners never saw', async () => {
  const db = await fixture();
  try {
    await db.exec('set role service_role;');
    const never = (await save(db, T, null, 1, 0)).item_id;
    await submit(db, T, never, 1);
    await denied(() => purge(db, T, never), '42501');
    await denied(() => purge(db, L, never), '42501');
    await message(() => purge(db, O, 'reading-0000000000000000'), '22023', 'content_item_not_found');
    assert.deepEqual(await purge(db, O, never), { item_id: never, versions_removed: 1 });
    assert.equal(await itemExists(db, never), false);
    const event = await rows(db, `select payload from private.mcy_content_events where item_id=$1 and kind='purge'`, [never]);
    assert.deepEqual(event.payload, { versions: 1, sent_seq: 1, author_kind: 'teacher' });

    // Approved once: refused, even if it was never switched on (the Owner switches it off instead).
    const approved = (await save(db, T, null, 2, 0)).item_id;
    await submit(db, T, approved, 1);
    const candidateApproved = await candidateOf(db, approved, 1);
    await review(db, candidateApproved, 'approved', 0);
    await message(() => purge(db, O, approved), 'PT409', 'content_was_shown');

    // Switched on, then a later review withdrew the approval: the publication row still shows it was offered.
    const shown = (await save(db, T, null, 3, 0)).item_id;
    await submit(db, T, shown, 1);
    const candidateShown = await candidateOf(db, shown, 1);
    await review(db, candidateShown, 'approved', 0);
    await one(db, `select public.mcy_reading_publication_set($1::uuid,$2::jsonb,true,'allow') as v`, [O, JSON.stringify(candidateShown)]);
    await review(db, candidateShown, 'changes_requested', 1);
    await message(() => purge(db, O, shown), 'PT409', 'content_was_shown');
    assert.equal(await itemExists(db, shown), true);
    assert.deepEqual(await versions(db, shown), ['1:submitted']);

    // The guard itself re-checks: with the purge marker set by hand, a unit that was offered still cannot lose a version.
    await db.exec('reset role;');
    await db.exec(`select pg_catalog.set_config('mcy.content_purge', '${shown}', false);`);
    await assert.rejects(() => db.exec(`delete from private.mcy_content_versions where item_id='${shown}';`), /content_versions_are_immutable/);
    await db.exec(`select pg_catalog.set_config('mcy.content_purge', '', false);`);

    // Review decisions that are not approvals stay as audit rows; they carry no lesson text.
    const rejected = (await save(db, T, null, 4, 0)).item_id;
    await submit(db, T, rejected, 1);
    await db.exec('set role service_role;');
    await review(db, await candidateOf(db, rejected, 1), 'changes_requested', 0);
    assert.equal((await purge(db, O, rejected)).versions_removed, 1);
    assert.equal((await rows(db, `select count(*)::int as n from private.mcy_content_review_states where candidate_id=$1`, [rejected])).n, 1, 'the Owner decision row is kept');
  } finally { await db.close(); }
});
