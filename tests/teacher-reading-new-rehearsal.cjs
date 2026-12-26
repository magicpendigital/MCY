// Replays the staging chain through the reading web publication, then 20261226120000_teacher_reading_new.sql, with fictional users.
// Checks: the switch (off by default), creating (active teacher only, server-set identity, repeat requests, limits), dropping drafts
// (never a sent version, never another teacher's lesson), the Owner's delete (only never shown), grants, RLS and the drift guard.
// Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const crypto = require('node:crypto');
const { assert, read, one, denied, PGlite, pgcrypto } = require('./support/pglite-chain.cjs');
const { lc3Db } = require('./support/lc3d-chain.cjs');

const later = ['20261211190055_lc3d_owner_teacher_content_list.sql', '20261211190157_lc3d_transfer_reading_units_and_byline_flag.sql',
  '20261212122817_lc3d_content_list_leaver_id.sql', '20261213015031_content_list_labels_missing.sql', '20261214074758_chut_lesson_pool.sql',
  '20261222024433_teacher_media_agreement.sql', '20261226083959_reading_web_publication.sql'];
const candidate = '20261226120000_teacher_reading_new.sql';
const O = '9a000000-0000-4000-8000-000000000001', T = '9a000000-0000-4000-8000-000000000002', U = '9a000000-0000-4000-8000-000000000003',
  L = '9a000000-0000-4000-8000-000000000004';
const checks = { accessibility: true, actualDurationChecked: false, audienceScope: true, contentAccuracy: true, expertiseConfirmed: true, rightsConfirmed: true, stopGuidance: true, vietnameseAudioReady: false };
const body = (text = 'Ngồi thẳng và thở chậm.') => ({ stopGuidance: 'Dừng khi đau nhói.', steps: [{ id: 's1', order: 1, title: 'Bước một', body: text }] });

let dump;
const chain = () => dump ??= (async () => {
  const d = await lc3Db();
  for (const f of later) await d.exec(read(f));
  const out = await d.dumpDataDir('none');
  await d.close();
  return out;
})();

async function fixture({ on = true } = {}) {
  const db = new PGlite({ loadDataDir: await chain(), extensions: { pgcrypto } });
  await db.exec(read(candidate));
  for (const id of [O, T, U, L]) await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())`, [id, `rn-${id.slice(-1)}@example.test`]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture'),($2,'teacher','global','Fictional fixture'),($3,'teacher','global','Fictional fixture')`, [O, T, U]);
  await db.query(`insert into public.teachers(user_id,public_name,active) values($1,'Fictional Teacher Lan',true),($2,'Fictional Teacher Minh',true)`, [T, U]);
  if (on) await db.query(`update private.feature_flags set enabled = true where flag_key = 'teacher_reading_create'`);
  return db;
}

const rpc = (db, sql, args) => one(db, sql, args).then(r => r.v);
const create = (db, actor, request = crypto.randomUUID(), title = 'Bài thử', payload = body()) =>
  rpc(db, 'select public.mcy_reading_unit_create($1::uuid,$2,$3::jsonb,$4::uuid) as v', [actor, title, JSON.stringify(payload), request]);
const save = (db, actor, item, seq, title = 'Bài thử', text = 'Chữ đã sửa.') => rpc(db, 'select public.mcy_content_save_version($1::uuid,$2,$3,$4,$5::jsonb,$6::int) as v',
  [actor, item, 'reading_unit', title, JSON.stringify({ ...body(text), unitId: item, revision: 'r1', locale: 'vi-VN', media: [], title }), seq]);
const submit = (db, actor, item, seq) => rpc(db, 'select public.mcy_content_submit($1::uuid,$2,$3::int) as v', [actor, item, seq]);
const discard = (db, actor, item, seq) => rpc(db, 'select public.mcy_content_discard_draft($1::uuid,$2,$3::int) as v', [actor, item, seq]);
const remove = (db, actor, item) => rpc(db, 'select public.mcy_content_delete_unshown($1::uuid,$2) as v', [actor, item]);
const state = (db, actor) => rpc(db, 'select public.mcy_reading_create_state($1::uuid) as v', [actor]);
const count = (db, sql, args) => one(db, sql, args).then(r => Number(r.n));
const versions = (db, item) => count(db, 'select count(*) as n from private.mcy_content_versions where item_id = $1', [item]);
const items = (db, item) => count(db, 'select count(*) as n from private.mcy_content_items where item_id = $1', [item]);
const approve = async (db, item, title = 'Bài thử', seq = 1) => {
  const v = await one(db, 'select content_hash as h from private.mcy_content_versions where item_id = $1 and seq = $2', [item, seq]);
  await rpc(db, `select public.mcy_content_review_item($1::uuid,$2,$3::int,0,'approved','Fictional qualification text','Fictional review basis text','Fictional rights basis text',$4::jsonb) as v`,
    [O, item, seq, JSON.stringify(checks)]);
  return { id: item, scope: 'learning_reading', title, version: v.h };
};
const setApp = (db, unit, visible) => rpc(db, `select public.mcy_reading_publication_set($1::uuid,$2::jsonb,$3::boolean,'allow') as v`, [O, JSON.stringify(unit), visible]);
const fails = (run, code, message) => assert.rejects(run, error => error.code === code && error.message === message);

test('the switch is off after the migration and creating is refused until the Owner turns it on', async () => {
  const db = await fixture({ on: false });
  try {
    assert.deepEqual(await state(db, T), { allowed: false, sent: {}, shown: {} });
    await fails(create(db, T), '42501', 'reading_create_disabled');
    assert.equal(await count(db, 'select count(*) as n from private.mcy_content_items'), 0);
  } finally { await db.close(); }
});

test('an active teacher creates a lesson in their own name; the database sets the identity', async () => {
  const db = await fixture();
  try {
    assert.deepEqual(await state(db, T), { allowed: true, author_name: 'Fictional Teacher Lan', count: 0, limit: 30, sent: {}, shown: {} });
    assert.deepEqual(await state(db, O), { allowed: false });
    const made = await create(db, T, crypto.randomUUID(), '  Thở khi ngồi  ');
    assert.match(made.item_id, /^reading-[0-9a-f]{16}$/);
    assert.equal(made.seq, 1); assert.equal(made.status, 'draft');
    const row = await one(db, `select i.author_kind as k, i.author_id as a, v.title as t, v.payload as p from private.mcy_content_items i
      join private.mcy_content_versions v using (item_id) where i.item_id = $1`, [made.item_id]);
    assert.equal(row.k, 'teacher'); assert.equal(row.a, T); assert.equal(row.t, 'Thở khi ngồi');
    assert.equal(row.p.unitId, made.item_id); assert.equal(row.p.revision, 'r1'); assert.equal(row.p.locale, 'vi-VN');
    assert.deepEqual(row.p.media, []); assert.equal(row.p.title, 'Thở khi ngồi');
    assert.equal((await state(db, T)).count, 1);
    // Saving and submitting go through the existing path.
    assert.equal((await save(db, T, made.item_id, 1, 'Thở khi ngồi')).seq, 2);
    assert.equal((await submit(db, T, made.item_id, 2)).status, 'submitted');
    await assert.rejects(save(db, U, made.item_id, 2), error => error.code === '42501');
  } finally { await db.close(); }
});

test('only an active teacher may create, and a request cannot set identity, images or internal fields', async () => {
  const db = await fixture();
  try {
    await fails(create(db, O), '42501', 'content_kind_not_allowed');
    await assert.rejects(create(db, L), error => error.code === '42501');
    for (const extra of [{ unitId: 'reading-x' }, { media: [] }, { locale: 'en' }, { revision: 'r9' }, { productionStatus: 'ok' }]) {
      await fails(create(db, T, crypto.randomUUID(), 'Bài thử', { ...body(), ...extra }), '22023', 'invalid_content');
    }
    await fails(create(db, T, crypto.randomUUID(), 'Bài thử', { ...body(), steps: [{ ...body().steps[0], mediaIds: ['m1'] }] }), '22023', 'invalid_content');
    await fails(create(db, T, crypto.randomUUID(), 'Bài thử', { steps: body().steps }), '22023', 'invalid_content');
    await fails(create(db, T, crypto.randomUUID(), '   '), '22023', 'invalid_content');
    await db.query(`update private.role_assignments set starts_at = now() - interval '2 days', ends_at = now() - interval '1 day' where user_id = $1`, [T]);
    await assert.rejects(create(db, T), error => error.code === '42501');
    await assert.rejects(state(db, T), error => error.code === '42501');
    await db.query(`update public.teachers set active = false where user_id = $1`, [U]);
    await assert.rejects(create(db, U), error => error.code === '42501');
    assert.equal(await count(db, 'select count(*) as n from private.mcy_content_items'), 0);
  } finally { await db.close(); }
});

test('a repeated request writes to the lesson it already made', async () => {
  const db = await fixture();
  try {
    const request = crypto.randomUUID();
    const first = await create(db, T, request);
    const again = await create(db, T, request);
    assert.equal(again.item_id, first.item_id); assert.equal(again.unchanged, true); assert.equal(again.seq, 1);
    const changed = await create(db, T, request, 'Bài thử', body('Chữ khác.'));
    assert.equal(changed.item_id, first.item_id); assert.equal(changed.seq, 2);
    assert.equal(await count(db, 'select count(*) as n from private.mcy_content_items'), 1);
    // The same request id from another teacher is their own lesson.
    assert.notEqual((await create(db, U, request)).item_id, first.item_id);
  } finally { await db.close(); }
});

test('a teacher holds at most thirty lessons; dropping a draft gives the place back', async () => {
  const db = await fixture();
  try {
    for (let n = 0; n < 30; n++) await db.query(`insert into private.mcy_content_items(item_id,kind,author_kind,author_id,created_by) values($1,'reading_unit','teacher',$2,$2)`, [`reading-fill-${n}`, T]);
    await fails(create(db, T), 'PT429', 'reading_unit_limit_reached');
    await db.query(`delete from private.mcy_content_items where item_id = 'reading-fill-0'`);
    const made = await create(db, T);
    await fails(create(db, T), 'PT429', 'reading_unit_limit_reached');
    await discard(db, T, made.item_id, 1);
    await create(db, T);
  } finally { await db.close(); }
});

test('dropping a never sent lesson removes it and leaves a record without its text', async () => {
  const db = await fixture();
  try {
    const made = await create(db, T);
    await save(db, T, made.item_id, 1);
    await rpc(db, 'select public.mcy_content_note_save($1::uuid,$2,2,$3) as v', [O, made.item_id, 'Ghi chú thử']);
    await fails(discard(db, T, made.item_id, 1), 'PT409', 'content_conflict');
    await assert.rejects(discard(db, U, made.item_id, 2), error => error.code === '42501');
    await assert.rejects(discard(db, O, made.item_id, 2), error => error.code === '42501');
    await assert.rejects(discard(db, L, made.item_id, 2), error => error.code === '42501');
    assert.equal(await versions(db, made.item_id), 2);
    assert.deepEqual(await discard(db, T, made.item_id, 2), { item_id: made.item_id, removed_versions: 2, item_removed: true, latest_seq: 0 });
    assert.equal(await versions(db, made.item_id), 0); assert.equal(await items(db, made.item_id), 0);
    assert.equal(await count(db, 'select count(*) as n from private.mcy_content_notes'), 0);
    const event = await one(db, `select actor_id as a, payload as p from private.mcy_content_events where item_id = $1 and kind = 'discard'`, [made.item_id]);
    assert.equal(event.a, T); assert.deepEqual(event.p, { images: 0, versions: 2, item_removed: true });
    await fails(discard(db, T, made.item_id, 2), '22023', 'content_item_not_found');
  } finally { await db.close(); }
});

test('a sent version is never removed; only the drafts above it', async () => {
  const db = await fixture();
  try {
    const made = await create(db, T);
    await submit(db, T, made.item_id, 1);
    await fails(discard(db, T, made.item_id, 1), '22023', 'draft_already_sent');
    await approve(db, made.item_id);
    await save(db, T, made.item_id, 1);
    await save(db, T, made.item_id, 2, 'Bài thử', 'Sửa lần hai.');
    assert.deepEqual(await discard(db, T, made.item_id, 3), { item_id: made.item_id, removed_versions: 2, item_removed: false, latest_seq: 1 });
    assert.equal(await versions(db, made.item_id), 1); assert.equal(await items(db, made.item_id), 1);
    // Outside the two functions a delete stays refused, for drafts too.
    await save(db, T, made.item_id, 1);
    for (const seq of [1, 2]) await assert.rejects(db.query('delete from private.mcy_content_versions where item_id = $1 and seq = $2', [made.item_id, seq]), /content_versions_are_immutable/);
    await db.query(`select set_config('mcy.content_remove', $1, false)`, [made.item_id]);
    await assert.rejects(db.query('delete from private.mcy_content_versions where item_id = $1 and seq = 1', [made.item_id]), /content_versions_are_immutable/);
    assert.equal(await versions(db, made.item_id), 2);
  } finally { await db.close(); }
});

test('the Owner removes only a lesson no learner could have seen', async () => {
  const db = await fixture();
  try {
    const made = await create(db, T);
    await submit(db, T, made.item_id, 1);
    for (const actor of [T, U, L]) await assert.rejects(remove(db, actor, made.item_id), error => error.code === '42501');
    const unit = await approve(db, made.item_id);
    await setApp(db, unit, true);
    await fails(remove(db, O, made.item_id), 'PT409', 'content_was_shown');
    await setApp(db, unit, false);
    await fails(remove(db, O, made.item_id), 'PT409', 'content_was_shown');
    const hidden = await create(db, T);
    await submit(db, T, hidden.item_id, 1);
    const other = await approve(db, hidden.item_id);
    await setApp(db, other, false);
    assert.deepEqual(await remove(db, O, hidden.item_id), { item_id: hidden.item_id, removed_versions: 1, item_removed: true });
    assert.equal(await items(db, hidden.item_id), 0); assert.equal(await versions(db, hidden.item_id), 0);
    // The review decision stays as the record of what was approved.
    assert.equal(await count(db, 'select count(*) as n from private.mcy_content_review_states where candidate_id = $1', [hidden.item_id]), 1);
    await fails(remove(db, O, hidden.item_id), '22023', 'content_item_not_found');
  } finally { await db.close(); }
});

test('imported and saved lessons count as shown; other kinds are refused', async () => {
  const db = await fixture();
  try {
    await db.query(`insert into private.mcy_content_items(item_id,kind,author_kind,author_id,created_by) values('reading-old','reading_unit','teacher',$1,$1),('video-old','video_lesson','teacher',$1,$1)`, [T]);
    await db.query(`insert into private.mcy_content_versions(item_id,seq,content_hash,title,payload,status,origin,created_by)
      values('reading-old',1,$1,'Bài cũ','{}'::jsonb,'submitted','imported',$2),('video-old',1,$1,'Video cũ','{}'::jsonb,'draft','authored',$2)`, ['a'.repeat(64), T]);
    await fails(remove(db, O, 'reading-old'), 'PT409', 'content_was_shown');
    await fails(remove(db, O, 'video-old'), '22023', 'invalid_content');
    await assert.rejects(discard(db, T, 'video-old', 1), error => error.code === '42501');
    const made = await create(db, T);
    await db.query(`insert into private.saved_lessons(user_id,course_id,lesson_id,saved,changed_at) values($1,'reading',$2,true,now())`, [L, made.item_id]);
    await fails(remove(db, O, made.item_id), 'PT409', 'content_was_shown');
    // The teacher cannot drop it either, although it was never sent; an imported draft handed to a teacher is the same.
    await fails(discard(db, T, made.item_id, 1), 'PT409', 'content_was_shown');
    await db.query(`insert into private.mcy_content_items(item_id,kind,author_kind,author_id,created_by) values('reading-moved','reading_unit','teacher',$1,$1)`, [T]);
    await db.query(`insert into private.mcy_content_versions(item_id,seq,content_hash,title,payload,status,origin,created_by)
      values('reading-moved',1,$1,'Bài nhập','{}'::jsonb,'draft','imported',$2)`, ['b'.repeat(64), T]);
    await fails(discard(db, T, 'reading-moved', 1), 'PT409', 'content_was_shown');
    assert.equal(await versions(db, 'reading-moved'), 1); assert.equal(await versions(db, made.item_id), 1);
  } finally { await db.close(); }
});

test('the state says which version was sent and which one readers have, to its own teacher only', async () => {
  const db = await fixture();
  try {
    const made = await create(db, T);
    await submit(db, T, made.item_id, 1);
    const unit = await approve(db, made.item_id);
    await setApp(db, unit, true);
    await save(db, T, made.item_id, 1);
    await submit(db, T, made.item_id, 2);
    await save(db, T, made.item_id, 2, 'Bài thử', 'Sửa lần hai.');
    const mine = await state(db, T);
    assert.deepEqual(mine.sent, { [made.item_id]: 2 }); assert.deepEqual(mine.shown, { [made.item_id]: 1 });
    assert.deepEqual((await state(db, U)).sent, {});
    // Still answered with the switch off, because dropping a draft stays possible.
    await db.query(`update private.feature_flags set enabled = false where flag_key = 'teacher_reading_create'`);
    assert.deepEqual(await state(db, T), { allowed: false, sent: { [made.item_id]: 2 }, shown: { [made.item_id]: 1 } });
    assert.equal((await discard(db, T, made.item_id, 3)).latest_seq, 2);
  } finally { await db.close(); }
});

test('a never shown lesson can be dropped even after the Owner hid or shared it; the stored size limit holds on create', async () => {
  const db = await fixture();
  try {
    const made = await create(db, T);
    await db.query('insert into private.mcy_content_visibility(item_id,content_hash,visible,updated_by) select item_id,content_hash,false,$2 from private.mcy_content_versions where item_id = $1', [made.item_id, O]);
    assert.equal((await discard(db, T, made.item_id, 1)).item_removed, true);
    const long = { ...body(), steps: Array.from({ length: 8 }, (_, n) => ({ id: `s${n}`, order: n + 1, title: 'Bước', body: 'ữ'.repeat(1100) })) };
    await fails(create(db, T, crypto.randomUUID(), 'Bài dài', long), '22023', 'invalid_content');
    assert.equal(await count(db, 'select count(*) as n from private.mcy_content_items'), 0);
  } finally { await db.close(); }
});

test('only service_role may run the functions, nobody may touch the tables, and a second apply is refused', async () => {
  const db = await fixture();
  try {
    const publicRpcs = ['public.mcy_reading_create_state(uuid)', 'public.mcy_reading_unit_create(uuid,text,jsonb,uuid)',
      'public.mcy_content_discard_draft(uuid,text,integer)', 'public.mcy_content_delete_unshown(uuid,text)'];
    for (const signature of publicRpcs) {
      for (const role of ['anon', 'authenticated']) assert.equal((await one(db, 'select has_function_privilege($1,$2,\'EXECUTE\') as v', [role, signature])).v, false, `${role} ${signature}`);
      assert.equal((await one(db, 'select has_function_privilege(\'service_role\',$1,\'EXECUTE\') as v', [signature])).v, true);
      const meta = await one(db, 'select prosecdef as d, proconfig as c from pg_proc where oid = $1::regprocedure', [signature]);
      assert.equal(meta.d, true); assert.deepEqual(meta.c, ['search_path=""']);
    }
    for (const signature of ['private.mcy_reading_create_enabled()', 'private.mcy_reading_unit_limit()', 'private.mcy_reading_ever_shown(text)']) {
      for (const role of ['anon', 'authenticated', 'service_role']) assert.equal((await one(db, 'select has_function_privilege($1,$2,\'EXECUTE\') as v', [role, signature])).v, false);
    }
    for (const role of ['anon', 'authenticated', 'service_role']) {
      for (const table of ['private.mcy_content_items', 'private.mcy_content_versions']) {
        for (const privilege of ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) {
          assert.equal((await one(db, 'select has_table_privilege($1,$2,$3) as v', [role, table, privilege])).v, false, `${role} ${table} ${privilege}`);
        }
      }
    }
    await db.exec('set role authenticated;');
    await denied(create(db, T), '42501');
    await db.exec('reset role;');
    await fails(db.exec(read(candidate)), '55000', 'teacher_reading_new_drift: already applied');
  } finally { await db.close(); }
});

test('the migration refuses a version guard that is not the expected one', async () => {
  const db = new PGlite({ loadDataDir: await chain(), extensions: { pgcrypto } });
  try {
    await db.exec(`create or replace function private.mcy_content_versions_guard() returns trigger language plpgsql set search_path = '' as $f$
      begin raise exception 'changed'; end $f$;`);
    await fails(db.exec(read(candidate)), '55000', 'teacher_reading_new_drift: the version guard changed');
    assert.equal((await one(db, `select to_regprocedure('public.mcy_reading_unit_create(uuid,text,jsonb,uuid)') is null as v`)).v, true);
  } finally { await db.close(); }
});
