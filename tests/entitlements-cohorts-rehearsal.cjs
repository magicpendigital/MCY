// Replays the migration chain applied on mcy-staging (through 20261202163418_teacher_certificates_public.sql) and then the LOCAL DRAFT
// 20261204000000_entitlements_and_cohorts.sql LAST, with fictional platform scaffolding and fictional people (example.test).
// F0 + LC0 (plan plans/active/2026-12-04-f0-lc0-entitlements-cohorts.md, R3): one entitlements table, PT 1-1 / group cohorts, sessions,
// a meeting link only enrolled learners can read, teacher_sharing enforced for teachers, audit for every change.
// Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const { assert, read, one, newDb } = require('./support/pglite-chain.cjs');

const later = ['20261023171210_delete_my_account.sql', '20261102173348_reading_publication.sql', '20261102173513_add_glute_body_region.sql',
  '20261108111116_content_foundation.sql', '20261108162119_content_display.sql', '20261109022545_content_publication.sql',
  '20261110175347_content_snapshot_screens.sql', '20261127031613_teacher_control_plane_rpcs.sql', '20261127072022_teacher_invite_account_kind.sql',
  '20261128030007_teacher_course_groups.sql', '20261128043923_teacher_content_tracking.sql', '20261128053426_content_review_shares.sql',
  '20261128190142_owner_teacher_roster.sql', '20261129152639_transfer_content_to_teacher.sql', '20261129153526_teacher_profiles.sql',
  '20261129153729_transfer_reading_units.sql', '20261129161719_teacher_certificates.sql', '20261130015023_teacher_course_guidance.sql',
  '20261130021317_teacher_reading_units.sql', '20261130030511_invite_open_count.sql', '20261130030555_practice_entries.sql',
  '20261130030610_wellbeing_consent_0_2.sql', '20261130065700_course_expert_review.sql', '20261130140259_teacher_public_pages.sql',
  '20261130161223_teacher_portraits.sql', '20261130173337_account_sync.sql', '20261201025248_content_review_limit_50.sql',
  '20261201044104_saved_lessons_by_account.sql', '20261201095044_teacher_profile_save_send.sql', '20261202163418_teacher_certificates_public.sql'];
const candidate = '20261204000000_entitlements_and_cohorts.sql';

const id = n => `5c000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
// Owner, cohort teacher, other teacher, teacher whose role ended, learners A/B/C, unconfirmed account, unknown id.
const O = id(1), T = id(2), U = id(3), E = id(4), A = id(5), B = id(6), C = id(7), N = id(8), Z = id(99);
const COURSE = 'group-0000000000000001';
const SHARING = 'teacher-sharing-review-0.1';
const URL = 'https://meet.example.test/abc-defg-hij';
const newNames = ['mcy_live_', 'mcy_entitlement', 'mcy_owner_live_', 'mcy_owner_entitlement', 'mcy_my_entitlements'];
const newTables = ['mcy_live_settings', 'mcy_live_cohorts', 'mcy_live_sessions', 'mcy_live_meeting_links', 'mcy_entitlements'];
const services = ['public.mcy_owner_live_settings_set(uuid,boolean,text,integer)',
  'public.mcy_owner_live_cohort_save(uuid,uuid,text,text,uuid,integer,text,text,integer)',
  'public.mcy_owner_entitlement_grant(uuid,uuid,text,text,text,timestamptz,timestamptz,text,text)',
  'public.mcy_owner_entitlement_update(uuid,uuid,timestamptz,text,integer)', 'public.mcy_owner_entitlement_revoke(uuid,uuid,text,integer)',
  'public.mcy_owner_entitlements_read(uuid,uuid,uuid)', 'public.mcy_owner_live_audit_read(uuid,integer)',
  'public.mcy_live_session_save(uuid,uuid,uuid,timestamptz,integer,text,text,integer)',
  'public.mcy_live_session_set_status(uuid,uuid,text,text,integer)', 'public.mcy_live_staff_read(uuid)', 'public.mcy_my_entitlements(uuid)',
  'public.mcy_live_meeting_link(uuid,uuid)'];

const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
const asAdmin = async (db, fn) => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };
const at = hours => new Date(Date.now() + hours * 3600e3).toISOString();
let keyN = 0;
const key = () => `fixture-key-${String(++keyN).padStart(6, '0')}`;

// RPC wrappers (the Edge Function of Dot 2 would make the same calls with the actor taken from the caller's JWT).
const settingsSet = (db, a, enabled, rev, version = null) => q(db, 'select public.mcy_owner_live_settings_set($1::uuid,$2::boolean,$3,$4::int) as v', [a, enabled, version, rev]);
const cohortSave = (db, a, o = {}) => q(db, 'select public.mcy_owner_live_cohort_save($1::uuid,$2::uuid,$3,$4,$5::uuid,$6::int,$7,$8,$9::int) as v',
  [a, o.id ?? null, o.kind ?? 'group', o.title ?? 'Fictional group class', o.teacher ?? T, o.max ?? null, o.course ?? null, o.status ?? 'open', o.rev ?? 0]);
const grant = (db, a, o) => q(db, 'select public.mcy_owner_entitlement_grant($1::uuid,$2::uuid,$3,$4,$5,$6::timestamptz,$7::timestamptz,$8,$9) as v',
  [a, o.user, o.kind ?? 'cohort', o.ref, o.source ?? 'manual_transfer', o.from ?? null, o.until ?? null, o.reason ?? 'Fictional transfer noted', o.key ?? key()]);
const update = (db, a, eid, until, rev, reason = 'Fictional extension') => q(db, 'select public.mcy_owner_entitlement_update($1::uuid,$2::uuid,$3::timestamptz,$4,$5::int) as v', [a, eid, until, reason, rev]);
const revoke = (db, a, eid, rev, reason = 'Fictional refund') => q(db, 'select public.mcy_owner_entitlement_revoke($1::uuid,$2::uuid,$3,$4::int) as v', [a, eid, reason, rev]);
const ownerRead = (db, a, user = null, cohort = null) => q(db, 'select public.mcy_owner_entitlements_read($1::uuid,$2::uuid,$3::uuid) as v', [a, user, cohort]);
const auditRead = (db, a, limit = 500) => q(db, 'select public.mcy_owner_live_audit_read($1::uuid,$2::int) as v', [a, limit]);
const sessionSave = (db, a, o) => q(db, 'select public.mcy_live_session_save($1::uuid,$2::uuid,$3::uuid,$4::timestamptz,$5::int,$6,$7,$8::int) as v',
  [a, o.id ?? null, o.cohort ?? null, o.at, o.minutes ?? 60, o.url === undefined ? null : o.url, o.reason ?? null, o.rev ?? 0]);
const setStatus = (db, a, sid, status, rev, reason = null) => q(db, 'select public.mcy_live_session_set_status($1::uuid,$2::uuid,$3,$4,$5::int) as v', [a, sid, status, reason, rev]);
const staffRead = (db, a) => q(db, 'select public.mcy_live_staff_read($1::uuid) as v', [a]);
const mine = (db, a) => q(db, 'select public.mcy_my_entitlements($1::uuid) as v', [a]);
const link = (db, a, sid) => q(db, 'select public.mcy_live_meeting_link($1::uuid,$2::uuid) as v', [a, sid]);
const share = (db, user, action, version = SHARING) => asAdmin(db, () => db.query(`insert into private.consent_events(user_id,purpose,action,policy_version,source,occurred_at)
  values($1,'teacher_sharing',$2,$3,'settings',clock_timestamp())`, [user, action, version]));
const audits = db => asAdmin(db, () => db.query(`select actor_id, action, object_id, reason, metadata from private.audit_events
  where action like 'entitlement.%' or action like 'live.%' order by occurred_at, created_at`).then(r => r.rows));
const enable = db => settingsSet(db, O, true, 1);

const aclSnapshot = db => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
) s`);
const strip = snap => Object.fromEntries(Object.entries(snap).filter(([k]) => !newNames.some(n => k.includes(`.${n}`))));

async function chainDb() {
  const db = await newDb();
  for (const f of later) await db.exec(read(f));
  await db.exec('alter default privileges in schema public grant all on functions to anon, authenticated, service_role;');
  await db.exec('alter default privileges in schema private grant all on functions to anon, authenticated, service_role;');
  return db;
}
async function fixture() {
  const db = await chainDb();
  const before = await aclSnapshot(db);
  await db.exec(read(candidate));
  const after = await aclSnapshot(db);
  await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'owner.fictional@example.test',now()),($2,'teacher.fictional@example.test',now()),
    ($3,'other.fictional@example.test',now()),($4,'ended.fictional@example.test',now()),($5,'learner.a@example.test',now()),
    ($6,'learner.b@example.test',now()),($7,'learner.c@example.test',now())`, [O, T, U, E, A, B, C]);
  await db.query(`insert into auth.users(id,email) values($1,'unconfirmed@example.test')`, [N]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture'),
    ($2,'teacher','global','Fictional fixture'),($3,'teacher','global','Fictional fixture')`, [O, T, U]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason,starts_at,ends_at) values($1,'teacher','global','Fictional fixture',now()-interval '3 days',now()-interval '1 day')`, [E]);
  await db.query(`insert into public.teachers(user_id,public_name,active) values($1,'Fictional Teacher T',true),($2,'Fictional Teacher U',true),($3,'Fictional Teacher E',true)`, [T, U, E]);
  await db.query(`insert into public.profiles(user_id,display_name) values($1,'Fictional Learner A'),($2,'Fictional Learner B'),($3,'Fictional Learner C')`, [A, B, C]);
  await db.query(`insert into private.mcy_content_items(item_id,kind,author_kind) values($1,'course_group','mcy'),('video-fixture','video_lesson','mcy')`, [COURSE]);
  await db.exec('set role service_role;');
  return { db, before, after };
}
// Owner-made group cohort (T teaches) with A enrolled and one session with a link, switch on.
async function classWithA(db, { max = null } = {}) {
  await enable(db);
  const cohort = await cohortSave(db, O, { max });
  const ent = await grant(db, O, { user: A, ref: cohort.id });
  const s1 = await sessionSave(db, O, { cohort: cohort.id, at: at(72), url: URL });
  return { cohort, ent, s1 };
}

test('the draft adds five locked tables and twelve service-only definer RPCs, changes nothing else, and starts switched off', async () => {
  const { db, before, after } = await fixture();
  try {
    assert.deepEqual(strip(after), strip(before), 'existing tables, functions and policies keep their ACL, definer flag and search_path');
    await db.exec('reset role;');
    for (const t of newTables) {
      const r = await one(db, `select c.relrowsecurity as rls from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'private' and c.relname = $1`, [t]);
      assert.equal(r.rls, true, `${t} RLS`);
      for (const role of ['anon', 'authenticated', 'service_role']) for (const p of ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) {
        assert.equal((await one(db, `select has_table_privilege($1,$2,$3) as v`, [role, `private.${t}`, p])).v, false, `${t} ${role} ${p}`);
      }
      assert.equal((await one(db, `select exists(select 1 from pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a where c.oid = $1::regclass and a.grantee = 0) as v`, [`private.${t}`])).v, false, `${t} PUBLIC`);
    }
    assert.equal((await one(db, `select count(*)::int as v from pg_policies where schemaname = 'private' and tablename = any($1)`, [newTables])).v, 0, 'no policy: RLS denies all');
    for (const fn of services) {
      const f = await one(db, `select p.prosecdef as d, array_to_string(p.proconfig,',') as c from pg_proc p where p.oid = $1::regprocedure`, [fn]);
      assert.deepEqual([f.d, f.c], [true, 'search_path=""'], fn);
      for (const [role, want] of [['public', false], ['anon', false], ['authenticated', false], ['service_role', true]]) {
        const r = role === 'public' ? await one(db, `select exists(select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = $1::regprocedure and a.grantee = 0 and a.privilege_type = 'EXECUTE') as v`, [fn])
          : await one(db, `select has_function_privilege($1,$2,'EXECUTE') as v`, [role, fn]);
        assert.equal(r.v, want, `${fn} ${role}`);
      }
    }
    const helpers = await db.query(`select p.oid::regprocedure::text as f, array_to_string(p.proconfig,',') as c from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'private' and (p.proname like 'mcy_live_%' or p.proname like 'mcy_entitlement%')`);
    assert.equal(helpers.rows.length, 17, 'guards, truncate guard, meeting URL check and private helpers');
    for (const { f, c } of helpers.rows) {
      assert.equal(c, 'search_path=""', f);
      for (const role of ['public', 'anon', 'authenticated', 'service_role']) {
        const r = role === 'public' ? await one(db, `select exists(select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = $1::regprocedure and a.grantee = 0) as v`, [f])
          : await one(db, `select has_function_privilege($1,$2,'EXECUTE') as v`, [role, f]);
        assert.equal(r.v, false, `${f} ${role}`);
      }
    }
    const s = await one(db, 'select enabled, teacher_sharing_version as v, owner_grant_daily_limit as g, link_read_daily_limit as l from private.mcy_live_settings');
    assert.deepEqual([s.enabled, s.v, s.g, s.l], [false, SHARING, 100, 60], 'switched off by default; sharing version matches the client');
    // Direct calls from a browser role are refused by Postgres before any code runs; the service role cannot read the tables.
    await db.exec('set role authenticated;');
    await refused(() => mine(db, A), '42501');
    await refused(() => grant(db, O, { user: A, ref: id(50) }), '42501');
    await db.exec('set role anon;');
    await refused(() => link(db, A, id(50)), '42501');
    await refused(() => staffRead(db, O), '42501');
    await db.exec('set role service_role;');
    for (const t of newTables) await refused(() => db.query(`select * from private.${t}`), '42501');
    await refused(() => db.query('truncate private.mcy_entitlements'), '42501');
  } finally { await db.close(); }
});

test('the drift guard refuses to run beside the collaboration enrollment table and refuses a second run', async () => {
  const db = await chainDb();
  try {
    await db.exec('create table private.mcy_collaboration_enrollments (id uuid primary key);');
    await assert.rejects(db.exec(read(candidate)), /collaboration candidate with its own enrollment table/);
    assert.equal((await one(db, `select to_regclass('private.mcy_entitlements') is null as v`)).v, true, 'nothing was created');
    await db.exec('drop table private.mcy_collaboration_enrollments;');
    await db.exec(read(candidate));
    await assert.rejects(db.exec(read(candidate)), /already applied/);
  } finally { await db.close(); }
});

test('only the Owner runs Owner actions; every other actor is refused, and inputs are checked', async () => {
  const { db } = await fixture();
  try {
    const cohort = await cohortSave(db, O);
    assert.deepEqual([cohort.kind, cohort.teacher_id, cohort.teacher_name, cohort.max_learners, cohort.status, cohort.revision], ['group', T, 'Fictional Teacher T', null, 'open', 1]);
    for (const actor of [A, B, T, U, E, N]) {
      await refused(() => settingsSet(db, actor, true, 1), '42501', 'owner_required');
      await refused(() => cohortSave(db, actor), '42501', 'owner_required');
      await refused(() => grant(db, actor, { user: B, ref: cohort.id }), '42501', 'owner_required');
      await refused(() => ownerRead(db, actor), '42501', 'owner_required');
      await refused(() => auditRead(db, actor), '42501', 'owner_required');
    }
    for (const actor of [Z, null]) await refused(() => grant(db, actor, { user: B, ref: cohort.id }), '42501', 'actor_required');
    const ent = await grant(db, O, { user: A, ref: cohort.id });
    for (const actor of [A, T, U, E]) {
      await refused(() => update(db, actor, ent.id, at(100), 1), '42501', 'owner_required');
      await refused(() => revoke(db, actor, ent.id, 1), '42501', 'owner_required');
    }
    // Cohort rules.
    for (const t of [A, E, N, O, Z]) await refused(() => cohortSave(db, O, { teacher: t }), '22023', 'teacher_not_active');
    const pt = await cohortSave(db, O, { kind: 'pt_1_1', title: 'Fictional PT' });
    assert.equal(pt.max_learners, 1, 'PT 1-1 always seats one');
    await refused(() => cohortSave(db, O, { kind: 'pt_1_1', max: 3 }), '22023', 'pt_1_1_max_is_one');
    await refused(() => cohortSave(db, O, { kind: 'workshop' }), '22023', 'invalid_request');
    await refused(() => cohortSave(db, O, { title: '   ' }), '22023', 'invalid_request');
    await refused(() => cohortSave(db, O, { course: 'video-fixture' }), '22023', 'course_not_found');
    await refused(() => cohortSave(db, O, { rev: 1 }), 'PT409', 'stale_revision');
    await refused(() => cohortSave(db, O, { id: cohort.id, kind: 'pt_1_1', rev: 1 }), '22023', 'cohort_kind_fixed');
    await refused(() => cohortSave(db, O, { id: cohort.id, rev: 7 }), 'PT409', 'stale_revision');
    const moved = await cohortSave(db, O, { id: cohort.id, teacher: U, course: COURSE, rev: 1 });
    assert.deepEqual([moved.teacher_id, moved.course_item_id, moved.revision], [U, COURSE, 2]);
    // Grant inputs.
    await refused(() => grant(db, O, { user: B, ref: cohort.id, source: 'play' }), '22023', 'source_not_open');
    await refused(() => grant(db, O, { user: B, ref: cohort.id, source: 'gift' }), '22023', 'invalid_request');
    await refused(() => grant(db, O, { user: B, ref: 'not-a-uuid' }), '22023', 'invalid_request');
    await refused(() => grant(db, O, { user: B, ref: cohort.id, key: 'short' }), '22023', 'invalid_request');
    await refused(() => grant(db, O, { user: B, ref: cohort.id, reason: ' ' }), '22023', 'invalid_request');
    await refused(() => grant(db, O, { user: B, ref: cohort.id, until: at(-1) }), '22023', 'invalid_period');
    await refused(() => grant(db, O, { user: B, ref: cohort.id, from: at(48), until: at(24) }), '22023', 'invalid_period');
    await refused(() => grant(db, O, { user: N, ref: cohort.id }), '22023', 'learner_not_found');
    await refused(() => grant(db, O, { user: Z, ref: cohort.id }), '22023', 'learner_not_found');
    await refused(() => grant(db, O, { user: B, ref: id(77) }), '22023', 'cohort_not_found');
    await refused(() => grant(db, O, { user: B, kind: 'course', ref: 'video-fixture' }), '22023', 'course_not_found');
    await refused(() => grant(db, O, { user: U, ref: cohort.id }), '22023', 'teacher_cannot_enroll_own_cohort');
    const course = await grant(db, O, { user: B, kind: 'course', ref: COURSE, source: 'owner_grant' });
    assert.deepEqual([course.subject_kind, course.course_item_id, course.cohort_id, course.state, course.source], ['course', COURSE, null, 'active', 'owner_grant']);
    await refused(() => grant(db, O, { user: B, kind: 'course', ref: COURSE }), 'PT409', 'entitlement_exists');
  } finally { await db.close(); }
});

test('grants are idempotent, one per learner and cohort, and respect capacity; PT 1-1 seats one; closed cohorts take nobody', async () => {
  const { db } = await fixture();
  try {
    const group = await cohortSave(db, O, { max: 2 });
    const k = key();
    const first = await grant(db, O, { user: A, ref: group.id, key: k });
    const again = await grant(db, O, { user: A, ref: group.id, key: k });
    assert.deepEqual([first.replayed, again.replayed, again.id], [false, true, first.id], 'same key, same request: same row');
    await refused(() => grant(db, O, { user: B, ref: group.id, key: k }), 'PT409', 'idempotency_key_reused');
    await refused(() => grant(db, O, { user: A, ref: group.id }), 'PT409', 'entitlement_exists');
    await grant(db, O, { user: B, ref: group.id });
    await refused(() => grant(db, O, { user: C, ref: group.id }), 'PT409', 'cohort_full');
    await refused(() => cohortSave(db, O, { id: group.id, max: 1, rev: 1 }), 'PT409', 'cohort_over_capacity');
    const pt = await cohortSave(db, O, { kind: 'pt_1_1', title: 'Fictional PT' });
    await grant(db, O, { user: C, ref: pt.id });
    await refused(() => grant(db, O, { user: A, ref: pt.id }), 'PT409', 'cohort_full');
    const owner = await ownerRead(db, O, null, group.id);
    assert.deepEqual(owner.entitlements.map(e => e.user_id).sort(), [A, B].sort());
    // An expired seat does not count; reviving it checks capacity again.
    await revoke(db, O, first.id, 1);
    const b2 = await grant(db, O, { user: A, ref: group.id, from: at(-240), until: at(1) });
    await asAdmin(db, () => db.query(`update private.mcy_entitlements set valid_until = now() - interval '1 hour' where id = $1`, [b2.id]));
    const c2 = await grant(db, O, { user: C, ref: group.id });
    await refused(() => update(db, O, b2.id, at(500), 1), 'PT409', 'cohort_full');
    await revoke(db, O, c2.id, 1);
    const revived = await update(db, O, b2.id, at(500), 1);
    assert.deepEqual([revived.state, revived.revision], ['active', 2]);
    await refused(() => update(db, O, b2.id, at(600), 1), 'PT409', 'stale_revision');
    await refused(() => update(db, O, b2.id, at(-2), 2), '22023', 'invalid_period');
    const ended = await update(db, O, b2.id, null, 2);
    assert.equal(ended.valid_until, null, 'empty end date = no expiry');
    // Closing a cohort stops new grants and further edits.
    await cohortSave(db, O, { id: group.id, max: 2, status: 'finished', rev: 1 });
    await refused(() => grant(db, O, { user: C, ref: group.id }), 'PT409', 'cohort_closed');
    await refused(() => cohortSave(db, O, { id: group.id, max: 2, status: 'open', rev: 2 }), 'PT409', 'cohort_closed');
  } finally { await db.close(); }
});

test('learners see only their own entitlements; a teacher sees only own cohorts and only learners with current teacher_sharing', async () => {
  const { db } = await fixture();
  try {
    const { cohort, ent } = await classWithA(db);
    const other = await cohortSave(db, O, { teacher: U, title: 'Fictional class of U' });
    await grant(db, O, { user: B, ref: other.id });
    const a = await mine(db, A);
    assert.equal(a.entitlements.length, 1);
    assert.deepEqual([a.entitlements[0].id, a.entitlements[0].state, a.entitlements[0].cohort.title, a.entitlements[0].cohort.teacher_name],
      [ent.id, 'active', 'Fictional group class', 'Fictional Teacher T']);
    assert.equal(a.entitlements[0].cohort.sessions.length, 1);
    const aText = JSON.stringify(a);
    for (const leak of [B, URL, 'meet.example', 'reason', 'granted_by', 'Fictional transfer', 'user_id', 'roster']) assert.ok(!aText.includes(leak), `learner read leaks ${leak}`);
    assert.deepEqual((await mine(db, C)).entitlements, [], 'a learner with nothing sees nothing');
    assert.ok(!JSON.stringify(await mine(db, B)).includes(A), 'B never sees A');
    await refused(() => staffRead(db, A), '42501', 'staff_required');
    await refused(() => staffRead(db, E), '42501', 'staff_required');
    await refused(() => mine(db, Z), '42501', 'actor_required');

    // Teacher T: own cohort only; A hidden until A shares with teachers at the current version.
    let t = await staffRead(db, T);
    assert.deepEqual(t.cohorts.map(c => c.id), [cohort.id]);
    assert.deepEqual([t.cohorts[0].enrolled_count, t.cohorts[0].hidden_count, t.cohorts[0].roster.length], [1, 1, 0]);
    await share(db, A, 'granted', 'teacher-sharing-review-0.0');
    t = await staffRead(db, T);
    assert.equal(t.cohorts[0].roster.length, 0, 'an old consent version does not count');
    await share(db, A, 'granted');
    t = await staffRead(db, T);
    assert.deepEqual(t.cohorts[0].roster.map(r => [r.entitlement_id, r.display_name, r.state]), [[ent.id, 'Fictional Learner A', 'active']]);
    const tText = JSON.stringify(t);
    for (const leak of [A, B, URL, 'example.test', 'Fictional transfer', 'Fictional class of U']) assert.ok(!tText.includes(leak), `teacher read leaks ${leak}`);
    await share(db, A, 'revoked');
    t = await staffRead(db, T);
    assert.deepEqual([t.cohorts[0].roster.length, t.cohorts[0].hidden_count], [0, 1], 'withdrawing consent hides the learner at once');
    const u = await staffRead(db, U);
    assert.deepEqual(u.cohorts.map(c => c.id), [other.id], 'the other teacher sees only their own cohort');
    // Owner sees every cohort and the full roster, with or without sharing.
    const o = await staffRead(db, O);
    assert.equal(o.cohorts.length, 2);
    const oc = o.cohorts.find(c => c.id === cohort.id);
    assert.deepEqual(oc.roster.map(r => [r.user_id, r.teacher_sharing]), [[A, false]]);
    // A changed sharing version in settings hides learners who agreed to the old text.
    await share(db, A, 'granted');
    await settingsSet(db, O, true, 2, 'teacher-sharing-review-0.2');
    assert.equal((await staffRead(db, T)).cohorts[0].roster.length, 0);
    // Switch off: learners and teachers read nothing; the Owner still can.
    await settingsSet(db, O, false, 3);
    assert.deepEqual(await mine(db, A), { enabled: false, entitlements: [] });
    assert.deepEqual(await staffRead(db, T), { enabled: false, role: 'teacher' });
    assert.equal((await staffRead(db, O)).cohorts.length, 2);
    await refused(() => settingsSet(db, O, true, 3), 'PT409', 'stale_revision');
  } finally { await db.close(); }
});

test('only an enrolled learner in force, the cohort teacher and the Owner get the meeting link; revoke and expiry take it away', async () => {
  const { db } = await fixture();
  try {
    const { cohort, ent, s1 } = await classWithA(db);
    assert.deepEqual([s1.seq, s1.status, s1.has_link, 'meeting_url' in s1], [1, 'scheduled', true, false]);
    assert.equal((await link(db, A, s1.id)).meeting_url, URL);
    assert.equal((await link(db, T, s1.id)).meeting_url, URL);
    assert.equal((await link(db, O, s1.id)).meeting_url, URL);
    for (const actor of [B, C, U, E, N]) await refused(() => link(db, actor, s1.id), '42501', 'meeting_link_not_allowed');
    await refused(() => link(db, A, id(4242)), '42501', 'meeting_link_not_allowed');
    await refused(() => link(db, Z, s1.id), '42501', 'actor_required');
    // Sessions: the cohort's teacher may add one; another teacher, a learner and an ended teacher may not.
    const s2 = await sessionSave(db, T, { cohort: cohort.id, at: at(96) });
    assert.deepEqual([s2.seq, s2.has_link], [2, false]);
    await refused(() => link(db, A, s2.id), '42501', 'meeting_link_not_allowed');
    await refused(() => sessionSave(db, U, { cohort: cohort.id, at: at(96) }), '22023', 'cohort_not_found');
    await refused(() => sessionSave(db, A, { cohort: cohort.id, at: at(96) }), '42501', 'staff_required');
    await refused(() => sessionSave(db, E, { cohort: cohort.id, at: at(96) }), '42501', 'staff_required');
    await refused(() => sessionSave(db, O, { cohort: cohort.id, at: at(-1) }), '22023', 'invalid_time');
    await refused(() => sessionSave(db, O, { cohort: cohort.id, at: at(5), url: 'http://plain.example.test/x' }), '22023', 'invalid_request');
    await refused(() => sessionSave(db, O, { cohort: cohort.id, at: at(5), url: 'https://meet.example.test/' + 'x'.repeat(480) }), '22023', 'invalid_request');
    await refused(() => sessionSave(db, O, { cohort: cohort.id, at: at(5), url: 'https://meet.example.test/a b' }), '22023', 'invalid_request');
    // Meeting link shape: printable ASCII only, no userinfo, no localhost, no IP literal (private or not).
    const badUrls = [
      'https://meet.example.test/a b', 'https://meet.example.test/‮abc', 'https://meet.examрle.test/x',
      'https://good@evil', 'https://good@evil.example.test/x', 'https://a:b@meet.example.test/x',
      'https://localhost/x', 'https://LOCALHOST:8443/x', 'https://app.localhost/x', 'https://localhost./x',
      'https://127.0.0.1/x', 'https://10.0.0.5/x', 'https://192.168.1.10/x', 'https://172.16.0.1/x', 'https://172.31.255.255/x',
      'https://169.254.169.254/latest', 'https://[::1]/x', 'https://[fd00::1]/x', 'https://0x7f.1/x', 'https://2130706433/x',
      'https://meet.example.test:99999/x', 'https://meet.example.test\\@evil.example.test/', 'https:///x'];
    for (const bad of badUrls) {
      await refused(() => sessionSave(db, O, { cohort: cohort.id, at: at(5), url: bad }), '22023', 'invalid_request');
    }
    await asAdmin(db, async () => {
      for (const bad of badUrls) assert.equal((await one(db, 'select private.mcy_live_meeting_url_ok($1) as v', [bad])).v, false, bad);
      for (const good of [URL, 'https://meet.example.test:8443/abc?pwd=x#y', 'https://Zoom.Example.Test/j/123']) {
        assert.equal((await one(db, 'select private.mcy_live_meeting_url_ok($1) as v', [good])).v, true, good);
      }
      // The table check holds even for a write that skips the RPC.
      await assert.rejects(db.query('insert into private.mcy_live_meeting_links (session_id, meeting_url) values ($1, $2)', [s2.id, 'https://10.0.0.5/x']), e => e.code === '23514');
    });
    await refused(() => sessionSave(db, O, { cohort: cohort.id, at: at(5), minutes: 5 }), '22023', 'invalid_request');
    const s2l = await sessionSave(db, T, { id: s2.id, at: s2.starts_at, url: URL, rev: 1 });
    assert.deepEqual([s2l.has_link, s2l.changed, s2l.status, s2l.revision], [true, true, 'scheduled', 2]);
    assert.equal((await link(db, A, s2.id)).meeting_url, URL);
    const removed = await sessionSave(db, O, { id: s2.id, at: s2.starts_at, url: '', rev: 2 });
    assert.deepEqual([removed.has_link, removed.revision], [false, 3]);
    await refused(() => link(db, T, s2.id), '42501', 'meeting_link_not_allowed');
    // Expiry on the server clock.
    await asAdmin(db, () => db.query(`update private.mcy_entitlements set valid_until = now() + interval '1 minute' where id = $1`, [ent.id]));
    assert.equal((await link(db, A, s1.id)).meeting_url, URL);
    await asAdmin(db, () => db.query(`update private.mcy_entitlements set valid_until = valid_from + interval '1 millisecond' where id = $1`, [ent.id]));
    await refused(() => link(db, A, s1.id), '42501', 'meeting_link_not_allowed');
    const expired = await mine(db, A);
    assert.deepEqual([expired.entitlements[0].state, expired.entitlements[0].cohort], ['expired', null], 'an expired learner keeps the record, not the schedule');
    const back = await update(db, O, ent.id, at(240), 1);
    assert.equal(back.state, 'active');
    assert.equal((await link(db, A, s1.id)).meeting_url, URL);
    // A grant that starts later gives the schedule but not the link yet.
    const later = await grant(db, O, { user: B, ref: cohort.id, from: at(24), until: at(400) });
    assert.equal(later.state, 'scheduled');
    assert.equal((await mine(db, B)).entitlements[0].cohort.sessions.length, 2);
    await refused(() => link(db, B, s1.id), '42501', 'meeting_link_not_allowed');
    // Revoke: gone at once, revoke is final.
    const gone = await revoke(db, O, ent.id, 2);
    assert.deepEqual([gone.status, gone.state, gone.revision], ['revoked', 'revoked', 3]);
    await refused(() => link(db, A, s1.id), '42501', 'meeting_link_not_allowed');
    await refused(() => revoke(db, O, ent.id, 3), 'PT409', 'entitlement_revoked');
    await refused(() => update(db, O, ent.id, at(500), 3), 'PT409', 'entitlement_revoked');
    assert.equal((await mine(db, A)).entitlements[0].cohort, null);
    const fresh = await grant(db, O, { user: A, ref: cohort.id });
    assert.notEqual(fresh.id, ent.id, 'enrolling again makes a new row');
    // Switch off: no links for learners or teachers; the Owner keeps access.
    await settingsSet(db, O, false, 2);
    await refused(() => link(db, A, s1.id), '42501', 'feature_disabled');
    await refused(() => link(db, T, s1.id), '42501', 'feature_disabled');
    await refused(() => sessionSave(db, T, { cohort: cohort.id, at: at(96) }), '42501', 'feature_disabled');
    assert.equal((await link(db, O, s1.id)).meeting_url, URL);
  } finally { await db.close(); }
});

test('rescheduling: a reason is required, a teacher must move a session more than 24 hours ahead, held and cancelled are final', async () => {
  const { db } = await fixture();
  try {
    const { cohort, s1 } = await classWithA(db);
    await refused(() => sessionSave(db, T, { id: s1.id, at: at(80), rev: 1 }), '22023', 'reason_required');
    const moved = await sessionSave(db, T, { id: s1.id, at: at(80), minutes: 75, reason: 'Teacher travel (fictional)', rev: 1 });
    assert.deepEqual([moved.status, moved.duration_minutes, moved.revision, moved.status_reason, moved.has_link], ['rescheduled', 75, 2, 'Teacher travel (fictional)', true]);
    await refused(() => sessionSave(db, T, { id: s1.id, at: at(90), reason: 'Again', rev: 1 }), 'PT409', 'stale_revision');
    await refused(() => sessionSave(db, U, { id: s1.id, at: at(90), reason: 'Not mine', rev: 2 }), '22023', 'session_not_found');
    const noop = await sessionSave(db, T, { id: s1.id, at: moved.starts_at, minutes: 75, rev: 2 });
    assert.deepEqual([noop.changed, noop.revision], [false, 2], 'no change, no new revision');
    // A session two hours away: the teacher may not move it, the Owner may.
    const soon = await sessionSave(db, O, { cohort: cohort.id, at: at(2), url: URL });
    await refused(() => sessionSave(db, T, { id: soon.id, at: at(30), reason: 'Late notice', rev: 1 }), 'PT409', 'reschedule_notice_too_short');
    const ownerMove = await sessionSave(db, O, { id: soon.id, at: at(30), reason: 'Owner moved it', rev: 1 });
    assert.equal(ownerMove.status, 'rescheduled');
    // A learner sees the new time, not the reason.
    const a = await mine(db, A);
    const seen = a.entitlements[0].cohort.sessions.find(x => x.id === s1.id);
    assert.deepEqual([seen.status, seen.starts_at, 'status_reason' in seen], ['rescheduled', moved.starts_at, false]);
    // Held only after it started; cancel needs a reason; both are final; a cancelled session has no link.
    await refused(() => setStatus(db, T, s1.id, 'held', 2), 'PT409', 'session_not_started');
    await refused(() => setStatus(db, T, s1.id, 'cancelled', 2), '22023', 'reason_required');
    await refused(() => setStatus(db, U, s1.id, 'cancelled', 2, 'Not mine'), '22023', 'session_not_found');
    await refused(() => setStatus(db, A, s1.id, 'cancelled', 2, 'Learner'), '42501', 'staff_required');
    await refused(() => setStatus(db, T, s1.id, 'skipped', 2, 'x'), '22023', 'invalid_request');
    const cancelled = await setStatus(db, T, s1.id, 'cancelled', 2, 'Teacher unwell (fictional)');
    assert.deepEqual([cancelled.status, cancelled.revision], ['cancelled', 3]);
    await refused(() => link(db, A, s1.id), '42501', 'meeting_link_not_allowed');
    await refused(() => sessionSave(db, O, { id: s1.id, at: at(100), reason: 'Reopen', rev: 3 }), 'PT409', 'session_closed');
    await refused(() => setStatus(db, O, s1.id, 'held', 3), 'PT409', 'session_closed');
    await asAdmin(db, () => db.query(`update private.mcy_live_sessions set starts_at = now() - interval '1 hour' where id = $1`, [soon.id]));
    const held = await setStatus(db, T, soon.id, 'held', 2);
    assert.equal(held.status, 'held');
    await refused(() => setStatus(db, T, soon.id, 'cancelled', 3, 'Too late'), 'PT409', 'session_closed');
    await asAdmin(db, async () => {
      await assert.rejects(db.query(`update private.mcy_live_sessions set starts_at = now() where id = $1`, [s1.id]), /session_change_not_allowed/);
      await assert.rejects(db.query(`delete from private.mcy_live_sessions where id = $1`, [soon.id]), /session_change_not_allowed/);
      await assert.rejects(db.query(`delete from private.mcy_live_cohorts where id = $1`, [cohort.id]), /cohort_change_not_allowed/);
    });
  } finally { await db.close(); }
});

test('quotas: Owner grants and link reads per 24 hours answer PT429', async () => {
  const { db } = await fixture();
  try {
    const { cohort, s1 } = await classWithA(db);
    await asAdmin(db, () => db.query('update private.mcy_live_settings set owner_grant_daily_limit = 2, link_read_daily_limit = 2'));
    await grant(db, O, { user: B, ref: cohort.id });
    const k = key();
    await refused(() => grant(db, O, { user: C, ref: cohort.id, key: k }), 'PT429', 'entitlement_limit_reached');
    await link(db, A, s1.id);
    await link(db, A, s1.id);
    await refused(() => link(db, A, s1.id), 'PT429', 'link_limit_reached');
    assert.equal((await link(db, B, s1.id)).meeting_url, URL, 'the limit is per person');
    for (let i = 0; i < 3; i += 1) await link(db, O, s1.id);
  } finally { await db.close(); }
});

test('the audit log records every change without links, emails or learner ids; guards and account deletion behave', async () => {
  const { db } = await fixture();
  try {
    const { cohort, ent, s1 } = await classWithA(db);
    await share(db, A, 'granted');
    const m = await sessionSave(db, T, { id: s1.id, at: at(80), reason: 'Moved (fictional)', rev: 1 });
    await sessionSave(db, T, { id: s1.id, at: m.starts_at, minutes: m.duration_minutes, url: 'https://meet.example.test/new-link-xyz', rev: 2 });
    await link(db, A, s1.id);
    await update(db, O, ent.id, at(500), 1);
    await revoke(db, O, ent.id, 2);
    const s2 = await sessionSave(db, O, { cohort: cohort.id, at: at(100) });
    await setStatus(db, O, s2.id, 'cancelled', 1, 'Holiday (fictional)');
    await cohortSave(db, O, { id: cohort.id, max: 10, rev: 1 });
    const rows = await audits(db);
    const count = Object.fromEntries([...new Set(rows.map(r => r.action))].map(a => [a, rows.filter(r => r.action === a).length]));
    assert.deepEqual(count, { 'live.settings_update': 1, 'live.cohort_create': 1, 'entitlement.grant': 1, 'live.session_create': 2,
      'live.session_reschedule': 1, 'live.session_link_set': 1, 'live.meeting_link_read': 1, 'entitlement.update': 1, 'entitlement.revoke': 1,
      'live.session_cancel': 1, 'live.cohort_update': 1 });
    const byAction = a => rows.find(r => r.action === a);
    assert.deepEqual([byAction('entitlement.grant').actor_id, byAction('entitlement.grant').object_id, byAction('entitlement.grant').reason], [O, ent.id, 'Fictional transfer noted']);
    assert.equal(byAction('live.session_reschedule').actor_id, T);
    assert.equal(byAction('live.session_reschedule').metadata.by_role, 'teacher');
    assert.equal(byAction('live.meeting_link_read').actor_id, A);
    assert.equal(byAction('live.session_cancel').metadata.late_notice, false);
    const meta = JSON.stringify(rows.map(r => r.metadata));
    for (const leak of [A, B, C, 'https://', 'example.test', '@']) assert.ok(!meta.includes(leak), `audit metadata leaks ${leak}`);
    const read = await auditRead(db, O, 3);
    assert.equal(read.events.length, 3, 'the Owner can read the log, newest first');
    // Guards: no change of who/what/source in place; a revoked row stays revoked.
    await asAdmin(db, async () => {
      await assert.rejects(db.query('update private.mcy_entitlements set user_id = $1 where id = $2', [B, ent.id]), /entitlement_change_not_allowed/);
      await assert.rejects(db.query(`update private.mcy_entitlements set source = 'play' where id = $1`, [ent.id]), /entitlement_change_not_allowed/);
      await assert.rejects(db.query(`update private.mcy_entitlements set status = 'active', revoked_at = null where id = $1`, [ent.id]), /entitlement_change_not_allowed/);
      await assert.rejects(db.query(`update private.mcy_live_cohorts set kind = 'pt_1_1', max_learners = 1 where id = $1`, [cohort.id]), /cohort_change_not_allowed/);
      // A teacher with a cohort cannot disappear underneath it (ON DELETE RESTRICT answers 23001 restrict_violation).
      await assert.rejects(db.query('delete from auth.users where id = $1', [T]), e => e.code === '23001' && /mcy_live_cohorts_teacher_id_fkey/.test(e.message));
      // TRUNCATE skips row triggers, so each table refuses it at statement level, even for the table owner running this block.
      assert.equal((await one(db, `select pg_get_userbyid(c.relowner) = current_user as v from pg_class c where c.oid = 'private.mcy_entitlements'::regclass`)).v, true, 'runs as the table owner');
      for (const t of newTables) {
        await assert.rejects(db.query(`truncate private.${t} cascade`), e => e.code === '42501' && e.message === 'truncate_not_allowed', t);
      }
      assert.ok((await one(db, 'select count(*)::int as v from private.mcy_entitlements')).v > 0, 'rows survive the refused truncate');
    });
    // The learner deletes their own account: entitlements go, the audit trail stays without them.
    const again = await grant(db, O, { user: A, ref: cohort.id });
    await db.exec(`set role authenticated; set request.jwt.claim.sub='${A}'; set request.jwt.claim.role='authenticated';`);
    await db.query(`select public.delete_my_account('DELETE_MY_ACCOUNT')`);
    await db.exec('set role service_role;');
    await asAdmin(db, async () => {
      assert.equal((await one(db, 'select count(*)::int as v from private.mcy_entitlements where user_id = $1', [A])).v, 0);
      assert.equal((await one(db, `select count(*)::int as v from private.audit_events where object_id = $1 and action = 'entitlement.grant'`, [again.id])).v, 1);
      assert.equal((await one(db, 'select count(*)::int as v from private.audit_events where actor_id = $1', [A])).v, 0, 'the learner is no longer named as actor');
    });
    assert.equal((await staffRead(db, O)).cohorts[0].enrolled_count, 0);
  } finally { await db.close(); }
});
