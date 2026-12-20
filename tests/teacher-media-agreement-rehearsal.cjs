// Replays the base staging chain (tests/support/pglite-chain.cjs), the content migrations the teacher control plane sits on,
// 20261127031613_teacher_control_plane_rpcs.sql (which creates mcy_teacher_accept_own_invite, unchanged on staging since), and then
// the teacher media agreement draft migration 20261221100000_teacher_media_agreement.sql LAST, with fictional users
// (example.test addresses, fake hashes). Checks: what it adds and that it widens nothing; effective privileges (TRUNCATE and PUBLIC
// included); the stored text and its server-computed hash equal the shared contract; the activation switch OFF keeps the old
// behaviour and ON refuses a new activation without part A of the current version; every actor (invitee, teacher, Owner, learner,
// stranger, wrong address); agree / withdraw / withdraw A takes B / no-op / replay / stale version / text change; append-only rows
// and the account-deletion cascade; the Owner list; the audit carries role, scope and version only; the drift guard.
// Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const crypto = require('node:crypto');
const path = require('node:path');
const { assert, read, one, newDb, denied, hex } = require('./support/pglite-chain.cjs');

const later = ['20261023171210_delete_my_account.sql', '20261102173348_reading_publication.sql', '20261102173513_add_glute_body_region.sql',
  '20261108111116_content_foundation.sql', '20261108162119_content_display.sql', '20261109022545_content_publication.sql',
  '20261110175347_content_snapshot_screens.sql', '20261127031613_teacher_control_plane_rpcs.sql'];
const candidate = '20261221100000_teacher_media_agreement.sql'; // local draft, not applied
const V1 = 'teacher-media-0.1';
const PUBLIC_FNS = ['mcy_teacher_agreement_list', 'mcy_teacher_agreement_record', 'mcy_teacher_agreement_status'];
const PRIVATE_FNS = ['mcy_teacher_agreement_actor', 'mcy_teacher_agreement_after_withdraw_a', 'mcy_teacher_agreement_blocks_activation',
  'mcy_teacher_agreement_current_guard', 'mcy_teacher_agreement_no_truncate', 'mcy_teacher_agreement_required',
  'mcy_teacher_agreement_row_guard', 'mcy_teacher_agreement_state', 'mcy_teacher_agreement_version_guard'];
const TABLES = ['mcy_teacher_agreement_current', 'mcy_teacher_agreement_versions', 'mcy_teacher_agreements'];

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

async function base() {
  const db = await newDb();
  for (const f of later) await db.exec(read(f));
  // Supabase grants new public functions to the API roles by default; the candidate must revoke them itself.
  await db.exec('alter default privileges in schema public grant all on functions to anon, authenticated, service_role;');
  return db;
}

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
const record = (db, actor, hash, event, a, b, source = 'personal', request = crypto.randomUUID(), version = V1) =>
  svc(db, 'select public.mcy_teacher_agreement_record($1::uuid,$2,$3,$4,$5,$6,$7,$8::uuid) as v', [actor, hash, event, version, a, b, source, request]);
const status = (db, actor, hash = null) => svc(db, 'select public.mcy_teacher_agreement_status($1::uuid,$2) as v', [actor, hash]);
const list = (db, actor) => svc(db, 'select public.mcy_teacher_agreement_list($1::uuid) as v', [actor]);
const accept = (db, actor, hash) => svc(db, 'select public.mcy_teacher_accept_own_invite($1::uuid,$2,$3) as v', [actor, hash, NAME]);
const sendInvite = async (db, hash, key) => {
  const r = await svc(db, 'select public.mcy_teacher_prepare_invite($1::uuid,$2,$3,$4::uuid,$5,$6,$7::int) as v', [O, hash, H.O, key, 'teacher', 'global', 72]);
  assert.equal(await svc(db, 'select public.mcy_teacher_invite_mark_delivered($1::uuid,$2::uuid) as v', [O, r.invite_id]), true);
  return r.invite_id;
};
const flag = (db, on) => db.query(`update private.feature_flags set enabled=$1 where flag_key='teacher_media_agreement_required'`, [on]);
const rows = (db, user) => db.query('select event_kind, part_a, part_b, version_id, source from private.mcy_teacher_agreements where user_id=$1 order by seq', [user]).then(r => r.rows);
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
      assert.equal((await one(db, `select has_sequence_privilege($1,'private.mcy_teacher_agreements_seq_seq','USAGE,SELECT,UPDATE') v`, [role])).v, false, `${role} sequence`);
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
      await denied(() => db.query('select public.mcy_teacher_agreement_record($1::uuid,null,$2,$3,true,false,$4,$5::uuid)', [T, 'agree', V1, 'personal', req(1)]), '42501');
    } finally { await db.exec('reset role;'); }
    await db.exec('set role anon;');
    try { await denied(() => db.query('select public.mcy_teacher_agreement_list($1::uuid)', [O]), '42501'); } finally { await db.exec('reset role;'); }
    await db.exec('set role service_role;');
    try {
      await denied(() => db.query('select private.mcy_teacher_agreement_state($1::uuid)', [T]), '42501');
      await denied(() => db.query('insert into private.mcy_teacher_agreements(user_id,version_id,text_hash,part_a,part_b,event_kind,source,request_id) values($1,$2,$3,true,false,$4,$5,$6)',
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
      assert.deepEqual(a.metadata, { role: 'teacher', scope_type: 'global', version: V1 });
      assert.doesNotMatch(JSON.stringify(a), /example\.test|Fictional|Một chút/);
    }
  } finally { await db.close(); }
});

test('a stale client version is PT409 agreement_version_stale; a new text makes a teacher needs_reagree and blocks activation', async () => {
  const { db } = await fixture();
  try {
    await refused(() => record(db, T, null, 'agree', true, false, 'personal', crypto.randomUUID(), 'teacher-media-0.9'), 'PT409', 'agreement_version_stale');
    await record(db, T, null, 'agree', true, true, 'personal');
    await sendInvite(db, H.I, req(40));
    await record(db, I, H.I, 'agree', true, false, 'first_screen');
    const body = (await one(db, `select body from private.mcy_teacher_agreement_versions where version_id=$1`, [V1])).body;
    await db.query(`insert into private.mcy_teacher_agreement_versions(version_id,body,text_hash) values('teacher-media-0.2',$1,$2)`, [body + '\n- Fictional new term.', hex('0')]);
    await db.query(`update private.mcy_teacher_agreement_current set version_id='teacher-media-0.2', updated_at=now()`);
    const s = await status(db, T);
    assert.deepEqual([s.status, s.part_a, s.part_b, s.agreed_version, s.current_version], ['needs_reagree', true, true, V1, 'teacher-media-0.2']);
    await refused(() => record(db, T, null, 'agree', true, true, 'personal', crypto.randomUUID(), V1), 'PT409', 'agreement_version_stale');
    await refused(() => record(db, T, null, 'withdraw', false, true, 'personal', crypto.randomUUID(), V1), 'PT409', 'agreement_version_stale');
    await flag(db, true);
    await refused(() => accept(db, I, H.I), 'PT409', 'teacher_media_agreement_required');
    await record(db, I, H.I, 'agree', true, false, 'first_screen', crypto.randomUUID(), 'teacher-media-0.2');
    assert.deepEqual(await accept(db, I, H.I), { status: 'active', role: 'teacher' });
    // Re-agreeing to the new text with part A only is allowed (B of the old text does not carry over).
    const r = await record(db, T, null, 'agree', true, false, 'personal', crypto.randomUUID(), 'teacher-media-0.2');
    assert.deepEqual([r.changed, r.agreement.status, r.agreement.part_b], [true, 'agreed_a', false]);
    const row = await one(db, `select text_hash from private.mcy_teacher_agreements where user_id=$1 order by seq desc limit 1`, [T]);
    assert.equal(row.text_hash, (await one(db, `select text_hash from private.mcy_teacher_agreement_versions where version_id='teacher-media-0.2'`)).text_hash, 'server hash');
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
    await denied(() => db.query('truncate private.mcy_teacher_agreements'), '42501');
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
