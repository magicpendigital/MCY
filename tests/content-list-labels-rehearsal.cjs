// CL3 follow-up rehearsal (plan plans/active/2026-12-13-lesson-labels-for-chut.md): 20261213120000_content_list_labels_missing.sql
// on the staging chain through 20261211040058 (public.mcy_content_list is still the foundation body there, as on staging).
// Fictional people (example.test). LIMIT: ONE PGlite connection; proves the answer per payload shape, who sees which rows, no payload leak,
// the ACL / search_path, the drift guard and that nothing else changed. Not concurrency, real Auth, the Edge or staging. Evidence only.
// Run: MCY_PGLITE_MODULE_PATH=<folder of @electric-sql/pglite> npm run test:content-list-labels-rehearsal
const { test, before, after } = require('node:test');
const { createHash } = require('node:crypto');
const { assert, one } = require('./support/pglite-chain.cjs');
const { lc3Db, read } = require('./support/lc3d-chain.cjs');

const file = '20261213120000_content_list_labels_missing.sql';
const MD5_STAGING = '23d9cd724ce4b143032b490a3d21e92d'; // read on staging 13/12/2026 before the file was written
const fn = 'public.mcy_content_list(uuid)';
const id = n => `c1000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const O = id(1), T = id(10), U = id(11), A = id(20);
const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
let db, before0;
const admin = async f => { await db.exec('reset role;'); try { return await f(); } finally { await db.exec('set role service_role;'); } };
const list = a => q(db, 'select public.mcy_content_list($1::uuid) as v', [a]);
const by = l => Object.fromEntries(l.items.map(i => [i.item_id, i]));
const fnMd5 = () => admin(() => q(db, 'select md5(pg_get_functiondef($1::regprocedure)) as v', [fn]));
const snap = () => admin(() => q(db, `select jsonb_build_object(
  'items', (select count(*) from private.mcy_content_items), 'versions', (select count(*) from private.mcy_content_versions),
  'reviews', (select count(*) from private.mcy_content_review_states), 'acl', (select proacl::text from pg_proc where oid = $1::regprocedure),
  'cfg', (select array_to_string(proconfig, ',') from pg_proc where oid = $1::regprocedure),
  'fns', (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','private'))) as v`, [fn]));

async function item(itemId, author, kind, title, payload) {
  await db.query('insert into private.mcy_content_items(item_id,kind,author_kind,author_id,created_by) values($1,$2,$3,$4,$4)', [itemId, kind, author ? 'teacher' : 'mcy', author]);
  await db.query(`insert into private.mcy_content_versions(item_id,seq,content_hash,title,payload,status,created_by) values($1,1,$2,$3,$4::jsonb,'submitted',$5)`,
    [itemId, createHash('sha256').update(itemId).digest('hex'), title, JSON.stringify(payload), author]);
}
const L = { youtubeId: 'AAAAAAAAAAA', summary: 'Fictional', durationLabel: '0:43', orientation: 'portrait' };
const full = { pace: 'slow', floorContact: false, guidance: 'more' };

before(async () => {
  db = await lc3Db();
  for (const [u, n] of [[O, 'owner'], [T, 'teacher.t'], [U, 'teacher.u'], [A, 'learner.a']]) await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())', [u, `${n}.fictional@example.test`]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture')`, [O]);
  for (const u of [T, U]) await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'teacher','global','Fictional fixture')`, [u]);
  for (const [u, n] of [[T, 'Fictional Teacher T'], [U, 'Fictional Teacher U']]) await db.query('insert into public.teachers(user_id, public_name, active) values($1,$2,true)', [u, n]);
  await item('v-full', T, 'video_lesson', 'Đủ', { ...L, areas: ['back'], labels: full });
  await item('v-floor-true', T, 'video_lesson', 'Nằm sàn có', { ...L, areas: ['back'], labels: { ...full, floorContact: true } });
  await item('v-none', T, 'video_lesson', 'Chưa nhãn', { ...L, areas: ['back'] });
  await item('v-no-area', T, 'video_lesson', 'Thiếu vùng', { ...L, areas: [], labels: full });
  await item('v-area-missing-key', T, 'video_lesson', 'Không khóa vùng', { ...L, labels: full });
  await item('v-pace-bad', T, 'video_lesson', 'Nhịp lạ', { ...L, areas: ['back'], labels: { ...full, pace: 'fast' } });
  await item('v-floor-str', T, 'video_lesson', 'Sàn là chuỗi', { ...L, areas: ['back'], labels: { ...full, floorContact: 'false' } });
  await item('v-guid-null', T, 'video_lesson', 'Hướng dẫn null', { ...L, areas: ['back'], labels: { ...full, guidance: null } });
  await item('v-areas-obj', T, 'video_lesson', 'Vùng sai kiểu', { ...L, areas: { a: 1 }, labels: full });
  await item('v-labels-str', T, 'video_lesson', 'Nhãn sai kiểu', { ...L, areas: ['back'], labels: 'x' });
  await item('v-opt-only', T, 'video_lesson', 'Chỉ nhãn tùy chọn', { ...L, areas: ['back'], labels: { energy: 'low', intents: ['relax'] } });
  await item('c-course', T, 'course_group', 'Khóa', { summary: 'Fictional', lessonIds: [] });
  await item('r-read', T, 'reading_unit', 'Đọc', { summary: 'Fictional' });
  await item('u-full', U, 'video_lesson', 'Của U', { ...L, areas: ['back'], labels: full });
  await item('m-none', null, 'video_lesson', 'Bài MCY', { ...L, areas: ['back'] });
  // a newer version replaces the answer: the list reads the LATEST version only
  await db.query(`insert into private.mcy_content_versions(item_id,seq,content_hash,title,payload,status,created_by) values('v-none',2,$1,'Chưa nhãn v2',$2::jsonb,'draft',$3)`,
    [createHash('sha256').update('v-none-2').digest('hex'), JSON.stringify({ ...L, areas: ['back'], labels: full }), T]);
  await db.exec('set role service_role;');
  before0 = await snap();
});
after(async () => { await db?.close(); });

test('the staging body md5 is the guard constant (the PGlite chain and staging agree) and the file applies once', async () => {
  assert.equal(await fnMd5(), MD5_STAGING);
  await admin(() => db.exec(read(file)));
  assert.notEqual(await fnMd5(), MD5_STAGING);
  await assert.rejects(() => admin(() => db.exec(read(file))), e => e.code === '55000', 'a second apply is refused by the drift guard');
});

test('the answer per payload: complete, missing one by one, wrong shapes count as missing, non-video kinds answer null', async () => {
  const m = by(await list(O));
  const got = id => m[id].labels_missing;
  assert.deepEqual(got('v-full'), []);
  assert.deepEqual(got('v-floor-true'), [], 'floorContact true is a chosen value');
  assert.deepEqual(got('v-none'), [], 'latest version is read, not the first');
  assert.deepEqual(got('v-no-area'), ['areas']);
  assert.deepEqual(got('v-area-missing-key'), ['areas']);
  assert.deepEqual(got('v-pace-bad'), ['pace']);
  assert.deepEqual(got('v-floor-str'), ['floorContact']);
  assert.deepEqual(got('v-guid-null'), ['guidance']);
  assert.deepEqual(got('v-areas-obj'), ['areas']);
  assert.deepEqual(got('v-labels-str'), ['pace', 'floorContact', 'guidance']);
  assert.deepEqual(got('v-opt-only'), ['pace', 'floorContact', 'guidance']);
  assert.equal(got('c-course'), null);
  assert.equal(got('r-read'), null);
  assert.deepEqual(got('m-none'), ['pace', 'floorContact', 'guidance']);
});

test('the same rule as the Edge contract missingForChut, on every payload of the fixture', async () => {
  const { missingForChut } = await import('../supabase/functions/_shared/contentWorkspaceContract.ts');
  const m = by(await list(O));
  const rows = await admin(() => db.query(`select v.item_id, v.payload from private.mcy_content_versions v join private.mcy_content_items i on i.item_id = v.item_id
    where i.kind = 'video_lesson' and v.seq = (select max(seq) from private.mcy_content_versions where item_id = v.item_id)`).then(r => r.rows));
  assert.ok(rows.length >= 12);
  for (const r of rows) assert.deepEqual(m[r.item_id].labels_missing, missingForChut(r.payload), r.item_id);
});

test('who sees what is unchanged: the Owner all, a teacher only own rows, a learner or an unknown account is refused; no payload in the answer', async () => {
  const o = await list(O);
  assert.equal(o.role, 'owner');
  assert.equal(o.items.length, 15);
  const t = await list(T);
  assert.equal(t.role, 'teacher');
  assert.ok(t.items.every(i => i.author_kind === 'teacher'));
  assert.ok(!t.items.some(i => ['u-full', 'm-none'].includes(i.item_id)));
  const u = await list(U);
  assert.deepEqual(u.items.map(i => i.item_id), ['u-full']);
  for (const who of [A, id(99)]) await assert.rejects(() => list(who));
  for (const i of [...o.items, ...t.items]) assert.ok(!('payload' in i) && !/youtubeId|"summary"|"slow"|"more"/.test(JSON.stringify(i)), 'no payload or chosen label value in a list row');
  assert.deepEqual(Object.keys(by(o)['v-full']).sort(), ['approved_seq', 'author_kind', 'author_label', 'content_hash', 'item_id', 'kind', 'labels_missing', 'origin', 'review', 'seq', 'status', 'title', 'updated_at', 'versions']);
});

test('nothing else changed: counts, ACL (service_role only), security definer, empty search_path, no new function', async () => {
  const now = await snap();
  assert.deepEqual({ ...now, acl: null, cfg: null }, { ...before0, acl: null, cfg: null });
  assert.equal(now.cfg, 'search_path=""');
  const grants = await admin(() => db.query(`select r.rolname, has_function_privilege(r.oid, $1::regprocedure, 'execute') as x from pg_roles r where r.rolname in ('anon','authenticated','service_role') order by 1`, [fn]).then(x => x.rows));
  assert.deepEqual(grants.map(g => [g.rolname, g.x]), [['anon', false], ['authenticated', false], ['service_role', true]]);
  assert.equal(await admin(() => q(db, `select has_function_privilege('public', $1::regprocedure, 'execute') as v`, [fn])), false);
  assert.equal(await admin(() => q(db, `select prosecdef as v from pg_proc where oid = $1::regprocedure`, [fn])), true);
});

test('the drift guard refuses a changed function and a missing one, and changes nothing', async () => {
  const bare = await lc3Db();
  try {
    await bare.exec('reset role;');
    await bare.exec(`create or replace function public.mcy_content_list(p_actor_id uuid) returns jsonb language sql security definer set search_path = '' as $$ select '{}'::jsonb $$;`);
    await assert.rejects(() => bare.exec(read(file)), e => e.code === '55000' && /drift/.test(e.message));
    await bare.exec('drop function public.mcy_content_list(uuid);');
    await assert.rejects(() => bare.exec(read(file)), e => e.code === '55000' && /missing/.test(e.message));
  } finally { await bare.close(); }
});
