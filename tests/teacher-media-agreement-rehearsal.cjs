// Replays the base staging chain (tests/support/pglite-chain.cjs), the content migrations the teacher control plane sits on,
// 20261127031613_teacher_control_plane_rpcs.sql (which creates mcy_teacher_accept_own_invite, unchanged on staging since), and then
// the teacher media agreement draft migration 20261222024433_teacher_media_agreement.sql LAST, with fictional users
// (example.test addresses, fake hashes). Checks: what it adds and that it widens nothing; effective privileges (TRUNCATE and PUBLIC
// included); the stored text and its server-computed hash equal the shared contract; the activation switch OFF keeps the old
// behaviour and ON refuses a new activation without part A of the current version; every actor (invitee, teacher, Owner, learner,
// stranger, wrong address); agree / withdraw / withdraw A takes B / no-op / replay / stale version / text change; append-only rows
// and the account-deletion cascade; the Owner list; the audit carries role, scope and version only; the drift guard; the write
// guard mcy_teacher_agreement_require (OFF answers first and locks nothing; ON per subject: teacher self, Owner on a teacher's item
// or profile, MCY content, learner, former teacher); a former teacher reads and withdraws but cannot agree; the withdraw-A hook's
// inputs (teacher id, withdraw row id) inside the same transaction; the Owner's review queue the hook fills (one case per part-A
// withdrawal with visible lessons, enrolled live classes and pending proposals, nothing hidden; idempotent; failures swallowed and
// audited), the Owner's remove (LC3 hide path) / keep decisions with a mandatory reason, PT409 withdrawal_item_changed, request-id
// replay, the append-only decision log, re-agreement closing the case, and the teacher's own list without reasons.
// Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const crypto = require('node:crypto');
const path = require('node:path');
const { assert, read, one, denied, hex, PGlite, pgcrypto } = require('./support/pglite-chain.cjs');
const { lc3Db } = require('./support/lc3d-chain.cjs');

// The staging chain through LC3 (tests/support/lc3d-chain.cjs: live classes, proposals, the LC3 hide path), then the applied LC3d
// files and the Chút lesson pool, i.e. the state staging has before this draft. Built once, dumped, and loaded fresh per test.
const later = ['20261211190055_lc3d_owner_teacher_content_list.sql', '20261211190157_lc3d_transfer_reading_units_and_byline_flag.sql',
  '20261212122817_lc3d_content_list_leaver_id.sql', '20261213015031_content_list_labels_missing.sql', '20261214074758_chut_lesson_pool.sql'];
let chainDump;
const chain = () => chainDump ??= (async () => {
  const d = await lc3Db();
  for (const f of later) await d.exec(read(f));
  const dump = await d.dumpDataDir('none');
  await d.close();
  return dump;
})();
const candidate = '20261222024433_teacher_media_agreement.sql'; // applied to staging 22/12/2026
const V1 = 'teacher-media-0.1';
const PUBLIC_FNS = ['mcy_teacher_agreement_invite_notice', 'mcy_teacher_agreement_list', 'mcy_teacher_agreement_record', 'mcy_teacher_agreement_require',
  'mcy_teacher_agreement_status', 'mcy_teacher_agreement_withdrawal_decide', 'mcy_teacher_agreement_withdrawal_list',
  'mcy_teacher_agreement_withdrawal_mine', 'mcy_teacher_agreement_withdrawal_summary'];
const PRIVATE_FNS = ['mcy_teacher_agreement_actor', 'mcy_teacher_agreement_after_agree', 'mcy_teacher_agreement_after_withdraw_a',
  'mcy_teacher_agreement_blocks_activation', 'mcy_teacher_agreement_current_guard', 'mcy_teacher_agreement_is_owner',
  'mcy_teacher_agreement_is_teacher', 'mcy_teacher_agreement_no_truncate', 'mcy_teacher_agreement_required',
  'mcy_teacher_agreement_row_guard', 'mcy_teacher_agreement_state', 'mcy_teacher_agreement_version_guard',
  'mcy_teacher_agreement_withdrawal_case_status', 'mcy_teacher_agreement_withdrawal_guard', 'mcy_teacher_agreement_withdrawal_item'];
const TABLES = ['mcy_teacher_agreement_current', 'mcy_teacher_agreement_versions', 'mcy_teacher_agreement_withdrawal_cases',
  'mcy_teacher_agreement_withdrawal_decisions', 'mcy_teacher_agreement_withdrawal_items', 'mcy_teacher_agreements'];

const id = n => `6a000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const req = n => `6a000000-0000-4000-9000-${String(n).padStart(12, '0')}`;
const O = id(1), T = id(2), I = id(3), L = id(4), X = id(5), I2 = id(6);
const H = { O: hex('0'), T: hex('a'), I: hex('b'), L: hex('c'), X: hex('d'), I2: hex('e') };
const NAME = 'Fictional Teacher Mai';

let contract;
const loadContract = async () => contract ??= await import(require('node:url').pathToFileURL(
  path.join(__dirname, '../supabase/functions/_shared/teacherMediaAgreementContract.ts')).href);

const aclSnapshot = db => one(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth')
      and c.relkind in ('r', 'p', 'v', 'm', 'S') and c.relname not like 'mcy_teacher_agreement%'
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
    coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '') || '|' || pg_get_userbyid(p.proowner)
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname not like 'mcy_teacher_agreement%'
  union all select 'schema:' || nspname, coalesce(nspacl::text, '') from pg_namespace where nspname in ('public', 'private', 'auth', 'storage')
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
) s`).then(r => r.v);

// Supabase grants new functions and tables to the API roles by default (lc3Db sets that for public and private); the candidate must
// revoke them itself.
const base = async () => new PGlite({ extensions: { pgcrypto }, loadDataDir: await chain() });

async function fixture() {
  const db = await base();
  const before = await aclSnapshot(db);
  const acceptBefore = (await one(db, `select md5(pg_get_functiondef('public.mcy_teacher_accept_own_invite(uuid,text,text)'::regprocedure)) v`)).v;
  await db.exec(read(candidate));
  const after = await aclSnapshot(db);
  for (const [u, label, confirmed] of [[O, 'owner'], [T, 'teacher'], [I, 'invitee'], [L, 'learner'], [X, 'stranger'], [I2, 'invitee2']]) {
    await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,$3)', [u, `fictional-${label}@example.test`, confirmed === false ? null : new Date()]);
  }
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture'),($2,'teacher','global','Fictional fixture')`, [O, T]);
  await db.query(`insert into public.teachers(user_id,public_name,active) values($1,$2,true)`, [T, NAME]);
  for (const u of [T, I, L, X, I2]) await db.query('insert into public.profiles(user_id,display_name) values($1,$2) on conflict (user_id) do update set display_name=excluded.display_name', [u, NAME]);
  return { db, before, after, acceptBefore };
}

const svc = async (db, sql, args = []) => { await db.exec('set role service_role;'); try { return (await db.query(sql, args)).rows[0].v; } finally { await db.exec('reset role;'); } };
// The text hash the screen of this build showed (the shared contract's constant); the version 0.1 text hash.
const TEXT_HASH = 'b6b1331f07432234cc115fbfeb38d93149b55288f6f0ad5ee4600d4111cc02d7';
const record = (db, actor, hash, event, a, b, source = 'personal', request = crypto.randomUUID(), version = V1, textHash = TEXT_HASH) =>
  svc(db, 'select public.mcy_teacher_agreement_record($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9::uuid) as v', [actor, hash, event, version, textHash, a, b, source, request]);
const notice = (db, actor) => svc(db, 'select public.mcy_teacher_agreement_invite_notice($1::uuid) as v', [actor]);
const status = (db, actor, hash = null) => svc(db, 'select public.mcy_teacher_agreement_status($1::uuid,$2) as v', [actor, hash]);
const list = (db, actor) => svc(db, 'select public.mcy_teacher_agreement_list($1::uuid) as v', [actor]);
const accept = (db, actor, hash) => svc(db, 'select public.mcy_teacher_accept_own_invite($1::uuid,$2,$3) as v', [actor, hash, NAME]);
const sendInvite = async (db, hash, key) => {
  const r = await svc(db, 'select public.mcy_teacher_prepare_invite($1::uuid,$2,$3,$4::uuid,$5,$6,$7::int) as v', [O, hash, H.O, key, 'teacher', 'global', 72]);
  assert.equal(await svc(db, 'select public.mcy_teacher_invite_mark_delivered($1::uuid,$2::uuid) as v', [O, r.invite_id]), true);
  return r.invite_id;
};
const guard = (db, actor, subject = null, item = null) => svc(db, 'select public.mcy_teacher_agreement_require($1::uuid,$2::uuid,$3) as v', [actor, subject, item]);
const flag = (db, on) => db.query(`update private.feature_flags set enabled=$1 where flag_key='teacher_media_agreement_required'`, [on]);
const rows = (db, user) => db.query('select event_kind, part_a, part_b, version_id, text_hash, current_version_id, source from private.mcy_teacher_agreements where user_id=$1 order by seq', [user]).then(r => r.rows);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message));

test('the candidate adds three private tables and service-only RPCs, and widens nothing else', async () => {
  const { db, before, after, acceptBefore } = await fixture();
  try {
    const changed = Object.keys(after).filter(k => after[k] !== before[k]);
    assert.deepEqual(changed, [], 'no existing ACL, RLS, policy, owner or function setting changed');
    const acceptAfter = (await one(db, `select md5(pg_get_functiondef('public.mcy_teacher_accept_own_invite(uuid,text,text)'::regprocedure)) v`)).v;
    assert.notEqual(acceptAfter, acceptBefore, 'the activation function body was patched');
    const tables = (await db.query(`select c.relname as name, c.relrowsecurity as rls, coalesce(c.relacl::text,'') as acl,
      (select count(*) from pg_policies p where p.schemaname='private' and p.tablename=c.relname)::int as policies
      from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='private' and c.relname like 'mcy_teacher_agreement%' and c.relkind='r' order by 1`)).rows;
    assert.deepEqual(tables.map(t => t.name), TABLES);
    for (const t of tables) {
      assert.deepEqual([t.rls, t.policies], [true, 0], t.name);
      assert.equal(/(^|[{,])=[a-zA-Z]+\//.test(t.acl), false, `${t.name}: PUBLIC holds no privilege`);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        for (const priv of ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) {
          assert.equal((await one(db, 'select has_table_privilege($1,$2,$3) v', [role, `private.${t.name}`, priv])).v, false, `${role} ${priv} ${t.name}`);
        }
      }
    }
    for (const role of ['anon', 'authenticated', 'service_role']) {
      for (const seq of ['private.mcy_teacher_agreements_seq_seq', 'private.mcy_teacher_agreement_withdrawal_decisions_seq_seq']) {
        for (const priv of ['USAGE', 'SELECT', 'UPDATE']) {
          assert.equal((await one(db, `select has_sequence_privilege($1,$2,$3) v`, [role, seq, priv])).v, false, `${role} ${priv} ${seq}`);
        }
      }
    }
    const fns = (await db.query(`select n.nspname as schema, p.proname as name, p.prosecdef as definer, array_to_string(p.proconfig, ',') as config,
      coalesce(p.proacl::text,'') as acl, has_function_privilege('anon', p.oid, 'execute') as anon,
      has_function_privilege('authenticated', p.oid, 'execute') as auth, has_function_privilege('service_role', p.oid, 'execute') as service
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') and p.proname like 'mcy_teacher_agreement%' order by 2`)).rows;
    assert.deepEqual(fns.filter(f => f.schema === 'public').map(f => f.name), PUBLIC_FNS);
    assert.deepEqual(fns.filter(f => f.schema === 'private').map(f => f.name), PRIVATE_FNS);
    for (const f of fns) {
      assert.equal(f.config, 'search_path=""', `${f.name} empty search_path`);
      assert.equal(/(^|[{,])=X\//.test(f.acl), false, `${f.name}: PUBLIC has no EXECUTE`);
      if (f.schema === 'public') assert.deepEqual([f.definer, f.anon, f.auth, f.service], [true, false, false, true], f.name);
      else assert.deepEqual([f.definer, f.anon, f.auth, f.service], [false, false, false, false], f.name);
    }
    const acceptFn = await one(db, `select p.prosecdef as definer, array_to_string(p.proconfig, ',') as config, pg_get_userbyid(p.proowner) as owner,
      has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as auth,
      has_function_privilege('service_role', p.oid, 'execute') as service from pg_proc p where p.oid='public.mcy_teacher_accept_own_invite(uuid,text,text)'::regprocedure`);
    assert.deepEqual(acceptFn, { definer: true, config: 'search_path=""', owner: 'postgres', anon: false, auth: false, service: true });
    assert.deepEqual(await one(db, `select enabled, status from private.feature_flags where flag_key='teacher_media_agreement_required'`), { enabled: false, status: 'active' }, 'the switch ships OFF');

    // Client roles reach nothing directly.
    await db.exec(`set role authenticated; set request.jwt.claim.sub='${T}';`);
    try {
      await denied(() => db.query('select * from private.mcy_teacher_agreements'), '42501');
      await denied(() => db.query('truncate private.mcy_teacher_agreements'), '42501');
      await denied(() => db.query('select public.mcy_teacher_agreement_status($1::uuid,null)', [T]), '42501');
      await denied(() => db.query('select public.mcy_teacher_agreement_record($1::uuid,null,$2,$3,$4,true,false,$5,$6::uuid)', [T, 'agree', V1, TEXT_HASH, 'personal', req(1)]), '42501');
      await denied(() => db.query('select public.mcy_teacher_agreement_invite_notice($1::uuid)', [O]), '42501');
      await denied(() => db.query('select public.mcy_teacher_agreement_require($1::uuid,null,null)', [T]), '42501');
    } finally { await db.exec('reset role;'); }
    await db.exec('set role anon;');
    try { await denied(() => db.query('select public.mcy_teacher_agreement_list($1::uuid)', [O]), '42501'); } finally { await db.exec('reset role;'); }
    await db.exec('set role service_role;');
    try {
      await denied(() => db.query('select private.mcy_teacher_agreement_state($1::uuid)', [T]), '42501');
      await denied(() => db.query('insert into private.mcy_teacher_agreements(user_id,version_id,text_hash,current_version_id,part_a,part_b,event_kind,source,request_id) values($1,$2,$3,$2,true,false,$4,$5,$6)',
        [T, V1, hex('1'), 'agree', 'personal', req(2)]), '42501');
    } finally { await db.exec('reset role;'); }
  } finally { await db.close(); }
});

test('the stored text and its server-computed hash are exactly the shared contract', async () => {
  const c = await loadContract();
  const { db } = await fixture();
  try {
    const v = await one(db, `select body, text_hash from private.mcy_teacher_agreement_versions where version_id=$1`, [V1]);
    const canonical = c.teacherMediaAgreementCanonicalText();
    assert.equal(v.body, canonical);
    assert.equal(v.text_hash, crypto.createHash('sha256').update(canonical, 'utf8').digest('hex'));
    assert.equal(v.text_hash, c.TEACHER_MEDIA_AGREEMENT_TEXT_HASH);
    assert.equal(TEXT_HASH, c.TEACHER_MEDIA_AGREEMENT_TEXT_HASH, 'the rehearsal sends the build hash');
    assert.equal(c.TEACHER_MEDIA_AGREEMENT_VERSION, V1);
    assert.equal((await one(db, 'select version_id from private.mcy_teacher_agreement_current')).version_id, V1);
    // A version never changes, is never deleted, and its hash cannot be supplied by the writer.
    await denied(() => db.query(`update private.mcy_teacher_agreement_versions set body=body||'x' where version_id=$1`, [V1]), '42501');
    await denied(() => db.query(`delete from private.mcy_teacher_agreement_versions where version_id=$1`, [V1]), '42501');
    await denied(() => db.query('delete from private.mcy_teacher_agreement_current'), '42501');
    await denied(() => db.query('truncate private.mcy_teacher_agreement_versions cascade'), '42501');
    await db.query(`insert into private.mcy_teacher_agreement_versions(version_id,body,text_hash) values('teacher-media-0.2',$1,$2)`, [canonical + '\n- x', hex('1')]);
    assert.equal((await one(db, `select text_hash from private.mcy_teacher_agreement_versions where version_id='teacher-media-0.2'`)).text_hash,
      crypto.createHash('sha256').update(canonical + '\n- x', 'utf8').digest('hex'), 'the trigger replaced the supplied hash');
  } finally { await db.close(); }
});

test('switch OFF: activation is unchanged; switch ON: a new activation needs part A of the current version', async () => {
  const { db } = await fixture();
  try {
    // OFF: an invitee activates without any agreement (old behaviour).
    await sendInvite(db, H.I, req(10));
    assert.deepEqual(await accept(db, I, H.I), { status: 'active', role: 'teacher' });

    // ON: a second invitee is refused, the invitation stays open, nothing is activated.
    await flag(db, true);
    const inviteId = await sendInvite(db, H.I2, req(11));
    await refused(() => accept(db, I2, H.I2), 'PT409', 'teacher_media_agreement_required');
    assert.equal((await one(db, 'select accepted_at from private.workspace_invites where id=$1', [inviteId])).accepted_at, null);
    assert.equal((await one(db, `select count(*)::int c from private.role_assignments where user_id=$1`, [I2])).c, 0);
    assert.equal((await one(db, `select count(*)::int c from public.teachers where user_id=$1`, [I2])).c, 0);
    // Part B alone is not possible, and an invitee cannot use the personal page source.
    await refused(() => record(db, I2, H.I2, 'agree', false, true, 'first_screen'), '22023');
    await refused(() => record(db, I2, H.I2, 'agree', true, false, 'personal'), '22023');
    assert.equal((await status(db, I2, H.I2)).status, 'none');
    const agreed = await record(db, I2, H.I2, 'agree', true, false, 'first_screen', req(12));
    assert.equal(agreed.changed, true);
    assert.equal(agreed.agreement.status, 'agreed_a');
    assert.equal(agreed.agreement.required, true);
    assert.deepEqual(await accept(db, I2, H.I2), { status: 'active', role: 'teacher' });
    // The already-active answer is unchanged even after the teacher withdraws (step 4 handles active teachers in the UI).
    await record(db, I2, null, 'withdraw', true, true, 'personal');
    assert.deepEqual(await accept(db, I2, H.I2), { status: 'active', role: 'teacher' });
  } finally { await db.close(); }
});

test('actors: Owner, learner, stranger, wrong address, unconfirmed and expired invitations are refused', async () => {
  const { db } = await fixture();
  try {
    await sendInvite(db, H.I, req(20));
    for (const [actor, hash] of [[O, H.O], [O, H.I], [L, null], [L, H.L], [X, H.X], [X, H.I.replace(/b$/, 'c')], [null, H.I]]) {
      await refused(() => record(db, actor, hash, 'agree', true, false, 'first_screen'), actor === null ? '42501' : '42501');
      if (actor) await refused(() => status(db, actor, hash), '42501');
    }
    // The address hash must be the one the invitation was sent to; the invitee's own hash works.
    assert.equal((await status(db, I, H.I)).status, 'none');
    await refused(() => status(db, I, H.T), '42501');
    // An unconfirmed account holds nothing.
    await db.query('update auth.users set email_confirmed_at=null where id=$1', [I]);
    await refused(() => status(db, I, H.I), '42501');
    await db.query('update auth.users set email_confirmed_at=now() where id=$1', [I]);
    // An expired invitation holds nothing.
    await db.query(`update private.workspace_invites set expires_at=now()-interval '1 minute' where email_hash=$1`, [H.I]);
    await refused(() => record(db, I, H.I, 'agree', true, false, 'first_screen'), '42501');
    // Owner list: Owner only.
    await refused(() => list(db, T), '42501');
    await refused(() => list(db, L), '42501');
    // Bad input.
    for (const args of [['agree', true, false, 'other'], ['nope', true, false, 'personal'], ['withdraw', false, false, 'personal']]) {
      await refused(() => record(db, T, null, args[0], args[1], args[2], args[3]), '22023');
    }
  } finally { await db.close(); }
});

test('teacher: agree, add B, refuse dropping B by agreeing, withdraw B, withdraw A takes B, no-ops, replay and re-agree', async () => {
  const { db } = await fixture();
  try {
    assert.deepEqual(await status(db, T), { status: 'none', part_a: false, part_b: false, agreed_version: null, current_version: V1,
      current_text_hash: (await loadContract()).TEACHER_MEDIA_AGREEMENT_TEXT_HASH, required: false, last_event_at: null });
    let r = await record(db, T, null, 'agree', true, false, 'first_screen', req(30));
    assert.deepEqual([r.changed, r.agreement.status, r.agreement.part_a, r.agreement.part_b], [true, 'agreed_a', true, false]);
    r = await record(db, T, null, 'agree', true, false, 'first_screen', req(30));
    assert.equal(r.changed, false, 'same request id: replay');
    r = await record(db, T, null, 'agree', true, false, 'personal', req(31));
    assert.equal(r.changed, false, 'same choice again: no row');
    r = await record(db, T, null, 'agree', true, true, 'personal', req(32));
    assert.deepEqual([r.changed, r.agreement.status], [true, 'agreed_a_b']);
    await refused(() => record(db, T, null, 'agree', true, false, 'personal'), 'PT409', 'agreement_withdraw_required');
    r = await record(db, T, null, 'withdraw', false, true, 'personal', req(33));
    assert.deepEqual([r.changed, r.agreement.status, r.agreement.part_b], [true, 'agreed_a', false]);
    r = await record(db, T, null, 'withdraw', false, true, 'personal');
    assert.equal(r.changed, false, 'B already withdrawn');
    await record(db, T, null, 'agree', true, true, 'personal');
    r = await record(db, T, null, 'withdraw', true, false, 'personal', req(34));
    assert.deepEqual([r.changed, r.agreement.status, r.agreement.part_a, r.agreement.part_b], [true, 'withdrawn_a', false, false]);
    r = await record(db, T, null, 'withdraw', true, true, 'personal');
    assert.equal(r.changed, false, 'A already withdrawn');
    r = await record(db, T, null, 'agree', true, false, 'personal');
    assert.equal(r.agreement.status, 'agreed_a');
    assert.deepEqual((await rows(db, T)).map(x => [x.event_kind, x.part_a, x.part_b]), [
      ['agree', true, false], ['agree', true, true], ['withdraw', false, true], ['agree', true, true], ['withdraw', true, true], ['agree', true, false]],
    'withdrawing A is stored as A and B withdrawn');
    // Audit: one event per row, role / scope / version only.
    const audits = (await db.query(`select action, metadata from private.audit_events where object_table='mcy_teacher_agreements' order by occurred_at, created_at`)).rows;
    assert.equal(audits.length, 6);
    for (const a of audits) {
      assert.match(a.action, /^teacher\.media_agreement\.(agree|withdraw)$/);
      assert.deepEqual(a.metadata, { role: 'teacher', scope_type: 'global', version: V1, current_version: V1 });
      assert.doesNotMatch(JSON.stringify(a), /example\.test|Fictional|Một chút/);
    }
  } finally { await db.close(); }
});

test('agree: another version is PT409 agreement_version_stale, another text hash PT409 agreement_text_changed; a new text makes needs_reagree and blocks activation', async () => {
  const { db } = await fixture();
  try {
    await refused(() => record(db, T, null, 'agree', true, false, 'personal', crypto.randomUUID(), 'teacher-media-0.9'), 'PT409', 'agreement_version_stale');
    // Same version id, another text (a build whose text drifted from the database): refused before any row is written.
    await refused(() => record(db, T, null, 'agree', true, false, 'personal', crypto.randomUUID(), V1, hex('9')), 'PT409', 'agreement_text_changed');
    for (const bad of [null, 'B6B1', 'x'.repeat(64)]) {
      await refused(() => record(db, T, null, 'agree', true, false, 'personal', crypto.randomUUID(), V1, bad), '22023');
    }
    assert.equal((await rows(db, T)).length, 0, 'nothing was written by a refused agreement');
    await record(db, T, null, 'agree', true, true, 'personal');
    await sendInvite(db, H.I, req(40));
    await record(db, I, H.I, 'agree', true, false, 'first_screen');
    const body = (await one(db, `select body from private.mcy_teacher_agreement_versions where version_id=$1`, [V1])).body;
    await db.query(`insert into private.mcy_teacher_agreement_versions(version_id,body,text_hash) values('teacher-media-0.2',$1,$2)`, [body + '\n- Fictional new term.', hex('0')]);
    await db.query(`update private.mcy_teacher_agreement_current set version_id='teacher-media-0.2', updated_at=now()`);
    const hash2 = (await one(db, `select text_hash from private.mcy_teacher_agreement_versions where version_id='teacher-media-0.2'`)).text_hash;
    const s = await status(db, T);
    assert.deepEqual([s.status, s.part_a, s.part_b, s.agreed_version, s.current_version], ['needs_reagree', true, true, V1, 'teacher-media-0.2']);
    await refused(() => record(db, T, null, 'agree', true, true, 'personal', crypto.randomUUID(), V1), 'PT409', 'agreement_version_stale');
    await refused(() => record(db, T, null, 'agree', true, true, 'personal', crypto.randomUUID(), 'teacher-media-0.2', TEXT_HASH), 'PT409', 'agreement_text_changed');
    await flag(db, true);
    await refused(() => accept(db, I, H.I), 'PT409', 'teacher_media_agreement_required');
    await record(db, I, H.I, 'agree', true, false, 'first_screen', crypto.randomUUID(), 'teacher-media-0.2', hash2);
    assert.deepEqual(await accept(db, I, H.I), { status: 'active', role: 'teacher' });
    // Re-agreeing to the new text with part A only is allowed (B of the old text does not carry over).
    const r = await record(db, T, null, 'agree', true, false, 'personal', crypto.randomUUID(), 'teacher-media-0.2', hash2);
    assert.deepEqual([r.changed, r.agreement.status, r.agreement.part_b], [true, 'agreed_a', false]);
    const row = (await rows(db, T)).at(-1);
    assert.deepEqual([row.version_id, row.text_hash, row.current_version_id], ['teacher-media-0.2', hash2, 'teacher-media-0.2'], 'server hash');
  } finally { await db.close(); }
});

test('withdraw never depends on the build text, and its row names what was agreed plus the version current at withdrawal', async () => {
  const { db } = await fixture();
  try {
    await record(db, T, null, 'agree', true, true, 'personal');
    const body = (await one(db, `select body from private.mcy_teacher_agreement_versions where version_id=$1`, [V1])).body;
    await db.query(`insert into private.mcy_teacher_agreement_versions(version_id,body,text_hash) values('teacher-media-0.2',$1,$2)`, [body + '\n- Fictional new term.', hex('0')]);
    await db.query(`update private.mcy_teacher_agreement_current set version_id='teacher-media-0.2', updated_at=now()`);
    // The screen still shows 0.1 (an old build) or sends no / a wrong hash: withdrawal works anyway.
    let r = await record(db, T, null, 'withdraw', false, true, 'personal', req(60), V1, null);
    assert.deepEqual([r.changed, r.agreement.status, r.agreement.part_a, r.agreement.part_b], [true, 'needs_reagree', true, false]);
    r = await record(db, T, null, 'withdraw', true, true, 'personal', req(61), 'teacher-media-0.9', hex('9'));
    assert.deepEqual([r.changed, r.agreement.status, r.agreement.part_a, r.agreement.part_b], [true, 'withdrawn_a', false, false]);
    const [agreed, withdrawB, withdrawA] = await rows(db, T);
    assert.deepEqual([agreed.event_kind, agreed.version_id, agreed.text_hash, agreed.current_version_id], ['agree', V1, TEXT_HASH, V1]);
    for (const w of [withdrawB, withdrawA]) {
      assert.deepEqual([w.event_kind, w.version_id, w.text_hash, w.current_version_id], ['withdraw', V1, TEXT_HASH, 'teacher-media-0.2'],
        'a withdrawal names the version and hash agreed to, and the current version separately');
    }
    const audits = (await db.query(`select action, metadata from private.audit_events where object_table='mcy_teacher_agreements' and action like '%withdraw' order by created_at`)).rows;
    assert.deepEqual(audits.map(a => a.metadata), [
      { role: 'teacher', scope_type: 'global', version: V1, current_version: 'teacher-media-0.2' },
      { role: 'teacher', scope_type: 'global', version: V1, current_version: 'teacher-media-0.2' }]);
    // An agree row can never claim a current version other than its own.
    await denied(() => db.query(`insert into private.mcy_teacher_agreements(user_id,version_id,text_hash,current_version_id,part_a,part_b,event_kind,source,request_id)
      values($1,$2,$3,'teacher-media-0.2',true,false,'agree','personal',$4)`, [T, V1, TEXT_HASH, req(62)]), '23514');
  } finally { await db.close(); }
});

test('lock order: record and activation of the same user take only that auth.users row, first; never an advisory lock', async () => {
  // PGlite is one backend with one connection, so two transactions cannot run at the same time here. This case therefore checks
  // (1) statically, in the installed function bodies, that the only per-user lock both writers take is the user's auth.users row and
  // that it is each one's FIRST lock (accept: FOR UPDATE, then the invitation row; record: FOR NO KEY UPDATE, then reads and
  // inserts only), that no advisory lock is left anywhere, and that the activation check answers before anything else when the
  // switch is OFF; (2) at run time, that neither call leaves an advisory lock in pg_locks; and (3) both interleavings in sequence
  // (withdraw then activate, activate then withdraw) end in success or a PT409 business refusal, never 40P01 or 40001. FOR UPDATE and
  // FOR NO KEY UPDATE conflict, so on real Postgres the second caller waits for the first to commit on that one row; with a single
  // lock acquired first by both, no wait-for cycle (deadlock) is possible. A real two-connection run stays a staging check.
  const { db } = await fixture();
  try {
    const def = async sig => (await one(db, `select pg_get_functiondef($1::regprocedure) d`, [sig])).d;
    const acceptDef = await def('public.mcy_teacher_accept_own_invite(uuid,text,text)');
    const rec = await def('public.mcy_teacher_agreement_record(uuid,text,text,text,text,boolean,boolean,text,uuid)');
    const blocks = await def('private.mcy_teacher_agreement_blocks_activation(uuid)');
    const lockPattern = /\bfor\s+(update|no\s+key\s+update|share|key\s+share)\b|pg_advisory|lock\s+table/gi;
    const locks = d => [...d.matchAll(lockPattern)].map(m => ({ at: m.index, text: m[0].toLowerCase().replace(/\s+/g, ' ') }));
    const acceptLocks = locks(acceptDef);
    assert.deepEqual(acceptLocks.map(l => l.text), ['for update', 'for update'], 'accept: auth.users row, then the invitation row');
    const acceptFirstTable = acceptDef.search(/\bfrom\s+(private|public|auth)\./);
    assert.equal(acceptDef.slice(acceptFirstTable, acceptLocks[0].at).trim().startsWith('from auth.users u where u.id = p_actor_id'), true,
      'accept: auth.users is the first row it touches and locks');
    assert.ok(acceptDef.indexOf('private.workspace_invites', acceptDef.indexOf('from auth.users')) > acceptLocks[0].at);
    assert.ok(acceptDef.indexOf('mcy_teacher_agreement_blocks_activation') > acceptLocks[1].at, 'the agreement check runs after both locks');
    const recLocks = locks(rec);
    assert.deepEqual(recLocks.map(l => l.text), ['for no key update'], 'record: one lock only');
    const firstTable = rec.search(/\bfrom\s+(private|public|auth)\./);
    assert.equal(rec.slice(firstTable, recLocks[0].at).trim().startsWith('from auth.users u where u.id = p_actor_id'), true, 'record: auth.users is the first row it touches');
    assert.ok(rec.indexOf('mcy_teacher_agreement_actor') > recLocks[0].at, 'record: identity is resolved after the lock');
    assert.deepEqual(locks(blocks), [], 'the activation check takes no lock of its own');
    const body = blocks.slice(blocks.indexOf('begin'));
    assert.match(body, /^begin\s+if not private\.mcy_teacher_agreement_required\(\) then return false; end if;/, 'switch OFF answers first');
    const helpers = (await db.query(`select p.proname, pg_get_functiondef(p.oid) d from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname in ('public','private') and p.proname like 'mcy_teacher_agreement%'`)).rows;
    // The Owner's removal decision is the one exception (it is not a per-user writer): to hide a lesson it takes the LC3 hide path's
    // locks in the order of public.mcy_teacher_content_hide (display config, then the content item), then the queue item row.
    const decide = helpers.find(h => h.proname === 'mcy_teacher_agreement_withdrawal_decide');
    assert.deepEqual(locks(decide.d).map(l => l.text), ['pg_advisory', 'pg_advisory', 'for update'], 'decide: config, item, queue row');
    assert.ok(decide.d.indexOf(`'mcy-display-config'`) < decide.d.indexOf(`'mcy-content-item:'`), 'decide: display config lock first');
    for (const h of helpers.filter(x => x !== decide)) assert.doesNotMatch(h.d, /pg_advisory/, `${h.proname}: no advisory lock`);
    assert.doesNotMatch(acceptDef, /pg_advisory/);
    for (const h of helpers.filter(x => !/record|list|invite_notice|withdrawal_decide/.test(x.proname))) {
      assert.deepEqual(locks(h.d).map(l => l.text), [], `${h.proname}: takes no row lock`);
    }

    // Run time: inside one transaction, neither writer holds an advisory lock.
    await sendInvite(db, H.I, req(70));
    await flag(db, true);
    await db.exec('begin; set local role service_role;');
    try {
      await db.query('select public.mcy_teacher_agreement_record($1::uuid,$2,$3,$4,$5,true,false,$6,$7::uuid)', [I, H.I, 'agree', V1, TEXT_HASH, 'first_screen', req(71)]);
      await db.query('select public.mcy_teacher_accept_own_invite($1::uuid,$2,$3)', [I, H.I, NAME]);
      await db.exec('reset role;');
      assert.equal((await one(db, `select count(*)::int c from pg_locks where locktype='advisory' and pid=pg_backend_pid()`)).c, 0);
    } finally { await db.exec('rollback;'); }

    // Both interleavings, in sequence: only success or PT409, never 40P01/40001.
    const outcome = fn => fn().then(() => 'ok', e => { assert.ok(!['40P01', '40001'].includes(e.code), `unexpected ${e.code}`); return `${e.code}:${e.message}`; });
    assert.equal(await outcome(() => accept(db, I, H.I)), 'PT409:teacher_media_agreement_required', 'flag ON, no part A');
    assert.equal(await outcome(() => record(db, I, H.I, 'agree', true, false, 'first_screen', req(72))), 'ok');
    assert.equal(await outcome(() => record(db, I, H.I, 'withdraw', true, true, 'first_screen', req(73))), 'ok');
    assert.equal(await outcome(() => accept(db, I, H.I)), 'PT409:teacher_media_agreement_required', 'withdrawn before activation');
    assert.equal(await outcome(() => record(db, I, H.I, 'agree', true, false, 'first_screen', req(74))), 'ok');
    assert.equal(await outcome(() => accept(db, I, H.I)), 'ok');
    assert.equal(await outcome(() => record(db, I, null, 'withdraw', true, true, 'personal', req(75))), 'ok', 'withdraw after activation');
  } finally { await db.close(); }
});

test('switch OFF: the activation check reads nothing but the switch; the invite email notice follows the switch, Owner only', async () => {
  const { db } = await fixture();
  try {
    assert.equal(await notice(db, O), false, 'OFF: no line in the invitation email');
    await flag(db, true);
    assert.equal(await notice(db, O), true, 'ON: the approved line is included');
    for (const actor of [T, L, X, I, null]) await refused(() => notice(db, actor), '42501');
    // OFF must not even need the agreement tables: with the current pointer unreadable, OFF still answers false and activation works.
    await flag(db, false);
    await sendInvite(db, H.I, req(80));
    await db.exec(`alter table private.mcy_teacher_agreement_current rename to mcy_teacher_agreement_current_hidden;`);
    try {
      assert.deepEqual(await accept(db, I, H.I), { status: 'active', role: 'teacher' });
    } finally { await db.exec(`alter table private.mcy_teacher_agreement_current_hidden rename to mcy_teacher_agreement_current;`); }
  } finally { await db.close(); }
});

test('rows are append-only; account deletion removes them; the Owner list carries ids, flags, versions and times only', async () => {
  const { db } = await fixture();
  try {
    await record(db, T, null, 'agree', true, true, 'personal');
    await sendInvite(db, H.I, req(50));
    await record(db, I, H.I, 'agree', true, false, 'first_screen');
    await denied(() => db.query('update private.mcy_teacher_agreements set part_b=false where user_id=$1', [T]), '42501');
    await denied(() => db.query('delete from private.mcy_teacher_agreements where user_id=$1', [T]), '42501');
    // The queue tables reference the agreement rows, so a plain TRUNCATE is refused by Postgres itself (0A000) and TRUNCATE ... CASCADE
    // reaches the append-only triggers (42501).
    await denied(() => db.query('truncate private.mcy_teacher_agreements'), '0A000');
    await denied(() => db.query('truncate private.mcy_teacher_agreements cascade'), '42501');
    const l = await list(db, O);
    assert.equal(l.current_version, V1);
    assert.equal(l.required, false);
    const byUser = Object.fromEntries(l.teachers.map(t => [t.user_id, t]));
    assert.deepEqual(Object.keys(byUser).sort(), [I, T].sort());
    assert.deepEqual([byUser[T].status, byUser[T].active], ['agreed_a_b', true]);
    assert.deepEqual([byUser[I].status, byUser[I].active], ['agreed_a', false]);
    for (const t of l.teachers) assert.deepEqual(Object.keys(t).sort(), ['active', 'agreed_version', 'last_event_at', 'part_a', 'part_b', 'status', 'user_id']);
    assert.doesNotMatch(JSON.stringify(l), /example\.test|Fictional|Một chút/);
    const c = await loadContract();
    assert.equal(c.isTeacherAgreementList(l), true, 'the shared contract accepts the database answer');
    assert.equal(c.isTeacherAgreementState(await status(db, T)), true);
    // Account deletion (auth.users cascade) removes the user's rows; nothing else may.
    await db.query('delete from auth.users where id=$1', [I]);
    assert.equal((await one(db, 'select count(*)::int c from private.mcy_teacher_agreements where user_id=$1', [I])).c, 0);
    assert.equal((await one(db, 'select count(*)::int c from private.mcy_teacher_agreements where user_id=$1', [T])).c, 1);
  } finally { await db.close(); }
});

test('the drift guard refuses an activation function that is not the expected one, and a second run', async () => {
  const db = await base();
  try {
    await db.exec(`do $$ declare d text := pg_get_functiondef('public.mcy_teacher_accept_own_invite(uuid,text,text)'::regprocedure);
      begin execute replace(d, 'set accepted_at = pg_catalog.now(), accepted_by', 'set accepted_at = pg_catalog.clock_timestamp(), accepted_by'); end $$;`);
    await assert.rejects(() => db.exec(read(candidate)), e => e.code === '55000' && /teacher_agreement_drift/.test(e.message));
    assert.equal((await one(db, `select to_regclass('private.mcy_teacher_agreements') as t`)).t, null, 'nothing was left behind');
  } finally { await db.close(); }
  const { db: db2 } = await fixture();
  try {
    await assert.rejects(() => db2.exec(read(candidate)), e => e.code === '55000');
  } finally { await db2.close(); }
});

// ---- Owner decisions 21/12 (plan section 15): the write guard, former teachers, the withdraw-A hook contract. ----

const item = (db, itemId, authorKind, authorId) => db.query(
  `insert into private.mcy_content_items(item_id,kind,author_kind,author_id,created_by) values($1,'video_lesson',$2,$3,$4)`,
  [itemId, authorKind, authorId, O]);
// The locks this backend holds inside the open transaction, minus its own transaction id and the pg_locks / catalog reads.
const heldLocks = db => db.query(`select locktype, mode, coalesce(relation::regclass::text, '') as rel from pg_locks
  where pid = pg_backend_pid() and locktype not in ('virtualxid', 'transactionid')
    and (relation is null or relation not in (select c.oid from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'pg_catalog'))
  order by 1, 2, 3`).then(r => r.rows);

test('write guard, switch OFF: the first statement answers off; it reads nothing else, validates nothing and locks no row', async () => {
  const { db } = await fixture();
  try {
    const def = (await one(db, `select pg_get_functiondef('public.mcy_teacher_agreement_require(uuid,uuid,text)'::regprocedure) d`)).d;
    assert.match(def.slice(def.indexOf('begin')), /^begin\s+if not private\.mcy_teacher_agreement_required\(\) then return 'off'; end if;/,
      'OFF is the first statement');
    assert.match(def, /SECURITY DEFINER/);
    assert.doesNotMatch(def, /\bfor\s+(update|no\s+key\s+update|share|key\s+share)\b|pg_advisory|lock\s+table/i, 'never a row, table or advisory lock');
    // OFF answers for every caller and every argument, even a null actor and a malformed item id, and even when the agreement and
    // content tables cannot be read: it needs nothing but the switch.
    for (const [actor, subject, itemId] of [[T, null, null], [O, T, null], [O, null, 'Not A Valid Id!'], [L, T, 'x'], [null, null, null]]) {
      assert.equal(await guard(db, actor, subject, itemId), 'off');
    }
    await db.exec(`alter table private.mcy_teacher_agreements rename to mcy_teacher_agreements_hidden;
      alter table private.mcy_content_items rename to mcy_content_items_hidden;`);
    try {
      assert.equal(await guard(db, T), 'off');
      assert.equal(await guard(db, O, null, 'any-item'), 'off');
    } finally {
      await db.exec(`alter table private.mcy_teacher_agreements_hidden rename to mcy_teacher_agreements;
        alter table private.mcy_content_items_hidden rename to mcy_content_items;`);
    }
    // Run time: inside one transaction the OFF answer leaves no row, tuple or advisory lock, and its only relation lock is the
    // AccessShareLock of reading the switch row.
    await db.exec('begin; set local role service_role;');
    try {
      assert.equal((await db.query(`select public.mcy_teacher_agreement_require($1::uuid,null,null) v`, [T])).rows[0].v, 'off');
      await db.exec('reset role;');
      const held = await heldLocks(db);
      assert.deepEqual(held.filter(l => l.locktype !== 'relation' || l.mode !== 'AccessShareLock'), [], 'no lock beyond reading');
      assert.deepEqual([...new Set(held.map(l => l.rel.replace(/_pkey$|_flag_key_key$/, '')))].filter(r => r !== 'pg_locks'), ['private.feature_flags'],
        'OFF reads the switch row only');
    } finally { await db.exec('rollback;'); }
    // A teacher write with the switch OFF is allowed whatever the agreement state (old behaviour).
    await record(db, T, null, 'agree', true, false, 'personal');
    await record(db, T, null, 'withdraw', true, true, 'personal');
    assert.equal(await guard(db, T), 'off');
  } finally { await db.close(); }
});

test('write guard, switch ON: the teacher concerned needs part A of the current version (self, Owner on a teacher item or profile)', async () => {
  const { db } = await fixture();
  try {
    await item(db, 'teacher-lesson-1', 'teacher', T);
    await item(db, 'mcy-lesson-1', 'mcy', null);
    await flag(db, true);
    // An active teacher writing their own content: refused until part A is held; the subject and item a teacher sends are ignored.
    await refused(() => guard(db, T), 'PT409', 'media_agreement_required');
    await refused(() => guard(db, T, O, 'mcy-lesson-1'), 'PT409', 'media_agreement_required');
    // The Owner publishing that teacher's lesson, or approving / publishing that teacher's profile or portrait: refused too.
    await refused(() => guard(db, O, null, 'teacher-lesson-1'), 'PT409', 'media_agreement_required');
    await refused(() => guard(db, O, T, null), 'PT409', 'media_agreement_required');
    // Nothing concerns a teacher: MCY content, an unknown item, the Owner's own write, a learner or a stranger (their own RPC decides).
    assert.equal(await guard(db, O, null, 'mcy-lesson-1'), 'not_applicable');
    assert.equal(await guard(db, O, null, 'no-such-item'), 'not_applicable');
    assert.equal(await guard(db, O), 'not_applicable');
    assert.equal(await guard(db, L, T, 'teacher-lesson-1'), 'not_applicable', 'a non-teacher cannot ask about a teacher');
    assert.equal(await guard(db, X), 'not_applicable');
    await refused(() => guard(db, O, null, 'Bad Id'), '22023', 'invalid_teacher_agreement');
    await refused(() => guard(db, null), '42501', 'teacher_agreement_access_required');
    // Part A agreed: allowed everywhere; part B is not needed; withdrawing B only keeps it allowed.
    await record(db, T, null, 'agree', true, true, 'personal');
    assert.equal(await guard(db, T), 'agreed');
    assert.equal(await guard(db, O, null, 'teacher-lesson-1'), 'agreed');
    assert.equal(await guard(db, O, T), 'agreed');
    await record(db, T, null, 'withdraw', false, true, 'personal');
    assert.equal(await guard(db, T), 'agreed', 'part B is optional');
    // Part A withdrawn: refused again on every path; reads and withdrawals keep working.
    await record(db, T, null, 'withdraw', true, true, 'personal');
    for (const args of [[T], [O, null, 'teacher-lesson-1'], [O, T]]) await refused(() => guard(db, ...args), 'PT409', 'media_agreement_required');
    assert.equal((await status(db, T)).status, 'withdrawn_a');
    // A new text: the old agreement is needs_reagree, which is refused until the teacher agrees to the new version.
    await record(db, T, null, 'agree', true, false, 'personal');
    const body = (await one(db, `select body from private.mcy_teacher_agreement_versions where version_id=$1`, [V1])).body;
    await db.query(`insert into private.mcy_teacher_agreement_versions(version_id,body,text_hash) values('teacher-media-0.2',$1,$2)`, [body + '\n- Fictional new term.', hex('0')]);
    await db.query(`update private.mcy_teacher_agreement_current set version_id='teacher-media-0.2', updated_at=now()`);
    await refused(() => guard(db, T), 'PT409', 'media_agreement_required');
    // The guard writes nothing: the events are the four agreement rows plus the removal queue's case (withdraw A) and its closing
    // (the re-agreement), all written by mcy_teacher_agreement_record.
    assert.deepEqual((await db.query(`select action, count(*)::int c from private.audit_events where action like 'teacher.media_agreement.%'
      group by action order by action`)).rows, [{ action: 'teacher.media_agreement.agree', c: 2 }, { action: 'teacher.media_agreement.withdraw', c: 2 },
      { action: 'teacher.media_agreement.withdrawal_case', c: 1 }, { action: 'teacher.media_agreement.withdrawal_case_reagreed', c: 1 }]);
    // A former teacher (role ended) is no longer a teacher for the guard: their own writes are refused by their own RPCs, not here.
    await db.query(`update private.role_assignments set status='revoked', revoked_at=now() where user_id=$1 and role='teacher'`, [T]);
    await db.query(`update public.teachers set active=false where user_id=$1`, [T]);
    assert.equal(await guard(db, T), 'not_applicable');
    await refused(() => guard(db, O, null, 'teacher-lesson-1'), 'PT409', 'media_agreement_required', 'the Owner still cannot publish their lesson');
    // Switch back OFF: everything answers off again.
    await flag(db, false);
    for (const args of [[T], [O, null, 'teacher-lesson-1'], [O, T]]) assert.equal(await guard(db, ...args), 'off');
  } finally { await db.close(); }
});

test('former teacher: reads and withdraws after the role ended, whatever the switch; cannot agree; a non-holder is refused', async () => {
  const { db } = await fixture();
  try {
    await record(db, T, null, 'agree', true, true, 'personal');
    await db.query(`update private.role_assignments set status='revoked', revoked_at=now() where user_id=$1 and role='teacher'`, [T]);
    await db.query(`update public.teachers set active=false where user_id=$1`, [T]);
    for (const on of [false, true]) {
      await flag(db, on);
      const s = await status(db, T);
      assert.deepEqual([s.status, s.part_a, s.part_b, s.required], ['agreed_a_b', true, true, on], `status, switch ${on ? 'ON' : 'OFF'}`);
    }
    // Agreeing again is a teacher's or an invitee's act, never a former teacher's; withdrawing is only from "Cá nhân".
    await refused(() => record(db, T, null, 'agree', true, true, 'personal'), '42501', 'teacher_agreement_access_required');
    await refused(() => record(db, T, null, 'withdraw', false, true, 'first_screen'), '22023');
    let r = await record(db, T, null, 'withdraw', false, true, 'personal', req(90));
    assert.deepEqual([r.changed, r.agreement.status], [true, 'agreed_a']);
    r = await record(db, T, null, 'withdraw', false, true, 'personal', req(90));
    assert.equal(r.changed, false, 'replay');
    await flag(db, false);
    r = await record(db, T, null, 'withdraw', true, true, 'personal', req(91));
    assert.deepEqual([r.changed, r.agreement.status, r.agreement.part_a, r.agreement.part_b], [true, 'withdrawn_a', false, false]);
    const audits = (await db.query(`select metadata from private.audit_events where object_table='mcy_teacher_agreements' and action like '%withdraw' order by created_at`)).rows;
    assert.deepEqual(audits.map(a => a.metadata.role), ['holder', 'holder']);
    // Status stays readable after everything is withdrawn (they still hold rows); it grants no other power.
    assert.equal((await status(db, T)).status, 'withdrawn_a');
    await refused(() => list(db, T), '42501');
    await refused(() => notice(db, T), '42501');
    // An invitee who agreed and whose invitation then expired is a holder too: may withdraw from "Cá nhân", not agree.
    await sendInvite(db, H.I, req(92));
    await record(db, I, H.I, 'agree', true, false, 'first_screen');
    await db.query(`update private.workspace_invites set expires_at=now()-interval '1 minute' where email_hash=$1`, [H.I]);
    await refused(() => record(db, I, H.I, 'agree', true, false, 'first_screen'), '42501');
    r = await record(db, I, H.I, 'withdraw', true, true, 'personal');
    assert.equal(r.agreement.status, 'withdrawn_a');
    // No row, no power: a learner, a stranger, the Owner and an unconfirmed holder are refused, switch ON or OFF.
    for (const on of [false, true]) {
      await flag(db, on);
      for (const actor of [L, X, O]) {
        await refused(() => status(db, actor), '42501', 'teacher_agreement_access_required');
        await refused(() => record(db, actor, null, 'withdraw', true, true, 'personal'), '42501', 'teacher_agreement_access_required');
      }
    }
    await db.query('update auth.users set email_confirmed_at=null where id=$1', [T]);
    await refused(() => status(db, T), '42501');
  } finally { await db.close(); }
});

test('the withdraw-A hook receives the teacher id and the withdraw row id inside the same transaction, for every holder', async () => {
  const { db } = await fixture();
  try {
    // Stand in for the later Owner-review migration: the hook records its inputs and whether the withdraw row is visible to it.
    await db.exec(`create table public.hook_probe(user_id uuid, agreement_id uuid, row_kind text, audit int);
      create or replace function private.mcy_teacher_agreement_after_withdraw_a(p_user uuid, p_agreement_id uuid) returns void
      language plpgsql set search_path = '' as $h$
      begin
        insert into public.hook_probe select p_user, p_agreement_id,
          (select a.event_kind || ':' || a.part_a || ':' || a.part_b from private.mcy_teacher_agreements a where a.id = p_agreement_id and a.user_id = p_user),
          (select count(*)::int from private.audit_events e where e.object_id = p_agreement_id);
      end $h$;`);
    await record(db, T, null, 'agree', true, true, 'personal');
    await record(db, T, null, 'withdraw', false, true, 'personal');
    assert.equal((await one(db, 'select count(*)::int c from public.hook_probe')).c, 0, 'withdrawing B only does not call it');
    await record(db, T, null, 'withdraw', true, true, 'personal');
    const withdrawA = (await one(db, `select id from private.mcy_teacher_agreements where user_id=$1 and event_kind='withdraw' and part_a order by seq desc limit 1`, [T])).id;
    assert.deepEqual((await db.query('select * from public.hook_probe')).rows, [{ user_id: T, agreement_id: withdrawA, row_kind: 'withdraw:true:true', audit: 1 }]);
    // A no-op withdrawal writes no row and does not call it; a former teacher's withdrawal (switch ON) does.
    await record(db, T, null, 'withdraw', true, true, 'personal');
    await record(db, T, null, 'agree', true, false, 'personal');
    await db.query(`update private.role_assignments set status='revoked', revoked_at=now() where user_id=$1 and role='teacher'`, [T]);
    await flag(db, true);
    await record(db, T, null, 'withdraw', true, true, 'personal');
    assert.equal((await one(db, 'select count(*)::int c from public.hook_probe where user_id=$1', [T])).c, 2);
    // If the hook fails, the withdrawal rolls back with it (one transaction): the hook must therefore never raise for a business reason.
    await db.exec(`create or replace function private.mcy_teacher_agreement_after_withdraw_a(p_user uuid, p_agreement_id uuid) returns void
      language plpgsql set search_path = '' as $h$ begin raise exception using errcode = 'P0001', message = 'probe_failure'; end $h$;`);
    await sendInvite(db, H.I, req(95));
    await record(db, I, H.I, 'agree', true, false, 'first_screen');
    const before = (await rows(db, I)).length;
    await refused(() => record(db, I, H.I, 'withdraw', true, true, 'first_screen'), 'P0001', 'probe_failure');
    assert.equal((await rows(db, I)).length, before, 'nothing written');
  } finally { await db.close(); }
});

// ---- The Owner's review queue after a part-A withdrawal (Owner Q4 and boards TM8-TM11, 21/12; plan sections 16-17). ----

const sha = s => crypto.createHash('sha256').update(s).digest('hex');
// A content item with one version; approved + visible makes it a version learners see (private.mcy_content_effective).
async function lessonItem(db, itemId, { kind = 'video_lesson', author = T, visible = true, approved = true, title = `Fictional lesson ${itemId}` } = {}) {
  const hash = sha(itemId);
  await db.query(`insert into private.mcy_content_items(item_id,kind,author_kind,author_id,created_by) values($1,$2,$3,$4,$5)`,
    [itemId, kind, author ? 'teacher' : 'mcy', author, O]);
  await db.query(`insert into private.mcy_content_versions(item_id,seq,content_hash,title,payload,status,created_by) values($1,1,$2,$3,$4::jsonb,'submitted',$5)`,
    [itemId, hash, title, JSON.stringify({ summary: 'Fictional summary' }), author ?? O]);
  if (approved) {
    await db.query(`insert into private.mcy_content_review_states(candidate_id,content_version,title,scope,decision,reviewer_id,updated_at)
      values($1,$2,$3,$4,'approved',$5,now() - interval '1 hour')`, [itemId, hash, title, kind === 'screen_text' ? 'screen_text' : kind === 'course_group' ? 'course_group' : 'video_lesson', O]);
  }
  await db.query(`insert into private.mcy_content_visibility(item_id,content_hash,visible) values($1,$2,$3)`, [itemId, hash, visible]);
}
const cohort = (db, title, status, teacher = T) => db.query(`insert into private.mcy_live_cohorts(kind,title,teacher_id,status) values('group',$1,$2,$3) returning id`,
  [title, teacher, status]).then(r => r.rows[0].id);
const enrol = (db, cohortId, key, expired = false) => db.query(`insert into private.mcy_entitlements(user_id,subject_kind,cohort_id,source,reason_code,idempotency_key,valid_from,valid_until)
  values($1,'cohort',$2,'owner_grant','pilot_free',$3,${expired ? `now() - interval '2 days', now() - interval '1 day'` : 'now(), null'})`, [L, cohortId, key]);
const proposal = (db, title, key, closed = false) => db.query(`insert into private.mcy_live_cohort_proposals(teacher_id,kind,title,course_item_id,idempotency_key,request_hash,status,closed_at)
  values($1,'group',$2,'tl-course',$3,$4,$5,$6) returning id`, [T, title, key, sha(key), closed ? 'withdrawn' : 'pending', closed ? new Date() : null]).then(r => r.rows[0].id);
const qList = (db, actor, filter) => svc(db, 'select public.mcy_teacher_agreement_withdrawal_list($1::uuid,$2) as v', [actor, filter]);
const qSummary = (db, actor) => svc(db, 'select public.mcy_teacher_agreement_withdrawal_summary($1::uuid) as v', [actor]);
const qMine = (db, actor, hash = null) => svc(db, 'select public.mcy_teacher_agreement_withdrawal_mine($1::uuid,$2) as v', [actor, hash]);
const decide = (db, actor, caseId, itemId, decision, reason, expected, request = crypto.randomUUID()) =>
  svc(db, 'select public.mcy_teacher_agreement_withdrawal_decide($1::uuid,$2::uuid,$3,$4,$5,$6,$7::uuid) as v', [actor, caseId, itemId, decision, reason, expected, request]);
const visibleNow = (db, itemId) => one(db, 'select coalesce(bool_or(visible), false) as v from private.mcy_content_visibility where item_id=$1', [itemId]).then(r => r.v);
const displayEvents = db => one(db, `select count(*)::int as c from private.mcy_display_events`).then(r => r.c);
const decisionRows = db => one(db, 'select count(*)::int as c from private.mcy_teacher_agreement_withdrawal_decisions').then(r => r.c);

// The teacher's content: two lessons learners see (a video lesson and a course group), one hidden, one never approved, a screen text,
// an MCY lesson; a class with an enrolled learner, one without, one finished, one whose only enrolment expired; a pending and a
// withdrawn proposal.
async function queueFixture() {
  const f = await fixture();
  const { db } = f;
  await lessonItem(db, 'tl-visible');
  await lessonItem(db, 'tl-course', { kind: 'course_group' });
  await lessonItem(db, 'tl-hidden', { visible: false });
  await lessonItem(db, 'tl-unreviewed', { approved: false });
  await lessonItem(db, 'tl-screen', { kind: 'screen_text' });
  await lessonItem(db, 'mcy-visible', { author: null });
  const c1 = await cohort(db, 'Fictional class with learners', 'open');
  await enrol(db, c1, 'tma-queue-enrol-01');
  await cohort(db, 'Fictional class without learners', 'active');
  const c3 = await cohort(db, 'Fictional finished class', 'finished');
  await enrol(db, c3, 'tma-queue-enrol-03');
  const c4 = await cohort(db, 'Fictional class enrolment expired', 'open');
  await enrol(db, c4, 'tma-queue-enrol-04', true);
  const p1 = await proposal(db, 'Fictional pending proposal', 'tma-queue-prop-01');
  await proposal(db, 'Fictional withdrawn proposal', 'tma-queue-prop-02', true);
  return { ...f, c1, p1 };
}

test('queue: withdrawing part A opens one case with the visible lessons, enrolled classes and pending proposals; nothing is hidden', async () => {
  const { db, c1, p1 } = await queueFixture();
  try {
    await record(db, T, null, 'agree', true, true, 'personal');
    const events = await displayEvents(db);
    await record(db, T, null, 'withdraw', false, true, 'personal');
    assert.equal((await one(db, 'select count(*)::int c from private.mcy_teacher_agreement_withdrawal_cases')).c, 0, 'withdrawing B only opens nothing');
    await record(db, T, null, 'withdraw', true, true, 'personal');
    const withdrawA = (await one(db, `select id from private.mcy_teacher_agreements where user_id=$1 and event_kind='withdraw' and part_a order by seq desc limit 1`, [T])).id;
    const cases = (await db.query('select id, teacher_id, agreement_id, reagreed_at from private.mcy_teacher_agreement_withdrawal_cases')).rows;
    assert.equal(cases.length, 1);
    assert.deepEqual([cases[0].teacher_id, cases[0].agreement_id, cases[0].reagreed_at], [T, withdrawA, null]);
    // Nothing hidden: every lesson keeps its visibility and no display event is written.
    for (const itemId of ['tl-visible', 'tl-course']) assert.equal(await visibleNow(db, itemId), true, itemId);
    assert.equal(await displayEvents(db), events);
    const l = await qList(db, O, 'pending');
    assert.deepEqual(Object.keys(l).sort(), ['cases', 'pending_cases', 'pending_items']);
    assert.deepEqual([l.pending_cases, l.pending_items], [1, 4]);
    assert.equal(l.cases.length, 1);
    const c = l.cases[0];
    assert.deepEqual(Object.keys(c).sort(), ['case_id', 'items', 'reagreed_at', 'status', 'teacher_user_id', 'withdrawn_at']);
    assert.deepEqual([c.case_id, c.teacher_user_id, c.status, c.reagreed_at], [cases[0].id, T, 'pending', null]);
    assert.deepEqual(c.items, [
      { item_id: 'tl-course', kind: 'lesson', title: 'Fictional lesson tl-course', state: 'waiting', decided_at: null, reason: null },
      { item_id: 'tl-visible', kind: 'lesson', title: 'Fictional lesson tl-visible', state: 'waiting', decided_at: null, reason: null },
      { item_id: c1, kind: 'live_class', title: 'Fictional class with learners', state: 'waiting', decided_at: null, reason: null },
      { item_id: p1, kind: 'proposal', title: 'Fictional pending proposal', state: 'waiting', decided_at: null, reason: null }]);
    assert.deepEqual(await qSummary(db, O), { pending_cases: 1, pending_items: 4 });
    assert.deepEqual((await qList(db, O, 'handled')).cases, []);
    const audit = (await db.query(`select actor_id, outcome, object_id, metadata from private.audit_events where action='teacher.media_agreement.withdrawal_case'`)).rows;
    assert.deepEqual(audit, [{ actor_id: T, outcome: 'success', object_id: cases[0].id, metadata: { lessons: 2, live_classes: 1, proposals: 1 } }]);
    // Idempotent: a second call for the same teacher while the case is open adds nothing.
    await db.query('select private.mcy_teacher_agreement_after_withdraw_a($1::uuid,$2::uuid)', [T, withdrawA]);
    assert.equal((await one(db, 'select count(*)::int c from private.mcy_teacher_agreement_withdrawal_cases')).c, 1);
    assert.equal((await one(db, 'select count(*)::int c from private.mcy_teacher_agreement_withdrawal_items')).c, 4);
    // Owner only; the teacher, a learner, a stranger and an invitee are refused; a bad filter is 22023.
    for (const actor of [T, L, X, I, null]) {
      await refused(() => qList(db, actor, 'pending'), '42501');
      await refused(() => qSummary(db, actor), '42501');
    }
    for (const filter of ['all', '', null]) await refused(() => qList(db, O, filter), '22023', 'invalid_withdrawal_request');
  } finally { await db.close(); }
});

test('queue: the Owner removes (LC3 hide path) or keeps each item with a reason; stale state is PT409; request ids replay', async () => {
  const { db, c1, p1 } = await queueFixture();
  try {
    await db.query(`update private.mcy_display_config set config = jsonb_set(config, '{editors_choice}', '["tl-visible","mcy-visible"]'::jsonb) where singleton`);
    await record(db, T, null, 'agree', true, false, 'personal');
    await record(db, T, null, 'withdraw', true, true, 'personal');
    const caseId = (await one(db, 'select id from private.mcy_teacher_agreement_withdrawal_cases')).id;
    const before = await decisionRows(db);
    // Refusals write nothing.
    for (const actor of [T, L, X, I, null]) await refused(() => decide(db, actor, caseId, 'tl-visible', 'remove', 'Fictional reason', 'waiting'), '42501');
    for (const reason of ['', '   ', 'x'.repeat(501), null]) {
      await refused(() => decide(db, O, caseId, 'tl-visible', 'remove', reason, 'waiting'), '22023', 'invalid_withdrawal_request');
    }
    for (const [decision, expected, itemId] of [['hide', 'waiting', 'tl-visible'], ['remove', 'gone', 'tl-visible'], ['remove', 'waiting', 'Bad Id'], ['remove', null, 'tl-visible']]) {
      await refused(() => decide(db, O, caseId, itemId, decision, 'Fictional reason', expected), '22023', 'invalid_withdrawal_request');
    }
    await refused(() => decide(db, O, caseId, 'no-such-item', 'keep', 'Fictional reason', 'waiting'), 'PT404', 'withdrawal_item_not_found');
    await refused(() => decide(db, O, crypto.randomUUID(), 'tl-visible', 'keep', 'Fictional reason', 'waiting'), 'PT404', 'withdrawal_item_not_found');
    await refused(() => decide(db, O, caseId, c1, 'remove', 'Fictional reason', 'waiting'), '22023', 'withdrawal_decision_not_allowed');
    await refused(() => decide(db, O, caseId, p1, 'remove', 'Fictional reason', 'waiting'), '22023', 'withdrawal_decision_not_allowed');
    await refused(() => decide(db, O, caseId, 'tl-visible', 'remove', 'Fictional reason', 'kept'), 'PT409', 'withdrawal_item_changed');
    assert.equal(await decisionRows(db), before);
    assert.equal(await visibleNow(db, 'tl-visible'), true);

    // Remove: hidden through the LC3 hide path (visibility off, one display event, the Editor's choice entry dropped).
    const events = await displayEvents(db);
    let r = await decide(db, O, caseId, 'tl-visible', 'remove', 'Fictional reason: the teacher left the programme', 'waiting', req(200));
    assert.deepEqual([r.changed, r.replayed, r.hidden], [true, false, 1]);
    assert.deepEqual([r.item.item_id, r.item.kind, r.item.state, r.item.reason], ['tl-visible', 'lesson', 'removed', 'Fictional reason: the teacher left the programme']);
    assert.ok(r.item.decided_at);
    assert.equal(await visibleNow(db, 'tl-visible'), false);
    assert.equal(await displayEvents(db), events + 1);
    assert.deepEqual((await one(db, `select config -> 'editors_choice' as v from private.mcy_display_config where singleton`)).v, ['mcy-visible']);
    assert.equal(await visibleNow(db, 'tl-course'), true, 'the other lesson is untouched');
    // Replay: the same request id answers the item and writes nothing; reusing it for another decision or item is 22023.
    r = await decide(db, O, caseId, 'tl-visible', 'remove', 'Fictional reason: the teacher left the programme', 'waiting', req(200));
    assert.deepEqual([r.changed, r.replayed, r.hidden, r.item.state], [false, true, 0, 'removed']);
    await refused(() => decide(db, O, caseId, 'tl-visible', 'keep', 'Fictional reason', 'removed', req(200)), '22023', 'invalid_withdrawal_request');
    await refused(() => decide(db, O, caseId, 'tl-course', 'remove', 'Fictional reason', 'waiting', req(200)), '22023', 'invalid_withdrawal_request');
    // The same decision again with a new request id: nothing changes; the screen that still shows 'waiting' gets PT409.
    r = await decide(db, O, caseId, 'tl-visible', 'remove', 'Fictional reason again', 'removed');
    assert.deepEqual([r.changed, r.replayed, r.item.reason], [false, false, 'Fictional reason: the teacher left the programme']);
    await refused(() => decide(db, O, caseId, 'tl-visible', 'keep', 'Fictional reason', 'waiting'), 'PT409', 'withdrawal_item_changed');
    // Keep after remove records the new decision with its own reason but does not show the lesson again.
    r = await decide(db, O, caseId, 'tl-visible', 'keep', 'Fictional reason: agreed in a call', 'removed', req(201));
    assert.deepEqual([r.changed, r.hidden, r.item.state, r.item.reason], [true, 0, 'kept', 'Fictional reason: agreed in a call']);
    assert.equal(await visibleNow(db, 'tl-visible'), false, 'keep never re-shows a removed lesson');
    // Keep a class and a proposal: records only.
    for (const [itemId, n] of [[c1, 202], [p1, 203]]) {
      r = await decide(db, O, caseId, itemId, 'keep', 'Fictional reason: the class goes on', 'waiting', req(n));
      assert.deepEqual([r.changed, r.hidden, r.item.state], [true, 0, 'kept']);
    }
    assert.deepEqual(await qSummary(db, O), { pending_cases: 1, pending_items: 1 });
    // Keep -> remove on the last lesson closes the case: pending is empty, handled holds it with every reason.
    r = await decide(db, O, caseId, 'tl-course', 'keep', 'Fictional reason one', 'waiting', req(204));
    r = await decide(db, O, caseId, 'tl-course', 'remove', 'Fictional reason two', 'kept', req(205));
    assert.deepEqual([r.changed, r.hidden, r.item.state], [true, 1, 'removed']);
    assert.deepEqual(await qSummary(db, O), { pending_cases: 0, pending_items: 0 });
    assert.deepEqual((await qList(db, O, 'pending')).cases, []);
    const handled = (await qList(db, O, 'handled')).cases;
    assert.deepEqual(handled.map(c => [c.status, c.items.map(i => `${i.item_id}:${i.state}:${i.reason}`)]), [['handled', [
      'tl-course:removed:Fictional reason two', 'tl-visible:kept:Fictional reason: agreed in a call',
      `${c1}:kept:Fictional reason: the class goes on`, `${p1}:kept:Fictional reason: the class goes on`]]]);
    // The decision log: append-only, one row per change; the audit carries no reason.
    assert.equal(await decisionRows(db), before + 6);
    await denied(() => db.query(`update private.mcy_teacher_agreement_withdrawal_decisions set reason='x'`), '42501');
    await denied(() => db.query(`delete from private.mcy_teacher_agreement_withdrawal_decisions`), '42501');
    await denied(() => db.query(`truncate private.mcy_teacher_agreement_withdrawal_decisions`), '42501');
    await denied(() => db.query(`update private.mcy_teacher_agreement_withdrawal_items set title='x'`), '42501');
    await denied(() => db.query(`delete from private.mcy_teacher_agreement_withdrawal_items`), '42501');
    await denied(() => db.query(`truncate private.mcy_teacher_agreement_withdrawal_items cascade`), '42501');
    await denied(() => db.query(`update private.mcy_teacher_agreement_withdrawal_cases set created_at=now()`), '42501');
    await denied(() => db.query(`delete from private.mcy_teacher_agreement_withdrawal_cases`), '42501');
    await denied(() => db.query(`truncate private.mcy_teacher_agreement_withdrawal_cases cascade`), '42501');
    const audits = (await db.query(`select actor_id, request_id, metadata from private.audit_events where action='teacher.media_agreement.withdrawal_decision' order by created_at, id`)).rows;
    assert.equal(audits.length, 6);
    assert.deepEqual(audits[0], { actor_id: O, request_id: req(200), metadata: { case_id: caseId, kind: 'lesson', decision: 'remove', previous_state: 'waiting', hidden: 1 } });
    assert.doesNotMatch(JSON.stringify(audits), /Fictional reason/);
    // The teacher sees each item with its state only (no reason, no decision time); a learner, a stranger and the Owner are refused.
    const mine = await qMine(db, T);
    assert.deepEqual(mine.items.map(i => Object.keys(i).sort().join(',')), Array(4).fill('item_id,kind,state,title'));
    assert.deepEqual(mine.items.map(i => `${i.item_id}:${i.state}`).sort(), [`${c1}:kept`, `${p1}:kept`, 'tl-course:removed', 'tl-visible:kept'].sort());
    assert.doesNotMatch(JSON.stringify(mine), /Fictional reason/);
    for (const actor of [L, X, O, null]) await refused(() => qMine(db, actor), '42501');
  } finally { await db.close(); }
});

test('queue: re-agreeing closes the case as handled with items unchanged; a later withdrawal opens a new case; a former teacher still reads', async () => {
  const { db } = await queueFixture();
  try {
    await record(db, T, null, 'agree', true, false, 'personal');
    await record(db, T, null, 'withdraw', true, true, 'personal');
    const first = (await one(db, 'select id from private.mcy_teacher_agreement_withdrawal_cases')).id;
    await decide(db, O, first, 'tl-course', 'remove', 'Fictional reason', 'waiting');
    await record(db, T, null, 'agree', true, false, 'personal');
    const reagree = (await one(db, `select id from private.mcy_teacher_agreements where user_id=$1 and event_kind='agree' order by seq desc limit 1`, [T])).id;
    const row = await one(db, 'select reagreed_at, reagree_agreement_id from private.mcy_teacher_agreement_withdrawal_cases where id=$1', [first]);
    assert.ok(row.reagreed_at);
    assert.equal(row.reagree_agreement_id, reagree);
    assert.deepEqual(await qSummary(db, O), { pending_cases: 0, pending_items: 0 });
    const handled = (await qList(db, O, 'handled')).cases;
    assert.equal(handled.length, 1);
    assert.equal(handled[0].status, 'handled');
    assert.ok(handled[0].reagreed_at);
    assert.deepEqual(handled[0].items.map(i => `${i.item_id}:${i.state}`).slice(0, 2), ['tl-course:removed', 'tl-visible:waiting'], 'items are unchanged');
    assert.equal(await visibleNow(db, 'tl-course'), false, 're-agreeing shows nothing again');
    assert.equal((await one(db, `select count(*)::int c from private.audit_events where action='teacher.media_agreement.withdrawal_case_reagreed'`)).c, 1);
    // A decision on a closed case is still possible (the Owner may finish the review); it does not reopen the case.
    const r = await decide(db, O, first, 'tl-visible', 'keep', 'Fictional reason', 'waiting');
    assert.equal(r.changed, true);
    assert.deepEqual((await qList(db, O, 'pending')).cases, []);
    // A second withdrawal opens a second case with what learners see now (tl-course is hidden, so not listed).
    await record(db, T, null, 'withdraw', true, true, 'personal');
    assert.equal((await one(db, 'select count(*)::int c from private.mcy_teacher_agreement_withdrawal_cases')).c, 2);
    const pending = (await qList(db, O, 'pending')).cases;
    assert.equal(pending.length, 1);
    assert.notEqual(pending[0].case_id, first);
    assert.deepEqual(pending[0].items.filter(i => i.kind === 'lesson').map(i => i.item_id), ['tl-visible']);
    // The teacher's list merges both cases, the newest case winning: tl-visible is waiting again, tl-course stays removed.
    const mine = await qMine(db, T);
    const byId = Object.fromEntries(mine.items.map(i => [i.item_id, i.state]));
    assert.deepEqual([byId['tl-visible'], byId['tl-course']], ['waiting', 'removed']);
    assert.equal(mine.items.filter(i => i.item_id === 'tl-visible').length, 1);
    // A former teacher (role ended) still holds agreement rows, so still reads their items.
    await db.query(`update private.role_assignments set status='revoked', revoked_at=now() where user_id=$1 and role='teacher'`, [T]);
    await db.query(`update public.teachers set active=false where user_id=$1`, [T]);
    assert.equal((await qMine(db, T)).items.length, mine.items.length);
    // An invitee with agreement rows and no case gets an empty list.
    await sendInvite(db, H.I, req(210));
    await record(db, I, H.I, 'agree', true, false, 'first_screen');
    assert.deepEqual(await qMine(db, I, H.I), { items: [] });
  } finally { await db.close(); }
});

test('queue: a failure inside the hook never blocks the withdrawal; it is audited and leaves no half case', async () => {
  const { db } = await queueFixture();
  try {
    await record(db, T, null, 'agree', true, false, 'personal');
    await db.exec('alter table private.mcy_teacher_agreement_withdrawal_items rename to mcy_teacher_agreement_withdrawal_items_hidden;');
    let r;
    try {
      r = await record(db, T, null, 'withdraw', true, true, 'personal');
    } finally { await db.exec('alter table private.mcy_teacher_agreement_withdrawal_items_hidden rename to mcy_teacher_agreement_withdrawal_items;'); }
    assert.deepEqual([r.changed, r.agreement.status], [true, 'withdrawn_a'], 'the withdrawal is written');
    assert.equal((await one(db, 'select count(*)::int c from private.mcy_teacher_agreement_withdrawal_cases')).c, 0, 'no half case');
    const withdrawA = (await one(db, `select id from private.mcy_teacher_agreements where user_id=$1 and event_kind='withdraw' order by seq desc limit 1`, [T])).id;
    const audit = (await db.query(`select actor_type, outcome, object_table, object_id, metadata from private.audit_events where action='teacher.media_agreement.withdrawal_case'`)).rows;
    assert.deepEqual(audit, [{ actor_type: 'system', outcome: 'failure', object_table: 'mcy_teacher_agreements', object_id: withdrawA, metadata: { sqlstate: '42P01' } }]);
    // Inside the withdrawal transaction the hook holds no lock on another user's rows: only its own inserts' locks.
    await db.exec('begin;');
    try {
      await db.exec('set local role service_role;');
      await db.query('select public.mcy_teacher_agreement_record($1::uuid,null,$2,$3,$4,true,false,$5,$6::uuid)', [T, 'agree', V1, TEXT_HASH, 'personal', req(220)]);
      await db.query('select public.mcy_teacher_agreement_record($1::uuid,null,$2,$3,$4,true,true,$5,$6::uuid)', [T, 'withdraw', V1, TEXT_HASH, 'personal', req(221)]);
      await db.exec('reset role;');
      assert.equal((await one(db, `select count(*)::int c from pg_locks where locktype='advisory' and pid=pg_backend_pid()`)).c, 0);
      const rowLocks = (await heldLocks(db)).filter(l => l.locktype === 'tuple');
      assert.deepEqual(rowLocks, [], 'no tuple lock is left waiting or held on other rows');
    } finally { await db.exec('rollback;'); }
  } finally { await db.close(); }
});
