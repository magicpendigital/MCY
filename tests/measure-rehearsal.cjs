// Replays the migration chain applied on mcy-staging (ledger through 20261203141401, then the five AI-chain files of 5/12) and then the
// 20261223170546_anonymous_measurement.sql (applied to staging 23/12/2026) LAST, with fictional platform scaffolding and fictional people (example.test).
// P1-1 anonymous consented measurement, backend (plan plans/active/2026-12-18-anonymous-measurement-p1-1.md): Owner switch and accepted
// consent versions, closed event shape, anonymity of the stored rows, limits (per install, per day, new installs), idempotency, withdrawal,
// lazy retention, Owner aggregates with denominators, effective privileges. Supplements, and is not, live Supabase evidence.
// Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test, before, after } = require('node:test');
const { createHash, randomUUID } = require('node:crypto');
const { assert, read, one, newDb, stagingConsentAcl, aiChainFirst } = require('./support/pglite-chain.cjs');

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
const candidate = '20261223170546_anonymous_measurement.sql';

const id = n => `a1000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
// Owner, teacher, learner, unknown.
const O = id(1), T = id(2), A = id(4), Z = id(99);
const VERSION = 'measurement-review-0.2';
const tables = ['private.mcy_measure_config', 'private.mcy_measure_installs', 'private.mcy_measure_events', 'private.mcy_measure_daily_caps'];
const services = ['public.mcy_measure_ingest(uuid,text,text,text,jsonb)', 'public.mcy_measure_forget(uuid)', 'public.mcy_owner_measure_config_get(uuid)',
  'public.mcy_owner_measure_config_set(uuid,boolean,text[],integer)', 'public.mcy_owner_measure_summary(uuid,integer)', 'public.mcy_owner_measure_purge_all(uuid,text)'];
const helpers = ['private.mcy_measure_key(uuid)', 'private.mcy_measure_event_valid(jsonb)', 'private.mcy_measure_purge_expired(integer)',
  'private.mcy_measure_config_json(private.mcy_measure_config)', 'private.mcy_measure_suppress(jsonb,jsonb)', 'private.mcy_measure_cell(jsonb,jsonb,text,text)'];
const roles = ['public', 'anon', 'authenticated', 'service_role'];

const keyOf = install => createHash('sha256').update(`mcy-measure-install:${install}`).digest('hex');
const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
let db;
// The Edge calls every RPC with the service role; the fixture stays in that role except inside admin().
const admin = async fn => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };
const ev = (name, extra = {}) => ({ id: randomUUID(), name, ...extra });
const ingest = (install, events, o = {}) => q(db, 'select public.mcy_measure_ingest($1::uuid,$2,$3,$4,$5::jsonb) as v',
  [install, o.version ?? VERSION, o.platform ?? 'android', o.app ?? '1.0.8', JSON.stringify(events)]);
const forget = install => q(db, 'select public.mcy_measure_forget($1::uuid) as v', [install]);
const cfgGet = actor => q(db, 'select public.mcy_owner_measure_config_get($1::uuid) as v', [actor]);
const cfgSet = (actor, enabled, versions, rev) => q(db, 'select public.mcy_owner_measure_config_set($1::uuid,$2::boolean,$3::text[],$4::int) as v', [actor, enabled, versions, rev]);
const summary = (actor, days = 30) => q(db, 'select public.mcy_owner_measure_summary($1::uuid,$2::int) as v', [actor, days]);
const purgeAll = (actor, confirm) => q(db, 'select public.mcy_owner_measure_purge_all($1::uuid,$2) as v', [actor, confirm]);
const count = (table, where = 'true', args = []) => admin(() => q(db, `select count(*)::int as v from private.${table} where ${where}`, args));
const clear = () => admin(() => db.exec('delete from private.mcy_measure_events; delete from private.mcy_measure_installs; delete from private.mcy_measure_daily_caps;'));
const today = "(now() at time zone 'Asia/Ho_Chi_Minh')::date";
const setConfig = (enabled, versions = [VERSION]) => admin(() => db.query(
  'update private.mcy_measure_config set enabled = $1, accepted_consent_versions = $2::text[], revision = revision + 1 where id = 1', [enabled, versions]));

before(async () => {
  db = await newDb();
  for (const f of later) await db.exec(read(f));
  // Supabase default privileges: new functions, tables and sequences are granted to the API roles unless a migration revokes them.
  for (const schema of ['public', 'private']) {
    for (const kind of ['functions', 'tables', 'sequences']) {
      await db.exec(`alter default privileges in schema ${schema} grant all on ${kind} to anon, authenticated, service_role;`);
    }
  }
  await stagingConsentAcl(db);
  for (const f of aiChain) await db.exec(read(f));
  await db.exec('alter table auth.users add column if not exists is_anonymous boolean not null default false;');
  await db.exec(read(candidate));
  await db.query(`insert into auth.users(id,email,email_confirmed_at,banned_until,deleted_at,is_anonymous) values
    ($1,'owner.fictional@example.test',now(),null,null,false),($2,'teacher.fictional@example.test',now(),null,null,false),
    ($3,'learner.a@example.test',now(),null,null,false)`, [O, T, A]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture'),
    ($2,'teacher','global','Fictional fixture')`, [O, T]);
  await db.query(`insert into public.teachers(user_id,public_name,active) values($1,'Fictional Teacher T',true)`, [T]);
  await db.exec('set role service_role;');
});
after(async () => { await db?.close(); });

test('catalog: RLS on, no table or sequence privilege for any API role (TRUNCATE and PUBLIC included), definer RPCs for the service role only', async () => {
  await admin(async () => {
    for (const t of tables) {
      assert.equal(await q(db, 'select relrowsecurity as v from pg_class where oid = $1::regclass', [t]), true, `${t} RLS`);
      const acl = await q(db, "select coalesce(relacl::text, '') as v from pg_class where oid = $1::regclass", [t]);
      assert.doesNotMatch(acl, /(^|[{,])(=|anon=|authenticated=|service_role=)/, `${t} ACL ${acl}`);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        for (const p of ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) {
          assert.equal(await q(db, 'select has_table_privilege($1, $2, $3) as v', [role, t, p]), false, `${role} ${p} ${t}`);
        }
      }
    }
    for (const role of ['anon', 'authenticated', 'service_role']) {
      for (const p of ['USAGE', 'SELECT', 'UPDATE']) {
        assert.equal(await q(db, 'select has_sequence_privilege($1, $2, $3) as v', [role, 'private.mcy_measure_events_id_seq', p]), false, `${role} ${p} sequence`);
      }
    }
    const owner = await q(db, 'select current_user::text as v');
    for (const f of services) {
      const meta = await one(db, 'select p.prosecdef, p.proconfig, pg_get_userbyid(p.proowner) as owner from pg_proc p where p.oid = $1::regprocedure', [f]);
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
      for (const role of ['anon', 'authenticated', 'service_role']) {
        assert.equal(await q(db, "select has_function_privilege($1, $2, 'EXECUTE') as v", [role, f]), false, `${role} EXECUTE ${f}`);
      }
      assert.equal(await q(db, "select coalesce(proacl::text, '') ~ '(^|[{,])=X' as v from pg_proc where oid = $1::regprocedure", [f]), false, `PUBLIC ${f}`);
      assert.deepEqual(await q(db, 'select proconfig as v from pg_proc where oid = $1::regprocedure', [f]), ['search_path=""'], f);
    }
    // The foreign key that removes events with their install.
    assert.equal(await q(db, `select confdeltype as v from pg_constraint where conrelid = 'private.mcy_measure_events'::regclass and contype = 'f'`), 'c');
  });
  for (const role of ['anon', 'authenticated']) {
    await admin(async () => {
      await db.exec(`set role ${role};`);
      await refused(() => ingest(randomUUID(), [ev('app_open')]), '42501');
      await refused(() => forget(randomUUID()), '42501');
      await refused(() => cfgGet(O), '42501');
      await refused(() => db.query('select * from private.mcy_measure_events'), '42501');
    });
  }
  await refused(() => db.query('select * from private.mcy_measure_events'), '42501');
  await refused(() => db.query('select * from private.mcy_measure_installs'), '42501');
  await refused(() => db.query('insert into private.mcy_measure_config(id) values (2)'), '42501');
  for (const t of tables) await refused(() => db.query(`truncate ${t}`), '42501');
  await refused(() => db.query('select private.mcy_measure_key(gen_random_uuid())'), '42501');
});

test('anonymity by construction: the tables hold exactly the closed columns, with no user, email, address, device or time-of-day column', async () => {
  const columns = await admin(() => db.query(`select table_name, array_agg(column_name::text order by ordinal_position) as cols from information_schema.columns
    where table_schema = 'private' and table_name like 'mcy\\_measure\\_%' group by table_name order by table_name`).then(r => r.rows));
  assert.deepEqual(columns.map(r => [r.table_name, r.cols]), [
    ['mcy_measure_config', ['id', 'enabled', 'accepted_consent_versions', 'revision', 'updated_by', 'updated_at']],
    ['mcy_measure_daily_caps', ['scope', 'day', 'count']],
    ['mcy_measure_events', ['id', 'install_key', 'event_id', 'occurred_on', 'name', 'platform', 'app_version', 'source', 'programme_day', 'share_kind']],
    ['mcy_measure_installs', ['install_key', 'first_on', 'last_on', 'consent_version']],
  ]);
  // The only timestamp is the config row's own updated_at (an Owner edit); events carry a calendar day, never a time.
  const timestamps = await admin(() => db.query(`select table_name, column_name from information_schema.columns where table_schema = 'private'
    and table_name like 'mcy\\_measure\\_%' and data_type like 'timestamp%'`).then(r => r.rows));
  assert.deepEqual(timestamps, [{ table_name: 'mcy_measure_config', column_name: 'updated_at' }]);
  const fks = await admin(() => db.query(`select conrelid::regclass::text as t, confrelid::regclass::text as r from pg_constraint
    where contype = 'f' and conrelid::regclass::text like 'private.mcy\\_measure\\_%'`).then(r => r.rows));
  assert.deepEqual(fks, [{ t: 'private.mcy_measure_events', r: 'private.mcy_measure_installs' }], 'no link to auth.users or any account table');
});

test('switch off by default: nothing is stored, the client is told to stop; with no accepted copy every version is refused', async () => {
  await clear();
  assert.equal(await admin(() => q(db, 'select enabled as v from private.mcy_measure_config')), false);
  assert.deepEqual(await admin(() => q(db, 'select accepted_consent_versions as v from private.mcy_measure_config')), []);
  const off = await ingest(randomUUID(), [ev('app_open')]);
  assert.deepEqual(off, { collecting: false, reason: 'off' });
  assert.equal(await count('mcy_measure_installs'), 0);
  assert.equal(await count('mcy_measure_events'), 0);
  assert.equal(await count('mcy_measure_daily_caps'), 0);
  await setConfig(true, []);
  await refused(() => ingest(randomUUID(), [ev('app_open')]), 'PT409', 'consent_version_not_accepted');
  assert.equal(await count('mcy_measure_installs'), 0);
  await setConfig(false, []);
});

test('Owner config: only the Owner, optimistic revision, closed version names, audited without any figure', async () => {
  for (const actor of [T, A, Z, null]) {
    await refused(() => cfgGet(actor), '42501');
    await refused(() => cfgSet(actor, true, [VERSION], 1), '42501');
    await refused(() => summary(actor, 7), '42501');
    await refused(() => purgeAll(actor, 'delete-all-measurement-data'), '42501');
  }
  const first = await cfgGet(O);
  assert.deepEqual([first.enabled, first.accepted_consent_versions, first.installs, first.events], [false, [], 0, 0]);
  assert.deepEqual(first.limits, { events_per_day: 10000, new_installs_per_day: 500, events_per_install_per_day: 40, retention_days: 90 });
  for (const bad of [['Bad Version'], ['a'], [''], ['UPPER-1.0'], [VERSION, VERSION], Array.from({ length: 11 }, (_, i) => `v-${i}.0`), [null]]) {
    await refused(() => cfgSet(O, true, bad, first.revision), '22023');
  }
  await refused(() => cfgSet(O, null, [], first.revision), '22023');
  await refused(() => cfgSet(O, true, [VERSION], null), '22023');
  await refused(() => cfgSet(O, true, [VERSION], first.revision + 5), 'PT409', 'stale_revision');
  const set = await cfgSet(O, true, [VERSION], first.revision);
  assert.deepEqual([set.enabled, set.accepted_consent_versions, set.revision], [true, [VERSION], first.revision + 1]);
  await refused(() => cfgSet(O, false, [], first.revision), 'PT409', 'stale_revision');
  const audit = await admin(() => db.query("select actor_id, action, metadata from private.audit_events where action = 'measure.config_update'").then(r => r.rows));
  assert.equal(audit.length, 1);
  assert.deepEqual([audit[0].actor_id, audit[0].metadata], [O, { enabled: true, accepted_versions: 1, revision: first.revision + 1 }]);
  assert.equal(set.warning, undefined, 'no warning when versions are listed');
  // Switching on with an empty list is allowed (a pause) but the answer says every request will be refused.
  const empty = await cfgSet(O, true, [], set.revision);
  assert.deepEqual([empty.enabled, empty.accepted_consent_versions, empty.warning], [true, [], 'enabled_without_accepted_versions']);
  assert.equal((await cfgSet(O, false, [], empty.revision)).warning, undefined, 'off with no versions is the default state: no warning');
  await setConfig(true, [VERSION, 'measurement-review-0.3']);
});

test('ingest: stores the closed shape under a hashed key, the raw id appears nowhere, the day is the server\'s, no audit row per call', async () => {
  await clear();
  const auditBefore = await admin(() => q(db, 'select count(*)::int as v from private.audit_events'));
  const install = randomUUID();
  const events = [ev('app_open'), ev('lesson_start', { source: 'chut' }), ev('lesson_complete', { source: 'chut' }), ev('programme_day_done', { day: 3 }),
    ev('checkin_open'), ev('checkin_save'), ev('share_tap', { kind: 'card' })];
  assert.deepEqual(await ingest(install, events, { platform: 'web', app: '1.2.34' }), { collecting: true, accepted: 7, duplicates: 0 });
  const rows = await admin(() => db.query('select * from private.mcy_measure_events order by id').then(r => r.rows));
  assert.equal(rows.length, 7);
  assert.ok(rows.every(r => r.install_key === keyOf(install) && r.platform === 'web' && r.app_version === '1.2.34'));
  assert.deepEqual(rows.map(r => [r.name, r.source, r.programme_day, r.share_kind]), [
    ['app_open', null, null, null], ['lesson_start', 'chut', null, null], ['lesson_complete', 'chut', null, null],
    ['programme_day_done', null, 3, null], ['checkin_open', null, null, null], ['checkin_save', null, null, null], ['share_tap', null, null, 'card']]);
  assert.equal(await count('mcy_measure_events', `occurred_on = ${today}`), 7);
  const inst = await admin(() => db.query('select * from private.mcy_measure_installs').then(r => r.rows));
  assert.deepEqual([inst.length, inst[0].install_key, inst[0].consent_version], [1, keyOf(install), VERSION]);
  for (const table of ['mcy_measure_config', 'mcy_measure_installs', 'mcy_measure_events', 'mcy_measure_daily_caps']) {
    const dump = await admin(() => q(db, `select coalesce(string_agg(t::text, ' '), '') as v from private.${table} t`));
    assert.ok(!dump.includes(install), `${table} holds the raw install id`);
    for (const e of events) if (table !== 'mcy_measure_events') assert.ok(!dump.includes(e.id), `${table} holds an event id`);
  }
  assert.equal(await admin(() => q(db, 'select count(*)::int as v from private.audit_events')), auditBefore, 'ingest writes no audit row');
  const caps = await admin(() => db.query('select scope, count from private.mcy_measure_daily_caps order by scope').then(r => r.rows));
  assert.deepEqual(caps, [{ scope: 'events', count: 7 }, { scope: 'new_installs', count: 1 }]);
});

test('ingest: a repeat never creates a second row; app_open counts once per install per day; an install is new only once', async () => {
  await clear();
  const install = randomUUID();
  const batch = [ev('app_open'), ev('lesson_start', { source: 'today' })];
  assert.deepEqual(await ingest(install, batch), { collecting: true, accepted: 2, duplicates: 0 });
  assert.deepEqual(await ingest(install, batch), { collecting: true, accepted: 0, duplicates: 2 });
  assert.deepEqual(await ingest(install, [ev('app_open'), ev('app_open')]), { collecting: true, accepted: 0, duplicates: 2 }, 'a second app_open of the day, new ids');
  assert.deepEqual(await ingest(install, [ev('lesson_start', { source: 'today' })]), { collecting: true, accepted: 1, duplicates: 0 }, 'other events repeat with new ids');
  assert.equal(await count('mcy_measure_events'), 3);
  const caps = await admin(() => db.query('select scope, count from private.mcy_measure_daily_caps order by scope').then(r => r.rows));
  assert.deepEqual(caps, [{ scope: 'events', count: 3 }, { scope: 'new_installs', count: 1 }]);
  // The same event id from another install is a different event.
  const shared = ev('checkin_open');
  assert.equal((await ingest(randomUUID(), [shared])).accepted, 1);
  assert.equal((await ingest(randomUUID(), [shared])).accepted, 1);
  // Later calls move last_on forward and keep the first day.
  await admin(() => db.query(`update private.mcy_measure_installs set first_on = ${today} - 3, last_on = ${today} - 2 where install_key = $1`, [keyOf(install)]));
  await ingest(install, [ev('checkin_save')]);
  const row = await admin(() => one(db, `select (first_on = ${today} - 3) as f, (last_on = ${today}) as l from private.mcy_measure_installs where install_key = $1`, [keyOf(install)]));
  assert.deepEqual([row.f, row.l], [true, true]);
});

test('ingest: every shape outside the closed list is refused whole (22023), and the table CHECKs refuse it again', async () => {
  await clear();
  const install = randomUUID();
  const good = ev('app_open');
  const bad = [
    [ev('screen_view')], [{ ...ev('lesson_start', { source: 'chut' }), lesson_id: 'back-1' }], [ev('lesson_start', { source: 'back-pain' })], [ev('lesson_start')],
    [ev('lesson_complete', { day: 2 })], [ev('programme_day_done', { day: 0 })], [ev('programme_day_done', { day: 8 })], [ev('programme_day_done', { day: 2.5 })],
    [ev('programme_day_done', { day: '2' })], [ev('programme_day_done')], [ev('share_tap', { kind: 'zalo' })], [ev('share_tap')],
    [ev('share_tap', { kind: 'card', source: 'today' })], [ev('checkin_save', { region: 'neck-shoulders' })], [ev('checkin_save', { rating: 'better' })],
    [ev('app_open', { ts: '2026-12-18T01:02:03Z' })], [{ name: 'app_open' }], [{ id: 'nope', name: 'app_open' }], [{ id: randomUUID().toUpperCase(), name: 'app_open' }],
    ['app_open'], [null], [[]], [], Array.from({ length: 21 }, () => ev('checkin_open')), [good, 'x'],
  ];
  for (const events of bad) await refused(() => ingest(install, events), '22023');
  for (const [version, platform, app] of [['Bad Version', 'web', '1.0.0'], [VERSION, 'windows', '1.0.0'], [VERSION, 'web', '1.0'], [VERSION, 'web', '1.0.0-beta'], [VERSION, 'web', '1000.0.0']]) {
    await refused(() => ingest(install, [good], { version, platform, app }), '22023');
  }
  await refused(() => q(db, "select public.mcy_measure_ingest(null::uuid,$1,'web','1.0.0','[]'::jsonb) as v", [VERSION]), '22023');
  await refused(() => q(db, "select public.mcy_measure_ingest($1::uuid,$2,'web','1.0.0','{}'::jsonb) as v", [install, VERSION]), '22023');
  await refused(() => q(db, "select public.mcy_measure_ingest($1::uuid,$2,'web','1.0.0',null) as v", [install, VERSION]), '22023');
  assert.equal(await count('mcy_measure_events'), 0);
  assert.equal(await count('mcy_measure_installs'), 0, 'a refused request leaves no install behind');
  // The CHECKs hold even if a future RPC changed: direct inserts as the table owner.
  await admin(async () => {
    await db.query('insert into private.mcy_measure_installs values ($1, current_date, current_date, $2)', [keyOf(install), VERSION]);
    const insert = (cols, vals) => db.query(`insert into private.mcy_measure_events (install_key, event_id, occurred_on, platform, app_version, ${cols})
      values ($1, gen_random_uuid(), current_date, 'web', '1.0.0', ${vals})`, [keyOf(install)]);
    for (const [cols, vals] of [
      ['name', "'screen_view'"], ['name, source', "'lesson_start', 'back-pain'"], ['name', "'lesson_start'"], ['name, programme_day', "'lesson_start', 3"],
      ['name, programme_day', "'programme_day_done', 8"], ['name, programme_day', "'programme_day_done', 0"], ['name', "'programme_day_done'"],
      ['name, share_kind', "'share_tap', 'zalo'"], ['name, source', "'app_open', 'today'"], ['name, source, share_kind', "'share_tap', 'today', 'card'"],
    ]) await assert.rejects(() => insert(cols, vals), e => e.code === '23514', `${cols} ${vals}`);
    const bare = (platform, app) => db.query(`insert into private.mcy_measure_events (install_key, event_id, occurred_on, name, platform, app_version)
      values ($1, gen_random_uuid(), current_date, 'app_open', $2, $3)`, [keyOf(install), platform, app]);
    await assert.rejects(() => bare('tv', '1.0.0'), e => e.code === '23514');
    await assert.rejects(() => bare('web', 'v1'), e => e.code === '23514');
    await assert.rejects(() => db.query('insert into private.mcy_measure_installs values ($1, current_date, current_date, $2)', ['not-a-hash', VERSION]), e => e.code === '23514');
    await assert.rejects(() => db.query("insert into private.mcy_measure_daily_caps values ('events', current_date, 10001)"), e => e.code === '23514');
    await assert.rejects(() => db.query("insert into private.mcy_measure_daily_caps values ('new_installs', current_date, 501)"), e => e.code === '23514');
    await db.exec('delete from private.mcy_measure_installs');
  });
});

test('consent: a version the Owner has not accepted is refused with PT409 and nothing is stored; each accepted version works', async () => {
  await clear();
  const install = randomUUID();
  await refused(() => ingest(install, [ev('app_open')], { version: 'measurement-review-0.9' }), 'PT409', 'consent_version_not_accepted');
  assert.equal(await count('mcy_measure_installs'), 0);
  assert.equal((await ingest(install, [ev('app_open')], { version: 'measurement-review-0.3' })).accepted, 1);
  assert.equal(await admin(() => q(db, 'select consent_version as v from private.mcy_measure_installs')), 'measurement-review-0.3');
  // The Owner withdraws the old copy: ingest with it is refused; rows already stored stay (removed by withdrawal or by the Owner).
  await setConfig(true, ['measurement-review-0.3']);
  await refused(() => ingest(install, [ev('checkin_open')], { version: VERSION }), 'PT409', 'consent_version_not_accepted');
  assert.equal(await count('mcy_measure_events'), 1);
  await setConfig(true, [VERSION, 'measurement-review-0.3']);
});

test('limits: 40 events per install per day, 500 new installs and 10,000 events per day in total, each PT429 with nothing kept', async () => {
  await clear();
  const heavy = randomUUID();
  for (let i = 0; i < 2; i++) assert.equal((await ingest(heavy, Array.from({ length: 20 }, () => ev('lesson_complete', { source: 'today' })))).accepted, 20);
  await refused(() => ingest(heavy, [ev('checkin_open')]), 'PT429', 'measure_install_daily_cap');
  assert.equal(await count('mcy_measure_events', 'install_key = $1', [keyOf(heavy)]), 40);
  // Another install is not affected, and yesterday's rows of the same install do not count against today.
  assert.equal((await ingest(randomUUID(), [ev('checkin_open')])).accepted, 1);
  await admin(() => db.query(`update private.mcy_measure_events set occurred_on = ${today} - 1 where install_key = $1`, [keyOf(heavy)]));
  assert.equal((await ingest(heavy, [ev('checkin_open')])).accepted, 1);

  // Global events per day: the request that would pass the cap fails whole, the counter does not move, the new install rolls back.
  await clear();
  await admin(() => db.query(`insert into private.mcy_measure_daily_caps values ('events', ${today}, 9990)`));
  await refused(() => ingest(randomUUID(), Array.from({ length: 11 }, () => ev('checkin_open'))), 'PT429', 'measure_daily_cap');
  assert.equal(await count('mcy_measure_events'), 0);
  assert.equal(await count('mcy_measure_installs'), 0);
  assert.equal(await admin(() => q(db, "select count as v from private.mcy_measure_daily_caps where scope = 'events'")), 9990);
  assert.equal(await count('mcy_measure_daily_caps', "scope = 'new_installs'"), 0);
  assert.equal((await ingest(randomUUID(), Array.from({ length: 10 }, () => ev('checkin_open')))).accepted, 10);
  assert.equal(await admin(() => q(db, "select count as v from private.mcy_measure_daily_caps where scope = 'events'")), 10000);
  await refused(() => ingest(randomUUID(), [ev('checkin_open')]), 'PT429', 'measure_daily_cap');
  // Repeats add nothing to the counter, so a full day still answers them.
  await admin(() => db.query("update private.mcy_measure_daily_caps set count = 9999 where scope = 'events'"));
  const known = randomUUID();
  const again = ev('checkin_save');
  assert.equal((await ingest(known, [again])).accepted, 1);
  assert.deepEqual(await ingest(known, [again]), { collecting: true, accepted: 0, duplicates: 1 });

  // New installs per day.
  await clear();
  await admin(() => db.query(`insert into private.mcy_measure_daily_caps values ('new_installs', ${today}, 499)`));
  const last = randomUUID();
  assert.equal((await ingest(last, [ev('app_open')])).accepted, 1);
  await refused(() => ingest(randomUUID(), [ev('app_open')]), 'PT429', 'measure_new_install_cap');
  assert.equal(await count('mcy_measure_installs'), 1);
  assert.equal((await ingest(last, [ev('checkin_open')])).accepted, 1, 'an existing install keeps sending on a full day');
  // Counters older than yesterday are deleted by the next ingest.
  await admin(() => db.query(`update private.mcy_measure_daily_caps set day = ${today} - 3`));
  assert.equal((await ingest(randomUUID(), [ev('app_open')])).accepted, 1);
  assert.equal(await count('mcy_measure_daily_caps', `day < ${today} - 1`), 0);
});

test('withdrawal: forget deletes every row of that install, works with the switch off, touches nobody else, never says whether it existed', async () => {
  await clear();
  const mine = randomUUID(), other = randomUUID();
  await ingest(mine, [ev('app_open'), ev('lesson_start', { source: 'explore' }), ev('share_tap', { kind: 'invite' })]);
  await ingest(other, [ev('app_open'), ev('checkin_open')]);
  await setConfig(false, []);
  assert.deepEqual(await forget(mine), { deleted_events: 3, deleted_install: true });
  assert.equal(await count('mcy_measure_events', 'install_key = $1', [keyOf(mine)]), 0);
  assert.equal(await count('mcy_measure_installs', 'install_key = $1', [keyOf(mine)]), 0);
  assert.equal(await count('mcy_measure_events', 'install_key = $1', [keyOf(other)]), 2);
  assert.deepEqual(await forget(mine), { deleted_events: 0, deleted_install: false });
  assert.deepEqual(await forget(randomUUID()), { deleted_events: 0, deleted_install: false });
  await refused(() => q(db, 'select public.mcy_measure_forget(null::uuid) as v'), '22023');
  // The same id may start again as a new install (the client rotates it, but the server does not depend on that).
  await setConfig(true, [VERSION]);
  assert.equal((await ingest(mine, [ev('app_open')])).accepted, 1);
  assert.equal(await count('mcy_measure_installs', 'install_key = $1', [keyOf(mine)]), 1);
});

test('retention: rows past 90 days are deleted lazily (200 per ingest, all on an Owner summary read); silent installs go with their events', async () => {
  await clear();
  const old = randomUUID(), stale = randomUUID(), fresh = randomUUID();
  await ingest(old, [ev('app_open')]);
  await ingest(stale, [ev('app_open'), ev('checkin_open')]);
  await ingest(fresh, [ev('app_open')]);
  await admin(async () => {
    // "old" is still active (last day today) but its first events are 100 days old; "stale" has been silent for 100 days.
    await db.query(`update private.mcy_measure_events set occurred_on = ${today} - 100 where install_key = $1`, [keyOf(old)]);
    await db.query(`update private.mcy_measure_installs set first_on = ${today} - 100 where install_key = $1`, [keyOf(old)]);
    await db.query(`update private.mcy_measure_events set occurred_on = ${today} - 100 where install_key = $1`, [keyOf(stale)]);
    await db.query(`update private.mcy_measure_installs set first_on = ${today} - 100, last_on = ${today} - 100 where install_key = $1`, [keyOf(stale)]);
    await db.query(`insert into private.mcy_measure_events (install_key, event_id, occurred_on, name, platform, app_version, source)
      select $1, gen_random_uuid(), ${today} - 95, 'lesson_start', 'web', '1.0.0', 'today' from generate_series(1, 250)`, [keyOf(old)]);
  });
  assert.equal(await count('mcy_measure_events', `occurred_on <= ${today} - 90`), 253);
  await ingest(fresh, [ev('checkin_save')]);
  assert.equal(await count('mcy_measure_events', `occurred_on <= ${today} - 90`), 53, 'at most 200 expired rows per ingest');
  assert.equal(await count('mcy_measure_installs', 'install_key = $1', [keyOf(stale)]), 0, 'a silent install is deleted');
  assert.equal(await count('mcy_measure_events', 'install_key = $1', [keyOf(stale)]), 0, 'and its events with it');
  assert.equal(await count('mcy_measure_installs', 'install_key = $1', [keyOf(old)]), 1, 'an active install stays');
  const s = await summary(O, 90);
  assert.equal(s.days, 90);
  assert.equal(await count('mcy_measure_events', `occurred_on <= ${today} - 90`), 0, 'an Owner summary read deletes all of it');
  assert.equal(await count('mcy_measure_events'), 2, 'fresh: app_open and checkin_save');
  // Edge of the window: today and the 89 days before it stay (90 calendar days), the 90th day back goes.
  await admin(() => db.query(`update private.mcy_measure_events set occurred_on = ${today} - 89 where name = 'checkin_save'`));
  await summary(O, 7);
  assert.equal(await count('mcy_measure_events', "name = 'checkin_save'"), 1);
  await admin(() => db.query(`update private.mcy_measure_events set occurred_on = ${today} - 90 where name = 'checkin_save'`));
  await summary(O, 7);
  assert.equal(await count('mcy_measure_events', "name = 'checkin_save'"), 0);
});

test('Owner summary: counts with denominators, day-1 and day-7 return, first-day activation, only cohorts old enough', async () => {
  // Every fictional install is repeated ten times, so each figure is built on 10 installs or more and nothing is suppressed: this test
  // checks the arithmetic, the small-count tests below check the suppression.
  await clear();
  const copies = 10;
  const day = n => `${today} - ${n}`;
  await admin(async () => {
    for (let k = 0; k < copies; k++) {
      const i1 = randomUUID(), i2 = randomUUID(), i3 = randomUUID(), i4 = randomUUID();
      const inst = (install, first, last) => db.query(`insert into private.mcy_measure_installs values ($1, ${day(first)}, ${day(last)}, $2)`, [keyOf(install), VERSION]);
      await inst(i1, 10, 3); await inst(i2, 10, 9); await inst(i3, 7, 0); await inst(i4, 1, 1);
      const add = (install, offset, name, platform, attr = {}) => db.query(`insert into private.mcy_measure_events
        (install_key, event_id, occurred_on, name, platform, app_version, source, programme_day, share_kind)
        values ($1, gen_random_uuid(), ${day(offset)}, $2, $3, '1.0.8', $4, $5, $6)`, [keyOf(install), name, platform, attr.source ?? null, attr.day ?? null, attr.kind ?? null]);
      // i1 (android): returned on day 1 and day 7, started a lesson on its first day.
      await add(i1, 10, 'app_open', 'android'); await add(i1, 9, 'app_open', 'android'); await add(i1, 3, 'app_open', 'android');
      await add(i1, 10, 'lesson_start', 'android', { source: 'chut' }); await add(i1, 10, 'lesson_complete', 'android', { source: 'chut' });
      await add(i1, 10, 'checkin_open', 'android'); await add(i1, 10, 'checkin_save', 'android');
      // i2 (android): never returned, started its first lesson only on its second day.
      await add(i2, 10, 'app_open', 'android'); await add(i2, 9, 'lesson_start', 'android', { source: 'today' });
      // i3 (web): returned on day 1 and (today) on day 7 but its day 7 is today, still running, so it is in the D1 cohort only; started a programme lesson on its first day, did programme days 1 and 2, shared twice.
      await add(i3, 7, 'app_open', 'web'); await add(i3, 6, 'app_open', 'web'); await add(i3, 0, 'app_open', 'web');
      await add(i3, 7, 'lesson_start', 'web', { source: 'programme' });
      await add(i3, 7, 'programme_day_done', 'web', { day: 1 }); await add(i3, 6, 'programme_day_done', 'web', { day: 2 });
      await add(i3, 6, 'share_tap', 'web', { kind: 'card' }); await add(i3, 0, 'share_tap', 'web', { kind: 'invite' });
      // i4 (web): first seen yesterday: its day 1 is today, still running, so it is in neither cohort yet.
      await add(i4, 1, 'app_open', 'web');
    }
  });
  const s = await summary(O, 30);
  assert.equal(s.min_n, 10);
  assert.deepEqual(s.suppressed, {}, 'every figure is built on 10 installs or more');
  assert.deepEqual(s.retention, {
    d1: { cohort: 30, returned: 20 },
    d7: { cohort: 20, returned: 10 },
    activation: { cohort: 40, started_lesson_on_first_day: 20 },
  });
  assert.deepEqual(s.lessons, [
    { source: 'chut', started: 10, completed: 10, started_installs: 10 },
    { source: 'programme', started: 10, completed: 0, started_installs: 10 },
    { source: 'today', started: 10, completed: 0, started_installs: 10 },
  ]);
  assert.deepEqual(s.programme, [{ day: 1, installs: 10, events: 10 }, { day: 2, installs: 10, events: 10 }]);
  assert.deepEqual(s.checkin, { opens: 10, saves: 10, open_installs: 10, save_installs: 10 });
  assert.deepEqual(s.share, { card: 10, invite: 10 });
  assert.deepEqual(s.platforms, [{ platform: 'android', installs: 20 }, { platform: 'web', installs: 20 }]);
  assert.deepEqual(s.events, { app_open: 80, lesson_start: 30, lesson_complete: 10, programme_day_done: 20, checkin_open: 10, checkin_save: 10, share_tap: 20 });
  assert.deepEqual(s.active, { installs: 40, install_days: 90 }, 'install-days: 20 + 20 + 10 + 10 + 10 + 10 + 10 (days 10, 9, 7, 6, 3, 1, 0)');
  assert.equal(s.totals.installs, 40);
  assert.equal(s.totals.events, 180);
  assert.equal(s.daily.length, 7, 'one row per day that has events (10, 9, 7, 6, 3, 1 and 0 days ago)');
  assert.equal(s.daily.reduce((n, d) => n + d.app_open, 0), 80);
  const first = s.daily[0];
  assert.deepEqual([first.active_installs, first.app_open, first.lesson_start, first.lesson_complete, first.checkin_open, first.checkin_save], [20, 20, 10, 10, 10, 10], 'oldest day');
  // A shorter range counts the installs first seen inside it and the events inside it only (i4 alone, with i1 and i3 events as returns).
  const short = await summary(O, 5);
  assert.deepEqual(short.retention, { d1: { cohort: 0, returned: 0 }, d7: { cohort: 0, returned: 0 }, activation: { cohort: 10, started_lesson_on_first_day: 0 } });
  assert.equal(short.daily.length, 3);
  assert.deepEqual(short.suppressed, {});
});

// A group may never hold exactly one hidden part while its total is shown (the part would be the total minus the others).
const groupsOf = s => {
  const groups = [];
  for (const name of Object.keys(s.events)) groups.push([`events.${name}`, s.events[name], s.daily.map(d => d[name])]);
  groups.push(['active.install_days', s.active.install_days, s.daily.map(d => d.active_installs)]);
  groups.push(['events.lesson_start', s.events.lesson_start, s.lessons.map(l => l.started)]);
  groups.push(['events.lesson_complete', s.events.lesson_complete, s.lessons.map(l => l.completed)]);
  groups.push(['events.programme_day_done', s.events.programme_day_done, s.programme.map(p => p.events)]);
  groups.push(['events.share_tap', s.events.share_tap, [s.share.card, s.share.invite]]);
  groups.push(['active.installs', s.active.installs, s.platforms.map(p => p.installs)]);
  groups.push(['totals.events', s.totals.events, Object.values(s.events)]);
  return groups;
};
const assertNoLoneHidden = s => {
  for (const [name, total, parts] of groupsOf(s)) {
    if (total === null) continue;
    const hidden = parts.filter(v => v === null).length;
    assert.ok(hidden !== 1, `${name}: exactly one hidden part under a shown total`);
    // And the visible parts never pretend to add up to the total when something is hidden.
    if (hidden === 0) assert.ok(parts.reduce((n, v) => n + v, 0) <= total, `${name}: parts above the total`);
  }
  // Every null is explained, every explanation points at a null.
  for (const reason of Object.values(s.suppressed)) assert.ok(reason === 'small' || reason === 'complement', reason);
};

test('small counts: 3 installs behind a figure give null ("small"), 12 installs give the number; zero stays zero', async () => {
  await clear();
  const day = n => `${today} - ${n}`;
  const android = Array.from({ length: 12 }, () => randomUUID()), ios = Array.from({ length: 11 }, () => randomUUID()), web = Array.from({ length: 3 }, () => randomUUID());
  await admin(async () => {
    const add = (install, offset, name, platform, attr = {}) => db.query(`insert into private.mcy_measure_events
      (install_key, event_id, occurred_on, name, platform, app_version, source, programme_day, share_kind)
      values ($1, gen_random_uuid(), ${day(offset)}, $2, $3, '1.0.8', $4, $5, $6)`, [keyOf(install), name, platform, attr.source ?? null, attr.day ?? null, attr.kind ?? null]);
    for (const [list, platform, source] of [[android, 'android', 'today'], [ios, 'ios', 'explore'], [web, 'web', 'chut']]) {
      for (const install of list) {
        await db.query(`insert into private.mcy_measure_installs values ($1, ${day(10)}, ${day(3)}, $2)`, [keyOf(install), VERSION]);
        await add(install, 10, 'app_open', platform);
        await add(install, 10, 'lesson_start', platform, { source });
      }
    }
    // D1: android and ios come back the next day (23 of 26), web does not (3 did not return).
    for (const install of [...android, ...ios]) await add(install, 9, 'app_open', ios.includes(install) ? 'ios' : 'android');
    // D7: only the three web installs come back.
    for (const install of web) await add(install, 3, 'app_open', 'web');
    // Programme day 1 by 12 installs, day 2 by 3 installs.
    for (const install of android) await add(install, 10, 'programme_day_done', 'android', { day: 1 });
    for (const install of web) await add(install, 10, 'programme_day_done', 'web', { day: 2 });
  });
  const s = await summary(O, 30);
  const d10 = s.daily.find(d => d.day === s.daily[0].day), d3 = s.daily[2];
  assert.equal(s.daily.length, 3);
  // Per cell: 12 and 11 installs are shown, 3 installs are not.
  assert.deepEqual(s.platforms, [{ platform: 'android', installs: 12 }, { platform: 'ios', installs: null }, { platform: 'web', installs: null }]);
  assert.equal(s.suppressed['platforms.web'], 'small');
  assert.equal(s.suppressed['platforms.ios'], 'complement', 'the smallest other platform hides too, or web = 26 - 12 - 11');
  assert.equal(s.active.installs, 26, 'the total is built on 26 installs: shown');
  assert.deepEqual([d3.active_installs, d3.app_open], [null, null], '3 active installs on that day');
  assert.deepEqual([s.suppressed[`daily.${d3.day}.active_installs`], s.suppressed[`daily.${d3.day}.app_open`]], ['small', 'small']);
  assert.equal(d10.app_open, 26);
  assert.equal(d10.lesson_start, 26);
  assert.equal(d10.checkin_open, 0, 'nobody opened a check-in: a true zero, not hidden');
  assert.equal(s.events.checkin_open, 0);
  assert.equal(s.checkin.opens, 0);
  // Lessons by entry point: today (12) shown, chut (3) small, explore (11) hidden as its complement.
  assert.deepEqual(s.lessons.map(l => [l.source, l.started, l.started_installs]), [['chut', null, null], ['explore', null, null], ['today', 12, 12]]);
  assert.deepEqual([s.suppressed['lessons.chut.started'], s.suppressed['lessons.explore.started']], ['small', 'complement']);
  assert.equal(s.events.lesson_start, 26);
  // Programme: day 2 (3 installs) is small; day 1 (12) would then be the total minus day 2's secret, so day 1 hides as its complement
  // and the total (15 events) stays: two hidden parts under it, neither derivable.
  assert.deepEqual(s.programme, [{ day: 1, installs: null, events: null }, { day: 2, installs: null, events: null }]);
  assert.equal(s.suppressed['programme.2'], 'small');
  assert.equal(s.suppressed['programme.1'], 'complement');
  assert.equal(s.events.programme_day_done, 15);
  // Retention: D1 23 of 26 returned; the 3 who did not are a small cell, so "returned" is hidden as its complement (23 = 26 - 3).
  assert.deepEqual(s.retention.d1, { cohort: 26, returned: null });
  assert.equal(s.suppressed['retention.d1.returned'], 'complement');
  // D7: 3 of 26 returned: small.
  assert.deepEqual(s.retention.d7, { cohort: 26, returned: null });
  assert.equal(s.suppressed['retention.d7.returned'], 'small');
  assert.deepEqual(s.retention.activation, { cohort: 26, started_lesson_on_first_day: 26 });
  assert.equal(Object.keys(s.suppressed).some(k => k.endsWith('.not')), false, 'the implicit parts are never reported');
  assertNoLoneHidden(s);
  // Nothing hidden is ever reported as a zero.
  for (const [path, reason] of Object.entries(s.suppressed)) assert.ok(reason, path);
});

test('small counts: with 3 installs in all every figure, every total and the stored day range are hidden', async () => {
  await clear();
  const few = Array.from({ length: 3 }, () => randomUUID());
  for (const install of few) await ingest(install, [ev('app_open'), ev('lesson_start', { source: 'today' }), ev('share_tap', { kind: 'card' })], { platform: 'web' });
  const s = await summary(O, 7);
  assert.equal(s.daily.length, 1);
  assert.deepEqual(s.daily[0], { day: s.daily[0].day, active_installs: null, app_open: null, lesson_start: null, lesson_complete: 0, programme_day_done: 0,
    checkin_open: 0, checkin_save: 0, share_tap: null });
  assert.deepEqual(s.events, { app_open: null, lesson_start: null, lesson_complete: 0, programme_day_done: 0, checkin_open: 0, checkin_save: 0, share_tap: null });
  assert.deepEqual(s.active, { installs: null, install_days: null });
  assert.deepEqual(s.lessons, [{ source: 'today', started: null, completed: 0, started_installs: null }]);
  assert.deepEqual(s.share, { card: null, invite: 0 });
  assert.deepEqual(s.platforms, [{ platform: 'web', installs: null }]);
  assert.deepEqual(s.retention.activation, { cohort: null, started_lesson_on_first_day: null });
  assert.deepEqual(s.totals, { installs: null, events: null, oldest_day: null, newest_day: null });
  assert.equal(JSON.stringify(s).includes(':3') || JSON.stringify(s).includes(':9'), false, 'no 3 (installs) or 9 (events) anywhere in the answer');
  assert.ok(Object.values(s.suppressed).every(r => r === 'small'));
  assertNoLoneHidden(s);
  // Ten more installs lift the shared figures over the floor; what only the first three did stays hidden.
  for (let i = 0; i < 10; i++) await ingest(randomUUID(), [ev('app_open')], { platform: 'web' });
  const more = await summary(O, 7);
  assert.deepEqual([more.active.installs, more.events.app_open, more.platforms[0].installs, more.totals.installs], [13, 13, 13, 13]);
  assert.deepEqual([more.events.lesson_start, more.events.share_tap, more.share.card], [null, null, null]);
  assert.equal(more.totals.events, 19);
  assert.equal(more.suppressed['totals.events'], undefined);
  // totals.events = 19 is shown, so of its parts app_open (13) is visible and lesson_start and share_tap (3 each) are both hidden: two, never one.
  assertNoLoneHidden(more);
});

test('small counts: the suppression helper, rule by rule (primary, complement, total when no part is left, repeat across groups)', async () => {
  const run = (cells, groups) => admin(() => q(db, 'select private.mcy_measure_suppress($1::jsonb, $2::jsonb) as v', [JSON.stringify(cells), JSON.stringify(groups)]));
  const c = (v, n = v) => ({ v, n });
  // Primary: 1 to 9 installs; 0 and 10 are shown.
  assert.deepEqual(await run({ a: c(0), b: c(1), c: c(9), d: c(10), e: c(40, 9) }, []), { b: 'small', c: 'small', e: 'small' });
  // Complement: the smallest visible non-zero part goes with the lone hidden one.
  assert.deepEqual(await run({ t: c(40), a: c(3), b: c(12), z: c(0), d: c(25) }, [{ total: 't', parts: ['a', 'b', 'z', 'd'] }]), { a: 'small', b: 'complement' });
  // Two hidden parts already: nothing more.
  assert.deepEqual(await run({ t: c(40), a: c(3), b: c(4), d: c(33) }, [{ total: 't', parts: ['a', 'b', 'd'] }]), { a: 'small', b: 'small' });
  // No other visible non-zero part: the total is hidden instead.
  assert.deepEqual(await run({ t: c(12), a: c(3), z: c(0) }, [{ total: 't', parts: ['a', 'z'] }]), { a: 'small', t: 'complement' });
  // A hidden total needs no complement.
  assert.deepEqual(await run({ t: c(5), a: c(3), b: c(2) }, [{ total: 't', parts: ['a', 'b'] }]), { t: 'small', a: 'small', b: 'small' });
  // Repeat: hiding b in group 1 leaves b alone in group 2, so group 2 hides its smallest other part too.
  assert.deepEqual(await run({ t1: c(40), t2: c(50), a: c(3), b: c(12), d: c(25), e: c(20), f: c(18) },
    [{ total: 't1', parts: ['a', 'b', 'd'] }, { total: 't2', parts: ['b', 'e', 'f'] }]), { a: 'small', b: 'complement', f: 'complement' });
  // Not callable by any API role.
  await refused(() => q(db, "select private.mcy_measure_suppress('{}'::jsonb, '[]'::jsonb) as v"), '42501');
});

test('Owner summary range: 1 to 90 days only; empty data gives zeros and empty lists, not errors', async () => {
  await clear();
  for (const days of [0, 91, -1]) await refused(() => summary(O, days), '22023');
  await refused(() => q(db, 'select public.mcy_owner_measure_summary($1::uuid, null) as v', [O]), '22023');
  const empty = await summary(O, 7);
  assert.deepEqual([empty.daily, empty.lessons, empty.programme, empty.platforms], [[], [], [], []]);
  assert.deepEqual(empty.retention, { d1: { cohort: 0, returned: 0 }, d7: { cohort: 0, returned: 0 }, activation: { cohort: 0, started_lesson_on_first_day: 0 } });
  assert.deepEqual(empty.checkin, { opens: 0, saves: 0, open_installs: 0, save_installs: 0 });
  assert.deepEqual(empty.share, { card: 0, invite: 0 });
  assert.deepEqual(empty.totals, { installs: 0, events: 0, oldest_day: null, newest_day: null });
  assert.equal((await summary(O, 90)).days, 90);
});

test('Owner delete-all: typed confirmation, deletes events, installs and counters, audited with counts only; ingest still works after', async () => {
  await clear();
  await ingest(randomUUID(), [ev('app_open'), ev('lesson_start', { source: 'course' })]);
  await ingest(randomUUID(), [ev('app_open')]);
  for (const wrong of [null, '', 'yes', 'DELETE-ALL-MEASUREMENT-DATA', 'delete-all-measurement-data ']) await refused(() => purgeAll(O, wrong), '22023', 'confirmation_required');
  assert.equal(await count('mcy_measure_events'), 3);
  assert.deepEqual(await purgeAll(O, 'delete-all-measurement-data'), { deleted_events: 3, deleted_installs: 2 });
  for (const t of ['mcy_measure_events', 'mcy_measure_installs', 'mcy_measure_daily_caps']) assert.equal(await count(t), 0, t);
  const audit = await admin(() => db.query("select actor_id, metadata from private.audit_events where action = 'measure.purge_all'").then(r => r.rows));
  assert.deepEqual(audit.map(a => [a.actor_id, a.metadata]), [[O, { events: 3, installs: 2 }]]);
  // The configuration (switch and versions) is not touched by deleting data.
  assert.equal(await admin(() => q(db, 'select enabled as v from private.mcy_measure_config')), true);
  assert.equal((await ingest(randomUUID(), [ev('app_open')])).accepted, 1);
});

test('kill switch: an Owner switch-off through the RPC takes effect on the very next call and keeps what is stored', async () => {
  await clear();
  const install = randomUUID();
  assert.equal((await ingest(install, [ev('app_open')])).accepted, 1);
  await cfgSet(O, false, [VERSION], await admin(() => q(db, 'select revision as v from private.mcy_measure_config')));
  assert.deepEqual(await ingest(install, [ev('checkin_open')]), { collecting: false, reason: 'off' });
  assert.equal(await count('mcy_measure_events'), 1);
  assert.deepEqual(await forget(install), { deleted_events: 1, deleted_install: true });
});

test('switch off or refused version still deletes expired rows (switching measurement off never freezes old data)', async () => {
  await clear();
  const install = randomUUID(), caller = randomUUID();
  await ingest(install, [ev('app_open'), ev('checkin_open')]);
  await admin(() => db.query(`update private.mcy_measure_events set occurred_on = ${today} - 120 where install_key = $1`, [keyOf(install)]));
  await admin(() => db.query(`update private.mcy_measure_installs set first_on = ${today} - 120, last_on = ${today} - 120 where install_key = $1`, [keyOf(install)]));
  await setConfig(false, []);
  assert.deepEqual(await ingest(caller, [ev('app_open')]), { collecting: false, reason: 'off' });
  assert.equal(await count('mcy_measure_events'), 0);
  assert.equal(await count('mcy_measure_installs'), 0);
  await setConfig(true, [VERSION]);
});

test('key rotation is enforced by the server: a key first seen 97+ days ago or silent 90+ days starts again as a new install', async () => {
  await clear();
  const old = randomUUID(), silent = randomUUID();
  await ingest(old, [ev('app_open'), ev('lesson_start', { source: 'today' })]);
  await ingest(silent, [ev('app_open')]);
  await admin(async () => {
    await db.query(`update private.mcy_measure_installs set first_on = ${today} - 97 where install_key = $1`, [keyOf(old)]);
    // "silent" came back before any purge reached it: last_on is 91 days ago.
    await db.query(`update private.mcy_measure_installs set first_on = ${today} - 95, last_on = ${today} - 91 where install_key = $1`, [keyOf(silent)]);
    await db.query(`update private.mcy_measure_events set occurred_on = ${today} - 91 where install_key = $1`, [keyOf(silent)]);
    await db.exec('delete from private.mcy_measure_daily_caps');
  });
  assert.equal((await ingest(old, [ev('checkin_open')])).accepted, 1);
  assert.equal((await ingest(silent, [ev('app_open')])).accepted, 1);
  for (const key of [keyOf(old), keyOf(silent)]) {
    const row = await admin(() => one(db, `select (first_on = ${today}) as fresh from private.mcy_measure_installs where install_key = $1`, [key]));
    assert.equal(row.fresh, true);
  }
  assert.equal(await count('mcy_measure_events', 'install_key = $1', [keyOf(old)]), 1, 'its older events went with the old key');
  assert.equal(await admin(() => q(db, "select count as v from private.mcy_measure_daily_caps where scope = 'new_installs'")), 2);
  // 96 days after the first day is still inside the grace period.
  await admin(() => db.query(`update private.mcy_measure_installs set first_on = ${today} - 96 where install_key = $1`, [keyOf(old)]));
  await ingest(old, [ev('checkin_save')]);
  assert.equal(await admin(() => q(db, 'select (first_on = (now() at time zone \'Asia/Ho_Chi_Minh\')::date - 96) as v from private.mcy_measure_installs where install_key = $1', [keyOf(old)])), true);
});

test('a retry of events already stored is answered as duplicates even at the per-install cap; only new events past the cap are refused', async () => {
  await clear();
  const install = randomUUID();
  const lastBatch = Array.from({ length: 20 }, () => ev('lesson_complete', { source: 'today' }));
  await ingest(install, Array.from({ length: 20 }, () => ev('lesson_complete', { source: 'today' })));
  assert.equal((await ingest(install, lastBatch)).accepted, 20);
  assert.deepEqual(await ingest(install, lastBatch), { collecting: true, accepted: 0, duplicates: 20 });
  await refused(() => ingest(install, [ev('checkin_open')]), 'PT429', 'measure_install_daily_cap');
  assert.equal(await count('mcy_measure_events'), 40);
});
