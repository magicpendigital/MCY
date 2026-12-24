// Replays the base staging chain (tests/support/pglite-chain.cjs) and then the B10 staff MFA draft migration
// 20261223171903_staff_mfa.sql LAST, with fictional users. Checks: it adds two private tables and four service-only definer functions
// and changes no existing ACL, RLS or policy; the policy read per role; the Owner's audited two-phase reset (self, non-staff target,
// teacher caller, concurrent reset, limit, finish by another Owner); revoke_before; the reset ends every session of the target (B11
// finding 1: a stolen refresh token must not survive a reset); a partial or unrecorded reset never reads as "failed" or "in progress"
// forever (B11 finding 4); the log carries no secret, code or email. The GoTrue session tables come from the opt-in authSessionsStub.
// Supplements, and is not, live Supabase evidence (no real Auth factor or token exists here). Needs @electric-sql/pglite
// (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const { assert, read, one, newDb, authSessionsStub } = require('./support/pglite-chain.cjs');

const candidate = '20261223171903_staff_mfa.sql'; // applied to staging 23/12/2026
const id = n => `5f000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const O = id(1), B = id(2), T = id(3), L = id(4), E = id(5), C = id(6), U = id(7);
const FUNCTIONS = ['mcy_staff_mfa_policy', 'mcy_staff_mfa_reset_begin', 'mcy_staff_mfa_reset_finish', 'mcy_staff_mfa_reset_log'];
const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const policy = (db, actor) => q(db, 'select public.mcy_staff_mfa_policy($1::uuid) as v', [actor]);
const begin = (db, actor, target, reason = 'lost_device') => q(db, 'select public.mcy_staff_mfa_reset_begin($1::uuid,$2::uuid,$3) as v', [actor, target, reason]);
const finish = (db, actor, resetId, ok = true, removed = 1) => q(db, 'select public.mcy_staff_mfa_reset_finish($1::uuid,$2::uuid,$3,$4) as v', [actor, resetId, ok, removed]);
const finishLate = (db, actor, resetId, ok, removed, late) => q(db, 'select public.mcy_staff_mfa_reset_finish($1::uuid,$2::uuid,$3,$4,$5) as v', [actor, resetId, ok, removed, late]);
const log = (db, actor, limit = 20) => q(db, 'select public.mcy_staff_mfa_reset_log($1::uuid,$2) as v', [actor, limit]);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message));
const asAdmin = async (db, fn) => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };

const aclSnapshot = db => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
      and c.relname not like 'mcy_staff_mfa%'
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname not like 'mcy_staff_mfa%'
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
) s`);

async function fixture() {
  const db = await newDb();
  await db.exec(authSessionsStub);
  // Supabase grants new public functions to the API roles by default; the candidate must revoke them itself.
  await db.exec('alter default privileges in schema public grant all on functions to anon, authenticated, service_role;');
  const before = await aclSnapshot(db);
  await db.exec(read(candidate));
  const after = await aclSnapshot(db);
  await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'owner.fictional@example.test',now()),($2,'backup.fictional@example.test',now()),
    ($3,'teacher.fictional@example.test',now()),($4,'learner.fictional@example.test',now()),($5,'ended.fictional@example.test',now()),
    ($6,'course.fictional@example.test',now()),($7,'unconfirmed.fictional@example.test',null)`, [O, B, T, L, E, C, U]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture'),
    ($2,'owner','global','Fictional fixture'),($3,'teacher','global','Fictional fixture'),($4,'owner','global','Fictional fixture')`, [O, B, T, U]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,scope_id,reason) values($1,'teacher','course',$2,'Fictional fixture')`, [C, id(99)]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason,starts_at,ends_at) values($1,'teacher','global','Fictional fixture',now()-interval '3 days',now()-interval '1 day')`, [E]);
  await db.exec('set role service_role;');
  return { db, before, after };
}

test('the candidate adds private RLS tables and four service-only definer functions, and changes nothing else', async () => {
  const { db, before, after } = await fixture();
  try {
    assert.deepEqual(after, before);
    await db.exec('reset role;');
    const tables = (await db.query(`select c.relname as name, c.relrowsecurity as rls, coalesce(c.relacl::text,'') as acl,
      has_table_privilege('service_role', c.oid, 'select') as svc_select, has_table_privilege('service_role', c.oid, 'truncate') as svc_truncate,
      has_table_privilege('authenticated', c.oid, 'select') as auth_select, has_table_privilege('anon', c.oid, 'insert') as anon_insert,
      (select count(*) from pg_policies p where p.schemaname = 'private' and p.tablename = c.relname)::int as policies
      from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'private' and c.relname in ('mcy_staff_mfa_state','mcy_staff_mfa_resets') order by 1`)).rows;
    assert.equal(tables.length, 2);
    for (const t of tables) {
      assert.deepEqual([t.rls, t.svc_select, t.svc_truncate, t.auth_select, t.anon_insert, t.policies], [true, false, false, false, false, 0], t.name);
      assert.equal(/(^|[{,])=[a-zA-Z]+\//.test(t.acl), false, `${t.name}: PUBLIC has no table privilege`);
    }
    const fns = (await db.query(`select p.proname as name, p.prosecdef as definer, array_to_string(p.proconfig, ',') as config, coalesce(p.proacl::text,'') as acl,
      has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as auth,
      has_function_privilege('service_role', p.oid, 'execute') as service
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'mcy_staff_mfa%' order by 1`)).rows;
    assert.deepEqual(fns.map(f => f.name), [...FUNCTIONS].sort());
    for (const f of fns) {
      assert.deepEqual([f.definer, f.config, f.anon, f.auth, f.service], [true, 'search_path=""', false, false, true], f.name);
      assert.equal(/(^|[{,])=X\//.test(f.acl), false, `${f.name}: PUBLIC has no EXECUTE`);
    }
    await db.exec(`set role authenticated; set request.jwt.claim.sub='${O}';`);
    await refused(() => policy(db, O), '42501');
    await refused(() => begin(db, O, T), '42501');
    await refused(() => db.query('select * from private.mcy_staff_mfa_resets'), '42501');
  } finally { await db.close(); }
});

test('policy answers owner, teacher (any scope) or none, never raises for a learner, and reads revoke_before', async () => {
  const { db } = await fixture();
  try {
    assert.deepEqual(await policy(db, O), { role: 'owner', revoke_before: null });
    assert.deepEqual(await policy(db, B), { role: 'owner', revoke_before: null });
    assert.deepEqual(await policy(db, T), { role: 'teacher', revoke_before: null });
    assert.deepEqual(await policy(db, C), { role: 'teacher', revoke_before: null }, 'a course-scoped teacher is still staff for the gate');
    assert.deepEqual(await policy(db, L), { role: null, revoke_before: null });
    assert.deepEqual(await policy(db, E), { role: null, revoke_before: null }, 'an ended teacher role is not staff');
    assert.deepEqual(await policy(db, U), { role: null, revoke_before: null }, 'an unconfirmed email holds no staff role here');
    assert.deepEqual(await policy(db, id(404)), { role: null, revoke_before: null });
    await refused(() => policy(db, null), '22023');
    await begin(db, O, T);
    const p = await policy(db, T);
    assert.equal(p.role, 'teacher');
    assert.ok(typeof p.revoke_before === 'string' && !Number.isNaN(Date.parse(p.revoke_before)));
  } finally { await db.close(); }
});

test('the reset refuses a non-Owner caller, oneself, a non-staff target, a bad reason and a concurrent reset', async () => {
  const { db } = await fixture();
  try {
    await refused(() => begin(db, T, O), '42501');
    await refused(() => begin(db, L, T), '42501');
    await refused(() => begin(db, U, T), '42501', 'content_review_access_required');
    await refused(() => begin(db, O, O), 'PT409', 'staff_mfa_self_reset');
    await refused(() => begin(db, O, L), 'PT409', 'staff_mfa_target_not_staff');
    await refused(() => begin(db, O, E), 'PT409', 'staff_mfa_target_not_staff');
    await refused(() => begin(db, O, id(404)), 'PT409', 'staff_mfa_target_not_staff');
    await refused(() => begin(db, O, T, 'other'), '22023');
    await refused(() => begin(db, O, null), '22023');
    const started = await begin(db, O, T);
    assert.ok(started.reset_id);
    await refused(() => begin(db, B, T), 'PT409', 'staff_mfa_reset_in_progress');
    assert.equal(await asAdmin(db, () => q(db, 'select count(*)::int as v from private.mcy_staff_mfa_resets')), 1, 'refusals write no row');
  } finally { await db.close(); }
});

test('the backup Owner resets the Owner at once; finish is the starting Owner only, once, and moves revoke_before', async () => {
  const { db } = await fixture();
  try {
    const started = await begin(db, B, O, 'changed_device');
    const first = (await policy(db, O)).revoke_before;
    await refused(() => finish(db, O, started.reset_id), 'PT409', 'staff_mfa_reset_not_open');
    await refused(() => finish(db, T, started.reset_id), '42501');
    await refused(() => finish(db, B, started.reset_id, true, 21), '22023');
    const done = await finish(db, B, started.reset_id, true, 2);
    assert.equal(done.status, 'completed');
    await refused(() => finish(db, B, started.reset_id), 'PT409', 'staff_mfa_reset_not_open');
    const second = (await policy(db, O)).revoke_before;
    assert.ok(Date.parse(second) >= Date.parse(first));
    const failed = await begin(db, O, B, 'suspected_compromise');
    assert.equal((await finish(db, O, failed.reset_id, false, 0)).status, 'failed');
    const rows = await log(db, O);
    assert.equal(rows.length, 2);
    assert.deepEqual(rows.map(r => [r.actor_id, r.target_id, r.reason, r.status]),
      [[O, B, 'suspected_compromise', 'failed'], [B, O, 'changed_device', 'completed']]);
    const text = JSON.stringify(rows);
    for (const forbidden of ['@example.test', 'secret', 'otpauth', 'factor_id', 'code']) assert.equal(text.includes(forbidden), false, forbidden);
    await refused(() => log(db, T), '42501');
    await refused(() => log(db, O, 0), '22023');
    await refused(() => log(db, O, 21), '22023');
  } finally { await db.close(); }
});

const age = (db, resetId, minutes) => asAdmin(db, () => db.query(`update private.mcy_staff_mfa_resets set created_at = now() - make_interval(mins => $2) where id = $1`, [resetId, minutes]));
const statusOf = (db, resetId) => asAdmin(db, () => q(db, 'select status as v from private.mcy_staff_mfa_resets where id = $1', [resetId]));

test('a stale started reset is closed as "unknown" (never "failed") after seven minutes, and an Owner is limited to 10 resets in 24 hours', async () => {
  const { db } = await fixture();
  try {
    const stale = await begin(db, O, T);
    await age(db, stale.reset_id, 8);
    const next = await begin(db, O, T);
    assert.notEqual(next.reset_id, stale.reset_id);
    // Its devices may well have been deleted before the finish call was lost: the row says "result unknown", not "failed".
    assert.equal(await asAdmin(db, () => q(db, 'select status as v from private.mcy_staff_mfa_resets where id = $1', [stale.reset_id])), 'unknown');
    await finish(db, O, next.reset_id);
    for (let n = 0; n < 8; n += 1) await finish(db, O, (await begin(db, O, n % 2 ? T : C)).reset_id);
    await refused(() => begin(db, O, B), 'PT409', 'staff_mfa_reset_limit');
    const other = await begin(db, B, T);
    assert.ok(other.reset_id, 'the limit is per Owner');
  } finally { await db.close(); }
});

const session = (n) => `5e000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
async function addSession(db, user, n, aal = 'aal1') {
  await asAdmin(db, async () => {
    await db.query(`insert into auth.sessions(id,user_id,aal) values($1,$2,$3)`, [session(n), user, aal]);
    await db.query(`insert into auth.refresh_tokens(token,user_id,revoked,session_id) values($1,$2,false,$3)`, [`fictional-refresh-${n}`, user, session(n)]);
    await db.query(`insert into auth.mfa_amr_claims(session_id,authentication_method) values($1,'otp')`, [session(n)]);
  });
}
const counts = (db, user) => asAdmin(db, () => one(db, `select (select count(*) from auth.sessions where user_id = $1)::int as sessions,
  (select count(*) from auth.refresh_tokens where user_id = $1::text)::int as refresh, (select count(*) from auth.mfa_amr_claims c
  where not exists (select 1 from auth.sessions s where s.id = c.session_id))::int as orphan_claims`, [user]));

test('a reset ends every session of the target at begin and again at finish (refresh tokens and MFA claims go with them); nobody else is signed out', async () => {
  const { db } = await fixture();
  try {
    // The target holds an aal2 session and a stolen aal1 one (the attacker's refresh token); the Owner and a bystander are signed in too.
    await addSession(db, T, 1, 'aal2');
    await addSession(db, T, 2, 'aal1');
    await addSession(db, O, 3, 'aal2');
    await addSession(db, C, 4, 'aal1');
    const started = await begin(db, O, T);
    assert.equal(started.sessions_ended, 2);
    assert.deepEqual(await counts(db, T), { sessions: 0, refresh: 0, orphan_claims: 0 }, 'begin: no refresh token of the target survives');
    // A sign-in that lands while the factors are being deleted is ended by finish.
    await addSession(db, T, 5, 'aal1');
    const done = await finish(db, O, started.reset_id, true, 1);
    assert.equal(done.sessions_ended, 1);
    assert.deepEqual(await counts(db, T), { sessions: 0, refresh: 0, orphan_claims: 0 }, 'finish: the session made during the reset is gone');
    assert.deepEqual(await counts(db, O), { sessions: 1, refresh: 1, orphan_claims: 0 }, 'the Owner keeps their own session');
    assert.deepEqual(await counts(db, C), { sessions: 1, refresh: 1, orphan_claims: 0 }, 'another staff member is not signed out');
    // Refusals end nothing.
    await addSession(db, T, 6, 'aal1');
    await refused(() => begin(db, C, T), '42501');
    await refused(() => begin(db, O, L), 'PT409', 'staff_mfa_target_not_staff');
    assert.equal((await counts(db, T)).sessions, 1);
  } finally { await db.close(); }
});

test('Owner 20/12: late factors removed by the Edge sweep are recorded on the audit row and shown by the log', async () => {
  const { db } = await fixture();
  try {
    // Default 0: the four-argument call still works and the log reads 0.
    const plain = await begin(db, O, T);
    assert.equal((await finish(db, O, plain.reset_id, true, 1)).late_factors_removed, 0);
    // The Edge flow: first finish (nothing late yet), sweep, then the identical finish again carrying the count it removed.
    const swept = await begin(db, O, C);
    assert.equal((await finishLate(db, O, swept.reset_id, true, 1, 0)).late_factors_removed, 0);
    const second = await finishLate(db, O, swept.reset_id, true, 1, 2);
    assert.deepEqual([second.status, second.late_factors_removed], ['completed', 2]);
    const row = (await log(db, O)).find(r => r.id === swept.reset_id);
    assert.equal(row.late_factors_removed, 2);
    assert.equal((await log(db, O)).find(r => r.id === plain.reset_id).late_factors_removed, 0);
    // A repeat with the same count is idempotent; a lower count, or a different outcome, is refused like any mismatching repeat.
    assert.equal((await finishLate(db, O, swept.reset_id, true, 1, 2)).late_factors_removed, 2);
    await refused(() => finishLate(db, O, swept.reset_id, true, 1, 1), 'PT409', 'staff_mfa_reset_not_open');
    await refused(() => finishLate(db, O, swept.reset_id, true, 1, 0), 'PT409', 'staff_mfa_reset_not_open');
    await refused(() => finishLate(db, B, swept.reset_id, true, 1, 2), 'PT409', 'staff_mfa_reset_not_open');
    assert.equal((await log(db, O)).find(r => r.id === swept.reset_id).late_factors_removed, 2);
    await refused(() => finishLate(db, O, swept.reset_id, true, 1, 21), '22023');
    await refused(() => finishLate(db, O, swept.reset_id, true, 1, -1), '22023');
    // The "unknown" upgrade path still works and can carry the count.
    const slow = await begin(db, O, T);
    await age(db, slow.reset_id, 8);
    await log(db, B);
    assert.equal(await statusOf(db, slow.reset_id), 'unknown');
    assert.equal((await finishLate(db, O, slow.reset_id, true, 1, 1)).late_factors_removed, 1);
    assert.equal(await statusOf(db, slow.reset_id), 'completed');
  } finally { await db.close(); }
});

test('partial or unrecorded resets: some devices removed reads "partial", and the log reader closes stale rows as "unknown"', async () => {
  const { db } = await fixture();
  try {
    const partial = await begin(db, O, T);
    assert.equal((await finish(db, O, partial.reset_id, false, 1)).status, 'partial', 'a device was deleted: never "failed"');
    const failed = await begin(db, O, T);
    assert.equal((await finish(db, O, failed.reset_id, false, 0)).status, 'failed');
    const lost = await begin(db, O, C); // its finish never arrives
    const fresh = (await log(db, O)).find(r => r.id === lost.reset_id);
    assert.equal(fresh.status, 'started', 'inside the Edge time limit it is honestly in progress');
    await age(db, lost.reset_id, 11);
    const rows = await log(db, O);
    const closed = rows.find(r => r.id === lost.reset_id);
    assert.equal(closed.status, 'unknown', 'the log never shows "in progress" forever');
    assert.ok(closed.finished_at);
    assert.deepEqual(rows.map(r => r.status).sort(), ['failed', 'partial', 'unknown']);
    await refused(() => finish(db, O, lost.reset_id), 'PT409', 'staff_mfa_reset_not_open'); // past the ten-minute window: stays unknown
  } finally { await db.close(); }
});

test('R2 finding 2: finish ends the target\'s sessions and moves revoke_before whatever the Auth result', async () => {
  const { db } = await fixture();
  try {
    for (const [ok, removed, expected] of [[false, 0, 'failed'], [false, 1, 'partial']]) {
      const started = await begin(db, O, T);
      const before = (await policy(db, T)).revoke_before;
      await addSession(db, T, 10 + removed, 'aal2'); // a sign-in that landed while the factors were being deleted
      const done = await finish(db, O, started.reset_id, ok, removed);
      assert.equal(done.status, expected);
      assert.equal(done.sessions_ended, 1, `${expected}: the session made during the reset is ended`);
      assert.equal((await counts(db, T)).sessions, 0);
      assert.ok(Date.parse((await policy(db, T)).revoke_before) >= Date.parse(before));
    }
  } finally { await db.close(); }
});

test('R2 finding 3: a slow reset stays open past two minutes; a late finish upgrades "unknown"; a repeated identical finish is a success', async () => {
  const { db } = await fixture();
  try {
    // A slow but successful reset (Edge may run 150-400 s): another Owner's log read at six minutes does not close it.
    const slow = await begin(db, O, T);
    await age(db, slow.reset_id, 6);
    await log(db, B);
    assert.equal(await statusOf(db, slow.reset_id), 'started');
    assert.equal((await finish(db, O, slow.reset_id, true, 1)).status, 'completed');
    // Closed as unknown (8 minutes, log read), then the starting Owner's late finish records the true outcome.
    const late = await begin(db, O, C);
    await age(db, late.reset_id, 8);
    await log(db, B);
    assert.equal(await statusOf(db, late.reset_id), 'unknown');
    await refused(() => finish(db, B, late.reset_id, true, 1), 'PT409', 'staff_mfa_reset_not_open'); // never another Owner
    await addSession(db, C, 20, 'aal2');
    const upgraded = await finish(db, O, late.reset_id, true, 1);
    assert.deepEqual([upgraded.status, upgraded.sessions_ended], ['completed', 1]);
    assert.equal(await statusOf(db, late.reset_id), 'completed');
    // A retried finish whose first answer was lost: the identical outcome answers success (and ends sessions again); a different one is refused.
    const again = await finish(db, O, late.reset_id, true, 1);
    assert.deepEqual([again.status, again.finished_at], ['completed', upgraded.finished_at]);
    await refused(() => finish(db, O, late.reset_id, false, 0), 'PT409', 'staff_mfa_reset_not_open');
    await refused(() => finish(db, O, late.reset_id, true, 2), 'PT409', 'staff_mfa_reset_not_open');
    await refused(() => finish(db, B, late.reset_id, true, 1), 'PT409', 'staff_mfa_reset_not_open');
    await addSession(db, C, 21, 'aal2');
    assert.equal(again.sessions_ended, 0);
    assert.equal((await finish(db, O, late.reset_id, true, 1)).sessions_ended, 1, 'a repeat ends a session made after the first finish');
    // Outside the ten-minute window neither an upgrade nor a repeat is accepted.
    await age(db, late.reset_id, 11);
    await refused(() => finish(db, O, late.reset_id, true, 1), 'PT409', 'staff_mfa_reset_not_open');
    const old = await begin(db, O, T);
    await age(db, old.reset_id, 11);
    await log(db, O);
    await refused(() => finish(db, O, old.reset_id, true, 1), 'PT409', 'staff_mfa_reset_not_open');
    assert.equal(await statusOf(db, old.reset_id), 'unknown');
  } finally { await db.close(); }
});
