// Replays the migration chain applied on mcy-staging (through 20261203141401, the AI files, 20261208172747, 20261208172917,
// 20261209015848, 20261210014754 and 20261210014845, applied on staging by 10/12), unchanged, then the LOCAL DRAFT
// 20261211000200_lc2_teacher_proposals.sql LAST, with fictional platform scaffolding and fictional people (example.test).
// Plan: plans/active/2026-12-11-lc2-proposals-backend.md (R3 backend; Owner answers Q1-Q7 on 5/12 in the LC2 parent plan).
// LIMIT: ONE PGlite connection. It proves the role matrix (Owner, teacher, other teacher, learner, ended or inactive teacher,
// unconfirmed, banned, unknown, null), the switches, the course rule, the limits, idempotent repeats, the note privacy, that opening
// goes through the LC0 cohort rules in one transaction, the history guards, the privileges (TRUNCATE and PUBLIC included) and the
// drift guard. It cannot prove concurrent behaviour (locks), and it supplements, and is not, live Supabase evidence.
// Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH); not in run-suite for that reason.
// Run: MCY_PGLITE_MODULE_PATH=<folder of @electric-sql/pglite> npm run test:lc2-teacher-proposals-rehearsal
const { test, before, after } = require('node:test');
const { createHash, randomUUID } = require('node:crypto');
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
const candidate = '20261211000200_lc2_teacher_proposals.sql';
const table = 'private.mcy_live_cohort_proposals';
const rpcs = ['public.mcy_teacher_live_proposal_save(uuid,uuid,text,text,text,text,integer,integer,timestamptz,integer,text,integer)',
  'public.mcy_teacher_live_proposal_withdraw(uuid,uuid,integer)', 'public.mcy_owner_live_proposal_decide(uuid,uuid,text,text,integer,integer,integer,integer)',
  'public.mcy_owner_live_proposals_settings_set(uuid,boolean,integer)', 'public.mcy_live_proposals_read(uuid,text)'];
const helpers = ['private.mcy_live_cohort_proposals_guard()', 'private.mcy_live_clean_text(text,boolean)', 'private.mcy_live_proposals_open()',
  'private.mcy_live_require_proposer(uuid)', 'private.mcy_live_proposal_course_error(uuid,text)', 'private.mcy_live_course_title(text)',
  'private.mcy_live_proposal_json(private.mcy_live_cohort_proposals,boolean)'];
const roles = ['public', 'anon', 'authenticated', 'service_role'];

const id = n => `c2000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
// Owner, teacher T, other teacher U, quota teacher Q, ended-role teacher E, inactive teacher I, learner A, unconfirmed N,
// banned teacher X, teacher D (deleted later), unknown Z.
const O = id(1), T = id(2), U = id(3), Q = id(4), E = id(5), I = id(6), A = id(7), N = id(8), X = id(9), D = id(10), O2 = id(11), Z = id(99);
const CT = 'course-t', CT_HIDDEN = 'course-t-hidden', CT_NEW = 'course-t-new', CU = 'course-u', CQ = 'course-q', CD = 'course-d',
  CM = 'course-mcy', VT = 'video-t';

const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
let db, before0, after0;
const admin = async f => { await db.exec('reset role;'); try { return await f(); } finally { await db.exec('set role service_role;'); } };
const hours = h => new Date(Date.now() + h * 3600e3).toISOString();
const key = () => `k-${randomUUID()}`;
const AT = hours(24 * 14);

// The Edge calls with the service role and the actor from the verified JWT.
const save = (actor, o = {}) => q(db, `select public.mcy_teacher_live_proposal_save($1::uuid,$2::uuid,$3,$4,$5,$6,$7::int,$8::int,$9::timestamptz,$10::int,$11,$12::int) as v`,
  [actor, o.id ?? null, o.kind ?? 'group', 'title' in o ? o.title : 'Lớp sáng thứ Bảy', o.course ?? CT, o.note ?? null, 'sessions' in o ? o.sessions : 8,
    'capacity' in o ? o.capacity : 12, 'at' in o ? o.at : AT, 'minutes' in o ? o.minutes : 60,
    'key' in o ? o.key : (o.id ? null : key()), o.rev ?? (o.id ? 1 : 0)]);
const withdraw = (actor, pid, rev = 1) => q(db, 'select public.mcy_teacher_live_proposal_withdraw($1::uuid,$2::uuid,$3::int) as v', [actor, pid, rev]);
const decide = (actor, pid, decision, o = {}) => q(db, 'select public.mcy_owner_live_proposal_decide($1::uuid,$2::uuid,$3,$4,$5::int,$6::int,$7::int,$8::int) as v',
  [actor, pid, decision, o.code ?? null, o.max ?? null, o.paid ?? null, o.days ?? null, o.rev ?? 1]);
const readP = (actor, status = null) => q(db, 'select public.mcy_live_proposals_read($1::uuid,$2) as v', [actor, status]);
const propSet = (actor, enabled, rev) => q(db, 'select public.mcy_owner_live_proposals_settings_set($1::uuid,$2::boolean,$3::int) as v', [actor, enabled, rev]);
const liveSet = (actor, enabled, rev) => q(db, 'select public.mcy_owner_live_settings_set($1::uuid,$2::boolean,null,null,null,null,null,$3::int) as v', [actor, enabled, rev]);
const settingsRev = () => admin(() => q(db, 'select revision as v from private.mcy_live_settings where id = 1'));
const count = (sql, args) => admin(() => q(db, `select count(*)::int as v from ${sql}`, args));
const audits = (action) => count('private.audit_events where action = $1', [action]);

const aclSnapshot = d => q(d, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '') || '|' || md5(pg_get_functiondef(p.oid))
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.prokind = 'f'
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
  union all select 'trg:' || tgrelid::regclass::text || '.' || tgname, md5(pg_get_triggerdef(oid)) from pg_trigger where not tgisinternal
  union all select 'col:' || table_schema || '.' || table_name || '.' || column_name, data_type || '|' || is_nullable || '|' || coalesce(column_default, '')
    from information_schema.columns where table_schema in ('public', 'private')
) s`);
const isNew = k => /propos|mcy_live_clean_text|mcy_live_course_title/.test(k);
const strip = snap => Object.fromEntries(Object.entries(snap).filter(([k]) => !isNew(k)));

async function chainDb(withApplied = true) {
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
  if (withApplied) for (const f of applied) await d.exec(read(f));
  return d;
}

// A course_group (or another kind) by an author; approved = a review state 'approved' for its version; visible = the Owner's switch.
async function course(item, author, { kind = 'course_group', approved = true, visible = true } = {}) {
  const hash = createHash('sha256').update(item).digest('hex');
  await db.query(`insert into private.mcy_content_items(item_id,kind,author_kind,author_id) values($1,$2,$3,$4)`, [item, kind, author ? 'teacher' : 'mcy', author]);
  await db.query(`insert into private.mcy_content_versions(item_id,seq,content_hash,title,payload,status) values($1,1,$2,$3,$4::jsonb,'submitted')`,
    [item, hash, `Khoá ${item}`, JSON.stringify({ summary: 'Fictional summary' })]);
  if (approved) {
    await db.query(`insert into private.mcy_content_review_states(candidate_id,content_version,title,scope,decision,updated_at) values($1,$2,$3,$4,'approved',now()-interval '1 minute')`,
      [item, hash, `Khoá ${item}`, kind]);
  }
  await db.query(`insert into private.mcy_content_visibility(item_id,content_hash,visible) values($1,$2,$3)`, [item, hash, visible]);
}

before(async () => {
  db = await chainDb();
  before0 = await aclSnapshot(db);
  await db.exec(read(candidate));
  after0 = await aclSnapshot(db);
  const people = [[O, 'owner'], [O2, 'owner.two'], [T, 'teacher.t'], [U, 'teacher.u'], [Q, 'teacher.q'], [E, 'teacher.ended'], [I, 'teacher.inactive'], [A, 'learner.a'], [D, 'teacher.d']];
  for (const [u, n] of people) await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())`, [u, `${n}.fictional@example.test`]);
  await db.query(`insert into auth.users(id,email) values($1,'unconfirmed.fictional@example.test')`, [N]);
  await db.query(`insert into auth.users(id,email,email_confirmed_at,banned_until) values($1,'banned.fictional@example.test',now(),now()+interval '30 days')`, [X]);
  for (const u of [O, O2]) await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture')`, [u]);
  for (const u of [T, U, Q, I, N, X, D]) await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'teacher','global','Fictional fixture')`, [u]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason,starts_at,ends_at) values($1,'teacher','global','Fictional fixture',now()-interval '3 days',now()-interval '1 day')`, [E]);
  for (const [u, name, active] of [[T, 'Fictional Teacher T', true], [U, 'Fictional Teacher U', true], [Q, 'Fictional Teacher Q', true], [E, 'Fictional Teacher E', true],
    [I, 'Fictional Teacher I', false], [N, 'Fictional Teacher N', true], [X, 'Fictional Teacher X', true], [D, 'Fictional Teacher D', true]]) {
    await db.query(`insert into public.teachers(user_id, public_name, active) values($1,$2,$3)`, [u, name, active]);
  }
  await db.query(`insert into public.profiles(user_id, display_name) values($1,'Fictional Learner A')`, [A]);
  await course(CT, T); await course(CT_HIDDEN, T, { visible: false }); await course(CT_NEW, T, { approved: false });
  await course(CU, U); await course(CQ, Q); await course(CD, D); await course(CM, null); await course(VT, T, { kind: 'video_lesson' });
  await course('course-e', E); await course('course-i', I);
  await db.exec('set role service_role;');
});
after(async () => { await db?.close(); });

test('catalog: one locked table, one switch column, five service-only definer RPCs; nothing else changed; starts switched off', async () => {
  assert.deepEqual(strip(after0), strip(before0), 'existing tables, columns, functions (body md5), policies and triggers are unchanged');
  const added = Object.keys(after0).filter(k => !(k in before0));
  for (const fn of rpcs) assert.ok(added.some(k => k.startsWith(`fn:${fn.slice(0, fn.indexOf('('))}(`)), `${fn} added`);
  assert.ok(added.includes('rel:private.mcy_live_cohort_proposals'));
  assert.ok(added.includes('col:private.mcy_live_settings.teacher_proposals_enabled'));
  assert.equal(added.filter(k => k.startsWith('fn:public.')).length, 5, 'five public functions');
  await admin(async () => {
    assert.equal(await q(db, 'select teacher_proposals_enabled as v from private.mcy_live_settings where id = 1'), false, 'switched off');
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
      const def = await q(db, 'select pg_get_functiondef($1::regprocedure) as v', [fn]);
      assert.doesNotMatch(def, /\b(from|join|update)\s+(?!private\.|auth\.|public\.|pg_catalog\.|p\.|\(|lateral\b)[a-z_]+\b/i, `${fn}: every table is schema-qualified`);
    }
    for (const fn of helpers) {
      assert.equal(await q(db, "select coalesce(proacl::text, '') ~ '(^|[{,])=X' as v from pg_proc where oid = $1::regprocedure", [fn]), false, `${fn} PUBLIC`);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        assert.equal(await q(db, "select has_function_privilege($1, $2, 'EXECUTE') as v", [role, fn]), false, `${fn} ${role}`);
      }
      assert.deepEqual(await q(db, 'select proconfig as v from pg_proc where oid = $1::regprocedure', [fn]), ['search_path=""'], `${fn} search_path`);
    }
    assert.equal(await q(db, 'select relrowsecurity as v from pg_class where oid = $1::regclass', [table]), true, 'RLS on');
    assert.equal(await q(db, 'select count(*)::int as v from pg_policies where schemaname = $1 and tablename = $2', ['private', 'mcy_live_cohort_proposals']), 0, 'no policy');
    assert.equal(await q(db, "select coalesce(relacl::text, '') ~ '(^|[{,])=' as v from pg_class where oid = $1::regclass", [table]), false, 'nothing granted to PUBLIC');
    for (const role of ['anon', 'authenticated', 'service_role']) {
      for (const priv of ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) {
        assert.equal(await q(db, 'select has_table_privilege($1, $2, $3) as v', [role, table, priv]), false, `${role} ${priv}`);
      }
    }
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role};`);
      await refused(() => readP(O), '42501');
      await refused(() => save(T), '42501');
      await db.exec('reset role;');
    }
  });
  await refused(() => db.query(`select * from ${table}`), '42501');
});

test('guard: refused without LC0, on a drifted LC0 function, and on a second run', async () => {
  const bare = await newDb();
  try {
    for (const f of later.slice(0, -1)) await bare.exec(read(f));
    await assert.rejects(bare.exec(read(candidate)), e => e.code === '55000' && /prerequisites missing/.test(e.message));
  } finally { await bare.close(); }
  const d = await chainDb();
  try {
    for (const fn of ['private.mcy_live_require_owner(uuid)', 'public.mcy_owner_live_cohort_save(uuid,uuid,text,text,uuid,integer,text,integer,integer,text,integer)',
      'private.mcy_content_effective(text,text)']) {
      const original = await q(d, 'select pg_get_functiondef($1::regprocedure) as v', [fn]);
      // Change the body without changing its meaning: a comment before the final dollar quote.
      const changed = original.replace(/\$function\$\s*$/, '-- drifted\n$function$\n');
      assert.notEqual(changed, original, `${fn} could be changed`);
      await d.exec(changed);
      await assert.rejects(d.exec(read(candidate)), e => e.code === '55000' && e.message.includes(`drift in ${fn.replace(/\s/g, '')}`), fn);
      await d.exec(original);
    }
    await d.exec(read(candidate));
    await assert.rejects(d.exec(read(candidate)), e => e.code === '55000' && /already applied/.test(e.message));
  } finally { await d.close(); }
});

test('switches: teachers are refused until the Owner turns on both LC0 and the proposal switch; the Owner may read and decide anyway', async () => {
  await refused(() => save(T), '42501', 'teacher_proposals_disabled');
  assert.deepEqual(await readP(T), { enabled: false, role: 'teacher' });
  const ownerView = await readP(O);
  assert.deepEqual([ownerView.enabled, ownerView.settings.live_enabled, ownerView.settings.teacher_proposals_enabled, ownerView.proposals], [false, false, false, []]);
  // Proposals on, LC0 off: still refused.
  const rev = await settingsRev();
  await refused(() => propSet(T, true, rev), '42501', 'owner_required');
  await refused(() => propSet(O, true, rev + 5), 'PT409', 'stale_revision');
  await refused(() => propSet(O, null, rev), '22023', 'invalid_request');
  const on = await propSet(O, true, rev);
  assert.deepEqual([on.teacher_proposals_enabled, on.live_enabled, on.revision, on.replayed], [true, false, rev + 1, false]);
  const again = await propSet(O, true, rev);
  assert.deepEqual([again.revision, again.replayed], [rev + 1, true], 'the same value again writes nothing, whatever revision it carries');
  assert.equal(await audits('live.proposals_settings_update'), 1);
  await refused(() => save(T), '42501', 'teacher_proposals_disabled');
  assert.equal((await readP(T)).enabled, false);
  // LC0 on as well: open.
  await liveSet(O, true, rev + 1);
  assert.equal((await readP(T)).enabled, true);
  const meta = await admin(() => q(db, `select metadata as v from private.audit_events where action = 'live.proposals_settings_update'`));
  assert.deepEqual(meta, { teacher_proposals_enabled: true });
});

test('roles: only an active teacher proposes; Owner, learner, ended or inactive teacher, unconfirmed, banned, unknown and null are refused', async () => {
  await refused(() => save(O), '42501', 'teacher_required');
  for (const actor of [A, E, I, N]) await refused(() => save(actor, { course: actor === E ? 'course-e' : actor === I ? 'course-i' : CT }), '42501', 'teacher_required');
  await refused(() => save(X), '42501', 'account_blocked');
  await refused(() => save(Z), '42501', 'actor_required');
  await refused(() => save(null), '42501', 'actor_required');
  // The actor check comes before input validation.
  await refused(() => save(A, { kind: 'bad' }), '42501', 'teacher_required');
  for (const actor of [A, E, I, N]) await refused(() => readP(actor), '42501', 'staff_required');
  await refused(() => readP(Z), '42501', 'actor_required');
  for (const actor of [T, A, E, X, Z]) await refused(() => decide(actor, id(500), 'decline', { code: 'other' }), '42501');
  await refused(() => withdraw(O, id(500)), '42501', 'teacher_required');
  assert.equal(await count(table), 0, 'nothing was written');
});

test('happy path: a teacher proposes a group class; the Owner opens it as an LC0 cohort taught by the proposer', async () => {
  const note = 'Em muốn mở lớp vào sáng thứ Bảy.\nCần thêm thảm.';
  const p = await save(T, { title: '  Lớp\tsáng\nthứ Bảy  ', note, key: 'happy-path-key-1' });
  assert.deepEqual([p.kind, p.title, p.course_item_id, p.course_title, p.status, p.revision, p.has_note, p.replayed, p.cohort_id],
    ['group', 'Lớp sáng thứ Bảy', CT, `Khoá ${CT}`, 'pending', 1, true, false, null]);
  assert.equal('note' in p, false, 'the teacher never gets the note text back');
  assert.equal('teacher_id' in p, false);
  const mine = await readP(T);
  assert.deepEqual([mine.enabled, mine.role, mine.proposals.length, mine.limits], [true, 'teacher', 1, { pending_max: 10, daily_writes_max: 20, pending: 1, writes_24h: 1 }]);
  assert.deepEqual(mine.courses, [{ item_id: CT, title: `Khoá ${CT}` }], 'only own, approved and shown course groups');
  assert.equal(JSON.stringify(mine).includes('thảm'), false, 'no note text in the teacher read');
  assert.deepEqual((await readP(U)).proposals, [], 'another teacher sees nothing');
  const owner = await readP(O, 'pending');
  const row = owner.proposals.find(x => x.id === p.id);
  assert.deepEqual([row.teacher_id, row.teacher_name, row.note], [T, 'Fictional Teacher T', note]);
  const opened = await decide(O, p.id, 'open', { max: 12 });
  assert.deepEqual([opened.status, opened.replayed, opened.cohort.teacher_id, opened.cohort.title, opened.cohort.kind, opened.cohort.max_learners,
    opened.cohort.course_item_id, opened.cohort.status, opened.cohort_id], [
    'opened', false, T, 'Lớp sáng thứ Bảy', 'group', 12, CT, 'open', opened.cohort.id]);
  const cohort = await admin(() => one(db, 'select teacher_id, created_by from private.mcy_live_cohorts where id = $1', [opened.cohort_id]));
  assert.deepEqual([cohort.teacher_id, cohort.created_by], [T, O]);
  assert.equal(await count('private.mcy_live_sessions where cohort_id = $1', [opened.cohort_id]), 0, 'opening creates no session');
  assert.deepEqual([await audits('live.cohort_propose'), await audits('live.cohort_create'), await audits('live.cohort_proposal_open')], [1, 1, 1]);
  // A late retry of the original create after the Owner opened it: the current (opened) proposal, replayed true, nothing written.
  const retry = await save(T, { title: '  Lớp\tsáng\nthứ Bảy  ', note, key: 'happy-path-key-1' });
  assert.deepEqual([retry.id, retry.replayed, retry.status, retry.cohort_id, retry.revision], [p.id, true, 'opened', opened.cohort_id, opened.revision]);
  assert.equal('cohort' in retry || 'note' in retry || 'teacher_id' in retry, false, 'a teacher answer, not the Owner one');
  assert.deepEqual([await audits('live.cohort_propose'), await audits('live.cohort_create'), await audits('live.cohort_proposal_open')], [1, 1, 1]);
  assert.equal(await count(`${table} where teacher_id = $1`, [T]), 1, 'no second proposal');
  const openAudit = await admin(() => one(db, `select actor_id, object_id, reason, metadata from private.audit_events where action = 'live.cohort_proposal_open'`));
  assert.deepEqual(openAudit, { actor_id: O, object_id: p.id, reason: null, metadata: { kind: 'group', cohort_id: opened.cohort_id } });
  // The teacher sees the result and the cohort through the unchanged LC0 staff read.
  const after = (await readP(T)).proposals[0];
  assert.deepEqual([after.status, after.cohort_id, after.decline_reason_code], ['opened', opened.cohort_id, null]);
  const staff = await q(db, 'select public.mcy_live_staff_read($1::uuid) as v', [T]);
  assert.ok(JSON.stringify(staff).includes(opened.cohort_id), 'the opened cohort is the teacher’s in LC0');
  // A closed proposal does not change any more.
  await refused(() => save(T, { id: p.id, rev: 2, title: 'Khác' }), 'PT409', 'proposal_closed');
  await refused(() => withdraw(T, p.id, 2), 'PT409', 'proposal_closed');
  await refused(() => decide(O, p.id, 'decline', { code: 'other', rev: 2 }), 'PT409', 'proposal_closed');
  const replay = await decide(O, p.id, 'open', { max: 99, rev: 7 });
  assert.deepEqual([replay.replayed, replay.cohort_id, replay.cohort.max_learners], [true, opened.cohort_id, 12], 'opening twice is the first answer');
  assert.equal(await count('private.mcy_live_cohorts'), 1, 'one cohort only');
});

test('PT 1-1: LC0 rules apply when opening and a refusal rolls everything back', async () => {
  await refused(() => save(T, { kind: 'pt_1_1', capacity: 2 }), '22023', 'invalid_request');
  const p = await save(T, { kind: 'pt_1_1', capacity: null, title: 'Kèm riêng' });
  await refused(() => decide(O, p.id, 'open'), '22023', 'paid_sessions_required');
  await refused(() => decide(O, p.id, 'open', { paid: 30, days: 100 }), '22023', 'auto_max_days_too_short');
  await refused(() => decide(O, p.id, 'open', { paid: 4, max: 2 }), '22023', 'pt_1_1_max_is_one');
  const still = await admin(() => one(db, `select status, revision, cohort_id from ${table} where id = $1`, [p.id]));
  assert.deepEqual(still, { status: 'pending', revision: 1, cohort_id: null }, 'nothing changed');
  assert.equal(await count('private.mcy_live_cohorts'), 1);
  const opened = await decide(O, p.id, 'open', { paid: 4 });
  assert.deepEqual([opened.cohort.kind, opened.cohort.max_learners, opened.cohort.paid_sessions, opened.cohort.auto_max_days], ['pt_1_1', 1, 4, 120]);
});

test('decline: a fixed reason code, nothing else; repeats; withdraw; stale revisions', async () => {
  const p = await save(T, { title: 'Lớp tối' });
  for (const o of [{}, { code: 'busy' }, { code: 'other', max: 3 }, { code: '' }]) await refused(() => decide(O, p.id, 'decline', o), '22023', 'invalid_request');
  await refused(() => decide(O, p.id, 'open', { code: 'other' }), '22023', 'invalid_request');
  await refused(() => decide(O, p.id, 'maybe'), '22023', 'invalid_request');
  await refused(() => decide(O, randomUUID(), 'decline', { code: 'other' }), '22023', 'proposal_not_found');
  await refused(() => decide(O, p.id, 'decline', { code: 'capacity', rev: 2 }), 'PT409', 'stale_revision');
  const d = await decide(O, p.id, 'decline', { code: 'capacity' });
  assert.deepEqual([d.status, d.decline_reason_code, d.revision, d.replayed], ['declined', 'capacity', 2, false]);
  assert.deepEqual((await decide(O, p.id, 'decline', { code: 'capacity', rev: 9 })).replayed, true);
  await refused(() => decide(O, p.id, 'decline', { code: 'other', rev: 2 }), 'PT409', 'proposal_closed');
  await refused(() => decide(O, p.id, 'open', { rev: 2 }), 'PT409', 'proposal_closed');
  const audit = await admin(() => one(db, `select reason, metadata from private.audit_events where action = 'live.cohort_proposal_decline'`));
  assert.deepEqual(audit, { reason: 'capacity', metadata: { kind: 'group', reason_code: 'capacity' } });
  const shown = (await readP(T, 'declined')).proposals;
  assert.deepEqual(shown.map(x => [x.id, x.decline_reason_code]), [[p.id, 'capacity']]);

  const w = await save(T, { title: 'Lớp trưa' });
  await refused(() => withdraw(U, w.id), '22023', 'proposal_not_found');
  await refused(() => withdraw(T, w.id, 2), 'PT409', 'stale_revision');
  const gone = await withdraw(T, w.id, 1);
  assert.deepEqual([gone.status, gone.revision, gone.replayed], ['withdrawn', 2, false]);
  assert.equal((await withdraw(T, w.id, 1)).replayed, true, 'a second withdraw answers the withdrawn row');
  assert.equal(await audits('live.cohort_proposal_withdraw'), 1);
  await refused(() => decide(O, w.id, 'open', { rev: 2 }), 'PT409', 'proposal_closed');
});

test('edit: own pending proposal only; identical repeat writes nothing; note null keeps, empty removes; stale revision', async () => {
  const p = await save(T, { title: 'Lớp chiều', note: 'Ghi chú đầu' });
  await refused(() => save(U, { id: p.id, course: CU }), '22023', 'proposal_not_found');
  await refused(() => save(T, { id: randomUUID() }), '22023', 'proposal_not_found');
  await refused(() => save(T, { id: p.id, key: key() }), '22023', 'invalid_request');
  const same = await save(T, { id: p.id, title: 'Lớp chiều', rev: 5 });
  assert.deepEqual([same.replayed, same.revision], [true, 1], 'identical values (note kept) change nothing');
  await refused(() => save(T, { id: p.id, title: 'Lớp chiều mới', rev: 5 }), 'PT409', 'stale_revision');
  const e1 = await save(T, { id: p.id, title: 'Lớp chiều mới', rev: 1 });
  assert.deepEqual([e1.title, e1.revision, e1.has_note, e1.replayed], ['Lớp chiều mới', 2, true, false]);
  const e2 = await save(T, { id: p.id, title: 'Lớp chiều mới', note: '', rev: 2 });
  assert.deepEqual([e2.revision, e2.has_note], [3, false], 'an empty note removes it');
  const ownerRow = (await readP(O)).proposals.find(x => x.id === p.id);
  assert.equal(ownerRow.note, null);
  await refused(() => save(T, { id: p.id, title: 'Lớp chiều mới', course: CU, rev: 3 }), '22023', 'course_not_owned');
  const updates = await admin(() => db.query(`select metadata from private.audit_events where action = 'live.cohort_proposal_update' order by occurred_at`).then(r => r.rows.map(x => x.metadata)));
  assert.deepEqual(updates, [{ kind: 'group', has_note: true }, { kind: 'group', has_note: false }]);
  await withdraw(T, p.id, 3);
});

test('course rule: own reviewed and shown course group only, checked again when opening', async () => {
  for (const [course, error] of [[CU, 'course_not_owned'], [CM, 'course_not_owned'], [VT, 'course_not_owned'], ['course-none', 'course_not_owned'],
    [CT_HIDDEN, 'course_not_reviewed'], [CT_NEW, 'course_not_reviewed']]) {
    await refused(() => save(T, { course }), '22023', error);
  }
  await refused(() => save(T, { course: 'Not An Id' }), '22023', 'invalid_request');
  // Hidden after proposing: the Owner cannot open it; declining still works.
  const p = await save(U, { course: CU, title: 'Lớp của U' });
  await admin(() => db.query(`update private.mcy_content_visibility set visible = false, updated_at = now() where item_id = $1`, [CU]));
  await refused(() => decide(O, p.id, 'open'), '22023', 'course_not_reviewed');
  assert.deepEqual((await readP(U)).courses, [], 'the hidden course is no longer offered');
  await admin(() => db.query(`update private.mcy_content_visibility set visible = true, updated_at = now() where item_id = $1`, [CU]));
  const opened = await decide(O, p.id, 'open', { max: 5 });
  assert.equal(opened.cohort.teacher_id, U);
});

test('expired role: a teacher whose role ends after proposing can neither edit nor be opened for', async () => {
  const p = await save(Q, { course: CQ, title: 'Lớp của Q' });
  await admin(() => db.query(`update public.teachers set active = false where user_id = $1`, [Q]));
  await refused(() => save(Q, { id: p.id, course: CQ, title: 'Khác' }), '42501', 'teacher_required');
  await refused(() => withdraw(Q, p.id), '42501', 'teacher_required');
  await refused(() => readP(Q), '42501', 'staff_required');
  await refused(() => decide(O, p.id, 'open'), '22023', 'teacher_not_active');
  assert.equal((await admin(() => one(db, `select status from ${table} where id = $1`, [p.id]))).status, 'pending');
  await decide(O, p.id, 'decline', { code: 'other' });
  await admin(() => db.query(`update public.teachers set active = true where user_id = $1`, [Q]));
});

test('input: titles, notes, dates and numbers are bounded; teacher text is cleaned of control and invisible characters', async () => {
  const bad = [{ title: '' }, { title: '   ' }, { title: '\u200B\u202E' }, { title: 'x'.repeat(121) }, { note: 'n'.repeat(301) }, { sessions: 0 }, { sessions: 201 },
    { capacity: 0 }, { capacity: 501 }, { minutes: 10 }, { minutes: 241 }, { at: hours(-1) }, { at: hours(24 * 367) }, { key: 'short' }, { key: null },
    { key: 'bad key with spaces' }, { kind: 'solo' }, { rev: 1 }];
  for (const o of bad) await refused(() => save(T, o), o.rev ? 'PT409' : '22023', o.rev ? 'stale_revision' : 'invalid_request');
  const dirty = 'Ghi\u0001chú\u200B ẩn\u202E\u2066 \u0007ký tự\r\nhai\tdòng\uFEFF';
  const p = await save(T, { title: '\u200BLớp\u0008 sạch\u00AD\n', note: dirty, sessions: null, capacity: null, at: null, minutes: null });
  assert.equal(p.title, 'Lớp sạch');
  const note = (await readP(O)).proposals.find(x => x.id === p.id).note;
  assert.equal(note, 'Ghichú ẩn ký tự\nhai dòng');
  assert.deepEqual([p.desired_sessions, p.desired_capacity, p.planned_first_session_at, p.duration_minutes], [null, null, null, null]);
  // The Edge pre-clean (liveProposalsContract.ts) is the same rule as private.mcy_live_clean_text, for every boundary character
  // (R3 finding 1 added NEL/LS/PS, the space separators, Hangul fillers, braille blank, the grapheme joiner, variation selectors
  // and tag characters, with their neighbours just outside each range).
  const { cleanProposalText, hasLetterOrDigit } = await import('../supabase/functions/_shared/liveProposalsContract.ts');
  const marks = [0x01, 0x08, 0x09, 0x0A, 0x0B, 0x0C, 0x0D, 0x0E, 0x1F, 0x20, 0x7E, 0x7F, 0x84, 0x85, 0x86, 0x9F, 0xA0, 0xA1, 0xAD, 0xAE,
    0x34E, 0x34F, 0x350, 0x61B, 0x61C, 0x115E, 0x115F, 0x1160, 0x1161, 0x167F, 0x1680, 0x1681, 0x180E, 0x1FFF, 0x2000, 0x2005, 0x200A, 0x200B,
    0x200F, 0x2010, 0x2027, 0x2028, 0x2029, 0x202A, 0x202E, 0x202F, 0x2030, 0x205E, 0x205F, 0x2060, 0x2069, 0x206A, 0x27FF, 0x2800, 0x2801,
    0x2FFF, 0x3000, 0x3001, 0x3163, 0x3164, 0x3165, 0xFDFF, 0xFE00, 0xFE0F, 0xFE10, 0xFEFF, 0xFF9F, 0xFFA0, 0xFFA1, 0xDFFFF, 0xE0000, 0xE0001,
    0xE0041, 0xE007F, 0xE0080, 0xE00FF, 0xE0100, 0xE01EF, 0xE01F0, 0x1F9D8, 0x0301];
  const ch = String.fromCodePoint;
  const samples = ['', ' ', '\n\n', '\r\n', '\r', ' \n a \r\n b \t c \n ', 'Lớṕ sáng', ...marks.map(c => `a${String.fromCodePoint(c)}b`),
    ...marks.map(c => `${String.fromCodePoint(c)}x${String.fromCodePoint(c)}`), ...marks.map(c => `${ch(c)}\n${ch(c)}`),
    `${ch(0x2764)}${ch(0xFE0F)} Lớp`, `${ch(0x1F3F4)}${ch(0xE0067)}${ch(0xE0062)}${ch(0xE007F)}`, `a${ch(0x2028)}${ch(0xA0)}\r\n${ch(0x85)}b`,
    // Second review THAP-3: NFC on both sides, after the drops (a removed joiner no longer blocks a composition).
    'Lớp tối thứ Bảy'.normalize('NFD'), `o${ch(0x34F)}${ch(0x301)}`, `o${ch(0x200B)}${ch(0x31B)}${ch(0xFE0F)}${ch(0x301)}`, `${ch(0x1100)}${ch(0x1161)}`,
    `${ch(0x1100)}${ch(0x1160)}${ch(0x1161)}`, `${ch(0x2126)}${ch(0x212B)}${ch(0x344)}`, ` ${ch(0x301)}x `, `${ch(0x2001)}a${ch(0x2000)}`];
  for (const multiline of [false, true]) for (const s of samples) {
    const sql = await admin(() => q(db, 'select private.mcy_live_clean_text($1, $2) as v', [s, multiline]));
    assert.equal(cleanProposalText(s, multiline), sql ?? '', `clean ${JSON.stringify(s)} multiline=${multiline}`);
  }
  // A title needs a letter or digit. SQL [[:alnum:]] is authoritative and locale-dependent. The expectation below is the one valid on
  // staging (ICU locale: u_isalnum = letters and decimal digits): Vietnamese letters and digits true, letter-numbers (Nl: Roman
  // numerals, U+3007) false, on both sides (second review THAP-2).
  const expected = [['abc', true], ['Lớp 1', true], ['1', true], ['Ở', true], ['ớ', true], ['ớ'.normalize('NFD'), true], ['日本', true],
    ['١٢', true], ['ß', true], [`${ch(0x1F9D8)} 7`, true], ['!!!', false], ['...', false], ['★', false], ['²', false], ['½', false],
    ['_', false], ['— –', false], [ch(0x1F9D8), false], [ch(0x0301), false]];
  const letterNumbers = [ch(0x2160), ch(0x216B), ch(0x3007)];
  const provider = await admin(() => q(db, 'select datlocprovider as v from pg_database where datname = current_database()'));
  for (const [s, want] of [...expected, ...letterNumbers.map(s => [s, false])]) {
    assert.equal(hasLetterOrDigit(s), want, `Edge letter or digit ${JSON.stringify(s)}`);
    const sql = await admin(() => q(db, "select $1 ~ '[[:alnum:]]' as v", [s]));
    // PGlite runs a libc C.UTF-8 locale (provider 'c'), where [[:alnum:]] also takes letter-numbers. That is the only known
    // difference from staging; the Edge refuses such a title first (400). On an ICU database the staging expectation is asserted.
    const pgliteLibcNl = provider === 'c' && letterNumbers.includes(s);
    assert.equal(sql, pgliteLibcNl ? true : want, `SQL letter or digit ${JSON.stringify(s)} (provider ${provider})`);
  }
  for (const title of ['!!!', '...', '★ — ★', ch(0x1F9D8), ch(0xA0).repeat(3), `${ch(0x3164)}${ch(0x115F)}${ch(0xFFA0)}${ch(0x2800)}`,
    `${ch(0xE0041)}${ch(0xFE0F)}${ch(0x34F)}`, `${ch(0x2028)}-${ch(0x85)}`]) {
    await refused(() => save(T, { title }), '22023', 'invalid_request');
  }
  // The table refuses such a title even without the RPC (fixture admin, direct insert).
  await admin(() => assert.rejects(() => db.query(`insert into ${table} (teacher_id, kind, title, course_item_id, idempotency_key, request_hash)
    values ($1, 'group', '!!!', $2, 'direct-key-01', repeat('0', 64))`, [T, CT]), e => e.code === '23514'));
  const spaced = await save(T, { title: `${ch(0xA0)}Lớp${ch(0x2028)}tối${ch(0x3000)}`, note: `Dòng${ch(0x2029)}hai${ch(0x85)}ba` });
  assert.equal(spaced.title, 'Lớp tối');
  assert.equal((await readP(O)).proposals.find(x => x.id === spaced.id).note, 'Dòng\nhai\nba');
  await withdraw(T, spaced.id, 1);
  // THAP-3: decomposed Vietnamese is stored NFC, and the 120 limit counts NFC code points (NFD here is 360).
  const nfc120 = 'ớ'.normalize('NFC').repeat(120);
  const long = await save(T, { title: nfc120.normalize('NFD'), note: 'Ghi chú dài'.normalize('NFD') });
  assert.equal(long.title, nfc120);
  assert.equal((await readP(O)).proposals.find(x => x.id === long.id).note, 'Ghi chú dài'.normalize('NFC'));
  await withdraw(T, long.id, 1);
  await refused(() => save(T, { title: `${nfc120}a`.normalize('NFD') }), '22023', 'invalid_request');
  // The table refuses a decomposed title or note written by hand.
  for (const [title, note] of [['Lớp'.normalize('NFD'), null], ['Lớp'.normalize('NFC'), 'chú'.normalize('NFD')]]) {
    await admin(() => assert.rejects(() => db.query(`insert into ${table} (teacher_id, kind, title, course_item_id, note, idempotency_key, request_hash)
      values ($1, 'group', $3, $2, $4, 'direct-key-02', repeat('0', 64))`, [T, CT, title, note]), e => e.code === '23514'));
  }
  // Nothing of the title or the note is in the audit log.
  const text = await admin(() => q(db, `select coalesce(jsonb_agg(jsonb_build_object('r', reason, 'm', metadata)), '[]'::jsonb)::text as v from private.audit_events where action like 'live.cohort_propos%' or action = 'live.proposals_settings_update'`));
  for (const word of ['Lớp', 'chú', 'thảm', 'Kèm', 'sạch', 'Ghi', '@']) assert.equal(text.includes(word), false, `audit holds no "${word}"`);
  await withdraw(T, p.id, 1);
});

test('idempotency: same key and request answers the first result; same key with another request or teacher is a conflict', async () => {
  const k = 'idem-key-0001';
  const req = { course: CU, key: k, title: 'Lớp lặp', note: 'Ghi chú riêng', sessions: 8, capacity: 12, at: AT, minutes: 60 };
  const first = await save(U, req);
  const writes = await audits('live.cohort_propose');
  const again = await save(U, req);
  assert.deepEqual([again.id, again.replayed, again.revision], [first.id, true, 1]);
  // The hash is over the CLEANED request: the same text with extra spaces or invisible marks is the same request.
  const sameClean = await save(U, { ...req, title: ` Lớp\u00A0lặp\u200B `, note: 'Ghi chú riêng\n', at: new Date(AT).toISOString().replace('Z', '+00:00') });
  assert.deepEqual([sameClean.id, sameClean.replayed], [first.id, true]);
  // The planned time is hashed as epoch seconds: another session TimeZone is still the same request.
  await db.exec("set timezone to 'Asia/Ho_Chi_Minh';");
  try { assert.equal((await save(U, req)).replayed, true); } finally { await db.exec('reset timezone;'); }
  assert.equal(await audits('live.cohort_propose'), writes, 'a replay writes nothing');
  // R3 finding 2: every field of the request counts, not only kind, title and course.
  for (const change of [{ title: 'Lớp khác' }, { note: 'Ghi chú khác' }, { note: null }, { sessions: 9 }, { sessions: null }, { capacity: 13 },
    { at: hours(24 * 15) }, { at: null }, { minutes: 45 }, { kind: 'pt_1_1', capacity: 1 }, { course: CT }]) {
    await refused(() => save(U, { ...req, ...change }), 'PT409', 'idempotency_key_reused');
  }
  await refused(() => save(T, { ...req, course: CT }), 'PT409', 'idempotency_key_reused');
  await refused(() => save(T, req), 'PT409', 'idempotency_key_reused');
  assert.equal(await audits('live.cohort_propose'), writes, 'a refused reuse writes nothing');
  // A late retry of the create after the proposal was edited: no second proposal, no write; the CURRENT proposal, replayed true.
  const edited = await save(U, { ...req, id: first.id, key: null, title: 'Lớp lặp đã sửa', rev: 1 });
  assert.equal(edited.revision, 2);
  const late = await save(U, req);
  assert.deepEqual([late.id, late.replayed, late.revision, late.title], [first.id, true, 2, 'Lớp lặp đã sửa']);
  // ...and after it was withdrawn: the withdrawn proposal.
  await withdraw(U, first.id, 2);
  const afterWithdraw = await save(U, req);
  assert.deepEqual([afterWithdraw.id, afterWithdraw.replayed, afterWithdraw.status], [first.id, true, 'withdrawn']);
  assert.equal(await count(`${table} where teacher_id = $1 and idempotency_key = $2`, [U, k]), 1);
  // The digest is in no answer and no read.
  assert.equal('request_hash' in late, false);
  assert.equal(JSON.stringify(await readP(O)).includes('request_hash'), false);
});

test('idempotency hash: exact to the microsecond, independent of extra_float_digits, and of NFC versus NFD text', async () => {
  // A planned time with microseconds: 16 significant digits as epoch seconds, more than a float prints with extra_float_digits = 0.
  const at = AT.replace(/\.(\d{3})Z$/, '.$1456Z');
  const next = AT.replace(/\.(\d{3})Z$/, '.$1457Z');
  assert.notEqual(at, AT);
  const k = 'idem-key-micro-1';
  const req = { course: CU, key: k, title: 'Lớp tối thứ Hai'.normalize('NFC'), note: 'Ghi chú'.normalize('NFC'), at };
  const first = await save(U, req);
  const writes = await audits('live.cohort_propose');
  try {
    for (const efd of [0, 1, 3, -15]) {
      await db.exec(`set extra_float_digits = ${efd};`);
      assert.deepEqual([(await save(U, req)).replayed, efd], [true, efd], 'same request, same hash');
      // One microsecond later is another request (a float epoch with 15 digits made these two collide).
      await refused(() => save(U, { ...req, at: next }), 'PT409', 'idempotency_key_reused');
    }
  } finally { await db.exec('reset extra_float_digits;'); }
  // The same words decomposed (NFD) are the same request: same stored text, same hash.
  const nfd = await save(U, { ...req, title: req.title.normalize('NFD'), note: req.note.normalize('NFD') });
  assert.deepEqual([nfd.id, nfd.replayed, nfd.title], [first.id, true, req.title]);
  assert.equal(await audits('live.cohort_propose'), writes, 'replays write nothing');
  const stored = await admin(() => one(db, `select request_hash,
      request_hash = encode(sha256(convert_to(jsonb_build_array('group', $2::text, $3::text, $4::text, 8, 12, extract(epoch from $5::timestamptz), 60)::text, 'UTF8')), 'hex') as same
    from ${table} where id = $1`, [first.id, req.title, CU, req.note, at]));
  assert.equal(stored.same, true, 'the hash is sha256 of the cleaned request with the exact numeric epoch');
  await withdraw(U, first.id, 1);
});

test('limits: 10 pending and 20 proposal writes per 24 hours per teacher; withdraw never refused and not counted', async () => {
  const ids = [];
  for (let i = 0; i < 10; i += 1) ids.push((await save(Q, { course: CQ, title: `Lớp số ${i}` })).id);
  // Q already wrote 1 (the expired-role test): 11 writes, 10 pending.
  await refused(() => save(Q, { course: CQ, title: 'Lớp thứ 11' }), 'PT429', 'proposal_limit_reached');
  assert.deepEqual((await readP(Q)).limits, { pending_max: 10, daily_writes_max: 20, pending: 10, writes_24h: 11 });
  await withdraw(Q, ids.shift()); await withdraw(Q, ids.shift());
  ids.push((await save(Q, { course: CQ, title: 'Lớp số 10' })).id);
  for (let i = 0; i < 8; i += 1) {
    const pid = ids[i];
    await save(Q, { id: pid, course: CQ, title: `Lớp sửa ${i}`, rev: 1 });
  }
  assert.deepEqual((await readP(Q)).limits, { pending_max: 10, daily_writes_max: 20, pending: 9, writes_24h: 20 });
  await refused(() => save(Q, { id: ids[8], course: CQ, title: 'Sửa thêm', rev: 1 }), 'PT429', 'proposal_limit_reached');
  await refused(() => save(Q, { course: CQ, title: 'Lớp mới' }), 'PT429', 'proposal_limit_reached');
  // An identical repeat of an edit is still answered (no write).
  assert.equal((await save(Q, { id: ids[0], course: CQ, title: 'Lớp sửa 0', rev: 2 })).replayed, true);
  // Withdrawing works at the limit and does not count.
  const w = await withdraw(Q, ids[8]);
  assert.equal(w.status, 'withdrawn');
  assert.equal((await readP(Q)).limits.writes_24h, 20);
  // The Owner can still decide; another teacher is not affected.
  await decide(O, ids[7], 'decline', { code: 'schedule_conflict', rev: 2 });
  const other = await save(U, { course: CU, title: 'Lớp của U khác' });
  await withdraw(U, other.id);
  // 24 hours later the writes no longer count (audit times moved back as the fixture admin).
  await admin(async () => {
    await db.exec('alter table private.audit_events disable trigger user;');
    try { await db.query(`update private.audit_events set occurred_at = occurred_at - interval '25 hours' where actor_id = $1`, [Q]); }
    finally { await db.exec('alter table private.audit_events enable trigger user;'); }
  });
  assert.equal((await readP(Q)).limits.writes_24h, 0);
  const fresh = await save(Q, { course: CQ, title: 'Lớp ngày mới' });
  assert.equal(fresh.status, 'pending');
});

test('history guard: identity and closed rows never change; no hand delete or TRUNCATE; account deletion cascades', async () => {
  const [pending, closed] = await admin(async () => [
    await q(db, `select id as v from ${table} where status = 'pending' order by created_at limit 1`),
    await q(db, `select id as v from ${table} where status = 'declined' order by created_at limit 1`)]);
  await admin(async () => {
    for (const [sql, args] of [[`update ${table} set teacher_id = $2 where id = $1`, [pending, U]], [`update ${table} set idempotency_key = 'other-key-1' where id = $1`, [pending]],
      [`update ${table} set request_hash = repeat('a', 64) where id = $1`, [pending]],
      [`update ${table} set created_at = now() - interval '1 day' where id = $1`, [pending]], [`update ${table} set title = 'Sửa tay' where id = $1`, [closed]],
      [`update ${table} set status = 'pending', closed_at = null, decline_reason_code = null where id = $1`, [closed]],
      [`update ${table} set decided_by = $2 where id = $1`, [closed, T]], [`delete from ${table} where id = $1`, [pending]]]) {
      await assert.rejects(() => db.query(sql, args), e => e.code === '42501' && e.message === 'proposal_change_not_allowed', sql);
    }
    await assert.rejects(() => db.exec(`truncate ${table}`), e => e.code === '42501', 'TRUNCATE');
  });
  // A proposal row without a cohort goes with its teacher's account (pending, withdrawn and declined here).
  const dp = await save(D, { course: CD, title: 'Lớp của D' });
  await save(D, { course: CD, title: 'Lớp của D hai' }).then(x => withdraw(D, x.id));
  await decide(O, dp.id, 'decline', { code: 'course_not_ready' });
  await admin(async () => {
    await db.query('delete from private.role_assignments where user_id = $1', [D]).catch(() => undefined);
    await db.query('delete from auth.users where id = $1', [D]);
    assert.equal(await q(db, `select count(*)::int as v from ${table} where teacher_id = $1`, [D]), 0);
  });
  // A teacher with an opened cohort cannot be deleted (LC0 restrict); their proposal stays with it.
  await admin(async () => {
    await assert.rejects(() => db.query('delete from auth.users where id = $1', [T]), e => ['23001', '23503'].includes(e.code) && /mcy_live_cohorts_teacher_id_fkey/.test(e.message));
    assert.ok(await q(db, `select count(*)::int as v from ${table} where teacher_id = $1 and status = 'opened'`, [T]) >= 1);
  });
  // The deciding Owner is recorded; when that Owner account goes, decided_by becomes null and the closed row stays as it was.
  assert.equal(await count(`${table} where decided_by = $1 and status in ('opened', 'declined')`, [O]) > 0, true);
  const byO2 = await save(U, { course: CU, title: 'Lớp do Owner hai từ chối' });
  await decide(O2, byO2.id, 'decline', { code: 'pricing_pending' });
  await admin(async () => {
    await db.query('delete from private.role_assignments where user_id = $1', [O2]).catch(() => undefined);
    await db.query('delete from auth.users where id = $1', [O2]);
    const row = await one(db, `select status, decided_by, decline_reason_code, revision from ${table} where id = $1`, [byO2.id]);
    assert.deepEqual(row, { status: 'declined', decided_by: null, decline_reason_code: 'pricing_pending', revision: 2 });
  });
});

test('privacy: no learner data and no note text reach a teacher; the Owner read is the only place the note appears', async () => {
  const views = [await readP(T), await readP(U), await readP(Q)];
  const text = JSON.stringify(views);
  for (const word of ['Ghi', 'thảm', 'Fictional Learner', A, '@', '"note"', 'teacher_id']) assert.equal(text.includes(word), false, `teacher read holds no ${word}`);
  const owner = JSON.stringify(await readP(O));
  assert.ok(owner.includes('Ghichú'), 'the Owner sees the cleaned note');
  assert.equal(owner.includes('@'), false, 'no email in the Owner read');
});
