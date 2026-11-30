// Replays the migration chain applied on mcy-staging (through 20261129153729, transfer reading units) and then the two
// candidates of 30/11 LAST, with fictional platform scaffolding:
//   20261130100000_invite_open_count.sql  (X2b: anonymous invite-link count, written only by the public Edge `invite-open`)
//   20261130100100_practice_entries.sql   (X3: practice sessions and answers follow the account, wellbeing consent required)
//   20261130100200_wellbeing_consent_0_2.sql (wellbeing consent 0.2: practice needs 0.2, check-ins accept 0.1 or 0.2)
// Proves effective privileges (tables locked, RPCs service-only), the count limits, the consent gate, idempotent saves,
// the answer-only update, the daily cap, 12-month retention, learner delete and cascade on account deletion.
// Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const { assert, read, one, newDb, identity, consent, saveCheckin } = require('./support/pglite-chain.cjs');

const later = ['20261023171210_delete_my_account.sql', '20261102173348_reading_publication.sql', '20261102173513_add_glute_body_region.sql',
  '20261108111116_content_foundation.sql', '20261108162119_content_display.sql', '20261109022545_content_publication.sql',
  '20261110175347_content_snapshot_screens.sql', '20261127031613_teacher_control_plane_rpcs.sql', '20261127072022_teacher_invite_account_kind.sql',
  '20261128030007_teacher_course_groups.sql', '20261128043923_teacher_content_tracking.sql', '20261128053426_content_review_shares.sql',
  '20261128190142_owner_teacher_roster.sql', '20261129152639_transfer_content_to_teacher.sql', '20261129153526_teacher_profiles.sql',
  '20261129153729_transfer_reading_units.sql'];
const candidates = ['20261130100000_invite_open_count.sql', '20261130100100_practice_entries.sql', '20261130100200_wellbeing_consent_0_2.sql'];

const id = n => `59000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const A = id(1), B = id(2), G = id(3);
const entryId = n => `7a000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const newTables = ['invite_opens', 'practice_entries'];
const newRpcs = ['mcy_record_invite_open', 'mcy_practice_entries_save', 'mcy_practice_entries_list', 'mcy_practice_entries_delete'];
const newHelpers = ['mcy_practice_consent_ok', 'mcy_practice_actor', 'mcy_practice_entry_json'];

const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const open = (db, topic, kind, code) => q(db, 'select public.mcy_record_invite_open($1,$2,$3) as v', [topic, kind, code]);
const save = (db, user, entries) => q(db, 'select public.mcy_practice_entries_save($1::uuid,$2::jsonb) as v', [user, JSON.stringify(entries)]);
const list = (db, user, since = null) => q(db, 'select public.mcy_practice_entries_list($1::uuid,$2::date) as v', [user, since]);
const wipe = (db, user) => q(db, 'select public.mcy_practice_entries_delete($1::uuid) as v', [user]);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
const today = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
const chut = (n, over = {}) => ({ id: entryId(n), day: today(), kind: 'chut', regionId: 'back', watched: 3, total: 4, seconds: 240,
  outcome: null, recordedAt: new Date().toISOString(), ...over });
const lesson = (n, over = {}) => ({ id: entryId(n), day: today(), kind: 'lesson', regionId: null, watched: 0, total: 0, seconds: 0,
  outcome: 'better', recordedAt: new Date().toISOString(), ...over });
const asAdmin = async (db, fn) => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };

const isNew = name => [...newTables.map(t => `private.${t}`), ...newRpcs, ...newHelpers].some(n => name.includes(n));
const aclSnapshot = db => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
) s`);
const strip = snap => Object.fromEntries(Object.entries(snap).filter(([k]) => !isNew(k)));

const grantWellbeing = (db, version) => db.query('select public.record_my_consent($1,$2,$3,$4,$5,$6)', ['wellbeing_data', 'granted', version, 'settings', crypto.randomUUID(), 'web']);

async function grantAll(db, user, wellbeing = 'wellbeing-data-review-0.2') {
  await identity(db, user);
  for (const purpose of ['terms', 'privacy']) await consent(db, purpose);
  if (wellbeing) await grantWellbeing(db, wellbeing);
  await db.exec('reset role;');
}

async function fixture() {
  const db = await newDb();
  for (const f of later) await db.exec(read(f));
  // Supabase grants new functions to the API roles by default; the candidates must revoke that themselves.
  await db.exec('alter default privileges in schema public grant all on functions to anon, authenticated, service_role;');
  await db.exec('alter default privileges in schema private grant all on functions to anon, authenticated, service_role;');
  await db.exec('alter default privileges in schema private grant all on tables to anon, authenticated, service_role;');
  await db.exec('alter default privileges in schema private grant all on sequences to anon, authenticated, service_role;');
  const before = await aclSnapshot(db);
  for (const f of candidates) await db.exec(read(f));
  const after = await aclSnapshot(db);
  await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'a.fictional@example.test',now()),($2,'b.fictional@example.test',now()),
    ($3,'guest.fictional@example.test',now())`, [A, B, G]);
  await grantAll(db, A);
  await grantAll(db, B);
  await db.exec('set role service_role;');
  return { db, before, after };
}

test('the candidates add two locked private tables and four service-only definer RPCs, and change nothing else', async () => {
  const { db, before, after } = await fixture();
  try {
    assert.deepEqual(strip(after), before);
    await db.exec('reset role;');
    for (const t of newTables) {
      const r = await one(db, `select c.relrowsecurity as rls, ${['anon', 'authenticated', 'service_role', 'public'].map(role =>
        ['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger'].map(p => `has_table_privilege('${role}', c.oid, '${p}')`).join(' or ')).map((x, i) => `(${x}) as r${i}`).join(', ')}
        from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'private' and c.relname = $1`, [t]);
      assert.deepEqual([r.rls, r.r0, r.r1, r.r2, r.r3], [true, false, false, false, false], t);
      const pol = await one(db, `select count(*)::int as n from pg_policies where schemaname = 'private' and tablename = $1`, [t]);
      assert.equal(pol.n, 0, `${t} has no policy`);
    }
    const seq = await one(db, `select ${['anon', 'authenticated', 'service_role'].map(role => `has_sequence_privilege('${role}', 'private.invite_opens_id_seq', 'usage') or has_sequence_privilege('${role}', 'private.invite_opens_id_seq', 'select') or has_sequence_privilege('${role}', 'private.invite_opens_id_seq', 'update')`).join(' or ')} as v`);
    assert.equal(seq.v, false, 'nobody but the owner touches the identity sequence');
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
    await db.exec('set role authenticated;');
    await refused(() => open(db, 'lung', 's1', 'ab12cd34'), '42501');
    await refused(() => list(db, A), '42501');
    await refused(() => one(db, 'select count(*) from private.practice_entries'), '42501');
    await db.exec('set role anon;');
    await refused(() => open(db, 'lung', 's1', 'ab12cd34'), '42501');
    await refused(() => save(db, A, [chut(1)]), '42501');
    await refused(() => one(db, 'select count(*) from private.invite_opens'), '42501');
  } finally { await db.close(); }
});

test('X2b: an opening is counted once per code per 10 minutes, values are checked, and the day has a cap', async () => {
  const { db } = await fixture();
  try {
    assert.deepEqual(await open(db, 'co-vai', 's4', 'ab12cd34'), { recorded: true });
    assert.deepEqual(await open(db, 'co-vai', 's4', 'ab12cd34'), { recorded: false, reason: 'recent' });
    assert.deepEqual(await open(db, 'lung', 's1', 'zz99yy88'), { recorded: true });
    for (const bad of [['cổ', 's1', 'ab12cd34'], ['lung', 's2', 'ab12cd34'], ['lung', 's1', 'AB12CD34'], ['lung', 's1', 'ab12cd3'], [null, 's1', 'ab12cd34'], ['lung', null, 'ab12cd34'], ['lung', 's1', null]]) {
      await refused(() => open(db, ...bad), '22023', 'invalid_invite_open');
    }
    const rows = await asAdmin(db, () => db.query('select topic, kind, code, opened_on is not null as dated from private.invite_opens order by id'));
    assert.deepEqual(rows.rows, [{ topic: 'co-vai', kind: 's4', code: 'ab12cd34', dated: true }, { topic: 'lung', kind: 's1', code: 'zz99yy88', dated: true }]);
    const columns = await asAdmin(db, () => db.query(`select column_name from information_schema.columns where table_schema = 'private' and table_name = 'invite_opens' order by ordinal_position`));
    assert.deepEqual(columns.rows.map(r => r.column_name), ['id', 'opened_on', 'topic', 'kind', 'code', 'created_at'], 'no IP, user agent or user id column');
    // Older than 10 minutes: the same code counts again.
    await asAdmin(db, () => db.query(`update private.invite_opens set created_at = now() - interval '11 minutes' where code = 'ab12cd34'`));
    assert.deepEqual(await open(db, 'co-vai', 's4', 'ab12cd34'), { recorded: true });
    // The daily cap: 2,000 rows today stop further writes.
    await asAdmin(db, () => db.query(`insert into private.invite_opens(opened_on, topic, kind, code)
      select (now() at time zone 'Asia/Ho_Chi_Minh')::date, 'lung', 's1', lpad(g::text, 8, '0') from generate_series(1, 1997) g`));
    assert.deepEqual(await open(db, 'lung', 's1', 'cap00001'), { recorded: false, reason: 'daily_cap' });
  } finally { await db.close(); }
});

test('X3: saving needs current wellbeing consent; repeats are idempotent and only the answer can change later', async () => {
  const { db } = await fixture();
  try {
    await refused(() => save(db, G, [chut(1)]), '42501', 'wellbeing_consent_required');
    await refused(() => list(db, G), '42501', 'wellbeing_consent_required');
    await refused(() => save(db, id(99), [chut(1)]), '42501', 'account_required');
    await refused(() => save(db, null, [chut(1)]), '42501', 'account_required');

    assert.deepEqual(await save(db, A, [chut(1), lesson(2, { outcome: 'skipped' })]), { saved: 2, created: 2 });
    assert.deepEqual(await save(db, A, [chut(1), lesson(2, { outcome: 'skipped' })]), { saved: 2, created: 0 }, 'a retried batch adds nothing');
    // The end screen answers after the session was recorded: only the outcome changes, nothing else is overwritten.
    assert.deepEqual(await save(db, A, [chut(1, { outcome: 'better', watched: 1, total: 1, seconds: 5, regionId: 'hips-legs' })]), { saved: 1, created: 0 });
    const mine = (await list(db, A)).entries;
    const first = mine.find(e => e.id === entryId(1));
    assert.deepEqual([first.outcome, first.watched, first.total, first.seconds, first.regionId, first.kind], ['better', 3, 4, 240, 'back', 'chut']);
    assert.equal(mine.length, 2);
    assert.deepEqual(Object.keys(first).sort(), ['day', 'id', 'kind', 'outcome', 'recordedAt', 'regionId', 'seconds', 'total', 'watched']);
    // Another account sees nothing of A, and the same device id under B is B's own row.
    assert.deepEqual((await list(db, B)).entries, []);
    assert.deepEqual(await save(db, B, [chut(1)]), { saved: 1, created: 1 });
    assert.equal((await list(db, A)).entries.find(e => e.id === entryId(1)).outcome, 'better');

    // Withdrawing wellbeing consent stops reads and writes at once.
    await identity(db, A);
    await db.query('select public.record_my_consent($1,$2,$3,$4,$5,$6)', ['wellbeing_data', 'revoked', 'wellbeing-data-review-0.2', 'settings', crypto.randomUUID(), 'web']);
    await db.exec('set role service_role;');
    await refused(() => save(db, A, [chut(3)]), '42501', 'wellbeing_consent_required');
    await refused(() => list(db, A), '42501', 'wellbeing_consent_required');
    // Deleting still works without consent.
    assert.deepEqual(await wipe(db, A), { deleted: 2 });
    assert.equal((await asAdmin(db, () => one(db, 'select count(*)::int as n from private.practice_entries where user_id = $1', [A]))).n, 0);
  } finally { await db.close(); }
});

test('X3: shape, values and dates are checked; at most 20 per call', async () => {
  const { db } = await fixture();
  try {
    const old = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
    const future = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    const bads = [
      [], 'x', [chut(1, { note: 'free text' })], [chut(1, { id: 'not-a-uuid' })], [chut(1, { id: entryId(1).toUpperCase() })], [chut(1, { day: '2026-13-40' })],
      [chut(1, { day: old })], [chut(1, { day: future })], [chut(1, { kind: 'class' })], [chut(1, { kind: 3 })], [chut(1, { regionId: 'face' })], [chut(1, { regionId: 7 })],
      [chut(1, { watched: 0 })], [chut(1, { watched: 5, total: 4 })], [chut(1, { watched: 1.5 })], [chut(1, { watched: '3' })], [chut(1, { seconds: -1 })],
      [chut(1, { seconds: 90000 })], [chut(1, { outcome: 'cured' })], [chut(1, { outcome: 1 })], [chut(1, { recordedAt: 'yesterday' })], [chut(1, { recordedAt: 'infinity' })], [chut(1, { recordedAt: '2026-11-30' })], [chut(1, { recordedAt: null })],
      [lesson(2, { regionId: 'back' })], [lesson(2, { watched: 1, total: 1 })], [lesson(2, { seconds: 30 })], ['entry'], [null],
      Array.from({ length: 21 }, (_, i) => chut(100 + i)),
    ];
    for (const [index, bad] of bads.entries()) await assert.rejects(() => save(db, A, bad), e => e.code === '22023' && e.message === 'invalid_entries', `bad #${index}`);
    assert.equal((await list(db, A)).entries.length, 0, 'nothing from a refused batch is kept');
    // A batch fails as a whole: one bad entry keeps the good ones out too.
    await refused(() => save(db, A, [chut(1), chut(2, { outcome: 'cured' })]), '22023', 'invalid_entries');
    assert.equal((await list(db, A)).entries.length, 0);
    assert.deepEqual(await save(db, A, Array.from({ length: 20 }, (_, i) => chut(200 + i, { regionId: null, outcome: 'uncertain' }))), { saved: 20, created: 20 });
  } finally { await db.close(); }
});

test('X3: 200 new rows a day, 12 months kept, list window, and the account deletion cascades', async () => {
  const { db } = await fixture();
  try {
    await asAdmin(db, () => db.query(`insert into private.practice_entries(user_id, id, day, kind, region_id, watched, total, seconds, recorded_at)
      select $1, gen_random_uuid(), (now() at time zone 'Asia/Ho_Chi_Minh')::date, 'chut', null, 1, 1, 10, now() from generate_series(1, 199)`, [A]));
    assert.deepEqual(await save(db, A, [chut(1)]), { saved: 1, created: 1 });
    await refused(() => save(db, A, [chut(2)]), 'PT429', 'practice_limit_reached');
    assert.deepEqual(await save(db, A, [chut(1, { outcome: 'worse' })]), { saved: 1, created: 0 }, 'answering a known session is not a new row');

    // Rows older than 12 months go on the next save; list defaults to 8 weeks and never reaches past 12 months.
    await asAdmin(db, () => db.query(`delete from private.practice_entries where user_id = $1 and id <> $2`, [A, entryId(1)]));
    await asAdmin(db, () => db.query(`insert into private.practice_entries(user_id, id, day, kind, region_id, watched, total, seconds, recorded_at) values
      ($1, $2, (now() at time zone 'Asia/Ho_Chi_Minh')::date - 400, 'chut', 'back', 1, 1, 10, now() - interval '400 days'),
      ($1, $3, (now() at time zone 'Asia/Ho_Chi_Minh')::date - 100, 'chut', 'back', 1, 1, 10, now() - interval '100 days')`, [A, entryId(7), entryId(8)]));
    assert.deepEqual((await list(db, A)).entries.map(e => e.id), [entryId(1)], 'default window: 8 weeks');
    assert.deepEqual((await list(db, A, '2000-01-01')).entries.map(e => e.id), [entryId(1), entryId(8)], 'never past 12 months');
    await save(db, A, [lesson(9)]);
    assert.equal((await asAdmin(db, () => one(db, 'select count(*)::int as n from private.practice_entries where id = $1', [entryId(7)]))).n, 0, 'older than 12 months removed');

    // Account deletion (public.delete_my_account) removes every row through the foreign key.
    await save(db, B, [chut(30)]);
    await identity(db, A);
    await db.query("select public.delete_my_account('DELETE_MY_ACCOUNT')");
    await db.exec('reset role;');
    const left = await one(db, 'select count(*) filter (where user_id = $1)::int as a, count(*) filter (where user_id = $2)::int as b from private.practice_entries', [A, B]);
    assert.deepEqual([left.a, left.b], [0, 1]);
  } finally { await db.close(); }
});

test('wellbeing consent 0.2: practice sync needs 0.2; check-in saves accept the 0.1 or 0.2 grant and nothing else', async () => {
  const { db } = await fixture();
  const O = id(4), N = id(5);
  try {
    await db.exec('reset role;');
    await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'old.fictional@example.test',now()),($2,'none.fictional@example.test',now())`, [O, N]);
    await grantAll(db, O, 'wellbeing-data-review-0.1');
    await grantAll(db, N, null);
    await db.exec('set role service_role;');
    await refused(() => save(db, O, [chut(40)]), '42501', 'wellbeing_consent_required');
    await refused(() => list(db, O), '42501', 'wellbeing_consent_required');
    assert.deepEqual(await save(db, A, [chut(41)]), { saved: 1, created: 1 });
    // Check-ins: an older app build (0.1) and the current one (0.2) both still save; no wellbeing grant is refused.
    for (const [user, key] of [[O, 'old-build-key-0001'], [A, 'new-build-key-0001']]) {
      await identity(db, user);
      assert.ok((await saveCheckin(db, user, key)).checkin_id);
    }
    await identity(db, N);
    await assert.rejects(() => saveCheckin(db, N, 'no-consent-key-01'), e => e.code === '42501');
    await identity(db, O);
    await db.query('select public.record_my_consent($1,$2,$3,$4,$5,$6)', ['wellbeing_data', 'revoked', 'wellbeing-data-review-0.1', 'settings', crypto.randomUUID(), 'web']);
    await assert.rejects(() => saveCheckin(db, O, 'old-build-key-0002'), e => e.code === '42501');
    // The drift guard refuses a changed writer.
    await db.exec('reset role;');
    await assert.rejects(() => db.exec(read('20261130100200_wellbeing_consent_0_2.sql')), /drift guard/);
  } finally { await db.close(); }
});
