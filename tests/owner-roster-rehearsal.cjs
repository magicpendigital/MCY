// Replays the migration chain applied on mcy-staging (through 20261128053426, content shares) and then
// 20261128190142_owner_teacher_roster.sql LAST, with fictional platform scaffolding. W2 (Owner 28/11, Q5): the Owner's "Giảng viên" tab
// reads the teachers (masked email, role and profile state, own content counts) and pending invitations (no address). Read-only.
// Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const { assert, read, one, newDb } = require('./support/pglite-chain.cjs');

const later = ['20261023171210_delete_my_account.sql', '20261102173348_reading_publication.sql', '20261102173513_add_glute_body_region.sql',
  '20261108111116_content_foundation.sql', '20261108162119_content_display.sql', '20261109022545_content_publication.sql',
  '20261110175347_content_snapshot_screens.sql', '20261127031613_teacher_control_plane_rpcs.sql', '20261127072022_teacher_invite_account_kind.sql',
  '20261128030007_teacher_course_groups.sql', '20261128043923_teacher_content_tracking.sql', '20261128053426_content_review_shares.sql'];
const candidate = '20261128190142_owner_teacher_roster.sql'; // applied on mcy-staging 29/11 as remote version 20261128190142

const id = n => `58000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const O = id(1), T = id(2), E = id(3), L = id(4), P = id(5);
const lesson = { youtubeId: 'AAAAAAAAAAA', summary: 'Fictional lesson summary', durationLabel: '0:43', orientation: 'portrait', areas: ['back'] };
const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const roster = (db, actor) => q(db, 'select public.mcy_owner_teacher_roster($1::uuid) as v', [actor]);
const save = (db, actor, item, kind, title, payload, seq) => q(db, 'select public.mcy_content_save_version($1::uuid,$2,$3,$4,$5::jsonb,$6::int) as v', [actor, item, kind, title, JSON.stringify(payload), seq]);
const submit = (db, actor, item, seq) => q(db, 'select public.mcy_content_submit($1::uuid,$2,$3::int) as v', [actor, item, seq]);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message));
const asAdmin = async (db, fn) => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };

const aclSnapshot = db => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname <> 'mcy_owner_teacher_roster'
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
) s`);

async function fixture() {
  const db = await newDb();
  for (const f of later) await db.exec(read(f));
  await db.exec('alter default privileges in schema public grant all on functions to anon, authenticated, service_role;');
  const before = await aclSnapshot(db);
  await db.exec(read(candidate));
  const after = await aclSnapshot(db);
  await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'owner.fictional@example.test',now()),($2,'teacher.fictional@example.test',now()),
    ($3,'ended.fictional@example.test',now()),($4,'learner.fictional@example.test',now()),($5,'pending.fictional@example.test',null)`, [O, T, E, L, P]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture'),($2,'teacher','global','Fictional fixture')`, [O, T]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason,starts_at,ends_at) values($1,'teacher','global','Fictional fixture',now()-interval '3 days',now()-interval '1 day')`, [E]);
  await db.query(`insert into public.teachers(user_id,public_name,active) values($1,'Fictional teacher T',true),($2,'Fictional teacher E',false)`, [T, E]);
  await db.query(`insert into private.workspace_invites(email_hash,role,scope_type,token_hash,invited_by,expires_at,delivery_state)
    values(repeat('a',64),'teacher','global','fictional-token-1',$1,now()+interval '2 days','sent'),(repeat('b',64),'teacher','global','fictional-token-2',$1,now()-interval '1 day','uncertain')`, [O]);
  await db.exec('set role service_role;');
  return { db, before, after };
}

test('the candidate adds one service-only definer function and changes nothing else', async () => {
  const { db, before, after } = await fixture();
  try {
    assert.deepEqual(after, before);
    await db.exec('reset role;');
    const fn = await one(db, `select p.prosecdef as definer, array_to_string(p.proconfig, ',') as config, p.proacl::text as acl,
      has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as auth,
      has_function_privilege('service_role', p.oid, 'execute') as service
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'mcy_owner_teacher_roster'`);
    assert.deepEqual([fn.definer, fn.config, fn.anon, fn.auth, fn.service], [true, 'search_path=""', false, false, true]);
    assert.equal(/(^|[{,])=X\//.test(fn.acl), false, 'PUBLIC has no EXECUTE');
    await db.exec('set role authenticated;');
    await refused(() => roster(db, O), '42501');
  } finally { await db.close(); }
});

test('the Owner reads teachers with masked emails, role state and own counts, and pending invitations without any address', async () => {
  const { db } = await fixture();
  try {
    const a = await save(db, T, null, 'video_lesson', 'Lesson A of T', lesson, 0);
    await submit(db, T, a.item_id, a.seq);
    await save(db, T, null, 'video_lesson', 'Lesson B of T', lesson, 0);
    await save(db, T, null, 'course_group', 'Course of T', { summary: 'Fictional course', lessonIds: [a.item_id] }, 0);
    const r = await roster(db, O);
    assert.deepEqual(r.teachers.map(t => [t.label, t.email_masked, t.verified, t.profile_active, t.role_active, t.lessons, t.courses, t.waiting]), [
      ['Fictional teacher E', 'e***@example.test', true, false, false, 0, 0, 0],
      ['Fictional teacher T', 't***@example.test', true, true, true, 2, 1, 1],
    ]);
    assert.ok(r.teachers.every(t => typeof t.since === 'string'));
    const text = JSON.stringify(r);
    for (const leaked of ['teacher.fictional', 'ended.fictional', 'owner.fictional', 'learner.fictional', 'aaaa', 'fictional-token']) assert.equal(text.includes(leaked), false, leaked);
    assert.deepEqual(r.invites.map(i => [i.expired, i.delivery_state]), [[false, 'sent'], [true, 'uncertain']]);
    assert.deepEqual(Object.keys(r.invites[0]).sort(), ['created_at', 'delivery_state', 'expired', 'expires_at']);
  } finally { await db.close(); }
});

test('teachers, learners, unverified and unknown users are refused; an ended Owner role is refused', async () => {
  const { db } = await fixture();
  try {
    for (const actor of [T, E, L, P, id(99), null]) await refused(() => roster(db, actor), '42501');
    await asAdmin(db, () => db.query(`update private.role_assignments set ends_at = now() - interval '1 minute', starts_at = now() - interval '1 day' where user_id = $1`, [O]));
    await refused(() => roster(db, O), '42501');
  } finally { await db.close(); }
});
