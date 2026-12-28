// Replays the staging chain through 20261227171802_teacher_reading_new.sql, then 20261228000000_teacher_reading_images.sql, with fictional users.
// Checks: the public bucket now also accepts JPEG, reserving a picture (own reading lesson of an active teacher only, quotas), finishing it
// (type, size and pixels, repeat safety), the author/Owner lookups, resolving pictures for a save, the 24-hour sweep (never a picture a
// saved version names), file-name queueing when a row goes, grants, RLS and the drift guard.
// Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const crypto = require('node:crypto');
const { assert, read, one, PGlite, pgcrypto } = require('./support/pglite-chain.cjs');
const { lc3Db } = require('./support/lc3d-chain.cjs');

const later = ['20261211190055_lc3d_owner_teacher_content_list.sql', '20261211190157_lc3d_transfer_reading_units_and_byline_flag.sql',
  '20261212122817_lc3d_content_list_leaver_id.sql', '20261213015031_content_list_labels_missing.sql', '20261214074758_chut_lesson_pool.sql',
  '20261222024433_teacher_media_agreement.sql', '20261226083959_reading_web_publication.sql', '20261227171802_teacher_reading_new.sql'];
const candidate = '20261228000000_teacher_reading_images.sql';
const O = '9b000000-0000-4000-8000-000000000001', T = '9b000000-0000-4000-8000-000000000002', U = '9b000000-0000-4000-8000-000000000003',
  L = '9b000000-0000-4000-8000-000000000004';
const body = { stopGuidance: 'Dừng khi đau nhói.', steps: [{ id: 's1', order: 1, title: 'Bước một', body: 'Ngồi thẳng và thở chậm.' }] };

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
  for (const id of [O, T, U, L]) await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())`, [id, `ri-${id.slice(-1)}@example.test`]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture'),($2,'teacher','global','Fictional fixture'),($3,'teacher','global','Fictional fixture')`, [O, T, U]);
  await db.query(`insert into public.teachers(user_id,public_name,active) values($1,'Fictional Teacher Lan',true),($2,'Fictional Teacher Minh',true)`, [T, U]);
  await db.query(`update private.feature_flags set enabled = true where flag_key = 'teacher_reading_create'`);
  return db;
}

const rpc = (db, sql, args) => one(db, sql, args).then(r => r.v);
const count = (db, sql, args) => one(db, sql, args).then(r => Number(r.n));
const lesson = async (db, actor) => (await rpc(db, 'select public.mcy_reading_unit_create($1::uuid,$2,$3::jsonb,$4::uuid) as v', [actor, 'Bài thử', JSON.stringify(body), crypto.randomUUID()])).item_id;
const begin = (db, actor, item, size = 120000) => rpc(db, 'select public.mcy_reading_image_begin($1::uuid,$2,$3::int) as v', [actor, item, size]);
const finish = (db, actor, id, size = 118000, mime = 'image/jpeg', w = 1200, h = 800) =>
  rpc(db, 'select public.mcy_reading_image_finish($1::uuid,$2::uuid,$3::int,$4,$5::int,$6::int) as v', [actor, id, size, mime, w, h]);
const ready = async (db, actor, item) => { const b = await begin(db, actor, item); await finish(db, actor, b.id); return b; };
const resolve = (db, actor, item, ids) => rpc(db, 'select public.mcy_reading_images_resolve($1::uuid,$2,$3::uuid[]) as v', [actor, item, ids]);
const sweep = (db, actor) => rpc(db, 'select public.mcy_reading_images_sweep($1::uuid) as v', [actor]);
const old = async (db, id, hours = 25) => { await db.exec('alter table private.mcy_reading_images disable trigger mcy_reading_images_guard'); await aged(db, id, hours); await db.exec('alter table private.mcy_reading_images enable trigger mcy_reading_images_guard'); };
const aged = (db, id, hours) => db.query(`update private.mcy_reading_images set created_at = now() - make_interval(hours => $2::int) where id = $1::uuid`, [id, hours]);
const fails = (run, code, message) => assert.rejects(run, error => error.code === code && (message === undefined || error.message === message));
const saveVersion = (db, actor, item, seq, imageId) => db.query(`insert into private.mcy_content_versions(item_id, seq, content_hash, title, payload, status, created_by)
  select $1::text, $2::int, encode(sha256(convert_to($1::text || $2::text || coalesce($3::text, ''), 'UTF8')), 'hex'), 'Bài thử', $4::jsonb, 'draft', $5::uuid`, [item, seq, imageId ?? '', JSON.stringify({ ...body, media: imageId ? [{ id: `img-${imageId}`, imageId }] : [] }), actor]);

test('the public bucket also accepts JPEG and nothing else about it changes', async () => {
  const db = await fixture();
  try {
    const b = await one(db, `select public, file_size_limit::int as l, allowed_mime_types as m from storage.buckets where id = 'reading-published'`);
    assert.equal(b.public, true); assert.equal(b.l, 1048576);
    assert.deepEqual([...b.m].sort(), ['application/json', 'image/jpeg', 'image/webp']);
    const p = await one(db, `select public, file_size_limit::int as l from storage.buckets where id = 'teacher-private'`);
    assert.equal(p.public, false); assert.equal(p.l, 10485760);
  } finally { await db.close(); }
});

test('an active teacher reserves and finishes a picture on their own lesson; repeats are safe', async () => {
  const db = await fixture();
  try {
    const item = await lesson(db, T);
    const b = await begin(db, T, item);
    assert.match(b.id, /^[0-9a-f-]{36}$/);
    assert.equal(b.path, `reading-images/${T}/${b.id}`);
    const row = await one(db, 'select status, public_name as n, declared_size as s from private.mcy_reading_images where id = $1', [b.id]);
    assert.equal(row.status, 'uploading'); assert.match(row.n, /^[0-9a-f]{64}$/); assert.equal(row.s, 120000);
    const done = await finish(db, T, b.id);
    assert.equal(done.status, 'ready'); assert.equal(done.unchanged, false); assert.equal(done.width, 1200);
    assert.equal((await finish(db, T, b.id)).unchanged, true);
    await fails(finish(db, T, b.id, 90000), 'PT409', 'image_conflict');
    const listed = await rpc(db, 'select public.mcy_reading_images_read($1::uuid,$2) as v', [T, item]);
    assert.equal(listed.items.length, 1); assert.equal(listed.items[0].id, b.id);
    assert.equal('path' in listed.items[0], false); assert.equal('public_name' in listed.items[0], false);
  } finally { await db.close(); }
});

test('only the author teacher may reserve; the Owner, another teacher and a learner may not', async () => {
  const db = await fixture();
  try {
    const item = await lesson(db, T);
    await fails(begin(db, O, item), '42501', 'active_teacher_required');
    await fails(begin(db, U, item), '42501', 'content_review_access_required');
    await fails(begin(db, L, item), '42501');
    await fails(begin(db, T, 'reading-missing'), '22023', 'content_item_not_found');
    await db.query(`insert into private.mcy_content_items(item_id,kind,author_kind,author_id,created_by) values('video-x','video_lesson','teacher',$1,$1)`, [T]);
    await fails(begin(db, T, 'video-x'), '42501', 'content_review_access_required');
    for (const size of [0, 409601, null]) await fails(begin(db, T, item, size), '22023', 'invalid_image');
    await fails(begin(db, T, 'Bad Id!'), '22023', 'invalid_image');
    await db.query(`update private.role_assignments set starts_at = now() - interval '2 days', ends_at = now() - interval '1 day' where user_id = $1`, [T]);
    await fails(begin(db, T, item), '42501');
    assert.equal(await count(db, 'select count(*) as n from private.mcy_reading_images'), 0);
  } finally { await db.close(); }
});

test('finish checks type, size and pixels and only the owner of the row may finish', async () => {
  const db = await fixture();
  try {
    const item = await lesson(db, T);
    const b = await begin(db, T, item);
    await fails(finish(db, T, b.id, 118000, 'image/png'), '22023', 'invalid_image');
    await fails(finish(db, T, b.id, 118000, 'image/webp'), '22023', 'invalid_image');
    await fails(finish(db, T, b.id, 409601), '22023', 'invalid_image');
    await fails(finish(db, T, b.id, 118000, 'image/jpeg', 4001, 800), '22023', 'invalid_image');
    await fails(finish(db, T, b.id, 118000, 'image/jpeg', 1200, 0), '22023', 'invalid_image');
    await fails(finish(db, U, b.id), '22023', 'image_not_found');
    await fails(finish(db, O, b.id), '42501', 'active_teacher_required');
    await fails(finish(db, T, crypto.randomUUID()), '22023', 'image_not_found');
    assert.equal((await one(db, 'select status as s from private.mcy_reading_images where id = $1', [b.id])).s, 'uploading');
  } finally { await db.close(); }
});

test('a lesson holds at most 24 recent or ready rows and a teacher 60 reservations a day', async () => {
  const db = await fixture();
  try {
    const item = await lesson(db, T);
    for (let n = 0; n < 24; n++) await db.query(`insert into private.mcy_reading_images(item_id, teacher_id, object_path, declared_size) values($1,$2,$3,1000)`,
      [item, T, `reading-images/${T}/${crypto.randomUUID()}`]);
    await fails(begin(db, T, item), 'PT429', 'image_limit_reached');
    await db.query('delete from private.mcy_reading_images');
    const other = await lesson(db, T);
    for (let n = 0; n < 60; n++) await db.query(`insert into private.mcy_reading_images(item_id, teacher_id, object_path, declared_size) values($1,$2,$3,1000)`,
      [n % 2 ? item : other, T, `reading-images/${T}/${crypto.randomUUID()}`]);
    await fails(begin(db, T, item), 'PT429', 'image_limit_reached');
    assert.ok(await begin(db, U, await lesson(db, U)));
  } finally { await db.close(); }
});

test('the Owner and the author open a ready picture; nobody else does; an uploading one is not found', async () => {
  const db = await fixture();
  try {
    const item = await lesson(db, T);
    const pending = await begin(db, T, item);
    await fails(rpc(db, 'select public.mcy_reading_image_open($1::uuid,$2::uuid) as v', [T, pending.id]), '22023', 'image_not_found');
    const b = await ready(db, T, item);
    for (const who of [T, O]) assert.equal((await rpc(db, 'select public.mcy_reading_image_open($1::uuid,$2::uuid) as v', [who, b.id])).path, b.path);
    await fails(rpc(db, 'select public.mcy_reading_image_open($1::uuid,$2::uuid) as v', [U, b.id]), '42501', 'content_review_access_required');
    await fails(rpc(db, 'select public.mcy_reading_image_open($1::uuid,$2::uuid) as v', [L, b.id]), '42501');
    assert.equal((await rpc(db, 'select public.mcy_reading_images_read($1::uuid,$2) as v', [O, item])).items.length, 1);
    await fails(rpc(db, 'select public.mcy_reading_images_read($1::uuid,$2) as v', [U, item]), '42501', 'content_review_access_required');
  } finally { await db.close(); }
});

test('resolve gives the file facts of ready pictures of the caller own lesson only', async () => {
  const db = await fixture();
  try {
    const item = await lesson(db, T), other = await lesson(db, U);
    const a = await ready(db, T, item), pending = await begin(db, T, item), foreign = await ready(db, U, other);
    const got = await resolve(db, T, item, [a.id, pending.id, foreign.id, crypto.randomUUID()]);
    assert.deepEqual(got.items.map(i => i.id), [a.id]);
    assert.equal(got.items[0].path, a.path); assert.match(got.items[0].public_name, /^[0-9a-f]{64}$/); assert.equal(got.items[0].width, 1200);
    assert.deepEqual((await resolve(db, T, other, [foreign.id])).items, []);
    await fails(resolve(db, O, item, [a.id]), '42501', 'active_teacher_required');
    await fails(resolve(db, T, item, Array.from({ length: 13 }, () => crypto.randomUUID())), '22023', 'invalid_image');
    // After 23 hours a picture no version names can no longer be attached; one a version names still can.
    await old(db, a.id, 24);
    assert.deepEqual((await resolve(db, T, item, [a.id])).items, []);
    await saveVersion(db, T, item, 2, a.id);
    assert.equal((await resolve(db, T, item, [a.id])).items.length, 1);
  } finally { await db.close(); }
});

test('the sweep removes old unnamed pictures and queues both file names; it never removes a named one', async () => {
  const db = await fixture();
  try {
    const item = await lesson(db, T);
    const unnamed = await ready(db, T, item), named = await ready(db, T, item), stuck = await begin(db, T, item), fresh = await ready(db, T, item);
    await saveVersion(db, T, item, 2, named.id);
    for (const b of [unnamed, named, stuck]) await old(db, b.id);
    const name = (await one(db, 'select public_name as n from private.mcy_reading_images where id = $1', [unnamed.id])).n;
    await fails(sweep(db, L), '42501');
    assert.equal((await sweep(db, U)).removed, 0);
    assert.equal((await sweep(db, T)).removed, 2);
    const left = (await db.query('select id from private.mcy_reading_images order by created_at')).rows.map(r => r.id).sort();
    assert.deepEqual(left, [named.id, fresh.id].sort());
    const queue = (await db.query('select bucket, path from private.mcy_storage_cleanup where bucket in ($1,$2) order by bucket, path', ['reading-images', 'reading-published'])).rows;
    assert.ok(queue.some(q => q.bucket === 'reading-images' && q.path === unnamed.path));
    assert.ok(queue.some(q => q.bucket === 'reading-published' && q.path === `${name}.jpg`));
    assert.equal(queue.length, 4);
    assert.equal((await sweep(db, T)).removed, 0);
  } finally { await db.close(); }
});

test('removing a lesson removes its pictures and queues their files', async () => {
  const db = await fixture();
  try {
    const item = await lesson(db, T);
    const b = await ready(db, T, item);
    await rpc(db, 'select public.mcy_content_delete_unshown($1::uuid,$2) as v', [O, item]);
    assert.equal(await count(db, 'select count(*) as n from private.mcy_content_items where item_id = $1', [item]), 0);
    assert.equal(await count(db, 'select count(*) as n from private.mcy_reading_images'), 0);
    assert.equal(await count(db, `select count(*) as n from private.mcy_storage_cleanup where bucket = 'reading-images' and path = $1`, [b.path]), 1);
  } finally { await db.close(); }
});

test('cleanup claim and done: an author sees only their own private files, the Owner all, and done removes only what was named', async () => {
  const db = await fixture();
  try {
    const a = await lesson(db, T), b = await lesson(db, U);
    const mine = await ready(db, T, a), theirs = await ready(db, U, b);
    await db.query('delete from private.mcy_reading_images');
    const claim = actor => rpc(db, 'select public.mcy_reading_image_cleanup_claim($1::uuid) as v', [actor]);
    const t = (await claim(T)).items;
    assert.deepEqual(t.map(i => `${i.bucket}:${i.path}`), [`reading-images:${mine.path}`]);
    const o = (await claim(O)).items;
    assert.equal(o.length, 4);
    await fails(claim(L), '42501');
    const done = (actor, bucket, paths) => rpc(db, 'select public.mcy_reading_image_cleanup_done($1::uuid,$2,$3::text[]) as v', [actor, bucket, paths]);
    assert.equal((await done(T, 'reading-images', [theirs.path])).removed, 0);
    assert.equal((await done(T, 'reading-published', [o.find(i => i.bucket === 'reading-published').path])).removed, 0);
    assert.equal((await done(T, 'reading-images', [mine.path])).removed, 1);
    assert.equal((await done(O, 'reading-images', [theirs.path])).removed, 1);
    await fails(done(O, 'teacher-private', [mine.path]), '22023', 'invalid_image');
    assert.equal((await claim(O)).items.length, 2);
  } finally { await db.close(); }
});

test('the guard keeps identity and what Storage reported fixed, and status only moves forward', async () => {
  const db = await fixture();
  try {
    const item = await lesson(db, T);
    const b = await ready(db, T, item);
    for (const set of ['public_name = repeat($$a$$, 64)', `teacher_id = '${U}'`, 'declared_size = 5', 'size_bytes = 5', 'width = 5', 'status = $$uploading$$', 'created_at = now()'])
      await assert.rejects(db.query(`update private.mcy_reading_images set ${set} where id = $1`, [b.id]), error => error.code === '42501' && error.message === 'reading_image_change_not_allowed');
    const pending = await begin(db, T, item);
    await assert.rejects(db.query(`update private.mcy_reading_images set status = 'ready' where id = $1`, [pending.id]), error => error.code === '42501');
    for (const bad of [`object_path = 'x'`, `public_name = 'x'`, 'declared_size = 0']) await assert.rejects(db.query(`update private.mcy_reading_images set ${bad} where id = $1`, [pending.id]));
  } finally { await db.close(); }
});

test('grants, RLS and search_path: service_role only, table closed to everyone', async () => {
  const db = await fixture();
  try {
    const fns = ['mcy_reading_image_begin', 'mcy_reading_image_finish', 'mcy_reading_images_read', 'mcy_reading_images_resolve', 'mcy_reading_image_open',
      'mcy_reading_images_sweep', 'mcy_reading_image_cleanup_claim', 'mcy_reading_image_cleanup_done'];
    for (const name of fns) {
      const f = await one(db, `select p.prosecdef as d, p.proconfig as c, p.oid::regprocedure::text as sig,
        has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as auth,
        has_function_privilege('service_role', p.oid, 'execute') as svc from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1`, [name]);
      assert.equal(f.d, true, name); assert.deepEqual(f.c, ['search_path=""'], name);
      assert.deepEqual([f.anon, f.auth, f.svc], [false, false, true], name);
    }
    const t = await one(db, `select c.relrowsecurity as rls, has_table_privilege('anon', c.oid, 'select,insert,update,delete,truncate') as anon,
      has_table_privilege('authenticated', c.oid, 'select,insert,update,delete,truncate') as auth, has_table_privilege('service_role', c.oid, 'select,insert,update,delete,truncate') as svc
      from pg_class c where c.oid = 'private.mcy_reading_images'::regclass`);
    assert.deepEqual([t.rls, t.anon, t.auth, t.svc], [true, false, false, false]);
    for (const f of ['private.mcy_reading_images_guard()', 'private.mcy_reading_images_queue_file()', 'private.mcy_reading_image_used(text,uuid)']) {
      const g = await one(db, `select has_function_privilege('authenticated', $1::regprocedure, 'execute') as a, has_function_privilege('service_role', $1::regprocedure, 'execute') as s`, [f]);
      assert.deepEqual([g.a, g.s], [false, false], f);
    }
  } finally { await db.close(); }
});

test('the drift guard refuses a changed bucket, a missing object and a second apply', async () => {
  const base = async () => new PGlite({ loadDataDir: await chain(), extensions: { pgcrypto } });
  let db = await base();
  try {
    await db.query(`update storage.buckets set file_size_limit = 2097152 where id = 'reading-published'`);
    await assert.rejects(db.exec(read(candidate)), error => /teacher_reading_images_drift/.test(error.message));
  } finally { await db.close(); }
  db = await base();
  try {
    await db.query(`update storage.buckets set allowed_mime_types = array['image/webp'] where id = 'reading-published'`);
    await assert.rejects(db.exec(read(candidate)), error => /teacher_reading_images_drift/.test(error.message));
  } finally { await db.close(); }
  db = await base();
  try {
    await db.exec('drop function public.mcy_content_discard_draft(uuid,text,integer)');
    await assert.rejects(db.exec(read(candidate)), error => /teacher_reading_images_drift/.test(error.message));
  } finally { await db.close(); }
  db = await fixture();
  try { await assert.rejects(db.exec(read(candidate)), error => /teacher_reading_images_drift: already applied/.test(error.message)); } finally { await db.close(); }
});
