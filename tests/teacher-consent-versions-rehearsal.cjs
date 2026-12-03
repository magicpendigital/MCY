// Replays the migration chain applied on mcy-staging (through 20261202163418, public teacher certificates) and then
// 20261203062431_teacher_consent_versions_1203.sql LAST, with fictional platform scaffolding. Owner 3/12: the three teacher consent
// texts name "Một chút yoga", so their version strings move to 2026-12-03. The new migration must change only those three function
// bodies (owner, ACL, security definer, search_path kept), refuse the old strings, accept the new ones, leave stored rows alone and
// refuse to run on a drifted function. Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const { assert, read, one, newDb } = require('./support/pglite-chain.cjs');

const later = ['20261023171210_delete_my_account.sql', '20261102173348_reading_publication.sql', '20261102173513_add_glute_body_region.sql',
  '20261108111116_content_foundation.sql', '20261108162119_content_display.sql', '20261109022545_content_publication.sql',
  '20261110175347_content_snapshot_screens.sql', '20261127031613_teacher_control_plane_rpcs.sql', '20261127072022_teacher_invite_account_kind.sql',
  '20261128030007_teacher_course_groups.sql', '20261128043923_teacher_content_tracking.sql', '20261128053426_content_review_shares.sql',
  '20261128190142_owner_teacher_roster.sql', '20261129152639_transfer_content_to_teacher.sql', '20261129153526_teacher_profiles.sql',
  '20261129153729_transfer_reading_units.sql', '20261129161719_teacher_certificates.sql', '20261130015023_teacher_course_guidance.sql',
  '20261130021317_teacher_reading_units.sql', '20261130030511_invite_open_count.sql', '20261130030555_practice_entries.sql',
  '20261130030610_wellbeing_consent_0_2.sql', '20261130065700_course_expert_review.sql', '20261130140259_teacher_public_pages.sql',
  '20261130161223_teacher_portraits.sql', '20261130173337_account_sync.sql', '20261201025248_content_review_limit_50.sql',
  '20261201044104_saved_lessons_by_account.sql', '20261201095044_teacher_profile_save_send.sql', '20261202163418_teacher_certificates_public.sql'];
const candidate = '20261203062431_teacher_consent_versions_1203.sql';

const id = n => `59800000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const O = id(1), T = id(2);
const OLD = { cert: 'teacher-certificate-2026-11-29', portrait: 'teacher-portrait-2026-11-30', pub: 'teacher-certificate-public-2026-12-02' };
const NEW = { cert: 'teacher-certificate-2026-12-03', portrait: 'teacher-portrait-2026-12-03', pub: 'teacher-certificate-public-2026-12-03' };
const sigs = ['public.mcy_teacher_certificate_begin(uuid,text,text,integer,text,text,integer,text)', 'public.mcy_teacher_portrait_begin(uuid,integer,text)',
  'public.mcy_teacher_certificate_public_set(uuid,uuid,boolean,text,text)'];

const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
const asAdmin = async (db, fn) => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };

const certBegin = (db, version) => q(db, 'select public.mcy_teacher_certificate_begin($1::uuid,$2,$3,$4::int,$5,$6,$7::int,$8) as v',
  [T, 'RYT 200 (fictional)', 'Fictional School', 2020, '', 'image/jpeg', 2048, version]);
const portraitBegin = (db, version) => q(db, 'select public.mcy_teacher_portrait_begin($1::uuid,$2::int,$3) as v', [T, 40960, version]);
const pubSet = (db, cid, version) => q(db, 'select public.mcy_teacher_certificate_public_set($1::uuid,$2::uuid,true,$3,$4) as v', [T, cid, 'original', version]);

const aclSnapshot = db => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || p.proowner::regrole::text || '|' || coalesce(array_to_string(p.proconfig, ','), '')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
) s`);
const defOf = (db, sig) => q(db, 'select pg_get_functiondef($1::regprocedure) as v', [sig]);

async function fixture() {
  const db = await newDb();
  for (const f of later) await db.exec(read(f));
  await db.exec('alter default privileges in schema public grant all on functions to anon, authenticated, service_role;');
  await db.exec('alter default privileges in schema private grant all on functions to anon, authenticated, service_role;');
  await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'owner.fictional@example.test',now()),($2,'teacher.fictional@example.test',now())`, [O, T]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture'),($2,'teacher','global','Fictional fixture')`, [O, T]);
  await db.query(`insert into public.teachers(user_id,public_name,active) values($1,'Invite name T',true)`, [T]);
  await db.exec('set role service_role;');
  return db;
}
const apply = db => asAdmin(db, () => db.exec(read(candidate)));

test('before the migration only the old strings work (sanity), so the new ones are really what changes', async () => {
  const db = await fixture();
  try {
    await refused(() => certBegin(db, NEW.cert), '22023', 'consent_required');
    await refused(() => portraitBegin(db, NEW.portrait), '22023', 'consent_required');
    const c = await certBegin(db, OLD.cert);
    await q(db, 'select public.mcy_teacher_certificate_finish($1::uuid,$2::uuid,2048,$3) as v', [T, c.id, 'image/jpeg']);
    await refused(() => pubSet(db, c.id, NEW.pub), '22023', 'consent_required');
    assert.equal((await pubSet(db, c.id, OLD.pub)).certificate_id, c.id);
  } finally { await db.close(); }
});

test('after the migration the old strings are refused, the new ones work, and stored rows keep the version they were given', async () => {
  const db = await fixture();
  try {
    const oldCert = await certBegin(db, OLD.cert);
    await q(db, 'select public.mcy_teacher_certificate_finish($1::uuid,$2::uuid,2048,$3) as v', [T, oldCert.id, 'image/jpeg']);
    const oldPortrait = await portraitBegin(db, OLD.portrait);
    await pubSet(db, oldCert.id, OLD.pub);
    const rows = () => asAdmin(db, async () => ({
      cert: (await db.query('select id, consent_version, consented_at from private.mcy_teacher_certificates order by id')).rows,
      portrait: (await db.query('select id, consent_version, consented_at from private.mcy_teacher_portraits order by id')).rows,
      pub: (await db.query('select certificate_id, consent_version, consented_at from private.mcy_teacher_certificate_public order by certificate_id')).rows }));
    const stored = await rows();
    assert.deepEqual(stored.cert.map(r => r.consent_version), [OLD.cert]);
    assert.deepEqual(stored.portrait.map(r => r.consent_version), [OLD.portrait]);
    assert.deepEqual(stored.pub.map(r => r.consent_version), [OLD.pub]);

    await apply(db);
    assert.deepEqual(await rows(), stored, 'migration touched no stored row');

    await refused(() => certBegin(db, OLD.cert), '22023', 'consent_required');
    await refused(() => portraitBegin(db, OLD.portrait), '22023', 'consent_required');
    await refused(() => pubSet(db, oldCert.id, OLD.pub), '22023', 'consent_required');
    for (const bad of [null, '', 'teacher-certificate-2026-12-04']) {
      await refused(() => certBegin(db, bad), '22023', 'consent_required');
      await refused(() => portraitBegin(db, bad), '22023', 'consent_required');
    }
    // A cross-use of the other consent's string is no consent either.
    await refused(() => certBegin(db, NEW.pub), '22023', 'consent_required');
    await refused(() => pubSet(db, oldCert.id, NEW.cert), '22023', 'consent_required');

    const c2 = await certBegin(db, NEW.cert);
    const p2 = await portraitBegin(db, NEW.portrait);
    await q(db, 'select public.mcy_teacher_certificate_finish($1::uuid,$2::uuid,2048,$3) as v', [T, c2.id, 'image/jpeg']);
    await pubSet(db, c2.id, NEW.pub);
    const now = await rows();
    assert.equal(now.cert.find(r => r.id === c2.id).consent_version, NEW.cert);
    assert.equal(now.portrait.find(r => r.id === p2.id).consent_version, NEW.portrait);
    assert.equal(now.pub.find(r => r.certificate_id === c2.id).consent_version, NEW.pub);
    assert.equal(now.cert.find(r => r.id === oldCert.id).consent_version, OLD.cert, 'the earlier consent keeps its own version');
    // Unticking never needs a consent string.
    assert.ok(await q(db, 'select public.mcy_teacher_certificate_public_set($1::uuid,$2::uuid,false,null,null) as v', [T, c2.id]));
    void oldPortrait;
  } finally { await db.close(); }
});

test('only the three function bodies change; owner, ACL, security definer, search_path and every other object stay as they were', async () => {
  const db = await fixture();
  try {
    const before = await aclSnapshot(db);
    const defsBefore = Object.fromEntries(await Promise.all(sigs.map(async s => [s, await defOf(db, s)])));
    await apply(db);
    assert.deepEqual(await aclSnapshot(db), before);
    const pairs = [[sigs[0], OLD.cert, NEW.cert], [sigs[1], OLD.portrait, NEW.portrait], [sigs[2], OLD.pub, NEW.pub]];
    for (const [sig, o, n] of pairs) {
      const after = await defOf(db, sig);
      assert.equal(after, defsBefore[sig].replace(`'${o}'`, `'${n}'`), `${sig} differs only in the version literal`);
      assert.ok(!after.includes(`'${o}'`) && after.includes(`'${n}'`));
      const f = await one(db, `select p.prosecdef as d, array_to_string(p.proconfig,',') as c from pg_proc p where p.oid = $1::regprocedure`, [sig]);
      assert.equal(f.d, true, `${sig} security definer`);
      assert.equal(f.c, 'search_path=""', `${sig} empty search_path`);
      for (const role of ['public', 'anon', 'authenticated']) {
        assert.equal((await one(db, `select has_function_privilege($1,$2,'EXECUTE') as v`, [role === 'public' ? 'anon' : role, sig])).v, false, `${sig} ${role}`);
      }
      assert.equal((await one(db, `select has_function_privilege('service_role',$1,'EXECUTE') as v`, [sig])).v, true, `${sig} service_role`);
    }
  } finally { await db.close(); }
});

test('the drift guard refuses a second run and a function that is not what it expects', async () => {
  const db = await fixture();
  try {
    await apply(db);
    await refused(() => apply(db), '55000');
  } finally { await db.close(); }
  const drifted = await fixture();
  try {
    // A function whose version literal appears twice (or was edited) is not patched.
    const def = (await defOf(drifted, sigs[1])).replace(`'${OLD.portrait}'`, `'${OLD.portrait}' and 'x' = 'x' and p_consent_version is distinct from '${OLD.portrait}'`);
    await asAdmin(drifted, () => drifted.exec(def));
    await refused(() => apply(drifted), '55000');
    // Rolled back as a whole: the other two functions still hold the old strings.
    for (const [sig, o] of [[sigs[0], OLD.cert], [sigs[2], OLD.pub]]) assert.ok((await defOf(drifted, sig)).includes(`'${o}'`), `${sig} unchanged after the refusal`);
  } finally { await drifted.close(); }
  const missing = await fixture();
  try {
    await asAdmin(missing, () => missing.exec('drop function public.mcy_teacher_portrait_begin(uuid,integer,text)'));
    await refused(() => apply(missing), '55000');
  } finally { await missing.close(); }
});
