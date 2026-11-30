// Replays the staging chain, the three X3 migrations of 30/11 (invite opens, practice entries, wellbeing consent 0.2),
// then the R3 candidate LAST, with fictional platform scaffolding:
//   20261130120000_account_sync.sql ("Lưu vào tài khoản": one choice, saved lessons, combined delete; plan 2026-11-30-dong-bo-du-lieu)
// Proves effective privileges (tables locked, RPCs service-only, nothing else changed), the choice gate at the write
// boundary for saved lessons and the journal, X3 learners counting as on (Q2), last-writer-wins with unsave markers,
// the 200 cap, the combined delete, cascade on account deletion, the drift guard and the rollback of the writer patch.
// Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const { assert, read, one, newDb, identity, consent } = require('./support/pglite-chain.cjs');

const later = ['20261023171210_delete_my_account.sql', '20261102173348_reading_publication.sql', '20261102173513_add_glute_body_region.sql',
  '20261108111116_content_foundation.sql', '20261108162119_content_display.sql', '20261109022545_content_publication.sql',
  '20261110175347_content_snapshot_screens.sql', '20261127031613_teacher_control_plane_rpcs.sql', '20261127072022_teacher_invite_account_kind.sql',
  '20261128030007_teacher_course_groups.sql', '20261128043923_teacher_content_tracking.sql', '20261128053426_content_review_shares.sql',
  '20261128190142_owner_teacher_roster.sql', '20261129152639_transfer_content_to_teacher.sql', '20261129153526_teacher_profiles.sql',
  '20261129153729_transfer_reading_units.sql', '20261130030511_invite_open_count.sql', '20261130030555_practice_entries.sql',
  '20261130030610_wellbeing_consent_0_2.sql'];
const candidate = '20261130120000_account_sync.sql';

const id = n => `5a000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const A = id(1), B = id(2), N = id(3), G = id(4);
const entryId = n => `7b000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const newTables = ['account_sync_choice', 'saved_lessons'];
const newRpcs = ['mcy_account_sync_get', 'mcy_account_sync_set', 'mcy_saved_lessons_put', 'mcy_saved_lessons_list', 'mcy_account_data_delete'];
const newHelpers = ['mcy_account_sync_on', 'mcy_account_sync_state'];
const patched = 'public.mcy_practice_entries_save(';

const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const getSync = (db, user) => q(db, 'select public.mcy_account_sync_get($1::uuid) as v', [user]);
const setSync = (db, user, on, copy = 'account-sync-0.1') => q(db, 'select public.mcy_account_sync_set($1::uuid,$2,$3) as v', [user, on, copy]);
const put = (db, user, items) => q(db, 'select public.mcy_saved_lessons_put($1::uuid,$2::jsonb) as v', [user, JSON.stringify(items)]);
const list = (db, user) => q(db, 'select public.mcy_saved_lessons_list($1::uuid) as v', [user]);
const wipe = (db, user) => q(db, 'select public.mcy_account_data_delete($1::uuid) as v', [user]);
const journal = (db, user, entries) => q(db, 'select public.mcy_practice_entries_save($1::uuid,$2::jsonb) as v', [user, JSON.stringify(entries)]);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
const asAdmin = async (db, fn) => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };
const iso = (offsetMs = 0) => new Date(Date.now() + offsetMs).toISOString();
const item = (courseId, lessonId, saved = true, at = iso()) => ({ courseId, lessonId, saved, at });
const today = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
const chut = n => ({ id: entryId(n), day: today(), kind: 'chut', regionId: 'back', watched: 3, total: 4, seconds: 240, outcome: null, recordedAt: iso() });

const isNew = name => [...newTables.map(t => `private.${t}`), ...newRpcs, ...newHelpers].some(n => name.includes(n));
const aclSnapshot = db => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
) s`);
const strip = snap => Object.fromEntries(Object.entries(snap).filter(([k]) => !isNew(k) && !k.startsWith('rel:private.saved_lessons')));
const writerDef = db => q(db, `select pg_get_functiondef('public.mcy_practice_entries_save(uuid,jsonb)'::regprocedure) as v`);

async function grantAll(db, user, wellbeing = 'wellbeing-data-review-0.2') {
  await identity(db, user);
  for (const purpose of ['terms', 'privacy']) await consent(db, purpose);
  if (wellbeing) await db.query('select public.record_my_consent($1,$2,$3,$4,$5,$6)', ['wellbeing_data', 'granted', wellbeing, 'settings', crypto.randomUUID(), 'web']);
  await db.exec('reset role;');
}

async function fixture() {
  const db = await newDb();
  for (const f of later) await db.exec(read(f));
  // Supabase grants new objects to the API roles by default; the candidate must revoke that itself.
  await db.exec('alter default privileges in schema public grant all on functions to anon, authenticated, service_role;');
  await db.exec('alter default privileges in schema private grant all on functions to anon, authenticated, service_role;');
  await db.exec('alter default privileges in schema private grant all on tables to anon, authenticated, service_role;');
  await db.exec('alter default privileges in schema private grant all on sequences to anon, authenticated, service_role;');
  const before = await aclSnapshot(db);
  const writerBefore = await writerDef(db);
  await db.exec(read(candidate));
  const after = await aclSnapshot(db);
  await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'a.fictional@example.test',now()),($2,'b.fictional@example.test',now()),
    ($3,'nowell.fictional@example.test',now()),($4,'guest.fictional@example.test',now())`, [A, B, N, G]);
  await grantAll(db, A);
  await grantAll(db, B);
  await grantAll(db, N, null);
  await db.exec('set role service_role;');
  return { db, before, after, writerBefore };
}

test('the candidate adds two locked tables and five service-only definer RPCs, and changes no other privilege', async () => {
  const { db, before, after } = await fixture();
  try {
    assert.deepEqual(strip(after), strip(before));
    await db.exec('reset role;');
    for (const t of newTables) {
      const r = await one(db, `select c.relrowsecurity as rls, ${['anon', 'authenticated', 'service_role', 'public'].map(role =>
        ['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger'].map(p => `has_table_privilege('${role}', c.oid, '${p}')`).join(' or ')).map((x, i) => `(${x}) as r${i}`).join(', ')}
        from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'private' and c.relname = $1`, [t]);
      assert.deepEqual([r.rls, r.r0, r.r1, r.r2, r.r3], [true, false, false, false, false], t);
      assert.equal((await one(db, `select count(*)::int as n from pg_policies where schemaname = 'private' and tablename = $1`, [t])).n, 0, `${t} has no policy`);
    }
    for (const name of newRpcs) {
      const fn = await one(db, `select p.prosecdef as definer, array_to_string(p.proconfig, ',') as config, p.proacl::text as acl,
        has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as auth,
        has_function_privilege('service_role', p.oid, 'execute') as service
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1`, [name]);
      assert.deepEqual([fn.definer, fn.config, fn.anon, fn.auth, fn.service], [true, 'search_path=""', false, false, true], name);
      assert.equal(/(^|[{,])=X\//.test(fn.acl), false, `PUBLIC has no EXECUTE on ${name}`);
    }
    for (const name of newHelpers) {
      const fn = await one(db, `select array_to_string(p.proconfig, ',') as config,
        has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')
          or has_function_privilege('service_role', p.oid, 'execute') as anyone
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = $1`, [name]);
      assert.deepEqual([fn.config, fn.anyone], ['search_path=""', false], name);
    }
    const writer = after[`fn:public.mcy_practice_entries_save(p_user_id uuid, p_entries jsonb)`];
    assert.equal(writer, before[`fn:public.mcy_practice_entries_save(p_user_id uuid, p_entries jsonb)`], 'patched writer keeps its grants and settings');
    assert.ok(Object.keys(after).some(k => k.startsWith(`fn:${patched}`)));
    await db.exec('set role authenticated;');
    await refused(() => getSync(db, A), '42501');
    await refused(() => put(db, A, [item('gentle', '04')]), '42501');
    await refused(() => one(db, 'select count(*) from private.saved_lessons'), '42501');
    await db.exec('set role anon;');
    await refused(() => wipe(db, A), '42501');
    await refused(() => one(db, 'select count(*) from private.account_sync_choice'), '42501');
  } finally { await db.close(); }
});

test('Q2: an X3 learner counts as on until they choose; without wellbeing consent the default is off', async () => {
  const { db } = await fixture();
  try {
    const a = await getSync(db, A);
    assert.deepEqual([a.enabled, a.explicit, a.journalConsent, a.savedCount, a.journalCount], [true, false, true, 0, 0]);
    const n = await getSync(db, N);
    assert.deepEqual([n.enabled, n.explicit, n.journalConsent], [false, false, false]);
    await refused(() => put(db, N, [item('gentle', '04')]), 'PT409', 'account_sync_off');
    // Turning on syncs saved lessons, but the journal still needs wellbeing consent: the choice never widens it.
    const on = await setSync(db, N, true);
    assert.deepEqual([on.enabled, on.explicit, on.copyVersion], [true, true, 'account-sync-0.1']);
    assert.deepEqual(await put(db, N, [item('gentle', '04')]), { received: 1, applied: 1, savedCount: 1 });
    await refused(() => journal(db, N, [chut(1)]), '42501', 'wellbeing_consent_required');
    // Unknown accounts and bad choices are refused.
    await refused(() => getSync(db, id(99)), '42501', 'account_required');
    await refused(() => setSync(db, null, true), '42501', 'account_required');
    for (const [on2, copy] of [[null, 'account-sync-0.1'], [true, null], [true, 'Account Sync'], [true, ''], [true, 'x'.repeat(41)]]) {
      await refused(() => setSync(db, A, on2, copy), '22023', 'invalid_choice');
    }
  } finally { await db.close(); }
});

test('off stops every upload (saved lessons and journal) but never reading or deleting', async () => {
  const { db } = await fixture();
  try {
    assert.deepEqual(await journal(db, A, [chut(1)]), { saved: 1, created: 1 }, 'X3 learner without a choice keeps syncing');
    assert.deepEqual(await put(db, A, [item('gentle', '04'), item('poses', 'warrior-2')]), { received: 2, applied: 2, savedCount: 2 });
    const off = await setSync(db, A, false);
    assert.deepEqual([off.enabled, off.explicit, off.savedCount, off.journalCount], [false, true, 2, 1]);
    await refused(() => put(db, A, [item('gentle', '05')]), 'PT409', 'account_sync_off');
    await refused(() => journal(db, A, [chut(2)]), 'PT409', 'account_sync_off');
    assert.equal((await list(db, A)).items.length, 2, 'own saved lessons stay readable');
    // B is not touched by A's choice.
    assert.deepEqual(await journal(db, B, [chut(3)]), { saved: 1, created: 1 });
    assert.deepEqual((await list(db, B)).items, []);
    // "Xóa dữ liệu đã lưu" works while off and keeps the choice.
    assert.deepEqual(await wipe(db, A), { savedDeleted: 2, journalDeleted: 1 });
    const left = await asAdmin(db, () => one(db, `select (select count(*) from private.saved_lessons where user_id = $1)::int as s,
      (select count(*) from private.practice_entries where user_id = $1)::int as j, (select count(*) from private.practice_entries where user_id = $2)::int as b,
      (select enabled from private.account_sync_choice where user_id = $1) as en`, [A, B]));
    assert.deepEqual([left.s, left.j, left.b, left.en], [0, 0, 1, false]);
    // Delete works without any consent too; back on, uploads resume.
    assert.deepEqual(await wipe(db, N), { savedDeleted: 0, journalDeleted: 0 });
    await setSync(db, A, true);
    assert.deepEqual(await journal(db, A, [chut(4)]), { saved: 1, created: 1 });
  } finally { await db.close(); }
});

test('Q5: last writer wins by device time; unsave markers reach other devices and expire after 90 days', async () => {
  const { db } = await fixture();
  try {
    const t0 = iso(-3600_000), t1 = iso(-1800_000), t2 = iso(-60_000);
    assert.deepEqual(await put(db, A, [item('gentle', '04', true, t1)]), { received: 1, applied: 1, savedCount: 1 });
    assert.deepEqual(await put(db, A, [item('gentle', '04', false, t0)]), { received: 1, applied: 0, savedCount: 1 }, 'an older unsave loses');
    assert.deepEqual(await put(db, A, [item('gentle', '04', true, t1)]), { received: 1, applied: 0, savedCount: 1 }, 'a retry changes nothing');
    assert.deepEqual(await put(db, A, [item('gentle', '04', false, t2)]), { received: 1, applied: 1, savedCount: 0 }, 'a newer unsave wins');
    const items = (await list(db, A)).items;
    assert.equal(items.length, 1);
    assert.deepEqual([items[0].courseId, items[0].lessonId, items[0].saved], ['gentle', '04', false]);
    assert.deepEqual(Object.keys(items[0]).sort(), ['at', 'courseId', 'lessonId', 'saved']);
    // A clock far ahead is clamped to now + 1 day, so it cannot pin a lesson for ever.
    await put(db, A, [item('poses', 'tree', true, '2099-01-01T00:00:00Z')]);
    const stored = await asAdmin(db, () => one(db, `select changed_at <= now() + interval '1 day' as ok from private.saved_lessons where user_id = $1 and lesson_id = 'tree'`, [A]));
    assert.equal(stored.ok, true);
    // Markers older than 90 days disappear on the next list; saved rows stay however old.
    await asAdmin(db, () => db.query(`update private.saved_lessons set changed_at = now() - interval '100 days' where user_id = $1`, [A]));
    const after = (await list(db, A)).items;
    assert.deepEqual(after.map(i => [i.lessonId, i.saved]), [['tree', true]]);
  } finally { await db.close(); }
});

test('shape is checked, a batch fails whole, at most 20 per call and 200 saved per account', async () => {
  const { db } = await fixture();
  try {
    const bads = [[], 'x', [null], ['gentle'], [{ ...item('gentle', '04'), note: 'free text' }], [item('gen tle', '04')], [item('gentle', 'bài-1')],
      [item('x'.repeat(41), '04')], [item(4, '04')], [{ ...item('gentle', '04'), saved: 'true' }], [item('gentle', '04', true, 'yesterday')],
      [item('gentle', '04', true, '2026-11-30')], [item('gentle', '04', true, '2026-11-30T10:00:00')], [item('gentle', '04', true, '2026-13-40T10:00:00Z')],
      [item('gentle', '04', true, '2019-01-01T00:00:00Z')], [{ courseId: 'gentle', lessonId: '04', saved: true }],
      Array.from({ length: 21 }, (_, i) => item('gentle', `l${i}`))];
    for (const [index, bad] of bads.entries()) await assert.rejects(() => put(db, A, bad), e => e.code === '22023' && e.message === 'invalid_items', `bad #${index}`);
    await refused(() => put(db, A, [item('gentle', '04'), item('gentle', 'bad id')]), '22023', 'invalid_items');
    assert.deepEqual((await list(db, A)).items, [], 'nothing from a refused batch is kept');
    assert.deepEqual(await put(db, A, Array.from({ length: 20 }, (_, i) => item('poses', `p${i}`, true, '2026-11-30T10:00:00+07:00'))), { received: 20, applied: 20, savedCount: 20 });
    await asAdmin(db, () => db.query(`insert into private.saved_lessons(user_id, course_id, lesson_id, saved, changed_at)
      select $1, 'bulk', 'b' || g, true, now() from generate_series(1, 180) g`, [A]));
    await refused(() => put(db, A, [item('gentle', 'one-more')]), 'PT429', 'saved_limit_reached');
    assert.deepEqual(await put(db, A, [item('bulk', 'b1', false)]), { received: 1, applied: 1, savedCount: 199 }, 'unsaving under the cap still works');
    assert.deepEqual(await put(db, A, [item('gentle', 'one-more')]), { received: 1, applied: 1, savedCount: 200 });
  } finally { await db.close(); }
});

test('account deletion cascades, the drift guard refuses a re-run, and the writer patch rolls back cleanly', async () => {
  const { db, writerBefore } = await fixture();
  try {
    await setSync(db, A, true);
    await put(db, A, [item('gentle', '04')]);
    await put(db, B, [item('gentle', '04')]);
    await identity(db, A);
    await db.query("select public.delete_my_account('DELETE_MY_ACCOUNT')");
    await db.exec('reset role;');
    const left = await one(db, `select (select count(*) from private.saved_lessons where user_id = $1)::int as a, (select count(*) from private.saved_lessons where user_id = $2)::int as b,
      (select count(*) from private.account_sync_choice where user_id = $1)::int as c`, [A, B]);
    assert.deepEqual([left.a, left.b, left.c], [0, 1, 0]);

    await assert.rejects(() => db.exec(read(candidate)), /already exists|drift guard/);
    // The patch alone, re-run against the patched writer, is refused by the guard.
    const patchOnly = read(candidate).slice(read(candidate).indexOf('do $migration$'));
    await assert.rejects(() => db.exec(patchOnly), /drift guard/);

    // Rollback: remove the inserted check, then drop the new objects; the writer is byte-identical to before.
    const now = await writerDef(db);
    const inserted = `if exists (select 1 from private.account_sync_choice c where c.user_id = p_user_id and not c.enabled) then raise exception using errcode = 'PT409', message = 'account_sync_off'; end if; `;
    assert.equal(now.split(inserted).length, 2, 'the check was inserted exactly once');
    await db.exec(now.split(inserted).join(''));
    await db.exec(`drop function public.mcy_account_data_delete(uuid), public.mcy_saved_lessons_list(uuid), public.mcy_saved_lessons_put(uuid, jsonb),
      public.mcy_account_sync_set(uuid, boolean, text), public.mcy_account_sync_get(uuid), private.mcy_account_sync_state(uuid), private.mcy_account_sync_on(uuid);
      drop table private.saved_lessons, private.account_sync_choice;`);
    assert.equal(await writerDef(db), writerBefore);
    await db.exec('set role service_role;');
    assert.deepEqual(await journal(db, B, [chut(9)]), { saved: 1, created: 1 }, 'the X3 writer works after rollback');
  } finally { await db.close(); }
});
