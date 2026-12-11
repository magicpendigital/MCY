// Replays the migration chain applied on mcy-staging (through 20261203141401, the AI files, 20261208172747, 20261208172917,
// 20261209015848, 20261210014754 and 20261210014845), unchanged, then 20261210105118 (LC2) and 20261210105531 (LC1a), both APPLIED on staging (staging order),
// then 20261210163215_teacher_deletion_requests.sql LAST, with fictional platform scaffolding and fictional people
// (example.test). A second database applies it without LC1a and LC2 (independence) and a third applies it before them (any order).
// Then the C1 fix 20261211040058_lc3_execute_lock_timeout.sql (applied to staging 11/12/2026; plan 2026-12-11-lc3-c1-deadlock-fix.md),
// which replaces only the execute body; every behaviour test below runs against the fixed body.
// Plan: plans/active/2026-12-05-lc3-teacher-deletion-request.md (Owner approved the proposed approach on 10/12/2026).
// LIMIT: ONE PGlite connection. It proves the role matrix (Owner, requesting teacher, other teacher, learner, expired role,
// unconfirmed, banned, unknown, null), the checklist and the blockers (running classes and legacy rows block; ended classes do not),
// the one narrow cohort guard exception, the idempotent repeat and the single delete, the learners keeping access and history, the
// privacy of the audit and request rows, the privileges (TRUNCATE and PUBLIC included), the drift guards and that delete_my_account
// is byte-identical. It CANNOT prove concurrent behaviour (locks, deadlocks, the order of lock waits), real Supabase Auth cascades,
// the Edge sweep of storage files, or real devices; it supplements, and is not, live Supabase evidence.
// Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH); not in run-suite for that reason (like the other rehearsals).
// Run: MCY_PGLITE_MODULE_PATH=<folder of @electric-sql/pglite> npm run test:teacher-deletion-rehearsal
const { test, before, after } = require('node:test');
const { randomUUID } = require('node:crypto');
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
const applied = ['20261208172747_early_access_programs.sql', '20261208172917_user_feedback.sql', '20261209015848_owner_contact_copy_audit.sql',
  '20261210014754_early_access_leaver_contact_hidden.sql', '20261210014845_owner_contact_copy_log_viewer.sql'];
const drafts = ['20261210105118_lc2_teacher_proposals.sql', '20261210105531_lc1a_notifications.sql'];
const candidate = '20261210163215_teacher_deletion_requests.sql';
const fix = '20261211040058_lc3_execute_lock_timeout.sql';
const executeKey = 'fn:public.mcy_owner_teacher_deletion_execute(p_actor uuid, p_request_id uuid)';
const table = 'private.mcy_teacher_deletion_requests';
const rpcs = ['public.mcy_teacher_deletion_request_submit(uuid,text)', 'public.mcy_teacher_deletion_request_withdraw(uuid,uuid,integer)',
  'public.mcy_teacher_deletion_request_read(uuid)', 'public.mcy_teacher_content_hide(uuid,text[])', 'public.mcy_teacher_live_cohort_stop_intake(uuid,uuid)',
  'public.mcy_owner_teacher_deletion_queue_read(uuid)', 'public.mcy_owner_teacher_deletion_checklist(uuid,uuid)',
  'public.mcy_owner_teacher_deletion_refuse(uuid,uuid,text,text,integer)', 'public.mcy_owner_teacher_deletion_approve(uuid,uuid,text,boolean,integer)',
  'public.mcy_owner_teacher_deletion_execute(uuid,uuid)', 'public.mcy_content_transfer_owner(uuid,text[],uuid)',
  'public.mcy_owner_live_cohort_intake_set(uuid,uuid,boolean,integer)'];
const helpers = ['private.mcy_teacher_deletion_guard()', 'private.mcy_live_intake_guard()', 'private.mcy_live_cohorts_guard()',
  'private.mcy_content_versions_guard()', 'private.mcy_td_teacher(uuid)',
  'private.mcy_td_lock(uuid)', 'private.mcy_td_quota(uuid,text[],integer)', 'private.mcy_td_counts(uuid)',
  'private.mcy_td_request_json(private.mcy_teacher_deletion_requests,boolean)', 'private.mcy_td_hide_items(uuid,text[])'];
const roles = ['public', 'anon', 'authenticated', 'service_role'];

const id = n => `c3000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
// Owner, second Owner, third Owner (quota), requesting teacher T, other teacher U, expired-role E, teacher with a legacy blocker V,
// teacher without classes W, quota teacher Q, failure-path teacher R, learners A, B, L, unconfirmed N, banned X, unknown Z.
const O = id(1), O2 = id(2), O3 = id(3), T = id(10), U = id(11), E = id(12), V = id(13), W = id(14), Q = id(15), R = id(16);
// R3 round 1 teachers: S guard-refused delete then retry, P Owner refuses an approved request, K role changes to Owner, Y withdraws an approved request.
const S = id(17), P = id(18), K = id(19), Y = id(40);
const A = id(20), B = id(21), L = id(22), N = id(30), X = id(31), Z = id(99);
const CONFIRM = 'REQUEST_ACCOUNT_DELETION';

const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
let db, before0, after0, after1;
const admin = async f => { await db.exec('reset role;'); try { return await f(); } finally { await db.exec('set role service_role;'); } };
const count = (sql, args) => admin(() => q(db, `select count(*)::int as v from ${sql}`, args));
const audits = action => count('private.audit_events where action = $1', [action]);
let keyN = 0;
const key = () => `td-key-${String(++keyN).padStart(6, '0')}-${randomUUID().slice(0, 8)}`;

// The Edge calls with the service role and the actor from the verified JWT.
const submit = (a, c = CONFIRM) => q(db, 'select public.mcy_teacher_deletion_request_submit($1::uuid,$2) as v', [a, c]);
const withdraw = (a, rid, rev = 1) => q(db, 'select public.mcy_teacher_deletion_request_withdraw($1::uuid,$2::uuid,$3::int) as v', [a, rid, rev]);
const readT = a => q(db, 'select public.mcy_teacher_deletion_request_read($1::uuid) as v', [a]);
const hide = (a, ids) => q(db, 'select public.mcy_teacher_content_hide($1::uuid,$2::text[]) as v', [a, ids]);
const stop = (a, c) => q(db, 'select public.mcy_teacher_live_cohort_stop_intake($1::uuid,$2::uuid) as v', [a, c]);
const queue = a => q(db, 'select public.mcy_owner_teacher_deletion_queue_read($1::uuid) as v', [a]);
const checklist = (a, rid) => q(db, 'select public.mcy_owner_teacher_deletion_checklist($1::uuid,$2::uuid) as v', [a, rid]);
const refuse = (a, rid, code, note = null, rev = 1) => q(db, 'select public.mcy_owner_teacher_deletion_refuse($1::uuid,$2::uuid,$3,$4,$5::int) as v', [a, rid, code, note, rev]);
const approve = (a, rid, code, notified = false, rev = 1) => q(db, 'select public.mcy_owner_teacher_deletion_approve($1::uuid,$2::uuid,$3,$4::boolean,$5::int) as v', [a, rid, code, notified, rev]);
const execute = (a, rid) => q(db, 'select public.mcy_owner_teacher_deletion_execute($1::uuid,$2::uuid) as v', [a, rid]);
const transfer = (a, ids, to = null) => q(db, 'select public.mcy_content_transfer_owner($1::uuid,$2::text[],$3::uuid) as v', [a, ids, to]);
const intakeSet = (a, c, open, rev) => q(db, 'select public.mcy_owner_live_cohort_intake_set($1::uuid,$2::uuid,$3::boolean,$4::int) as v', [a, c, open, rev]);
const liveSet = (a, enabled, rev) => q(db, 'select public.mcy_owner_live_settings_set($1::uuid,$2::boolean,null,null,null,null,null,$3::int) as v', [a, enabled, rev]);
const cohortSave = (a, o = {}) => q(db, 'select public.mcy_owner_live_cohort_save($1::uuid,$2::uuid,$3,$4,$5::uuid,$6::int,$7,$8::int,$9::int,$10,$11::int) as v',
  [a, o.id ?? null, 'group', o.title ?? 'Fictional group class', o.teacher ?? T, o.max ?? null, null, null, null, o.status ?? 'open', o.rev ?? 0]);
const grant = (a, user, cohort) => q(db, 'select public.mcy_owner_entitlement_grant($1::uuid,$2::uuid,$3,$4,$5,$6::timestamptz,$7,$8::timestamptz,$9,$10,$11) as v',
  [a, user, 'cohort', cohort, 'manual_transfer', null, 'none', null, 'bank_transfer', null, key()]);
const mine = a => q(db, 'select public.mcy_my_entitlements($1::uuid) as v', [a]);
const staffRead = a => q(db, 'select public.mcy_live_staff_read($1::uuid) as v', [a]);
const cohortRow = cid => admin(() => one(db, 'select teacher_id, status, title, revision, intake_open from private.mcy_live_cohorts where id = $1', [cid]));
const cohortRev = async (a, cid) => (await readT(a)).cohorts.find(c => c.id === cid)?.revision;

const aclSnapshot = d => q(d, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '') || '|' || md5(pg_get_functiondef(p.oid))
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.prokind = 'f'
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
  union all select 'trg:' || tgrelid::regclass::text || '.' || tgname, md5(pg_get_triggerdef(oid)) from pg_trigger where not tgisinternal
  union all select 'col:' || table_schema || '.' || table_name || '.' || column_name, data_type || '|' || is_nullable || '|' || coalesce(column_default, '')
    from information_schema.columns where table_schema in ('public', 'private')
  union all select 'con:' || conrelid::regclass::text || '.' || conname, pg_get_constraintdef(oid) from pg_constraint where connamespace in ('public'::regnamespace, 'private'::regnamespace)
) s`);

async function chainDb(withDrafts = true) {
  const d = await newDb();
  for (const f of later) await d.exec(read(f));
  // Supabase default privileges: new functions and tables are granted to the API roles unless a migration revokes them.
  for (const schema of ['public', 'private']) {
    await d.exec(`alter default privileges in schema ${schema} grant all on functions to anon, authenticated, service_role;`);
    await d.exec(`alter default privileges in schema ${schema} grant all on tables to anon, authenticated, service_role;`);
  }
  await stagingConsentAcl(d);
  for (const f of aiChain) await d.exec(read(f));
  await d.exec('alter table auth.users add column if not exists is_anonymous boolean not null default false;');
  for (const f of applied) await d.exec(read(f));
  if (withDrafts) for (const f of drafts) await d.exec(read(f));
  return d;
}

// A teacher-authored (or MCY) item with one submitted version and a visibility row.
async function item(itemId, author, { kind = 'video_lesson', visible = true } = {}) {
  const hash = require('node:crypto').createHash('sha256').update(itemId).digest('hex');
  await db.query(`insert into private.mcy_content_items(item_id,kind,author_kind,author_id,created_by) values($1,$2,$3,$4,$4)`, [itemId, kind, author ? 'teacher' : 'mcy', author]);
  // R3 H1: the version is created by the author, so the account delete sets created_by to NULL through the immutable-versions guard.
  await db.query(`insert into private.mcy_content_versions(item_id,seq,content_hash,title,payload,status,created_by) values($1,1,$2,$3,$4::jsonb,'submitted',$5)`,
    [itemId, hash, `Bài ${itemId}`, JSON.stringify({ summary: 'Fictional summary' }), author]);
  await db.query(`insert into private.mcy_content_visibility(item_id,content_hash,visible) values($1,$2,$3)`, [itemId, hash, visible]);
}
const visibleOf = itemId => admin(() => q(db, 'select coalesce(bool_or(visible), false) as v from private.mcy_content_visibility where item_id = $1', [itemId]));
const choice = () => admin(() => q(db, 'select config -> $1 as v from private.mcy_display_config where singleton', ['editors_choice']));

before(async () => {
  db = await chainDb();
  before0 = await aclSnapshot(db);
  await db.exec(read(candidate));
  after0 = await aclSnapshot(db);
  await db.exec(read(fix));
  after1 = await aclSnapshot(db);
  const people = [[O, 'owner'], [O2, 'owner.two'], [O3, 'owner.three'], [T, 'teacher.t'], [U, 'teacher.u'], [E, 'teacher.ended'], [V, 'teacher.v'],
    [W, 'teacher.w'], [Q, 'teacher.q'], [R, 'teacher.r'], [S, 'teacher.s'], [P, 'teacher.p'], [K, 'teacher.k'], [Y, 'teacher.y'],
    [A, 'learner.a'], [B, 'learner.b'], [L, 'learner.l']];
  for (const [u, n] of people) await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())`, [u, `${n}.fictional@example.test`]);
  await db.query(`insert into auth.users(id,email) values($1,'unconfirmed.fictional@example.test')`, [N]);
  await db.query(`insert into auth.users(id,email,email_confirmed_at,banned_until) values($1,'banned.fictional@example.test',now(),now()+interval '30 days')`, [X]);
  for (const u of [O, O2, O3]) await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture')`, [u]);
  for (const u of [T, U, V, W, Q, R, S, P, K, Y, N, X]) await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'teacher','global','Fictional fixture')`, [u]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason,starts_at,ends_at) values($1,'teacher','global','Fictional fixture',now()-interval '3 days',now()-interval '1 day')`, [E]);
  for (const [u, name] of [[T, 'Fictional Teacher T'], [U, 'Fictional Teacher U'], [E, 'Fictional Teacher E'], [V, 'Fictional Teacher V'], [W, 'Fictional Teacher W'],
    [Q, 'Fictional Teacher Q'], [R, 'Fictional Teacher R'], [S, 'Fictional Teacher S'], [P, 'Fictional Teacher P'], [K, 'Fictional Teacher K'],
    [Y, 'Fictional Teacher Y'], [N, 'Fictional Teacher N'], [X, 'Fictional Teacher X']]) {
    await db.query(`insert into public.teachers(user_id, public_name, active) values($1,$2,true)`, [u, name]);
  }
  await db.query(`insert into public.profiles(user_id, display_name) values($1,'Fictional Learner A'),($2,'Fictional Learner B'),($3,'Fictional Learner L')`, [A, B, L]);
  await item('vid-t1', T); await item('vid-t2', T); await item('vid-t3', T); await item('vid-t4', T); await item('course-t1', T, { kind: 'course_group', visible: false });
  await item('vid-u1', U); await item('vid-m1', null); await item('vid-w1', W); await item('vid-r1', R); await item('read-m1', null, { kind: 'reading_unit' });
  await db.query(`update private.mcy_display_config set config = jsonb_set(config, '{editors_choice}', '["vid-t2","vid-u1"]'::jsonb) where singleton`);
  await db.exec('set role service_role;');
});
after(async () => { await db?.close(); });

test('catalog: one locked table, twelve service-only definer RPCs, only the intended existing objects changed; delete_my_account is byte-identical', async () => {
  // Dropping NOT NULL also removes the catalog row of a named not-null constraint on newer servers (PGlite lists it); allow that one key.
  const changed = Object.keys(before0).filter(k => before0[k] !== after0[k] && k !== 'con:private.mcy_live_cohorts.mcy_live_cohorts_teacher_id_not_null').sort();
  assert.deepEqual(changed, ['col:private.mcy_live_cohorts.teacher_id', 'con:private.mcy_live_cohorts.mcy_live_cohorts_teacher_id_fkey',
    'fn:private.mcy_content_versions_guard()', 'fn:private.mcy_live_cohorts_guard()'], 'existing objects that changed');
  assert.equal(after0['fn:public.delete_my_account(p_confirmation text)'], before0['fn:public.delete_my_account(p_confirmation text)'], 'delete_my_account (ACL, body md5) unchanged');
  for (const k of Object.keys(before0)) if (!changed.includes(k) && k !== 'con:private.mcy_live_cohorts.mcy_live_cohorts_teacher_id_not_null') assert.equal(after0[k], before0[k], `${k} unchanged`);
  const added = Object.keys(after0).filter(k => !(k in before0)).sort();
  assert.equal(added.filter(k => k.startsWith('fn:public.')).length, 12, 'twelve public functions');
  for (const fn of rpcs) assert.ok(added.some(k => k.startsWith(`fn:${fn.slice(0, fn.indexOf('('))}(`)), `${fn} added`);
  assert.ok(added.includes('rel:private.mcy_teacher_deletion_requests'));
  assert.ok(added.includes('col:private.mcy_live_cohorts.intake_open'));
  assert.ok(added.includes('trg:private.mcy_entitlements.mcy_entitlements_intake_guard'));
  assert.ok(added.includes('con:private.mcy_live_cohorts.mcy_live_cohorts_open_needs_teacher'));
  await admin(async () => {
    const owner = await q(db, 'select current_user::text as v');
    for (const fn of rpcs) {
      const meta = await one(db, `select p.prosecdef, p.proconfig, pg_get_userbyid(p.proowner) as owner from pg_proc p where p.oid = $1::regprocedure`, [fn]);
      assert.deepEqual([meta.prosecdef, meta.proconfig, meta.owner], [true, ['search_path=""'], owner], fn);
      for (const role of roles) {
        const can = role === 'public'
          ? await q(db, "select coalesce(proacl::text, '') ~ '(^|[{,])=X' as v from pg_proc where oid = $1::regprocedure", [fn])
          : await q(db, "select has_function_privilege($1, $2, 'EXECUTE') as v", [role, fn]);
        assert.equal(can, role === 'service_role', `${fn} ${role} EXECUTE`);
      }
    }
    for (const fn of helpers) {
      assert.equal(await q(db, "select coalesce(proacl::text, '') ~ '(^|[{,])=X' as v from pg_proc where oid = $1::regprocedure", [fn]), false, `${fn} PUBLIC`);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        assert.equal(await q(db, "select has_function_privilege($1, $2, 'EXECUTE') as v", [role, fn]), false, `${fn} ${role}`);
      }
      assert.deepEqual(await q(db, 'select proconfig as v from pg_proc where oid = $1::regprocedure', [fn]), ['search_path=""'], `${fn} search_path`);
    }
    assert.equal(await q(db, 'select relrowsecurity as v from pg_class where oid = $1::regclass', [table]), true, 'RLS on');
    assert.equal(await q(db, 'select count(*)::int as v from pg_policies where schemaname = $1 and tablename = $2', ['private', 'mcy_teacher_deletion_requests']), 0, 'no policy');
    assert.equal(await q(db, "select coalesce(relacl::text, '') ~ '(^|[{,])=' as v from pg_class where oid = $1::regclass", [table]), false, 'nothing granted to PUBLIC');
    for (const role of ['anon', 'authenticated', 'service_role']) {
      for (const priv of ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) {
        assert.equal(await q(db, 'select has_table_privilege($1, $2, $3) as v', [role, table, priv]), false, `${role} ${priv}`);
      }
    }
    // No foreign key from the request to the teacher: the code stays when the account goes.
    assert.equal(await q(db, `select count(*)::int as v from pg_constraint where conrelid = $1::regclass and contype = 'f'`, [table]), 2, 'only decided_by and closed_by reference auth.users (both set null)');
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role};`);
      await refused(() => queue(O), '42501');
      await refused(() => submit(T), '42501');
      await db.exec('reset role;');
    }
  });
  await refused(() => db.query(`select * from ${table}`), '42501');
});

test('guard: refused without LC0, on any drifted function, on a changed restrict-FK set and on a second run; LC1a and LC2 apply before or after, or not at all', async () => {
  const bare = await newDb();
  try {
    for (const f of later.slice(0, -1)) await bare.exec(read(f));
    await assert.rejects(bare.exec(read(candidate)), e => e.code === '55000' && /prerequisites missing/.test(e.message));
  } finally { await bare.close(); }
  const d = await chainDb(true);
  try {
    for (const fn of ['private.mcy_live_require_owner(uuid)', 'private.mcy_live_actor(uuid)', 'private.mcy_live_cohorts_guard()', 'private.mcy_content_versions_guard()', 'private.mcy_live_teacher_lock(uuid)',
      'private.mcy_content_is_teacher(uuid)', 'public.delete_my_account(text)',
      'public.mcy_owner_entitlement_grant(uuid,uuid,text,text,text,timestamptz,text,timestamptz,text,text,text)']) {
      const original = await q(d, 'select pg_get_functiondef($1::regprocedure) as v', [fn]);
      // Change the body without changing its meaning: a comment before the final dollar quote.
      const changed = original.replace(/\$function\$\s*$/, '-- drifted\n$function$\n');
      assert.notEqual(changed, original, `${fn} could be changed`);
      await d.exec(changed);
      await assert.rejects(d.exec(read(candidate)), e => e.code === '55000' && e.message.includes('drift in') && e.message.includes(fn), fn);
      await d.exec(original);
    }
    // A new ON DELETE RESTRICT reference to the teacher must be added to the checklist before this can apply.
    await d.exec('create table public.zz_new_restrict(u uuid references auth.users(id) on delete restrict);');
    await assert.rejects(d.exec(read(candidate)), e => e.code === '55000' && /ON DELETE RESTRICT/.test(e.message));
    await d.exec('drop table public.zz_new_restrict;');
    // Content events must already allow the 'transfer' kind.
    await d.exec('alter table private.mcy_content_events drop constraint mcy_content_events_kind_check; alter table private.mcy_content_events add constraint mcy_content_events_kind_check check (kind in (\'save\',\'submit\',\'import\'));');
    await assert.rejects(d.exec(read(candidate)), e => e.code === '55000' && /kind transfer/.test(e.message));
    await d.exec('alter table private.mcy_content_events drop constraint mcy_content_events_kind_check; alter table private.mcy_content_events add constraint mcy_content_events_kind_check check (kind in (\'save\',\'submit\',\'import\',\'transfer\'));');
    await d.exec(read(candidate));
    await assert.rejects(d.exec(read(candidate)), e => e.code === '55000' && /already applied/.test(e.message));
  } finally { await d.close(); }
  // Independence: without LC1a and LC2 the draft applies and a request flow works; applied before them they still apply.
  const solo = await chainDb(false);
  try {
    await solo.exec(read(candidate));
    // Round 5: without the LC2 table the pending-proposal count is 0 (the dynamic SQL is skipped, nothing fails).
    assert.equal(await q(solo, `select (private.mcy_td_counts($1::uuid) ->> 'pending_proposals')::int as v`, [randomUUID()]), 0);
  } finally { await solo.close(); }
  const reverse = await chainDb(false);
  try {
    await reverse.exec(read(candidate));
    for (const f of drafts) await reverse.exec(read(f));
  } finally { await reverse.close(); }
});

test('actors: Owner, learner, expired role, unconfirmed, banned, unknown and null cannot submit; a teacher submits once and a repeat replays', async () => {
  for (const [who, code, message] of [[O, '42501', 'teacher_required'], [A, '42501', 'teacher_required'], [E, '42501', 'teacher_required'], [N, '42501', 'teacher_required'],
    [X, '42501', 'account_blocked'], [Z, '42501', 'actor_required'], [null, '42501', 'actor_required']]) {
    await refused(() => submit(who), code, message);
  }
  await refused(() => submit(T, 'yes'), '22023', 'invalid_request');
  await refused(() => submit(T, null), '22023', 'invalid_request');
  assert.equal(await count(`${table}`), 0, 'nothing written by a refusal');
  const first = await submit(T);
  assert.equal(first.ok, true);
  assert.match(first.request.request_code, /^XOA-[0-9A-F]{6}$/);
  assert.deepEqual([first.request.status, first.request.revision, first.request.executed_step], ['submitted', 1, 0]);
  const again = await submit(T);
  assert.deepEqual([again.replayed, again.request.id], [true, first.request.id], 'a repeat answers the same request');
  assert.equal(await count(`${table} where teacher_id = $1`, [T]), 1, 'no second row');
  assert.equal(await audits('teacher_deletion.submit'), 1, 'one audit row');
  const u = await submit(U);
  assert.notEqual(u.request.id, first.request.id, 'another teacher has their own request');
  // Teachers see only their own request, their own classes and counts; never a learner.
  const mineT = await readT(T);
  assert.equal(mineT.request.id, first.request.id);
  assert.equal((await readT(U)).request.id, u.request.id);
  assert.equal((await readT(W)).request, null);
  await refused(() => readT(A), '42501', 'teacher_required');
  await refused(() => readT(O), '42501', 'teacher_required');
  // Withdrawing someone else's request or an unknown id gives the same answer.
  await refused(() => withdraw(U, first.request.id), '42501', 'deletion_access_required');
  await refused(() => withdraw(U, randomUUID()), '42501', 'deletion_access_required');
  await refused(() => withdraw(T, u.request.id), '42501', 'deletion_access_required');
  await refused(() => withdraw(T, first.request.id, 7), 'PT409', 'stale_revision');
  await refused(() => withdraw(T, null, 1), '22023', 'invalid_request');
});

test('withdraw: allowed while submitted, a repeat replays, a new request may follow, the daily limit stops a loop', async () => {
  const s = await submit(W);
  const w = await withdraw(W, s.request.id);
  assert.deepEqual([w.ok, w.request.status, w.request.revision], [true, 'withdrawn', 2]);
  assert.equal((await withdraw(W, s.request.id, 2)).replayed, true);
  assert.equal(await audits('teacher_deletion.withdraw'), 1, 'the replay writes nothing');
  await refused(() => approve(O, s.request.id, s.request.request_code, false, 2), 'PT409', 'request_not_open');
  await refused(() => refuse(O, s.request.id, 'duplicate', null, 2), 'PT409', 'request_not_open');
  const second = await submit(W);
  assert.notEqual(second.request.id, s.request.id);
  await withdraw(W, second.request.id);
  // Quota teacher: 20 audited writes in 24 hours, then PT429.
  for (let i = 0; i < 10; i += 1) { const x = await submit(Q); await withdraw(Q, x.request.id); }
  await refused(() => submit(Q), 'PT429', 'deletion_limit_reached');
  assert.equal(await count(`${table} where teacher_id = $1`, [Q]), 10);
});

test('teacher content hide and stop intake: own items and own classes only, only with an open request, never self-reversible', async () => {
  await liveSet(O, true, 1);
  // U has an open request but no right to T's item; R has none.
  await refused(() => hide(R, ['vid-r1']), 'PT409', 'no_open_request');
  await refused(() => hide(T, ['vid-u1']), '42501', 'content_access_required');
  await refused(() => hide(T, ['vid-t1', 'does-not-exist']), '42501', 'content_access_required');
  await refused(() => hide(T, ['vid-m1']), '42501', 'content_access_required');
  for (const bad of [[], null, ['vid-t1', 'vid-t1'], ['BAD ID'], Array.from({ length: 101 }, (_, i) => `x-${i}`)]) await refused(() => hide(T, bad), '22023', 'invalid_request');
  await refused(() => hide(A, ['vid-t1']), '42501', 'teacher_required');
  await refused(() => hide(O, ['vid-t1']), '42501', 'teacher_required');
  assert.equal(await visibleOf('vid-t1'), true, 'refusals changed nothing');
  const h = await hide(T, ['vid-t1', 'course-t1']);
  assert.deepEqual([h.ok, h.hidden, h.already_hidden], [true, 1, 1]);
  assert.equal(await visibleOf('vid-t1'), false);
  assert.deepEqual((await hide(T, ['vid-t1'])), { ok: true, hidden: 0, already_hidden: 1 });
  assert.equal(await count(`private.mcy_display_events where subject like 'vid-t1#%'`), 1, 'one display event');
  assert.deepEqual(await choice(), ['vid-t2', 'vid-u1'], 'the slots are untouched while a shown item stays');
  await hide(T, ['vid-t3']);
  assert.equal(await visibleOf('vid-t3'), false);
  const rows = await admin(() => db.query(`select metadata from private.audit_events where action = 'teacher_deletion.content_hide' order by occurred_at, created_at`).then(r => r.rows));
  assert.ok(rows.length >= 2);
  for (const r of rows) assert.deepEqual(Object.keys(r.metadata).sort(), ['hidden', 'requested'], 'counts only');
  // Two classes of T; a third is U's.
  const c1 = await cohortSave(O, { title: 'Lớp T một', teacher: T }); // open, will block
  const c2 = await cohortSave(O, { title: 'Lớp T hai', teacher: T }); // will be cancelled
  const c3 = await cohortSave(O, { title: 'Lớp T ba', teacher: T }); // will be finished
  const cu = await cohortSave(O, { title: 'Lớp U', teacher: U });
  await grant(O, A, c1.id); await grant(O, A, c2.id); await grant(O, B, c3.id);
  await refused(() => stop(U, c1.id), '42501', 'cohort_access_required');
  await refused(() => stop(T, cu.id), '42501', 'cohort_access_required');
  await refused(() => stop(T, randomUUID()), '42501', 'cohort_access_required');
  await refused(() => stop(R, c1.id), '42501', 'cohort_access_required');
  const s1 = await stop(T, c1.id);
  assert.deepEqual([s1.ok, s1.intake_open, s1.revision], [true, false, c1.revision + 1]);
  assert.equal((await stop(T, c1.id)).replayed, true);
  assert.equal(await audits('teacher_deletion.stop_intake'), 1);
  // New enrolments of a stopped class are refused; an existing learner's row is not touched; the Owner may reopen.
  await refused(() => grant(O, L, c1.id), 'PT409', 'cohort_intake_closed');
  const mA = await mine(A);
  assert.ok(mA.entitlements.some(e => e.cohort_id === c1.id && e.state === 'active'), 'A keeps the enrolment');
  await refused(() => intakeSet(U, c1.id, true, s1.revision), '42501', 'owner_required');
  await refused(() => intakeSet(O, c1.id, true, 1), 'PT409', 'stale_revision');
  const reopened = await intakeSet(O, c1.id, true, s1.revision);
  assert.deepEqual([reopened.intake_open, reopened.revision], [true, s1.revision + 1]);
  assert.equal((await intakeSet(O, c1.id, true, 1)).replayed, true);
  const ok = await grant(O, L, c1.id);
  assert.equal(ok.cohort_id, c1.id, 'intake open again: the enrolment is accepted');
  // The stop is final for T's flow: close it again, and keep it closed for the rest of the scenario.
  await stop(T, c1.id);
  await cohortSave(O, { id: c2.id, title: 'Lớp T hai', teacher: T, status: 'cancelled', rev: c2.revision });
  await cohortSave(O, { id: c3.id, title: 'Lớp T ba', teacher: T, status: 'finished', rev: c3.revision });
  await refused(() => stop(T, c2.id), 'PT409', 'cohort_closed');
  await refused(() => intakeSet(O, c3.id, false, 2), 'PT409', 'cohort_closed');
  const view = await readT(T);
  assert.deepEqual(view.cohorts.map(c => `${c.status}:${c.intake_open}`).sort(), ['cancelled:true', 'finished:true', 'open:false']);
  assert.deepEqual([view.items, view.visible_items], [5, 2]);
  // Round 5: the teacher sees what still blocks (numbers only): the open class; the cancelled and finished ones do not count.
  assert.deepEqual(view.blockers, { open_cohorts: 1, pending_proposals: 0, other: 0, total: 1 });
  const text = JSON.stringify(view);
  for (const word of [A, B, L, 'Fictional Learner', '@', 'example.test', 'refuse_note', 'counts_at_approval']) assert.equal(text.includes(word), false, `teacher read holds no ${word}`);
});

test('Owner: the queue and checklist are Owner-only; refusing keeps a private note; approval needs the typed code, the revision and no blocker', async () => {
  const mineT = (await readT(T)).request;
  for (const who of [T, U, A, E, Z, null]) {
    await refused(() => queue(who), '42501');
    await refused(() => checklist(who, mineT.id), '42501');
    await refused(() => approve(who, mineT.id, mineT.request_code), '42501');
    await refused(() => execute(who, mineT.id), '42501');
    await refused(() => refuse(who, mineT.id, 'duplicate'), '42501');
    await refused(() => transfer(who, ['vid-t2']), '42501');
  }
  const qv = await queue(O);
  assert.ok(qv.requests.length >= 3);
  assert.ok(qv.requests.every(r => 'teacher_name' in r && !('teacher_id' in r)), 'the queue never returns a teacher id');
  assert.deepEqual(qv.requests.slice(0, 2).map(r => r.status), ['submitted', 'submitted'], 'open requests first');
  const cl = await checklist(O, mineT.id);
  assert.deepEqual([cl.counts.open_cohorts, cl.counts.pending_proposals, cl.counts.open_cohort_learners, cl.counts.cancelled_learners, cl.counts.legacy_total, cl.counts.blockers],
    [1, 0, 2, 1, 0, 1]);
  assert.deepEqual([cl.blocked, cl.needs_learners_notified], [true, true]);
  assert.deepEqual([cl.counts.items, cl.counts.visible_items], [5, 2]);
  await refused(() => checklist(O, randomUUID()), '22023', 'request_not_found');
  // Wrong code, stale revision, unknown id, blockers.
  await refused(() => approve(O, mineT.id, 'XOA-000000'), '22023', 'code_mismatch');
  await refused(() => approve(O, mineT.id, mineT.request_code, true, 5), 'PT409', 'stale_revision');
  await refused(() => approve(O, randomUUID(), mineT.request_code), '22023', 'request_not_found');
  await refused(() => approve(O, mineT.id, mineT.request_code, true), 'PT409', 'blockers_remain');
  assert.equal((await checklist(O, mineT.id)).request.status, 'submitted', 'a refused approval changes nothing');
  // Refuse U's request with a code and a private note.
  const uReq = (await readT(U)).request;
  await refused(() => refuse(O, uReq.id, 'because'), '22023', 'invalid_request');
  await refused(() => refuse(O, uReq.id, 'duplicate', 'x'.repeat(301)), '22023', 'invalid_request');
  await refused(() => refuse(O, uReq.id, 'duplicate', null, 4), 'PT409', 'stale_revision');
  const r1 = await refuse(O, uReq.id, 'identity_unclear', '  Ghi chú riêng của Owner  ');
  assert.deepEqual([r1.request.status, r1.request.refuse_reason_code, r1.request.refuse_note, r1.request.revision], ['refused', 'identity_unclear', 'Ghi chú riêng của Owner', 2]);
  assert.equal((await refuse(O, uReq.id, 'identity_unclear', null, 2)).replayed, true);
  await refused(() => refuse(O, uReq.id, 'duplicate', null, 2), 'PT409', 'request_not_open');
  assert.equal(await audits('teacher_deletion.refuse'), 1);
  const tv = JSON.stringify(await readT(U));
  assert.ok(tv.includes('identity_unclear'), 'the teacher sees the reason code');
  assert.equal(tv.includes('Ghi chú'), false, 'and never the note');
  const auditText = JSON.stringify(await admin(() => db.query(`select metadata, reason from private.audit_events where action = 'teacher_deletion.refuse'`).then(r => r.rows)));
  assert.equal(auditText.includes('Ghi chú'), false, 'the audit log never holds the note');
  // U may ask again after a refusal.
  assert.notEqual((await submit(U)).request.id, uReq.id);
  // The Owner is never the subject (rows are written as the fixture admin: the RPCs cannot make them).
  const own = await admin(async () => [await q(db, `insert into ${table}(request_code, teacher_id) values('XOA-AAAAAA', $1) returning id as v`, [O]),
    await q(db, `insert into ${table}(request_code, teacher_id) values('XOA-BBBBBB', $1) returning id as v`, [O2])]);
  await refused(() => approve(O, own[0], 'XOA-AAAAAA'), '42501', 'owner_cannot_be_subject');
  await refused(() => approve(O, own[1], 'XOA-BBBBBB'), '42501', 'owner_cannot_be_subject');
  await admin(() => db.query(`update ${table} set status = 'withdrawn', decided_at = now() where id = any($1::uuid[])`, [own]));
  // The Owner's own daily limit.
  await admin(() => db.query(`insert into private.audit_events(actor_id, actor_type, action, outcome) select $1, 'user', 'content.transfer_owner', 'success' from generate_series(1, 100)`, [O3]));
  const wReq = (await submit(U)).request;
  await refused(() => refuse(O3, wReq.id, 'duplicate'), 'PT429', 'deletion_limit_reached');
});

test('legacy rows that restrict the teacher block approval and execution, and are counted', async () => {
  const s = (await submit(V)).request;
  await admin(async () => {
    await db.exec('set session_replication_role = replica;');
    await db.query(`insert into public.session_review_events(session_version_id, reviewer_id, review_type, decision) values($1,$2,'fictional','approved')`, [randomUUID(), V]);
    await db.exec('set session_replication_role = origin;');
  });
  const cl = await checklist(O, s.id);
  assert.deepEqual([cl.counts.legacy.session_review_events, cl.counts.legacy_total, cl.counts.blockers, cl.blocked], [1, 1, 1, true]);
  await refused(() => approve(O, s.id, s.request_code, true), 'PT409', 'blockers_remain');
  await admin(async () => {
    await db.exec('set session_replication_role = replica;');
    await db.query('delete from public.session_review_events where reviewer_id = $1', [V]);
    await db.exec('set session_replication_role = origin;');
  });
  assert.equal((await checklist(O, s.id)).blocked, false);
  await withdraw(V, s.id);
});

test('cohort guard: only the narrow exception exists; an open class keeps blocking at the database', async () => {
  const [open, done] = await admin(async () => [await q(db, `select id as v from private.mcy_live_cohorts where title = 'Lớp T một'`),
    await q(db, `select id as v from private.mcy_live_cohorts where title = 'Lớp T ba'`)]);
  await admin(async () => {
    const guard = e => e.code === '42501' && e.message === 'cohort_change_not_allowed';
    await assert.rejects(() => db.query('update private.mcy_live_cohorts set teacher_id = null where id = $1', [done]), guard, 'closed class: not while the account exists');
    await assert.rejects(() => db.query('update private.mcy_live_cohorts set teacher_id = $2 where id = $1', [done, U]), guard, 'closed class: no hand move');
    await assert.rejects(() => db.query(`update private.mcy_live_cohorts set title = 'Sửa tay' where id = $1`, [done]), guard);
    await assert.rejects(() => db.query(`update private.mcy_live_cohorts set status = 'open' where id = $1`, [done]), guard);
    await assert.rejects(() => db.query('delete from private.mcy_live_cohorts where id = $1', [done]), guard);
    await assert.rejects(() => db.query('update private.mcy_live_cohorts set teacher_id = null where id = $1', [open]), e => e.code === '23514' && /open_needs_teacher/.test(e.message), 'open class: structural CHECK');
    await assert.rejects(() => db.exec('truncate private.mcy_live_cohorts'), e => e.code === '42501' || e.code === '0A000', 'truncate refused (by the trigger or by the foreign keys)');
    // A request that is not executing is no reason: deleting the account of a teacher with an ended class fails closed.
    const g = randomUUID();
    await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'ghost.fictional@example.test',now())`, [g]);
    await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'teacher','global','Fictional fixture')`, [g]);
    await db.query(`insert into public.teachers(user_id, public_name, active) values($1,'Fictional Teacher G',true)`, [g]);
    const c = await q(db, `insert into private.mcy_live_cohorts(kind,title,teacher_id,status) values('group','Lớp của G',$1,'finished') returning id as v`, [g]);
    await assert.rejects(() => db.query('delete from auth.users where id = $1', [g]), guard, 'no executing request: the guard refuses the SET NULL');
    assert.equal((await one(db, 'select teacher_id from private.mcy_live_cohorts where id = $1', [c])).teacher_id, g);
    const oc = await q(db, `insert into private.mcy_live_cohorts(kind,title,teacher_id,status) values('group','Lớp mở của G',$1,'open') returning id as v`, [g]);
    await db.query(`insert into ${table}(request_code, teacher_id, status, decided_at) values('XOA-CCCCCC', $1, 'executing', now())`, [g]);
    const reqId = (await one(db, `select id from ${table} where request_code = 'XOA-CCCCCC'`)).id;
    await db.query(`select set_config('mcy.teacher_deletion', $1, false)`, [reqId]);
    await assert.rejects(() => db.query('delete from auth.users where id = $1', [g]), e => e.code === '23514' && /open_needs_teacher/.test(e.message), 'even executing: an open class blocks');
    await db.query(`select set_config('mcy.teacher_deletion', '', false)`);
    await db.query('update private.mcy_live_cohorts set status = $2 where id = $1', [oc, 'cancelled']);
    // R3 N2: an executing request alone is not enough (an account removed any other way, e.g. delete_my_account after the role ended):
    // the transaction-local marker that only execute sets must carry the request id.
    await assert.rejects(() => db.query('delete from auth.users where id = $1', [g]), guard, 'executing request but no marker: refused');
    await db.query(`select set_config('mcy.teacher_deletion', $1, false)`, [randomUUID()]);
    await assert.rejects(() => db.query('delete from auth.users where id = $1', [g]), guard, 'a marker of another request: refused');
    assert.equal((await one(db, 'select teacher_id from private.mcy_live_cohorts where id = $1', [c])).teacher_id, g);
    await db.query(`select set_config('mcy.teacher_deletion', $1, false)`, [reqId]);
    await db.query('delete from auth.users where id = $1', [g]);
    await db.query(`select set_config('mcy.teacher_deletion', '', false)`);
    assert.equal((await one(db, 'select teacher_id, status from private.mcy_live_cohorts where id = $1', [c])).teacher_id, null, 'executing request, marker set, account gone: SET NULL allowed');
    await db.query(`update ${table} set status = 'done', teacher_id = null where request_code = 'XOA-CCCCCC'`);
  });
});

test('approve and execute: running classes moved away, cancelled learners marked notified, content hidden, then one transactional delete; learners keep access and history', async () => {
  const mineT = (await readT(T)).request;
  const [c1, c2, c3] = await admin(async () => [await q(db, `select id as v from private.mcy_live_cohorts where title = 'Lớp T một'`),
    await q(db, `select id as v from private.mcy_live_cohorts where title = 'Lớp T hai'`), await q(db, `select id as v from private.mcy_live_cohorts where title = 'Lớp T ba'`)]);
  const before = { c2: await cohortRow(c2), c3: await cohortRow(c3) };
  await refused(() => execute(O, mineT.id), 'PT409', 'request_not_approved');
  // The Owner moves the running class to U (the stopped intake moves with it) and transfers content.
  const rev1 = (await cohortRow(c1)).revision;
  await cohortSave(O, { id: c1, title: 'Lớp T một', teacher: U, rev: rev1 });
  // Content the Owner chose: two items go to MCY (one still shown), one goes to another teacher, the rest is hidden at execution.
  const tr = await transfer(O, ['vid-t4', 'vid-t3'], null);
  assert.deepEqual([tr.moved, tr.already_there], [2, 0]);
  assert.deepEqual(await admin(() => q(db, `select jsonb_agg(author_kind || ':' || coalesce(author_id::text, '-') order by item_id) as v from private.mcy_content_items where item_id in ('vid-t3','vid-t4')`)), ['mcy:-', 'mcy:-']);
  assert.equal((await transfer(O, ['vid-t4'], null)).already_there, 1, 'a repeat moves nothing');
  const toU = await transfer(O, ['vid-t1'], U);
  assert.deepEqual([toU.moved, toU.shares_closed], [1, 0]);
  await refused(() => transfer(O, ['vid-t3'], T), '22023', 'content_not_teacher_authored');
  await refused(() => transfer(O, ['vid-t2'], A), '22023', 'teacher_not_active');
  await refused(() => transfer(O, ['vid-t2'], O), '22023', 'invalid_transfer');
  await refused(() => transfer(O, ['read-m1'], U), '22023', 'content_kind_not_transferable');
  await refused(() => transfer(O, ['no-such'], null), '22023', 'content_item_not_found');
  await refused(() => transfer(O, [], null), '22023', 'invalid_transfer');
  assert.equal(await count(`private.mcy_content_events where kind = 'transfer'`), 3);
  // Accepted and pending invitations of the same person.
  await admin(async () => {
    await db.query(`insert into private.workspace_invites(email_hash, role, scope_type, token_hash, expires_at, accepted_at, accepted_by) values($1,'teacher','global',$2,now()+interval '10 days',now(),$3)`, ['a'.repeat(64), 'tok-accepted', T]);
    await db.query(`insert into private.workspace_invites(email_hash, role, scope_type, token_hash, expires_at) values($1,'teacher','global',$2,now()+interval '10 days')`, ['a'.repeat(64), 'tok-pending']);
    await db.query(`insert into private.workspace_invites(email_hash, role, scope_type, token_hash, expires_at) values($1,'teacher','global',$2,now()+interval '10 days')`, ['b'.repeat(64), 'tok-other-person']);
    // LC2: a class proposal of T. Round 5: while pending it blocks; once closed it is removed by the account delete (its guard allows
    // the cascade only once the account row is gone).
    await db.query(`insert into private.mcy_live_cohort_proposals(teacher_id, kind, title, course_item_id, idempotency_key, request_hash) values($1,'group','Đề xuất của T','course-t1','td-proposal-key-1',$2)`, [T, 'c'.repeat(64)]);
  });
  const pend = await checklist(O, mineT.id);
  assert.deepEqual([pend.counts.open_cohorts, pend.counts.pending_proposals, pend.counts.blockers, pend.blocked], [0, 1, 1, true], 'a pending proposal blocks');
  assert.deepEqual((await readT(T)).blockers, { open_cohorts: 0, pending_proposals: 1, other: 0, total: 1 }, 'and the teacher sees it');
  await refused(() => approve(O, mineT.id, mineT.request_code, true), 'PT409', 'blockers_remain');
  // Closed by hand here (the LC2 RPCs are exercised in the round 5 test below); the guard allows a pending row to close.
  await admin(() => db.query(`update private.mcy_live_cohort_proposals set status = 'withdrawn', closed_at = now() where idempotency_key = 'td-proposal-key-1'`));
  // Round 5 (L4): fixture audit rows that carry a teacher UUID the way the certificate decision and profile submit RPCs write them,
  // for T and for U (U's must stay). The LC0 cohort rows of T (cohortSave above) and of U's class already carry teacher_id.
  await admin(async () => {
    for (const who of [T, U]) {
      await db.query(`insert into private.audit_events(actor_id, actor_type, action, object_schema, object_table, object_id, outcome, metadata)
        values($1,'user','owner.teacher_certificate.approved','private','mcy_teacher_certificates',gen_random_uuid(),'success',jsonb_build_object('teacher_id',$2::uuid))`, [O, who]);
      await db.query(`insert into private.audit_events(actor_id, actor_type, action, object_schema, object_table, object_id, outcome, metadata)
        values(null,'system','teacher.profile.submitted','private','mcy_teacher_profile_versions',$1,'success','{"seq":1}'::jsonb)`, [who]);
    }
  });
  const holdsT = `private.audit_events a where to_jsonb(a)::text like '%' || $1 || '%'`;
  const tRows = await count(`private.audit_events a where a.metadata ->> 'teacher_id' = $1 or a.object_id = $1::uuid`, [T]);
  assert.ok(tRows >= 6, `T's UUID is in the audit log before execute (${tRows} rows: LC0 cohort rows, certificate decision, profile submit)`);
  assert.ok(await count(`private.audit_events where action in ('live.cohort_create','live.cohort_update') and metadata ->> 'teacher_id' = $1`, [T]) >= 4, 'LC0 cohort rows name T');
  const uSnap = () => admin(() => q(db, `select jsonb_agg(to_jsonb(a) order by a.id) as v from private.audit_events a where a.metadata ->> 'teacher_id' = $1 or a.object_id = $1::uuid`, [U]));
  const uBefore = await uSnap();
  assert.ok(uBefore.length >= 3, 'U has its own rows');
  // LC1a reads metadata ->> 'teacher_id': when U took over the class moved from T.
  const sinceU = () => admin(() => q(db, `select private.mcy_notify_teacher_since($1::uuid, $2::uuid)::text as v`, [c1, U]));
  const sinceUBefore = await sinceU();
  assert.notEqual(sinceUBefore, '-infinity', 'U took over c1');
  // R3 H1: T created versions; while the account exists the guard still refuses any change of created_by (also to NULL).
  assert.equal(await count('private.mcy_content_versions where created_by = $1', [T]), 5, 'T created five versions');
  await admin(async () => {
    await assert.rejects(() => db.query(`update private.mcy_content_versions set created_by = null where item_id = 'vid-u1'`), e => e.code === '42501' && e.message === 'content_versions_are_immutable');
    await assert.rejects(() => db.query(`update private.mcy_content_versions set created_by = $1 where item_id = 'vid-u1'`, [O]), e => e.code === '42501' && e.message === 'content_versions_are_immutable');
    await assert.rejects(() => db.query(`update private.mcy_content_versions set title = 'x' where item_id = 'vid-t1'`), e => e.code === '42501' && e.message === 'content_versions_are_immutable');
  });
  const cl = await checklist(O, mineT.id);
  assert.deepEqual([cl.counts.open_cohorts, cl.counts.pending_proposals, cl.counts.blockers, cl.counts.cancelled_learners, cl.counts.finished_cohorts, cl.counts.items, cl.counts.visible_items], [0, 0, 0, 1, 1, 2, 1]);
  await refused(() => approve(O, mineT.id, mineT.request_code, false), 'PT409', 'learners_not_notified');
  assert.equal((await checklist(O, mineT.id)).request.status, 'submitted');
  const ap = await approve(O, mineT.id, mineT.request_code, true);
  assert.deepEqual([ap.ok, ap.request.status, ap.request.revision], [true, 'executing', 2]);
  assert.equal(ap.request.counts_at_approval.learners_notified, true);
  assert.equal((await approve(O, mineT.id, mineT.request_code, true)).replayed, true, 'a repeat approval replays');
  assert.equal(await audits('teacher_deletion.approve'), 1);
  const usersBefore = await count('auth.users');
  const done = await execute(O, mineT.id);
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.deepEqual([done.request.status, done.request.executed_step], ['done', 6]);
  // The account and everything that cascades are gone; nobody else.
  assert.equal(await count('auth.users'), usersBefore - 1);
  assert.equal(await count('auth.users where id = $1', [T]), 0);
  for (const t of ['private.role_assignments', 'public.teachers']) assert.equal(await count(`${t} where user_id = $1`, [T]), 0, t);
  assert.equal(await count('auth.users where id = any($1::uuid[])', [[U, A, B, L, O]]), 5, 'other accounts untouched');
  // Ended classes keep everything but the teacher reference.
  for (const [cid, was] of [[c2, before.c2], [c3, before.c3]]) {
    const now = await cohortRow(cid);
    assert.deepEqual([now.teacher_id, now.status, now.title, now.revision], [null, was.status, was.title, was.revision], 'only the teacher reference went');
  }
  assert.equal((await cohortRow(c1)).teacher_id, U, 'the moved class is untouched');
  // Learners keep access and history: the enrolment, the cohort (as "no teacher") and the schedule still read.
  await refused(() => mine(null), '42501');
  const mA = await mine(A);
  const e2 = mA.entitlements.find(e => e.cohort_id === c2);
  assert.deepEqual([e2.state, e2.cohort.status, e2.cohort.teacher_name], ['active', 'cancelled', null]);
  const mB = await mine(B);
  assert.deepEqual([mB.entitlements[0].state, mB.entitlements[0].cohort.status, mB.entitlements[0].cohort.teacher_name], ['active', 'finished', null]);
  assert.equal(await count('private.mcy_entitlements where cohort_id = any($1::uuid[]) and status = $2', [[c2, c3], 'active']), 2);
  const staff = await staffRead(O);
  const ended = staff.cohorts.filter(c => [c2, c3].includes(c.id));
  assert.deepEqual(ended.map(c => [c.teacher_id, c.teacher_name]), [[null, null], [null, null]], 'the Owner read tolerates a class without a teacher');
  // Content: everything of T is hidden and unattributed; the transfer log no longer names the account.
  for (const i of ['vid-t1', 'vid-t2', 'vid-t3', 'course-t1']) assert.equal(await visibleOf(i), false, `${i} hidden`);
  assert.equal(await visibleOf('vid-t4'), true, 'content the Owner moved to MCY keeps showing');
  assert.deepEqual(await choice(), ['vid-u1'], 'the slot of the hidden item was released');
  assert.deepEqual(await admin(() => q(db, `select jsonb_agg(item_id || ':' || author_kind || ':' || coalesce(author_id::text, '-') order by item_id) as v from private.mcy_content_items where item_id in ('vid-t1','vid-t2','vid-t3','vid-t4','course-t1')`)),
    ['course-t1:teacher:-', `vid-t1:teacher:${U}`, 'vid-t2:teacher:-', 'vid-t3:mcy:-', 'vid-t4:mcy:-']);
  assert.equal(await count(`private.mcy_content_events where kind = 'transfer' and payload::text like $1`, [`%${T}%`]), 0, 'no transfer event keeps the id');
  // Invitations: the same person's pending invite expired, the accepted row lost its hash, another person's is untouched.
  assert.equal(await count(`private.workspace_invites where token_hash = 'tok-pending' and expires_at <= now()`), 1);
  assert.equal(await count(`private.workspace_invites where token_hash = 'tok-other-person' and expires_at > now()`), 1);
  assert.equal(await count(`private.workspace_invites where token_hash = 'tok-accepted' and email_hash = $1`, ['a'.repeat(64)]), 0);
  // R3 L3: the pending invite keeps no hash of the person's email either (it expired and got its own random hash).
  assert.equal(await count(`private.workspace_invites where email_hash = $1`, ['a'.repeat(64)]), 0, 'no row keeps the hash');
  assert.equal(await count(`private.workspace_invites where token_hash = 'tok-other-person' and email_hash = $1`, ['b'.repeat(64)]), 1);
  assert.equal(await count(`private.workspace_invites where token_hash in ('tok-accepted','tok-pending') and email_hash ~ '^[0-9a-f]{64}$'
    and email_hash <> all (array[$1,$2]::text[])`, ['a'.repeat(64), 'b'.repeat(64)]), 2);
  // R3 H1: the five versions of T stay (same hash, same content) and lost only the creator; the proposal went with the account.
  assert.equal(await count('private.mcy_content_versions where item_id in (\'vid-t1\',\'vid-t2\',\'vid-t3\',\'vid-t4\',\'course-t1\') and created_by is null'), 5);
  assert.equal(await count('private.mcy_content_versions where created_by = $1', [T]), 0);
  assert.equal(await count('private.mcy_content_versions where created_by is null and item_id like $1', ['vid-u%']), 0, 'another teacher keeps the creator');
  assert.equal(await count('private.mcy_live_cohort_proposals where teacher_id = $1', [T]), 0, 'the proposal cascaded');
  // Round 5 (L4): T's UUID appears nowhere in the audit log (metadata, object_id, actor_id); U's rows are byte-identical; the step 2 row
  // records how many rows were cleared and holds no UUID of T; LC1a still finds when U took over the class that came from T.
  assert.equal(await count(holdsT, [T]), 0, 'no audit row holds T');
  assert.deepEqual(await uSnap(), uBefore, "U's audit rows untouched");
  const step2 = await admin(() => one(db, `select metadata from private.audit_events where action = 'teacher_deletion.execute_step' and metadata ->> 'step' = '2' and metadata ->> 'request_id' = $1`, [mineT.id]));
  assert.equal(step2.metadata.redacted, tRows, 'the redaction count is recorded');
  assert.equal(JSON.stringify(step2.metadata).includes(T), false);
  assert.ok(await count(`private.audit_events where action in ('live.cohort_create','live.cohort_update') and metadata ? 'teacher_id' and metadata -> 'teacher_id' = 'null'::jsonb`) >= 4, 'the key stays, as JSON null');
  assert.equal(await sinceU(), sinceUBefore, 'LC1a teacher_since unchanged for U');
  assert.equal(await admin(() => q(db, `select private.mcy_notify_teacher_since($1::uuid, $2::uuid)::text as v`, [c2, T])), '-infinity', 'the redacted teacher is nobody');
  await admin(async () => {
    await assert.rejects(() => db.query(`update private.mcy_content_versions set created_by = null where item_id = 'vid-u1'`), e => e.code === '42501', 'the exception is closed again');
  });
  // The request keeps only the code, timestamps and counts; no email, name or note; no id of the teacher.
  const row = await admin(() => one(db, `select to_jsonb(r) as v from ${table} r where id = $1`, [mineT.id]));
  assert.deepEqual([row.v.status, row.v.teacher_id, row.v.refuse_note, row.v.request_code], ['done', null, null, mineT.request_code]);
  const trail = JSON.stringify(await admin(() => db.query(`select actor_id, action, object_id, reason, metadata from private.audit_events where action like 'teacher_deletion.%' order by occurred_at, created_at`).then(r => r.rows)));
  for (const word of [T, '@', 'example.test', 'Fictional', 'Ghi chú']) assert.equal((trail + JSON.stringify(row.v)).includes(word), false, `no ${word} in the audit or the request`);
  for (const r of await admin(() => db.query(`select action, metadata from private.audit_events where action like 'teacher_deletion.%'`).then(r => r.rows))) {
    for (const k of Object.keys(r.metadata)) assert.ok(['request_id', 'step', 'counts', 'hidden', 'requested', 'cohort_id', 'guard', 'redacted'].includes(k), `${r.action} metadata key ${k}`);
    if ('redacted' in r.metadata) assert.ok(Number.isInteger(r.metadata.redacted) && r.metadata.redacted >= 0, 'redacted is a count');
  }
  assert.equal(await count('private.audit_events where actor_id = $1', [T]), 0, 'the teacher left no actor reference in the audit log');
  assert.deepEqual(await Promise.all([audits('teacher_deletion.done'), audits('teacher_deletion.execute_step')]), [1, 4]);
  // Idempotent repeat: no second delete, no new audit row, nothing else removed.
  const again = await execute(O, mineT.id);
  assert.deepEqual([again.ok, again.replayed, again.request.status], [true, true, 'done']);
  assert.equal(await audits('teacher_deletion.done'), 1);
  assert.equal(await count('auth.users'), usersBefore - 1);
  assert.equal((await approve(O, mineT.id, mineT.request_code, true, 3)).replayed, true, 'a repeat approval of a finished request replays');
  await refused(() => refuse(O, mineT.id, 'duplicate', null, 3), 'PT409', 'request_not_open');
  // The orphaned item can still move to MCY.
  assert.equal((await transfer(O, ['vid-t2'], null)).moved, 1);
  assert.deepEqual(await admin(() => q(db, `select author_kind as v from private.mcy_content_items where item_id = 'vid-t2'`)), 'mcy');
  // The closed request cannot be changed by hand either.
  await admin(async () => {
    for (const [sql, args] of [[`update ${table} set status = 'submitted' where id = $1`, [mineT.id]], [`update ${table} set request_code = 'XOA-FFFFFF' where id = $1`, [mineT.id]],
      [`update ${table} set teacher_id = $2 where id = $1`, [mineT.id, U]], [`update ${table} set revision = 9 where id = $1`, [mineT.id]], [`delete from ${table} where id = $1`, [mineT.id]]]) {
      await assert.rejects(() => db.query(sql, args), e => e.code === '42501' && e.message === 'deletion_request_change_not_allowed', sql);
    }
    await assert.rejects(() => db.exec(`truncate ${table}`), e => e.code === '42501');
  });
});

test('execute failures are recorded, not raised: a new running class blocks, a database blocker rolls steps 2 to 4 back, a retry then finishes', async () => {
  const s = (await submit(R)).request;
  await approve(O, s.id, s.request_code, false);
  // A new running class after the approval is caught by the recheck in step 1.
  const cr = await cohortSave(O, { title: 'Lớp mới của R', teacher: R });
  const blocked = await execute(O, s.id);
  assert.deepEqual([blocked.ok, blocked.error, blocked.request.status, blocked.request.last_error_code, blocked.counts.open_cohorts], [false, 'blockers_remain', 'executing', 'blockers_remain', 1]);
  assert.equal(await count('auth.users where id = $1', [R]), 1, 'nothing was deleted');
  // R3 round 4 (L1): the failure code is the Owner's; the teacher read has no such key, the Owner queue keeps it.
  assert.equal('last_error_code' in (await readT(R)).request, false, 'teacher view: no last_error_code');
  assert.equal((await queue(O)).requests.find(x => x.id === s.id).last_error_code, 'blockers_remain', 'Owner view: kept');
  assert.equal(await visibleOf('vid-r1'), true, 'nothing was hidden');
  assert.equal(await audits('teacher_deletion.failed'), 1);
  await cohortSave(O, { id: cr.id, title: 'Lớp mới của R', teacher: R, status: 'cancelled', rev: cr.revision });
  // A reference the checklist does not know (a table added later) fails at the database: the subtransaction rolls steps 2 to 4 back.
  await admin(async () => {
    await db.exec('create table public.zz_probe(u uuid references auth.users(id) on delete restrict);');
    await db.query('insert into public.zz_probe(u) values($1)', [R]);
  });
  const failed = await execute(O, s.id);
  assert.deepEqual([failed.ok, failed.error, failed.request.status], [false, 'blockers_remain', 'executing']);
  assert.equal(await count('auth.users where id = $1', [R]), 1);
  assert.equal(await visibleOf('vid-r1'), true, 'step 2 rolled back');
  assert.equal(await count(`private.role_assignments where user_id = $1 and status = 'active'`, [R]), 1, 'step 4 rolled back');
  assert.equal(await count('public.teachers where user_id = $1 and active', [R]), 1, 'teacher profile still active');
  assert.equal(await count(`private.audit_events where action = 'teacher_deletion.execute_step' and metadata ->> 'request_id' = $1`, [s.id]), 0, 'step rows rolled back too');
  assert.equal(await audits('teacher_deletion.failed'), 2);
  await admin(() => db.exec('drop table public.zz_probe;'));
  const retry = await execute(O, s.id);
  assert.equal(retry.ok, true, JSON.stringify(retry));
  assert.equal(await count('auth.users where id = $1', [R]), 0);
  assert.equal((await cohortRow(cr.id)).teacher_id, null, 'the cancelled class lost only its teacher');
  assert.equal(await visibleOf('vid-r1'), false);
  // Resume: the account is already gone (a crash after the delete cannot happen in one transaction, but the path is safe).
  const w = (await submit(W)).request;
  await approve(O, w.id, w.request_code, false);
  await admin(async () => {
    await db.query(`select set_config('mcy.teacher_deletion', $1, false)`, [w.id]);
    await db.query('delete from auth.users where id = $1', [W]);
    await db.query(`select set_config('mcy.teacher_deletion', '', false)`);
  });
  // R3 M1: once the account is gone the request can only be finished, not refused.
  await refused(() => refuse(O, w.id, 'other', null, 2), 'PT409', 'request_not_open');
  const resumed = await execute(O, w.id);
  assert.deepEqual([resumed.ok, resumed.request.status, resumed.request.executed_step], [true, 'done', 6]);
  assert.equal(await count(`${table} where teacher_id = $1`, [W]), 0, 'the earlier withdrawn requests lost the reference too');
});

test('unconfirmed or blocked actors never reach the Owner RPCs; learners and other teachers are refused everywhere', async () => {
  const req = (await queue(O)).requests[0];
  for (const who of [N, X, Z, null, A, U, E]) {
    await refused(() => checklist(who, req.id), '42501');
    await refused(() => intakeSet(who, randomUUID(), true, 1), '42501');
    await refused(() => stop(who, randomUUID()), '42501');
  }
  await refused(() => checklist(O, null), '22023', 'invalid_request');
  await refused(() => intakeSet(O, randomUUID(), true, 1), '22023', 'cohort_not_found');
  await refused(() => intakeSet(O, null, true, 1), '22023', 'invalid_request');
});

test('R3 M1: an approved request is not a dead end; the Owner refuses it or the teacher withdraws it while the account exists', async () => {
  // P: approved, a new running class then blocks the execution; the Owner refuses the executing request.
  const p = (await submit(P)).request;
  const ap = await approve(O, p.id, p.request_code, false);
  assert.equal(ap.request.status, 'executing');
  await cohortSave(O, { title: 'Lớp mới của P', teacher: P });
  const blocked = await execute(O, p.id);
  assert.deepEqual([blocked.ok, blocked.error, blocked.request.status], [false, 'blockers_remain', 'executing']);
  await refused(() => refuse(O, p.id, 'other', null, 99), 'PT409', 'stale_revision');
  const rf = await refuse(O, p.id, 'open_dispute', 'Ghi chú riêng', blocked.request.revision);
  assert.deepEqual([rf.ok, rf.request.status, rf.request.refuse_reason_code], [true, 'refused', 'open_dispute']);
  // R3 N4: the Owner who refused is the closer; decided_by stays the approver (here the same Owner) and is not rewritten.
  assert.deepEqual(await admin(() => one(db, `select decided_by, closed_by from ${table} where id = $1`, [p.id])), { decided_by: O, closed_by: O });
  assert.equal(await count('auth.users where id = $1', [P]), 1, 'the account stays');
  await refused(() => execute(O, p.id), 'PT409', 'request_not_approved');
  assert.equal((await refuse(O, p.id, 'open_dispute', null, rf.request.revision)).replayed, true);
  await refused(() => refuse(O, p.id, 'duplicate', null, rf.request.revision), 'PT409', 'request_not_open');
  assert.equal((await submit(P)).request.status, 'submitted', 'the teacher may ask again');
  // Y: approved; the teacher withdraws before anything ran.
  const y = (await submit(Y)).request;
  const ay = await approve(O, y.id, y.request_code, false);
  await refused(() => withdraw(Y, y.id, 1), 'PT409', 'stale_revision');
  await refused(() => withdraw(U, y.id, ay.request.revision), '42501', 'deletion_access_required');
  const wd = await withdraw(Y, y.id, ay.request.revision);
  assert.deepEqual([wd.ok, wd.request.status], [true, 'withdrawn']);
  // R3 N4: the teacher closed it; the approver (the Owner) stays in decided_by.
  assert.deepEqual(await admin(() => one(db, `select decided_by, closed_by from ${table} where id = $1`, [y.id])), { decided_by: O, closed_by: Y });
  await refused(() => execute(O, y.id), 'PT409', 'request_not_approved');
  assert.equal(await count('auth.users where id = $1', [Y]), 1);
  assert.equal((await withdraw(Y, y.id, wd.request.revision)).replayed, true);
  await refused(() => refuse(O, y.id, 'other', null, wd.request.revision), 'PT409', 'request_not_open');
  assert.equal(await count(`private.audit_events where action = 'teacher_deletion.done' and metadata ->> 'request_id' = any($1::text[])`, [[p.id, y.id]]), 0);
});

test('R3 M2: execute checks again, after the account row lock, that the teacher is not an Owner and not the caller', async () => {
  const k = (await submit(K)).request;
  const ak = await approve(O, k.id, k.request_code, false);
  await admin(() => db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture')`, [K]));
  await refused(() => execute(O, k.id), '42501', 'owner_cannot_be_subject');
  await refused(() => execute(K, k.id), '42501', 'owner_cannot_be_subject');
  assert.equal(await count('auth.users where id = $1', [K]), 1, 'nothing was deleted');
  assert.equal(await count(`private.role_assignments where user_id = $1 and role = 'teacher' and status = 'active'`, [K]), 1, 'nothing was revoked');
  const rk = await refuse(O, k.id, 'other', null, ak.request.revision);
  assert.equal(rk.request.status, 'refused', 'the Owner can still close it');
});

test('R3 L2: a cascade that an append-only guard refuses (42501) is recorded on the request, not lost; a retry finishes', async () => {
  const s = (await submit(S)).request;
  await approve(O, s.id, s.request_code, false);
  await admin(async () => {
    await db.exec(`create table public.zz_guard(u uuid references auth.users(id) on delete cascade);
      create function public.zz_guard_fn() returns trigger language plpgsql as $f$ begin raise exception using errcode = '42501', message = 'zz_append_only'; end $f$;
      create trigger zz_guard_t before delete on public.zz_guard for each row execute function public.zz_guard_fn();`);
    await db.query('insert into public.zz_guard(u) values($1)', [S]);
  });
  // R3 N3: a 42501 whose message is not a known guard name is raised (and rolled back), never recorded as a business result.
  await refused(() => execute(O, s.id), '42501', 'zz_append_only');
  assert.equal(await count(`private.audit_events where action = 'teacher_deletion.failed' and reason = 'guard_refused'`), 0, 'nothing recorded for an unknown 42501');
  assert.equal(await admin(() => q(db, `select last_error_code as v from ${table} where id = $1`, [s.id])), null);
  await admin(() => db.exec(`create or replace function public.zz_guard_fn() returns trigger language plpgsql as $f$ begin raise exception using errcode = '42501', message = 'ai_ledger_append_only'; end $f$;`));
  const g = await execute(O, s.id);
  assert.deepEqual([g.ok, g.error, g.request.status, g.request.last_error_code], [false, 'guard_refused', 'executing', 'guard_refused']);
  assert.deepEqual(await admin(() => q(db, `select metadata ->> 'guard' as v from private.audit_events where action = 'teacher_deletion.failed' and reason = 'guard_refused'`)), 'ai_ledger_append_only', 'the guard name is in the audit metadata');
  assert.equal(await count('auth.users where id = $1', [S]), 1);
  assert.equal(await count(`private.role_assignments where user_id = $1 and status = 'active'`, [S]), 1, 'step 4 rolled back');
  assert.equal(await count(`private.audit_events where action = 'teacher_deletion.failed' and reason = 'guard_refused'`), 1);
  await admin(() => db.exec('drop table public.zz_guard; drop function public.zz_guard_fn();'));
  const retry = await execute(O, s.id);
  assert.deepEqual([retry.ok, retry.request.status, retry.request.last_error_code], [true, 'done', null]);
  assert.equal(await count('auth.users where id = $1', [S]), 0);
});

test('R3 H1 audit: every account reference that is set to NULL (or cascades a delete) behind a BEFORE UPDATE/DELETE guard is a known, read one', async () => {
  const found = await admin(() => db.query(`select distinct c.conrelid::regclass::text || '.' || a.attname as k
    from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.contype = 'f' and c.confrelid in ('auth.users'::regclass, 'public.teachers'::regclass, 'public.profiles'::regclass) and c.confdeltype in ('n', 'c', 'd')
      and exists (select 1 from pg_trigger t where t.tgrelid = c.conrelid and not t.tgisinternal and (t.tgtype & 2) <> 0
        and ((c.confdeltype in ('n', 'd') and (t.tgtype & 16) <> 0) or (c.confdeltype = 'c' and (t.tgtype & 8) <> 0))
        and t.tgfoid::regproc::text <> 'private.set_updated_at')
    order by 1`).then(r => r.rows.map(x => x.k)));
  // Each guard function was read: ai_ledger, live_sessions, contact copies, program audit, entitlements, proposals and the request guard accept
  // old -> NULL; the cohort and content-version guards got the narrow executing-request exception of this migration (both are exercised above).
  assert.deepEqual(found, ['private.ai_budget_ledger.actor_id', 'private.mcy_content_versions.created_by', 'private.mcy_entitlements.granted_by',
    'private.mcy_entitlements.revoked_by', 'private.mcy_live_cohort_proposals.decided_by', 'private.mcy_live_cohort_proposals.teacher_id',
    'private.mcy_live_cohorts.created_by', 'private.mcy_live_cohorts.teacher_id', 'private.mcy_live_sessions.created_by',
    'private.mcy_owner_contact_copies.owner_id', 'private.mcy_owner_contact_copies.subject_user_id', 'private.mcy_program_audit.actor_id',
    'private.mcy_program_audit.subject_user_id', 'private.mcy_teacher_deletion_requests.closed_by', 'private.mcy_teacher_deletion_requests.decided_by'], 'a new guarded reference needs a read and a line in the plan');
});

test('R3 M3: execute takes every advisory lock before the account row lock and re-reads its sets after it (reasoned from the text; PGlite has one connection)', async () => {
  const def = await admin(() => q(db, `select pg_get_functiondef('public.mcy_owner_teacher_deletion_execute(uuid,uuid)'::regprocedure) as v`));
  const at = s => { const i = def.indexOf(s); assert.ok(i > 0, `${s} present`); return i; };
  const rowLock = at('from auth.users u where u.id = v_teacher for update');
  assert.equal(def.indexOf('from auth.users u where u.id = v_teacher for update', rowLock + 1), -1, 'one row lock only');
  for (const s of ["'mcy.live-teacher:'", "'mcy.consent-events:'", "'mcy-display-config'", "'mcy-content-item:'", 'hashtextextended(v_hash, 0)']) {
    assert.ok(at(s) < rowLock, `${s} comes before the account row lock`);
  }
  assert.ok(at("'mcy-display-config'") < at("'mcy-content-item:'") && at("'mcy-content-item:'") < at('hashtextextended(v_hash, 0)'), 'fixed order: display config, items, invite hashes');
  assert.ok(at('teacher_state_changed') > rowLock && at('owner_cannot_be_subject') > rowLock, 'rechecked after the row lock');
  assert.ok(at('private.mcy_td_counts(v_teacher)') > rowLock, 'counts are read under the lock');
});

test('R3 N1: execute takes the keys of the teacher own write paths and the proposal rows before the account row, in one fixed order (reasoned from the text; PGlite has one connection)', async () => {
  const def = await admin(() => q(db, `select pg_get_functiondef('public.mcy_owner_teacher_deletion_execute(uuid,uuid)'::regprocedure) as v`));
  const at = s => { const i = def.indexOf(s); assert.ok(i > 0, `${s} present`); return i; };
  const rowLock = at('from auth.users u where u.id = v_teacher for update');
  const order = ["'mcy-teacher-profile:'", "'mcy-teacher-certificates:'", 'from private.mcy_teacher_certificates c where c.teacher_id = v_teacher order by c.id for update',
    "'mcy-teacher-portraits:'", "'mcy.live-quota:'", "'mcy_notify:'",
    'from private.mcy_live_cohort_proposals p where p.teacher_id = $1 order by p.id for update', "'mcy.live-teacher:'"];
  let last = at('from private.mcy_live_cohorts c where c.teacher_id = v_teacher order by c.id for update');
  for (const k of order) { const i = at(k); assert.ok(i > last, `${k} comes after the previous lock`); assert.ok(i < rowLock, `${k} comes before the account row lock`); last = i; }
  // The keys are the ones the teacher paths take (read in 20261129153526, 20261129161719, 20261130161223 and LC0/LC2): same text, same hash function.
  for (const m of [['20261129153526_teacher_profiles.sql', "'mcy-teacher-profile:'"], ['20261129161719_teacher_certificates.sql', "'mcy-teacher-certificates:'"],
    ['20261130161223_teacher_portraits.sql', "'mcy-teacher-portraits:'"], ['20261210105118_lc2_teacher_proposals.sql', "'mcy.live-quota:'"],
    ['20261210105531_lc1a_notifications.sql', "'mcy_notify:'"]]) {
    assert.ok(read(m[0]).includes(m[1]), `${m[0]} takes ${m[1]}`);
  }
  // C1: the fix tries the LC0 teacher lock by its text instead of calling private.mcy_live_teacher_lock; same text, same hash.
  const teacherLock = await admin(() => q(db, `select pg_get_functiondef('private.mcy_live_teacher_lock(uuid)'::regprocedure) as v`));
  assert.ok(teacherLock.includes("hashtextextended('mcy.live-teacher:' || p_teacher::text, 0)") || teacherLock.includes("hashtextextended('mcy.live-teacher:' || p_teacher_id::text, 0)"), teacherLock);
});

test('Round 5 (Owner 10/12): a pending class proposal blocks approve and execute; after the teacher withdraws it or the Owner decides it, deletion goes through', async () => {
  const f = randomUUID();
  const proposal = keyName => admin(() => q(db, `insert into private.mcy_live_cohort_proposals(teacher_id, kind, title, course_item_id, idempotency_key, request_hash)
    values($1,'group','Đề xuất của F','course-t1',$2,$3) returning id as v`, [f, keyName, 'd'.repeat(64)]));
  const revOf = pid => admin(() => q(db, 'select revision as v from private.mcy_live_cohort_proposals where id = $1', [pid]));
  await admin(async () => {
    await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'proposal.fictional@example.test',now())`, [f]);
    await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'teacher','global','Fictional fixture')`, [f]);
    await db.query(`insert into public.teachers(user_id, public_name, active) values($1,'Fictional Teacher F',true)`, [f]);
  });
  const p1 = await proposal('td-proposal-key-f1');
  const s = (await submit(f)).request;
  // Pending: the checklist is blocked, approve is refused, the teacher read says why (numbers only).
  const cl = await checklist(O, s.id);
  assert.deepEqual([cl.counts.pending_proposals, cl.counts.open_cohorts, cl.counts.blockers, cl.blocked], [1, 0, 1, true]);
  assert.deepEqual((await readT(f)).blockers, { open_cohorts: 0, pending_proposals: 1, other: 0, total: 1 });
  await refused(() => approve(O, s.id, s.request_code, false), 'PT409', 'blockers_remain');
  assert.equal((await checklist(O, s.id)).request.status, 'submitted', 'a refused approval changes nothing');
  // The teacher withdraws it through the LC2 RPC (the proposal switch must be on for a teacher to act).
  const settingsRev = await admin(() => q(db, 'select revision as v from private.mcy_live_settings where id = 1'));
  await q(db, 'select public.mcy_owner_live_proposals_settings_set($1::uuid,true,$2::int) as v', [O, settingsRev]);
  const wd = await q(db, 'select public.mcy_teacher_live_proposal_withdraw($1::uuid,$2::uuid,$3::int) as v', [f, p1, await revOf(p1)]);
  assert.equal(wd.status, 'withdrawn');
  assert.equal((await checklist(O, s.id)).blocked, false, 'a withdrawn proposal no longer blocks');
  const ap = await approve(O, s.id, s.request_code, false);
  assert.equal(ap.request.status, 'executing');
  // A new pending proposal after the approval is caught by the step 1 recount: recorded, nothing deleted.
  const p2 = await proposal('td-proposal-key-f2');
  const blocked = await execute(O, s.id);
  assert.deepEqual([blocked.ok, blocked.error, blocked.request.status, blocked.counts.pending_proposals, blocked.counts.blockers], [false, 'blockers_remain', 'executing', 1, 1]);
  assert.equal(await count('auth.users where id = $1', [f]), 1, 'nothing was deleted');
  // The Owner declines it through the LC2 RPC; execute then finishes and the closed proposals go with the account.
  const dc = await q(db, 'select public.mcy_owner_live_proposal_decide($1::uuid,$2::uuid,$3,$4,null,null,null,$5::int) as v', [O, p2, 'decline', 'other', await revOf(p2)]);
  assert.equal(dc.status, 'declined');
  const done = await execute(O, s.id);
  assert.deepEqual([done.ok, done.request.status], [true, 'done'], JSON.stringify(done));
  assert.equal(await count('private.mcy_live_cohort_proposals where teacher_id = $1', [f]), 0);
  await q(db, 'select public.mcy_owner_live_proposals_settings_set($1::uuid,false,$2::int) as v', [O, settingsRev + 1]);
});

test('Round 5: approve locks the proposal rows after the cohort rows and before the teacher lock (execute order; reasoned from the text, PGlite has one connection)', async () => {
  const def = await admin(() => q(db, `select pg_get_functiondef('public.mcy_owner_teacher_deletion_approve(uuid,uuid,text,boolean,integer)'::regprocedure) as v`));
  const at = s => { const i = def.indexOf(s); assert.ok(i > 0, `${s} present`); return i; };
  const order = ['from private.mcy_live_cohorts c where c.teacher_id = r.teacher_id order by c.id for update',
    'from private.mcy_live_cohort_proposals p where p.teacher_id = $1 order by p.id for update', 'mcy_live_teacher_lock(r.teacher_id)', 'private.mcy_td_counts(r.teacher_id)'];
  for (let i = 1; i < order.length; i += 1) assert.ok(at(order[i]) > at(order[i - 1]), `${order[i]} after ${order[i - 1]}`);
  const exec = await admin(() => q(db, `select pg_get_functiondef('public.mcy_owner_teacher_deletion_execute(uuid,uuid)'::regprocedure) as v`));
  assert.ok(exec.indexOf('private.mcy_td_counts(v_teacher)') > exec.indexOf('from private.mcy_live_cohort_proposals p where p.teacher_id = $1 order by p.id for update'), 'execute recounts after the proposal rows are locked');
});

test('Round 5: a cohort in any status but finished or cancelled blocks (open = waiting, active = running)', async () => {
  const f = randomUUID();
  await admin(async () => {
    await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'status.fictional@example.test',now())`, [f]);
    await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'teacher','global','Fictional fixture')`, [f]);
    await db.query(`insert into public.teachers(user_id, public_name, active) values($1,'Fictional Teacher H',true)`, [f]);
  });
  const s = (await submit(f)).request;
  const c = await cohortSave(O, { title: 'Lớp chờ của H', teacher: f });
  for (const [status, blocks] of [['open', true], ['active', true], ['finished', false]]) {
    const row = await cohortRow(c.id);
    if (row.status !== status) await cohortSave(O, { id: c.id, title: 'Lớp chờ của H', teacher: f, status, rev: row.revision });
    const cl = await checklist(O, s.id);
    assert.deepEqual([cl.counts.open_cohorts > 0, cl.blocked], [blocks, blocks], status);
    if (blocks) await refused(() => approve(O, s.id, s.request_code, false), 'PT409', 'blockers_remain');
  }
  await withdraw(f, s.id);
});

for (const [code, what] of [['40P01', 'deadlock detected'], ['55P03', 'canceling statement due to lock timeout'], ['40001', 'could not serialize access']]) test(`R3 round 3 / C1: a ${code} in steps 2-5 is answered teacher_busy (never raw), rolls steps 2-5 back and a retry finishes`, async () => {
  const f = randomUUID();
  const before = await audits('teacher_deletion.failed');
  await admin(async () => {
    await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'busy.' || $2 || '.fictional@example.test',now())`, [f, code]);
    await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'teacher','global','Fictional fixture')`, [f]);
    await db.query(`insert into public.teachers(user_id, public_name, active) values($1,'Fictional Teacher B',true)`, [f]);
    // A probe that raises what a lost lock wait raises (40P01 deadlock, 55P03 lock_timeout, 40001); PGlite has one connection, so a
    // real lock wait cannot be produced here (tests/teacher-deletion-concurrency.cjs does that on a real Postgres).
    await db.exec(`create table public.zz_busy(u uuid references auth.users(id) on delete cascade);
      create function public.zz_busy_fn() returns trigger language plpgsql as $f$ begin raise exception using errcode = '${code}', message = '${what}'; end $f$;
      create trigger zz_busy_t before delete on public.zz_busy for each row execute function public.zz_busy_fn();`);
    await db.query('insert into public.zz_busy(u) values($1)', [f]);
  });
  const s = (await submit(f)).request;
  await approve(O, s.id, s.request_code, false);
  const b = await execute(O, s.id);
  assert.deepEqual([b.ok, b.error, b.request.status, b.request.last_error_code], [false, 'teacher_busy', 'executing', 'teacher_busy']);
  assert.equal(await count('auth.users where id = $1', [f]), 1, 'nothing deleted');
  assert.equal(await count(`private.role_assignments where user_id = $1 and status = 'active'`, [f]), 1, 'step 4 rolled back');
  assert.equal(await audits('teacher_deletion.failed'), before + 1);
  assert.equal(await count(`private.audit_events where action = 'teacher_deletion.failed' and reason = 'teacher_busy' and object_id = $1`, [s.id]), 1);
  assert.equal(await q(db, `select current_setting('lock_timeout') as v`), '0', 'lock_timeout of the caller is untouched');
  assert.equal('last_error_code' in (await readT(f)).request, false, 'teacher view: no last_error_code');
  await admin(() => db.exec('drop table public.zz_busy; drop function public.zz_busy_fn();'));
  const retry = await execute(O, s.id);
  assert.deepEqual([retry.ok, retry.request.status, retry.request.last_error_code], [true, 'done', null]);
  assert.equal(await count('auth.users where id = $1', [f]), 0);
});

test('C1 catalog: the draft fix changes only the execute body; its ACL (service_role only), security definer and empty search_path stay', async () => {
  const changed = Object.keys(after1).filter(k => after1[k] !== after0[k]).sort();
  assert.deepEqual(changed, [executeKey], 'only the execute body changed');
  assert.deepEqual(Object.keys(after1).sort(), Object.keys(after0).sort(), 'nothing added or removed');
  const [acl0, def0, cfg0, md50] = after0[executeKey].split('|');
  const [acl1, def1, cfg1, md51] = after1[executeKey].split('|');
  assert.deepEqual([acl1, def1, cfg1], [acl0, def0, cfg0], 'ACL, security definer and search_path unchanged');
  assert.deepEqual([def1, cfg1], ['true', 'search_path=""']);
  assert.ok(read(fix).includes(`= '${md51}' then`), 'the already-applied md5 in the guard is the fixed body');
  assert.ok(read(fix).includes(`is distinct from '${md50}' then`), 'the drift md5 in the guard is the applied body');
  await admin(async () => {
    const fn = 'public.mcy_owner_teacher_deletion_execute(uuid,uuid)';
    for (const role of roles) {
      const can = role === 'public'
        ? await q(db, "select coalesce(proacl::text, '') ~ '(^|[{,])=X' as v from pg_proc where oid = $1::regprocedure", [fn])
        : await q(db, "select has_function_privilege($1, $2, 'EXECUTE') as v", [role, fn]);
      assert.equal(can, role === 'service_role', `execute ${role}`);
    }
  });
});

test('C1 guard: refused without LC3, on a drifted execute body and on a second run', async () => {
  const d = await chainDb(true);
  try {
    await assert.rejects(d.exec(read(fix)), e => e.code === '55000' && /is missing/.test(e.message));
    await d.exec(read(candidate));
    const fn = 'public.mcy_owner_teacher_deletion_execute(uuid,uuid)';
    const original = await q(d, 'select pg_get_functiondef($1::regprocedure) as v', [fn]);
    const changed = original.replace(/\$function\$\s*$/, '-- drifted\n$function$\n');
    assert.notEqual(changed, original);
    await d.exec(changed);
    await assert.rejects(d.exec(read(fix)), e => e.code === '55000' && /drift in public\.mcy_owner_teacher_deletion_execute/.test(e.message));
    await d.exec(original);
    await d.exec(read(fix));
    await assert.rejects(d.exec(read(fix)), e => e.code === '55000' && /already applied/.test(e.message));
  } finally { await d.close(); }
});

test('C1: after the request row, execute never waits for a lock (tried, NOWAIT, bounded retry) and steps 2-5 wait at most 300ms (reasoned from the text; PGlite has one connection)', async () => {
  const def = await admin(() => q(db, `select pg_get_functiondef('public.mcy_owner_teacher_deletion_execute(uuid,uuid)'::regprocedure) as v`));
  const at = s => { const i = def.indexOf(s); assert.ok(i > 0, `${s} present`); return i; };
  const rowEnd = 'where id = p_request_id for update;';
  const requestRow = at(rowEnd);
  assert.ok(requestRow > at('private.mcy_td_lock(v_teacher)'), 'the request row is locked after the request lock (both wait; nothing else is held yet)');
  const tail = def.slice(requestRow + rowEnd.length);
  assert.equal((tail.match(/pg_advisory_xact_lock\(/g) || []).length, 0, 'no waiting advisory lock after the request row');
  assert.equal((tail.match(/mcy_live_teacher_lock\(/g) || []).length, 0, 'no call of the waiting teacher lock');
  const forUpdates = tail.match(/for update[^;']*/g) || [];
  assert.equal(forUpdates.length, 4, 'cohort, certificate, proposal and account row locks');
  for (const f of forUpdates) assert.match(f, /^for update nowait/, f);
  const tries = (tail.match(/if not pg_catalog\.pg_try_advisory_xact_lock\([^;]*\) then raise exception using errcode = '55P03', message = 'teacher_busy'; end if;/g) || []).length;
  assert.equal(tries, 10, 'profile, certificates, portraits, quota, notify, teacher, consent, display config, items, invite hashes');
  const exit = at('exit when not v_busy or v_try >= 5;');
  assert.ok(exit > at('from auth.users u where u.id = v_teacher for update nowait'), 'the account row is inside the attempt');
  assert.ok(at('exception when lock_not_available or deadlock_detected or serialization_failure then') < exit);
  assert.ok(at('private.mcy_td_counts(v_teacher)') > exit, 'the recount runs after every lock is held');
  assert.ok(at('pg_catalog.pg_sleep(0.05 * v_try)') > exit, 'sleep only before another attempt');
  const lt = at("perform pg_catalog.set_config('lock_timeout', '300ms', true);");
  assert.ok(lt < at('v_step := 2;'), 'lock_timeout covers steps 2-5');
  assert.ok(at("perform pg_catalog.set_config('lock_timeout', v_lock_timeout, true);") > at('delete from auth.users where id = v_teacher;'), 'restored after the delete');
  assert.ok(def.includes("when sqlstate in ('40P01', '55P03', '40001') then 'teacher_busy'"), 'busy codes are teacher_busy');
  assert.ok(def.includes('or lock_not_available or serialization_failure then'), 'steps 2-5 catch 55P03 and 40001');
});
