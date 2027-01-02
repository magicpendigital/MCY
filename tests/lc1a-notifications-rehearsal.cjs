// Replays the migration chain applied on mcy-staging (through 20261203141401 LC0, the AI files, early access, feedback, contact copy
// audit, leaver contact and the copy-log viewer), unchanged, then the applied 20261210105531_lc1a_notifications.sql LAST,
// with fictional platform scaffolding and fictional people (example.test).
// Plan: plans/done/2026-12-11-lc1a-notifications-backend.md (R3 backend, slice LC1a of plans/active/2026-12-05-lc1-reminders.md).
// LIMIT: ONE PGlite connection. It proves the actor matrix, the producers (what is created, cancelled, never announced), the
// consent and preference rules, the daily limit and folding, idempotent repeat reads, mark-read on own items only, PT409 on stale
// revisions, the kill switch, retention, account-delete cascade, that payloads and answers hold no email, link, reason or
// unshared name, the privileges (TRUNCATE and PUBLIC included) and the drift guard. It cannot prove concurrent behaviour and it
// supplements, and is not, live Supabase evidence.
// Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH); not in run-suite for that reason.
// Run: MCY_PGLITE_MODULE_PATH=<folder of @electric-sql/pglite> npm run test:lc1a-notifications-rehearsal
const { test, before, after } = require('node:test');
const { assert, read, one, newDb, aiChainFirst, stagingConsentAcl } = require('./support/pglite-chain.cjs');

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
const aiChain = [aiChainFirst, '20261205111355_ai_providers_and_budget.sql', '20261205111434_ai_free_tier_test_consent.sql',
  '20261205111538_ai_layer2_catalog.sql', '20261205111626_ai_free_text_consent.sql'];
// Applied on mcy-staging 9/12 and 10/12.
const applied = ['20261208172747_early_access_programs.sql', '20261208172917_user_feedback.sql', '20261209015848_owner_contact_copy_audit.sql',
  '20261210014754_early_access_leaver_contact_hidden.sql', '20261210014845_owner_contact_copy_log_viewer.sql'];
const candidate = '20261210105531_lc1a_notifications.sql';
// Forward fix of three low findings (local draft, 2/1/2027), applied on top of the candidate.
const fix = '20270102090000_lc1a_low_findings.sql';

const id = n => `1c1a0000-0000-4000-8000-${String(n).padStart(12, '0')}`;
// Owner, cohort teacher, other teacher, teacher whose role ended, learners A..D, banned account, unknown id.
const O = id(1), T = id(2), U = id(3), E = id(4), A = id(5), B = id(6), C = id(7), D = id(8), X = id(9), Z = id(99);
const V2 = 'notifications-review-0.2';
const URL = 'https://meet.example.test/abc-defg-hij';
const REASON = 'Fictional private reason about a family matter';
const newTables = ['mcy_notify_settings', 'mcy_notifications', 'mcy_notify_prefs'];
const services = ['public.mcy_notify_my_list(uuid,text,timestamptz,uuid,integer)', 'public.mcy_notify_my_unread(uuid,text)',
  'public.mcy_notify_my_mark_read(uuid,text,uuid[],boolean)', 'public.mcy_notify_my_prefs(uuid)',
  'public.mcy_notify_my_prefs_set(uuid,boolean,boolean,boolean,integer)', 'public.mcy_owner_notify_settings_read(uuid)',
  'public.mcy_owner_notify_settings_set(uuid,boolean,text,integer,integer)', 'public.mcy_notify_purge_expired(integer)'];
const roles = ['anon', 'authenticated', 'service_role'];

const q = (d, sql, args) => one(d, sql, args).then(r => r.v);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
const at = hours => new Date(Date.now() + hours * 3600e3).toISOString();
let db, before0, after0, after1, keyN = 0;
const key = () => `lc1a-fixture-key-${String(++keyN).padStart(6, '0')}`;
const admin = async f => { await db.exec('reset role;'); try { return await f(); } finally { await db.exec('set role service_role;'); } };

// LC0 RPCs (unchanged; as tests/entitlements-cohorts-rehearsal.cjs).
const liveSet = (a, enabled, rev) => q(db, 'select public.mcy_owner_live_settings_set($1::uuid,$2::boolean,null,null,null,null,null,$3::int) as v', [a, enabled, rev]);
const liveRev = () => admin(() => q(db, 'select revision as v from private.mcy_live_settings where id = 1'));
const cohortSave = (a, o = {}) => q(db, 'select public.mcy_owner_live_cohort_save($1::uuid,$2::uuid,$3,$4,$5::uuid,$6::int,$7,$8::int,$9::int,$10,$11::int) as v',
  [a, o.id ?? null, o.kind ?? 'group', o.title ?? 'Lớp nhóm hư cấu', o.teacher ?? T, o.max ?? null, null,
    o.paid !== undefined ? o.paid : (o.kind === 'pt_1_1' && !o.id ? 1 : null), o.maxDays ?? null, o.status ?? 'open', o.rev ?? 0]);
const grant = (a, o) => q(db, 'select public.mcy_owner_entitlement_grant($1::uuid,$2::uuid,$3,$4,$5,$6::timestamptz,$7,$8::timestamptz,$9,$10,$11) as v',
  [a, o.user, 'cohort', o.ref, 'manual_transfer', null, o.until ? 'date' : 'none', o.until ?? null, 'bank_transfer', o.note ?? null, key()]);
const entUpdate = (a, eid, until, rev) => q(db, 'select public.mcy_owner_entitlement_update($1::uuid,$2::uuid,$3,$4::timestamptz,$5,$6,$7::int) as v',
  [a, eid, 'date', until, 'extension', null, rev]);
const sessionSave = (a, o) => q(db, 'select public.mcy_live_session_save($1::uuid,$2::uuid,$3::uuid,$4::timestamptz,$5::int,$6,$7,$8::int) as v',
  [a, o.id ?? null, o.cohort ?? null, o.at, o.minutes ?? 60, o.url === undefined ? null : o.url, o.reason ?? null, o.rev ?? 0]);
const setStatus = (a, sid, status, rev, reason = null) => q(db, 'select public.mcy_live_session_set_status($1::uuid,$2::uuid,$3,$4,$5::int) as v', [a, sid, status, reason, rev]);
const sessionRev = sid => admin(() => q(db, 'select revision as v from private.mcy_live_sessions where id = $1', [sid]));
const consentEvent = (user, purpose, action, version) => admin(() => db.query(`insert into private.consent_events(user_id,purpose,action,policy_version,source,occurred_at)
  values($1,$2,$3,$4,'settings',clock_timestamp())`, [user, purpose, action, version]));

// LC1a RPCs (the Edge makes the same calls with the actor from the caller's verified JWT).
const list = (a, scope = 'learner', o = {}) => q(db, 'select public.mcy_notify_my_list($1::uuid,$2,$3::timestamptz,$4::uuid,$5::int) as v',
  [a, scope, o.beforeAt ?? null, o.beforeId ?? null, o.limit ?? null]);
const unread = (a, scope = 'learner') => q(db, 'select public.mcy_notify_my_unread($1::uuid,$2) as v', [a, scope]);
const mark = (a, scope, ids, all = null) => q(db, 'select public.mcy_notify_my_mark_read($1::uuid,$2,$3::uuid[],$4::boolean) as v', [a, scope, ids, all]);
const prefs = a => q(db, 'select public.mcy_notify_my_prefs($1::uuid) as v', [a]);
const prefsSet = (a, day, access, pt, rev) => q(db, 'select public.mcy_notify_my_prefs_set($1::uuid,$2::boolean,$3::boolean,$4::boolean,$5::int) as v', [a, day, access, pt, rev]);
const nRead = a => q(db, 'select public.mcy_owner_notify_settings_read($1::uuid) as v', [a]);
const nSet = (a, o) => q(db, 'select public.mcy_owner_notify_settings_set($1::uuid,$2::boolean,$3,$4::int,$5::int) as v',
  [a, o.on, o.version ?? V2, o.cap ?? 10, o.rev]);
const nSetNow = async (o) => nSet(O, { ...o, rev: (await nRead(O)).revision });
const purge = limit => q(db, 'select public.mcy_notify_purge_expired($1::int) as v', [limit]);
const kinds = page => page.items.map(i => i.kind).sort();
const ofKind = (page, k) => page.items.filter(i => i.kind === k);
const stored = user => admin(() => db.query('select * from private.mcy_notifications where recipient_id = $1 order by created_at, id', [user]).then(r => r.rows));
// The pt_left key carries the anchor in whole seconds: wait so the next held mark falls in another second.
const nextSecond = () => new Promise(resolve => setTimeout(resolve, 1100));
const near = (actual, expected, message) => assert.ok(Math.abs(Date.parse(actual) - Date.parse(expected)) < 1000, `${message}: ${actual} vs ${expected}`);

const aclSnapshot = d => q(d, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '') || '|' || md5(pg_get_functiondef(p.oid))
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.prokind = 'f'
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
  union all select 'trg:' || tgrelid::regclass::text || '.' || tgname, md5(pg_get_triggerdef(oid)) from pg_trigger where not tgisinternal
) s`);
const isNew = k => /mcy_(owner_)?notif/.test(k);
const strip = snap => Object.fromEntries(Object.entries(snap).filter(([k]) => !isNew(k)));

async function chainDb(files = later) {
  const d = await newDb();
  for (const f of files) await d.exec(read(f));
  // Supabase default privileges: new functions and tables are granted to the API roles unless a migration revokes them.
  for (const schema of ['public', 'private']) {
    await d.exec(`alter default privileges in schema ${schema} grant all on functions to anon, authenticated, service_role;`);
    await d.exec(`alter default privileges in schema ${schema} grant all on tables to anon, authenticated, service_role;`);
  }
  return d;
}

const fx = {};
before(async () => {
  db = await chainDb();
  await stagingConsentAcl(db);
  for (const f of aiChain) await db.exec(read(f));
  await db.exec('alter table auth.users add column if not exists is_anonymous boolean not null default false;');
  for (const f of applied) await db.exec(read(f));
  before0 = await aclSnapshot(db);
  await db.exec(read(candidate));
  after0 = await aclSnapshot(db);
  await db.exec(read(fix));
  after1 = await aclSnapshot(db);
  const people = [[O, 'owner'], [T, 'teacher'], [U, 'other.teacher'], [E, 'ended'], [A, 'learner.a'], [B, 'learner.b'], [C, 'learner.c'], [D, 'learner.d']];
  for (const [u, n] of people) await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())`, [u, `${n}.fictional@example.test`]);
  await db.query(`insert into auth.users(id,email,email_confirmed_at,banned_until) values($1,'banned.fictional@example.test',now(),now()+interval '30 days')`, [X]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture'),
    ($2,'teacher','global','Fictional fixture'),($3,'teacher','global','Fictional fixture'),($4,'teacher','global','Fictional fixture')`, [O, T, U, X]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason,starts_at,ends_at) values($1,'teacher','global','Fictional fixture',now()-interval '3 days',now()-interval '1 day')`, [E]);
  await db.query(`insert into public.teachers(user_id,public_name,active) values($1,'Giáo viên T hư cấu',true),($2,'Giáo viên U hư cấu',true)`, [T, U]);
  for (const [u, name] of [[A, 'Học viên A'], [B, 'Học viên B'], [C, 'Học viên C'], [D, 'Học viên D']]) {
    await db.query('insert into public.profiles(user_id, display_name) values($1,$2)', [u, name]);
  }
  fx.sharing = await q(db, 'select teacher_sharing_version as v from private.mcy_live_settings where id = 1');
  await db.exec('set role service_role;');
});
after(async () => { await db?.close(); });

test('catalog: three locked private tables, eight service-only definer RPCs, locked helpers; nothing else changed', async () => {
  assert.deepEqual(strip(after0), strip(before0), 'existing tables, functions (body md5), policies and triggers are unchanged');
  await admin(async () => {
    for (const t of newTables) {
      assert.equal(await q(db, `select c.relrowsecurity as v from pg_class c where c.oid = $1::regclass`, [`private.${t}`]), true, `${t} RLS`);
      for (const role of roles) for (const p of ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) {
        assert.equal(await q(db, 'select has_table_privilege($1,$2,$3) as v', [role, `private.${t}`, p]), false, `${t} ${role} ${p}`);
      }
      assert.equal(await q(db, `select exists(select 1 from pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a where c.oid = $1::regclass and a.grantee = 0) as v`,
        [`private.${t}`]), false, `${t} PUBLIC`);
      const trg = await q(db, `select count(*)::int as v from pg_trigger where tgrelid = $1::regclass and not tgisinternal and (tgtype & 32) = 32`, [`private.${t}`]);
      assert.equal(trg, 1, `${t} has one TRUNCATE trigger`);
    }
    assert.equal(await q(db, `select count(*)::int as v from pg_policies where schemaname = 'private' and tablename = any($1)`, [newTables]), 0, 'no policy: RLS denies all');
    const pub = await db.query(`select 'public.' || p.oid::regprocedure::text as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and (p.proname like 'mcy_notify%' or p.proname like 'mcy_owner_notify%') order by 1`);
    assert.deepEqual(pub.rows.map(r => r.f).sort(), services.map(s => s.replace('timestamptz', 'timestamp with time zone')).sort());
    for (const fn of services) {
      const f = await one(db, `select p.prosecdef as d, array_to_string(p.proconfig,',') as c from pg_proc p where p.oid = $1::regprocedure`, [fn]);
      assert.deepEqual([f.d, f.c], [true, 'search_path=""'], fn);
      assert.equal(await q(db, `select exists(select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = $1::regprocedure and a.grantee = 0 and a.privilege_type = 'EXECUTE') as v`, [fn]), false, `${fn} PUBLIC`);
      for (const role of roles) assert.equal(await q(db, `select has_function_privilege($1,$2,'EXECUTE') as v`, [role, fn]), role === 'service_role', `${fn} ${role}`);
    }
    const helpers = await db.query(`select p.oid::regprocedure::text as f, array_to_string(p.proconfig,',') as c, p.prosecdef as d from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'private' and p.proname like 'mcy_notif%'`);
    assert.equal(helpers.rows.length, 17, 'guard, truncate guard and fifteen helpers');
    for (const { f, c, d } of helpers.rows) {
      assert.deepEqual([c, d], ['search_path=""', false], `${f}: empty search_path, not a definer`);
      assert.equal(await q(db, `select exists(select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = $1::regprocedure and a.grantee = 0) as v`, [f]), false, `${f} PUBLIC`);
      for (const role of roles) assert.equal(await q(db, `select has_function_privilege($1,$2,'EXECUTE') as v`, [role, f]), false, `${f} ${role}`);
    }
    for (const f of [...services, ...helpers.rows.map(r => r.f)]) {
      const def = (await q(db, 'select pg_get_functiondef($1::regprocedure) as v', [f])).replace(/--[^\n]*/g, '');
      assert.doesNotMatch(def, /(?<!distinct )\b(from|join)\s+(?!private\.|auth\.|public\.|pg_catalog\.|p_|\(|lateral \()[a-z_]+\b/i, `${f}: every table is schema-qualified`);
      assert.doesNotMatch(def, /meeting_url|status_reason|\bemail\b|\bnote\b|set_config/i, `${f}: never reads a link, a reason, an email or a note`);
    }
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role};`);
      await refused(() => list(A), '42501');
      await refused(() => q(db, 'select count(*)::int as v from private.mcy_notifications'), '42501');
      await db.exec('reset role;');
    }
    for (const t of newTables) await refused(() => db.exec(`truncate private.${t} cascade`), '42501', 'truncate_not_allowed');
    const s = await one(db, 'select in_app_enabled, enabled_at, consent_version, in_app_daily_per_user, revision from private.mcy_notify_settings');
    assert.deepEqual([s.in_app_enabled, s.enabled_at, s.consent_version, s.in_app_daily_per_user, s.revision], [false, null, V2, 10, 1], 'starts switched off');
  });
  await db.exec('set role service_role;');
  await refused(() => q(db, 'select count(*)::int as v from private.mcy_notifications'), '42501');
});

test('guard: refused without LC0, on a drifted helper or producer, and on a second run', async () => {
  const bare = await chainDb(later.slice(0, -1));
  try {
    await assert.rejects(bare.exec(read(candidate)), e => e.code === '55000' && /prerequisites missing/.test(e.message));
    await bare.exec(read(later[later.length - 1]));
    for (const [fn, label] of [['private.mcy_live_actor(uuid)', 'private.mcy_live_actor'],
      ['public.mcy_live_session_save(uuid,uuid,uuid,timestamptz,integer,text,text,integer)', 'public.mcy_live_session_save'],
      ['public.mcy_owner_live_cohort_save(uuid,uuid,text,text,uuid,integer,text,integer,integer,text,integer)', 'public.mcy_owner_live_cohort_save'],
      ['private.mcy_live_sharing_current(uuid,text)', 'private.mcy_live_sharing_current'],
      ['public.mcy_owner_live_settings_set(uuid,boolean,text,integer,integer,integer,integer,integer)', 'public.mcy_owner_live_settings_set'],
      ['private.mcy_live_settings_json(private.mcy_live_settings)', 'private.mcy_live_settings_json']]) {
      const original = await q(bare, 'select pg_get_functiondef($1::regprocedure) as v', [fn]);
      const drifted = original.replace(/\n(end;?\s*)?\$([a-z_]*)\$\s*$/i, m => `\n  -- drifted${m}`);
      assert.notEqual(drifted, original, label);
      await bare.exec(drifted);
      await assert.rejects(bare.exec(read(candidate)), e => e.code === '55000' && e.message.includes(`drift in ${label}`), label);
      await bare.exec(original);
    }
    await bare.exec(read(candidate));
    await assert.rejects(bare.exec(read(candidate)), e => e.code === '55000' && /already applied/.test(e.message));
  } finally { await bare.close(); }
});

test('actors while switched off: reads answer disabled, writes refuse; role, block and input checks come first', async () => {
  assert.deepEqual(await list(A), { enabled: false, items: [], has_more: false, unread: 0, folded: [] });
  assert.deepEqual(await unread(T, 'staff'), { enabled: false, unread: 0, folded_unread: 0 });
  await refused(() => mark(A, 'learner', null, true), '42501', 'feature_disabled');
  await refused(() => prefsSet(A, true, true, true, 0), '42501', 'feature_disabled');
  for (const [actor, message] of [[Z, 'actor_required'], [null, 'actor_required'], [X, 'account_blocked']]) {
    await refused(() => list(actor), '42501', message);
    await refused(() => unread(actor), '42501', message);
    await refused(() => prefs(actor), '42501', message);
    await refused(() => nRead(actor), '42501', message);
  }
  for (const actor of [A, E]) await refused(() => list(actor, 'staff'), '42501', 'staff_required');
  await refused(() => mark(E, 'staff', null, true), '42501', 'staff_required');
  for (const actor of [T, U, E, A]) {
    await refused(() => nRead(actor), '42501', 'owner_required');
    await refused(() => nSet(actor, { on: true, rev: 1 }), '42501', 'owner_required');
  }
  assert.equal((await list(E, 'learner')).enabled, false, 'an ended teacher is a learner');
  for (const o of [{ scope: 'owner' }, { scope: null }, { limit: 0 }, { limit: 51 }, { beforeAt: at(-1) }, { beforeId: id(500) }]) {
    await refused(() => list(A, o.scope === undefined ? 'learner' : o.scope, o), '22023', 'invalid_request');
  }
  await refused(() => unread(A, 'all'), '22023', 'invalid_request');
  for (const [ids, all] of [[null, null], [null, false], [[id(500)], true], [[], null], [Array.from({ length: 101 }, (_, i) => id(600 + i)), null], [[id(500), null], null]]) {
    await refused(() => mark(A, 'learner', ids, all), '22023', 'invalid_request');
  }
  await refused(() => prefsSet(A, null, true, true, 0), '22023', 'invalid_request');
  await refused(() => prefsSet(A, true, true, true, -1), '22023', 'invalid_request');
  const p = await prefs(A);
  assert.deepEqual(p, { enabled: false, consent_version: V2, consent_current: false, reminder_day: true, access_ending: true, pt_left: true, revision: 0 });
});

test('Owner settings: bounds, PT409 on a stale revision, an audit row with values only; nothing before the switch is announced', async () => {
  // Before the LC1 switch: LC0 on, a cohort with A enrolled.
  await liveSet(O, true, await liveRev());
  fx.G = (await cohortSave(O, { title: 'Lớp sáng thứ Hai' })).id;
  fx.entA = await grant(O, { user: A, ref: fx.G, note: 'Fictional private note' });
  for (const o of [{ cap: 0 }, { cap: 51 }, { version: 'Bad Version' }, { version: 'ab' }, { on: null }]) {
    await refused(() => nSet(O, { on: true, ...o, rev: 1 }), '22023', 'invalid_request');
  }
  await refused(() => nSet(O, { on: true, rev: 7 }), 'PT409', 'stale_revision');
  assert.equal((await list(A)).enabled, false, 'LC1 still off');
  const s = await nSet(O, { on: true, rev: 1 });
  assert.deepEqual([s.in_app_enabled, s.revision, s.consent_version, s.in_app_daily_per_user, s.live_enabled], [true, 2, V2, 10, true]);
  near(s.enabled_at, new Date().toISOString(), 'enabled_at is now');
  fx.enabledAt = s.enabled_at;
  await refused(() => nSet(O, { on: true, rev: 1 }), 'PT409', 'stale_revision');
  const audit = await admin(() => db.query(`select actor_id, object_table, metadata from private.audit_events where action = 'notify.settings_update'`).then(r => r.rows));
  assert.deepEqual(audit, [{ actor_id: O, object_table: 'mcy_notify_settings',
    metadata: { in_app_enabled: true, switched_on: true, consent_version: V2, in_app_daily_per_user: 10 } }]);
  // A was enrolled before the switch: no class.enrolled; the teacher hears nothing about A either.
  const a = await list(A);
  assert.deepEqual([a.enabled, a.items, a.unread], [true, [], 0]);
  assert.deepEqual((await list(T, 'staff')).items, []);
  assert.deepEqual((await list(O, 'staff')).items, []);
});

test('enrolment: the learner is told, the teacher is told; the name only with current teacher_sharing', async () => {
  fx.entB = await grant(O, { user: B, ref: fx.G });
  const b = await list(B);
  assert.deepEqual(kinds(b), ['class.enrolled']);
  const item = b.items[0];
  assert.deepEqual(Object.keys(item).sort(), ['cohort_id', 'cohort_kind', 'cohort_title', 'created_at', 'id', 'kind', 'payload', 'read', 'subject_id', 'subject_kind']);
  assert.deepEqual([item.subject_kind, item.subject_id, item.cohort_id, item.payload, item.read, item.cohort_title, item.cohort_kind],
    ['entitlement', fx.entB.id, fx.G, {}, false, 'Lớp sáng thứ Hai', 'group']);
  assert.equal(b.unread, 1);
  let t = await list(T, 'staff');
  assert.deepEqual(kinds(t), ['teach.learner_joined']);
  const joined = i => [i.learner_name, i.enrolled_count, i.subject_kind, i.subject_id];
  assert.deepEqual(joined(t.items[0]), [null, 2, 'cohort', fx.G], 'no teacher_sharing: no name and no entitlement id, the cohort only');
  await consentEvent(B, 'teacher_sharing', 'granted', fx.sharing);
  t = await list(T, 'staff');
  assert.deepEqual(joined(t.items[0]), ['Học viên B', 2, 'entitlement', fx.entB.id], 'current teacher_sharing: the name and id, read live');
  await consentEvent(B, 'teacher_sharing', 'revoked', fx.sharing);
  assert.deepEqual(joined((await list(T, 'staff')).items[0]), [null, 2, 'cohort', fx.G], 'revoked: gone again');
  assert.ok(!JSON.stringify(await list(T, 'staff')).includes(fx.entB.id), 'the entitlement id appears nowhere in the answer');
  assert.deepEqual((await list(U, 'staff')).items, [], 'another teacher hears nothing');
  assert.deepEqual((await list(T, 'learner')).items, [], 'staff items never appear in the learner scope');
  assert.deepEqual((await list(B, 'learner')).items.length, 1);
  const raw = await stored(B);
  assert.deepEqual(raw.map(r => [r.kind, r.state, r.dedupe_key]), [['class.enrolled', 'shown', `class.enrolled:${fx.entB.id}`]]);
});

test('sessions: link missing for the Owner, teacher tomorrow with live link state, reminders need consent 0.2', async () => {
  fx.s1 = await sessionSave(O, { cohort: fx.G, at: at(5) });
  const o = await list(O, 'staff');
  assert.deepEqual(kinds(o), ['owner.link_missing']);
  assert.deepEqual([o.items[0].has_link, o.items[0].payload.seq, o.items[0].subject_id], [false, 1, fx.s1.id]);
  near(o.items[0].payload.starts_at, fx.s1.starts_at, 'starts_at');
  let t = await list(T, 'staff');
  assert.deepEqual(kinds(t), ['teach.learner_joined', 'teach.tomorrow']);
  assert.equal(ofKind(t, 'teach.tomorrow')[0].has_link, false);
  assert.deepEqual(kinds(await list(A)), [], 'no notifications consent: no reminder');
  await consentEvent(B, 'notifications', 'granted', 'notifications-review-0.1');
  assert.deepEqual(kinds(await list(B)), ['class.enrolled'], 'consent 0.1 is stale for reminders');
  await consentEvent(A, 'notifications', 'granted', V2);
  const a = await list(A);
  assert.deepEqual(kinds(a), ['class.reminder_day']);
  assert.deepEqual([a.items[0].payload.seq, a.items[0].payload.duration_minutes], [1, 60]);
  assert.equal((await prefs(A)).consent_current, true);
  // The link is set: the Owner item goes away (cancelled), the teacher item shows the link state live.
  await sessionSave(O, { id: fx.s1.id, at: fx.s1.starts_at, url: URL, rev: await sessionRev(fx.s1.id) });
  assert.deepEqual(kinds(await list(O, 'staff')), [], 'link set: owner.link_missing cancelled');
  t = await list(T, 'staff');
  assert.equal(ofKind(t, 'teach.tomorrow')[0].has_link, true);
  const raw = await stored(O);
  assert.deepEqual(raw.map(r => [r.kind, r.state]), [['owner.link_missing', 'cancelled']]);
  await sessionSave(O, { id: fx.s1.id, at: fx.s1.starts_at, url: '', rev: await sessionRev(fx.s1.id) });
  assert.equal(ofKind(await list(T, 'staff'), 'teach.tomorrow')[0].has_link, false, 'link removed: has_link false again');
  assert.deepEqual(kinds(await list(O, 'staff')), [], 'a cancelled item is never re-created for the same session time');
});

test('a move by the Owner: moved item for learners, old reminder cancelled, teacher told; a move by the teacher does not tell the teacher', async () => {
  const before1 = fx.s1.starts_at;
  fx.s1 = await sessionSave(O, { id: fx.s1.id, at: at(30), reason: REASON, rev: await sessionRev(fx.s1.id) });
  const a = await list(A);
  assert.deepEqual(kinds(a), ['class.session_moved']);
  const moved = a.items[0];
  near(moved.payload.starts_at_before, before1, 'before');
  near(moved.payload.starts_at_after, fx.s1.starts_at, 'after');
  assert.deepEqual([moved.payload.seq, moved.payload.duration_minutes, moved.subject_id], [1, 60, fx.s1.id]);
  assert.deepEqual((await stored(A)).map(r => [r.kind, r.state]), [['class.reminder_day', 'cancelled'], ['class.session_moved', 'shown']]);
  assert.deepEqual(kinds(await list(B)), ['class.enrolled', 'class.session_moved']);
  const t = await list(T, 'staff');
  assert.deepEqual(kinds(t), ['teach.changed_by_owner', 'teach.learner_joined'], 'teach.tomorrow cancelled: the session is no longer within 24 hours');
  assert.equal(ofKind(t, 'teach.changed_by_owner')[0].payload.change, 'moved');
  // The teacher moves their own session (>= 24 hours ahead): learners are told; the teacher is not told about their own act.
  fx.s3 = await sessionSave(T, { cohort: fx.G, at: at(48) });
  fx.s3 = await sessionSave(T, { id: fx.s3.id, at: at(52), reason: REASON, rev: await sessionRev(fx.s3.id) });
  assert.equal(ofKind(await list(A), 'class.session_moved').length, 2);
  assert.equal(ofKind(await list(T, 'staff'), 'teach.changed_by_owner').length, 1);
});

test('a late cancel by the Owner: cancelled item with late_notice; the teacher is told', async () => {
  fx.s2 = await sessionSave(O, { cohort: fx.G, at: at(8), url: URL });
  assert.deepEqual(kinds(await list(O, 'staff')), [], 'has a link: nothing for the Owner');
  assert.equal(ofKind(await list(A), 'class.reminder_day').length, 1);
  await setStatus(O, fx.s2.id, 'cancelled', await sessionRev(fx.s2.id), REASON);
  const a = await list(A);
  const c = ofKind(a, 'class.session_cancelled');
  assert.equal(c.length, 1);
  assert.deepEqual([c[0].payload.seq, c[0].payload.late_notice], [fx.s2.seq, true]);
  assert.deepEqual(ofKind(a, 'class.reminder_day'), [], 'the reminder of the cancelled session is gone');
  const ch = ofKind(await list(T, 'staff'), 'teach.changed_by_owner').map(i => i.payload.change).sort();
  assert.deepEqual(ch, ['cancelled', 'moved']);
});

test('idempotent: repeated reads create nothing new and keep ids; unread agrees with the list', async () => {
  const first = await list(A);
  const rows1 = (await stored(A)).length;
  for (let i = 0; i < 3; i += 1) {
    const again = await list(A);
    assert.deepEqual(again.items.map(x => x.id), first.items.map(x => x.id));
  }
  await unread(A);
  assert.equal((await stored(A)).length, rows1);
  assert.deepEqual(await unread(A), { enabled: true, unread: first.unread, folded_unread: 0 });
});

test('mark-read: only the caller own items; scope respected; all', async () => {
  const a = await list(A);
  const b = await list(B);
  const r = await mark(A, 'learner', [a.items[0].id, b.items[0].id, id(777)]);
  assert.deepEqual(r, { ok: true, marked: 1 }, 'another learner and an unknown id are silently ignored');
  assert.equal((await list(B)).items.find(i => i.id === b.items[0].id).read, false);
  assert.equal((await list(A)).items.find(i => i.id === a.items[0].id).read, true);
  assert.deepEqual(await mark(A, 'learner', [a.items[0].id]), { ok: true, marked: 0 }, 'already read');
  assert.deepEqual(await mark(T, 'learner', null, true), { ok: true, marked: 0 }, 'the learner scope of a teacher holds no staff items');
  const all = await mark(A, 'learner', null, true);
  assert.equal(all.marked, a.items.length - 1);
  assert.deepEqual([(await list(A)).unread, (await unread(A)).unread], [0, 0]);
  assert.ok((await list(T, 'staff')).unread > 0, 'staff items untouched');
});

test('preferences: revision 0 then 1; stale is PT409; reminder_day off cancels the reminder; consent revoked cancels reminders only', async () => {
  fx.s4 = await sessionSave(O, { cohort: fx.G, at: at(12), url: URL });
  assert.equal(ofKind(await list(A), 'class.reminder_day').length, 1);
  const p1 = await prefsSet(A, false, true, true, 0);
  assert.deepEqual(p1, { ok: true, reminder_day: false, access_ending: true, pt_left: true, revision: 1 });
  await refused(() => prefsSet(A, true, true, true, 0), 'PT409', 'stale_revision');
  await refused(() => prefsSet(A, true, true, true, 5), 'PT409', 'stale_revision');
  assert.deepEqual(ofKind(await list(A), 'class.reminder_day'), []);
  assert.deepEqual((await prefsSet(A, true, true, true, 1)).revision, 2);
  assert.deepEqual(ofKind(await list(A), 'class.reminder_day'), [], 'a cancelled reminder stays cancelled for that session time');
  // B gets consent 0.2: B's reminder appears; then B revokes: reminders cancelled, transactional items stay.
  await consentEvent(B, 'notifications', 'granted', V2);
  assert.equal(ofKind(await list(B), 'class.reminder_day').length, 1);
  await consentEvent(B, 'notifications', 'revoked', V2);
  const b = await list(B);
  assert.deepEqual(ofKind(b, 'class.reminder_day'), []);
  assert.deepEqual(kinds(b), ['class.enrolled', 'class.session_cancelled', 'class.session_moved', 'class.session_moved']);
  assert.deepEqual((await prefs(B)).consent_current, false);
});

test('PT 1-1: access ending (7 days, then the 1-day mark), one session left, used up', async () => {
  // B already had 10 items today; the Owner raises the cap so this test sees every item (the cap has its own test below).
  await nSetNow({ on: true, cap: 50 });
  await consentEvent(B, 'notifications', 'granted', V2);
  fx.P =(await cohortSave(O, { kind: 'pt_1_1', title: 'PT 1-1 hư cấu', teacher: U, paid: 1 })).id;
  fx.entP = await grant(O, { user: B, ref: fx.P, until: at(24 * 5) });
  let b = await list(B);
  const ending = ofKind(b, 'class.access_ending');
  assert.equal(ending.length, 1);
  assert.equal(ending[0].payload.window, '7d');
  near(ending[0].payload.valid_until, fx.entP.valid_until, 'valid_until');
  assert.deepEqual(ofKind(b, 'class.pt_left').map(i => i.payload), [{ remaining: 1 }]);
  assert.equal(ofKind(b, 'class.enrolled').length, 2);
  assert.equal(ofKind(b, 'class.enrolled').find(i => i.cohort_id === fx.P).cohort_kind, 'pt_1_1');
  // Items made in one read get distinct created_at (clock_timestamp) in the loop order: transactional (prio 1) first, then
  // reminders; the newest-first list therefore shows them in the reverse order, the same on every read.
  const madeTogether = await admin(() => db.query(`select kind, created_at::text as t from private.mcy_notifications
    where recipient_id = $1 and cohort_id = $2 order by created_at, id`, [B, fx.P]).then(r => r.rows));
  assert.equal(madeTogether.length, 3);
  assert.equal(new Set(madeTogether.map(r => r.t)).size, 3, 'distinct created_at within one read');
  assert.equal(madeTogether[0].kind, 'class.enrolled', 'prio 1 made first');
  assert.equal(b.items.filter(i => i.cohort_id === fx.P).map(i => i.kind).slice(-1)[0], 'class.enrolled', 'listed last (newest first)');
  // The end moves inside the last day: the 7-day item is cancelled, the 1-day item appears.
  fx.entP = await entUpdate(O, fx.entP.id, at(20), fx.entP.revision);
  b = await list(B);
  assert.deepEqual(ofKind(b, 'class.access_ending').map(i => i.payload.window), ['1d']);
  // The paid session is held: used up.
  const sp = await sessionSave(O, { cohort: fx.P, at: at(0.1), url: URL });
  await admin(() => db.query(`update private.mcy_live_sessions set starts_at = now() - interval '5 minutes' where id = $1`, [sp.id]));
  await setStatus(O, sp.id, 'held', await sessionRev(sp.id));
  await nextSecond();
  b = await list(B);
  assert.deepEqual(ofKind(b, 'class.pt_left').map(i => i.payload.remaining).sort(), [0, 1]);
  // 1d needs sessions left: with none left the next read keeps the existing items and creates no 7d one.
  assert.deepEqual(ofKind(b, 'class.access_ending').map(i => i.payload.window), ['1d']);
  // The teacher U hears that the PT cohort was created for them and that B joined; the Owner hears nothing (the session has a link).
  assert.deepEqual(kinds(await list(U, 'staff')), ['teach.changed_by_owner', 'teach.learner_joined']);
  // Anchored to the event: the keys carry the grant time (one left) and the held time (used up); repeated reads add nothing.
  const ptKeys = (await stored(B)).filter(r => r.kind === 'class.pt_left').map(r => r.dedupe_key).sort();
  assert.equal(ptKeys.length, 2);
  assert.match(ptKeys[0], new RegExp(`^class\\.pt_left:${fx.entP.id}:one-left:\\d+$`));
  assert.match(ptKeys[1], new RegExp(`^class\\.pt_left:${fx.entP.id}:used-up:\\d+$`));
  await list(B);
  assert.deepEqual((await stored(B)).filter(r => r.kind === 'class.pt_left').map(r => r.dedupe_key).sort(), ptKeys);
  // An extra session beyond the paid one is held (LC0 allows it; it does not count): "used up" is not told again.
  const extra = await sessionSave(O, { cohort: fx.P, at: at(3), url: URL });
  await admin(() => db.query(`update private.mcy_live_sessions set starts_at = now() - interval '2 hours' where id = $1`, [extra.id]));
  await setStatus(O, extra.id, 'held', await sessionRev(extra.id));
  b = await list(B);
  assert.deepEqual(ofKind(b, 'class.pt_left').map(i => i.payload.remaining).sort(), [0, 1], 'still one item each');
  assert.deepEqual((await stored(B)).filter(r => r.kind === 'class.pt_left').map(r => r.dedupe_key).sort(), ptKeys, 'anchor unchanged');
  // 91 days later (the items and the events they tell about: the grant and the held session): removed at the next read and never
  // made again as new unread items.
  await admin(async () => {
    await db.exec('set session_replication_role = replica;');
    try {
      await db.query(`update private.mcy_notifications set created_at = created_at - interval '91 days' where recipient_id = $1 and kind = 'class.pt_left'`, [B]);
      await db.query(`update private.mcy_entitlements set granted_at = granted_at - interval '91 days' where id = $1`, [fx.entP.id]);
      await db.query(`update private.audit_events set occurred_at = occurred_at - interval '91 days' where object_id = $1 and action = 'live.session_held'`, [sp.id]);
    } finally { await db.exec('set session_replication_role = origin;'); }
  });
  b = await list(B);
  assert.deepEqual(ofKind(b, 'class.pt_left'), [], 'nothing shown');
  assert.deepEqual((await stored(B)).filter(r => r.kind === 'class.pt_left'), [], 'purged and not re-created');
  await unread(B);
  assert.deepEqual((await stored(B)).filter(r => r.kind === 'class.pt_left'), [], 'still none on a second read');
});

test('daily limit: past the cap items are folded and counted per day; the Owner can change the cap', async () => {
  await nSetNow({ on: true, cap: 2 });
  fx.K = [];
  for (let i = 0; i < 4; i += 1) {
    const k = (await cohortSave(O, { title: `Lớp chiều ${i + 1}`, teacher: U })).id;
    fx.K.push(k);
    await grant(O, { user: C, ref: k });
  }
  const c = await list(C);
  assert.equal(c.items.length, 2, 'two shown');
  assert.equal(c.folded.length, 1);
  assert.equal(c.folded[0].count, 2);
  assert.equal(c.folded[0].unread, 2);
  assert.match(c.folded[0].day, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(await unread(C), { enabled: true, unread: 2, folded_unread: 2 });
  const again = await list(C);
  assert.deepEqual(again.items.map(i => i.id), c.items.map(i => i.id), 'folding is stable');
  assert.equal((await stored(C)).length, 4);
  assert.deepEqual(await mark(C, 'learner', null, true), { ok: true, marked: 4 }, 'mark all covers folded items too');
  assert.equal((await list(C)).folded[0].unread, 0);
  // The Owner raises the cap: folded items stay folded; a new item is shown.
  await nSetNow({ on: true, cap: 10 });
  const k5 = (await cohortSave(O, { title: 'Lớp chiều 5', teacher: U })).id;
  await grant(O, { user: C, ref: k5 });
  const c2 = await list(C);
  assert.equal(c2.items.length, 3);
  assert.equal(c2.folded[0].count, 2);
  // The teacher U is under the same cap: 6 classes created for them (prio 1, shown first) and 6 joins (PT + 5), cap 10: 4 joins
  // shown, 2 folded.
  const uPage = await list(U, 'staff');
  assert.equal(ofKind(uPage, 'teach.changed_by_owner').length, 6);
  assert.equal(ofKind(uPage, 'teach.learner_joined').length, 4);
  assert.equal(uPage.folded.reduce((sum, day) => sum + day.count, 0), 2);
});

test('cohort changes: a new teacher is told only from the hand-over on; learners see the teacher change; cancelled cohort', async () => {
  await nSetNow({ on: true, cap: 50 });
  const rev = await admin(() => q(db, 'select revision as v from private.mcy_live_cohorts where id = $1', [fx.G]));
  await cohortSave(O, { id: fx.G, title: 'Lớp sáng thứ Hai', teacher: U, rev });
  const a = await list(A);
  assert.deepEqual(ofKind(a, 'class.cohort_changed').map(i => i.payload), [{ change: 'teacher' }]);
  const u = await list(U, 'staff');
  assert.deepEqual(ofKind(u, 'teach.changed_by_owner').filter(i => i.cohort_id === fx.G).map(i => i.payload), [{ change: 'assigned' }]);
  assert.equal(ofKind(u, 'teach.learner_joined').filter(i => i.cohort_id === fx.G).length, 0, 'no "joined" for learners enrolled before the hand-over');
  const t = await list(T, 'staff');
  assert.deepEqual(ofKind(t, 'teach.changed_by_owner').map(i => i.payload.change).sort(), ['cancelled', 'moved', 'unassigned']);
  assert.deepEqual(ofKind(t, 'teach.learner_joined'), [], 'the old teacher no longer sees who joined');
  const rev2 = await admin(() => q(db, 'select revision as v from private.mcy_live_cohorts where id = $1', [fx.K[0]]));
  await cohortSave(O, { id: fx.K[0], title: 'Lớp chiều 1', teacher: U, status: 'cancelled', rev: rev2 });
  assert.deepEqual(ofKind(await list(C), 'class.cohort_changed').map(i => i.payload), [{ change: 'cancelled' }]);
  assert.deepEqual(ofKind(await list(U, 'staff'), 'teach.changed_by_owner').filter(i => i.cohort_id === fx.K[0]).map(i => i.payload.change).sort(),
    ['assigned', 'cohort_cancelled']);
});

test('PT 1-1 with two paid sessions: one left, then used up, one item each; an extra held session tells nothing', async () => {
  await nSetNow({ on: true, cap: 50 });
  const p2 = (await cohortSave(O, { kind: 'pt_1_1', title: 'PT 1-1 hai buổi hư cấu', teacher: U, paid: 2 })).id;
  const ent = await grant(O, { user: B, ref: p2 });
  const ptOf = async () => (await stored(B)).filter(r => r.kind === 'class.pt_left' && r.subject_id === ent.id);
  const hold = async minutesAgo => {
    const s = await sessionSave(O, { cohort: p2, at: at(1 + minutesAgo / 60), url: URL });
    await admin(() => db.query(`update private.mcy_live_sessions set starts_at = now() - make_interval(mins => $2) where id = $1`, [s.id, minutesAgo]));
    await setStatus(O, s.id, 'held', await sessionRev(s.id));
    await nextSecond();
    return (await list(B), await ptOf());
  };
  await list(B);
  assert.deepEqual(await ptOf(), [], 'two left: nothing');
  let pt = await hold(30);
  assert.deepEqual(pt.map(r => [r.dedupe_key.split(':')[2], r.payload.remaining]), [['one-left', 1]]);
  pt = await hold(20);
  assert.deepEqual(pt.map(r => [r.dedupe_key.split(':')[2], r.payload.remaining]).sort(), [['one-left', 1], ['used-up', 0]]);
  const keys = pt.map(r => r.dedupe_key).sort();
  pt = await hold(10);
  assert.deepEqual(pt.map(r => r.dedupe_key).sort(), keys, 'extra held session: nothing new');
  assert.equal(ofKind(await list(B), 'class.pt_left').filter(i => i.subject_id === ent.id).length, 2);
});

test('access ends: class items of that cohort are cancelled', async () => {
  await q(db, 'select public.mcy_owner_entitlement_revoke($1::uuid,$2::uuid,$3,$4,$5::int) as v', [O, fx.entB.id, 'refund', null, fx.entB.revision]);
  const b = await list(B);
  assert.ok(b.items.every(i => i.cohort_id !== fx.G), 'nothing of the revoked cohort');
  assert.ok(b.items.some(i => i.cohort_id === fx.P));
});

test('kill switch: off answers disabled; what happens while off is never announced, also after switching on again', async () => {
  const s = await nSetNow({ on: false, cap: 10 });
  assert.equal(s.in_app_enabled, false);
  assert.deepEqual((await list(A)).enabled, false);
  await refused(() => mark(A, 'learner', null, true), '42501', 'feature_disabled');
  const rowsA = (await stored(A)).length;
  fx.s4 = await sessionSave(O, { id: fx.s4.id, at: at(60), reason: REASON, rev: await sessionRev(fx.s4.id) });
  const on = await nSetNow({ on: true, cap: 10 });
  assert.ok(Date.parse(on.enabled_at) > Date.parse(fx.enabledAt), 'enabled_at moved');
  await list(A);
  assert.equal(ofKind(await list(A), 'class.session_moved').filter(i => i.subject_id === fx.s4.id).length, 0, 'the move while off is not announced');
  assert.ok((await stored(A)).length >= rowsA);
  // LC0 off closes LC1 too.
  await liveSet(O, false, await liveRev());
  assert.equal((await list(A)).enabled, false);
  assert.equal((await nRead(O)).live_enabled, false);
  await liveSet(O, true, await liveRev());
  assert.equal((await list(A)).enabled, true);
});

test('LC0 off, LC1 on, changes, LC0 on: the first read announces none of what happened while LC0 was off', async () => {
  const people = [[A, 'learner'], [T, 'staff'], [U, 'staff'], [O, 'staff']];
  const seen = {};
  for (const [u, scope] of people) { await list(u, scope); seen[u] = new Set((await stored(u)).map(r => r.id)); }
  await liveSet(O, false, await liveRev());
  // LC1 is switched on while LC0 is off (enabled_at moves to now, before the changes below).
  await nSetNow({ on: false, cap: 10 });
  const on = await nSetNow({ on: true, cap: 50 });
  assert.deepEqual([on.in_app_enabled, on.live_enabled], [true, false]);
  const k = (await cohortSave(O, { title: 'Lớp lập khi tắt', teacher: T })).id;
  await grant(O, { user: A, ref: k });
  const s = await sessionSave(O, { cohort: k, at: at(60) });
  await sessionSave(O, { id: s.id, at: at(70), reason: REASON, rev: await sessionRev(s.id) });
  fx.s4 = await sessionSave(O, { id: fx.s4.id, at: at(66), reason: REASON, rev: await sessionRev(fx.s4.id) });
  const rev = await admin(() => q(db, 'select revision as v from private.mcy_live_cohorts where id = $1', [k]));
  await cohortSave(O, { id: k, title: 'Lớp lập khi tắt', teacher: U, rev });
  assert.equal((await list(A)).enabled, false, 'LC0 off: closed');
  await liveSet(O, true, await liveRev());
  // Only current-state items (a session inside its window) may appear; nothing about the cohort, grant, move or hand-over above.
  const windowKinds = ['teach.tomorrow', 'owner.link_missing', 'class.reminder_day', 'class.access_ending'];
  for (const [u, scope] of people) {
    assert.equal((await list(u, scope)).enabled, true);
    const fresh = (await stored(u)).filter(r => !seen[u].has(r.id));
    assert.deepEqual(fresh.filter(r => r.cohort_id === k || !windowKinds.includes(r.kind)).map(r => r.kind), [], `${u}: nothing from while LC0 was off`);
  }
  // Control: a grant after LC0 is on again is announced.
  await grant(O, { user: C, ref: k });
  assert.equal(ofKind(await list(C), 'class.enrolled').filter(i => i.cohort_id === k).length, 1);
  assert.equal(ofKind(await list(U, 'staff'), 'teach.learner_joined').filter(i => i.cohort_id === k).length, 1);
});

test('LC0 settings saved while it stays on: the window start does not move; an unread event is still announced', async () => {
  const since = () => admin(() => q(db, 'select private.mcy_notify_live_since()::text as v'));
  const movedSince = () => admin(() => q(db, 'select (select l.updated_at from private.mcy_live_settings l where l.id = 1) > private.mcy_notify_live_since() as v'));
  const before1 = await since();
  const k = (await cohortSave(O, { title: 'Lớp trước khi lưu cài đặt', teacher: U })).id;
  await grant(O, { user: C, ref: k });
  // Only window values change; enabled stays true (an audit row live.settings_update with enabled true after enabled true).
  await q(db, 'select public.mcy_owner_live_settings_set($1::uuid,true,null,$2::int,$3::int,null,null,$4::int) as v', [O, 25, 90, await liveRev()]);
  assert.equal(await since(), before1, 'live_since unchanged');
  assert.equal(await movedSince(), true, 'the settings row changed after it (a fallback to updated_at alone would hide the event)');
  assert.equal(ofKind(await list(C), 'class.enrolled').filter(i => i.cohort_id === k).length, 1, 'the grant before the save is announced');
  assert.equal(ofKind(await list(U, 'staff'), 'teach.learner_joined').filter(i => i.cohort_id === k).length, 1);
});

test('table rules: closed payload keys, scalars only, immutable identity, cancelled is final', async () => {
  await admin(async () => {
    const ins = payload => db.query(`insert into private.mcy_notifications(recipient_id,kind,subject_kind,subject_id,cohort_id,dedupe_key,payload)
      values($1,'class.enrolled','entitlement',$2,$3,$4,$5::jsonb)`, [D, id(700), id(701), `class.enrolled:${id(Math.floor(Math.random() * 1e6))}`, payload]);
    for (const bad of ['{"email":"x@example.test"}', '{"name":"Học viên"}', '{"meeting_url":"https://x"}', '{"seq":{"a":1}}', '{"seq":[1]}', '[1]',
      `{"seq":"${'x'.repeat(600)}"}`]) {
      await assert.rejects(ins(bad), e => e.code === '23514', bad.slice(0, 30));
    }
    await assert.rejects(db.query(`insert into private.mcy_notifications(recipient_id,kind,subject_kind,subject_id,cohort_id,dedupe_key)
      values($1,'class.reminder_hour','session',$2,$3,'class.reminder_hour:abc')`, [D, id(700), id(701)]), e => e.code === '23514', 'email-only kind');
    await assert.rejects(db.query(`insert into private.mcy_notifications(recipient_id,kind,subject_kind,subject_id,cohort_id,dedupe_key)
      values($1,'class.enrolled','entitlement',$2,$3,'Class Enrolled: X')`, [D, id(700), id(701)]), e => e.code === '23514', 'dedupe key shape');
    const [row] = (await db.query('select * from private.mcy_notifications where recipient_id = $1 and state = $2 limit 1', [A, 'shown'])).rows;
    for (const set of [`payload = '{"seq": 9}'::jsonb`, `recipient_id = '${B}'`, `kind = 'class.enrolled'`, `created_at = now() - interval '1 day'`, `state = 'folded'`]) {
      await assert.rejects(db.query(`update private.mcy_notifications set ${set} where id = $1`, [row.id]), e => e.code === '42501' && e.message === 'notification_change_not_allowed', set);
    }
    const [gone] = (await db.query('select * from private.mcy_notifications where recipient_id = $1 and state = $2 limit 1', [A, 'cancelled'])).rows;
    await assert.rejects(db.query(`update private.mcy_notifications set state = 'shown', cancelled_at = null where id = $1`, [gone.id]), e => e.code === '42501');
    await assert.rejects(db.query(`update private.mcy_notifications set state = 'cancelled' where id = $1`, [row.id]), e => e.code === '23514', 'cancelled needs cancelled_at');
    await assert.rejects(db.query('update private.mcy_notify_settings set in_app_daily_per_user = 0'), e => e.code === '23514');
    await assert.rejects(db.query('insert into private.mcy_notify_settings(id) values (2)'), e => e.code === '23514');
  });
});

test('retention: own items past 90 days go at the next read; the service sweep deletes the rest; nothing calls it here', async () => {
  const old = (user, n, cohort) => admin(() => db.query(`insert into private.mcy_notifications(recipient_id,kind,subject_kind,subject_id,cohort_id,dedupe_key,created_at,read_at)
    values($1,'class.enrolled','entitlement',$2,$3,$4,now() - interval '91 days',now())`, [user, id(n), cohort, `class.enrolled:${id(n)}`]));
  await old(A, 801, fx.G);
  await old(C, 802, fx.K[1]);
  await old(C, 803, fx.K[2]);
  await list(A);
  assert.equal((await stored(A)).filter(r => r.subject_id === id(801)).length, 0, 'A read: purged');
  assert.equal((await stored(C)).filter(r => [id(802), id(803)].includes(r.subject_id)).length, 2, 'C did not read');
  await refused(() => purge(0), '22023', 'invalid_request');
  await refused(() => purge(null), '22023', 'invalid_request');
  assert.deepEqual(await purge(1), { ok: true, deleted: 1 });
  assert.deepEqual(await purge(100), { ok: true, deleted: 1 });
  assert.deepEqual(await purge(100), { ok: true, deleted: 0 });
  await admin(async () => {
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role};`);
      await refused(() => purge(10), '42501');
      await db.exec('reset role;');
    }
  });
});

test('privacy: no email, link, reason, note or unshared name in any answer or stored payload', async () => {
  await consentEvent(C, 'teacher_sharing', 'revoked', fx.sharing);
  const pages = [await list(A), await list(B), await list(C), await list(T, 'staff'), await list(U, 'staff'), await list(O, 'staff'),
    await prefs(A), await nRead(O)];
  const text = JSON.stringify(pages);
  for (const leak of ['@', 'example.test', 'meet.', REASON, 'Fictional private note', 'Học viên A', 'Học viên C', 'Học viên D', 'bank_transfer', 'refund']) {
    assert.ok(!text.includes(leak), `answer leaks ${leak}`);
  }
  const payloads = await admin(() => db.query('select payload::text as p, dedupe_key from private.mcy_notifications').then(r => r.rows));
  for (const { p, dedupe_key: k } of payloads) {
    assert.doesNotMatch(p, /@|https?:|Học viên|Fictional|display_name|email/, k);
    for (const key_ of Object.keys(JSON.parse(p))) {
      assert.ok(['seq', 'starts_at', 'starts_at_before', 'starts_at_after', 'duration_minutes', 'late_notice', 'change', 'valid_until', 'window', 'remaining'].includes(key_), key_);
    }
  }
});

test('account deletion cascades: notifications and preferences go with the account', async () => {
  const k = (await cohortSave(O, { title: 'Lớp tối', teacher: U })).id;
  await grant(O, { user: D, ref: k });
  assert.equal((await list(D)).items.length, 1);
  await prefsSet(D, false, false, false, 0);
  await admin(() => db.query('delete from auth.users where id = $1', [D]));
  assert.deepEqual(await stored(D), []);
  assert.equal(await admin(() => q(db, 'select count(*)::int as v from private.mcy_notify_prefs where user_id = $1', [D])), 0);
  await refused(() => list(D), '42501', 'actor_required');
});

test('pagination: (created_at, id) keyset, newest first, no gap, no duplicate', async () => {
  const all = (await list(U, 'staff', { limit: 50 })).items;
  assert.ok(all.length >= 6);
  for (let i = 1; i < all.length; i += 1) {
    const [x, y] = [all[i - 1], all[i]];
    assert.ok(x.created_at > y.created_at || (x.created_at === y.created_at && x.id > y.id), `order at ${i}`);
  }
  for (const size of [1, 2, 3]) {
    const seen = [];
    let cursor = null, guard = 0;
    do {
      const page = await list(U, 'staff', { limit: size, beforeAt: cursor?.created_at, beforeId: cursor?.id });
      assert.ok(page.items.length <= size);
      seen.push(...page.items.map(i => i.id));
      cursor = page.has_more ? page.items[page.items.length - 1] : null;
      guard += 1;
    } while (cursor && guard < 50);
    assert.deepEqual(seen, all.map(i => i.id), `page size ${size}`);
  }
});

test('fix: a cohort created for a teacher tells that teacher once; not the Owner who made it, not another teacher', async () => {
  await nSetNow({ on: true, cap: 50 });
  const k = (await cohortSave(O, { title: 'Lớp mới tạo hư cấu', teacher: T })).id;
  const mine = async user => ofKind(await list(user, 'staff'), 'teach.changed_by_owner').filter(i => i.cohort_id === k).map(i => i.payload);
  assert.deepEqual(await mine(T), [{ change: 'assigned' }]);
  assert.deepEqual(await mine(T), [{ change: 'assigned' }], 'once');
  assert.deepEqual(await mine(U), []);
  assert.deepEqual(await mine(O), []);
});

test('fix: raising the paid sessions cancels "one left"; lowering them again does not bring it back', async () => {
  const paid = async (pt, n) => {
    const rev = await admin(() => q(db, 'select revision as v from private.mcy_live_cohorts where id = $1', [pt]));
    await cohortSave(O, { id: pt, kind: 'pt_1_1', title: 'PT 1-1 vá', teacher: T, paid: n, rev });
  };
  const pt = (await cohortSave(O, { kind: 'pt_1_1', title: 'PT 1-1 vá', teacher: T, paid: 1 })).id;
  const ent = await grant(O, { user: C, ref: pt, until: at(24 * 30) });
  await consentEvent(C, 'notifications', 'granted', V2);
  const left = async () => ofKind(await list(C), 'class.pt_left').filter(i => i.subject_id === ent.id).map(i => i.payload);
  assert.deepEqual(await left(), [{ remaining: 1 }]);
  assert.deepEqual(await left(), [{ remaining: 1 }], 'a second read keeps it');
  await paid(pt, 3);
  assert.deepEqual(await left(), [], 'three left: the item is no longer true');
  await paid(pt, 1);
  assert.deepEqual(await left(), [], 'same anchor, same key: not told again');
});

test('fix: the sweep skips locked rows; privileges are as before; a second apply is refused by the drift guard', async () => {
  const def = await admin(() => q(db, "select pg_get_functiondef('public.mcy_notify_purge_expired(integer)'::regprocedure) as v"));
  assert.match(def, /for update skip locked/);
  // A function row is "acl|definer|config|md5(body)": everything but the body must be unchanged, and only two bodies may differ.
  const rights = snap => Object.fromEntries(Object.entries(snap).map(([k, v]) => [k, k.startsWith('fn:') ? v.slice(0, v.lastIndexOf('|')) : v]));
  assert.deepEqual(rights(after1), rights(after0), 'no grant, definer or search_path change');
  assert.deepEqual(Object.keys(after0).filter(k => after0[k] !== after1[k]).map(k => k.replace(/\(.*$/, '')).sort(),
    ['fn:private.mcy_notify_materialise', 'fn:public.mcy_notify_purge_expired']);
  await db.exec('reset role;');
  try {
    await assert.rejects(db.exec(read(fix)), e => e.code === '55000' && /drift in private\.mcy_notify_materialise/.test(e.message));
  } finally { await db.exec('set role service_role;'); }
});
