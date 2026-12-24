// Replays the migration chain applied on mcy-staging (ledger through 20261203141401, then the five AI-chain files of 5/12) and then
// 20261224081450_consent_terms_0_2_privacy_0_8.sql LAST, with fictional platform scaffolding and fictional people (example.test).
// PL-03 Part 2 (plan plans/active/2026-12-24-pl03-consent-screen.md): the required consent ids become terms-review-0.2 and
// privacy-review-0.8 in every server check that hardcoded the 0.1 ids. Proves: the five functions change and nothing else does
// (every other function byte for byte, every ACL, RLS flag, policy and search_path); a person on the 0.1 grants is refused by the
// check-in writers, the practice gate and the AI admission, and is accepted again once both new ids are granted; one new id is not
// enough; wellbeing keeps its own ids; the ledger is not rewritten; the drift guard refuses a changed function, a second
// occurrence and a second run. Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const { assert, read, one, newDb, identity, saveCheckin, stagingConsentAcl, aiChainFirst } = require('./support/pglite-chain.cjs');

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
const candidate = '20261224081450_consent_terms_0_2_privacy_0_8.sql';

const OLD = { terms: 'terms-review-0.1', privacy: 'privacy-review-0.1' };
const NEW = { terms: 'terms-review-0.2', privacy: 'privacy-review-0.8' };
const WELLBEING = 'wellbeing-data-review-0.2';
const AI = 'ai-processing-review-1.0';
const id = n => `c2000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const U1 = id(1), U2 = id(2), U3 = id(3), U4 = id(4);
const PATCHED = ['private.mcy_practice_consent_ok(uuid)', 'public.mcy_ai_begin_request(uuid,uuid)', 'public.mcy_ai_read_admission_state(uuid)',
  'public.save_my_checkin_with_current_consent(date,text,smallint,text,text,jsonb,text)',
  'public.save_my_checkin_for_current_user_with_current_consent(uuid,date,text,smallint,text,text,jsonb,text)'];
const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const admin = async (db, fn) => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);

// One ledger row, written as admin the way the ledger itself would hold it (the learner write boundary is rehearsed elsewhere).
const grant = (db, user, purpose, version, action = 'granted') => admin(db, () => db.query(
  `insert into private.consent_events(user_id,purpose,action,policy_version,source,occurred_at) values($1,$2,$3,$4,'settings',clock_timestamp())`,
  [user, purpose, action, version]));
const learnerRecord = async (db, user, purpose, version) => { await identity(db, user); try {
  return await db.query('select public.record_my_consent($1,$2,$3,$4,$5,$6)', [purpose, 'granted', version, 'onboarding', crypto.randomUUID(), 'web']);
} finally { await db.exec('reset role; set role service_role;'); } };
const checkin = async (db, user, key) => { await identity(db, user); try { return await saveCheckin(db, user, key); } finally { await db.exec('reset role; set role service_role;'); } };
// The legacy writer is not executable by the API roles on staging; call it as admin with the learner's claim (its consent logic is what is proved).
const legacyCheckin = (db, user, date, key) => admin(db, async () => {
  await db.exec(`set request.jwt.claim.sub='${user}'; set request.jwt.claim.role='authenticated';`);
  return one(db, `select * from public.save_my_checkin_with_current_consent($1::date,'Asia/Bangkok',2::smallint,'none_now','standalone','[]'::jsonb,$2)`, [date, key]);
});
const practiceOk = (db, user) => admin(db, () => q(db, 'select private.mcy_practice_consent_ok($1::uuid) as v', [user]));
const admission = (db, user) => q(db, 'select public.mcy_ai_read_admission_state($1::uuid) as v', [user]);
const beginAi = (db, user) => q(db, 'select public.mcy_ai_begin_request($1::uuid,$2::uuid) as v', [user, crypto.randomUUID()]);

const defs = db => q(db, `select jsonb_object_agg(n.nspname || '.' || p.proname || '(' || replace(oidvectortypes(p.proargtypes), ' ', '') || ')', md5(p.prosrc)) as v
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')`);
const aclSnapshot = db => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '') || '|' || p.proowner::regrole::text
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
) s`);

// The chain up to (not including) the candidate, with Supabase's default privileges and staging's consent ACL, and fictional users.
async function build() {
  const db = await newDb();
  for (const f of later) await db.exec(read(f));
  for (const schema of ['public', 'private']) {
    for (const kind of ['functions', 'tables', 'sequences']) await db.exec(`alter default privileges in schema ${schema} grant all on ${kind} to anon, authenticated, service_role;`);
  }
  await stagingConsentAcl(db);
  for (const f of aiChain) await db.exec(read(f));
  for (const [u, n] of [[U1, 'one'], [U2, 'two'], [U3, 'three'], [U4, 'four']]) {
    await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())', [u, `${n}.fictional@example.test`]);
  }
  await db.exec('set role service_role;');
  return db;
}
async function enableAi(db) {
  await admin(db, () => db.exec(`update private.ai_configurations set enabled = true, model_id = 'fictional-model'`));
}

test('the migration patches exactly the five consent functions and changes no other function, ACL, RLS flag, policy, search_path or owner', async () => {
  const db = await build();
  try {
    const defsBefore = await defs(db), aclBefore = await aclSnapshot(db);
    await db.exec('reset role;');
    await db.exec(read(candidate));
    await db.exec('set role service_role;');
    const defsAfter = await defs(db), aclAfter = await aclSnapshot(db);
    assert.deepEqual(aclAfter, aclBefore, 'ACL, definer flag, search_path, owner, RLS and policies are unchanged');
    const changed = Object.keys(defsAfter).filter(k => defsAfter[k] !== defsBefore[k]).sort();
    assert.deepEqual(changed, [...PATCHED].sort());
    assert.deepEqual(Object.keys(defsAfter).sort(), Object.keys(defsBefore).sort(), 'no function added or removed');
    const text = await q(db, `select string_agg(p.prosrc, E'\\n') as v from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','private')`);
    for (const old of Object.values(OLD)) assert.ok(!text.includes(old), `${old} is named by no function any more`);
    for (const next of Object.values(NEW)) assert.ok(text.includes(next), `${next} is named by a function`);
    // The functions that do not name the ids are untouched, and the wellbeing 0.1 grant is still accepted by the check-in writer.
    assert.ok(text.includes('wellbeing-data-review-0.1'));
  } finally { await db.close(); }
});

test('a person on the 0.1 grants is refused by the check-in writers, the practice gate and AI admission until both new ids are granted', async () => {
  const db = await build();
  try {
    for (const user of [U1, U2, U3]) {
      await grant(db, user, 'terms', OLD.terms); await grant(db, user, 'privacy', OLD.privacy);
      await grant(db, user, 'wellbeing_data', WELLBEING); await grant(db, user, 'ai_processing', AI);
    }
    await enableAi(db);
    // Before: the 0.1 grants work everywhere.
    assert.equal(await practiceOk(db, U1), true);
    assert.equal((await admission(db, U1)).consent_current, true);
    assert.equal((await checkin(db, U1, 'before-0001')).checkin_id !== undefined, true);
    assert.equal((await beginAi(db, U1)).enabled, true);

    await db.exec('reset role;'); await db.exec(read(candidate)); await db.exec('set role service_role;');

    // After: the same people are refused (the ledger still holds their 0.1 grants, untouched).
    assert.equal(await practiceOk(db, U1), false);
    assert.equal((await admission(db, U1)).consent_current, false);
    await refused(() => checkin(db, U1, 'after-0001'), '42501', 'Current consent required before saving check-ins');
    await refused(() => beginAi(db, U1), '42501', 'Current consent required');
    assert.equal(await admin(db, () => q(db, `select count(*)::int as v from private.consent_events where user_id = $1 and policy_version = any($2)`, [U1, Object.values(OLD)])), 2);

    // The legacy writer (no wellbeing check) names the same ids.
    await refused(() => legacyCheckin(db, U1, '2026-10-11', 'legacy-0001'), '42501', 'Current terms and privacy consent required');

    // One new id is not enough, in either order: terms 0.2 alone, privacy 0.8 alone.
    await learnerRecord(db, U2, 'terms', NEW.terms);
    assert.equal(await practiceOk(db, U2), false);
    await refused(() => checkin(db, U2, 'one-id-0001'), '42501');
    await learnerRecord(db, U3, 'privacy', NEW.privacy);
    assert.equal(await practiceOk(db, U3), false);
    await refused(() => checkin(db, U3, 'one-id-0002'), '42501');

    // Both new ids, recorded through the learner's own RPC: accepted again everywhere.
    await learnerRecord(db, U1, 'terms', NEW.terms); await learnerRecord(db, U1, 'privacy', NEW.privacy);
    assert.equal(await practiceOk(db, U1), true);
    assert.equal((await admission(db, U1)).consent_current, true);
    assert.equal((await checkin(db, U1, 'after-0002')).checkin_id !== undefined, true);
    assert.equal((await beginAi(db, U1)).enabled, true);
    assert.ok((await legacyCheckin(db, U1, '2026-10-12', 'legacy-0002')).checkin_id);
    // The app reads the current ids back for the client check.
    await identity(db, U1);
    const versions = (await db.query('select public.get_my_consent_policy_versions() as v')).rows[0].v;
    assert.equal(versions.terms, NEW.terms); assert.equal(versions.privacy, NEW.privacy);
    await db.exec('reset role; set role service_role;');
  } finally { await db.close(); }
});

test('revoking the new grant stops writes again, and a person who never consented is still refused', async () => {
  const db = await build();
  try {
    await grant(db, U1, 'wellbeing_data', WELLBEING);
    await db.exec('reset role;'); await db.exec(read(candidate)); await db.exec('set role service_role;');
    await refused(() => checkin(db, U1, 'never-0001'), '42501');
    await learnerRecord(db, U1, 'terms', NEW.terms); await learnerRecord(db, U1, 'privacy', NEW.privacy);
    assert.equal((await checkin(db, U1, 'granted-0001')).checkin_id !== undefined, true);
    await grant(db, U1, 'privacy', NEW.privacy, 'revoked');
    assert.equal(await practiceOk(db, U1), false);
    await refused(() => checkin(db, U1, 'revoked-0001'), '42501');
  } finally { await db.close(); }
});

test('drift guard: a changed function, a second occurrence of an old id and a second run are all refused, and nothing is patched', async () => {
  const cases = [
    ['a function whose old id is gone', `create or replace function private.mcy_practice_consent_ok(p_user_id uuid) returns boolean language sql stable security definer set search_path = '' as $$ select true $$;`, /drift guard: private\.mcy_practice_consent_ok\(uuid\) changed \(an old consent id was found 0 times/],
    ['an old id named twice', `create or replace function public.mcy_ai_read_admission_state(p_actor_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$ select to_jsonb('terms-review-0.1 privacy-review-0.1 terms-review-0.1'::text) $$;`, /drift guard: public\.mcy_ai_read_admission_state\(uuid\) changed \(an old consent id was found 2 times/],
    ['a sixth function naming an old id', `create function public.mcy_fictional_sixth() returns text language sql security definer set search_path = '' as $$ select 'terms-review-0.1' $$;`, /drift guard: 1 function\(s\) still name an old terms or privacy consent id/],
  ];
  for (const [name, sql, pattern] of cases) {
    const db = await build();
    try {
      await db.exec('reset role;');
      await db.exec(sql);
      const before = await defs(db);
      await assert.rejects(() => db.exec(read(candidate)), e => pattern.test(e.message), name);
      assert.deepEqual(await defs(db), before, `${name}: a refused run leaves every function as it was`);
    } finally { await db.close(); }
  }
  const db = await build();
  try {
    await db.exec('reset role;');
    await db.exec(read(candidate));
    await assert.rejects(() => db.exec(read(candidate)), e => /drift guard: .* changed \(an old consent id was found 0 times/.test(e.message), 'second run');
  } finally { await db.close(); }
});
