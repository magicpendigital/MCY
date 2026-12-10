// Replays the migration chain applied on mcy-staging (through 20261203141401_entitlements_and_cohorts.sql and the AI files, then
// 20261208172747_early_access_programs.sql and 20261208172917_user_feedback.sql, both applied on staging 9/12), unchanged, then
// the LOCAL DRAFT 20261209015848_owner_contact_copy_audit.sql LAST, with fictional platform scaffolding and fictional people
// (example.test).
// Plan: plans/active/2026-12-09-owner-copy-contact.md (R3, personal data export).
// LIMIT: ONE PGlite connection. It proves the consent check, the audit row in the same transaction, the codes, the limit, the
// append-only guard and the privileges, NOT concurrent behaviour (the lock order is argued in the migration header). Supplements,
// and is not, live Supabase evidence.
// Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH); not in run-suite for that reason.
// Run: MCY_PGLITE_MODULE_PATH=<folder of @electric-sql/pglite> npm run test:owner-contact-copy-rehearsal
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
// Applied on mcy-staging 9/12 (E5); the candidate depends on both.
const drafts = ['20261208172747_early_access_programs.sql', '20261208172917_user_feedback.sql'];
const candidate = '20261209015848_owner_contact_copy_audit.sql';
// LOCAL DRAFT applied after the candidate (plans/active/2026-12-10-early-access-leaver-contact.md): the Owner payload hides the
// name and email of members who left. Every test below runs with it, so the copy flows are proven unchanged by it.
const leaverPatch = '20261210014754_early_access_leaver_contact_hidden.sql';
const memberJsonKey = 'fn:private.mcy_program_member_json(m private.mcy_program_members)';

const id = n => `cc000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
// Owner, teacher, content reviewer, learners A..D, unconfirmed, banned owner, ended owner role, learners F..H, unknown.
const O = id(1), T = id(2), R = id(3), A = id(4), B = id(5), C = id(6), D = id(7), U = id(8), X = id(9), E = id(10),
  F = id(11), G = id(12), H = id(13), Z = id(99);
const table = 'private.mcy_owner_contact_copies';
const services = ['public.mcy_owner_copy_member_contact(uuid,uuid)', 'public.mcy_owner_copy_feedback_contact(uuid,uuid)'];
const helpers = ['private.mcy_contact_copy_no_truncate()', 'private.mcy_contact_copy_guard()', 'private.mcy_contact_copy_admit(uuid)',
  'private.mcy_contact_copy_write(uuid,text,uuid,uuid,uuid,uuid)'];
const roles = ['public', 'anon', 'authenticated', 'service_role'];

const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
let db, before0, after0, beforeLeaver, afterLeaver;
const admin = async fn => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };

// The Edge calls every RPC with the service role and the actor from the verified JWT.
const copyMember = (actor, member) => q(db, 'select public.mcy_owner_copy_member_contact($1::uuid,$2::uuid) as v', [actor, member]);
const copyFeedback = (actor, feedback) => q(db, 'select public.mcy_owner_copy_feedback_contact($1::uuid,$2::uuid) as v', [actor, feedback]);
const audit = () => admin(() => db.query(`select * from ${table} order by created_at, id`).then(r => r.rows));
const auditCount = () => admin(() => q(db, `select count(*)::int as v from ${table}`));
const clearAudit = () => admin(async () => {
  await db.exec("begin; select set_config('mcy.contact_copy_purge', 'on', true);");
  await db.exec(`delete from ${table}; commit;`);
});
const hours = h => new Date(Date.now() + h * 3600e3).toISOString();

const aclSnapshot = () => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '') || '|' || md5(pg_get_functiondef(p.oid))
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.prokind = 'f'
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
) s`);
const isNew = k => /^rel:private\.mcy_owner_contact_copies/.test(k) || /^fn:(public\.mcy_owner_copy_|private\.mcy_contact_copy_)/.test(k);
const strip = snap => Object.fromEntries(Object.entries(snap).filter(([k]) => !isNew(k)));

async function chainDb() {
  const d = await newDb();
  for (const f of later) await d.exec(read(f));
  // Supabase default privileges: new functions and tables are granted to the API roles unless a migration revokes them.
  for (const schema of ['public', 'private']) {
    await d.exec(`alter default privileges in schema ${schema} grant all on functions to anon, authenticated, service_role;`);
    await d.exec(`alter default privileges in schema ${schema} grant all on tables to anon, authenticated, service_role;`);
  }
  await stagingConsentAcl(d);
  for (const f of aiChain) await d.exec(read(f));
  // GoTrue's auth.users has is_anonymous (boolean not null default false); the fictional scaffolding gains it here.
  await d.exec('alter table auth.users add column if not exists is_anonymous boolean not null default false;');
  return d;
}

// Fixture: a programme with A (contact on, active), B (contact off, active), C (contact on, waitlist), D (contact on, withdrawn);
// feedback from A with contact, from B without contact, and from a guest.
const fx = {};
before(async () => {
  db = await chainDb();
  for (const f of drafts) await db.exec(read(f));
  before0 = await aclSnapshot();
  await db.exec(read(candidate));
  after0 = await aclSnapshot();
  beforeLeaver = after0;
  await db.exec(read(leaverPatch));
  afterLeaver = await aclSnapshot();
  const people = [[O, 'owner'], [T, 'teacher'], [R, 'reviewer'], [A, 'learner.a'], [B, 'learner.b'], [C, 'learner.c'], [D, 'learner.d'], [E, 'ended'],
    [F, 'learner.f'], [G, 'learner.g'], [H, 'learner.h']];
  for (const [u, n] of people) await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())`, [u, `${n}.fictional@example.test`]);
  await db.query(`insert into auth.users(id,email) values($1,'unconfirmed.fictional@example.test')`, [U]);
  await db.query(`insert into auth.users(id,email,email_confirmed_at,banned_until) values($1,'banned.fictional@example.test',now(),now()+interval '30 days')`, [X]);
  for (const u of [O, X]) await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture')`, [u]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'teacher','global','Fictional fixture'),($2,'content_reviewer','global','Fictional fixture')`, [T, R]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason,starts_at,ends_at) values($1,'owner','global','Fictional fixture',now()-interval '3 days',now()-interval '1 day')`, [E]);
  await db.query(`insert into public.teachers(user_id, public_name, active) values($1,'Fictional teacher',true)`, [T]);
  for (const [i, u] of [A, B, C, D].entries()) await db.query(`insert into public.profiles(user_id, display_name) values($1,$2)`, [u, `Học viên ${i + 1}`]);
  await db.exec('set role service_role;');

  const program = await q(db, 'select public.mcy_program_create($1::uuid,$2,$3,$4,$5::int,$6::timestamptz,$7::timestamptz,$8,$9) as v',
    [O, 'wave-copy', 'Đợt thử nghiệm', 'chut_assistant', 2, hours(-1), hours(24 * 30), 'open', 'dts-1']);
  fx.program = program.id;
  const join = (u, contact) => q(db, 'select public.mcy_program_join($1::uuid,$2::uuid,$3,$4::boolean,$5::uuid) as v', [u, program.id, 'dts-1', contact, randomUUID()]);
  await join(A, true); await join(B, false); await join(C, true); await join(D, true);
  await q(db, 'select public.mcy_program_leave($1::uuid,$2::uuid,$3) as v', [D, program.id, 'waitlist']);
  const memberId = u => admin(() => q(db, 'select id as v from private.mcy_program_members where program_id = $1 and user_id = $2', [program.id, u]));
  for (const [k, u] of [['A', A], ['B', B], ['C', C], ['D', D]]) fx[k] = await memberId(u);
  assert.deepEqual(await admin(() => db.query('select user_id, status, allow_contact from private.mcy_program_members order by joined_at').then(r => r.rows.map(x => [x.user_id, x.status, x.allow_contact]))),
    [[A, 'active', true], [B, 'active', false], [C, 'waitlist', true], [D, 'withdrawn', true]], 'fixture members');
  // F, G, H allow contact and wait; used by the removed-member and account-email cases.
  await join(F, true); await join(G, true); await join(H, true);
  for (const [k, u] of [['F', F], ['G', G], ['H', H]]) fx[k] = await memberId(u);

  const submit = (actor, contact) => q(db, 'select public.mcy_feedback_submit($1::uuid,$2::uuid,$3,$4,$5::boolean,$6,$7,$8,$9::boolean,$10) as v',
    [actor, randomUUID(), 'idea', 'Một góp ý thử nghiệm', false, null, null, null, contact, actor ? null : 'a'.repeat(64)]);
  fx.fbA = (await submit(A, true)).id;
  fx.fbB = (await submit(B, false)).id;
  fx.fbGuest = (await submit(null, false)).id;
  const stored = await admin(() => db.query('select id, user_id, contact_email from private.mcy_feedback').then(r => Object.fromEntries(r.rows.map(x => [x.id, x]))));
  assert.equal(stored[fx.fbA].contact_email, 'learner.a.fictional@example.test');
  assert.equal(stored[fx.fbB].contact_email, null);
  assert.equal(stored[fx.fbGuest].user_id, null);
});
after(async () => { await db?.close(); });

test('catalog: one locked table, two service-only definer RPCs, helpers for nobody, nothing else changed', async () => {
  assert.deepEqual(strip(after0), strip(before0), 'existing tables, functions (body md5) and policies keep their ACL, definer flag and search_path');
  await admin(async () => {
    const owner = await q(db, 'select current_user::text as v');
    assert.equal(await q(db, 'select relrowsecurity as v from pg_class where oid = $1::regclass', [table]), true, 'RLS');
    assert.equal(await q(db, `select pg_get_userbyid(relowner) as v from pg_class where oid = $1::regclass`, [table]), owner, 'table owner');
    const acl = await q(db, "select coalesce(relacl::text, '') as v from pg_class where oid = $1::regclass", [table]);
    assert.doesNotMatch(acl, /(^|[{,])(=|anon=|authenticated=|service_role=)/, `ACL ${acl}`);
    for (const role of ['anon', 'authenticated', 'service_role']) {
      for (const p of ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) {
        assert.equal(await q(db, 'select has_table_privilege($1, $2, $3) as v', [role, table, p]), false, `${role} ${p}`);
      }
      for (const p of ['SELECT', 'INSERT', 'UPDATE', 'REFERENCES']) {
        assert.equal(await q(db, 'select has_any_column_privilege($1, $2, $3) as v', [role, table, p]), false, `${role} column ${p}`);
      }
    }
    assert.equal(await q(db, `select count(*)::int as v from pg_policies where schemaname = 'private' and tablename = 'mcy_owner_contact_copies'`), 0, 'no policy');
    assert.equal(await q(db, `select count(*)::int as v from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname in ('mcy_owner_copy_member_contact', 'mcy_owner_copy_feedback_contact')`), 2, 'one signature each');
    for (const f of services) {
      const meta = await one(db, `select p.prosecdef, p.proconfig, pg_get_userbyid(p.proowner) as owner from pg_proc p where p.oid = $1::regprocedure`, [f]);
      assert.deepEqual([meta.prosecdef, meta.proconfig, meta.owner], [true, ['search_path=""'], owner], f);
      for (const role of roles) {
        const can = role === 'public'
          ? await q(db, "select coalesce(proacl::text, '') ~ '(^|[{,])=X' as v from pg_proc where oid = $1::regprocedure", [f])
          : await q(db, "select has_function_privilege($1, $2, 'EXECUTE') as v", [role, f]);
        assert.equal(can, role === 'service_role', `${role} EXECUTE ${f}`);
      }
      const def = await q(db, 'select pg_get_functiondef($1::regprocedure) as v', [f]);
      assert.doesNotMatch(def, /\bfrom\s+(?!private\.|auth\.|pg_catalog\.|\()[a-z_]+\b/i, `${f} qualifies every table`);
    }
    for (const f of helpers) {
      const meta = await one(db, `select p.prosecdef, p.proconfig from pg_proc p where p.oid = $1::regprocedure`, [f]);
      assert.deepEqual([meta.prosecdef, meta.proconfig], [false, ['search_path=""']], f);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        assert.equal(await q(db, "select has_function_privilege($1, $2, 'EXECUTE') as v", [role, f]), false, `${role} EXECUTE ${f}`);
      }
      assert.equal(await q(db, "select coalesce(proacl::text, '') ~ '(^|[{,])=X' as v from pg_proc where oid = $1::regprocedure", [f]), false, `PUBLIC ${f}`);
    }
    // Browser roles are refused by Postgres before any code runs.
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role};`);
      await refused(() => copyMember(O, fx.A), '42501');
      await refused(() => copyFeedback(O, fx.fbA), '42501');
      await db.exec('reset role;');
    }
    // The service role cannot read or write the table or call a helper directly (object revokes, not a missing schema USAGE).
    const hadUsage = await q(db, `select has_schema_privilege('service_role', 'private', 'USAGE') as v`);
    if (!hadUsage) await db.exec('grant usage on schema private to service_role;');
    await db.exec('set role service_role;');
    const objectDenied = kind => e => e.code === '42501' && new RegExp(`permission denied for ${kind}`).test(e.message);
    await assert.rejects(db.query(`select * from ${table}`), objectDenied('table'));
    await assert.rejects(db.query(`insert into ${table}(owner_id, source, feedback_id) values ('${O}', 'feedback', '${fx.fbA}')`), objectDenied('table'));
    await assert.rejects(db.query(`truncate ${table}`), objectDenied('table'));
    await assert.rejects(db.query(`select private.mcy_contact_copy_admit('${O}'::uuid)`), objectDenied('function'));
    await db.exec('reset role;');
    if (!hadUsage) await db.exec('revoke usage on schema private from service_role;');
  });
  assert.equal(await auditCount(), 0, 'refused calls wrote nothing');
});

test('guard: refused without the two base migrations, on a drifted Owner helper, and on a second run', async () => {
  const bare = await chainDb();
  try {
    await assert.rejects(bare.exec(read(candidate)), e => e.code === '55000' && /prerequisites missing/.test(e.message));
    await bare.exec(read(drafts[0]));
    await assert.rejects(bare.exec(read(candidate)), /prerequisites missing/, 'early access alone is not enough');
    assert.equal(await q(bare, `select to_regclass('private.mcy_owner_contact_copies') is null as v`), true);
    await bare.exec(read(drafts[1]));
    // A changed body of private.mcy_live_require_owner stops the apply; the exact original body passes again.
    const original = await q(bare, `select pg_get_functiondef('private.mcy_live_require_owner(uuid)'::regprocedure) as v`);
    const drifted = original.replace(/\nend;?\s*\$([a-z_]*)\$\s*$/i, (m) => m.replace(/\nend/i, '\n  -- drifted\nend'));
    assert.notEqual(drifted, original, 'drift fixture changes the body');
    await bare.exec(drifted);
    await assert.rejects(bare.exec(read(candidate)), e => e.code === '55000' && /drift in private\.mcy_live_require_owner/.test(e.message));
    await bare.exec(original);
    await bare.exec(read(candidate));
    await assert.rejects(bare.exec(read(candidate)), e => e.code === '55000' && /already exists/.test(e.message));
  } finally { await bare.close(); }
});

test('member: Owner gets the email only with consent, and every copy writes one audit row', async () => {
  await clearAudit();
  const first = await copyMember(O, fx.A);
  assert.deepEqual(Object.keys(first).sort(), ['copied_at', 'email', 'id', 'source']);
  assert.deepEqual([first.source, first.id, first.email], ['program_member', fx.A, 'learner.a.fictional@example.test']);
  const waiting = await copyMember(O, fx.C);
  assert.equal(waiting.email, 'learner.c.fictional@example.test', 'a waiting member who allows contact');
  const again = await copyMember(O, fx.A);
  assert.equal(again.email, first.email);
  const rows = await audit();
  assert.equal(rows.length, 3, 'repeated copies are each logged');
  for (const [row, member, subject] of [[rows[0], fx.A, A], [rows[1], fx.C, C], [rows[2], fx.A, A]]) {
    assert.deepEqual([row.owner_id, row.action, row.source, row.program_id, row.member_id, row.feedback_id, row.subject_user_id],
      [O, 'copy_contact', 'program_member', fx.program, member, null, subject]);
    assert.ok(row.created_at instanceof Date);
  }
  assert.ok(!JSON.stringify(rows).includes('@example.test'), 'the audit never holds an email');

  // Consent off, ended membership, unknown or missing id: refused, no email, no audit row.
  await refused(() => copyMember(O, fx.B), 'PT409', 'contact_not_allowed');
  await refused(() => copyMember(O, fx.D), 'PT409', 'member_not_live');
  await refused(() => copyMember(O, randomUUID()), '22023', 'member_not_found');
  await refused(() => copyMember(O, null), '22023', 'invalid_request');
  assert.equal(await auditCount(), 3);

  // The learner switches consent off: the next copy is refused.
  await q(db, 'select public.mcy_program_set_contact($1::uuid,$2::uuid,$3::boolean) as v', [C, fx.program, false]);
  await refused(() => copyMember(O, fx.C), 'PT409', 'contact_not_allowed');
  await q(db, 'select public.mcy_program_set_contact($1::uuid,$2::uuid,$3::boolean) as v', [C, fx.program, true]);
  assert.equal(await auditCount(), 3);
  // The existing Owner payload is unchanged (email still in the member JSON while contact is allowed).
  const got = await q(db, 'select public.mcy_program_owner_get($1::uuid,$2::uuid,$3::int) as v', [O, fx.program, 50]);
  assert.ok(JSON.stringify(got).includes('learner.a.fictional@example.test'));
  assert.ok(!JSON.stringify(got).includes('contact_cop'), 'no copy field in the existing payload');
});

test('member: a removed member, and consent on but no usable account email, are refused without a trace', async () => {
  await clearAudit();
  // F allows contact but the Owner removed F: member_not_live, checked before consent.
  assert.equal(await copyMember(O, fx.F).then(r => r.email), 'learner.f.fictional@example.test', 'F is copyable while waiting');
  await clearAudit();
  await q(db, 'select public.mcy_program_remove_member($1::uuid,$2::uuid,$3,$4::boolean) as v', [O, fx.F, 'other', false]);
  assert.equal(await admin(() => q(db, 'select status as v from private.mcy_program_members where id = $1', [fx.F])), 'removed');
  await refused(() => copyMember(O, fx.F), 'PT409', 'member_not_live');
  // G allows contact but the account has no email any more; H's account email is longer than 320 characters.
  await admin(async () => {
    await db.query('update auth.users set email = null where id = $1', [G]);
    await db.query('update auth.users set email = $2 where id = $1', [H, `${'h'.repeat(320)}@example.test`]);
  });
  assert.equal(await admin(() => q(db, 'select bool_and(allow_contact) as v from private.mcy_program_members where id = any($1::uuid[])', [[fx.G, fx.H]])), true);
  await refused(() => copyMember(O, fx.G), 'PT409', 'contact_not_allowed');
  await refused(() => copyMember(O, fx.H), 'PT409', 'contact_not_allowed');
  assert.equal(await auditCount(), 0, 'no audit row and no email for a refused copy');
});

test('feedback: the stored contact email only, and every copy writes one audit row', async () => {
  await clearAudit();
  const first = await copyFeedback(O, fx.fbA);
  assert.deepEqual([first.source, first.id, first.email], ['feedback', fx.fbA, 'learner.a.fictional@example.test']);
  await copyFeedback(O, fx.fbA);
  const rows = await audit();
  assert.equal(rows.length, 2);
  for (const row of rows) {
    assert.deepEqual([row.owner_id, row.action, row.source, row.program_id, row.member_id, row.feedback_id, row.subject_user_id],
      [O, 'copy_contact', 'feedback', null, null, fx.fbA, A]);
  }
  await refused(() => copyFeedback(O, fx.fbB), 'PT409', 'contact_not_allowed');
  await refused(() => copyFeedback(O, fx.fbGuest), 'PT409', 'contact_not_allowed');
  await refused(() => copyFeedback(O, randomUUID()), '22023', 'feedback_not_found');
  await refused(() => copyFeedback(O, null), '22023', 'invalid_request');
  // A row past the 12-month feedback retention counts as gone, and the copy deletes no feedback.
  const old = (await q(db, 'select public.mcy_feedback_submit($1::uuid,$2::uuid,$3,$4,$5::boolean,$6,$7,$8,$9::boolean,$10) as v',
    [C, randomUUID(), 'bug', 'Một góp ý cũ', false, null, null, null, true, null])).id;
  await admin(() => db.query(`update private.mcy_feedback set created_at = now() - interval '13 months' where id = $1`, [old]));
  await refused(() => copyFeedback(O, old), '22023', 'feedback_not_found');
  assert.equal(await admin(() => q(db, 'select count(*)::int as v from private.mcy_feedback where id = $1', [old])), 1);
  await admin(() => db.query('delete from private.mcy_feedback where id = $1', [old]));
  assert.equal(await auditCount(), 2);
});

test('only a live Owner: teacher, reviewer, learner, unconfirmed, banned owner, ended owner role and unknown are refused', async () => {
  await clearAudit();
  for (const actor of [T, R, A, U, X, E, Z]) {
    await refused(() => copyMember(actor, fx.A), '42501');
    await refused(() => copyFeedback(actor, fx.fbA), '42501');
  }
  await refused(() => copyMember(null, fx.A), '42501');
  assert.equal(await auditCount(), 0, 'no audit row for a refused caller');
});

test('append-only: no update, delete or truncate; account deletion only clears the ids', async () => {
  await clearAudit();
  await copyMember(O, fx.A);
  await copyFeedback(O, fx.fbA);
  await admin(async () => {
    const [row] = (await db.query(`select id from ${table} where source = 'program_member'`)).rows;
    for (const sql of [`update ${table} set owner_id = '${T}' where id = $1`, `update ${table} set source = 'feedback', program_id = null, member_id = null, feedback_id = '${fx.fbA}' where id = $1`,
      `update ${table} set created_at = now() - interval '2 days' where id = $1`, `update ${table} set subject_user_id = '${B}' where id = $1`]) {
      await refused(() => db.query(sql, [row.id]), '42501', 'contact_copy_audit_append_only');
    }
    await refused(() => db.query(`delete from ${table} where id = $1`, [row.id]), '42501', 'contact_copy_audit_append_only');
    await refused(() => db.query(`truncate ${table}`), '42501', 'truncate_not_allowed');
    // The marker is transaction-local: once the transaction ends, delete is refused again.
    await db.exec("begin; select set_config('mcy.contact_copy_purge', 'on', true); rollback;");
    await refused(() => db.query(`delete from ${table} where id = $1`, [row.id]), '42501', 'contact_copy_audit_append_only');
    assert.equal(await q(db, `select count(*)::int as v from ${table}`), 2);
    // Deleting the learner's account cascades the member and feedback rows; the trace stays with the learner id cleared.
    await db.query('delete from auth.users where id = $1', [A]);
    const left = (await db.query(`select owner_id, subject_user_id, member_id, feedback_id from ${table} order by created_at`)).rows;
    assert.deepEqual(left.map(r => [r.owner_id, r.subject_user_id]), [[O, null], [O, null]]);
    assert.deepEqual(left.map(r => r.member_id ?? r.feedback_id), [fx.A, fx.fbA], 'the programme / feedback ids stay');
    assert.equal(await q(db, 'select count(*)::int as v from private.mcy_program_members where id = $1', [fx.A]), 0);
    assert.equal(await q(db, 'select count(*)::int as v from private.mcy_feedback where id = $1', [fx.fbA]), 0);
  });
  await refused(() => copyMember(O, fx.A), '22023', 'member_not_found');
  await refused(() => copyFeedback(O, fx.fbA), '22023', 'feedback_not_found');
  assert.equal(await auditCount(), 2);
});

test('limit: 200 copies per Owner per rolling 24 hours, refused calls are not logged; old rows are purged lazily', async () => {
  await clearAudit();
  // 199 recent copies and one from 25 hours ago (outside the window), written directly as the fixture admin.
  await admin(async () => {
    await db.query(`insert into ${table}(owner_id, source, program_id, member_id, subject_user_id, created_at)
      select $1, 'program_member', $2, $3, $4, now() - interval '1 minute' from generate_series(1, 199)`, [O, fx.program, fx.C, C]);
    await db.query(`insert into ${table}(owner_id, source, program_id, member_id, subject_user_id, created_at) values ($1, 'program_member', $2, $3, $4, now() - interval '25 hours')`,
      [O, fx.program, fx.C, C]);
    // Retention: one row past 12 months goes at the next successful copy, one at 11 months stays.
    await db.query(`insert into ${table}(owner_id, source, feedback_id, created_at) values ($1, 'feedback', $2, now() - interval '13 months'), ($1, 'feedback', $3, now() - interval '11 months')`,
      [O, randomUUID(), randomUUID()]);
  });
  assert.equal(await auditCount(), 202);
  const ok = await copyMember(O, fx.C);
  assert.equal(ok.email, 'learner.c.fictional@example.test', 'the 200th copy in the window passes');
  assert.equal(await auditCount(), 202, 'one row added, the 13-month row purged');
  await refused(() => copyMember(O, fx.C), 'PT429', 'contact_copy_rate_limited');
  await refused(() => copyFeedback(O, randomUUID()), 'PT429', 'contact_copy_rate_limited');
  assert.equal(await auditCount(), 202, 'a refused call writes nothing');
  const ages = await admin(() => db.query(`select count(*) filter (where created_at < now() - interval '12 months')::int as expired,
    count(*) filter (where created_at < now() - interval '10 months')::int as kept from ${table}`).then(r => r.rows[0]));
  assert.deepEqual([ages.expired, ages.kept], [0, 1]);
  // The limit is per Owner and still refuses an Owner with a dead role first.
  await refused(() => copyMember(E, fx.C), '42501');
});

test('leaver patch on the staging chain: withdrawn D and removed F (contact on) carry no name or email; live members keep theirs', async () => {
  const head = v => v.slice(0, v.lastIndexOf('|'));
  assert.equal(head(afterLeaver[memberJsonKey]), head(beforeLeaver[memberJsonKey]), 'member_json keeps ACL, definer flag and search_path');
  assert.notEqual(afterLeaver[memberJsonKey], beforeLeaver[memberJsonKey], 'member_json body changed');
  const others = snap => Object.fromEntries(Object.entries(snap).filter(([k]) => k !== memberJsonKey));
  assert.deepEqual(others(afterLeaver), others(beforeLeaver), 'the copy RPCs, the audit table and everything else are unchanged');
  const got = await q(db, 'select public.mcy_program_owner_get($1::uuid,$2::uuid,$3::int) as v', [O, fx.program, 50]);
  const byId = Object.fromEntries([...got.active, ...got.waitlist, ...got.left].map(m => [m.member_id, m]));
  assert.deepEqual([byId[fx.D].status, byId[fx.D].allow_contact, byId[fx.D].display_name, byId[fx.D].email], ['withdrawn', true, null, null]);
  assert.deepEqual([byId[fx.F].status, byId[fx.F].allow_contact, byId[fx.F].display_name, byId[fx.F].email], ['removed', true, null, null]);
  // A's account was deleted by an earlier test, so its row is gone and C (waiting, contact on) moved up to A's seat.
  assert.equal(byId[fx.A], undefined);
  assert.deepEqual([byId[fx.C].status, byId[fx.C].display_name, byId[fx.C].email], ['active', 'Học viên 3', 'learner.c.fictional@example.test']);
  const waiting = got.waitlist.find(m => m.member_id === fx.H);
  assert.deepEqual([waiting.allow_contact, waiting.email], [true, `${'h'.repeat(320)}@example.test`], 'a waiting member keeps the email');
  assert.deepEqual([byId[fx.B].display_name, byId[fx.B].email], [null, null], 'contact off stays hidden');
  const text = JSON.stringify(got);
  for (const leaver of ['learner.d.fictional', 'learner.f.fictional', 'Học viên 4']) assert.equal(text.includes(leaver), false, leaver);
  // The copy RPC keeps refusing leavers (it never relied on the member JSON).
  await clearAudit();
  await refused(() => copyMember(O, fx.D), 'PT409', 'member_not_live');
  await refused(() => copyMember(O, fx.F), 'PT409', 'member_not_live');
  assert.equal(await auditCount(), 0);
});
