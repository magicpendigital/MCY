// Replays the migration chain applied on mcy-staging (through 20261202163418_teacher_certificates_public.sql) and then the LOCAL DRAFT
// 20261204000000_entitlements_and_cohorts.sql LAST, with fictional platform scaffolding and fictional people (example.test).
// F0 + LC0 (plan plans/active/2026-12-04-f0-lc0-entitlements-cohorts.md, R3; Owner decisions 3/12 (a)-(g) and QC B3 in
// plans/active/2026-12-04-lc0-backend.md): one entitlements table, PT 1-1 / group cohorts, sessions with a 24-hour teacher notice and
// no overlap, automatic end dates, a meeting link only enrolled learners can read inside a time window, teacher_sharing enforced for
// teachers, audit for every change and every refused link read.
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
const NOTE = 'Fictional private note about a transfer';
const newNames = ['mcy_live_', 'mcy_entitlement', 'mcy_owner_live_', 'mcy_owner_entitlement', 'mcy_my_entitlements'];
const newTables = ['mcy_live_settings', 'mcy_live_cohorts', 'mcy_live_sessions', 'mcy_live_meeting_links', 'mcy_entitlements'];
const services = ['public.mcy_owner_live_settings_set(uuid,boolean,text,integer,integer,integer,integer,integer)',
  'public.mcy_owner_live_cohort_save(uuid,uuid,text,text,uuid,integer,text,integer,integer,text,integer)',
  'public.mcy_owner_entitlement_grant(uuid,uuid,text,text,text,timestamptz,text,timestamptz,text,text,text)',
  'public.mcy_owner_entitlement_update(uuid,uuid,text,timestamptz,text,text,integer)', 'public.mcy_owner_entitlement_revoke(uuid,uuid,text,text,integer)',
  'public.mcy_owner_entitlements_read(uuid,uuid,uuid)', 'public.mcy_owner_live_audit_read(uuid,integer)',
  'public.mcy_live_session_save(uuid,uuid,uuid,timestamptz,integer,text,text,integer)',
  'public.mcy_live_session_set_status(uuid,uuid,text,text,integer)', 'public.mcy_live_staff_read(uuid)', 'public.mcy_my_entitlements(uuid)',
  'public.mcy_live_meeting_link(uuid,uuid)'];

const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
const asAdmin = async (db, fn) => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };
const at = hours => new Date(Date.now() + hours * 3600e3).toISOString();
const plus = (iso, hours) => new Date(Date.parse(iso) + hours * 3600e3).toISOString();
const near = (actual, expected, message) => assert.ok(Math.abs(Date.parse(actual) - Date.parse(expected)) < 1000, `${message}: ${actual} vs ${expected}`);
let keyN = 0;
const key = () => `fixture-key-${String(++keyN).padStart(6, '0')}`;

// RPC wrappers (the Edge Functions make the same calls with the actor taken from the caller's JWT).
const settingsSet = (db, a, enabled, rev, o = {}) => q(db, 'select public.mcy_owner_live_settings_set($1::uuid,$2::boolean,$3,$4::int,$5::int,$6::int,$7::int,$8::int) as v',
  [a, enabled, o.version ?? null, o.open ?? null, o.close ?? null, o.grants ?? null, o.links ?? null, rev]);
// A new PT 1-1 cohort gets 4 paid sessions unless o.paid says otherwise (QC B-2: required for PT 1-1); o.maxDays = auto_max_days.
const cohortSave = (db, a, o = {}) => q(db, 'select public.mcy_owner_live_cohort_save($1::uuid,$2::uuid,$3,$4,$5::uuid,$6::int,$7,$8::int,$9::int,$10,$11::int) as v',
  [a, o.id ?? null, o.kind ?? 'group', o.title ?? 'Fictional group class', o.teacher ?? T, o.max ?? null, o.course ?? null,
    o.paid !== undefined ? o.paid : (o.kind === 'pt_1_1' && !o.id ? 4 : null), o.maxDays ?? null, o.status ?? 'open', o.rev ?? 0]);
const grant = (db, a, o) => q(db, 'select public.mcy_owner_entitlement_grant($1::uuid,$2::uuid,$3,$4,$5,$6::timestamptz,$7,$8::timestamptz,$9,$10,$11) as v',
  [a, o.user, o.kind ?? 'cohort', o.ref, o.source ?? 'manual_transfer', o.from ?? null, o.mode ?? (o.until ? 'date' : 'none'), o.until ?? null,
    o.reason ?? 'bank_transfer', o.note ?? null, o.key ?? key()]);
const update = (db, a, eid, until, rev, o = {}) => q(db, 'select public.mcy_owner_entitlement_update($1::uuid,$2::uuid,$3,$4::timestamptz,$5,$6,$7::int) as v',
  [a, eid, o.mode ?? (until ? 'date' : 'none'), until, o.reason ?? 'extension', o.note ?? null, rev]);
const revoke = (db, a, eid, rev, reason = 'refund', note = null) => q(db, 'select public.mcy_owner_entitlement_revoke($1::uuid,$2::uuid,$3,$4,$5::int) as v', [a, eid, reason, note, rev]);
const ownerRead = (db, a, user = null, cohort = null) => q(db, 'select public.mcy_owner_entitlements_read($1::uuid,$2::uuid,$3::uuid) as v', [a, user, cohort]);
const auditRead = (db, a, limit = 500) => q(db, 'select public.mcy_owner_live_audit_read($1::uuid,$2::int) as v', [a, limit]);
const sessionSave = (db, a, o) => q(db, 'select public.mcy_live_session_save($1::uuid,$2::uuid,$3::uuid,$4::timestamptz,$5::int,$6,$7,$8::int) as v',
  [a, o.id ?? null, o.cohort ?? null, o.at, o.minutes ?? 60, o.url === undefined ? null : o.url, o.reason ?? null, o.rev ?? 0]);
const setStatus = (db, a, sid, status, rev, reason = null) => q(db, 'select public.mcy_live_session_set_status($1::uuid,$2::uuid,$3,$4,$5::int) as v', [a, sid, status, reason, rev]);
const staffRead = (db, a) => q(db, 'select public.mcy_live_staff_read($1::uuid) as v', [a]);
const mine = (db, a) => q(db, 'select public.mcy_my_entitlements($1::uuid) as v', [a]);
const link = (db, a, sid) => q(db, 'select public.mcy_live_meeting_link($1::uuid,$2::uuid) as v', [a, sid]);
const linkUrl = async (db, a, sid) => { const r = await link(db, a, sid); assert.equal(r.ok, true, `link for ${a}: ${JSON.stringify(r)}`); return r.meeting_url; };
const linkDenied = async (db, a, sid, error) => { const r = await link(db, a, sid); assert.deepEqual([r.ok, r.error, 'meeting_url' in r], [false, error, false], `${a} ${error}`); return r; };
const share = (db, user, action, version = SHARING) => asAdmin(db, () => db.query(`insert into private.consent_events(user_id,purpose,action,policy_version,source,occurred_at)
  values($1,'teacher_sharing',$2,$3,'settings',clock_timestamp())`, [user, action, version]));
const audits = db => asAdmin(db, () => db.query(`select actor_id, action, object_id, outcome, reason, metadata from private.audit_events
  where action like 'entitlement.%' or action like 'live.%' order by occurred_at, created_at`).then(r => r.rows));
const startIn = (db, sid, minutes, duration = 60) => asAdmin(db, () => db.query(
  `update private.mcy_live_sessions set starts_at = now() + make_interval(mins => $2::int), duration_minutes = $3 where id = $1`, [sid, minutes, duration]));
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
// Owner-made group cohort (T teaches) with A enrolled (private note) and one Owner-made session with a link, switch on. By default the
// session starts in 6 minutes, inside the learner link window; { hours } puts it elsewhere.
async function classWithA(db, { max = null, hours = 0.1 } = {}) {
  await enable(db);
  const cohort = await cohortSave(db, O, { max });
  const ent = await grant(db, O, { user: A, ref: cohort.id, note: NOTE });
  const s1 = await sessionSave(db, O, { cohort: cohort.id, at: at(hours), url: URL });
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
    assert.equal((await one(db, `select count(*)::int as v from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and (p.proname like 'mcy_live_%' or p.proname like 'mcy_owner_live_%' or p.proname like 'mcy_owner_entitlement%' or p.proname = 'mcy_my_entitlements')`)).v,
      services.length, 'no stale overload of an old signature is left behind');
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
    assert.equal(helpers.rows.length, 23, 'guards, truncate guard, URL and reason checks, overlap, lock, automatic end date and other private helpers');
    for (const { f, c } of helpers.rows) {
      assert.equal(c, 'search_path=""', f);
      for (const role of ['public', 'anon', 'authenticated', 'service_role']) {
        const r = role === 'public' ? await one(db, `select exists(select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = $1::regprocedure and a.grantee = 0) as v`, [f])
          : await one(db, `select has_function_privilege($1,$2,'EXECUTE') as v`, [role, f]);
        assert.equal(r.v, false, `${f} ${role}`);
      }
    }
    const s = await one(db, `select enabled, teacher_sharing_version as v, owner_grant_daily_limit as g, link_read_daily_limit as l,
      link_open_before_minutes as ob, link_close_after_minutes as ca from private.mcy_live_settings`);
    assert.deepEqual([s.enabled, s.v, s.g, s.l, s.ob, s.ca], [false, SHARING, 100, 60, 15, 30], 'switched off by default; Owner 3/12 quotas and link window');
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

test('QC G-1: the migration refuses to apply where auth.users lacks banned_until or deleted_at', async () => {
  for (const column of ['banned_until', 'deleted_at']) {
    const db = await chainDb();
    try {
      await db.exec(`alter table auth.users drop column ${column};`);
      await assert.rejects(db.exec(read(candidate)), /auth\.users lacks banned_until or deleted_at/);
      assert.equal((await one(db, `select to_regclass('private.mcy_entitlements') is null as v`)).v, true, 'nothing was created');
    } finally { await db.close(); }
  }
});

test('only the Owner runs Owner actions; every other actor is refused, and inputs (reason codes, notes, end-date modes) are checked', async () => {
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
    // Grant inputs. QC B3: only a fixed reason code; free text goes in the optional private note (max 300 characters).
    await refused(() => grant(db, O, { user: B, ref: cohort.id, source: 'play' }), '22023', 'source_not_open');
    await refused(() => grant(db, O, { user: B, ref: cohort.id, source: 'gift' }), '22023', 'invalid_request');
    await refused(() => grant(db, O, { user: B, ref: 'not-a-uuid' }), '22023', 'invalid_request');
    await refused(() => grant(db, O, { user: B, ref: cohort.id, key: 'short' }), '22023', 'invalid_request');
    for (const reason of [' ', 'Fictional free text reason', 'BANK_TRANSFER']) {
      await refused(() => grant(db, O, { user: B, ref: cohort.id, reason }), '22023', 'invalid_request');
    }
    await refused(() => grant(db, O, { user: B, ref: cohort.id, note: 'x'.repeat(301) }), '22023', 'invalid_request');
    await refused(() => grant(db, O, { user: B, ref: cohort.id, mode: 'forever' }), '22023', 'invalid_request');
    await refused(() => grant(db, O, { user: B, ref: cohort.id, mode: 'date' }), '22023', 'invalid_request');
    await refused(() => grant(db, O, { user: B, ref: cohort.id, mode: 'none', until: at(100) }), '22023', 'invalid_request');
    await refused(() => grant(db, O, { user: B, ref: cohort.id, mode: 'auto', until: at(100) }), '22023', 'invalid_request');
    await refused(() => grant(db, O, { user: B, kind: 'course', ref: COURSE, mode: 'auto' }), '22023', 'invalid_request');
    await refused(() => grant(db, O, { user: B, ref: cohort.id, mode: 'auto' }), '22023', 'schedule_required');
    await refused(() => grant(db, O, { user: B, ref: cohort.id, until: at(-1) }), '22023', 'invalid_period');
    await refused(() => grant(db, O, { user: B, ref: cohort.id, from: at(48), until: at(24) }), '22023', 'invalid_period');
    await refused(() => grant(db, O, { user: N, ref: cohort.id }), '22023', 'learner_not_found');
    await refused(() => grant(db, O, { user: Z, ref: cohort.id }), '22023', 'learner_not_found');
    await refused(() => grant(db, O, { user: B, ref: id(77) }), '22023', 'cohort_not_found');
    await refused(() => grant(db, O, { user: B, kind: 'course', ref: 'video-fixture' }), '22023', 'course_not_found');
    await refused(() => grant(db, O, { user: U, ref: cohort.id }), '22023', 'teacher_cannot_enroll_own_cohort');
    const course = await grant(db, O, { user: B, kind: 'course', ref: COURSE, source: 'owner_grant', reason: 'pilot_free', note: '  ' });
    assert.deepEqual([course.subject_kind, course.course_item_id, course.cohort_id, course.state, course.source, course.reason_code, course.note, course.valid_until_mode],
      ['course', COURSE, null, 'active', 'owner_grant', 'pilot_free', null, 'owner'], 'a blank note is no note');
    await refused(() => grant(db, O, { user: B, kind: 'course', ref: COURSE }), 'PT409', 'entitlement_exists');
    // Update and revoke take the same codes.
    await refused(() => update(db, O, ent.id, at(100), 1, { reason: 'Because' }), '22023', 'invalid_request');
    await refused(() => update(db, O, ent.id, null, 1, { mode: 'date' }), '22023', 'invalid_request');
    await refused(() => update(db, O, course.id, null, 1, { mode: 'auto' }), '22023', 'invalid_request');
    await refused(() => revoke(db, O, ent.id, 1, 'Learner asked'), '22023', 'invalid_request');
    await refused(() => revoke(db, O, ent.id, 1, 'learner_request', 'y'.repeat(301)), '22023', 'invalid_request');
    // Settings bounds (rule d minutes, rule f quotas).
    for (const o of [{ open: -1 }, { open: 121 }, { close: -1 }, { close: 241 }, { grants: 0 }, { grants: 1001 }, { links: 0 }, { links: 1001 }, { version: 'Bad Version' }]) {
      await refused(() => settingsSet(db, O, false, 1, o), '22023', 'invalid_request');
    }
    const st = await settingsSet(db, O, false, 1, { open: 0, close: 240, grants: 1000, links: 1 });
    assert.deepEqual([st.link_open_before_minutes, st.link_close_after_minutes, st.owner_grant_daily_limit, st.link_read_daily_limit, st.revision], [0, 240, 1000, 1, 2]);
    const kept = await settingsSet(db, O, false, 2);
    assert.deepEqual([kept.link_open_before_minutes, kept.link_read_daily_limit, kept.revision], [0, 1, 3], 'null keeps a value');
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
    assert.deepEqual([revived.state, revived.revision, revived.valid_until_mode], ['active', 2, 'owner']);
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
    assert.deepEqual(a.link_window, { open_before_minutes: 15, close_after_minutes: 30 }, 'the app can show when the join button opens');
    const aText = JSON.stringify(a);
    for (const leak of [B, URL, 'meet.example', 'reason', 'note', NOTE, 'granted_by', 'user_id', 'roster']) assert.ok(!aText.includes(leak), `learner read leaks ${leak}`);
    assert.deepEqual((await mine(db, C)).entitlements, [], 'a learner with nothing sees nothing');
    assert.ok(!JSON.stringify(await mine(db, B)).includes(A), 'B never sees A');
    await refused(() => staffRead(db, A), '42501', 'staff_required');
    await refused(() => staffRead(db, E), '42501', 'staff_required');
    await refused(() => mine(db, Z), '42501', 'actor_required');

    // Teacher T: own cohort only; A hidden until A shares with teachers at the current version.
    let t = await staffRead(db, T);
    assert.deepEqual(t.cohorts.map(c => c.id), [cohort.id]);
    assert.deepEqual([t.cohorts[0].enrolled_count, t.cohorts[0].hidden_count, t.cohorts[0].roster.length], [1, 1, 0]);
    assert.equal(t.settings, null, 'a teacher does not read the Owner settings');
    await share(db, A, 'granted', 'teacher-sharing-review-0.0');
    t = await staffRead(db, T);
    assert.equal(t.cohorts[0].roster.length, 0, 'an old consent version does not count');
    await share(db, A, 'granted');
    t = await staffRead(db, T);
    assert.deepEqual(t.cohorts[0].roster.map(r => [r.entitlement_id, r.display_name, r.state]), [[ent.id, 'Fictional Learner A', 'active']]);
    const tText = JSON.stringify(t);
    for (const leak of [A, B, URL, 'example.test', NOTE, 'reason_code', 'Fictional class of U']) assert.ok(!tText.includes(leak), `teacher read leaks ${leak}`);
    await share(db, A, 'revoked');
    t = await staffRead(db, T);
    assert.deepEqual([t.cohorts[0].roster.length, t.cohorts[0].hidden_count], [0, 1], 'withdrawing consent hides the learner at once');
    const u = await staffRead(db, U);
    assert.deepEqual(u.cohorts.map(c => c.id), [other.id], 'the other teacher sees only their own cohort');
    // Owner sees every cohort and the full roster, with or without sharing, and the settings with the link window.
    const o = await staffRead(db, O);
    assert.equal(o.cohorts.length, 2);
    assert.deepEqual([o.settings.link_open_before_minutes, o.settings.link_close_after_minutes, o.settings.link_read_daily_limit], [15, 30, 60]);
    const oc = o.cohorts.find(c => c.id === cohort.id);
    assert.deepEqual(oc.roster.map(r => [r.user_id, r.teacher_sharing, r.valid_until_mode]), [[A, false, 'owner']]);
    // A changed sharing version in settings hides learners who agreed to the old text.
    await share(db, A, 'granted');
    await settingsSet(db, O, true, 2, { version: 'teacher-sharing-review-0.2' });
    assert.equal((await staffRead(db, T)).cohorts[0].roster.length, 0);
    // Switch off: learners and teachers read nothing; the Owner still can.
    await settingsSet(db, O, false, 3);
    assert.deepEqual(await mine(db, A), { enabled: false, entitlements: [] });
    assert.deepEqual(await staffRead(db, T), { enabled: false, role: 'teacher' });
    assert.equal((await staffRead(db, O)).cohorts.length, 2);
    await refused(() => settingsSet(db, O, true, 3), 'PT409', 'stale_revision');
  } finally { await db.close(); }
});

test('only an enrolled learner in force, the cohort teacher and the Owner get the meeting link; refusals are answers; revoke and expiry take it away', async () => {
  const { db } = await fixture();
  try {
    const { cohort, ent, s1 } = await classWithA(db);
    assert.deepEqual([s1.seq, s1.status, s1.has_link, 'meeting_url' in s1], [1, 'scheduled', true, false]);
    const ok = await link(db, A, s1.id);
    assert.deepEqual([ok.ok, ok.meeting_url, ok.session_id], [true, URL, s1.id]);
    near(ok.opens_at, plus(s1.starts_at, -0.25), 'opens 15 minutes before');
    near(ok.closes_at, plus(s1.starts_at, 1.5), 'closes 30 minutes after a 60-minute session');
    assert.equal(await linkUrl(db, T, s1.id), URL);
    assert.equal(await linkUrl(db, O, s1.id), URL);
    // Rule e: the learner needs no teacher_sharing for the link (A never shared).
    for (const actor of [B, C, U, E, N]) {
      const r = await linkDenied(db, actor, s1.id, 'meeting_link_not_allowed');
      assert.ok(!('session_id' in r) && !('opens_at' in r), 'a stranger learns nothing about the session');
    }
    await linkDenied(db, A, id(4242), 'meeting_link_not_allowed');
    await linkDenied(db, A, null, 'meeting_link_not_allowed');
    await refused(() => link(db, Z, s1.id), '42501', 'actor_required');
    // Sessions: the cohort's teacher may add one; another teacher, a learner and an ended teacher may not.
    const s2 = await sessionSave(db, T, { cohort: cohort.id, at: at(96) });
    assert.deepEqual([s2.seq, s2.has_link], [2, false]);
    const early = await linkDenied(db, A, s2.id, 'meeting_link_not_open');
    near(early.opens_at, plus(s2.starts_at, -0.25), 'the refusal says when it opens');
    await linkDenied(db, T, s2.id, 'meeting_link_missing');
    await refused(() => sessionSave(db, U, { cohort: cohort.id, at: at(96) }), '22023', 'cohort_not_found');
    await refused(() => sessionSave(db, A, { cohort: cohort.id, at: at(96) }), '42501', 'staff_required');
    await refused(() => sessionSave(db, E, { cohort: cohort.id, at: at(96) }), '42501', 'staff_required');
    await refused(() => sessionSave(db, O, { cohort: cohort.id, at: at(-1) }), '22023', 'invalid_time');
    await refused(() => sessionSave(db, O, { cohort: cohort.id, at: at(5), url: 'http://plain.example.test/x' }), '22023', 'invalid_request');
    await refused(() => sessionSave(db, O, { cohort: cohort.id, at: at(5), url: 'https://meet.example.test/' + 'x'.repeat(480) }), '22023', 'invalid_request');
    // Meeting link shape: printable ASCII only, no userinfo, no localhost, no IP literal (private or not). Rule g: no provider allowlist.
    const badUrls = [
      'https://meet.example.test/a b', 'https://meet.example.test/‮abc', 'https://meet.examрle.test/x',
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
      for (const good of [URL, 'https://meet.example.test:8443/abc?pwd=x#y', 'https://Zoom.Example.Test/j/123', 'https://any-provider.example.org/room']) {
        assert.equal((await one(db, 'select private.mcy_live_meeting_url_ok($1) as v', [good])).v, true, good);
      }
      // The table check holds even for a write that skips the RPC.
      await assert.rejects(db.query('insert into private.mcy_live_meeting_links (session_id, meeting_url) values ($1, $2)', [s2.id, 'https://10.0.0.5/x']), e => e.code === '23514');
    });
    await refused(() => sessionSave(db, O, { cohort: cohort.id, at: at(5), minutes: 5 }), '22023', 'invalid_request');
    const s2l = await sessionSave(db, T, { id: s2.id, at: s2.starts_at, url: URL, rev: 1 });
    assert.deepEqual([s2l.has_link, s2l.changed, s2l.status, s2l.revision], [true, true, 'scheduled', 2]);
    await linkDenied(db, A, s2.id, 'meeting_link_not_open');
    assert.equal(await linkUrl(db, T, s2.id), URL, 'the teacher gets it at any time');
    const removed = await sessionSave(db, O, { id: s2.id, at: s2.starts_at, url: '', rev: 2 });
    assert.deepEqual([removed.has_link, removed.revision], [false, 3]);
    await linkDenied(db, T, s2.id, 'meeting_link_missing');
    // Expiry on the server clock.
    await asAdmin(db, () => db.query(`update private.mcy_entitlements set valid_until = now() + interval '1 minute' where id = $1`, [ent.id]));
    assert.equal(await linkUrl(db, A, s1.id), URL);
    await asAdmin(db, () => db.query(`update private.mcy_entitlements set valid_until = valid_from + interval '1 millisecond' where id = $1`, [ent.id]));
    await linkDenied(db, A, s1.id, 'meeting_link_not_allowed');
    const expired = await mine(db, A);
    assert.deepEqual([expired.entitlements[0].state, expired.entitlements[0].cohort], ['expired', null], 'an expired learner keeps the record, not the schedule');
    const back = await update(db, O, ent.id, at(240), 1);
    assert.equal(back.state, 'active');
    assert.equal(await linkUrl(db, A, s1.id), URL);
    // A grant that starts later gives the schedule but not the link yet.
    const later = await grant(db, O, { user: B, ref: cohort.id, from: at(24), until: at(400) });
    assert.equal(later.state, 'scheduled');
    assert.equal((await mine(db, B)).entitlements[0].cohort.sessions.length, 2);
    await linkDenied(db, B, s1.id, 'meeting_link_not_allowed');
    // Revoke: gone at once, revoke is final.
    const gone = await revoke(db, O, ent.id, 2);
    assert.deepEqual([gone.status, gone.state, gone.revision, gone.revoke_reason_code], ['revoked', 'revoked', 3, 'refund']);
    await linkDenied(db, A, s1.id, 'meeting_link_not_allowed');
    await refused(() => revoke(db, O, ent.id, 3), 'PT409', 'entitlement_revoked');
    await refused(() => update(db, O, ent.id, at(500), 3), 'PT409', 'entitlement_revoked');
    assert.equal((await mine(db, A)).entitlements[0].cohort, null);
    const fresh = await grant(db, O, { user: A, ref: cohort.id });
    assert.notEqual(fresh.id, ent.id, 'enrolling again makes a new row');
    // Switch off: no links for learners or teachers (a raised error, not an audited answer); the Owner keeps access.
    await settingsSet(db, O, false, 2);
    await refused(() => link(db, A, s1.id), '42501', 'feature_disabled');
    await refused(() => link(db, T, s1.id), '42501', 'feature_disabled');
    await refused(() => sessionSave(db, T, { cohort: cohort.id, at: at(96) }), '42501', 'feature_disabled');
    assert.equal(await linkUrl(db, O, s1.id), URL);
  } finally { await db.close(); }
});

test('rule d: a learner gets the link only from 15 minutes before the start until 30 minutes after the end; staff at any time; held, cancelled and closed are refused', async () => {
  const { db } = await fixture();
  try {
    const { cohort, s1 } = await classWithA(db);
    await startIn(db, s1.id, 16);
    const early = await linkDenied(db, A, s1.id, 'meeting_link_not_open');
    assert.ok(Date.parse(early.opens_at) > Date.now(), 'opens in about a minute');
    assert.equal(await linkUrl(db, T, s1.id), URL);
    assert.equal(await linkUrl(db, O, s1.id), URL);
    await startIn(db, s1.id, 14);
    assert.equal(await linkUrl(db, A, s1.id), URL, 'inside the opening window');
    await startIn(db, s1.id, -60 - 29);
    assert.equal(await linkUrl(db, A, s1.id), URL, '29 minutes after a 60-minute session ended');
    await startIn(db, s1.id, -60 - 31);
    const late = await linkDenied(db, A, s1.id, 'meeting_link_closed');
    assert.ok(Date.parse(late.closes_at) < Date.now());
    assert.equal(await linkUrl(db, T, s1.id), URL, 'the teacher still can');
    // The Owner moves the minutes in settings; the learner window follows.
    await settingsSet(db, O, true, 2, { open: 30, close: 0 });
    await startIn(db, s1.id, 16);
    assert.equal(await linkUrl(db, A, s1.id), URL, '30 minutes before now opens it');
    await startIn(db, s1.id, -61);
    await linkDenied(db, A, s1.id, 'meeting_link_closed');
    // Held and cancelled sessions and closed cohorts: refused for everyone.
    await startIn(db, s1.id, -20, 15);
    await setStatus(db, T, s1.id, 'held', 1);
    for (const actor of [A, T, O]) await linkDenied(db, actor, s1.id, 'session_closed');
    const s2 = await sessionSave(db, O, { cohort: cohort.id, at: at(0.1), url: URL });
    assert.equal(await linkUrl(db, A, s2.id), URL);
    await setStatus(db, O, s2.id, 'cancelled', 1, 'Fictional rain');
    await linkDenied(db, A, s2.id, 'session_closed');
    const s3 = await sessionSave(db, O, { cohort: cohort.id, at: at(2), url: URL });
    await cohortSave(db, O, { id: cohort.id, status: 'finished', rev: 1 });
    await linkDenied(db, O, s3.id, 'session_closed');
    // Every refusal is in the audit log as 'denied' with its code and no link; a stranger's refusal names no session.
    const rows = (await audits(db)).filter(r => r.action === 'live.meeting_link_denied');
    assert.ok(rows.length >= 7);
    for (const r of rows) assert.equal(r.outcome, 'denied');
    assert.deepEqual([...new Set(rows.map(r => r.reason))].sort(), ['meeting_link_closed', 'meeting_link_not_open', 'session_closed']);
    assert.ok(!JSON.stringify(rows).includes('https://'));
  } finally { await db.close(); }
});

test('rules a and b: 24-hour teacher notice on add and on the old time of a move (Owner exempt); no overlap per teacher and per cohort', async () => {
  const { db } = await fixture();
  try {
    await enable(db);
    const g = await cohortSave(db, O, { title: 'Fictional group G' });
    const p = await cohortSave(db, O, { kind: 'pt_1_1', title: 'Fictional PT of T' });
    const h = await cohortSave(db, O, { teacher: U, title: 'Fictional group of U' });
    // (a) add.
    await refused(() => sessionSave(db, T, { cohort: g.id, at: at(23) }), 'PT409', 'teacher_notice_24h');
    const sA = await sessionSave(db, T, { cohort: g.id, at: at(25) });
    const soon = await sessionSave(db, O, { cohort: g.id, at: at(2) });
    // (a) move: the OLD time decides; the new time only has to be in the future.
    await refused(() => sessionSave(db, T, { id: soon.id, at: at(48), reason: 'Fictional', rev: 1 }), 'PT409', 'teacher_notice_24h');
    const movedNear = await sessionSave(db, T, { id: sA.id, at: at(5), reason: 'Fictional earlier slot', rev: 1 });
    assert.equal(movedNear.status, 'rescheduled');
    await refused(() => sessionSave(db, T, { id: sA.id, at: at(30), reason: 'Fictional again', rev: 2 }), 'PT409', 'teacher_notice_24h');
    await refused(() => sessionSave(db, T, { id: sA.id, at: at(-1), reason: 'Past', rev: 2 }), '22023', 'invalid_time');
    // (b) same cohort: [starts_at, starts_at + duration) may touch but not overlap; the Owner is bound too.
    await refused(() => sessionSave(db, O, { cohort: g.id, at: at(5.5) }), 'PT409', 'session_overlap');
    await refused(() => sessionSave(db, O, { cohort: g.id, at: at(4.5) }), 'PT409', 'session_overlap');
    await refused(() => sessionSave(db, O, { cohort: g.id, at: movedNear.starts_at, minutes: 15 }), 'PT409', 'session_overlap');
    await sessionSave(db, O, { cohort: g.id, at: plus(movedNear.starts_at, 1) });
    // (b) same teacher, another cohort.
    await refused(() => sessionSave(db, O, { cohort: p.id, at: plus(movedNear.starts_at, 0.25) }), 'PT409', 'session_overlap');
    // Another teacher's cohort at the same time is fine.
    const hs = await sessionSave(db, O, { cohort: h.id, at: movedNear.starts_at });
    // A cancelled session frees its slot.
    await setStatus(db, O, soon.id, 'cancelled', 1, 'Fictional');
    const ps = await sessionSave(db, O, { cohort: p.id, at: soon.starts_at });
    // (b) a move into an overlap is refused.
    await refused(() => sessionSave(db, O, { id: sA.id, at: ps.starts_at, reason: 'Fictional clash', rev: 2 }), 'PT409', 'session_overlap');
    // (b) giving cohort H to T would clash with T's session at the same time; a teacher enrolled in the cohort cannot take it.
    await refused(() => cohortSave(db, O, { id: h.id, title: 'Fictional group of U', teacher: T, rev: 1 }), 'PT409', 'session_overlap');
    await sessionSave(db, O, { id: hs.id, at: plus(hs.starts_at, 48), reason: 'Fictional move', rev: 1 });
    await grant(db, O, { user: C, ref: h.id });
    const moved = await cohortSave(db, O, { id: h.id, title: 'Fictional group of U', teacher: T, rev: 1 });
    assert.equal(moved.teacher_id, T);
    await grant(db, O, { user: U, ref: g.id });
    await refused(() => cohortSave(db, O, { id: g.id, title: 'Fictional group G', teacher: U, rev: 1 }), '22023', 'teacher_enrolled_in_cohort');
    // The audit log has no free-text reason from teachers, only that one was given.
    const rows = await audits(db);
    const reschedule = rows.filter(r => r.action === 'live.session_reschedule');
    assert.ok(reschedule.length >= 2);
    for (const r of reschedule) assert.deepEqual([r.reason, r.metadata.has_reason], [null, true]);
    assert.ok(!JSON.stringify(rows).includes('Fictional earlier slot'));
  } finally { await db.close(); }
});

test('rule c: automatic end dates (PT 1-1 = sessions x 1 week, group = last session + 3 weeks) follow the schedule; the Owner can override', async () => {
  const { db } = await fixture();
  try {
    await enable(db);
    const pt = await cohortSave(db, O, { kind: 'pt_1_1', title: 'Fictional PT', paid: 3 });
    const p1 = await sessionSave(db, O, { cohort: pt.id, at: at(10) });
    await sessionSave(db, O, { cohort: pt.id, at: at(10 + 168) });
    await sessionSave(db, O, { cohort: pt.id, at: at(10 + 336) });
    const e1 = await grant(db, O, { user: A, ref: pt.id, mode: 'auto', reason: 'pilot_free' });
    assert.equal(e1.valid_until_mode, 'auto');
    near(e1.valid_until, plus(p1.starts_at, 3 * 168), 'PT: first session + 3 paid sessions x 7 days');

    const group = await cohortSave(db, O, { title: 'Fictional group', teacher: U });
    await sessionSave(db, O, { cohort: group.id, at: at(10) });
    const g2 = await sessionSave(db, O, { cohort: group.id, at: at(34), minutes: 90 });
    const e2 = await grant(db, O, { user: B, ref: group.id, mode: 'auto' });
    near(e2.valid_until, plus(g2.starts_at, 1.5 + 21 * 24), 'group: end of last session + 21 days');
    const e3 = await grant(db, O, { user: C, ref: group.id, until: at(2000) });
    // Adding a session moves 'auto' rows in force, not Owner dates.
    const g3 = await sessionSave(db, O, { cohort: group.id, at: at(58) });
    let rows = (await ownerRead(db, O, null, group.id)).entitlements;
    const b = rows.find(r => r.id === e2.id), c = rows.find(r => r.id === e3.id);
    near(b.valid_until, plus(g3.starts_at, 1 + 21 * 24), 'recomputed after a new session');
    assert.equal(b.revision, 2);
    near(c.valid_until, e3.valid_until, 'an Owner date is left alone');
    // Moving and cancelling the last session recompute too.
    const g3m = await sessionSave(db, O, { id: g3.id, at: at(70), reason: 'Fictional', rev: 1 });
    near((await ownerRead(db, O, B)).entitlements[0].valid_until, plus(g3m.starts_at, 1 + 21 * 24), 'recomputed after a move');
    await setStatus(db, O, g3.id, 'cancelled', 2, 'Fictional');
    near((await ownerRead(db, O, B)).entitlements[0].valid_until, plus(g2.starts_at, 1.5 + 21 * 24), 'back after a cancel');
    const recompute = (await audits(db)).filter(r => r.action === 'entitlement.auto_recompute');
    assert.equal(recompute.length, 3);
    assert.deepEqual([recompute[0].object_id, recompute[0].metadata.rows], [group.id, 1]);
    // The Owner overrides with a date, then hands it back to the schedule.
    const cur = (await ownerRead(db, O, B)).entitlements[0];
    const fixed = await update(db, O, e2.id, at(3000), cur.revision, { reason: 'schedule_change' });
    assert.equal(fixed.valid_until_mode, 'owner');
    const g4 = await sessionSave(db, O, { cohort: group.id, at: at(80) });
    near((await ownerRead(db, O, B)).entitlements[0].valid_until, fixed.valid_until, 'an override stays');
    const auto = await update(db, O, e2.id, null, fixed.revision, { mode: 'auto', reason: 'correction' });
    assert.equal(auto.valid_until_mode, 'auto');
    near(auto.valid_until, plus(g4.starts_at, 1 + 21 * 24), 'auto again from the current schedule');
    // A spread-out PT schedule never ends before the last session's link window closes.
    const pt2 = await cohortSave(db, O, { kind: 'pt_1_1', title: 'Fictional spread PT', paid: 2 });
    await sessionSave(db, O, { cohort: pt2.id, at: at(200) });
    const far = await sessionSave(db, O, { cohort: pt2.id, at: at(200 + 24 * 20) });
    const e4 = await grant(db, O, { user: B, ref: pt2.id, mode: 'auto' });
    near(e4.valid_until, plus(far.starts_at, 1.5), 'last session end + 30 minutes beats 2 x 7 days');
    // An expired 'auto' row is not revived by a schedule change; only the Owner revives, with the capacity check.
    await asAdmin(db, () => db.query(`update private.mcy_entitlements set valid_until = valid_from + interval '1 millisecond' where id = $1`, [e1.id]));
    await sessionSave(db, O, { cohort: pt.id, at: at(700) });
    assert.equal((await ownerRead(db, O, A, pt.id)).entitlements[0].state, 'expired');
  } finally { await db.close(); }
});

test('QC B-2: no teacher schedule stretches an automatic end date past the Owner limits (paid sessions, auto_max_days); an Owner date still wins', async () => {
  const { db } = await fixture();
  try {
    await enable(db);
    // The Owner's limits are checked: paid_sessions only and always for PT 1-1 (1-200), auto_max_days 7-400 and >= 7 x paid_sessions.
    await refused(() => cohortSave(db, O, { kind: 'pt_1_1', paid: null }), '22023', 'paid_sessions_required');
    for (const o of [{ paid: 3 }, { kind: 'pt_1_1', paid: 0 }, { kind: 'pt_1_1', paid: 201 }, { maxDays: 6 }, { maxDays: 401 }]) {
      await refused(() => cohortSave(db, O, o), '22023', 'invalid_request');
    }
    await refused(() => cohortSave(db, O, { kind: 'pt_1_1', paid: 18 }), '22023', 'auto_max_days_too_short');
    // PT 1-1 with 4 paid sessions: the teacher adds 40 more sessions and the end date does not move.
    const pt = await cohortSave(db, O, { kind: 'pt_1_1', title: 'Fictional PT of four', paid: 4 });
    assert.deepEqual([pt.paid_sessions, pt.auto_max_days], [4, 120]);
    const first = await sessionSave(db, O, { cohort: pt.id, at: at(30) });
    const e = await grant(db, O, { user: A, ref: pt.id, mode: 'auto', reason: 'bank_transfer' });
    near(e.valid_until, plus(first.starts_at, 4 * 168), 'PT: first session + 4 paid x 7 days');
    for (let i = 1; i <= 40; i += 1) await sessionSave(db, T, { cohort: pt.id, at: at(30 + i * 48) });
    let a = (await ownerRead(db, O, A, pt.id)).entitlements[0];
    assert.deepEqual([a.valid_until, a.revision], [e.valid_until, 1], '40 extra teacher sessions leave the end date and the row alone');
    assert.equal((await audits(db)).filter(r => r.action === 'entitlement.auto_recompute').length, 0);
    await refused(() => cohortSave(db, O, { id: pt.id, kind: 'pt_1_1', title: 'Fictional PT of four', paid: 18, rev: 1 }), '22023', 'auto_max_days_too_short');
    // Only the Owner moves it: more paid sessions recompute at once.
    await cohortSave(db, O, { id: pt.id, kind: 'pt_1_1', title: 'Fictional PT of four', paid: 6, rev: 1 });
    a = (await ownerRead(db, O, A, pt.id)).entitlements[0];
    near(a.valid_until, plus(first.starts_at, 6 * 168), 'the Owner raised paid sessions to 6');

    // Group: one session 399 days ahead does not push the date past valid_from + auto_max_days (default 120).
    const group = await cohortSave(db, O, { title: 'Fictional capped group', teacher: U });
    const g1 = await sessionSave(db, O, { cohort: group.id, at: at(30) });
    const eg = await grant(db, O, { user: B, ref: group.id, mode: 'auto' });
    near(eg.valid_until, plus(g1.starts_at, 1 + 21 * 24), 'group: end of last session + 21 days');
    await sessionSave(db, U, { cohort: group.id, at: at(399 * 24) });
    let b = (await ownerRead(db, O, B, group.id)).entitlements[0];
    near(b.valid_until, plus(eg.valid_from, 120 * 24), 'capped at valid_from + 120 days');
    // The Owner lowers the cap: rows in force follow at once.
    await cohortSave(db, O, { id: group.id, title: 'Fictional capped group', teacher: U, maxDays: 60, rev: 1 });
    b = (await ownerRead(db, O, B, group.id)).entitlements[0];
    near(b.valid_until, plus(eg.valid_from, 60 * 24), 'capped at valid_from + 60 days');
    // A date the Owner sets by hand wins: beyond the cap, and untouched by later teacher sessions or a new cap.
    const manual = await update(db, O, eg.id, at(300 * 24), b.revision, { reason: 'extension' });
    assert.equal(manual.valid_until_mode, 'owner');
    await sessionSave(db, U, { cohort: group.id, at: at(398 * 24) });
    await cohortSave(db, O, { id: group.id, title: 'Fictional capped group', teacher: U, maxDays: 30, rev: 2 });
    b = (await ownerRead(db, O, B, group.id)).entitlements[0];
    assert.deepEqual([b.valid_until, b.valid_until_mode, b.revision], [manual.valid_until, 'owner', manual.revision], 'an Owner date is never capped or moved');
    // Closed cohorts keep their limits.
    await cohortSave(db, O, { id: group.id, title: 'Fictional capped group', teacher: U, maxDays: 30, status: 'finished', rev: 3 });
    await asAdmin(db, () => assert.rejects(db.query('update private.mcy_live_cohorts set auto_max_days = 400 where id = $1', [group.id]), /cohort_change_not_allowed/));
  } finally { await db.close(); }
});

test('session status: held only after start, cancel needs a reason, both final; a closed cohort refuses status changes', async () => {
  const { db } = await fixture();
  try {
    const { cohort, s1 } = await classWithA(db, { hours: 72 });
    await refused(() => sessionSave(db, T, { id: s1.id, at: at(80), rev: 1 }), '22023', 'reason_required');
    const moved = await sessionSave(db, T, { id: s1.id, at: at(80), minutes: 75, reason: 'Teacher travel (fictional)', rev: 1 });
    assert.deepEqual([moved.status, moved.duration_minutes, moved.revision, moved.status_reason, moved.has_link], ['rescheduled', 75, 2, 'Teacher travel (fictional)', true]);
    await refused(() => sessionSave(db, T, { id: s1.id, at: at(90), reason: 'Again', rev: 1 }), 'PT409', 'stale_revision');
    await refused(() => sessionSave(db, U, { id: s1.id, at: at(90), reason: 'Not mine', rev: 2 }), '22023', 'session_not_found');
    const noop = await sessionSave(db, T, { id: s1.id, at: moved.starts_at, minutes: 75, rev: 2 });
    assert.deepEqual([noop.changed, noop.revision], [false, 2], 'no change, no new revision');
    const soon = await sessionSave(db, O, { cohort: cohort.id, at: at(2), url: URL });
    await refused(() => sessionSave(db, T, { id: soon.id, at: at(30), reason: 'Late notice', rev: 1 }), 'PT409', 'teacher_notice_24h');
    const ownerMove = await sessionSave(db, O, { id: soon.id, at: at(30), reason: 'Owner moved it', rev: 1 });
    assert.equal(ownerMove.status, 'rescheduled');
    // QC B-3: a teacher cannot cancel inside 24 hours (same code as a late move); the Owner can, and the audit marks it late.
    const late = await sessionSave(db, O, { cohort: cohort.id, at: at(3) });
    await refused(() => setStatus(db, T, late.id, 'cancelled', 1, 'Teacher late cancel (fictional)'), 'PT409', 'teacher_notice_24h');
    const ownerLate = await setStatus(db, O, late.id, 'cancelled', 1, 'Owner late cancel (fictional)');
    assert.equal(ownerLate.status, 'cancelled');
    const lateRow = (await audits(db)).find(r => r.action === 'live.session_cancel' && r.object_id === late.id);
    assert.deepEqual([lateRow.actor_id, lateRow.metadata.late_notice, lateRow.metadata.by_role], [O, true, 'owner']);
    assert.equal((await audits(db)).filter(r => r.action === 'live.session_cancel').length, 1, 'the refused teacher cancel left no row');
    // A learner sees the new time, not the reason.
    const a = await mine(db, A);
    const seen = a.entitlements[0].cohort.sessions.find(x => x.id === s1.id);
    assert.deepEqual([seen.status, seen.starts_at, 'status_reason' in seen], ['rescheduled', moved.starts_at, false]);
    await refused(() => setStatus(db, T, s1.id, 'held', 2), 'PT409', 'session_not_started');
    await refused(() => setStatus(db, T, s1.id, 'cancelled', 2), '22023', 'reason_required');
    await refused(() => setStatus(db, U, s1.id, 'cancelled', 2, 'Not mine'), '22023', 'session_not_found');
    await refused(() => setStatus(db, A, s1.id, 'cancelled', 2, 'Learner'), '42501', 'staff_required');
    await refused(() => setStatus(db, T, s1.id, 'skipped', 2, 'x'), '22023', 'invalid_request');
    const cancelled = await setStatus(db, T, s1.id, 'cancelled', 2, 'Teacher unwell (fictional)');
    assert.deepEqual([cancelled.status, cancelled.revision], ['cancelled', 3]);
    await linkDenied(db, A, s1.id, 'session_closed');
    await refused(() => sessionSave(db, O, { id: s1.id, at: at(100), reason: 'Reopen', rev: 3 }), 'PT409', 'session_closed');
    await refused(() => setStatus(db, O, s1.id, 'held', 3), 'PT409', 'session_closed');
    await asAdmin(db, () => db.query(`update private.mcy_live_sessions set starts_at = now() - interval '1 hour' where id = $1`, [soon.id]));
    const held = await setStatus(db, T, soon.id, 'held', 2);
    assert.equal(held.status, 'held');
    await refused(() => setStatus(db, T, soon.id, 'cancelled', 3, 'Too late'), 'PT409', 'session_closed');
    // QC gap: a finished (or cancelled) cohort refuses status changes on its open sessions.
    const s3 = await sessionSave(db, O, { cohort: cohort.id, at: at(200) });
    await cohortSave(db, O, { id: cohort.id, status: 'finished', rev: 1 });
    await refused(() => setStatus(db, O, s3.id, 'cancelled', 1, 'Fictional'), 'PT409', 'cohort_closed');
    await refused(() => setStatus(db, T, s3.id, 'cancelled', 1, 'Fictional'), 'PT409', 'cohort_closed');
    await asAdmin(db, async () => {
      await assert.rejects(db.query(`update private.mcy_live_sessions set starts_at = now() where id = $1`, [s1.id]), /session_change_not_allowed/);
      await assert.rejects(db.query(`delete from private.mcy_live_sessions where id = $1`, [soon.id]), /session_change_not_allowed/);
      await assert.rejects(db.query(`delete from private.mcy_live_cohorts where id = $1`, [cohort.id]), /cohort_change_not_allowed/);
    });
  } finally { await db.close(); }
});

test('quotas (rule f): Owner grants answer PT429, link reads answer link_limit_reached with one trace a day, and refused link reads count', async () => {
  const { db } = await fixture();
  try {
    const { cohort, s1 } = await classWithA(db);
    await asAdmin(db, () => db.query('update private.mcy_live_settings set owner_grant_daily_limit = 2, link_read_daily_limit = 3'));
    await grant(db, O, { user: B, ref: cohort.id });
    await refused(() => grant(db, O, { user: C, ref: cohort.id }), 'PT429', 'entitlement_limit_reached');
    for (let i = 0; i < 3; i += 1) await linkUrl(db, A, s1.id);
    // QC G-2: over quota is an answer, not a raise; the first one leaves one trace row, later ones none.
    for (let i = 0; i < 4; i += 1) await linkDenied(db, A, s1.id, 'link_limit_reached');
    const limited = (await audits(db)).filter(a => a.action === 'live.meeting_link_limited');
    assert.deepEqual(limited.map(a => [a.actor_id, a.object_id, a.outcome, a.reason, a.metadata]),
      [[A, null, 'denied', 'link_limit_reached', { by_role: 'learner', limit: 3 }]], 'one trace per actor per day, no session id');
    assert.equal((await audits(db)).filter(a => a.actor_id === A && a.action === 'live.meeting_link_denied').length, 0,
      'over-quota answers are not denied rows, so they do not feed the quota');
    assert.equal(await linkUrl(db, B, s1.id), URL, 'the limit is per person');
    // A stranger probing session ids is stopped by the same quota: refusals are logged and counted.
    for (let i = 0; i < 3; i += 1) await linkDenied(db, C, id(9000 + i), 'meeting_link_not_allowed');
    await linkDenied(db, C, s1.id, 'link_limit_reached');
    // Mixed: two refusals and one read use B's quota of three.
    await startIn(db, s1.id, 120);
    await linkDenied(db, B, s1.id, 'meeting_link_not_open');
    await startIn(db, s1.id, 5);
    assert.equal(await linkUrl(db, B, s1.id), URL);
    await linkDenied(db, B, s1.id, 'link_limit_reached');
    for (let i = 0; i < 5; i += 1) await linkUrl(db, O, s1.id);
    assert.deepEqual((await audits(db)).filter(a => a.action === 'live.meeting_link_limited').map(a => a.actor_id).sort(), [A, B, C].sort());
    // The trace window is 24 hours: an older trace no longer suppresses a new one.
    await asAdmin(db, () => db.query(`update private.audit_events set occurred_at = now() - interval '25 hours'
      where actor_id = $1 and action in ('live.meeting_link_limited')`, [A]));
    await linkDenied(db, A, s1.id, 'link_limit_reached');
    assert.equal((await audits(db)).filter(a => a.actor_id === A && a.action === 'live.meeting_link_limited').length, 2);
  } finally { await db.close(); }
});

test('QC gap: a banned or soft-deleted account is refused everywhere, the Owner included', async () => {
  const { db } = await fixture();
  try {
    const { s1 } = await classWithA(db);
    assert.equal(await linkUrl(db, A, s1.id), URL);
    await asAdmin(db, () => db.query(`update auth.users set banned_until = now() + interval '1 day' where id = $1`, [A]));
    await refused(() => link(db, A, s1.id), '42501', 'account_blocked');
    await refused(() => mine(db, A), '42501', 'account_blocked');
    await asAdmin(db, () => db.query(`update auth.users set banned_until = now() - interval '1 minute' where id = $1`, [A]));
    assert.equal(await linkUrl(db, A, s1.id), URL, 'a ban that ended no longer blocks');
    await asAdmin(db, () => db.query(`update auth.users set deleted_at = now() where id = $1`, [T]));
    await refused(() => staffRead(db, T), '42501', 'account_blocked');
    await asAdmin(db, () => db.query(`update auth.users set banned_until = 'infinity' where id = $1`, [O]));
    await refused(() => grant(db, O, { user: B, ref: s1.cohort_id }), '42501', 'account_blocked');
    await refused(() => link(db, O, s1.id), '42501', 'account_blocked');
  } finally { await db.close(); }
});

test('the audit log records every change with reason codes only: no notes, links, emails or learner ids; guards and account deletion behave', async () => {
  const { db } = await fixture();
  try {
    const { cohort, ent, s1 } = await classWithA(db, { hours: 72 });
    await share(db, A, 'granted');
    const m = await sessionSave(db, T, { id: s1.id, at: at(80), reason: 'Moved (fictional)', rev: 1 });
    await sessionSave(db, T, { id: s1.id, at: m.starts_at, minutes: m.duration_minutes, url: 'https://meet.example.test/new-link-xyz', rev: 2 });
    await startIn(db, s1.id, 5);
    await link(db, A, s1.id);
    await update(db, O, ent.id, at(500), 1, { note: 'Second fictional note' });
    await revoke(db, O, ent.id, 2, 'learner_request', 'Third fictional note');
    const s2 = await sessionSave(db, O, { cohort: cohort.id, at: at(100) });
    await setStatus(db, O, s2.id, 'cancelled', 1, 'Holiday (fictional)');
    await cohortSave(db, O, { id: cohort.id, max: 10, rev: 1 });
    const rows = await audits(db);
    const count = Object.fromEntries([...new Set(rows.map(r => r.action))].map(a => [a, rows.filter(r => r.action === a).length]));
    assert.deepEqual(count, { 'live.settings_update': 1, 'live.cohort_create': 1, 'entitlement.grant': 1, 'live.session_create': 2,
      'live.session_reschedule': 1, 'live.session_link_set': 1, 'live.meeting_link_read': 1, 'entitlement.update': 1, 'entitlement.revoke': 1,
      'live.session_cancel': 1, 'live.cohort_update': 1 });
    const byAction = a => rows.find(r => r.action === a);
    assert.deepEqual([byAction('entitlement.grant').actor_id, byAction('entitlement.grant').object_id, byAction('entitlement.grant').reason], [O, ent.id, 'bank_transfer']);
    assert.deepEqual([byAction('entitlement.update').reason, byAction('entitlement.revoke').reason], ['extension', 'learner_request']);
    assert.equal(byAction('entitlement.grant').metadata.has_note, true);
    assert.equal(byAction('live.session_reschedule').actor_id, T);
    assert.equal(byAction('live.session_reschedule').metadata.by_role, 'teacher');
    assert.equal(byAction('live.meeting_link_read').actor_id, A);
    assert.equal(byAction('live.session_cancel').metadata.late_notice, false);
    for (const r of rows) assert.equal(r.outcome, 'success');
    const all = JSON.stringify(rows);
    for (const leak of [NOTE, 'Second fictional note', 'Third fictional note', 'Moved (fictional)', 'Holiday (fictional)']) assert.ok(!all.includes(leak), `audit keeps ${leak}`);
    const meta = JSON.stringify(rows.map(r => r.metadata));
    for (const leak of [A, B, C, 'https://', 'example.test', '@']) assert.ok(!meta.includes(leak), `audit metadata leaks ${leak}`);
    // The note lives on the row, for the Owner only.
    const own = (await ownerRead(db, O, A)).entitlements[0];
    assert.deepEqual([own.note, own.reason_code, own.revoke_reason_code], ['Third fictional note', 'bank_transfer', 'learner_request']);
    const read = await auditRead(db, O, 3);
    assert.equal(read.events.length, 3, 'the Owner can read the log, newest first');
    // Guards: no change of who/what/source/reason in place; a revoked row stays revoked, its note included.
    await asAdmin(db, async () => {
      await assert.rejects(db.query('update private.mcy_entitlements set user_id = $1 where id = $2', [B, ent.id]), /entitlement_change_not_allowed/);
      await assert.rejects(db.query(`update private.mcy_entitlements set source = 'play' where id = $1`, [ent.id]), /entitlement_change_not_allowed/);
      await assert.rejects(db.query(`update private.mcy_entitlements set reason_code = 'gift' where id = $1`, [ent.id]), /entitlement_change_not_allowed/);
      await assert.rejects(db.query(`update private.mcy_entitlements set note = 'Changed' where id = $1`, [ent.id]), /entitlement_change_not_allowed/);
      await assert.rejects(db.query(`update private.mcy_entitlements set status = 'active', revoked_at = null, revoke_reason_code = null where id = $1`, [ent.id]), /entitlement_change_not_allowed/);
      await assert.rejects(db.query(`update private.mcy_live_cohorts set kind = 'pt_1_1', max_learners = 1 where id = $1`, [cohort.id]), /cohort_change_not_allowed/);
      await assert.rejects(db.query(`insert into private.mcy_entitlements (user_id, subject_kind, cohort_id, source, reason_code, idempotency_key)
        values ($1, 'cohort', $2, 'owner_grant', 'Free text', 'fixture-direct-0001')`, [B, cohort.id]), e => e.code === '23514');
      await assert.rejects(db.query(`insert into private.mcy_entitlements (user_id, subject_kind, course_item_id, source, reason_code, valid_until_mode, idempotency_key)
        values ($1, 'course', $2, 'owner_grant', 'gift', 'auto', 'fixture-direct-0002')`, [B, COURSE]), e => e.code === '23514');
      // A teacher with a cohort cannot disappear underneath it (ON DELETE RESTRICT answers 23001 restrict_violation).
      await assert.rejects(db.query('delete from auth.users where id = $1', [T]), e => e.code === '23001' && /mcy_live_cohorts_teacher_id_fkey/.test(e.message));
      // TRUNCATE skips row triggers, so each table refuses it at statement level, even for the table owner running this block.
      assert.equal((await one(db, `select pg_get_userbyid(c.relowner) = current_user as v from pg_class c where c.oid = 'private.mcy_entitlements'::regclass`)).v, true, 'runs as the table owner');
      for (const t of newTables) {
        await assert.rejects(db.query(`truncate private.${t} cascade`), e => e.code === '42501' && e.message === 'truncate_not_allowed', t);
      }
      assert.ok((await one(db, 'select count(*)::int as v from private.mcy_entitlements')).v > 0, 'rows survive the refused truncate');
    });
    // The learner deletes their own account: entitlements and their notes go, the audit trail stays without them.
    const again = await grant(db, O, { user: A, ref: cohort.id, note: 'Fourth fictional note' });
    await db.exec(`set role authenticated; set request.jwt.claim.sub='${A}'; set request.jwt.claim.role='authenticated';`);
    await db.query(`select public.delete_my_account('DELETE_MY_ACCOUNT')`);
    await db.exec('set role service_role;');
    await asAdmin(db, async () => {
      assert.equal((await one(db, 'select count(*)::int as v from private.mcy_entitlements where user_id = $1', [A])).v, 0);
      assert.equal((await one(db, `select count(*)::int as v from private.mcy_entitlements where note like '%fictional note%' or note = $1`, [NOTE])).v, 0, 'no note survives');
      assert.equal((await one(db, `select count(*)::int as v from private.audit_events where object_id = $1 and action = 'entitlement.grant'`, [again.id])).v, 1);
      assert.equal((await one(db, 'select count(*)::int as v from private.audit_events where actor_id = $1', [A])).v, 0, 'the learner is no longer named as actor');
      assert.equal((await one(db, `select count(*)::int as v from private.audit_events where metadata::text like '%fictional note%' or reason like '%fictional note%'`)).v, 0);
    });
    assert.equal((await staffRead(db, O)).cohorts[0].enrolled_count, 0);
  } finally { await db.close(); }
});
