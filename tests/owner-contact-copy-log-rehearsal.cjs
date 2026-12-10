// Replays the migration chain applied on mcy-staging (as tests/owner-contact-copy-rehearsal.cjs: through 20261203141401, the AI
// files, 20261208172747, 20261208172917 and 20261209015848_owner_contact_copy_audit.sql, applied on staging 9/12), unchanged,
// then the LOCAL DRAFT 20261210014845_owner_contact_copy_log_viewer.sql LAST, with fictional platform scaffolding and fictional
// people (example.test).
// Plan: plans/active/2026-12-09-contact-copy-log-viewer.md (R3 backend, board E0f approved by the Owner 10/12).
// LIMIT: ONE PGlite connection. It proves the role matrix, the keyset order and cursor continuity, the filters, the name rule,
// that the answer holds no email / feedback text / full account id, that the read writes nothing, the privileges and the drift
// guard. It supplements, and is not, live Supabase evidence.
// Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH); not in run-suite for that reason.
// Run: MCY_PGLITE_MODULE_PATH=<folder of @electric-sql/pglite> npm run test:owner-contact-copy-log-rehearsal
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
// Applied on mcy-staging 9/12; the candidate depends on all three.
const applied = ['20261208172747_early_access_programs.sql', '20261208172917_user_feedback.sql', '20261209015848_owner_contact_copy_audit.sql'];
const candidate = '20261210014845_owner_contact_copy_log_viewer.sql';
const fn = 'public.mcy_owner_contact_copy_log(uuid,integer,timestamptz,uuid,text,timestamptz,uuid)';

const id = n => `c1000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
// Owner, second owner, teacher, reviewer, learners A..D, unconfirmed, banned owner, ended owner role, unknown.
const O = id(1), O2 = id(2), T = id(3), R = id(4), A = id(5), B = id(6), C = id(7), D = id(8), U = id(9), X = id(10), E = id(11), Z = id(99);
const table = 'private.mcy_owner_contact_copies';
const roles = ['public', 'anon', 'authenticated', 'service_role'];

const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const refused = (fn_, code, message) => assert.rejects(fn_, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
let db, before0, after0;
const admin = async f => { await db.exec('reset role;'); try { return await f(); } finally { await db.exec('set role service_role;'); } };

// The Edge calls with the service role and the actor from the verified JWT.
const log = (actor, o = {}) => q(db, 'select public.mcy_owner_contact_copy_log($1::uuid,$2::int,$3::timestamptz,$4::uuid,$5,$6::timestamptz,$7::uuid) as v',
  [actor, o.limit ?? null, o.beforeAt ?? null, o.beforeId ?? null, o.source ?? null, o.since ?? null, o.owner ?? null]);
const snapshotAudit = () => admin(() => db.query(`select * from ${table} order by created_at, id`).then(r => JSON.stringify(r.rows)));
const ago = (minutes) => new Date(Date.now() - minutes * 60e3).toISOString();
const hours = h => new Date(Date.now() + h * 3600e3).toISOString();

const aclSnapshot = () => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '') || '|' || md5(pg_get_functiondef(p.oid))
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.prokind = 'f'
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
  union all select 'trg:' || tgrelid::regclass::text || '.' || tgname, md5(pg_get_triggerdef(oid)) from pg_trigger where not tgisinternal
) s`);
const isNew = k => /^fn:public\.mcy_owner_contact_copy_log\(/.test(k);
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
  await d.exec('alter table auth.users add column if not exists is_anonymous boolean not null default false;');
  return d;
}

const fx = {};
before(async () => {
  db = await chainDb();
  for (const f of applied) await db.exec(read(f));
  before0 = await aclSnapshot();
  await db.exec(read(candidate));
  after0 = await aclSnapshot();
  const people = [[O, 'owner'], [O2, 'owner.two'], [T, 'teacher'], [R, 'reviewer'], [A, 'learner.a'], [B, 'learner.b'], [C, 'learner.c'],
    [D, 'learner.d'], [E, 'ended']];
  for (const [u, n] of people) await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())`, [u, `${n}.fictional@example.test`]);
  await db.query(`insert into auth.users(id,email) values($1,'unconfirmed.fictional@example.test')`, [U]);
  await db.query(`insert into auth.users(id,email,email_confirmed_at,banned_until) values($1,'banned.fictional@example.test',now(),now()+interval '30 days')`, [X]);
  for (const u of [O, O2, X]) await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture')`, [u]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'teacher','global','Fictional fixture'),($2,'content_reviewer','global','Fictional fixture')`, [T, R]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason,starts_at,ends_at) values($1,'owner','global','Fictional fixture',now()-interval '3 days',now()-interval '1 day')`, [E]);
  await db.query(`insert into public.teachers(user_id, public_name, active) values($1,'Fictional teacher',true)`, [T]);
  // D's display name carries an "@": it must never be shown.
  for (const [u, name] of [[A, 'Học viên Một'], [B, 'Học viên Hai'], [C, 'Học viên Ba'], [D, 'd@example.test']]) {
    await db.query(`insert into public.profiles(user_id, display_name) values($1,$2)`, [u, name]);
  }
  await db.exec('set role service_role;');

  const make = async (key, title) => q(db, 'select public.mcy_program_create($1::uuid,$2,$3,$4,$5::int,$6::timestamptz,$7::timestamptz,$8,$9) as v',
    [O, key, title, 'chut_assistant', 2, hours(-1), hours(24 * 30), 'open', 'dts-1']).then(p => p.id);
  fx.program = await make('wave-log', 'Trợ lý Chút · đợt thử');
  const join = (u, program, contact) => q(db, 'select public.mcy_program_join($1::uuid,$2::uuid,$3,$4::boolean,$5::uuid) as v', [u, program, 'dts-1', contact, randomUUID()]);
  await join(A, fx.program, true); await join(B, fx.program, true); await join(C, fx.program, true); await join(D, fx.program, true);
  const memberId = (u, p) => admin(() => q(db, 'select id as v from private.mcy_program_members where program_id = $1 and user_id = $2', [p, u]));
  for (const [k, u] of [['A', A], ['B', B], ['C', C], ['D', D]]) fx[k] = await memberId(u, fx.program);
  fx.goneId = randomUUID(); fx.goneMember = randomUUID();

  const submit = (actor, kind, body) => q(db, 'select public.mcy_feedback_submit($1::uuid,$2::uuid,$3,$4,$5::boolean,$6,$7,$8,$9::boolean,$10) as v',
    [actor, randomUUID(), kind, body, false, null, null, null, true, null]).then(r => r.id);
  fx.fbA = await submit(A, 'bug', 'Văn bản góp ý bí mật số một');
  fx.fbB = await submit(B, 'idea', 'Văn bản góp ý bí mật số hai');

  // Real copies through the applied RPCs (one audit row each), then rows with fixed times written as the fixture admin.
  await q(db, 'select public.mcy_owner_copy_member_contact($1::uuid,$2::uuid) as v', [O, fx.A]);
  await q(db, 'select public.mcy_owner_copy_feedback_contact($1::uuid,$2::uuid) as v', [O, fx.fbA]);
  await admin(async () => {
    await db.exec("begin; select set_config('mcy.contact_copy_purge', 'on', true);");
    await db.exec(`delete from ${table}; commit;`);
    const ins = (owner, source, at, o) => db.query(`insert into ${table}(id, owner_id, source, program_id, member_id, feedback_id, subject_user_id, created_at)
      values ($1,$2,$3,$4,$5,$6,$7,$8)`, [o.id ?? randomUUID(), owner, source, o.program ?? null, o.member ?? null, o.feedback ?? null, o.subject ?? null, at]);
    const tie = ago(90);
    fx.rows = [
      // [owner, source, minutes ago, refs]
      [O, 'program_member', 10, { program: fx.program, member: fx.A, subject: A }],
      [O, 'feedback', 20, { feedback: fx.fbA, subject: A }],
      [O2, 'program_member', 30, { program: fx.program, member: fx.B, subject: B }],
      [O, 'program_member', 40, { program: fx.program, member: fx.C, subject: C }],
      [O, 'program_member', 50, { program: fx.program, member: fx.D, subject: D }],
      // A programme that no longer exists (its members cascaded with it; the audit keeps the ids).
      [O, 'program_member', 60, { program: fx.goneId, member: fx.goneMember, subject: A }],
      [O, 'feedback', 90, { feedback: fx.fbB, subject: B, id: id(902) }],
      [O2, 'feedback', 90, { feedback: fx.fbB, subject: B, id: id(901) }],
      [O, 'program_member', 90, { program: fx.program, member: fx.A, subject: A, id: id(903) }],
      [O, 'program_member', 60 * 24 * 10, { program: fx.program, member: fx.A, subject: A }],
      [O, 'feedback', 60 * 24 * 45, { feedback: randomUUID(), subject: B }],
      // Past the 12-month retention, not yet purged: never shown.
      [O, 'program_member', 60 * 24 * 400, { program: fx.program, member: fx.A, subject: A }],
    ];
    for (const [i, [owner, source, minutes, refs]] of fx.rows.entries()) {
      refs.id = refs.id ?? id(800 + i);
      await ins(owner, source, minutes === 90 ? tie : ago(minutes), refs);
    }
  });
});
after(async () => { await db?.close(); });

test('catalog: one stable service-only definer RPC; nothing else changed', async () => {
  assert.deepEqual(strip(after0), strip(before0), 'existing tables, functions (body md5), policies and triggers are unchanged');
  assert.deepEqual(Object.keys(after0).filter(isNew), [`fn:public.mcy_owner_contact_copy_log(p_actor uuid, p_limit integer, p_before_at timestamp with time zone, p_before_id uuid, p_source text, p_since timestamp with time zone, p_owner uuid)`]);
  await admin(async () => {
    const owner = await q(db, 'select current_user::text as v');
    const meta = await one(db, `select p.prosecdef, p.proconfig, p.provolatile, pg_get_userbyid(p.proowner) as owner from pg_proc p where p.oid = $1::regprocedure`, [fn]);
    assert.deepEqual([meta.prosecdef, meta.proconfig, meta.provolatile, meta.owner], [true, ['search_path=""'], 's', owner]);
    for (const role of roles) {
      const can = role === 'public'
        ? await q(db, "select coalesce(proacl::text, '') ~ '(^|[{,])=X' as v from pg_proc where oid = $1::regprocedure", [fn])
        : await q(db, "select has_function_privilege($1, $2, 'EXECUTE') as v", [role, fn]);
      assert.equal(can, role === 'service_role', `${role} EXECUTE`);
    }
    const def = await q(db, 'select pg_get_functiondef($1::regprocedure) as v', [fn]);
    assert.doesNotMatch(def, /\b(from|join)\s+(?!private\.|auth\.|public\.|pg_catalog\.|p_|\(|lateral \(select pg_catalog\.)[a-z_]+\b/i, 'every table is schema-qualified');
    assert.doesNotMatch(def, /\b(insert|update|delete|truncate)\b\s/i, 'no write statement');
    assert.doesNotMatch(def, /\bemail\b|contact_email|\bbody\b|set_config/i, 'reads no email, no feedback text, no purge marker');
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role};`);
      await refused(() => log(O), '42501');
      await db.exec('reset role;');
    }
    // The table itself stays closed to the service role.
    assert.equal(await q(db, `select has_table_privilege('service_role', $1, 'SELECT') as v`, [table]), false);
  });
});

test('guard: refused without the audit migration, on a drifted Owner helper, and on a second run', async () => {
  const bare = await chainDb();
  try {
    await bare.exec(read(applied[0])); await bare.exec(read(applied[1]));
    await assert.rejects(bare.exec(read(candidate)), e => e.code === '55000' && /prerequisites missing/.test(e.message));
    await bare.exec(read(applied[2]));
    const original = await q(bare, `select pg_get_functiondef('private.mcy_live_require_owner(uuid)'::regprocedure) as v`);
    const drifted = original.replace(/\nend;?\s*\$([a-z_]*)\$\s*$/i, m => m.replace(/\nend/i, '\n  -- drifted\nend'));
    assert.notEqual(drifted, original);
    await bare.exec(drifted);
    await assert.rejects(bare.exec(read(candidate)), e => e.code === '55000' && /drift in private\.mcy_live_require_owner/.test(e.message));
    await bare.exec(original);
    await bare.exec(read(candidate));
    await assert.rejects(bare.exec(read(candidate)), e => e.code === '55000' && /already exists/.test(e.message));
  } finally { await bare.close(); }
});

test('roles: only a live Owner; teacher, reviewer, learner, unconfirmed, banned, ended role, unknown and null are refused', async () => {
  for (const actor of [T, R, A, U, X, E, Z, null]) await refused(() => log(actor), '42501');
  // The actor check comes before input validation: a refused caller learns nothing about the input rules.
  await refused(() => log(A, { limit: 0 }), '42501');
  const page = await log(O2);
  assert.ok(Array.isArray(page.items), 'a second live Owner may read');
});

test('input: bad limit, source, window, half cursor or another owner are 22023 invalid_request', async () => {
  const bad = [{ limit: 0 }, { limit: 101 }, { source: 'program' }, { source: '' }, { since: hours(-24 * 400) },
    { beforeAt: ago(1) }, { beforeId: randomUUID() }, { owner: O2 }, { owner: Z }];
  for (const o of bad) await refused(() => log(O, o), '22023', 'invalid_request');
  assert.equal((await log(O, { limit: 1 })).items.length, 1);
  assert.equal((await log(O, { limit: 100 })).items.length, 11);
  assert.equal((await log(O, { owner: O })).items.every(i => i.by_me), true);
});

test('order and cursor: newest first, (created_at, id) desc, every row exactly once across pages, no row past 12 months', async () => {
  const all = (await log(O)).items;
  assert.equal(all.length, 11, 'the 400-day row is skipped');
  for (let i = 1; i < all.length; i += 1) {
    const [a, b] = [all[i - 1], all[i]];
    assert.ok(a.created_at > b.created_at || (a.created_at === b.created_at && a.id > b.id), `order at ${i}`);
  }
  // Three rows share one timestamp: the id breaks the tie.
  const tied = all.filter(i => [id(901), id(902), id(903)].includes(i.id)).map(i => i.id);
  assert.deepEqual(tied, [id(903), id(902), id(901)]);
  for (const size of [1, 2, 3, 4, 5]) {
    const seen = [];
    let cursor = null, pages = 0;
    do {
      const page = await log(O, { limit: size, beforeAt: cursor?.before_at, beforeId: cursor?.before_id });
      assert.ok(page.items.length <= size);
      seen.push(...page.items.map(i => i.id));
      cursor = page.next;
      if (cursor) assert.deepEqual(cursor, { before_at: page.items[page.items.length - 1].created_at, before_id: page.items[page.items.length - 1].id });
      pages += 1;
    } while (cursor && pages < 50);
    assert.deepEqual(seen, all.map(i => i.id), `page size ${size}: no duplicate, no gap`);
  }
  const last = await log(O, { limit: 11 });
  assert.equal(last.next, null, 'an exact last page has no cursor');
});

test('filters and counters: source, window, only me; totals ignore the source filter; mine_24h and other_copiers', async () => {
  const fb = (await log(O, { source: 'feedback' })).items;
  assert.deepEqual([fb.length, fb.every(i => i.source === 'feedback')], [4, true]);
  const week = await log(O, { since: hours(-24 * 7) });
  assert.equal(week.items.length, 9);
  assert.deepEqual(week.totals, { program_member: 6, feedback: 3 });
  const weekFb = await log(O, { since: hours(-24 * 7), source: 'feedback' });
  assert.deepEqual(weekFb.totals, { program_member: 6, feedback: 3 }, 'totals are per source in the window');
  const mine = await log(O, { owner: O });
  assert.equal(mine.items.length, 9);
  assert.deepEqual(mine.totals, { program_member: 6, feedback: 3 });
  const page = await log(O);
  assert.equal(page.mine_24h, 7, 'the actor copied 7 times in the last 24 hours');
  assert.equal(page.per_day, 200);
  assert.equal(page.other_copiers, true);
  assert.equal((await log(O2)).mine_24h, 2);
  assert.deepEqual(Object.keys(page).sort(), ['items', 'mine_24h', 'next', 'other_copiers', 'per_day', 'since', 'totals']);
  assert.ok(Date.parse(page.since) < Date.now() - 360 * 24 * 3600e3, 'default window is 12 months');
});

test('rows: name only for a live member who allows contact; codes otherwise; other Owner; gone programme', async () => {
  const items = (await log(O)).items;
  const get = (list, n) => list.find(i => i.id === id(n));
  const a = get(items, 800);
  assert.deepEqual(Object.keys(a).sort(), ['by_me', 'created_at', 'feedback_id', 'feedback_kind', 'id', 'owner_code', 'owner_deleted', 'program_id',
    'program_title', 'source', 'subject_code', 'subject_contact_off', 'subject_name', 'target_gone']);
  assert.deepEqual([a.subject_name, a.subject_code, a.subject_contact_off, a.by_me, a.owner_code, a.owner_deleted, a.program_title, a.target_gone],
    ['Học viên Một', A.slice(0, 8), false, true, null, false, 'Trợ lý Chút · đợt thử', false]);
  const b = get(items, 802);
  assert.deepEqual([b.by_me, b.owner_code, b.subject_name], [false, O2.slice(0, 8), 'Học viên Hai'], 'copied by the other Owner');
  assert.equal(get(items, 804).subject_name, null, 'a display name with "@" is never shown');
  // C (waiting) switches contact off: code only, with the contact-off note; then C leaves: code only, no note.
  assert.equal(get(items, 803).subject_name, 'Học viên Ba');
  await q(db, 'select public.mcy_program_set_contact($1::uuid,$2::uuid,$3::boolean) as v', [C, fx.program, false]);
  let c = get((await log(O)).items, 803);
  assert.deepEqual([c.subject_name, c.subject_code, c.subject_contact_off], [null, C.slice(0, 8), true]);
  await q(db, 'select public.mcy_program_set_contact($1::uuid,$2::uuid,$3::boolean) as v', [C, fx.program, true]);
  await q(db, 'select public.mcy_program_leave($1::uuid,$2::uuid,$3) as v', [C, fx.program, 'waitlist']);
  c = get((await log(O)).items, 803);
  assert.deepEqual([c.subject_name, c.subject_code, c.subject_contact_off], [null, C.slice(0, 8), false], 'a member who left shows the code only');
  // Feedback rows: kind and code, never a name.
  const fbA = get(items, 801);
  assert.deepEqual([fbA.feedback_kind, fbA.subject_name, fbA.target_gone, fbA.program_id, fbA.program_title], ['bug', null, false, null, null]);
  const lost = get(items, 810);
  assert.deepEqual([lost.feedback_kind, lost.target_gone], [null, true], 'a feedback that no longer exists');
  // The programme is gone: no title, target gone, no name; the row stays.
  const goneRow = get((await log(O)).items, 805);
  assert.deepEqual([goneRow.program_title, goneRow.target_gone, goneRow.subject_name], [null, true, null]);
});

test('free text the database accepts never blanks the page: Unicode edge spaces, emoji names and a 120-emoji title', async () => {
  const { readContactLogPage } = await import('../supabase/functions/_shared/ownerContactCopyLogContract.ts');
  const ch = (...cps) => String.fromCodePoint(...cps);
  const [NBSP, EM, NNBSP, IDEO] = [ch(0xa0), ch(0x2003), ch(0x202f), ch(0x3000)];
  const lotus = ch(0x1f9d8);
  const setName = name => admin(() => db.query('update public.profiles set display_name = $1 where user_id = $2', [name, A]));
  const row800 = async () => {
    const page = await log(O);
    const read = readContactLogPage(page);
    assert.ok(read, 'the reader accepts the page the database emits');
    return [page.items.find(i => i.id === id(800)).subject_name, read.items.find(i => i.id === id(800)).subject_name];
  };
  const cases = [
    [`Hoa${NBSP}`, 'Hoa'], [`${IDEO}Hoa`, 'Hoa'], [`Hoa${EM}`, 'Hoa'], [`${NNBSP}Hoa${NNBSP}`, 'Hoa'], [` ${NBSP}Hoa ${IDEO}`, 'Hoa'],
    [`Ho${NBSP}a`, `Ho${NBSP}a`], [lotus.repeat(41), lotus.repeat(41)], [lotus.repeat(80), lotus.repeat(80)],
    [lotus.repeat(81), null], [`${NBSP}${IDEO}`, null], ['', null], [`Hoa${ch(0x200b)}`, null],
  ];
  try {
    for (const [stored, shown] of cases) {
      await setName(stored);
      const [fromDb, fromReader] = await row800();
      assert.equal(fromDb, shown, `database name for ${JSON.stringify(stored)}`);
      assert.equal(fromReader, shown, `reader name for ${JSON.stringify(stored)}`);
    }
    // A programme title at the database limit (120 code points, 240 UTF-16 units), and one with an edge NBSP (btrim keeps it).
    for (const title of [lotus.repeat(120), `${NBSP}Trợ lý`]) {
      await admin(() => db.query('update private.mcy_programs set title = $1 where id = $2', [title, fx.program]));
      const page = await log(O);
      const read = readContactLogPage(page);
      assert.ok(read, `the reader accepts the title ${JSON.stringify(title.slice(0, 6))}`);
      assert.equal(read.items.find(i => i.id === id(800)).program_title, title);
    }
  } finally {
    await setName('Học viên Một');
    await admin(() => db.query('update private.mcy_programs set title = $1 where id = $2', ['Trợ lý Chút · đợt thử', fx.program]));
  }
});

test('privacy: the answer never holds an email, an "@", feedback text or a full account id', async () => {
  const pages = [await log(O), await log(O2), await log(O, { source: 'feedback' }), await log(O, { owner: O })];
  const text = JSON.stringify(pages);
  assert.doesNotMatch(text, /@/);
  assert.doesNotMatch(text, /"email"|contact_email/);
  assert.doesNotMatch(text, /bí mật/, 'no feedback body');
  for (const u of [O, O2, A, B, C, D]) assert.ok(!text.includes(u), `no full account id ${u}`);
});

test('read-only: reading writes, purges and logs nothing; account deletion shows as deleted ids', async () => {
  const beforeRead = await snapshotAudit();
  for (let i = 0; i < 3; i += 1) await log(O, { limit: 2 });
  assert.equal(await snapshotAudit(), beforeRead, 'the audit is byte-identical after reads (the 400-day row is not purged)');
  assert.equal(await admin(() => q(db, `select count(*)::int as v from ${table} where created_at < now() - interval '12 months'`)), 1);
  // Deleting the learner and the second Owner clears their ids in the audit (applied FK, set null).
  await admin(async () => {
    await db.query('delete from private.role_assignments where user_id = $1', [O2]).catch(() => undefined);
    await db.query('delete from auth.users where id = any($1::uuid[])', [[B, O2]]);
  });
  const items = (await log(O)).items;
  const fromO2 = items.filter(i => i.owner_deleted);
  assert.equal(fromO2.length, 2);
  assert.ok(fromO2.every(i => i.owner_code === null && i.by_me === false));
  // Rows of a deleted Owner do not count as another copier: the "Người chép" group stays hidden with one Owner left.
  assert.equal((await log(O)).other_copiers, false);
  const bRows = items.filter(i => i.feedback_id === fx.fbB || (i.source === 'program_member' && i.owner_deleted));
  assert.ok(bRows.length >= 2 && bRows.every(i => i.subject_code === null && i.subject_name === null), 'learner B shows as a deleted account');
  assert.ok(bRows.filter(i => i.source === 'feedback').every(i => i.target_gone), 'B’s feedback cascaded with the account');
});
