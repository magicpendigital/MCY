// Replays the migration chain applied on mcy-staging (through 20261203141401_entitlements_and_cohorts.sql and the first AI file
// 20261205110955) and then the LOCAL DRAFT 20261208172747_early_access_programs.sql LAST, with fictional platform scaffolding and
// fictional people (example.test). Plan: plans/active/2026-12-08-early-access-backend-1a.md (R3), steps E1 + E2 of
// plans/active/2026-12-06-early-access-and-feedback.md (Owner decisions 8/12).
// LIMIT: this is ONE PGlite connection. It proves the allocation arithmetic under the programme row lock, the codes, the order of
// promotion and the privileges, NOT concurrent behaviour: two learners racing for the last seat on separate connections must be
// tried on staging (two parallel requests, with the Owner's leave). Supplements, and is not, live Supabase evidence.
// The last two tests apply the LOCAL DRAFT 20261210000100_early_access_leaver_contact_hidden.sql on top (leaver name/email hidden).
// Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH); not in run-suite for that reason.
// Run: MCY_PGLITE_MODULE_PATH=<folder of @electric-sql/pglite> npm run test:early-access-rehearsal
const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const { assert, read, one, newDb, identity, aiChainFirst, stagingConsentAcl } = require('./support/pglite-chain.cjs');

const later = ['20261023171210_delete_my_account.sql', '20261102173348_reading_publication.sql', '20261102173513_add_glute_body_region.sql',
  '20261108111116_content_foundation.sql', '20261108162119_content_display.sql', '20261109022545_content_publication.sql',
  '20261110175347_content_snapshot_screens.sql', '20261127031613_teacher_control_plane_rpcs.sql', '20261127072022_teacher_invite_account_kind.sql',
  '20261128030007_teacher_course_groups.sql', '20261128043923_teacher_content_tracking.sql', '20261128053426_content_review_shares.sql',
  '20261128190142_owner_teacher_roster.sql', '20261129152639_transfer_content_to_teacher.sql', '20261129153526_teacher_profiles.sql',
  '20261129153729_transfer_reading_units.sql', '20261129161719_teacher_certificates.sql', '20261130015023_teacher_course_guidance.sql',
  '20261130021317_teacher_reading_units.sql', '20261130030511_invite_open_count.sql', '20261130030555_practice_entries.sql',
  '20261130030610_wellbeing_consent_0_2.sql', '20261130065700_course_expert_review.sql', '20261130140259_teacher_public_pages.sql',
  '20261130161223_teacher_portraits.sql', '20261130173337_account_sync.sql', '20261201025248_content_review_limit_50.sql',
  '20261201044104_saved_lessons_by_account.sql', '20261201095044_teacher_profile_save_send.sql', '20261202163418_teacher_certificates_public.sql',
  '20261203062431_teacher_consent_versions_1203.sql', '20261203141401_entitlements_and_cohorts.sql'];
// The other local drafts (not applied anywhere); the candidate must apply with or without them before it.
const localDrafts = ['20261205111355_ai_providers_and_budget.sql', '20261205111434_ai_free_tier_test_consent.sql',
  '20261205111538_ai_layer2_catalog.sql', '20261205111626_ai_free_text_consent.sql'];
const candidate = '20261208172747_early_access_programs.sql';
const CONSENT = 'dts-1';

const id = n => `e1000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
// Owner, teacher, learners L1..L8, unconfirmed, banned, deleted, an Owner role that ended / was revoked / has not started, unknown.
const O = id(1), T = id(2), L = [3, 4, 5, 6, 7, 8, 9, 10].map(id), N = id(11), B = id(12), D = id(13), E = id(14), R = id(15), F = id(16), Z = id(99);
const newPublic = ['mcy_program_create', 'mcy_program_update', 'mcy_program_add_capacity', 'mcy_program_close', 'mcy_program_reopen',
  'mcy_program_owner_list', 'mcy_program_owner_get', 'mcy_program_remove_member', 'mcy_program_drop_from_waitlist',
  'mcy_program_admit_from_waitlist', 'mcy_program_status', 'mcy_program_join', 'mcy_program_leave', 'mcy_program_set_contact',
  'mcy_program_feature_member'];
const services = ['public.mcy_program_create(uuid,text,text,text,integer,timestamp with time zone,timestamp with time zone,text,text)',
  'public.mcy_program_update(uuid,uuid,integer,text,timestamp with time zone,timestamp with time zone,text,text)',
  'public.mcy_program_add_capacity(uuid,uuid,integer,integer)', 'public.mcy_program_close(uuid,uuid,integer)',
  'public.mcy_program_reopen(uuid,uuid,integer)', 'public.mcy_program_owner_list(uuid)', 'public.mcy_program_owner_get(uuid,uuid,integer)',
  'public.mcy_program_remove_member(uuid,uuid,text,boolean)', 'public.mcy_program_drop_from_waitlist(uuid,uuid)',
  'public.mcy_program_admit_from_waitlist(uuid,uuid,integer)', 'public.mcy_program_status(uuid)',
  'public.mcy_program_join(uuid,uuid,text,boolean,uuid)', 'public.mcy_program_leave(uuid,uuid,text)',
  'public.mcy_program_set_contact(uuid,uuid,boolean)', 'public.mcy_program_feature_member(uuid,text)'];
const newPrivate = ['mcy_program_no_truncate', 'mcy_program_audit_guard', 'mcy_program_state', 'mcy_program_count', 'mcy_program_position',
  'mcy_program_audit_write', 'mcy_program_fields', 'mcy_program_json', 'mcy_program_member_json', 'mcy_program_lock', 'mcy_program_promote',
  'mcy_program_member_deleted', 'mcy_program_settle', 'mcy_program_purge', 'mcy_program_check_window', 'mcy_program_check_text'];
// The one definer helper: the account-deletion trigger runs as the role deleting the account (precedent 20261129161719).
const definerHelpers = ['private.mcy_program_member_deleted()'];
const newTables = ['mcy_programs', 'mcy_program_members', 'mcy_program_audit'];

const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
const asAdmin = async (db, fn) => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };
const hours = h => new Date(Date.now() + h * 3600e3).toISOString();

// RPC wrappers (Edge makes the same calls with the actor taken from the verified JWT).
const create = (db, a, o = {}) => q(db, 'select public.mcy_program_create($1::uuid,$2,$3,$4,$5::int,$6::timestamptz,$7::timestamptz,$8,$9) as v',
  [a, o.key ?? `wave-${randomUUID().slice(0, 8)}`, o.title ?? 'Đợt thử nghiệm', o.feature ?? 'chut_assistant', o.capacity ?? 2,
    o.opens ?? hours(-1), o.closes ?? hours(24 * 30), o.status ?? 'open', o.consent ?? CONSENT]);
const update = (db, a, p, o = {}) => q(db, 'select public.mcy_program_update($1::uuid,$2::uuid,$3::int,$4,$5::timestamptz,$6::timestamptz,$7,$8) as v',
  [a, p.id, o.revision ?? p.revision, o.title ?? p.title, o.opens ?? p.opens_at, o.closes ?? p.closes_at, o.status ?? p.status, o.consent ?? p.consent_text_version]);
const addCapacity = (db, a, p, delta, revision = p.revision) => q(db, 'select public.mcy_program_add_capacity($1::uuid,$2::uuid,$3::int,$4::int) as v', [a, p.id, revision, delta]);
const close = (db, a, p, revision = p.revision) => q(db, 'select public.mcy_program_close($1::uuid,$2::uuid,$3::int) as v', [a, p.id, revision]);
const reopen = (db, a, p, revision = p.revision) => q(db, 'select public.mcy_program_reopen($1::uuid,$2::uuid,$3::int) as v', [a, p.id, revision]);
const list = (db, a) => q(db, 'select public.mcy_program_owner_list($1::uuid) as v', [a]);
const get = (db, a, p, limit = 50) => q(db, 'select public.mcy_program_owner_get($1::uuid,$2::uuid,$3::int) as v', [a, p.id, limit]);
const remove = (db, a, member, reason, block) => q(db, 'select public.mcy_program_remove_member($1::uuid,$2::uuid,$3,$4::boolean) as v', [a, member, reason, block]);
const drop = (db, a, member) => q(db, 'select public.mcy_program_drop_from_waitlist($1::uuid,$2::uuid) as v', [a, member]);
const admit = (db, a, p, revision = p.revision) => q(db, 'select public.mcy_program_admit_from_waitlist($1::uuid,$2::uuid,$3::int) as v', [a, p.id, revision]);
const status = (db, a) => q(db, 'select public.mcy_program_status($1::uuid) as v', [a]);
const join = (db, a, p, o = {}) => q(db, 'select public.mcy_program_join($1::uuid,$2::uuid,$3,$4::boolean,$5::uuid) as v',
  [a, p.id, o.consent ?? CONSENT, o.contact ?? false, o.request ?? randomUUID()]);
const leave = (db, a, p, from) => q(db, 'select public.mcy_program_leave($1::uuid,$2::uuid,$3) as v', [a, p.id, from]);
const setContact = (db, a, p, allow) => q(db, 'select public.mcy_program_set_contact($1::uuid,$2::uuid,$3::boolean) as v', [a, p.id, allow]);
const member = (db, a, feature = 'chut_assistant') => q(db, 'select public.mcy_program_feature_member($1::uuid,$2) as v', [a, feature]);
const rows = (db, p) => asAdmin(db, () => db.query(`select user_id, status, admit_source, removed_reason, blocked_reenroll from private.mcy_program_members
  where program_id = $1 order by joined_at, id`, [p.id]).then(r => r.rows));
const statusOf = async (db, p, u) => (await rows(db, p)).find(r => r.user_id === u)?.status;
const memberId = (db, p, u) => asAdmin(db, () => q(db, 'select id as v from private.mcy_program_members where program_id = $1 and user_id = $2', [p.id, u]));
const audit = (db, p) => asAdmin(db, () => db.query(`select action, actor_kind, actor_id, subject_user_id, member_id, before, after from private.mcy_program_audit
  where program_id = $1 order by created_at, id`, [p.id]).then(r => r.rows));
// Test-only clock moves: programmes carry no row guard, so an admin update moves its dates.
const setDates = (db, p, opens, closes) => asAdmin(db, () => db.query('update private.mcy_programs set opens_at = $2, closes_at = $3 where id = $1', [p.id, opens, closes]));

const aclSnapshot = db => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '') || '|' || md5(pg_get_functiondef(p.oid))
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.prokind = 'f'
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
) s`);
const isNew = k => { const m = /^(?:rel|fn):(?:public|private)\.([a-z0-9_]+)/.exec(k); return !!m && [...newPublic, ...newPrivate, ...newTables].includes(m[1]); };
const strip = snap => Object.fromEntries(Object.entries(snap).filter(([k]) => !isNew(k) && !/^rel:private\.mcy_program_/.test(k)));

async function chainDb({ drafts = false } = {}) {
  const db = await newDb();
  for (const f of later) await db.exec(read(f));
  await db.exec('alter default privileges in schema public grant all on functions to anon, authenticated, service_role;');
  await db.exec('alter default privileges in schema private grant all on functions to anon, authenticated, service_role;');
  await stagingConsentAcl(db);
  await db.exec(read(aiChainFirst));
  if (drafts) for (const f of localDrafts) await db.exec(read(f));
  return db;
}
async function fixture(options) {
  const db = await chainDb(options);
  const before = await aclSnapshot(db);
  await db.exec(read(candidate));
  const after = await aclSnapshot(db);
  const confirmed = [[O, 'owner'], [T, 'teacher'], [E, 'ended'], [R, 'revoked'], [F, 'future'], ...L.map((u, i) => [u, `learner${i + 1}`])];
  for (const [u, n] of confirmed) await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())`, [u, `${n}.fictional@example.test`]);
  await db.query(`insert into auth.users(id,email) values($1,'unconfirmed.fictional@example.test')`, [N]);
  await db.query(`insert into auth.users(id,email,email_confirmed_at,banned_until) values($1,'banned.fictional@example.test',now(),now()+interval '30 days')`, [B]);
  await db.query(`insert into auth.users(id,email,email_confirmed_at,deleted_at) values($1,'deleted.fictional@example.test',now(),now())`, [D]);
  for (const u of [O, B, D]) await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture')`, [u]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'teacher','global','Fictional fixture')`, [T]);
  await db.query(`insert into public.teachers(user_id, public_name, active) values($1,'Fictional teacher',true)`, [T]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason,starts_at,ends_at) values($1,'owner','global','Fictional fixture',now()-interval '3 days',now()-interval '1 day')`, [E]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason,status,revoked_at) values($1,'owner','global','Fictional fixture','revoked',now())`, [R]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason,starts_at) values($1,'owner','global','Fictional fixture',now()+interval '1 day')`, [F]);
  for (const [i, u] of L.entries()) await db.query(`insert into public.profiles(user_id, display_name) values($1,$2)`, [u, `Học viên ${i + 1}`]);
  await db.exec('set role service_role;');
  return { db, before, after };
}

test('the draft adds three locked tables and fifteen service-only definer RPCs and changes nothing else', async () => {
  const { db, before, after } = await fixture();
  try {
    assert.deepEqual(strip(after), strip(before), 'existing tables, functions (body md5) and policies keep their ACL, definer flag and search_path');
    await db.exec('reset role;');
    const owner = (await one(db, `select pg_get_userbyid(relowner) as v from pg_class where oid = 'private.role_assignments'::regclass`)).v;
    for (const t of newTables) {
      const r = await one(db, `select c.relrowsecurity as rls, pg_get_userbyid(c.relowner) as owner from pg_class c where c.oid = $1::regclass`, [`private.${t}`]);
      assert.deepEqual([r.rls, r.owner], [true, owner], `${t} RLS and owner`);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        for (const p of ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) {
          assert.equal((await one(db, 'select has_table_privilege($1,$2,$3) as v', [role, `private.${t}`, p])).v, false, `${t} ${role} ${p}`);
        }
        for (const p of ['SELECT', 'INSERT', 'UPDATE', 'REFERENCES']) {
          assert.equal((await one(db, 'select has_any_column_privilege($1,$2,$3) as v', [role, `private.${t}`, p])).v, false, `${t} ${role} column ${p}`);
        }
      }
      assert.equal((await one(db, `select exists(select 1 from pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a where c.oid = $1::regclass and a.grantee = 0) as v`, [`private.${t}`])).v, false, `${t} PUBLIC`);
    }
    assert.equal((await one(db, `select count(*)::int as v from pg_policies where schemaname = 'private' and tablename = any($1)`, [newTables])).v, 0, 'no policy: RLS denies all');
    assert.equal((await one(db, `select count(*)::int as v from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = any($1)`, [newPublic])).v,
      services.length, 'one signature per new RPC');
    for (const fn of services) {
      const f = await one(db, `select p.prosecdef as d, array_to_string(p.proconfig,',') as c, pg_get_userbyid(p.proowner) as o from pg_proc p where p.oid = $1::regprocedure`, [fn]);
      assert.deepEqual([f.d, f.c, f.o], [true, 'search_path=""', owner], fn);
      for (const [role, want] of [['public', false], ['anon', false], ['authenticated', false], ['service_role', true]]) {
        const r = role === 'public' ? await one(db, `select exists(select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = $1::regprocedure and a.grantee = 0 and a.privilege_type = 'EXECUTE') as v`, [fn])
          : await one(db, `select has_function_privilege($1,$2,'EXECUTE') as v`, [role, fn]);
        assert.equal(r.v, want, `${fn} ${role}`);
      }
    }
    const helpers = await db.query(`select p.oid::regprocedure::text as f, p.prosecdef as d, array_to_string(p.proconfig,',') as c, pg_get_userbyid(p.proowner) as o
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = any($1)`, [newPrivate]);
    assert.equal(helpers.rows.length, newPrivate.length);
    for (const { f, d, c, o } of helpers.rows) {
      assert.deepEqual([d, c, o], [definerHelpers.includes(f), 'search_path=""', owner], f);
      for (const role of ['public', 'anon', 'authenticated', 'service_role']) {
        const r = role === 'public' ? await one(db, `select exists(select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = $1::regprocedure and a.grantee = 0) as v`, [f])
          : await one(db, `select has_function_privilege($1,$2,'EXECUTE') as v`, [role, f]);
        assert.equal(r.v, false, `${f} ${role}`);
      }
    }
    // Browser roles are refused by Postgres before any code runs (anonymous and signed-in callers alike).
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role};`);
      await refused(() => status(db, L[0]), '42501');
      await refused(() => list(db, O), '42501');
      await refused(() => member(db, L[0]), '42501');
      await db.exec('reset role;');
    }
    // The service role cannot touch the tables or helpers directly, and that is the object revokes, not a missing schema USAGE.
    const hadUsage = (await one(db, `select has_schema_privilege('service_role', 'private', 'USAGE') as v`)).v;
    if (!hadUsage) await db.exec('grant usage on schema private to service_role;');
    await db.exec('set role service_role;');
    const objectDenied = kind => e => e.code === '42501' && new RegExp(`permission denied for ${kind}`).test(e.message);
    for (const t of newTables) await assert.rejects(db.query(`select * from private.${t}`), objectDenied('table'), t);
    await assert.rejects(db.query('truncate private.mcy_program_audit'), objectDenied('table'));
    await assert.rejects(db.query(`select private.mcy_program_purge('${O}'::uuid)`), objectDenied('function'));
    await db.exec('reset role;');
    if (!hadUsage) await db.exec('revoke usage on schema private from service_role;');
  } finally { await db.close(); }
});

test('guard: refused without the entitlements helpers or the auth.users columns, and on a second run; applies after the other local drafts', async () => {
  const bare = await newDb();
  try {
    await assert.rejects(bare.exec(read(candidate)), /prerequisites missing/);
    assert.equal((await one(bare, `select to_regclass('private.mcy_programs') is null as v`)).v, true);
  } finally { await bare.close(); }
  const db = await chainDb();
  try {
    await db.exec('alter table auth.users drop column banned_until;');
    await assert.rejects(db.exec(read(candidate)), /auth\.users lacks/);
  } finally { await db.close(); }
  const drift = await chainDb();
  try {
    // Any change to a reused helper's definition (here only its planner cost) must stop the apply before anything is created.
    await drift.exec('alter function private.mcy_live_is_teacher(uuid) cost 101;');
    await assert.rejects(drift.exec(read(candidate)), /drift in private\.mcy_live_is_teacher/);
    assert.equal((await one(drift, `select to_regclass('private.mcy_programs') is null as v`)).v, true);
  } finally { await drift.close(); }
  const again = await chainDb({ drafts: true });
  try {
    await again.exec(read(candidate));
    await assert.rejects(again.exec(read(candidate)), /already applied/);
  } finally { await again.close(); }
});

test('happy path: the Owner opens a wave, a confirmed learner joins with consent dts-1, sees the seat and passes the AI membership check', async () => {
  const { db } = await fixture();
  try {
    let p = await create(db, O, { status: 'draft', capacity: 3, key: 'chut-wave-1' });
    assert.deepEqual([p.status, p.state, p.revision, p.capacity, p.counts], ['draft', 'draft', 1, 3, { active: 0, waitlist: 0, left: 0 }]);
    assert.equal((await status(db, L[0])).programs.length, 0, 'a draft is never shown to learners');
    await refused(() => join(db, L[0], p), '22023', 'program_not_found');
    p = await update(db, O, p, { status: 'open' });
    assert.deepEqual([p.status, p.state, p.revision], ['open', 'open', 2]);
    const s0 = await status(db, L[0]);
    assert.equal(s0.email_confirmed, true);
    assert.equal(s0.programs.length, 1);
    assert.deepEqual([s0.programs[0].key, s0.programs[0].seats_left, s0.programs[0].membership, s0.programs[0].blocked, s0.programs[0].consent_text_version],
      ['chut-wave-1', 3, null, false, CONSENT]);
    const j = await join(db, L[0], p, { contact: true });
    assert.deepEqual([j.result, j.repeat, j.seats_left, j.waitlist_position], ['active', false, 2, null]);
    await join(db, L[1], p, { contact: false });
    const s1 = (await status(db, L[0])).programs[0];
    assert.deepEqual([s1.membership.status, s1.membership.allow_contact, s1.membership.consent_version, s1.seats_left], ['active', true, CONSENT, 1]);
    assert.equal(await member(db, L[0]), true);
    assert.equal(await member(db, L[0], 'other_feature'), false, 'only the closed list feature');
    assert.equal(await member(db, L[2]), false, 'not a member');
    assert.equal(await member(db, Z), false, 'an unknown id answers false, no raise');
    // The Owner sees both, the name and email only where contact was allowed (dts-1 §3), and no user id anywhere.
    const g = await get(db, O, p);
    assert.equal(g.active.length, 2);
    assert.deepEqual(g.active.map(m => [m.display_name, m.email, m.allow_contact]),
      [['Học viên 1', 'learner1.fictional@example.test', true], [null, null, false]]);
    const text = JSON.stringify(g);
    for (const u of [L[0], L[1]]) assert.equal(text.includes(u), false, 'no user id in the Owner view');
    assert.deepEqual(g.audit.map(a => a.action).reverse(), ['program.create', 'program.update', 'member.join', 'member.join']);
    const l = await list(db, O);
    assert.deepEqual([l.purged_members, l.programs.length, l.programs[0].counts.active], [0, 1, 2]);
    // Audit before/after never carry a user id.
    for (const row of await audit(db, p)) for (const u of [...L, O]) assert.equal(JSON.stringify([row.before, row.after]).includes(u), false);
  } finally { await db.close(); }
});

test('actors: only a live Owner runs Owner RPCs; learner RPCs need a live account and a server-confirmed email', async () => {
  const { db } = await fixture();
  try {
    for (const a of [L[0], T, E, R, F]) await refused(() => create(db, a), '42501', 'owner_required');
    for (const a of [N]) await refused(() => create(db, a), '42501', 'owner_required');
    await refused(() => create(db, Z), '42501', 'actor_required');
    await refused(() => create(db, null), '42501', 'actor_required');
    for (const a of [B, D]) await refused(() => create(db, a), '42501', 'account_blocked');
    const p = await create(db, O);
    for (const a of [L[0], T, E]) {
      await refused(() => list(db, a), '42501', 'owner_required');
      await refused(() => get(db, a, p), '42501', 'owner_required');
      await refused(() => close(db, a, p), '42501', 'owner_required');
      await refused(() => addCapacity(db, a, p, 1), '42501', 'owner_required');
      await refused(() => admit(db, a, p), '42501', 'owner_required');
    }
    await refused(() => join(db, N, p), '42501', 'email_not_confirmed');
    await refused(() => join(db, Z, p), '42501', 'actor_required');
    await refused(() => status(db, Z), '42501', 'actor_required');
    for (const a of [B, D]) {
      await refused(() => join(db, a, p), '42501', 'account_blocked');
      await refused(() => status(db, a), '42501', 'account_blocked');
    }
    assert.equal((await status(db, N)).email_confirmed, false, 'an unconfirmed learner may read, the screen asks to confirm first');
    // A teacher and an ended Owner role join as any learner would (the programme is open to every confirmed account).
    assert.equal((await join(db, T, p)).result, 'active');
    assert.equal((await join(db, E, p)).result, 'active');
    // One learner cannot act on another's membership: leave only ever touches the caller's own row.
    assert.equal((await leave(db, L[0], p, 'active')).result, 'none');
    assert.deepEqual([await statusOf(db, p, T), await statusOf(db, p, E)], ['active', 'active']);
    const t = await memberId(db, p, T);
    await refused(() => remove(db, L[0], t, 'other', false), '42501', 'owner_required');
    await refused(() => drop(db, T, t), '42501', 'owner_required');
  } finally { await db.close(); }
});

test('allocation: the last seat goes to one learner, the next waits; capacity is never exceeded; a repeat request changes nothing', async () => {
  const { db } = await fixture();
  try {
    const p = await create(db, O, { capacity: 2 });
    await join(db, L[0], p);
    const request = randomUUID();
    // Two joins for the one seat left: under the programme row lock the first takes it, the second waits.
    const [a, b] = [await join(db, L[1], p, { request }), await join(db, L[2], p)];
    assert.deepEqual([a.result, b.result, b.waitlist_position, b.seats_left], ['active', 'waitlist', 1, 0]);
    assert.deepEqual([(await join(db, L[3], p)).waitlist_position], [2]);
    const again = await join(db, L[1], p, { request });
    assert.deepEqual([again.result, again.repeat], ['active', true]);
    assert.equal((await join(db, L[2], p)).repeat, true, 'already waiting: the current state, no second row');
    await refused(() => join(db, L[4], p, { request }), 'PT409', 'idempotency_key_reused');
    const all = await rows(db, p);
    assert.equal(all.filter(r => r.status === 'active').length, 2);
    assert.equal(all.length, 4);
    assert.equal((await audit(db, p)).filter(r => r.action === 'member.join').length, 4, 'a repeat writes no audit row');
    const g = await get(db, O, p);
    assert.deepEqual(g.waitlist.map(m => m.waitlist_position), [1, 2]);
    assert.equal(await member(db, L[2]), false, 'waiting is not a member for the AI gate');
  } finally { await db.close(); }
});

test('promotion: a capacity increase and a withdraw promote the waitlist head in order, in the same call; a decrease never goes below the active count', async () => {
  const { db } = await fixture();
  try {
    let p = await create(db, O, { capacity: 1 });
    for (const u of L.slice(0, 4)) await join(db, u, p);
    await refused(() => addCapacity(db, O, p, 1, p.revision + 1), 'PT409', 'stale_revision');
    p = await addCapacity(db, O, p, 1);
    assert.deepEqual([p.capacity, p.counts.active, p.counts.waitlist], [2, 2, 2]);
    assert.deepEqual((await rows(db, p)).map(r => [r.status, r.admit_source]),
      [['active', 'auto_available'], ['active', 'auto_waitlist_capacity'], ['waitlist', null], ['waitlist', null]]);
    await refused(() => addCapacity(db, O, p, -1), 'PT409', 'capacity_below_active');
    await refused(() => addCapacity(db, O, p, 499), '22023', 'capacity_out_of_range');
    await refused(() => addCapacity(db, O, p, 0), '22023', 'invalid_request');
    // Withdraw frees the seat: L3 (head) is promoted, L4 moves to position 1.
    assert.equal((await leave(db, L[0], p, 'active')).result, 'withdrawn');
    assert.deepEqual([await statusOf(db, p, L[2]), (await rows(db, p)).find(r => r.user_id === L[2]).admit_source], ['active', 'auto_waitlist_withdraw']);
    assert.equal((await status(db, L[3])).programs[0].membership.waitlist_position, 1);
    // Leaving the waitlist after a promotion is refused, so a seat is never given up by mistake.
    await refused(() => leave(db, L[2], p, 'waitlist'), 'PT409', 'membership_changed');
    assert.equal((await leave(db, L[3], p, 'waitlist')).result, 'withdrawn');
    assert.equal((await leave(db, L[3], p, 'waitlist')).repeat, true);
    // Re-join after withdraw is allowed and goes to the back of the queue.
    assert.equal((await join(db, L[0], p)).result, 'waitlist');
    const actions = (await audit(db, p)).map(r => r.action);
    assert.deepEqual(actions.filter(a => a.startsWith('member.') && a !== 'member.join'),
      ['member.promote', 'member.withdraw', 'member.promote', 'member.leave_waitlist']);
  } finally { await db.close(); }
});

test('Owner removal: with block the learner gets a stable blocked answer and no reason; without block a re-join works; waitlist admit and drop', async () => {
  const { db } = await fixture();
  try {
    let p = await create(db, O, { capacity: 2 });
    for (const u of L.slice(0, 5)) await join(db, u, p);
    const m1 = await memberId(db, p, L[1]);
    await refused(() => remove(db, O, m1, 'because', true), '22023', 'reason_invalid');
    await refused(() => remove(db, O, m1, 'waitlist_dropped', true), '22023', 'reason_invalid');
    const r = await remove(db, O, m1, 'conduct', true);
    assert.deepEqual([r.member.status, r.member.removed_reason, r.member.blocked_reenroll], ['removed', 'conduct', true]);
    assert.equal(await statusOf(db, p, L[2]), 'active', 'the head of the waitlist took the freed seat');
    await refused(() => remove(db, O, m1, 'conduct', true), 'PT409', 'member_not_live');
    const blocked = await join(db, L[1], p);
    assert.deepEqual(blocked, { result: 'blocked', repeat: false, program_id: p.id, waitlist_position: null, seats_left: null });
    const s = (await status(db, L[1])).programs[0];
    assert.deepEqual([s.blocked, s.membership.status, 'removed_reason' in s.membership], [true, 'removed', false], 'no reason shown to the learner');
    assert.equal(await statusOf(db, p, L[1]), 'removed');
    // Without block: removed, then back in the queue.
    const m0 = await memberId(db, p, L[0]);
    await remove(db, O, m0, 'not_participating', false);
    assert.equal(await statusOf(db, p, L[3]), 'active');
    assert.equal((await join(db, L[0], p)).result, 'waitlist');
    // Drop from the waitlist (no reason needed, never a block), then admit the head: no free seat, so one seat is added.
    const m4 = await memberId(db, p, L[4]);
    const m2 = await memberId(db, p, L[2]);
    await refused(() => drop(db, O, m2), 'PT409', 'member_not_waitlisted');
    const d = await drop(db, O, m4);
    assert.deepEqual([d.member.status, d.member.removed_reason, d.member.blocked_reenroll], ['removed', 'waitlist_dropped', false]);
    p = (await get(db, O, p)).program;
    const a = await admit(db, O, p);
    assert.deepEqual([a.program.capacity, a.program.counts.active, a.member.admit_source, a.program.revision], [3, 3, 'owner', p.revision + 1]);
    await refused(() => admit(db, O, a.program), 'PT409', 'waitlist_empty');
    // A free seat with someone waiting arises only from an account deletion (settled at the next status / list / get); prove the
    // "free seat" branch of admit by adding a seat directly (no revision change) and admitting before anything settles.
    const p2 = await create(db, O, { capacity: 1 });
    await join(db, L[5], p2);
    await join(db, L[6], p2);
    await asAdmin(db, () => db.query('update private.mcy_programs set capacity = 2 where id = $1', [p2.id]));
    const a2 = await admit(db, O, p2);
    assert.deepEqual([a2.program.capacity, a2.program.revision, a2.member.status], [2, p2.revision, 'active'], 'a free seat: no capacity change');
    for (const row of await audit(db, p)) assert.equal(JSON.stringify([row.before, row.after]).includes(L[1]), false, 'the id lives only in the subject column');
  } finally { await db.close(); }
});

test('rules: wrong consent version, closed or ended wave, upcoming wave, window over 90 days or in the past, reopen only a manual close with time left', async () => {
  const { db } = await fixture();
  try {
    await refused(() => create(db, O, { opens: hours(0), closes: hours(24 * 91) }), '22023', 'program_window_too_long');
    await refused(() => create(db, O, { opens: hours(2), closes: hours(1) }), '22023', 'program_window_invalid');
    await refused(() => create(db, O, { opens: hours(-48), closes: hours(-1) }), '22023', 'closes_at_past');
    await refused(() => create(db, O, { capacity: 501 }), '22023', 'capacity_out_of_range');
    await refused(() => create(db, O, { capacity: 0 }), '22023', 'capacity_out_of_range');
    await refused(() => create(db, O, { feature: 'live_classes' }), '22023', 'invalid_request');
    await refused(() => create(db, O, { key: 'Bad Key' }), '22023', 'invalid_request');
    await refused(() => create(db, O, { title: ' padded ' }), '22023', 'invalid_request');
    await refused(() => create(db, O, { status: 'closed' }), '22023', 'invalid_request');
    let p = await create(db, O, { key: 'wave-rules', opens: hours(0), closes: hours(24 * 90) });
    await refused(() => create(db, O, { key: 'wave-rules' }), 'PT409', 'program_key_taken');
    await refused(() => update(db, O, p, { closes: hours(24 * 95) }), '22023', 'program_window_too_long');
    await refused(() => update(db, O, p, { revision: 9 }), 'PT409', 'stale_revision');
    await refused(() => join(db, L[0], p, { consent: 'dts-0' }), 'PT409', 'consent_version_mismatch');
    await refused(() => join(db, L[0], p, { consent: '' }), 'PT409', 'consent_version_mismatch');
    await join(db, L[0], p);
    await refused(() => update(db, O, p, { status: 'draft' }), 'PT409', 'program_has_members');
    p = await close(db, O, p);
    assert.deepEqual([p.status, p.state], ['closed', 'closed']);
    await refused(() => close(db, O, p), 'PT409', 'program_not_open');
    await refused(() => join(db, L[1], p), 'PT409', 'program_not_open');
    await refused(() => update(db, O, p, { status: 'open' }), 'PT409', 'program_closed');
    assert.equal(await member(db, L[0]), false, 'a closed wave ends the feature at once');
    assert.equal((await join(db, L[0], p)).repeat, true, 'a member asking again gets the state, not an error');
    p = await reopen(db, O, p);
    assert.deepEqual([p.status, p.state], ['open', 'open']);
    assert.equal(await member(db, L[0]), true);
    await refused(() => reopen(db, O, p), 'PT409', 'program_not_closed');
    // Close date passed: the wave is 'ended' (registration and feature), and a manual close of it cannot be reopened.
    await setDates(db, p, hours(-24 * 10), hours(-1));
    p = (await get(db, O, p)).program;
    assert.equal(p.state, 'ended');
    assert.equal(await member(db, L[0]), false, 'the close date ends the feature');
    await refused(() => join(db, L[1], p), 'PT409', 'program_not_open');
    await refused(() => update(db, O, p, { closes: hours(24) }), 'PT409', 'program_ended_create_new_wave');
    p = await close(db, O, p);
    await refused(() => reopen(db, O, p), 'PT409', 'program_ended_create_new_wave');
    // Upcoming: visible, not joinable yet, and not a feature member even if a row existed.
    const u = await create(db, O, { opens: hours(24), closes: hours(48) });
    assert.equal((await status(db, L[2])).programs.find(x => x.id === u.id).state, 'upcoming');
    await refused(() => join(db, L[2], u), 'PT409', 'program_not_open');
    // Learners see waves closed within 30 days; older ones disappear.
    assert.ok((await status(db, L[2])).programs.some(x => x.id === p.id));
    await setDates(db, p, hours(-24 * 50), hours(-24 * 40));
    await asAdmin(db, () => db.query(`update private.mcy_programs set closed_at = now() - interval '45 days' where id = $1`, [p.id]));
    assert.equal((await status(db, L[2])).programs.some(x => x.id === p.id), false);
  } finally { await db.close(); }
});

test('update: once opened, opens_at is fixed and no return to draft; closes_at stays within opens_at + 90 days; consent fixed while members are live; an ended wave is never edited', async () => {
  const { db } = await fixture();
  try {
    // Upcoming (open, not started yet): dates may still move, and it may go back to draft.
    let u = await create(db, O, { opens: hours(24), closes: hours(48) });
    u = await update(db, O, u, { opens: hours(12), closes: hours(72) });
    u = await update(db, O, u, { status: 'draft' });
    assert.equal(u.status, 'draft');
    // Opened: opens_at fixed, no return to draft even with no member, closes_at only within the original opens_at + 90 days.
    let p = await create(db, O, { opens: hours(-24), closes: hours(24 * 30) });
    await refused(() => update(db, O, p, { opens: hours(-1) }), 'PT409', 'program_already_opened');
    await refused(() => update(db, O, p, { opens: hours(24 * 10), closes: hours(24 * 95) }), 'PT409', 'program_already_opened');
    await refused(() => update(db, O, p, { status: 'draft' }), 'PT409', 'program_already_opened');
    await refused(() => update(db, O, p, { closes: hours(24 * 90) }), '22023', 'program_window_too_long');
    p = await update(db, O, p, { closes: hours(24 * 88) });
    assert.equal(p.state, 'open');
    // Consent text version: changeable while nobody is active or waiting, refused once someone is.
    p = await update(db, O, p, { consent: 'dts-2' });
    await join(db, L[0], p, { consent: 'dts-2' });
    await refused(() => update(db, O, p, { consent: 'dts-3' }), 'PT409', 'program_has_members');
    p = await update(db, O, p, { title: 'Đợt thử nghiệm mới' });
    assert.equal(p.consent_text_version, 'dts-2');
    await leave(db, L[0], p, 'active');
    p = await update(db, O, p, { consent: 'dts-3' });
    assert.equal(p.consent_text_version, 'dts-3', 'only people who left: allowed');
    // Ended: never edited, whatever the dates sent (create a new wave).
    await setDates(db, p, hours(-24 * 10), hours(-1));
    p = (await get(db, O, p)).program;
    await refused(() => update(db, O, p, { closes: hours(24) }), 'PT409', 'program_ended_create_new_wave');
    await refused(() => update(db, O, p, { title: 'Đợt khác' }), 'PT409', 'program_ended_create_new_wave');
    assert.equal((await audit(db, p)).filter(r => r.action === 'program.update').length, 4, 'refused edits write nothing');
  } finally { await db.close(); }
});

test('contact consent is editable without leaving the seat: own live row only, audited, a repeat changes nothing', async () => {
  const { db } = await fixture();
  try {
    const p = await create(db, O, { capacity: 1 });
    await join(db, L[0], p, { contact: true });
    await join(db, L[1], p);
    assert.deepEqual(await setContact(db, L[0], p, false), { result: 'updated', program_id: p.id, allow_contact: false });
    assert.deepEqual(await setContact(db, L[0], p, false), { result: 'unchanged', program_id: p.id, allow_contact: false });
    assert.equal(await statusOf(db, p, L[0]), 'active', 'the seat is kept');
    assert.equal((await setContact(db, L[1], p, true)).result, 'updated');
    const g = await get(db, O, p);
    assert.deepEqual([g.active[0].display_name, g.active[0].email, g.active[0].allow_contact], [null, null, false]);
    assert.deepEqual([g.waitlist[0].display_name, g.waitlist[0].email], ['Học viên 2', 'learner2.fictional@example.test']);
    assert.equal((await status(db, L[1])).programs[0].membership.allow_contact, true);
    await refused(() => setContact(db, L[2], p, true), '22023', 'member_not_found');
    await refused(() => setContact(db, D, p, true), '42501', 'account_blocked');
    await refused(() => setContact(db, Z, p, true), '42501', 'actor_required');
    await leave(db, L[1], p, 'waitlist');
    await refused(() => setContact(db, L[1], p, false), 'PT409', 'member_not_live');
    const draft = await create(db, O, { status: 'draft' });
    await refused(() => setContact(db, L[0], draft, true), '22023', 'program_not_found');
    const contact = (await audit(db, p)).filter(r => r.action === 'member.contact');
    assert.deepEqual(contact.map(r => [r.actor_kind, r.before, r.after]),
      [['learner', { allow_contact: true }, { allow_contact: false }], ['learner', { allow_contact: false }, { allow_contact: true }]]);
  } finally { await db.close(); }
});

test('gate source: only an active member of an open, current chut_assistant wave on a live account', async () => {
  const { db } = await fixture();
  try {
    const p = await create(db, O, { capacity: 1 });
    await join(db, L[0], p);
    await join(db, L[1], p);
    assert.deepEqual([await member(db, L[0]), await member(db, L[1]), await member(db, null), await member(db, L[0], null)], [true, false, false, false]);
    await asAdmin(db, () => db.query(`update auth.users set banned_until = now() + interval '1 day' where id = $1`, [L[0]]));
    assert.equal(await member(db, L[0]), false, 'a banned account');
    await asAdmin(db, () => db.query(`update auth.users set banned_until = null where id = $1`, [L[0]]));
    assert.equal(await member(db, L[0]), true);
    // One indexed query on the member's user id.
    await db.exec('reset role;');
    await db.exec('set enable_seqscan = off;');
    const plan = (await db.query(`explain select 1 from private.mcy_program_members m join private.mcy_programs p on p.id = m.program_id
      where m.user_id = $1 and m.status = 'active'`, [L[0]])).rows.map(r => r['QUERY PLAN']).join('\n');
    assert.match(plan, /mcy_program_members_active_user/);
    await db.exec('reset enable_seqscan; set role service_role;');
  } finally { await db.close(); }
});

test('audit is append-only: no update, delete or truncate, even for the table owner, except actor/subject -> null', async () => {
  const { db } = await fixture();
  try {
    const p = await create(db, O);
    await join(db, L[0], p);
    await db.exec('reset role;');
    await refused(() => db.query(`update private.mcy_program_audit set action = 'program.close' where program_id = $1`, [p.id]), '42501', 'program_audit_append_only');
    await refused(() => db.query(`update private.mcy_program_audit set after = '{}'::jsonb where program_id = $1`, [p.id]), '42501', 'program_audit_append_only');
    await refused(() => db.query(`update private.mcy_program_audit set subject_user_id = $2 where program_id = $1 and subject_user_id is not null`, [p.id, L[1]]), '42501', 'program_audit_append_only');
    await refused(() => db.query(`delete from private.mcy_program_audit where program_id = $1`, [p.id]), '42501', 'program_audit_append_only');
    await refused(() => db.query('truncate private.mcy_program_audit'), '42501', 'truncate_not_allowed');
    await refused(() => db.query('truncate private.mcy_program_members cascade'), '42501', 'truncate_not_allowed');
    const n = await db.query(`update private.mcy_program_audit set subject_user_id = null where program_id = $1 and subject_user_id is not null`, [p.id]);
    assert.equal(n.affectedRows, 1, 'clearing the subject (account deletion) is the one allowed change');
    await db.exec('set role service_role;');
  } finally { await db.close(); }
});

test('account deletion: the member row cascades at once and frees the seat; the next status or Owner list settles it to the waitlist head in order; audit keeps no link', async () => {
  const { db } = await fixture();
  const deleteAccount = async u => {
    await db.exec('reset role;');
    await identity(db, u);
    await db.query(`select public.delete_my_account('DELETE_MY_ACCOUNT')`);
    await db.exec('reset role; set role service_role;');
  };
  try {
    const p = await create(db, O, { capacity: 1 });
    await join(db, L[0], p, { contact: true });
    await join(db, L[1], p);
    await join(db, L[2], p);
    await deleteAccount(L[0]);
    // The trigger wrote only its audit row (no programme lock, no promotion): the seat is free, both still wait.
    assert.deepEqual((await rows(db, p)).map(r => [r.user_id, r.status]), [[L[1], 'waitlist'], [L[2], 'waitlist']]);
    assert.deepEqual((await audit(db, p)).slice(-1).map(r => [r.action, r.actor_kind, r.before]), [['member.account_deleted', 'system', { status: 'active' }]]);
    assert.equal(await member(db, L[1]), false);
    // The second in line asks for status: the programme is settled and the head (not the caller) gets the seat.
    const s = (await status(db, L[2])).programs[0];
    assert.deepEqual([s.membership.status, s.membership.waitlist_position, s.seats_left], ['waitlist', 1, 0]);
    assert.deepEqual((await rows(db, p)).map(r => [r.user_id, r.status, r.admit_source]),
      [[L[1], 'active', 'auto_waitlist_withdraw'], [L[2], 'waitlist', null]]);
    assert.equal(await member(db, L[1]), true);
    await status(db, L[2]);
    const trail = await audit(db, p);
    assert.equal(JSON.stringify(trail).includes(L[0]), false, 'no actor, subject or payload keeps the deleted id');
    assert.deepEqual(trail.slice(-2).map(r => [r.action, r.actor_kind]), [['member.account_deleted', 'system'], ['member.promote', 'system']],
      'a second settle with no free seat writes nothing');
    // Same through the Owner's list, on another wave.
    const p2 = await create(db, O, { capacity: 1 });
    await join(db, L[3], p2);
    await join(db, L[4], p2);
    await join(db, L[5], p2);
    await deleteAccount(L[3]);
    assert.equal((await list(db, O)).programs.find(x => x.id === p2.id).counts.active, 1);
    assert.deepEqual((await rows(db, p2)).map(r => [r.user_id, r.status]), [[L[4], 'active'], [L[5], 'waitlist']]);
    // And a join on a wave with a free seat and a queue: the queue is served first, the newcomer waits at the back.
    const p3 = await create(db, O, { capacity: 1 });
    await join(db, L[6], p3);
    await join(db, L[7], p3);
    await deleteAccount(L[6]);
    const j = await join(db, T, p3);
    assert.deepEqual([j.result, j.waitlist_position], ['waitlist', 1]);
    assert.deepEqual((await rows(db, p3)).map(r => [r.user_id, r.status]), [[L[7], 'active'], [T, 'waitlist']]);
  } finally { await db.close(); }
});

test('retention: the Owner list purges member rows and member audit rows of waves closed more than 12 months ago, keeps the wave', async () => {
  const { db } = await fixture();
  try {
    const old = await create(db, O, { capacity: 1, key: 'wave-old' });
    const recent = await create(db, O, { capacity: 1, key: 'wave-recent' });
    for (const p of [old, recent]) { await join(db, L[0], p); await join(db, L[1], p); }
    await setDates(db, old, new Date(Date.now() - 420 * 864e5).toISOString(), new Date(Date.now() - 380 * 864e5).toISOString());
    await setDates(db, recent, new Date(Date.now() - 300 * 864e5).toISOString(), new Date(Date.now() - 250 * 864e5).toISOString());
    const l = await list(db, O);
    assert.equal(l.purged_members, 2);
    assert.deepEqual([(await rows(db, old)).length, (await rows(db, recent)).length], [0, 2], 'no promotion or audit from the purge itself');
    const trail = await audit(db, old);
    assert.deepEqual(trail.map(r => r.action), ['program.create', 'program.purge']);
    assert.deepEqual(trail[1].after, { members_deleted: 2 });
    assert.equal(l.programs.find(p => p.key === 'wave-old').counts.active, 0);
    assert.equal((await list(db, O)).purged_members, 0, 'a second read purges nothing');
  } finally { await db.close(); }
});

// LOCAL DRAFT 20261210000100 (plans/active/2026-12-10-early-access-leaver-contact.md, Owner 10/12): the Owner payload carries a
// member's name and email only while contact is allowed AND the member is active or waiting.
const leaverPatch = '20261210000100_early_access_leaver_contact_hidden.sql';
const memberJsonKey = 'fn:private.mcy_program_member_json(m private.mcy_program_members)';
const withoutContact = m => { const { display_name, email, ...rest } = m; return rest; };

test('leaver patch: withdrawn and removed members lose name and email in the Owner payload; active and waiting keep them; nothing else changes', async () => {
  const { db } = await fixture();
  try {
    const p = await create(db, O, { capacity: 2 });
    // L1, L2 active; L3..L7 waiting; everyone allows contact.
    for (const u of L.slice(0, 7)) await join(db, u, p, { contact: true });
    await leave(db, L[1], p, 'active');
    assert.equal(await statusOf(db, p, L[2]), 'active', 'the waitlist head took the seat');
    await remove(db, O, await memberId(db, p, L[3]), 'other', false);
    await leave(db, L[4], p, 'waitlist');
    const g0 = await get(db, O, p);
    // The defect being fixed: before the patch the 'left' list still carries name and email.
    assert.deepEqual(g0.left.map(m => [m.status, m.allow_contact, m.email !== null, m.display_name !== null]).sort(),
      [['removed', true, true, true], ['withdrawn', true, true, true], ['withdrawn', true, true, true]]);

    const before = await asAdmin(db, () => aclSnapshot(db));
    await asAdmin(db, () => db.exec(read(leaverPatch)));
    const after = await asAdmin(db, () => aclSnapshot(db));
    const head = v => v.slice(0, v.lastIndexOf('|'));
    assert.equal(head(after[memberJsonKey]), head(before[memberJsonKey]), 'member_json keeps ACL, definer flag and search_path');
    assert.notEqual(after[memberJsonKey], before[memberJsonKey], 'member_json body changed');
    const others = s => Object.fromEntries(Object.entries(s).filter(([k]) => k !== memberJsonKey));
    assert.deepEqual(others(after), others(before), 'every other table, function (body md5) and policy is unchanged');
    await db.exec('reset role;');
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal((await one(db, `select has_function_privilege($1, 'private.mcy_program_member_json(private.mcy_program_members)', 'EXECUTE') as v`, [role])).v, false, role);
    }
    await db.exec('set role service_role;');

    const g1 = await get(db, O, p);
    assert.deepEqual(g1.active, g0.active, 'active members unchanged, names and emails included');
    assert.deepEqual(g1.waitlist, g0.waitlist, 'waiting members unchanged, names and emails included');
    assert.ok(g1.active.every(m => m.email && m.display_name) && g1.waitlist.every(m => m.email && m.display_name));
    assert.deepEqual(g1.left.map(withoutContact), g0.left.map(withoutContact), 'every other key of a leaver is unchanged');
    assert.ok(g1.left.length === 3 && g1.left.every(m => m.display_name === null && m.email === null && m.allow_contact === true));
    for (const u of [L[1], L[3], L[4]]) assert.equal(JSON.stringify(g1).includes(`learner${L.indexOf(u) + 1}.fictional`), false, 'no leaver email anywhere');

    // RPCs that answer with the member they just changed follow the same rule.
    const a = await admit(db, O, g1.program);
    assert.deepEqual([a.member.status, a.member.email, a.member.display_name], ['active', 'learner6.fictional@example.test', 'Học viên 6']);
    const d = await drop(db, O, await memberId(db, p, L[6]));
    assert.deepEqual([d.member.status, d.member.allow_contact, d.member.email, d.member.display_name], ['removed', true, null, null]);
    const r = await remove(db, O, await memberId(db, p, L[0]), 'learner_request', false);
    assert.deepEqual([r.member.status, r.member.allow_contact, r.member.email, r.member.display_name], ['removed', true, null, null]);
    const g2 = await get(db, O, p);
    assert.ok(g2.left.length === 5 && g2.left.every(m => m.email === null && m.display_name === null));
    // Re-joining (no block) makes the member live again; name and email come back only with contact on.
    assert.equal((await join(db, L[0], p, { contact: true })).result, 'active', 'the seat freed by the removal is open again');
    const back = (await get(db, O, p)).active.find(m => m.email === 'learner1.fictional@example.test');
    assert.ok(back && back.display_name === 'Học viên 1');
  } finally { await db.close(); }
});

test('leaver patch guard: refused without the early access migration, on a drifted member_json, and on a second run', async () => {
  const bare = await chainDb();
  try {
    await assert.rejects(bare.exec(read(leaverPatch)), e => e.code === '55000' && /prerequisites missing/.test(e.message));
  } finally { await bare.close(); }
  const { db } = await fixture();
  try {
    await db.exec('reset role;');
    const fn = `'private.mcy_program_member_json(private.mcy_program_members)'::regprocedure`;
    const original = (await one(db, `select pg_get_functiondef(${fn}) as v`)).v;
    const src = async () => (await one(db, `select prosrc as v from pg_proc where oid = ${fn}`)).v;
    // Any change to the body (here one extra space, or an added key) stops the apply before anything changes.
    for (const drifted of [original.replace("'blocked_reenroll', m.blocked_reenroll", "'blocked_reenroll',  m.blocked_reenroll"),
      original.replace("'member_id', m.id,", "'member_id', m.id, 'user_id', m.user_id,")]) {
      assert.notEqual(drifted, original, 'drift fixture changes the body');
      await db.exec(drifted);
      const changed = await src();
      await assert.rejects(db.exec(read(leaverPatch)), e => e.code === '55000' && /drift in private\.mcy_program_member_json/.test(e.message));
      assert.equal(await src(), changed, 'refused: the drifted body is left as it was');
    }
    await db.exec(original);
    await db.exec(read(leaverPatch));
    assert.match(await src(), /'email', case when m\.allow_contact and m\.status in \('active', 'waitlist'\) then/);
    const patched = await src();
    await assert.rejects(db.exec(read(leaverPatch)), e => e.code === '55000' && /already patched/.test(e.message));
    assert.equal(await src(), patched, 'a second run changes nothing');
  } finally { await db.close(); }
});
