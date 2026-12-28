// Replays the staging chain through 20261227171802_teacher_reading_new.sql, then 20261228100409_reading_images.sql, with
// fictional users. Checks: the switch (off by default), who may upload, what a lesson version may name, what sending needs, that
// dropping and removing a lesson take its images with it, the orphan sweep, grants, RLS and the drift guards.
// Supplements, and is not, live Supabase evidence (no real Storage here). Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const crypto = require('node:crypto');
const { assert, read, one, denied, PGlite, pgcrypto } = require('./support/pglite-chain.cjs');
const { lc3Db } = require('./support/lc3d-chain.cjs');

const later = ['20261211190055_lc3d_owner_teacher_content_list.sql', '20261211190157_lc3d_transfer_reading_units_and_byline_flag.sql',
  '20261212122817_lc3d_content_list_leaver_id.sql', '20261213015031_content_list_labels_missing.sql', '20261214074758_chut_lesson_pool.sql',
  '20261222024433_teacher_media_agreement.sql', '20261226083959_reading_web_publication.sql', '20261227171802_teacher_reading_new.sql'];
const candidate = '20261228100409_reading_images.sql';
const O = '9a000000-0000-4000-8000-000000000001', T = '9a000000-0000-4000-8000-000000000002', U = '9a000000-0000-4000-8000-000000000003',
  L = '9a000000-0000-4000-8000-000000000004';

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
  for (const id of [O, T, U, L]) await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())`, [id, `ri-${id.slice(-1)}@example.test`]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture'),($2,'teacher','global','Fictional fixture'),($3,'teacher','global','Fictional fixture')`, [O, T, U]);
  await db.query(`insert into public.teachers(user_id,public_name,active) values($1,'Fictional Teacher Lan',true),($2,'Fictional Teacher Minh',true)`, [T, U]);
  await db.query(`update private.feature_flags set enabled = true where flag_key = 'teacher_reading_create'`);
  if (on) await db.query(`update private.feature_flags set enabled = true where flag_key = 'teacher_reading_images'`);
  return db;
}

const rpc = (db, sql, args) => one(db, sql, args).then(r => r.v);
const state = (db, actor) => rpc(db, 'select public.mcy_reading_image_state($1::uuid) as v', [actor]);
const begin = (db, actor, size = 1000) => rpc(db, 'select public.mcy_reading_image_begin($1::uuid,$2::int) as v', [actor, size]);
const sha = () => crypto.randomBytes(32).toString('hex');
const ready = (db, actor, id, hash, size = 1000, width = 1600, height = 1200) =>
  rpc(db, 'select public.mcy_reading_image_ready($1::uuid,$2::uuid,$3::int,$4,$5::int,$6::int) as v', [actor, id, size, hash, width, height]);
const reject = (db, actor, id) => rpc(db, 'select public.mcy_reading_image_reject($1::uuid,$2::uuid) as v', [actor, id]);
const sweep = (db, actor) => rpc(db, 'select public.mcy_reading_image_sweep($1::uuid) as v', [actor]);
const done = (db, actor, paths) => rpc(db, 'select public.mcy_reading_image_sweep_done($1::uuid,$2::text[]) as v', [actor, paths]);

/** A finished upload, as the media entry a lesson version would name. */
async function upload(db, actor, fields = {}) {
  const slot = await begin(db, actor);
  const image = await ready(db, actor, slot.id, sha());
  return { id: `up-${slot.id.replaceAll('-', '')}`, stepId: 's1', status: 'draft_present', source: 'upload', path: image.path, sha256: image.sha256,
    mime: 'image/jpeg', width: image.width, height: image.height, alt: 'Người ngồi thẳng trên ghế gỗ', caption: '', kind: 'photo', rights: true, ...fields };
}

const body = (media = [], text = 'Ngồi thẳng và thở chậm.') => ({ stopGuidance: 'Dừng khi đau nhói.', media,
  steps: [{ id: 's1', order: 1, title: 'Bước một', body: text, ...(media.length ? { mediaIds: media.map(m => m.id) } : {}) }] });
const create = (db, actor, payload, request = crypto.randomUUID()) =>
  rpc(db, 'select public.mcy_reading_unit_create($1::uuid,$2,$3::jsonb,$4::uuid) as v', [actor, 'Bài có hình', JSON.stringify(payload), request]);
const save = (db, actor, item, seq, media, text = 'Chữ đã sửa.') => rpc(db, 'select public.mcy_content_save_version($1::uuid,$2,$3,$4,$5::jsonb,$6::int) as v',
  [actor, item, 'reading_unit', 'Bài có hình', JSON.stringify({ ...body(media, text), unitId: item, revision: 'r1', locale: 'vi-VN', title: 'Bài có hình' }), seq]);
const submit = (db, actor, item, seq) => rpc(db, 'select public.mcy_content_submit($1::uuid,$2,$3::int) as v', [actor, item, seq]);
const discard = (db, actor, item, seq) => rpc(db, 'select public.mcy_content_discard_draft($1::uuid,$2,$3::int) as v', [actor, item, seq]);
const remove = (db, actor, item) => rpc(db, 'select public.mcy_content_delete_unshown($1::uuid,$2) as v', [actor, item]);
const count = (db, sql, args) => one(db, sql, args).then(r => Number(r.n));
const images = db => count(db, 'select count(*) as n from private.mcy_reading_images');
const queued = db => db.query(`select path from private.mcy_storage_cleanup where bucket = 'teacher-private' and path like 'reading/%' order by path`).then(r => r.rows.map(x => x.path));
const fails = (run, code, message) => assert.rejects(run, error => error.code === code && (!message || error.message === message));

test('the switch is off after the migration; only an active teacher uploads, and only once it is on', async () => {
  const db = await fixture({ on: false });
  try {
    assert.deepEqual(await state(db, T), { allowed: false });
    await fails(begin(db, T), '42501', 'reading_images_disabled');
    await db.query(`update private.feature_flags set enabled = true where flag_key = 'teacher_reading_images'`);
    assert.deepEqual(await state(db, T), { allowed: true });
    assert.deepEqual(await state(db, O), { allowed: false });
    await fails(begin(db, O), '42501', 'content_kind_not_allowed');
    await fails(begin(db, L), '42501');
    await fails(state(db, L), '42501');
    for (const size of [0, 409601, null]) await fails(begin(db, T, size), '22023', 'invalid_image');
    await db.query(`update private.role_assignments set starts_at = now() - interval '2 days', ends_at = now() - interval '1 day' where user_id = $1`, [T]);
    await fails(begin(db, T), '42501');
    assert.equal(await images(db), 0);
    const bucket = await one(db, `select public as p, file_size_limit as s, allowed_mime_types as m from storage.buckets where id = 'reading-published'`);
    assert.equal(bucket.p, true); assert.equal(Number(bucket.s), 1048576); assert.deepEqual(bucket.m, ['image/webp', 'image/jpeg', 'application/json']);
  } finally { await db.close(); }
});

test('the file lands in the teacher folder; only the uploader finishes it, once', async () => {
  const db = await fixture();
  try {
    const slot = await begin(db, T);
    assert.equal(slot.path, `reading/${T}/${slot.id}`);
    const hash = sha();
    await fails(ready(db, U, slot.id, hash), '42501');
    await fails(ready(db, O, slot.id, hash), '42501');
    for (const bad of [[hash, 409601], ['xyz', 10], [hash, 10, 4001, 10], [hash, 10, 10, 0]]) await fails(ready(db, T, slot.id, ...bad), '22023', 'invalid_image');
    assert.equal((await ready(db, T, slot.id, hash)).sha256, hash);
    assert.equal((await ready(db, T, slot.id, hash)).sha256, hash);
    await fails(ready(db, T, slot.id, sha()), 'PT409', 'content_conflict');
    await assert.rejects(db.query('update private.mcy_reading_images set sha256 = $1 where id = $2', [sha(), slot.id]), /reading_image_change_not_allowed/);
    await assert.rejects(db.query('update private.mcy_reading_images set uploaded_by = $1 where id = $2', [U, slot.id]), /reading_image_change_not_allowed/);
    // A finished image is not removed by "reject"; an unfinished one is, and its file joins the removal queue.
    assert.deepEqual(await reject(db, T, slot.id), { removed: 0 });
    const refused = await begin(db, T);
    assert.deepEqual(await reject(db, U, refused.id), { removed: 0 });
    assert.deepEqual(await reject(db, T, refused.id), { removed: 1 });
    assert.deepEqual(await queued(db), [refused.path]);
  } finally { await db.close(); }
});

test('a teacher uploads at most sixty images a day', async () => {
  const db = await fixture();
  try {
    for (let n = 0; n < 60; n++) await begin(db, T);
    await fails(begin(db, T), 'PT429', 'reading_image_limit_reached');
    await begin(db, U);
  } finally { await db.close(); }
});

test('a lesson names only finished uploads of its own author, with the measured values', async () => {
  const db = await fixture();
  try {
    const mine = await upload(db, T), theirs = await upload(db, U);
    const pending = await begin(db, T);
    const unfinished = { ...mine, id: `up-${pending.id.replaceAll('-', '')}`, path: pending.path };
    for (const bad of [{ ...mine, sha256: sha() }, { ...mine, width: 10 }, { ...mine, height: 10 }, { ...mine, path: theirs.path },
      { ...mine, id: 'up-not-an-id' }, { ...mine, mime: 'image/png' }, unfinished]) {
      await fails(create(db, T, body([bad])), '22023', 'invalid_content');
    }
    await fails(create(db, T, body([theirs])), '42501', 'content_review_access_required');
    // A file that was swept (or never was) has its own message, so the editor can say what to do.
    await fails(create(db, T, body([{ ...mine, id: `up-${'0'.repeat(32)}` }])), '22023', 'reading_image_missing');
    // Anything that is not an upload is refused on a new lesson, including an entry that says nothing about its source.
    for (const media of [[{ id: 'm1' }], [{ ...mine, source: 'library' }], ['text']]) await fails(create(db, T, body(media)), '22023', 'invalid_content');
    await fails(create(db, T, { ...body(), media: 'x' }), '22023', 'invalid_content');
    const many = [];
    for (let n = 0; n < 13; n++) many.push(await upload(db, T));
    await fails(create(db, T, body(many)), '22023', 'invalid_content');
    assert.equal(await count(db, 'select count(*) as n from private.mcy_content_items'), 0);
    const made = await create(db, T, body([mine]));
    const row = await one(db, 'select payload as p from private.mcy_content_versions where item_id = $1', [made.item_id]);
    assert.equal(row.p.media.length, 1); assert.equal(row.p.media[0].id, mine.id); assert.deepEqual(row.p.steps[0].mediaIds, [mine.id]);
    // A later save is checked the same way.
    await fails(save(db, T, made.item_id, 1, [theirs]), '42501', 'content_review_access_required');
    assert.equal((await save(db, T, made.item_id, 1, [mine])).seq, 2);
    // Text only still works, with the switch off too.
    await db.query(`update private.feature_flags set enabled = false where flag_key = 'teacher_reading_images'`);
    assert.equal((await create(db, T, { stopGuidance: 'Dừng khi đau.', steps: body().steps })).seq, 1);
    // What is already uploaded stays usable while the switch is off.
    assert.equal((await save(db, T, made.item_id, 2, [mine], 'Sửa lần nữa.')).seq, 3);
  } finally { await db.close(); }
});

test('a version moved to another author keeps its images; a new foreign one stays refused', async () => {
  const db = await fixture();
  try {
    const mine = await upload(db, T), fresh = await upload(db, T);
    const made = await create(db, T, body([mine]));
    await db.query('update private.mcy_content_items set author_id = $2 where item_id = $1', [made.item_id, U]);
    assert.equal((await save(db, U, made.item_id, 1, [mine])).seq, 2);
    await fails(save(db, U, made.item_id, 2, [mine, fresh], 'Thêm hình người khác.'), '42501', 'content_review_access_required');
  } finally { await db.close(); }
});

test('sending needs a description, a type and the rights confirmation for every image', async () => {
  const db = await fixture();
  try {
    for (const gap of [{ alt: '' }, { alt: 'ngắn' }, { kind: '' }, { kind: 'video' }, { rights: false }, { rights: 'true' }]) {
      const made = await create(db, T, body([await upload(db, T, gap)]));
      await fails(submit(db, T, made.item_id, 1), '22023', 'reading_image_incomplete');
    }
    const made = await create(db, T, body([await upload(db, T, { kind: 'ai' }), await upload(db, T, { kind: 'drawing' })]));
    assert.equal((await submit(db, T, made.item_id, 1)).status, 'submitted');
  } finally { await db.close(); }
});

test('dropping drafts removes only the images no remaining version names', async () => {
  const db = await fixture();
  try {
    const kept = await upload(db, T), added = await upload(db, T);
    const made = await create(db, T, body([kept]));
    await submit(db, T, made.item_id, 1);
    await save(db, T, made.item_id, 1, [kept, added]);
    await save(db, T, made.item_id, 2, [kept, added], 'Sửa lần hai.');
    assert.equal((await discard(db, T, made.item_id, 3)).removed_versions, 2);
    assert.equal(await images(db), 1);
    assert.deepEqual(await queued(db), [added.path]);
    const event = await one(db, `select payload as p from private.mcy_content_events where item_id = $1 and kind = 'discard'`, [made.item_id]);
    assert.deepEqual(event.p, { images: 1, versions: 2, item_removed: false });
    // A whole never sent lesson takes all of its images.
    const other = await upload(db, T);
    const draft = await create(db, T, body([other]));
    await discard(db, T, draft.item_id, 1);
    assert.equal(await images(db), 1);
    assert.deepEqual(await queued(db), [added.path, other.path].sort());
  } finally { await db.close(); }
});

test('the Owner removing a lesson removes its images and says how many', async () => {
  const db = await fixture();
  try {
    const a = await upload(db, T), b = await upload(db, T);
    const made = await create(db, T, body([a, b]));
    await submit(db, T, made.item_id, 1);
    await remove(db, O, made.item_id);
    assert.equal(await images(db), 0);
    assert.deepEqual(await queued(db), [a.path, b.path].sort());
    const event = await one(db, `select payload as p from private.mcy_content_events where item_id = $1 and kind = 'discard'`, [made.item_id]);
    assert.equal(event.p.images, 2);
  } finally { await db.close(); }
});

test('the sweep drops only images nobody named for a day, and confirms only files without a row', async () => {
  const db = await fixture();
  try {
    const named = await upload(db, T);
    await create(db, T, body([named]));
    const fresh = await upload(db, T);
    const stale = await begin(db, T);
    // The guard forbids changing created_at, so the clock is moved with the trigger off (rehearsal only).
    await db.exec('alter table private.mcy_reading_images disable trigger mcy_reading_images_guard');
    await db.query(`update private.mcy_reading_images set created_at = now() - interval '25 hours' where id = $1 or object_path = $2`, [stale.id, named.path]);
    await db.exec('alter table private.mcy_reading_images enable trigger mcy_reading_images_guard');
    await fails(sweep(db, L), '42501');
    assert.deepEqual(await sweep(db, T), { paths: [stale.path] });
    assert.equal(await images(db), 2);
    assert.deepEqual(await done(db, T, [stale.path, named.path, fresh.path]), { removed: 1 });
    assert.deepEqual(await sweep(db, O), { paths: [] });
    // Another queue (a certificate) is never confirmed here.
    await db.query(`insert into private.mcy_storage_cleanup(bucket, path) values('teacher-private', 'certificates/x/y')`);
    assert.deepEqual(await done(db, O, ['certificates/x/y']), { removed: 0 });
  } finally { await db.close(); }
});

test('only service_role may run the functions, nobody may touch the table, and a second apply is refused', async () => {
  const db = await fixture();
  try {
    const publicRpcs = ['public.mcy_reading_image_state(uuid)', 'public.mcy_reading_image_begin(uuid,integer)', 'public.mcy_reading_image_path(uuid,uuid)',
      'public.mcy_reading_image_ready(uuid,uuid,integer,text,integer,integer)', 'public.mcy_reading_image_reject(uuid,uuid)',
      'public.mcy_reading_image_sweep(uuid)', 'public.mcy_reading_image_sweep_done(uuid,text[])',
      'public.mcy_reading_unit_create(uuid,text,jsonb,uuid)', 'public.mcy_content_discard_draft(uuid,text,integer)', 'public.mcy_content_delete_unshown(uuid,text)'];
    for (const signature of publicRpcs) {
      for (const role of ['anon', 'authenticated']) assert.equal((await one(db, 'select has_function_privilege($1,$2,\'EXECUTE\') as v', [role, signature])).v, false, `${role} ${signature}`);
      assert.equal((await one(db, 'select has_function_privilege(\'service_role\',$1,\'EXECUTE\') as v', [signature])).v, true);
      const meta = await one(db, 'select prosecdef as d, proconfig as c from pg_proc where oid = $1::regprocedure', [signature]);
      assert.equal(meta.d, true, signature); assert.deepEqual(meta.c, ['search_path=""'], signature);
    }
    const hidden = (await db.query(`select p.oid::regprocedure::text as s from pg_proc p where p.pronamespace = 'private'::regnamespace
      and (p.proname like 'mcy_reading_image%' or p.proname like 'mcy_reading_version_image%' or p.proname = 'mcy_reading_uploads')`)).rows.map(x => x.s);
    assert.equal(hidden.length, 8);
    for (const signature of hidden) for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal((await one(db, 'select has_function_privilege($1,$2,\'EXECUTE\') as v', [role, signature])).v, false, `${role} ${signature}`);
    }
    for (const role of ['anon', 'authenticated', 'service_role']) for (const privilege of ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) {
      assert.equal((await one(db, 'select has_table_privilege($1,\'private.mcy_reading_images\',$2) as v', [role, privilege])).v, false, `${role} ${privilege}`);
    }
    assert.equal((await one(db, `select relrowsecurity as v from pg_class where oid = 'private.mcy_reading_images'::regclass`)).v, true);
    await db.exec('set role authenticated;');
    await denied(begin(db, T), '42501');
    await db.exec('reset role;');
    await fails(db.exec(read(candidate)), '55000', 'reading_images_drift: already applied');
  } finally { await db.close(); }
});

test('the migration refuses functions or a public bucket that are not the expected ones', async () => {
  for (const [change, message] of [
    [`create or replace function public.mcy_content_delete_unshown(p_actor_id uuid, p_item_id text) returns jsonb language sql security definer set search_path = '' as $f$ select '{}'::jsonb $f$`,
      'reading_images_drift: public.mcy_content_delete_unshown(uuid,text) changed'],
    [`create or replace function public.mcy_reading_unit_create(p_actor_id uuid, p_title text, p_payload jsonb, p_request_id uuid) returns jsonb language sql security definer set search_path = '' as $f$ select '{}'::jsonb $f$`,
      'reading_images_drift: mcy_reading_unit_create changed'],
    [`update storage.buckets set file_size_limit = 2000000 where id = 'reading-published'`, 'reading_images_drift: reading-published is not the public bucket expected'],
  ]) {
    const db = new PGlite({ loadDataDir: await chain(), extensions: { pgcrypto } });
    try {
      await db.exec(change);
      await fails(db.exec(read(candidate)), '55000', message);
      assert.equal((await one(db, `select to_regclass('private.mcy_reading_images') is null as v`)).v, true);
    } finally { await db.close(); }
  }
});
