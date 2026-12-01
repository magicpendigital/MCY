// Replays the staging chain up to R3 (20261130173337_account_sync.sql), then the candidate LAST, with fictional
// platform scaffolding:
//   20261201090000_saved_lessons_by_account.sql (bài đã lưu theo tài khoản; plan 2026-12-01-bai-da-luu-tai-khoan)
// Proves: saved lessons are accepted for any authenticated actor without a choice or wellbeing consent; old choices are
// gone (Q6) and the choice can no longer be set; the journal again needs wellbeing consent 0.2 only (no account_sync_off);
// effective privileges are unchanged; anon/authenticated stay refused; the drift guard refuses a re-run; rollback restores
// the R3 writer byte for byte. Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite.
const { test } = require('node:test');
const { assert, read, one, newDb, identity, consent } = require('./support/pglite-chain.cjs');

const chain = ['20261023171210_delete_my_account.sql', '20261102173348_reading_publication.sql', '20261102173513_add_glute_body_region.sql',
  '20261108111116_content_foundation.sql', '20261108162119_content_display.sql', '20261109022545_content_publication.sql',
  '20261110175347_content_snapshot_screens.sql', '20261127031613_teacher_control_plane_rpcs.sql', '20261127072022_teacher_invite_account_kind.sql',
  '20261128030007_teacher_course_groups.sql', '20261128043923_teacher_content_tracking.sql', '20261128053426_content_review_shares.sql',
  '20261128190142_owner_teacher_roster.sql', '20261129152639_transfer_content_to_teacher.sql', '20261129153526_teacher_profiles.sql',
  '20261129153729_transfer_reading_units.sql', '20261130030511_invite_open_count.sql', '20261130030555_practice_entries.sql',
  '20261130030610_wellbeing_consent_0_2.sql', '20261130173337_account_sync.sql'];
const candidate = '20261201090000_saved_lessons_by_account.sql';

const id = n => `5b000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const A = id(1), B = id(2), N = id(3);
const entryId = n => `7c000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const setSync = (db, user, on, copy = 'account-sync-0.1') => q(db, 'select public.mcy_account_sync_set($1::uuid,$2,$3) as v', [user, on, copy]);
const getSync = (db, user) => q(db, 'select public.mcy_account_sync_get($1::uuid) as v', [user]);
const put = (db, user, items) => q(db, 'select public.mcy_saved_lessons_put($1::uuid,$2::jsonb) as v', [user, JSON.stringify(items)]);
const list = (db, user) => q(db, 'select public.mcy_saved_lessons_list($1::uuid) as v', [user]);
const journal = (db, user, entries) => q(db, 'select public.mcy_practice_entries_save($1::uuid,$2::jsonb) as v', [user, JSON.stringify(entries)]);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
const asAdmin = async (db, fn) => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };
const iso = (offsetMs = 0) => new Date(Date.now() + offsetMs).toISOString();
const item = (courseId, lessonId, saved = true, at = iso()) => ({ courseId, lessonId, saved, at });
const today = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
const chut = n => ({ id: entryId(n), day: today(), kind: 'chut', regionId: 'back', watched: 3, total: 4, seconds: 240, outcome: null, recordedAt: iso() });
const inserted = `if exists (select 1 from private.account_sync_choice c where c.user_id = p_user_id and not c.enabled) then raise exception using errcode = 'PT409', message = 'account_sync_off'; end if; `;

const aclSnapshot = db => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
) s`);
const writerDef = db => q(db, `select pg_get_functiondef('public.mcy_practice_entries_save(uuid,jsonb)'::regprocedure) as v`);
const fnDef = (db, sig) => q(db, `select pg_get_functiondef($1::regprocedure) as v`, [sig]);

async function grantAll(db, user, wellbeing = 'wellbeing-data-review-0.2') {
  await identity(db, user);
  for (const purpose of ['terms', 'privacy']) await consent(db, purpose);
  if (wellbeing) await db.query('select public.record_my_consent($1,$2,$3,$4,$5,$6)', ['wellbeing_data', 'granted', wellbeing, 'settings', crypto.randomUUID(), 'web']);
  await db.exec('reset role;');
}

async function fixture() {
  const db = await newDb();
  for (const f of chain) await db.exec(read(f));
  // Supabase grants new objects to the API roles by default; a replaced function must not pick those up.
  await db.exec('alter default privileges in schema public grant all on functions to anon, authenticated, service_role;');
  await db.exec('alter default privileges in schema private grant all on functions to anon, authenticated, service_role;');
  await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'a.fictional@example.test',now()),($2,'b.fictional@example.test',now()),
    ($3,'nowell.fictional@example.test',now())`, [A, B, N]);
  await grantAll(db, A);
  await grantAll(db, B);
  await grantAll(db, N, null);
  // R3 state on staging: one account turned the choice off, another on.
  await db.exec('set role service_role;');
  await setSync(db, A, false);
  await setSync(db, N, true);
  await put(db, N, [item('gentle', '01')]);
  await db.exec('reset role;');
  const before = await aclSnapshot(db);
  const writerBefore = await writerDef(db);
  const r3 = { on: await fnDef(db, 'private.mcy_account_sync_on(uuid)'), set: await fnDef(db, 'public.mcy_account_sync_set(uuid,boolean,text)') };
  await db.exec(read(candidate));
  const after = await aclSnapshot(db);
  await db.exec('set role service_role;');
  return { db, before, after, writerBefore, r3 };
}

test('the candidate changes no privilege, keeps definer settings and stays closed to anon and authenticated', async () => {
  const { db, before, after } = await fixture();
  try {
    assert.deepEqual(after, before);
    await db.exec('reset role;');
    for (const name of ['mcy_saved_lessons_put', 'mcy_account_sync_set', 'mcy_practice_entries_save']) {
      const fn = await one(db, `select p.prosecdef as definer, array_to_string(p.proconfig, ',') as config,
        has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as auth,
        has_function_privilege('service_role', p.oid, 'execute') as service
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1`, [name]);
      assert.deepEqual([fn.definer, fn.config, fn.anon, fn.auth, fn.service], [true, 'search_path=""', false, false, true], name);
    }
    const helper = await one(db, `select has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')
      or has_function_privilege('service_role', p.oid, 'execute') as anyone, array_to_string(p.proconfig, ',') as config
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = 'mcy_account_sync_on'`);
    assert.deepEqual([helper.anyone, helper.config], [false, 'search_path=""']);
    await db.exec('set role authenticated;');
    await refused(() => put(db, A, [item('gentle', '04')]), '42501');
    await refused(() => one(db, 'select count(*) from private.saved_lessons'), '42501');
    await db.exec('set role anon;');
    await refused(() => put(db, A, [item('gentle', '04')]), '42501');
    await refused(() => journal(db, A, [chut(1)]), '42501');
  } finally { await db.close(); }
});

test('Q6: old choices are gone; saved lessons need only the account, with or without wellbeing consent', async () => {
  const { db } = await fixture();
  try {
    const count = await asAdmin(db, () => one(db, 'select count(*)::int as n from private.account_sync_choice'));
    assert.equal(count.n, 0);
    // A had turned it off in R3: saving now works without asking again.
    assert.deepEqual(await put(db, A, [item('gentle', '04')]), { received: 1, applied: 1, savedCount: 1 });
    // N has no wellbeing consent: saved lessons still go to the account.
    assert.deepEqual(await put(db, N, [item('gentle', '02')]), { received: 1, applied: 1, savedCount: 2 });
    assert.equal((await list(db, N)).items.length, 2, 'saved lessons from R3 are kept');
    assert.equal((await getSync(db, N)).enabled, true);
    // The choice cannot be set any more; unknown accounts are still refused first.
    await refused(() => setSync(db, A, false), '22023', 'account_sync_retired');
    await refused(() => setSync(db, A, true), '22023', 'account_sync_retired');
    await refused(() => setSync(db, id(99), false), '42501', 'account_required');
    await refused(() => put(db, id(99), [item('gentle', '04')]), '42501', 'account_required');
    assert.equal((await asAdmin(db, () => one(db, 'select count(*)::int as n from private.account_sync_choice'))).n, 0);
    // Shape checks and the 200 cap are unchanged.
    await refused(() => put(db, A, [{ ...item('gentle', '05'), note: 'free text' }]), '22023', 'invalid_items');
    await asAdmin(db, () => db.query(`insert into private.saved_lessons(user_id, course_id, lesson_id, saved, changed_at)
      select $1, 'bulk', 'b' || g, true, now() from generate_series(1, 199) g`, [A]));
    await refused(() => put(db, A, [item('gentle', 'one-more')]), 'PT429', 'saved_limit_reached');
  } finally { await db.close(); }
});

test('the journal needs wellbeing consent 0.2 and nothing else', async () => {
  const { db, writerBefore } = await fixture();
  try {
    const writer = await writerDef(db);
    assert.equal(writer.includes('account_sync_off'), false);
    assert.equal(writer.includes('if not private.mcy_practice_consent_ok(p_user_id) then'), true);
    assert.equal(writer, writerBefore.split(inserted).join(''), 'only the inserted check was removed');
    assert.deepEqual(await journal(db, A, [chut(1)]), { saved: 1, created: 1 }, 'A (off in R3) syncs the journal again under consent');
    await refused(() => journal(db, N, [chut(2)]), '42501', 'wellbeing_consent_required');
    // B is untouched.
    assert.deepEqual(await journal(db, B, [chut(3)]), { saved: 1, created: 1 });
  } finally { await db.close(); }
});

test('the drift guard refuses a re-run, and rollback restores the R3 functions and writer byte for byte', async () => {
  const { db, writerBefore, r3 } = await fixture();
  try {
    await db.exec('reset role;');
    const guard = read(candidate).slice(read(candidate).indexOf('do $migration$'));
    await assert.rejects(() => db.exec(guard), /drift guard/);
    // Rollback: put the R3 check back before the consent anchor and restore the two R3 functions.
    const anchor = 'if not private.mcy_practice_consent_ok(p_user_id) then';
    const now = await writerDef(db);
    assert.equal(now.split(anchor).length, 2);
    await db.exec(now.replace(anchor, inserted + anchor));
    await db.exec(r3.on);
    await db.exec(r3.set);
    assert.equal(await writerDef(db), writerBefore);
    assert.equal(await fnDef(db, 'private.mcy_account_sync_on(uuid)'), r3.on);
    assert.equal(await fnDef(db, 'public.mcy_account_sync_set(uuid,boolean,text)'), r3.set);
    await db.exec('set role service_role;');
    // After rollback the R3 rule is back: without a choice and without consent, N is off.
    await refused(() => put(db, N, [item('gentle', '09')]), 'PT409', 'account_sync_off');
  } finally { await db.close(); }
});
