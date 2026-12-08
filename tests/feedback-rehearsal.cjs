// Replays the migration chain applied on mcy-staging (ledger through 20261203141401, then the five AI-chain files of 5/12) and then the
// LOCAL DRAFT 20261208172917_user_feedback.sql LAST, with fictional platform scaffolding and fictional people (example.test).
// E4 user feedback, backend (plan plans/active/2026-12-08-feedback-backend-1b.md): guest and account submissions, limits, idempotent
// repeats, cleaning, context and contact switches, Owner inbox with optimistic revisions, lazy retention, account deletion.
// Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test, before, after } = require('node:test');
const { createHash, randomUUID } = require('node:crypto');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { assert, read, one, newDb, identity, stagingConsentAcl, aiChainFirst } = require('./support/pglite-chain.cjs');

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
const candidate = '20261208172917_user_feedback.sql';

const id = n => `fb000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
// Owner, teacher, content reviewer, learners A/B/C, unconfirmed, banned, soft-deleted, anonymous (Supabase anonymous sign-in), unknown.
const O = id(1), T = id(2), R = id(3), A = id(4), B = id(5), C = id(6), U = id(7), X = id(8), D = id(9), N = id(10), Z = id(99);
const tables = ['private.mcy_feedback', 'private.mcy_feedback_guest_buckets', 'private.mcy_feedback_daily_salt'];
const services = ['public.mcy_feedback_submit(uuid,uuid,text,text,boolean,text,text,text,boolean,text)',
  'public.mcy_owner_feedback_list(uuid,text,text,integer)', 'public.mcy_owner_feedback_get(uuid,uuid)',
  'public.mcy_owner_feedback_update(uuid,uuid,text,text,integer)', 'public.mcy_owner_feedback_delete(uuid,uuid,integer)'];
const helpers = ['private.mcy_feedback_clean(text)', 'private.mcy_feedback_json(private.mcy_feedback)', 'private.mcy_feedback_purge_expired(integer)'];
const roles = ['public', 'anon', 'authenticated', 'service_role'];

const ipDigest = ip => createHash('sha256').update(`mcy-feedback-ip:${ip}`).digest('hex');
const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
let db;
// The Edge calls every RPC with the service role; the fixture stays in that role except inside admin().
const admin = async fn => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };
const submit = (o = {}) => q(db, 'select public.mcy_feedback_submit($1::uuid,$2::uuid,$3,$4,$5::boolean,$6,$7,$8,$9::boolean,$10) as v', [
  o.actor ?? null, o.request ?? randomUUID(), o.kind ?? 'idea', 'body' in o ? o.body : 'Một góp ý thử nghiệm', o.context ?? false,
  o.screen ?? null, o.version ?? null, o.locale ?? null, o.contact ?? false, o.ip === undefined ? ipDigest('203.0.113.10') : o.ip]);
const list = (actor, o = {}) => q(db, 'select public.mcy_owner_feedback_list($1::uuid,$2,$3,$4::int) as v', [actor, o.kind ?? null, o.status ?? null, o.page ?? 1]);
const get = (actor, fid) => q(db, 'select public.mcy_owner_feedback_get($1::uuid,$2::uuid) as v', [actor, fid]);
const update = (actor, fid, status, note, rev) => q(db, 'select public.mcy_owner_feedback_update($1::uuid,$2::uuid,$3,$4,$5::int) as v', [actor, fid, status, note, rev]);
const remove = (actor, fid, rev) => q(db, 'select public.mcy_owner_feedback_delete($1::uuid,$2::uuid,$3::int) as v', [actor, fid, rev]);
const rows = (where = 'true', args = []) => admin(() => db.query(`select * from private.mcy_feedback where ${where} order by created_at`, args).then(r => r.rows));
const clear = () => admin(() => db.exec('delete from private.mcy_feedback; delete from private.mcy_feedback_guest_buckets; delete from private.mcy_feedback_daily_salt;'));
const today = "(now() at time zone 'Asia/Ho_Chi_Minh')::date";

before(async () => {
  db = await newDb();
  for (const f of later) await db.exec(read(f));
  // Supabase default privileges: new functions and tables are granted to the API roles unless a migration revokes them.
  for (const schema of ['public', 'private']) {
    await db.exec(`alter default privileges in schema ${schema} grant all on functions to anon, authenticated, service_role;`);
    await db.exec(`alter default privileges in schema ${schema} grant all on tables to anon, authenticated, service_role;`);
  }
  await stagingConsentAcl(db);
  for (const f of aiChain) await db.exec(read(f));
  // GoTrue's auth.users has is_anonymous (boolean not null default false); the fictional scaffolding gains it here.
  await db.exec('alter table auth.users add column if not exists is_anonymous boolean not null default false;');
  await db.exec(read(candidate));
  await db.query(`insert into auth.users(id,email,email_confirmed_at,banned_until,deleted_at,is_anonymous) values
    ($1,'owner.fictional@example.test',now(),null,null,false),($2,'teacher.fictional@example.test',now(),null,null,false),
    ($3,'reviewer.fictional@example.test',now(),null,null,false),($4,'learner.a@example.test',now(),null,null,false),
    ($5,'learner.b@example.test',now(),null,null,false),($6,'learner.c@example.test',now(),null,null,false),
    ($7,'unconfirmed@example.test',null,null,null,false),($8,'banned@example.test',now(),now() + interval '1 day',null,false),
    ($9,'deleted@example.test',now(),null,now(),false),($10,null,null,null,null,true)`, [O, T, R, A, B, C, U, X, D, N]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture'),
    ($2,'teacher','global','Fictional fixture'),($3,'content_reviewer','global','Fictional fixture')`, [O, T, R]);
  await db.query(`insert into public.teachers(user_id,public_name,active) values($1,'Fictional Teacher T',true)`, [T]);
  await db.exec('set role service_role;');
});
after(async () => { await db?.close(); });

test('catalog: RLS on, no table privilege for any API role (TRUNCATE and PUBLIC included), definer RPCs for the service role only', async () => {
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
    const owner = await q(db, 'select current_user::text as v');
    for (const f of services) {
      const meta = await one(db, `select p.prosecdef, p.proconfig, pg_get_userbyid(p.proowner) as owner, p.provolatile from pg_proc p where p.oid = $1::regprocedure`, [f]);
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
    // The foreign key that removes feedback with the account.
    assert.equal(await q(db, `select confdeltype as v from pg_constraint where conrelid = 'private.mcy_feedback'::regclass and contype = 'f'`), 'c');
  });
  // Live calls: the API roles cannot run the RPCs; the service role cannot read, write or truncate the tables directly.
  for (const role of ['anon', 'authenticated']) {
    await admin(async () => {
      await db.exec(`set role ${role};`);
      await refused(() => submit({ actor: null }), '42501');
      await refused(() => list(O), '42501');
      await refused(() => db.query('select * from private.mcy_feedback'), '42501');
    });
  }
  await refused(() => db.query('select * from private.mcy_feedback'), '42501');
  await refused(() => db.query('select * from private.mcy_feedback_daily_salt'), '42501');
  await refused(() => db.query(`insert into private.mcy_feedback(client_request_id,kind,body) values (gen_random_uuid(),'idea','x')`), '42501');
  for (const t of tables) await refused(() => db.query(`truncate ${t}`), '42501');
  await refused(() => db.query("select private.mcy_feedback_clean('x')"), '42501');
});

test('signed-in learner: stored with context and the verified email only when each switch is on', async () => {
  await clear();
  const first = await submit({ actor: A, kind: 'bug', body: 'Video không chạy ở bài 3', context: true, screen: 'practice.player', version: '1.0.0+42', locale: 'vi-VN', contact: true });
  assert.deepEqual([first.duplicate, first.contact_stored, first.context_stored], [false, true, true]);
  const plain = await submit({ actor: B, kind: 'dislike', body: 'Chữ hơi nhỏ', context: false, screen: 'today', version: '1.0.0', locale: 'vi', contact: false });
  assert.deepEqual([plain.contact_stored, plain.context_stored], [false, false]);
  // An unconfirmed email still sends as an account (account limits and the all-accounts cap), but its address is never stored.
  const accountsBefore = await admin(() => q(db, `select coalesce((select count from private.mcy_feedback_guest_buckets where bucket = 'accounts' and day = ${today}), 0) as v`));
  const unconfirmed = await submit({ actor: U, body: 'Ý tưởng', contact: true, context: true });
  assert.deepEqual([unconfirmed.contact_stored, unconfirmed.context_stored], [false, false], 'no confirmed email, no context values');
  assert.equal(await admin(() => q(db, `select count as v from private.mcy_feedback_guest_buckets where bucket = 'accounts' and day = ${today}`)), accountsBefore + 1);
  const [a, b, u] = [(await rows('id = $1', [first.id]))[0], (await rows('id = $1', [plain.id]))[0], (await rows('id = $1', [unconfirmed.id]))[0]];
  assert.deepEqual([a.user_id, a.kind, a.body, a.screen_hint, a.app_version, a.locale, a.contact_email, a.status, a.revision, a.owner_note],
    [A, 'bug', 'Video không chạy ở bài 3', 'practice.player', '1.0.0+42', 'vi-VN', 'learner.a@example.test', 'new', 1, null]);
  assert.deepEqual([b.screen_hint, b.app_version, b.locale, b.contact_email], [null, null, null, null], 'switch off: nothing stored even if sent');
  assert.equal(u.contact_email, null);
  // Context values are checked when kept; a malformed value is refused rather than stored.
  for (const bad of [{ screen: 'Màn hình' }, { version: '<script>' }, { locale: 'vi_VN' }, { screen: 'x'.repeat(65) }]) {
    await refused(() => submit({ actor: C, context: true, ...bad }), '22023', 'invalid_feedback');
  }
  await refused(() => submit({ actor: C, kind: 'praise' }), '22023', 'invalid_feedback');
  await refused(() => submit({ actor: C, ip: 'not-a-digest' }), '22023', 'invalid_feedback');
});

test('actors: blocked, deleted and unknown accounts are refused; a guest cannot ask to be contacted', async () => {
  await clear();
  await refused(() => submit({ actor: X }), '42501', 'account_blocked');
  await refused(() => submit({ actor: D }), '42501', 'account_blocked');
  await refused(() => submit({ actor: Z }), '42501', 'actor_required');
  await refused(() => submit({ actor: null, contact: true }), '22023', 'contact_requires_account');
  // Staff may leave feedback like anyone else.
  assert.equal((await submit({ actor: T })).duplicate, false);
  assert.equal((await submit({ actor: O })).duplicate, false);
  assert.equal((await rows()).length, 2);
});

test('body: cleaned (controls, bidi, tabs, CR) and trimmed; 1000 characters pass, 1001 and empty do not, on the database too', async () => {
  await clear();
  const r = await submit({ actor: A, body: '  \u0007Lỗi‮ ở\tmàn\r\nHôm nay​﻿ \n\n ' });
  assert.equal((await rows('id = $1', [r.id]))[0].body, 'Lỗi ở màn\nHôm nay');
  const thousand = 'ệ'.repeat(1000);
  const ok = await submit({ actor: B, body: thousand });
  assert.equal((await rows('id = $1', [ok.id]))[0].body.length, 1000);
  await refused(() => submit({ actor: B, body: `${thousand}a` }), '22023', 'feedback_body_too_long');
  // 1001 raw characters of which one is a control character: 1000 after cleaning, accepted.
  assert.equal((await submit({ actor: C, body: `${thousand}\u0001` })).duplicate, false);
  for (const empty of ['', '   ', '\u0007\u0008', '\n\t\r', '‮⁦']) await refused(() => submit({ actor: C, body: empty }), '22023', 'feedback_body_empty');
  await refused(() => submit({ actor: C, body: null }), '22023', 'feedback_body_empty');
  // The table refuses a dirty body even from a direct write by the table owner.
  await admin(async () => {
    await refused(() => db.query(`insert into private.mcy_feedback(client_request_id,kind,body) values (gen_random_uuid(),'idea',$1)`, ['a\u0007b']), '23514');
    await refused(() => db.query(`insert into private.mcy_feedback(client_request_id,kind,body) values (gen_random_uuid(),'idea',$1)`, [' padded ']), '23514');
    await refused(() => db.query(`insert into private.mcy_feedback(client_request_id,kind,body) values (gen_random_uuid(),'idea',$1)`, ['x'.repeat(1001)]), '23514');
    await refused(() => db.query(`insert into private.mcy_feedback(client_request_id,kind,body,contact_email) values (gen_random_uuid(),'idea','x','guest@example.test')`), '23514');
  });
});

test('idempotent: the same request id never makes a second row, costs no quota, and a different text under it is a conflict', async () => {
  await clear();
  const request = randomUUID();
  const first = await submit({ actor: A, request, body: 'Cùng một góp ý' });
  for (let i = 0; i < 3; i++) {
    const again = await submit({ actor: A, request, body: 'Cùng một góp ý' });
    assert.deepEqual([again.id, again.duplicate], [first.id, true]);
  }
  assert.equal((await rows('user_id = $1', [A])).length, 1);
  await refused(() => submit({ actor: A, request, body: 'Khác đi' }), 'PT409', 'feedback_request_conflict');
  await refused(() => submit({ actor: A, request, kind: 'bug', body: 'Cùng một góp ý' }), 'PT409', 'feedback_request_conflict');
  // Another account using the same id gets its own row (unique per actor).
  assert.notEqual((await submit({ actor: B, request, body: 'Cùng một góp ý' })).id, first.id);
  // Guests: one row per request id, even from another address, and the repeat does not count against the bucket.
  const guestRequest = randomUUID();
  const g = await submit({ actor: null, request: guestRequest, ip: ipDigest('198.51.100.7') });
  for (const ip of ['198.51.100.7', '198.51.100.8']) {
    const again = await submit({ actor: null, request: guestRequest, ip: ipDigest(ip) });
    assert.deepEqual([again.id, again.duplicate], [g.id, true]);
  }
  assert.equal((await rows('user_id is null')).length, 1);
  assert.equal(await admin(() => q(db, `select count as v from private.mcy_feedback_guest_buckets where bucket = 'all' and day = ${today}`)), 1);
  // At the account limit a repeat of an accepted request still answers with its receipt.
  for (let i = 0; i < 4; i++) await submit({ actor: C });
  const last = randomUUID();
  await submit({ actor: C, request: last });
  await refused(() => submit({ actor: C }), 'PT429', 'feedback_rate_limited');
  assert.equal((await submit({ actor: C, request: last })).duplicate, true);
});

test('limits: an account 5 per rolling 24 hours', async () => {
  await clear();
  for (let i = 0; i < 5; i++) await submit({ actor: A });
  await refused(() => submit({ actor: A }), 'PT429', 'feedback_rate_limited');
  assert.equal((await rows('user_id = $1', [A])).length, 5);
  assert.equal((await submit({ actor: B })).duplicate, false, 'another account is not affected');
  // The oldest one leaves the window: one more is allowed, then the limit holds again.
  await admin(() => db.query(`update private.mcy_feedback set created_at = now() - interval '24 hours 1 minute'
    where id = (select id from private.mcy_feedback where user_id = $1 order by created_at limit 1)`, [A]));
  assert.equal((await submit({ actor: A })).duplicate, false);
  await refused(() => submit({ actor: A }), 'PT429', 'feedback_rate_limited');
});

test('limits: a guest 3 per day per salted IP bucket, a shared unknown bucket, 200 guests per day in total; no raw IP or digest stored', async () => {
  await clear();
  const ip1 = '203.0.113.21', ip2 = '2001:db8::21';
  for (let i = 0; i < 3; i++) await submit({ actor: null, ip: ipDigest(ip1) });
  await refused(() => submit({ actor: null, ip: ipDigest(ip1) }), 'PT429', 'feedback_rate_limited');
  for (let i = 0; i < 3; i++) await submit({ actor: null, ip: ipDigest(ip2) });
  await refused(() => submit({ actor: null, ip: ipDigest(ip2) }), 'PT429', 'feedback_rate_limited');
  for (let i = 0; i < 3; i++) await submit({ actor: null, ip: null });
  await refused(() => submit({ actor: null, ip: null }), 'PT429', 'feedback_rate_limited');
  assert.equal((await submit({ actor: A })).duplicate, false, 'accounts are not in the guest buckets');
  const buckets = await admin(() => db.query(`select bucket, count from private.mcy_feedback_guest_buckets order by bucket`).then(r => r.rows));
  assert.equal(buckets.length, 5, 'two address buckets, unknown, all, accounts');
  assert.equal(buckets.find(b => b.bucket === 'accounts').count, 1);
  assert.deepEqual(buckets.find(b => b.bucket === 'all').count, 9);
  assert.deepEqual(buckets.find(b => b.bucket === 'unknown').count, 3);
  const salt = await admin(() => q(db, `select salt as v from private.mcy_feedback_daily_salt where day = ${today}`));
  const expected = createHash('sha256').update(`${salt}:${ipDigest(ip1)}`).digest('hex');
  assert.ok(buckets.some(b => b.bucket === expected), 'bucket = sha256(salt:digest)');
  const dump = await admin(() => q(db, `select (select coalesce(jsonb_agg(f), '[]') from private.mcy_feedback f)::text
    || (select jsonb_agg(b) from private.mcy_feedback_guest_buckets b)::text as v`));
  for (const secret of [ip1, ip2, ipDigest(ip1), ipDigest(ip2)]) assert.equal(dump.includes(secret), false, `no ${secret} stored`);
  // Global cap: the circuit breaker closes at 200 for every guest, and a refused try changes no counter.
  await admin(() => db.exec(`update private.mcy_feedback_guest_buckets set count = 199 where bucket = 'all'`));
  await submit({ actor: null, ip: ipDigest('192.0.2.1') });
  await refused(() => submit({ actor: null, ip: ipDigest('192.0.2.2') }), 'PT429', 'feedback_guest_daily_cap');
  assert.equal(await admin(() => q(db, `select count(*)::int as v from private.mcy_feedback_guest_buckets where bucket = encode(sha256(convert_to($1, 'UTF8')), 'hex')`,
    [`${salt}:${ipDigest('192.0.2.2')}`])), 0, 'the refused guest bucket was rolled back');
  assert.equal(await admin(() => q(db, `select count as v from private.mcy_feedback_guest_buckets where bucket = 'all'`)), 200);
  assert.equal((await submit({ actor: B })).duplicate, false, 'accounts still submit');
});

test('anonymous Supabase user: limited as a guest by its address bucket, never stores a contact email, keeps its user id', async () => {
  await clear();
  const ip = ipDigest('2001:db8:7:7::/64');
  await refused(() => submit({ actor: N, contact: true, ip }), '22023', 'contact_requires_account');
  for (let i = 0; i < 3; i++) await submit({ actor: N, ip });
  await refused(() => submit({ actor: N, ip }), 'PT429', 'feedback_rate_limited');
  // The same address bucket is shared with plain guests, and anonymous rows count in the all-guests row, not the accounts row.
  await refused(() => submit({ actor: null, ip }), 'PT429', 'feedback_rate_limited');
  const counters = await admin(() => db.query(`select bucket, count from private.mcy_feedback_guest_buckets where day = ${today}`).then(r => r.rows));
  assert.equal(counters.find(c => c.bucket === 'all').count, 3);
  assert.equal(counters.some(c => c.bucket === 'accounts'), false);
  // Without an address: the shared unknown bucket, as for guests.
  for (let i = 0; i < 3; i++) await submit({ actor: N, ip: null });
  await refused(() => submit({ actor: N, ip: null }), 'PT429', 'feedback_rate_limited');
  const mine = await rows('user_id = $1', [N]);
  assert.equal(mine.length, 6);
  assert.ok(mine.every(r => r.contact_email === null));
  // Idempotency is per user id, as for accounts.
  await clear();
  const request = randomUUID();
  const first = await submit({ actor: N, request, ip });
  assert.equal((await submit({ actor: N, request, ip })).id, first.id);
  // Removing the anonymous user removes its feedback (cascade).
  await admin(() => db.query('delete from auth.users where id = $1', [N]));
  assert.equal((await rows('user_id = $1', [N])).length, 0);
  await admin(() => db.query(`insert into auth.users(id,is_anonymous) values ($1,true)`, [N]));
});

test('limits: every signed-in account together 1000 per day (same public code, nothing else changes); guests are not affected', async () => {
  await clear();
  await admin(() => db.exec(`insert into private.mcy_feedback_guest_buckets(bucket, day, count) values ('accounts', ${today}, 998)`));
  await submit({ actor: A });
  await submit({ actor: B });
  const before = await rows();
  await refused(() => submit({ actor: C }), 'PT429', 'feedback_account_daily_cap');
  await refused(() => submit({ actor: U }), 'PT429', 'feedback_account_daily_cap');
  assert.equal((await rows()).length, before.length, 'nothing stored');
  assert.equal(await admin(() => q(db, `select count as v from private.mcy_feedback_guest_buckets where bucket = 'accounts' and day = ${today}`)), 1000);
  assert.equal((await submit({ actor: null })).duplicate, false, 'guests still submit');
  assert.equal((await submit({ actor: N })).duplicate, false, 'anonymous users count as guests');
  // The personal limit is checked first, so a refused account does not use the shared count.
  await admin(() => db.exec(`update private.mcy_feedback_guest_buckets set count = 10 where bucket = 'accounts'`));
  for (let i = 0; i < 4; i++) await submit({ actor: A });
  await refused(() => submit({ actor: A }), 'PT429', 'feedback_rate_limited');
  assert.equal(await admin(() => q(db, `select count as v from private.mcy_feedback_guest_buckets where bucket = 'accounts'`)), 14);
  // The table refuses an accounts count above 1000 and a guest bucket above 200.
  await admin(async () => {
    await refused(() => db.exec(`update private.mcy_feedback_guest_buckets set count = 1001 where bucket = 'accounts'`), '23514');
    await refused(() => db.exec(`update private.mcy_feedback_guest_buckets set count = 201 where bucket = 'all'`), '23514');
  });
});

test('lazy retention: old salts and buckets go on submit, rows older than 12 months on the Owner list read', async () => {
  await clear();
  await admin(() => db.exec(`insert into private.mcy_feedback_daily_salt(day, salt) values (${today} - 1, repeat('a', 64)), (${today} - 3, repeat('b', 64));
    insert into private.mcy_feedback_guest_buckets(bucket, day, count) values ('unknown', ${today} - 1, 3), ('unknown', ${today} - 2, 3), ('all', ${today} - 5, 200);`));
  await submit({ actor: null, ip: ipDigest('203.0.113.99') });
  const salts = await admin(() => db.query(`select day = ${today} as today from private.mcy_feedback_daily_salt`).then(r => r.rows));
  assert.deepEqual(salts, [{ today: true }], 'only the current day salt is kept');
  const old = await admin(() => q(db, `select count(*)::int as v from private.mcy_feedback_guest_buckets where day < ${today}`));
  assert.equal(old, 1, 'yesterday is kept (48 hours), older buckets are gone');
  // A guest yesterday at the cap does not limit today.
  for (let i = 0; i < 3; i++) await submit({ actor: null, ip: null });
  // Retention.
  const keep = await submit({ actor: A, body: 'Giữ lại' });
  const expire = await submit({ actor: B, body: 'Quá hạn' });
  await admin(() => db.query(`update private.mcy_feedback set created_at = now() - interval '12 months 1 day' where id = $1`, [expire.id]));
  const page = await list(O);
  assert.equal(page.purged, 1);
  assert.equal(page.items.some(i => i.id === expire.id), false);
  assert.equal(page.items.some(i => i.id === keep.id), true);
  assert.equal((await rows('id = $1', [expire.id])).length, 0);
  // A day without submissions: the Owner's read also clears past salts and old counters.
  await admin(() => db.exec(`insert into private.mcy_feedback_daily_salt(day, salt) values (${today} - 2, repeat('c', 64));
    insert into private.mcy_feedback_guest_buckets(bucket, day, count) values ('unknown', ${today} - 4, 1);`));
  await list(O);
  assert.equal(await admin(() => q(db, `select count(*)::int as v from private.mcy_feedback_daily_salt where day < ${today}`)), 0);
  assert.equal(await admin(() => q(db, `select count(*)::int as v from private.mcy_feedback_guest_buckets where day < ${today} - 1`)), 0);
});

test('lazy retention on submit: an accepted submit deletes up to 100 expired rows, oldest first; a refused one deletes nothing', async () => {
  await clear();
  await admin(() => db.query(`insert into private.mcy_feedback(user_id, client_request_id, kind, body, created_at)
    select $1::uuid, gen_random_uuid(), 'idea', 'Cũ ' || g, now() - interval '12 months' - make_interval(days => g) from generate_series(1, 150) g`, [B]));
  const fresh = await submit({ actor: A, body: 'Mới' });
  const left = await rows("body like 'Cũ %'");
  assert.equal(left.length, 50, '100 of 150 deleted by one submit');
  assert.ok(left.every(r => Number(r.body.slice(3)) <= 50), 'the oldest went first');
  // A refused submit rolls its deletion back: still lazy, never on time by itself.
  for (let i = 0; i < 4; i++) await submit({ actor: A });
  await refused(() => submit({ actor: A }), 'PT429', 'feedback_rate_limited');
  assert.equal((await rows("body like 'Cũ %'")).length, 0, 'the four accepted submits finished the rest');
  await admin(() => db.query(`insert into private.mcy_feedback(user_id, client_request_id, kind, body, created_at)
    values ($1::uuid, gen_random_uuid(), 'idea', 'Cũ 0', now() - interval '13 months')`, [B]));
  await refused(() => submit({ actor: A }), 'PT429', 'feedback_rate_limited');
  assert.equal((await rows("body like 'Cũ %'")).length, 1, 'refused: rolled back with the rest of the call');
  assert.equal((await rows('id = $1', [fresh.id])).length, 1, 'rows younger than 12 months stay');
});

test('cleaning parity: private.mcy_feedback_clean and cleanFeedbackText change exactly the same code points (U+0001..U+FFFD)', async () => {
  const { cleanFeedbackText } = await import(pathToFileURL(path.join(__dirname, '../supabase/functions/_shared/feedbackContract.ts')).href);
  const changedInDatabase = await admin(() => q(db, `select coalesce(jsonb_agg(c order by c), '[]') as v from generate_series(1, 65533) c
    where (c < 55296 or c > 57343) and private.mcy_feedback_clean('a' || chr(c) || 'b') <> 'a' || chr(c) || 'b'`));
  const changedAtEdge = [];
  for (let c = 1; c <= 0xfffd; c++) {
    if (c >= 0xd800 && c <= 0xdfff) continue;
    // Unicode NFC happens only at the Edge, so compare against the composed text.
    const raw = `a${String.fromCharCode(c)}b`;
    if (cleanFeedbackText(raw) !== raw.normalize('NFC')) changedAtEdge.push(c);
  }
  assert.deepEqual(changedInDatabase, changedAtEdge);
  assert.ok(changedAtEdge.includes(0x2028) && changedAtEdge.includes(0x00ad) && changedAtEdge.includes(0x061c) && changedAtEdge.includes(0x2064));
});

test('Owner inbox: filters, 25 per page with the filter total, get, update with revision (PT409 when stale), delete; Owner only', async () => {
  await clear();
  await admin(() => db.query(`insert into private.mcy_feedback(user_id, client_request_id, kind, body, status, created_at)
    select case when g % 2 = 0 then $1::uuid end, gen_random_uuid(), (array['idea','dislike','bug'])[1 + g % 3], 'Góp ý số ' || g,
      case when g <= 10 then 'done' else 'new' end, now() - make_interval(mins => g)
    from generate_series(1, 60) g`, [A]));
  const first = await list(O);
  assert.deepEqual([first.total, first.page, first.page_size, first.items.length], [60, 1, 25, 25]);
  assert.deepEqual(first.status_counts, { new: 50, triaged: 0, done: 10 });
  assert.equal(first.items[0].body, 'Góp ý số 1', 'newest first');
  const third = await list(O, { page: 3 });
  assert.equal(third.items.length, 10);
  assert.equal((await list(O, { page: 4 })).items.length, 0);
  const bugs = await list(O, { kind: 'bug' });
  assert.equal(bugs.total, 20);
  assert.ok(bugs.items.every(i => i.kind === 'bug'));
  const doneBugs = await list(O, { kind: 'bug', status: 'done' });
  assert.equal(doneBugs.total, (await rows("kind = 'bug' and status = 'done'")).length);
  assert.deepEqual(Object.keys(first.items[0]).sort(), ['app_version', 'body', 'contact_email', 'created_at', 'from_account', 'id', 'kind', 'locale',
    'owner_note', 'revision', 'screen_hint', 'status', 'updated_at'], 'no user id leaves the database');
  for (const bad of [{ kind: 'praise' }, { status: 'open' }, { page: 0 }, { page: 10001 }]) await refused(() => list(O, bad), '22023', 'invalid_filter');

  const item = first.items[3];
  assert.deepEqual(await get(O, item.id), item);
  const saved = await update(O, item.id, 'triaged', '  Đã xem,\tsẽ sửa‮  ', item.revision);
  assert.deepEqual([saved.status, saved.owner_note, saved.revision], ['triaged', 'Đã xem, sẽ sửa', item.revision + 1]);
  await refused(() => update(O, item.id, 'done', null, item.revision), 'PT409', 'feedback_changed');
  const cleared = await update(O, item.id, 'done', '   ', saved.revision);
  assert.deepEqual([cleared.status, cleared.owner_note], ['done', null]);
  await refused(() => update(O, item.id, 'done', 'x'.repeat(2001), cleared.revision), '22023', 'owner_note_too_long');
  assert.equal((await update(O, item.id, 'done', 'x'.repeat(2000), cleared.revision)).owner_note.length, 2000);
  await refused(() => update(O, item.id, 'closed', null, 4), '22023', 'invalid_feedback_update');
  await refused(() => update(O, randomUUID(), 'done', null, 1), '22023', 'feedback_not_found');
  await refused(() => remove(O, item.id, 1), 'PT409', 'feedback_changed');
  assert.deepEqual(await remove(O, item.id, 4), { id: item.id, deleted: true });
  await refused(() => get(O, item.id), '22023', 'feedback_not_found');
  await refused(() => remove(O, item.id, 4), '22023', 'feedback_not_found');
  // Every accepted Owner change is audited like other Owner actions: ids, kind, status change, revision; no body or note text.
  const audit = await admin(() => db.query(`select actor_id, actor_type, action, object_schema, object_table, object_id, outcome, metadata
    from private.audit_events where object_table = 'mcy_feedback' order by occurred_at, created_at, action desc`).then(r => r.rows));
  assert.deepEqual(audit.map(a => [a.action, a.actor_id, a.actor_type, a.object_schema, a.object_id, a.outcome]), [
    ['feedback.updated', O, 'user', 'private', item.id, 'success'], ['feedback.updated', O, 'user', 'private', item.id, 'success'],
    ['feedback.updated', O, 'user', 'private', item.id, 'success'], ['feedback.deleted', O, 'user', 'private', item.id, 'success']]);
  assert.deepEqual(audit[0].metadata, { kind: item.kind, status_from: item.status, status_to: 'triaged', note_changed: true, revision: item.revision + 1 });
  assert.deepEqual(audit[3].metadata, { kind: item.kind, status: 'done', revision: 4, from_account: item.from_account });
  const auditText = JSON.stringify(audit);
  for (const secret of [item.body, 'Đã xem', 'sẽ sửa', 'x'.repeat(50)]) assert.equal(auditText.includes(secret), false, `audit has no ${secret}`);

  // Teacher, reviewer, learner, unknown, banned and deleted actors: refused before anything is read or written.
  const other = first.items[5];
  for (const actor of [T, R, A, Z, X, D, null]) {
    await refused(() => list(actor), '42501');
    await refused(() => get(actor, other.id), '42501');
    await refused(() => update(actor, other.id, 'done', 'x', other.revision), '42501');
    await refused(() => remove(actor, other.id, other.revision), '42501');
  }
  assert.equal((await rows('id = $1', [other.id]))[0].revision, other.revision);
});

test('account deletion: delete_my_account removes the account feedback (cascade), guests and other accounts keep theirs', async () => {
  await clear();
  await submit({ actor: A, body: 'Của A', contact: true });
  await submit({ actor: A, body: 'Của A lần hai' });
  await submit({ actor: B, body: 'Của B' });
  await submit({ actor: null, body: 'Của khách' });
  await admin(async () => {
    await identity(db, A);
    await db.query('select public.delete_my_account($1)', ['DELETE_MY_ACCOUNT']);
    await db.exec('reset role;');
  });
  const left = await rows();
  assert.deepEqual(left.map(r => r.body).sort(), ['Của B', 'Của khách']);
  assert.equal(JSON.stringify(left).includes('learner.a@example.test'), false);
});
