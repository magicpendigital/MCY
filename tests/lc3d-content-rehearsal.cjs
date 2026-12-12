// LC3d R3 rehearsal (plan plans/active/2026-12-12-lc3d-backend-r3.md; design approved by the Owner on 12/12/2026, Q1-Q7).
// Replays the staging chain the LC3 rehearsal replays, through 20261210163215 and its C1 fix 20261211040058 (both APPLIED on staging),
// then the two LC3d migrations (applied to staging 12/12/2026):
//   A 20261211190055_lc3d_owner_teacher_content_list.sql  (L1: the Owner's read-only list of one teacher's content)
//   B 20261211190157_lc3d_transfer_reading_units_and_byline_flag.sql  (L2: reading units to MCY; byline_mcy_teacher in the snapshot)
// and then (applied to staging 12/12/2026, plan plans/active/2026-12-12-lc3d-leaver-id-and-republish.md) on the same database with its data:
//   C 20261212122817_lc3d_content_list_leaver_id.sql  (the list also answers the leaving teacher's id, teacher_id, while the request is open)
// with fictional people (example.test). LIMIT: ONE PGlite connection; it proves the role matrix, the paging, the answers, the ACL and
// search_path, the drift guards and the flag, not concurrency, real Supabase Auth, the Edge or staging. Evidence only.
// Run: MCY_PGLITE_MODULE_PATH=<folder of @electric-sql/pglite> npm run test:lc3d-rehearsal
const { test, before, after } = require('node:test');
const { createHash } = require('node:crypto');
const { assert, one } = require('./support/pglite-chain.cjs');
const { lc3Db, read } = require('./support/lc3d-chain.cjs');

const fileA = '20261211190055_lc3d_owner_teacher_content_list.sql';
const fileB = '20261211190157_lc3d_transfer_reading_units_and_byline_flag.sql';
const fileC = '20261212122817_lc3d_content_list_leaver_id.sql';
const rollbackC = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'plans', 'backlog', '2026-12-12-lc3d-leaver-id-rollback.sql'), 'utf8');
// md5 of pg_get_functiondef of the list function: as applied by A (computed in PGlite, not read on staging) and after C.
const MD5_APPLIED = 'd73b9117e70cb138d023fdc05a946deb';
const MD5_C = 'a5188a1689c52e8fc22fabf9d6c94d3a';
const listFn = 'public.mcy_owner_teacher_deletion_content(uuid,uuid,text,integer)';
const transferFn = 'public.mcy_content_transfer_owner(uuid,text[],uuid)';
const snapshotFn = 'private.mcy_content_snapshot_build()';
const roles = ['public', 'anon', 'authenticated', 'service_role'];

const id = n => `c3d00000-0000-4000-8000-${String(n).padStart(12, '0')}`;
// Owner O, Owner O2 whose role expired, teachers T (requests deletion), U (other), W (many lessons, paging), E (role ended),
// K (teacher who is also an Owner), learner A, unconfirmed N, banned X, unknown Z.
const O = id(1), O2 = id(2), T = id(10), U = id(11), W = id(12), E = id(13), K = id(14), A = id(20), N = id(30), X = id(31), Z = id(99);
const CONFIRM = 'REQUEST_ACCOUNT_DELETION';

const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
let db, s0, sA, sB;
const admin = async f => { await db.exec('reset role;'); try { return await f(); } finally { await db.exec('set role service_role;'); } };
const list = (a, rid, cursor = null, limit = null) => q(db, 'select public.mcy_owner_teacher_deletion_content($1::uuid,$2::uuid,$3,$4::int) as v', [a, rid, cursor, limit]);
const submit = a => q(db, 'select public.mcy_teacher_deletion_request_submit($1::uuid,$2) as v', [a, CONFIRM]);
const refuseReq = (a, rid, code = 'other', rev = 1) => q(db, 'select public.mcy_owner_teacher_deletion_refuse($1::uuid,$2::uuid,$3,null,$4::int) as v', [a, rid, code, rev]);
const approveReq = (a, rid, code, rev = 1) => q(db, 'select public.mcy_owner_teacher_deletion_approve($1::uuid,$2::uuid,$3,false,$4::int) as v', [a, rid, code, rev]);
const executeReq = (a, rid) => q(db, 'select public.mcy_owner_teacher_deletion_execute($1::uuid,$2::uuid) as v', [a, rid]);
const fnMd5 = d => q(d, 'select md5(pg_get_functiondef($1::regprocedure)) as v', [listFn]);
const withdraw = (a, rid, rev = 1) => q(db, 'select public.mcy_teacher_deletion_request_withdraw($1::uuid,$2::uuid,$3::int) as v', [a, rid, rev]);
const transfer = (a, ids, to = null) => q(db, 'select public.mcy_content_transfer_owner($1::uuid,$2::text[],$3::uuid) as v', [a, ids, to]);
const toTeacher = (a, ids, to) => q(db, 'select public.mcy_content_transfer_to_teacher($1::uuid,$2::uuid,$3::text[]) as v', [a, to, ids]);
const snapshot = () => admin(() => q(db, 'select private.mcy_content_snapshot_build() as v'));
const flagOf = async itemId => { const it = (await snapshot()).items.find(x => x.item_id === itemId); assert.ok(it, `${itemId} in the snapshot`); return it.byline_mcy_teacher; };

const aclSnapshot = d => q(d, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'idx:' || n.nspname || '.' || c.relname, pg_get_indexdef(c.oid) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'private') and c.relkind = 'i'
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '') || '|' || md5(pg_get_functiondef(p.oid))
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.prokind = 'f'
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
  union all select 'trg:' || tgrelid::regclass::text || '.' || tgname, md5(pg_get_triggerdef(oid)) from pg_trigger where not tgisinternal
  union all select 'col:' || table_schema || '.' || table_name || '.' || column_name, data_type || '|' || is_nullable || '|' || coalesce(column_default, '')
    from information_schema.columns where table_schema in ('public', 'private')
  union all select 'con:' || conrelid::regclass::text || '.' || conname, pg_get_constraintdef(oid) from pg_constraint where connamespace in ('public'::regnamespace, 'private'::regnamespace)
) s`);
const diff = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => a[k] !== b[k]).sort();

// One item with `versions` versions (the last one is the latest); options: kind, title, visible (switch on the latest),
// approved (the latest approved before its switch, so learners see it), lessonIds (course payload), author kind 'mcy' when author null.
async function item(itemId, author, { kind = 'video_lesson', title = `Bài ${itemId}`, visible = false, approved = false, lessonIds, versions = 1, pending = false } = {}) {
  await db.query('insert into private.mcy_content_items(item_id,kind,author_kind,author_id,created_by) values($1,$2,$3,$4,$4)', [itemId, kind, author ? 'teacher' : 'mcy', author]);
  for (let seq = 1; seq <= versions; seq += 1) {
    const hash = createHash('sha256').update(`${itemId}:${seq}`).digest('hex');
    const payload = kind === 'course_group' ? { summary: 'Fictional summary', lessonIds: lessonIds ?? [] } : { summary: 'Fictional summary' };
    await db.query(`insert into private.mcy_content_versions(item_id,seq,content_hash,title,payload,status,created_by) values($1,$2,$3,$4,$5::jsonb,'submitted',$6)`,
      [itemId, seq, hash, seq === versions ? title : `${title} (cũ)`, JSON.stringify(payload), author]);
    const last = seq === versions;
    // Earlier versions were approved and shown; the latest one is approved/shown only when asked.
    if (!last || approved) {
      await db.query(`insert into private.mcy_content_review_states(candidate_id,content_version,title,scope,decision,updated_at) values($1,$2,$3,'practice_session','approved',now()-interval '1 hour')`, [itemId, hash, title]);
    } else if (pending) {
      await db.query(`insert into private.mcy_content_review_states(candidate_id,content_version,title,scope,decision,updated_at) values($1,$2,$3,'practice_session','pending',now()-interval '1 hour')`, [itemId, hash, title]);
    }
    if (!last || visible) await db.query('insert into private.mcy_content_visibility(item_id,content_hash,visible) values($1,$2,$3)', [itemId, hash, last ? visible : versions > 1]);
  }
}

before(async () => {
  db = await lc3Db();
  s0 = await aclSnapshot(db);
  await db.exec(read(fileA));
  sA = await aclSnapshot(db);
  await db.exec(read(fileB));
  sB = await aclSnapshot(db);
  for (const [u, n] of [[O, 'owner'], [O2, 'owner.expired'], [T, 'teacher.t'], [U, 'teacher.u'], [W, 'teacher.w'], [E, 'teacher.ended'], [K, 'teacher.owner'], [A, 'learner.a']]) {
    await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())', [u, `${n}.fictional@example.test`]);
  }
  await db.query(`insert into auth.users(id,email) values($1,'unconfirmed.fictional@example.test')`, [N]);
  await db.query(`insert into auth.users(id,email,email_confirmed_at,banned_until) values($1,'banned.fictional@example.test',now(),now()+interval '30 days')`, [X]);
  for (const u of [O, K]) await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture')`, [u]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason,starts_at,ends_at) values($1,'owner','global','Fictional fixture',now()-interval '3 days',now()-interval '1 day')`, [O2]);
  for (const u of [T, U, W, K, N, X]) await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'teacher','global','Fictional fixture')`, [u]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason,starts_at,ends_at) values($1,'teacher','global','Fictional fixture',now()-interval '3 days',now()-interval '1 day')`, [E]);
  for (const [u, name] of [[T, 'Fictional Teacher T'], [U, 'Fictional Teacher U'], [W, 'Fictional Teacher W'], [E, 'Fictional Teacher E'], [K, 'Fictional Teacher K'], [N, 'Fictional Teacher N'], [X, 'Fictional Teacher X']]) {
    await db.query('insert into public.teachers(user_id, public_name, active) values($1,$2,true)', [u, name]);
  }
  // T: one course (two own lessons, one of U, one of MCY), two lone lessons, two reading units, and one lesson moved before the request.
  await item('t-course', T, { kind: 'course_group', title: 'Khóa T', visible: true, approved: true, lessonIds: ['t-les-b', 'u-les', 't-les-a', 'm-les'] });
  await item('t-les-a', T, { title: 'Bài A của T', visible: true, approved: true });
  await item('t-les-b', T, { title: 'Bài B của T', versions: 2, pending: true });
  await item('t-solo-z', T, { title: 'Zen T', visible: true, approved: true });
  await item('t-solo-c', T, { title: 'Chậm T', versions: 3 });
  await item('t-read-1', T, { kind: 'reading_unit', title: 'Đọc 1 của T' });
  await item('t-read-2', T, { kind: 'reading_unit', title: 'Đọc 2 của T', visible: true, approved: true });
  await item('t-early', T, { title: 'Chuyển trước yêu cầu', visible: true, approved: true });
  await item('u-les', U, { title: 'Bài của U', visible: true, approved: true });
  await item('u-read', U, { kind: 'reading_unit', title: 'Đọc của U' });
  await item('m-les', null, { title: 'Bài MCY', visible: true, approved: true });
  await item('m-back', null, { title: 'MCY đi rồi về', visible: true, approved: true });
  await item('e-les', E, { title: 'Bài của E', visible: true, approved: true });
  await item('k-les', K, { title: 'Bài của K', visible: true, approved: true });
  await item('gone-les', T, { title: 'Bài của người đã xóa', visible: true, approved: true });
  await db.query(`update private.mcy_content_items set author_id = null where item_id = 'gone-les'`);
  for (let n = 1; n <= 23; n += 1) await item(`w-les-${String(n).padStart(2, '0')}`, W, { title: `W ${String(n).padStart(2, '0')}` });
  await db.exec('set role service_role;');
});
after(async () => { await db?.close(); });

test('catalog A: one new read-only Owner RPC (STABLE, definer, empty search_path, service_role only) and two helpers callable by nobody; nothing else changes', async () => {
  assert.deepEqual(diff(s0, sA), ['fn:private.mcy_lc3d_row(p_item text, p_teacher uuid)', 'fn:private.mcy_lc3d_top(p_teacher uuid)',
    'fn:public.mcy_owner_teacher_deletion_content(p_actor uuid, p_request_id uuid, p_cursor text, p_limit integer)']);
  for (const k of diff(s0, sA)) assert.equal(s0[k], undefined, `${k} is new, nothing existing changed`);
  await admin(async () => {
    for (const fn of [listFn, 'private.mcy_lc3d_top(uuid)', 'private.mcy_lc3d_row(text,uuid)']) {
      const p = await one(db, `select prosecdef, proconfig, provolatile, pg_get_userbyid(proowner) as owner from pg_proc where oid = $1::regprocedure`, [fn]);
      assert.deepEqual(p.proconfig, ['search_path=""'], fn);
      assert.equal(p.provolatile, 's', `${fn} is STABLE (no write possible)`);
      assert.equal(p.prosecdef, fn === listFn, `${fn} definer`);
      for (const role of roles) {
        const can = role === 'public'
          ? await q(db, "select coalesce(proacl::text, '') ~ '(^|[{,])=X' as v from pg_proc where oid = $1::regprocedure", [fn])
          : await q(db, "select has_function_privilege($1, $2, 'EXECUTE') as v", [role, fn]);
        assert.equal(can, fn === listFn && role === 'service_role', `${fn} execute ${role}`);
      }
    }
    const def = await q(db, 'select pg_get_functiondef($1::regprocedure) as v', [listFn]);
    assert.equal((def.match(/advisory|for update|for share|insert |update |delete /gi) || []).length, 0, 'no lock and no write in the read');
  });
});

test('catalog B: only the transfer and snapshot bodies change, one helper and one index are new; ACL, definer and search_path stay', async () => {
  assert.deepEqual(diff(sA, sB), ['fn:private.mcy_content_snapshot_build()', 'fn:private.mcy_content_teacher_ended(p_teacher uuid)',
    'fn:public.mcy_content_transfer_owner(p_actor_id uuid, p_item_ids text[], p_to_teacher_id uuid)', 'idx:private.mcy_content_events_item_transfer']);
  for (const k of ['fn:private.mcy_content_snapshot_build()', 'fn:public.mcy_content_transfer_owner(p_actor_id uuid, p_item_ids text[], p_to_teacher_id uuid)']) {
    const [acl0, def0, cfg0, md50] = sA[k].split('|');
    const [acl1, def1, cfg1, md51] = sB[k].split('|');
    assert.deepEqual([acl1, def1, cfg1], [acl0, def0, cfg0], `${k}: ACL, security definer, search_path unchanged`);
    assert.ok(read(fileB).includes(`is distinct from '${md50}' then`), `${k}: the drift md5 is the applied body`);
    assert.ok(read(fileB).includes(`= '${md51}'`), `${k}: the already-applied md5 is the new body`);
  }
  assert.equal(sB['fn:private.mcy_content_teacher_ended(p_teacher uuid)'].split('|')[0], '{postgres=X/postgres}', 'helper: owner only');
  await admin(async () => {
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal(await q(db, "select has_function_privilege($1, 'private.mcy_content_teacher_ended(uuid)', 'EXECUTE') as v", [role]), false, role);
      assert.equal(await q(db, "select has_function_privilege($1, $2, 'EXECUTE') as v", [role, transferFn]), role === 'service_role', `transfer ${role}`);
    }
    // The transfer text differs from the applied one in the kind check only: the locks and their order are the same text.
    const now = await q(db, 'select pg_get_functiondef($1::regprocedure) as v', [transferFn]);
    const applied = read('20261210163215_teacher_deletion_requests.sql');
    const lockLines = s => s.split('\n').filter(l => /advisory|for update|mcy_td_quota|require_owner/.test(l)).map(l => l.trim());
    const a = applied.indexOf('create function public.mcy_content_transfer_owner(');
    assert.deepEqual(lockLines(now), lockLines(applied.slice(a, applied.indexOf('end $$;', a))), 'same locks, same order');
  });
});

test('guards: A refuses without LC3 and on a second run; B refuses each drifted body, an existing helper, and a second run', async () => {
  const d = await lc3Db();
  try {
    await d.exec(read(fileA));
    await assert.rejects(d.exec(read(fileA)), e => e.code === '55000' && /already applied/.test(e.message));
    for (const fn of [transferFn, snapshotFn]) {
      const original = await q(d, 'select pg_get_functiondef($1::regprocedure) as v', [fn]);
      const changed = original.replace(/\$function\$\s*$/, '-- drifted\n$function$\n');
      assert.notEqual(changed, original);
      await d.exec(changed);
      await assert.rejects(d.exec(read(fileB)), e => e.code === '55000' && e.message === `lc3d l2: drift in ${fn.replace(/\(.*$/, '')}`, fn);
      await d.exec(original);
    }
    await d.exec('create function private.mcy_content_teacher_ended(p uuid) returns boolean language sql as $$ select false $$;');
    await assert.rejects(d.exec(read(fileB)), e => e.code === '55000' && /already exists/.test(e.message));
    await d.exec('drop function private.mcy_content_teacher_ended(uuid);');
    await d.exec(read(fileB));
    await assert.rejects(d.exec(read(fileB)), e => e.code === '55000' && /already applied/.test(e.message));
  } finally { await d.close(); }
  const bare = await lc3Db.bare();
  try {
    await assert.rejects(bare.exec(read(fileA)), e => e.code === '55000' && /prerequisites missing/.test(e.message));
    await assert.rejects(bare.exec(read(fileB)), e => e.code === '55000' && /is missing/.test(e.message));
  } finally { await bare.close(); }
});

let rid;
test('actors: only an active Owner reads; teacher, other teacher, learner, expired Owner, ended teacher, unconfirmed, banned, unknown and null are refused', async () => {
  // T moves one lesson to MCY BEFORE the request: it is not "transferred since the request".
  assert.equal((await transfer(O, ['t-early'], null)).moved, 1);
  rid = (await submit(T)).request.id;
  assert.equal((await list(O, rid)).ok, true);
  for (const who of [T, U, W, A, O2, E, N]) await refused(() => list(who, rid), '42501', 'owner_required');
  for (const who of [Z, null]) await refused(() => list(who, rid), '42501', 'actor_required');
  await refused(() => list(X, rid), '42501', 'account_blocked');
  assert.equal((await list(K, rid)).ok, true, 'K holds an active Owner role (and a teacher role): the Owner check decides');
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role};`);
    try { await refused(() => list(O, rid), '42501'); } finally { await db.exec('set role service_role;'); }
  }
  await refused(() => list(O, null), '22023', 'invalid_request');
  await refused(() => list(O, id(4242)), '22023', 'request_not_found');
  for (const limit of [0, 51, -1]) await refused(() => list(O, rid, null, limit), '22023', 'invalid_request');
  for (const cursor of ['', 'Bad Cursor', 'x'.repeat(81), "a' or 1=1"]) await refused(() => list(O, rid, cursor), '22023', 'invalid_request');
});

test('list: courses first with their own lessons in course order, then lone lessons, then reading units, by title; counts and states per row', async () => {
  const page = await list(O, rid);
  assert.deepEqual([page.open, page.next_cursor, page.request_id], [true, null, rid]);
  assert.deepEqual(page.rows.map(r => r.item_id), ['t-course', 't-solo-c', 't-solo-z', 't-read-1', 't-read-2']);
  const course = page.rows[0];
  assert.deepEqual(course.lessons.map(l => l.item_id), ['t-les-b', 't-les-a'], 'own lessons in course order');
  assert.equal(course.other_lessons, 2, 'U and MCY lessons are counted, not named');
  assert.deepEqual([course.kind, course.title, course.latest_seq, course.latest_decision, course.approved_seq, course.shown_seq, course.visible, course.learner_visible],
    ['course_group', 'Khóa T', 1, 'approved', 1, 1, true, true]);
  const b = course.lessons[0];
  assert.deepEqual([b.latest_seq, b.latest_status, b.latest_decision, b.approved_seq, b.shown_seq, b.learner_visible, b.lessons],
    [2, 'submitted', 'pending', 1, 1, true, undefined], 'version 2 waits for review while version 1 is shown');
  const c = page.rows[1];
  assert.deepEqual([c.title, c.latest_seq, c.latest_decision, c.approved_seq, c.shown_seq, c.visible], ['Chậm T', 3, null, 2, 2, true]);
  const r1 = page.rows[3];
  assert.deepEqual([r1.kind, r1.latest_decision, r1.approved_seq, r1.shown_seq, r1.visible, r1.learner_visible], ['reading_unit', null, null, null, false, false]);
  assert.deepEqual(page.summary, { courses: 1, lessons: 4, reading_units: 2, visible: 6, hidden: 1, pending_review: 3, transferred: 0 });
  assert.deepEqual(page.transferred, [], 't-early moved before the request');
});

test('privacy: no email, no account id, nothing of another teacher but a count; the read writes nothing', async () => {
  const before = await admin(() => q(db, `select (select count(*) from private.audit_events) || '/' || (select count(*) from private.mcy_content_events) || '/' || (select count(*) from private.mcy_teacher_deletion_requests) as v`));
  const page = await list(O, rid);
  const text = JSON.stringify(page);
  for (const bad of ['@', 'example.test', T, U, O, 'u-les', 'u-read', 'm-les', 'Fictional Teacher', 'author', 'email', 'created_by']) assert.ok(!text.includes(bad), `no ${bad}`);
  assert.deepEqual(text.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g), [rid], 'the only uuid is the request id');
  assert.deepEqual(await list(O, rid), page, 'a repeat answers the same');
  const after = await admin(() => q(db, `select (select count(*) from private.audit_events) || '/' || (select count(*) from private.mcy_content_events) || '/' || (select count(*) from private.mcy_teacher_deletion_requests) as v`));
  assert.equal(after, before, 'no audit, event or request row written');
});

test('paging: 20 by default, a stable cursor, at most 50, a moved, foreign or unknown cursor is the same conflict', async () => {
  const ridW = (await submit(W)).request.id;
  const p1 = await list(O, ridW);
  assert.equal(p1.rows.length, 20);
  assert.equal(p1.next_cursor, 'w-les-20');
  const p2 = await list(O, ridW, p1.next_cursor);
  assert.deepEqual(p2.rows.map(r => r.item_id), ['w-les-21', 'w-les-22', 'w-les-23']);
  assert.deepEqual([p2.next_cursor, p2.transferred], [null, []]);
  assert.deepEqual(p2.summary, p1.summary, 'the summary is the same on every page');
  const small = [];
  let cursor = null;
  do { const p = await list(O, ridW, cursor, 7); small.push(...p.rows.map(r => r.item_id)); cursor = p.next_cursor; } while (cursor);
  assert.deepEqual(small, [...p1.rows, ...p2.rows].map(r => r.item_id), 'pages of 7 give the same order');
  assert.equal((await list(O, ridW, null, 50)).rows.length, 23);
  for (const c of ['u-les', 't-solo-c', 'no-such-item', 't-les-a']) await refused(() => list(O, ridW, c), 'PT409', 'content_list_changed');
  // A lesson inside a course is not a top-level row of its teacher either.
  await refused(() => list(O, rid, 't-les-a'), 'PT409', 'content_list_changed');
  assert.equal((await list(O, rid, 't-solo-c', 1)).rows[0].item_id, 't-solo-z');
  await withdraw(W, ridW);
  const closed = await list(O, ridW);
  assert.deepEqual([closed.open, closed.rows, closed.transferred, closed.next_cursor, closed.summary.lessons], [false, [], [], null, 0], 'a closed request lists nothing');
});

test('L2 transfer: reading units go to MCY with lessons in one batch (all or nothing), never to another teacher; a repeat moves nothing', async () => {
  await refused(() => transfer(O, ['t-read-1', 't-solo-c'], U), '22023', 'content_kind_not_transferable');
  await refused(() => transfer(O, ['u-read'], T), '22023', 'content_kind_not_transferable');
  await refused(() => transfer(O, ['t-read-1', 'no-such'], null), '22023', 'content_item_not_found');
  assert.equal(await admin(() => q(db, `select author_kind as v from private.mcy_content_items where item_id = 't-read-1'`)), 'teacher', 'nothing moved by a refused batch');
  for (const who of [T, U, A, O2]) await refused(() => transfer(who, ['t-read-1'], null), '42501', 'owner_required');
  const moved = await transfer(O, ['t-read-1', 't-solo-c'], null);
  assert.deepEqual([moved.moved, moved.already_there, moved.item_ids], [2, 0, ['t-read-1', 't-solo-c']]);
  assert.deepEqual(await admin(() => q(db, `select jsonb_agg(author_kind || ':' || coalesce(author_id::text, '-') order by item_id) as v from private.mcy_content_items where item_id in ('t-read-1','t-solo-c')`)), ['mcy:-', 'mcy:-']);
  const again = await transfer(O, ['t-read-1', 't-solo-c'], null);
  assert.deepEqual([again.moved, again.already_there], [0, 2]);
  const ev = await admin(() => q(db, `select payload as v from private.mcy_content_events where item_id = 't-read-1' and kind = 'transfer'`));
  assert.deepEqual([ev.kind, ev.from, ev.to], ['reading_unit', { author_kind: 'teacher', author_id: T }, { author_kind: 'mcy', author_id: null }]);
  // The versions, hashes and review rows are untouched.
  assert.equal(await admin(() => q(db, `select count(*)::int as v from private.mcy_content_versions where item_id = 't-solo-c'`)), 3);
  // Q6: they are now listed as moved away since the request, newest first, without saying to whom beyond MCY/teacher.
  const page = await list(O, rid);
  assert.deepEqual(page.rows.map(r => r.item_id), ['t-course', 't-solo-z', 't-read-2']);
  assert.deepEqual(page.transferred.map(t => [t.item_id, t.kind, t.to]).sort(), [['t-read-1', 'reading_unit', 'mcy'], ['t-solo-c', 'video_lesson', 'mcy']]);
  assert.equal(page.transferred.find(t => t.item_id === 't-solo-c').title, 'Chậm T');
  assert.equal(page.summary.transferred, 2);
  const toU = await transfer(O, ['t-solo-z'], U);
  assert.equal(toU.moved, 1);
  const p2 = await list(O, rid);
  assert.deepEqual(p2.transferred.find(t => t.item_id === 't-solo-z'), { item_id: 't-solo-z', kind: 'video_lesson', title: 'Zen T', to: 'teacher', at: p2.transferred.find(t => t.item_id === 't-solo-z').at });
  assert.ok(!JSON.stringify(p2).includes(U), 'the other teacher is not named');
  assert.deepEqual((await list(O, rid, 't-course')).transferred, [], 'only the first page carries the moved list');
});

test('L2 flag: "Giảng viên MCY" only for teacher -> MCY moves and for deleted or ended teachers; MCY-authored and active teachers unchanged', async () => {
  assert.equal(await flagOf('m-les'), false, 'MCY authored, never a teacher item');
  assert.equal(await flagOf('t-early'), true, 'moved teacher -> MCY');
  assert.equal(await flagOf('t-solo-c'), true, 'moved teacher -> MCY in the reading-unit batch');
  assert.equal(await flagOf('gone-les'), true, 'deleted teacher (author null)');
  assert.equal(await flagOf('e-les'), true, 'teacher whose role ended');
  assert.equal(await flagOf('u-les'), false, 'active teacher');
  assert.equal(await flagOf('k-les'), false, 'active teacher who is also an Owner');
  assert.equal(await flagOf('t-solo-z'), false, 'moved to another active teacher');
  // MCY -> teacher U -> back to MCY: the latest move came from a teacher, so it carries the flag (a reviewer question in the plan).
  await toTeacher(O, ['m-back'], U);
  assert.equal(await flagOf('m-back'), false, 'now an active teacher item');
  await transfer(O, ['m-back'], null);
  assert.equal(await flagOf('m-back'), true);
  // An inactive teachers row also reads as ended; reactivating restores the plain teacher byline.
  await admin(() => db.query('update public.teachers set active = false where user_id = $1', [U]));
  assert.equal(await flagOf('u-les'), true);
  await admin(() => db.query('update public.teachers set active = true where user_id = $1', [U]));
  assert.equal(await flagOf('u-les'), false);
  // Every item of the snapshot carries the boolean; nothing else in it changed shape.
  const snap = await snapshot();
  for (const it of snap.items) assert.equal(typeof it.byline_mcy_teacher, 'boolean', it.item_id);
  assert.deepEqual(Object.keys(snap.items[0]).sort(), ['author_kind', 'author_label', 'author_ref', 'byline_mcy_teacher', 'content_hash', 'item_id', 'kind', 'origin', 'payload', 'seq', 'title']);
});

// ---- C (applied to staging 12/12/2026): teacher_id in the list answer, on the database the tests above left behind (rid of T is open, W's withdrawn).
let ridU;
test('catalog C: only the list body changes (md5 applied -> new); signature, STABLE, definer, empty search_path, ACL and the helpers stay', async () => {
  const before = await admin(() => aclSnapshot(db));
  assert.equal(await admin(() => fnMd5(db)), MD5_APPLIED, 'the pinned md5 is the body A installs');
  await admin(() => db.exec(read(fileC)));
  const afterC = await admin(() => aclSnapshot(db));
  const key = 'fn:public.mcy_owner_teacher_deletion_content(p_actor uuid, p_request_id uuid, p_cursor text, p_limit integer)';
  assert.deepEqual(diff(before, afterC), [key], 'nothing else changed: no other function, table, grant, policy or index');
  const [acl0, def0, cfg0, md50] = before[key].split('|');
  const [acl1, def1, cfg1, md51] = afterC[key].split('|');
  assert.deepEqual([acl1, def1, cfg1], [acl0, def0, cfg0], 'ACL, security definer, search_path unchanged');
  assert.deepEqual([md50, md51], [MD5_APPLIED, MD5_C]);
  assert.ok(read(fileC).includes(`is distinct from '${MD5_APPLIED}' then`) && read(fileC).includes(`= '${MD5_C}' then`), 'the guard pins both md5');
  await admin(async () => {
    assert.equal(await q(db, "select count(*)::int as v from pg_proc where proname = 'mcy_owner_teacher_deletion_content'"), 1, 'one function, the old signature');
    const p = await one(db, 'select prosecdef, proconfig, provolatile, pg_get_function_result(oid) as res from pg_proc where oid = $1::regprocedure', [listFn]);
    assert.deepEqual([p.prosecdef, p.proconfig, p.provolatile, p.res], [true, ['search_path=""'], 's', 'jsonb']);
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal(await q(db, "select has_function_privilege($1, $2, 'EXECUTE') as v", [role, listFn]), role === 'service_role', role);
    }
    assert.equal(await q(db, "select coalesce(proacl::text, '') ~ '(^|[{,])=X' as v from pg_proc where oid = $1::regprocedure", [listFn]), false, 'PUBLIC cannot execute');
    const def = await q(db, 'select pg_get_functiondef($1::regprocedure) as v', [listFn]);
    assert.equal((def.match(/advisory|for update|for share|insert |update |delete /gi) || []).length, 0, 'no lock and no write in the read');
    assert.equal(def.indexOf('perform private.mcy_live_require_owner(p_actor);') < def.indexOf('from private.mcy_teacher_deletion_requests'), true, 'Owner re-check first');
  });
});

test('C values: teacher_id is the leaving teacher while submitted or executing, null once withdrawn, refused or done; the rest is unchanged', async () => {
  const open = await list(O, rid);
  assert.deepEqual([open.open, open.teacher_id], [true, T], 'submitted: the teacher of the request');
  assert.deepEqual(new Set(JSON.stringify(open).match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g)), new Set([rid, T]), 'only the request id and that teacher id');
  for (const bad of ['@', 'example.test', U, O, 'Fictional Teacher', 'email']) assert.ok(!JSON.stringify(open).includes(bad), `no ${bad}`);
  // The page minus the new key is what A answered: same rows, cursor, moved list, counts.
  const { teacher_id: _t, ...rest } = open;
  assert.deepEqual(Object.keys(rest).sort(), ['next_cursor', 'ok', 'open', 'request_id', 'rows', 'summary', 'transferred']);
  assert.equal((await list(O, rid, 't-course', 1)).teacher_id, T, 'every page carries it');
  // Withdrawn (W): the row still holds teacher_id, the answer does not.
  const wReq = await admin(() => q(db, "select id as v from private.mcy_teacher_deletion_requests where teacher_id = $1 and status = 'withdrawn'", [W]));
  assert.deepEqual([(await list(O, wReq)).open, (await list(O, wReq)).teacher_id], [false, null], 'withdrawn: null');
  // Refused (U).
  ridU = (await submit(U)).request.id;
  assert.equal((await list(O, ridU)).teacher_id, U);
  await refuseReq(O, ridU);
  const refusedPage = await list(O, ridU);
  assert.deepEqual([refusedPage.open, refusedPage.teacher_id, refusedPage.rows], [false, null, []], 'refused: null');
});

test('C actors: only an active Owner reads the id; teacher, the leaving teacher, other teacher, learner, expired Owner, anon and authenticated are refused; no write', async () => {
  const counts = () => admin(() => q(db, `select (select count(*) from private.audit_events) || '/' || (select count(*) from private.mcy_content_events) || '/' || (select count(*) from private.mcy_teacher_deletion_requests) || '/' || (select count(*) from private.mcy_content_items where author_kind = 'teacher') as v`));
  const before = await counts();
  for (const who of [T, U, W, A, O2, E, N]) await refused(() => list(who, rid), '42501', 'owner_required');
  for (const who of [Z, null]) await refused(() => list(who, rid), '42501', 'actor_required');
  await refused(() => list(X, rid), '42501', 'account_blocked');
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role};`);
    try { await refused(() => list(O, rid), '42501'); } finally { await db.exec('set role service_role;'); }
  }
  assert.equal((await list(K, rid)).teacher_id, T);
  assert.equal(await counts(), before, 'the read writes nothing');
});

test('C executing then done: the id stays while executing and is null after execute (the request row no longer holds it)', async () => {
  const code = await admin(() => q(db, 'select request_code as v from private.mcy_teacher_deletion_requests where id = $1', [rid]));
  const ap = await approveReq(O, rid, code);
  assert.equal(ap.request.status, 'executing');
  const running = await list(O, rid);
  assert.deepEqual([running.open, running.teacher_id], [true, T], 'executing: still the teacher');
  const done = await executeReq(O, rid);
  assert.deepEqual([done.ok, done.request.status], [true, 'done']);
  const after = await list(O, rid);
  assert.deepEqual([after.open, after.teacher_id, after.rows, after.transferred], [false, null, [], []], 'done: null');
  assert.equal(await admin(() => q(db, 'select teacher_id as v from private.mcy_teacher_deletion_requests where id = $1', [rid])), null);
});

test('guards C: refuses without the function, a drifted body and a second run; the rollback restores the applied md5 and C applies again', async () => {
  const d = await lc3Db();
  try {
    await assert.rejects(d.exec(read(fileC)), e => e.code === '55000' && /is missing/.test(e.message));
    await d.exec(read(fileA));
    await d.exec(read(fileB));
    const original = await q(d, 'select pg_get_functiondef($1::regprocedure) as v', [listFn]);
    const changed = original.replace(/\$function\$\s*$/, '-- drifted\n$function$\n');
    assert.notEqual(changed, original);
    await d.exec(changed);
    await assert.rejects(d.exec(read(fileC)), e => e.code === '55000' && e.message === 'lc3d c: drift in public.mcy_owner_teacher_deletion_content');
    await d.exec(original);
    assert.equal(await fnMd5(d), MD5_APPLIED);
    await assert.rejects(d.exec(rollbackC), e => e.code === '55000' && /rollback/.test(e.message), 'the rollback runs only over the C body');
    assert.equal(await fnMd5(d), MD5_APPLIED, 'a refused rollback changes nothing');
    await d.exec(read(fileC));
    assert.equal(await fnMd5(d), MD5_C);
    await assert.rejects(d.exec(read(fileC)), e => e.code === '55000' && /already applied/.test(e.message));
    await d.exec(rollbackC);
    assert.equal(await fnMd5(d), MD5_APPLIED, 'the rollback file is the applied body');
    await assert.rejects(d.exec(rollbackC), e => e.code === '55000', 'a second rollback is refused');
    assert.equal(await q(d, "select has_function_privilege('service_role', $1, 'EXECUTE') and not has_function_privilege('authenticated', $1, 'EXECUTE') as v", [listFn]), true, 'rollback keeps the ACL');
    await d.exec(read(fileC));
    assert.equal(await fnMd5(d), MD5_C);
  } finally { await d.close(); }
});
