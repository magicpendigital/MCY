// Replays the migration chain applied on mcy-staging (through 20261201095044, "save is send") and then
// 20261202163418_teacher_certificates_public.sql LAST, with fictional platform scaffolding. Teacher trust slice C1 (Owner 2/12): a
// certificate the teacher ticked, the Owner accepted and did not block, reaches learners as text plus a PUBLIC COPY of its file under a
// random name; untick, block, revoke, delete and account deletion take it out at once; the verify badge never changes. Supplements, and
// is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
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
  '20261201044104_saved_lessons_by_account.sql', '20261201095044_teacher_profile_save_send.sql'];
const candidate = '20261202163418_teacher_certificates_public.sql';

const id = n => `59700000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const O = id(1), T = id(2), U = id(3), E = id(4), L = id(5);
const CERT_CONSENT = 'teacher-certificate-2026-11-29';
const PUB_CONSENT = 'teacher-certificate-public-2026-12-02';
const OWNER_NOTE = 'Checked the fictional school list, private note.';
const newNames = ['mcy_teacher_certificate_public', 'mcy_teacher_certificate_redacted_', 'mcy_owner_teacher_certificate_public_', 'mcy_certificate_public_',
  'mcy_teacher_public_json'];
const newTables = ['mcy_teacher_certificate_public', 'mcy_teacher_certificate_public_files'];
const services = ['public.mcy_teacher_certificate_public_read(uuid)', 'public.mcy_teacher_certificate_public_set(uuid,uuid,boolean,text,text)',
  'public.mcy_teacher_certificate_redacted_begin(uuid,uuid,text,integer)', 'public.mcy_teacher_certificate_redacted_finish(uuid,uuid,integer,text)',
  'public.mcy_owner_teacher_certificate_public_read(uuid,uuid)', 'public.mcy_owner_teacher_certificate_public_decide(uuid,uuid,uuid,boolean,text)',
  'public.mcy_certificate_public_plan(uuid,uuid)', 'public.mcy_certificate_public_published(uuid,uuid,text)',
  'public.mcy_certificate_public_redacted_open(uuid,uuid)', 'public.mcy_certificate_public_cleanup_claim(uuid)',
  'public.mcy_certificate_public_cleanup_done(uuid,text[])'];

const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
const asAdmin = async (db, fn) => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };

// Existing slice B2 calls.
const begin = (db, a, over = {}) => { const c = { title: 'RYT 200 (fictional)', issuer: 'Fictional School', year: 2020, url: '', mime: 'image/jpeg', size: 2048, ...over };
  return q(db, 'select public.mcy_teacher_certificate_begin($1::uuid,$2,$3,$4::int,$5,$6,$7::int,$8) as v', [a, c.title, c.issuer, c.year, c.url, c.mime, c.size, CERT_CONSENT]); };
const finish = (db, a, cid, size = 2048, mime = 'image/jpeg') => q(db, 'select public.mcy_teacher_certificate_finish($1::uuid,$2::uuid,$3::int,$4) as v', [a, cid, size, mime]);
const decide = (db, a, t, cid, d, note) => q(db, 'select public.mcy_owner_teacher_certificate_decide($1::uuid,$2::uuid,$3::uuid,$4,$5) as v', [a, t, cid, d, note]);
const del = (db, a, cid) => q(db, 'select public.mcy_teacher_certificate_delete($1::uuid,$2::uuid) as v', [a, cid]);
// New calls.
const pubSet = (db, a, cid, show, source = 'original', consent = PUB_CONSENT) => q(db, 'select public.mcy_teacher_certificate_public_set($1::uuid,$2::uuid,$3::boolean,$4,$5) as v', [a, cid, show, source, consent]);
const pubRead = (db, a) => q(db, 'select public.mcy_teacher_certificate_public_read($1::uuid) as v', [a]);
const ownerRead = (db, a, t) => q(db, 'select public.mcy_owner_teacher_certificate_public_read($1::uuid,$2::uuid) as v', [a, t]);
const block = (db, a, t, cid, allow, note = 'Shown only to Owner for now.') => q(db, 'select public.mcy_owner_teacher_certificate_public_decide($1::uuid,$2::uuid,$3::uuid,$4::boolean,$5) as v', [a, t, cid, allow, note]);
const plan = (db, a, cid) => q(db, 'select public.mcy_certificate_public_plan($1::uuid,$2::uuid) as v', [a, cid]);
const published = (db, a, cid, name) => q(db, 'select public.mcy_certificate_public_published($1::uuid,$2::uuid,$3) as v', [a, cid, name]);
const rBegin = (db, a, cid, mime = 'application/pdf', size = 5000) => q(db, 'select public.mcy_teacher_certificate_redacted_begin($1::uuid,$2::uuid,$3,$4::int) as v', [a, cid, mime, size]);
const rFinish = (db, a, cid, size = 5000, mime = 'application/pdf') => q(db, 'select public.mcy_teacher_certificate_redacted_finish($1::uuid,$2::uuid,$3::int,$4) as v', [a, cid, size, mime]);
const rOpen = (db, a, cid) => q(db, 'select public.mcy_certificate_public_redacted_open($1::uuid,$2::uuid) as v', [a, cid]);
const claim = (db, a) => q(db, 'select public.mcy_certificate_public_cleanup_claim($1::uuid) as v', [a]);
const done = (db, a, paths) => q(db, 'select public.mcy_certificate_public_cleanup_done($1::uuid,$2::text[]) as v', [a, paths]);
const snapshot = db => q(db, 'select public.mcy_content_snapshot($1::uuid) as v', [O]);
const queued = db => asAdmin(db, () => db.query('select bucket, path from private.mcy_storage_cleanup order by bucket, path').then(r => r.rows.map(x => `${x.bucket}:${x.path}`)));
const certPath = (db, cid) => asAdmin(db, () => q(db, 'select object_path as v from private.mcy_teacher_certificates where id = $1', [cid]));

const profile = { displayName: 'Fictional Teacher', tagline: 'Gentle yoga for desk days.', story: '', style: '', suitedFor: '', cautions: '', yearsTeaching: 6,
  languages: ['vi'], expertise: ['hatha'], introVideoId: null, socialLinks: [] };
const nameOf = t => (t === T ? 'Fictional Teacher T' : 'Fictional Teacher U');
async function approveProfile(db, t) {
  await q(db, 'select public.mcy_teacher_profile_save($1::uuid,$2::jsonb,0) as v', [t, JSON.stringify({ ...profile, displayName: nameOf(t) })]);
  const s = await q(db, 'select public.mcy_teacher_profile_submit($1::uuid,1) as v', [t]);
  await q(db, 'select public.mcy_owner_teacher_profile_decide($1::uuid,$2::uuid,$3::int,\'approved\',null) as v', [O, t, s.seq]);
}
async function shownLesson(db, item, author) {
  const hash = require('node:crypto').createHash('sha256').update(item).digest('hex');
  await asAdmin(db, async () => {
    await db.query(`insert into private.mcy_content_items(item_id,kind,author_kind,author_id) values($1,'video_lesson','teacher',$2)`, [item, author]);
    await db.query(`insert into private.mcy_content_versions(item_id,seq,content_hash,title,payload,status) values($1,1,$2,$3,$4::jsonb,'submitted')`,
      [item, hash, `Fictional ${item}`, JSON.stringify({ youtubeId: 'AAAAAAAAAAA', summary: 'Fictional summary', durationLabel: '0:43', orientation: 'portrait' })]);
    await db.query(`insert into private.mcy_content_review_states(candidate_id,content_version,title,scope,decision,updated_at) values($1,$2,$3,'video_lesson','approved',now()-interval '1 minute')`, [item, hash, `Fictional ${item}`]);
    await db.query(`insert into private.mcy_content_visibility(item_id,content_hash,visible) values($1,$2,true)`, [item, hash]);
  });
}
// A teacher with an approved profile and one shown lesson (so a teacher page exists).
async function teacherPage(db, t, item) { await approveProfile(db, t); await shownLesson(db, item, t); }
async function acceptedCertificate(db, t, over) {
  const b = await begin(db, t, over);
  await finish(db, t, b.id, over?.size ?? 2048, over?.mime ?? 'image/jpeg');
  await decide(db, O, t, b.id, 'accepted', OWNER_NOTE);
  return b;
}
const pageOf = (snap, name) => snap.teachers.find(x => x.name === name);
const pageT = async db => pageOf(await snapshot(db), 'Fictional Teacher T');
const certs = async db => (await pageT(db)).certificates;
// Teacher ticks, a copy is planned and confirmed as the teacher's own Edge session would do.
async function show(db, t, cid, source = 'original') {
  const s = await pubSet(db, t, cid, true, source);
  const p = await plan(db, t, cid);
  if (p.action === 'copy') await published(db, t, cid, p.public_path);
  return { s, p };
}

const aclSnapshot = db => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
) s`);
const strip = snap => Object.fromEntries(Object.entries(snap).filter(([k]) => !newNames.some(n => k.includes(`.${n}`))));

async function chainDb() {
  const db = await newDb();
  for (const f of later) await db.exec(read(f));
  await db.exec('alter default privileges in schema public grant all on functions to anon, authenticated, service_role;');
  await db.exec('alter default privileges in schema private grant all on functions to anon, authenticated, service_role;');
  return db;
}
async function fixture() {
  const db = await chainDb();
  const before = await aclSnapshot(db);
  await db.exec(read(candidate));
  const after = await aclSnapshot(db);
  await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'owner.fictional@example.test',now()),($2,'teacher.fictional@example.test',now()),
    ($3,'other.fictional@example.test',now()),($4,'ended.fictional@example.test',now()),($5,'learner.fictional@example.test',now())`, [O, T, U, E, L]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture'),
    ($2,'teacher','global','Fictional fixture'),($3,'teacher','global','Fictional fixture')`, [O, T, U]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason,starts_at,ends_at) values($1,'teacher','global','Fictional fixture',now()-interval '3 days',now()-interval '1 day')`, [E]);
  await db.query(`insert into public.teachers(user_id,public_name,active) values($1,'Invite name T',true),($2,'Invite name U',true),($3,'Invite name E',false)`, [T, U, E]);
  await db.exec('set role service_role;');
  return { db, before, after };
}

test('the candidate adds a public 10 MB bucket, two locked tables and service-only definer functions, and changes nothing else', async () => {
  const { db, before, after } = await fixture();
  try {
    assert.deepEqual(strip(after), strip(before));
    await db.exec('reset role;');
    const pub = await one(db, `select public, file_size_limit::int as l, allowed_mime_types as m from storage.buckets where id = 'teacher-certificates-public'`);
    assert.deepEqual([pub.public, pub.l, pub.m], [true, 10485760, ['image/jpeg', 'image/png', 'application/pdf']]);
    const priv = await one(db, `select public, file_size_limit::int as l, allowed_mime_types as m from storage.buckets where id = 'teacher-private'`);
    assert.deepEqual([priv.public, priv.l, priv.m], [false, 10485760, ['image/jpeg', 'image/png', 'application/pdf']], 'the private bucket is unchanged');
    const pol = await one(db, `select count(*)::int as n from pg_policies where schemaname = 'storage'`);
    assert.equal(pol.n, 0, 'no storage policy: nothing can list a bucket');
    for (const t of newTables) {
      const r = await one(db, `select c.relrowsecurity as rls from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'private' and c.relname = $1`, [t]);
      assert.equal(r.rls, true, t);
      for (const role of ['anon', 'authenticated', 'service_role']) for (const p of ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) {
        assert.equal((await one(db, `select has_table_privilege($1,$2,$3) as v`, [role, `private.${t}`, p])).v, false, `${t} ${role} ${p}`);
      }
      assert.equal((await one(db, `select exists(select 1 from pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a where c.oid = $1::regclass and a.grantee = 0) as v`, [`private.${t}`])).v, false, `${t} PUBLIC`);
    }
    for (const fn of services) {
      const f = await one(db, `select p.prosecdef as d, array_to_string(p.proconfig,',') as c from pg_proc p where p.oid = $1::regprocedure`, [fn]);
      assert.deepEqual([f.d, f.c], [true, 'search_path=""'], fn);
      for (const [role, want] of [['public', false], ['anon', false], ['authenticated', false], ['service_role', true]]) {
        const r = role === 'public' ? await one(db, `select exists(select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = $1::regprocedure and a.grantee = 0 and a.privilege_type = 'EXECUTE') as v`, [fn])
          : await one(db, `select has_function_privilege($1,$2,'EXECUTE') as v`, [role, fn]);
        assert.equal(r.v, want, `${fn} ${role}`);
      }
    }
    const helpers = await db.query(`select p.oid::regprocedure::text as f, array_to_string(p.proconfig,',') as c from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'private' and (p.proname like 'mcy_certificate_public_%' or p.proname like 'mcy_teacher_certificate_public_%' or p.proname = 'mcy_teacher_public_json')`);
    assert.equal(helpers.rows.length, 12);
    for (const { f, c } of helpers.rows) {
      assert.equal(c, 'search_path=""', f);
      for (const role of ['anon', 'authenticated', 'service_role']) assert.equal((await one(db, `select has_function_privilege($1,$2,'EXECUTE') as v`, [role, f])).v, false, `${f} ${role}`);
    }
    await db.exec('set role authenticated;');
    await refused(() => pubRead(db, T), '42501');
    await db.exec('set role anon;');
    await refused(() => plan(db, T, T), '42501');
  } finally { await db.close(); }
});

test('the drift guard refuses a teacher page function that is not the slice B4 version', async () => {
  const db = await chainDb();
  try {
    await db.exec(`create or replace function private.mcy_teacher_public_json(p_teacher_id uuid) returns jsonb language sql stable set search_path = '' as $$ select '{}'::jsonb $$;`);
    await assert.rejects(db.exec(read(candidate)), /not the slice B4 version/);
    assert.equal((await one(db, `select to_regclass('private.mcy_teacher_certificate_public') is null as v`)).v, true);
    assert.equal((await one(db, `select count(*)::int as v from storage.buckets where id = 'teacher-certificates-public'`)).v, 0);
  } finally { await db.close(); }
});

test('a certificate reaches learners only after tick, Owner acceptance and a confirmed copy; nothing private leaks and the badge is unchanged', async () => {
  const { db } = await fixture();
  try {
    await teacherPage(db, T, 'video-t');
    const c1 = await begin(db, T, { url: 'https://registry.example.test/check/42' });
    await finish(db, T, c1.id);
    assert.equal((await pageT(db)).verified, false);

    // Ticking before the Owner accepted: wait. Wrong consent, a covered copy that does not exist, other people: refused.
    await refused(() => pubSet(db, T, c1.id, true, 'original', 'old-version'), '22023', 'consent_required');
    await refused(() => pubSet(db, T, c1.id, true, 'redacted'), '22023', 'redacted_file_required');
    await refused(() => pubSet(db, T, c1.id, true, 'zip'), '22023', 'invalid_request');
    await refused(() => pubSet(db, U, c1.id, true), '22023', 'certificate_not_found');
    await refused(() => pubSet(db, L, c1.id, true), '42501');
    await refused(() => pubSet(db, E, c1.id, true), '42501');
    await refused(() => pubSet(db, O, c1.id, true), '42501', 'active_teacher_required');
    const waiting = await pubSet(db, T, c1.id, true);
    assert.deepEqual([waiting.state, waiting.snapshot_changed], ['waiting_owner', false]);
    assert.deepEqual(await plan(db, T, c1.id), { action: 'none', state: 'waiting_owner' });

    // The Owner sees exactly the line learners would read, the choice and the version of the consent; never a path or note.
    const ownerView = (await ownerRead(db, O, T)).items[0];
    assert.deepEqual([ownerView.state, ownerView.show, ownerView.source, ownerView.consent_version], ['waiting_owner', true, 'original', PUB_CONSENT]);
    assert.deepEqual(ownerView.line, { title: 'RYT 200 (fictional)', issuer: 'Fictional School', year: 2020, month_seen: null, verify_url: 'https://registry.example.test/check/42', kind: 'image' });
    assert.ok(!JSON.stringify(ownerView).includes('certificates/'), 'no private path in the Owner read');
    await refused(() => ownerRead(db, T, T), '42501', 'owner_access_required');
    await refused(() => ownerRead(db, O, L), '22023', 'teacher_not_found');

    await decide(db, O, T, c1.id, 'accepted', OWNER_NOTE);
    const badgeBefore = { v: (await pageT(db)).verified, m: (await pageT(db)).verified_month };
    assert.equal(badgeBefore.v, true);
    assert.deepEqual(await certs(db), [], 'accepted and ticked, but no confirmed copy yet: learners see nothing');
    assert.equal((await pubRead(db, T)).items[0].state, 'copying');

    const p = await plan(db, T, c1.id);
    assert.deepEqual([p.action, p.state, p.mime, p.kind, p.from_path], ['copy', 'copying', 'image/jpeg', 'image', await certPath(db, c1.id)]);
    assert.match(p.public_path, /^[0-9a-f]{32}\.jpg$/);
    assert.ok(!p.public_path.includes(T.replace(/-/g, '')) && !p.public_path.includes(c1.id.replace(/-/g, '')), 'the public name carries no id');
    assert.equal((await plan(db, O, c1.id)).public_path, p.public_path, 'a repeated plan, also from the Owner, names the same copy');
    await refused(() => plan(db, U, c1.id), '22023', 'certificate_not_found');
    await refused(() => plan(db, L, c1.id), '42501');
    assert.deepEqual(await certs(db), [], 'a planned copy is still not shown');
    await refused(() => published(db, T, c1.id, '0'.repeat(32) + '.jpg'), 'PT409', 'certificate_conflict');
    await refused(() => published(db, U, c1.id, p.public_path), '22023', 'certificate_not_found');

    const pub = await published(db, T, c1.id, p.public_path);
    assert.deepEqual([pub.state, pub.snapshot_changed], ['shown', true]);
    assert.equal((await published(db, T, c1.id, p.public_path)).snapshot_changed, true, 'repeating changes nothing');
    const list = await certs(db);
    assert.deepEqual(list, [{ title: 'RYT 200 (fictional)', issuer: 'Fictional School', year: 2020, month_seen: list[0].month_seen, file: p.public_path, kind: 'image',
      verify_url: 'https://registry.example.test/check/42' }]);
    assert.match(list[0].month_seen, /^\d{4}-\d{2}$/);
    assert.deepEqual(Object.keys(list[0]).sort(), ['file', 'issuer', 'kind', 'month_seen', 'title', 'verify_url', 'year']);

    // Nothing private is in the learner snapshot: no original path, bucket name, account id, email, Owner note or notes of any kind.
    const text = JSON.stringify(await snapshot(db));
    for (const secret of [await certPath(db, c1.id), 'teacher-private', 'certificates/', T, O, c1.id, 'teacher.fictional@example.test', OWNER_NOTE, 'owner_note', 'object_path', 'redacted', 'block_note']) {
      assert.ok(!text.includes(secret), `the snapshot must not contain ${secret}`);
    }
    const page = await pageT(db);
    assert.deepEqual([page.verified, page.verified_month], [badgeBefore.v, badgeBefore.m], 'the badge and its month are unchanged');
    assert.deepEqual(Object.keys(page).sort(), ['cautions', 'certificates', 'expertise', 'intro_video_id', 'languages', 'name', 'portrait', 'ref', 'story', 'style', 'suited_for', 'tagline', 'verified', 'verified_month', 'years_teaching']);

    // A certificate without a check link has no verify_url key; a PDF is kind pdf and keeps the .pdf name.
    const c2 = await acceptedCertificate(db, T, { title: 'Pranayama (fictional)', mime: 'application/pdf', size: 4000 });
    const r2 = await show(db, T, c2.id);
    assert.match(r2.p.public_path, /^[0-9a-f]{32}\.pdf$/);
    const two = await certs(db);
    assert.equal(two.length, 2);
    const pdf = two.find(x => x.title === 'Pranayama (fictional)');
    assert.deepEqual([pdf.kind, 'verify_url' in pdf, pdf.file], ['pdf', false, r2.p.public_path]);
    // The audit trail names the actions and holds no certificate text.
    const audit = await asAdmin(db, () => db.query(`select action, metadata::text as m from private.audit_events where object_table like 'mcy_teacher_certificate_public%'`).then(r => r.rows));
    for (const a of ['teacher.certificate_public.shown', 'certificate.public.published']) assert.ok(audit.some(x => x.action === a), a);
    assert.ok(audit.every(x => !x.m.includes('Fictional') && !x.m.includes(OWNER_NOTE)));
  } finally { await db.close(); }
});

test('untick, Owner block, revoke, delete and account deletion take the certificate out of learners\' file at once; the badge follows only its own rule', async () => {
  const { db } = await fixture();
  try {
    await teacherPage(db, T, 'video-t');
    await teacherPage(db, U, 'video-u');
    const c = await acceptedCertificate(db, T);
    const keep = await acceptedCertificate(db, T, { title: 'Second (fictional)' });
    const first = await show(db, T, c.id);
    await show(db, T, keep.id);
    assert.equal((await certs(db)).length, 2);
    const badge = async () => (await pageT(db)).verified;

    // Untick: gone in the same call, the public file is queued, and a repeat is harmless.
    const off = await pubSet(db, T, c.id, false);
    assert.deepEqual([off.state, off.snapshot_changed], ['off', true]);
    assert.deepEqual((await certs(db)).map(x => x.title), ['Second (fictional)']);
    assert.ok((await queued(db)).includes(`teacher-certificates-public:${first.p.public_path}`));
    assert.equal((await pubSet(db, T, c.id, false)).snapshot_changed, false);
    assert.equal(await badge(), true, 'the badge does not move with a tick');

    // Tick again: a NEW random name is made; the old one is never reused.
    const again = await show(db, T, c.id);
    assert.notEqual(again.p.public_path, first.p.public_path);
    assert.equal((await certs(db)).length, 2);

    // The Owner accepts but does not allow public view: gone at once, also from a pending certificate before it is accepted.
    await refused(() => block(db, T, T, c.id, false), '42501', 'owner_access_required');
    await refused(() => block(db, O, O, c.id, false), '42501', 'self_review_not_allowed');
    await refused(() => block(db, O, T, c.id, false, ''), '22023', 'invalid_decision');
    await refused(() => block(db, O, T, c.id, false, '<b>x</b>'), '22023', 'invalid_decision');
    await refused(() => block(db, O, T, c.id, null), '22023', 'invalid_decision');
    await refused(() => block(db, O, U, c.id, false), '22023', 'certificate_not_found');
    const blocked = await block(db, O, T, c.id, false, 'Please send a copy without the number.');
    assert.deepEqual([blocked.state, blocked.snapshot_changed], ['blocked', true]);
    assert.deepEqual((await certs(db)).map(x => x.title), ['Second (fictional)']);
    assert.ok((await queued(db)).includes(`teacher-certificates-public:${again.p.public_path}`));
    const mine = (await pubRead(db, T)).items.find(x => x.certificate_id === c.id);
    assert.deepEqual([mine.state, mine.blocked, mine.block_note], ['blocked', true, 'Please send a copy without the number.']);
    assert.equal('owner_note' in mine, false);
    assert.deepEqual(await plan(db, T, c.id), { action: 'none', state: 'blocked' });
    assert.equal((await block(db, O, T, c.id, false, 'Again.')).snapshot_changed, false, 'repeating the block changes nothing');
    assert.equal(await badge(), true, 'the badge is unchanged by a public-view block');

    // Lifting the block does not show it by itself: a new copy must be made and confirmed first.
    const lifted = await block(db, O, T, c.id, true, null);
    assert.deepEqual([lifted.state, lifted.snapshot_changed], ['copying', false]);
    assert.equal((await certs(db)).length, 1);
    const third = await plan(db, T, c.id);
    assert.ok(![first.p.public_path, again.p.public_path].includes(third.public_path));
    await published(db, T, c.id, third.public_path);
    assert.equal((await certs(db)).length, 2);

    // Accepted but never public: the block comes first, the tick later changes nothing for learners.
    const pre = await begin(db, T, { title: 'Pre-blocked (fictional)' });
    await finish(db, T, pre.id);
    assert.equal((await block(db, O, T, pre.id, false, 'Not for learners.')).state, 'off');
    await decide(db, O, T, pre.id, 'accepted', OWNER_NOTE);
    await asAdmin(db, () => db.query(`delete from private.mcy_teacher_certificates where id = $1`, [keep.id]));  // frees a slot only for the quota
    assert.equal((await pubSet(db, T, pre.id, true)).state, 'blocked');
    assert.deepEqual(await plan(db, T, pre.id), { action: 'none', state: 'blocked' });
    assert.deepEqual((await certs(db)).map(x => x.title), ['RYT 200 (fictional)']);

    // Revoke by the Owner: gone, and the copy is queued; the badge goes off only because no accepted certificate is left... pre is accepted.
    const revoked = await decide(db, O, T, c.id, 'revoked', '');
    assert.equal(revoked.status, 'revoked');
    assert.deepEqual(await certs(db), []);
    assert.ok((await queued(db)).includes(`teacher-certificates-public:${third.public_path}`));
    await refused(() => pubSet(db, T, c.id, true), 'PT409', 'certificate_conflict');
    assert.equal((await pubRead(db, T)).items.find(x => x.certificate_id === c.id).state, 'unavailable');

    // Delete by the teacher: gone at once and the badge rule (existing) turns the badge off with the last accepted certificate.
    const d = await acceptedCertificate(db, T, { title: 'Last (fictional)' });
    const dShown = await show(db, T, d.id);
    assert.deepEqual((await certs(db)).map(x => x.title), ['Last (fictional)']);
    await del(db, T, d.id);
    assert.deepEqual(await certs(db), []);
    assert.ok((await queued(db)).includes(`teacher-certificates-public:${dShown.p.public_path}`));
    assert.equal(await badge(), true, 'pre-blocked certificate is still accepted, so the badge stays on');
    await del(db, T, pre.id);
    assert.equal(await badge(), false);

    // Account deletion: the rows go, every file name is queued, nothing is left to show.
    const u = await acceptedCertificate(db, U);
    const uShown = await show(db, U, u.id);
    const uBefore = pageOf(await snapshot(db), 'Fictional Teacher U');
    assert.equal(uBefore.certificates.length, 1);
    await asAdmin(db, () => db.query('delete from auth.users where id = $1', [U]));
    assert.ok((await queued(db)).includes(`teacher-certificates-public:${uShown.p.public_path}`));
    assert.equal(pageOf(await snapshot(db), 'Fictional Teacher U'), undefined);
    assert.equal(await asAdmin(db, () => q(db, `select count(*)::int as v from private.mcy_teacher_certificate_public_files where teacher_id = $1`, [U])), 0);
  } finally { await db.close(); }
});

test('the covered copy: reserve, upload, Owner opens it, it becomes the public file, a different file replaces the old copy', async () => {
  const { db } = await fixture();
  try {
    await teacherPage(db, T, 'video-t');
    const c = await begin(db, T);
    await finish(db, T, c.id);
    await refused(() => rBegin(db, T, c.id, 'image/gif'), '22023', 'invalid_certificate');
    await refused(() => rBegin(db, T, c.id, 'application/pdf', 10485761), '22023', 'invalid_certificate');
    await refused(() => rBegin(db, U, c.id), '22023', 'certificate_not_found');
    await refused(() => rBegin(db, L, c.id), '42501');
    await refused(() => rBegin(db, O, c.id), '42501', 'active_teacher_required');
    const r = await rBegin(db, T, c.id);
    assert.match(r.path, new RegExp(`^certificates/${T}/r-[0-9a-f-]{36}$`));
    await refused(() => rOpen(db, O, c.id), '22023', 'certificate_not_found');   // not uploaded yet
    await refused(() => rFinish(db, T, c.id, 5000, 'image/png'), '22023', 'upload_mismatch');
    await refused(() => rFinish(db, U, c.id), '22023', 'certificate_not_found');
    assert.equal((await rFinish(db, T, c.id)).unchanged, false);
    assert.equal((await rFinish(db, T, c.id)).unchanged, true);
    await refused(() => rFinish(db, T, c.id, 4999), 'PT409', 'certificate_conflict');
    assert.deepEqual((await pubRead(db, T)).items[0].redacted, { ready: true, mime: 'application/pdf', size_bytes: 5000 });
    assert.ok(!JSON.stringify(await pubRead(db, T)).includes('certificates/'), 'the teacher read has no private path');

    // The Owner opens it (audited) before accepting; the teacher opens their own; no one else.
    assert.deepEqual(await rOpen(db, O, c.id), { certificate_id: c.id, path: r.path, mime: 'application/pdf' });
    assert.equal((await rOpen(db, T, c.id)).path, r.path);
    await refused(() => rOpen(db, U, c.id), '22023', 'certificate_not_found');
    await refused(() => rOpen(db, L, c.id), '42501');
    assert.equal(await asAdmin(db, () => q(db, `select count(*)::int as v from private.audit_events where action = 'owner.teacher_certificate_redacted.viewed'`)), 1);

    await decide(db, O, T, c.id, 'accepted', OWNER_NOTE);
    const viaCovered = await show(db, T, c.id, 'redacted');
    assert.deepEqual([viaCovered.p.from_path, viaCovered.p.mime, viaCovered.p.kind], [r.path, 'application/pdf', 'pdf']);
    assert.match(viaCovered.p.public_path, /\.pdf$/);
    assert.deepEqual((await certs(db)).map(x => [x.kind, x.file]), [['pdf', viaCovered.p.public_path]]);
    assert.ok(!JSON.stringify(await snapshot(db)).includes(r.path), 'the covered file private path never reaches learners');

    // Switching back to the original file retires the covered copy at once and makes a new one on the next plan.
    const sw = await pubSet(db, T, c.id, true, 'original');
    assert.deepEqual([sw.state, sw.snapshot_changed], ['copying', true]);
    assert.deepEqual(await certs(db), []);
    assert.ok((await queued(db)).includes(`teacher-certificates-public:${viaCovered.p.public_path}`));
    const orig = await plan(db, T, c.id);
    assert.deepEqual([orig.from_path, orig.mime], [await certPath(db, c.id), 'image/jpeg']);
    await published(db, T, c.id, orig.public_path);
    assert.equal((await pubSet(db, T, c.id, true, 'original')).snapshot_changed, false, 'the same choice again changes nothing');

    // A new covered file replaces the reserved one: the old private file is queued; the live copy stays until the teacher chooses it.
    const r2 = await rBegin(db, T, c.id, 'image/png', 3000);
    assert.notEqual(r2.path, r.path);
    assert.ok((await queued(db)).includes(`teacher-private:${r.path}`));
    await refused(() => pubSet(db, T, c.id, true, 'redacted'), '22023', 'redacted_file_required');
    assert.equal((await certs(db)).length, 1);
    await rFinish(db, T, c.id, 3000, 'image/png');
    const png = await show(db, T, c.id, 'redacted');
    assert.match(png.p.public_path, /\.png$/);
    assert.deepEqual((await certs(db)).map(x => [x.kind, x.file]), [['image', png.p.public_path]]);

    // Deleting the certificate retires the copy and queues the covered private file as well.
    await del(db, T, c.id);
    assert.deepEqual(await certs(db), []);
    const q2 = await queued(db);
    assert.ok(q2.includes(`teacher-certificates-public:${png.p.public_path}`) && q2.includes(`teacher-private:${r2.path}`));

    // At most 10 reservations in 24 hours.
    const c3 = await begin(db, T);
    await finish(db, T, c3.id);
    for (let i = 0; i < 8; i++) await rBegin(db, T, c3.id);   // the two above plus these = 10 today
    await refused(() => rBegin(db, T, c3.id), 'PT429', 'certificate_limit_reached');
  } finally { await db.close(); }
});

test('replacing the covered file that learners see takes the old public copy out at once; the new one goes public only after finish, plan and published', async () => {
  const { db } = await fixture();
  try {
    await teacherPage(db, T, 'video-t');
    const c = await begin(db, T);
    await finish(db, T, c.id);
    const first = await rBegin(db, T, c.id, 'image/png', 4000);
    assert.equal(first.snapshot_changed, false, 'nothing was public yet');
    await rFinish(db, T, c.id, 4000, 'image/png');
    await decide(db, O, T, c.id, 'accepted', OWNER_NOTE);
    const live = await show(db, T, c.id, 'redacted');
    assert.deepEqual((await certs(db)).map(x => x.file), [live.p.public_path]);

    // The teacher replaces the covered file (it may be the faulty one): learners lose the old file in the same transaction.
    const second = await rBegin(db, T, c.id, 'application/pdf', 6000);
    assert.notEqual(second.path, first.path);
    assert.equal(second.snapshot_changed, true);
    assert.deepEqual(Object.keys(second).sort(), ['certificate_id', 'path', 'snapshot_changed']);
    assert.deepEqual(await certs(db), [], 'learners no longer see any certificate');
    assert.ok(!JSON.stringify(await snapshot(db)).includes(live.p.public_path), 'the old public name is gone from the snapshot');
    const queue = await queued(db);
    assert.ok(queue.includes(`teacher-certificates-public:${live.p.public_path}`), 'the old public file is queued for removal');
    assert.ok(queue.includes(`teacher-private:${first.path}`), 'the old covered private file is queued as before');
    assert.equal((await pubRead(db, T)).items[0].state, 'copying');
    assert.deepEqual(await plan(db, T, c.id), { action: 'none', state: 'redacted_missing' }, 'nothing to copy until the new file is uploaded');
    assert.deepEqual(await claim(db, T).then(r => r.paths), [live.p.public_path], 'the Edge function can remove it');
    assert.equal((await done(db, T, [live.p.public_path])).removed, 1);

    // Finish, plan and published bring the new file up, with a new random name.
    await rFinish(db, T, c.id, 6000, 'application/pdf');
    const p = await plan(db, T, c.id);
    assert.deepEqual([p.action, p.from_path, p.mime, p.kind], ['copy', second.path, 'application/pdf', 'pdf']);
    assert.notEqual(p.public_path, live.p.public_path);
    assert.deepEqual((await certs(db)), [], 'a planned copy is not public until confirmed');
    const pub = await published(db, T, c.id, p.public_path);
    assert.deepEqual([pub.state, pub.snapshot_changed], ['shown', true]);
    assert.deepEqual((await certs(db)).map(x => [x.kind, x.file]), [['pdf', p.public_path]]);
    await refused(() => published(db, T, c.id, live.p.public_path), 'PT409', 'certificate_conflict');

    // Replacing again while the ticked source is the ORIGINAL file changes nothing for learners.
    await pubSet(db, T, c.id, true, 'original');
    const o = await plan(db, T, c.id);
    await published(db, T, c.id, o.public_path);
    const third = await rBegin(db, T, c.id, 'image/png', 3000);
    assert.equal(third.snapshot_changed, false);
    assert.deepEqual((await certs(db)).map(x => x.file), [o.public_path]);
  } finally { await db.close(); }
});

test('the page must be shown too, at most five certificates are listed, and the guards keep a copy immutable and unique', async () => {
  const { db } = await fixture();
  try {
    // An accepted, ticked certificate of a teacher whose profile is not approved is not shown, whatever else is true.
    const lone = await acceptedCertificate(db, U);
    assert.equal((await pubSet(db, U, lone.id, true)).state, 'profile_not_shown');
    assert.deepEqual(await plan(db, U, lone.id), { action: 'none', state: 'profile_not_shown' });

    await teacherPage(db, T, 'video-t');
    const ids = [];
    for (let i = 0; i < 5; i++) { const b = await acceptedCertificate(db, T, { title: `Cert ${i} (fictional)` }); ids.push(b.id); await show(db, T, b.id); }
    assert.deepEqual((await certs(db)).map(x => x.title), [0, 1, 2, 3, 4].map(i => `Cert ${i} (fictional)`), 'ordered by the day the Owner accepted');

    // The copy rows cannot be edited into something else, published twice or un-retired.
    const f = await asAdmin(db, () => one(db, `select public_path, certificate_id from private.mcy_teacher_certificate_public_files order by created_at limit 1`));
    await asAdmin(db, async () => {
      for (const sql of [`update private.mcy_teacher_certificate_public_files set public_path = '${'0'.repeat(32)}.jpg' where public_path = '${f.public_path}'`,
        `update private.mcy_teacher_certificate_public_files set from_path = 'x' where public_path = '${f.public_path}'`,
        `update private.mcy_teacher_certificate_public_files set published_at = now() where public_path = '${f.public_path}'`,
        `update private.mcy_teacher_certificate_public set certificate_id = '${U}' where certificate_id = '${f.certificate_id}'`,
        `update private.mcy_teacher_certificate_public set teacher_id = '${U}' where certificate_id = '${f.certificate_id}'`]) {
        await assert.rejects(db.query(sql), e => e.message === 'certificate_public_change_not_allowed', sql);
      }
      await assert.rejects(db.query(`insert into private.mcy_teacher_certificate_public_files(public_path, certificate_id, teacher_id, mime, source, from_path)
        values ('${'1'.repeat(32)}.jpg', '${f.certificate_id}', '${T}', 'image/jpeg', 'original', 'x')`), e => e.code === '23505', 'a second active copy is refused');
      await assert.rejects(db.query(`insert into private.mcy_teacher_certificate_public_files(public_path, certificate_id, teacher_id, mime, source, from_path)
        values ('${'2'.repeat(32)}.pdf', '${ids[0]}', '${T}', 'image/jpeg', 'original', 'x')`), e => e.code === '23514', 'the name must match the type');
      await assert.rejects(db.query(`update private.mcy_teacher_certificate_public set show = true, consent_version = null where certificate_id = '${f.certificate_id}'`), e => e.code === '23514');
    });
    await pubSet(db, T, ids[0], false);
    await asAdmin(db, async () => {
      await assert.rejects(db.query(`update private.mcy_teacher_certificate_public_files set retired_at = null where public_path = '${f.public_path}'`), e => e.message === 'certificate_public_change_not_allowed');
      await assert.rejects(db.query(`update private.mcy_teacher_certificate_public_files set published_at = null where public_path = '${f.public_path}'`), e => e.message === 'certificate_public_change_not_allowed');
    });
    // A copy retired before the Edge function confirmed it can never be confirmed afterwards.
    const late = await pubSet(db, T, ids[0], true).then(() => plan(db, T, ids[0]));
    await pubSet(db, T, ids[0], false);
    await refused(() => published(db, T, ids[0], late.public_path), 'PT409', 'certificate_conflict');
    assert.equal((await certs(db)).length, 4);
  } finally { await db.close(); }
});

test('the public file queue: a teacher claims and confirms only their own copies, the Owner any; account deletion keeps names for the Owner', async () => {
  const { db } = await fixture();
  try {
    await teacherPage(db, T, 'video-t');
    await teacherPage(db, U, 'video-u');
    const a = await acceptedCertificate(db, T);
    const b = await acceptedCertificate(db, U);
    const sa = await show(db, T, a.id);
    const sb = await show(db, U, b.id);
    await pubSet(db, T, a.id, false);
    await pubSet(db, U, b.id, false);
    assert.deepEqual((await claim(db, T)).paths, [sa.p.public_path]);
    assert.deepEqual((await claim(db, U)).paths, [sb.p.public_path]);
    assert.deepEqual([...(await claim(db, O)).paths].sort(), [sa.p.public_path, sb.p.public_path].sort());
    await refused(() => claim(db, L), '42501');
    assert.equal((await done(db, U, [sa.p.public_path])).removed, 0, 'a teacher cannot confirm someone else\'s file');
    assert.equal((await done(db, T, [sa.p.public_path])).removed, 1);
    assert.equal((await done(db, O, [sb.p.public_path])).removed, 1);
    assert.equal(await asAdmin(db, () => q(db, `select count(*)::int as v from private.mcy_teacher_certificate_public_files where removed_at is not null`)), 2, 'confirmed copies are marked removed');
    await asAdmin(db, async () => {
      await assert.rejects(db.query(`update private.mcy_teacher_certificate_public_files set removed_at = null where public_path = '${sa.p.public_path}'`), e => e.message === 'certificate_public_change_not_allowed');
    });
    assert.deepEqual((await claim(db, O)).paths, []);
    await refused(() => done(db, O, Array.from({ length: 21 }, () => sa.p.public_path)), '22023', 'invalid_request');
    await refused(() => done(db, L, []), '42501');

    // The account of a teacher with a live copy is deleted: the file name is queued and only the Owner can confirm it.
    const again = await show(db, T, a.id);
    await asAdmin(db, () => db.query('delete from auth.users where id = $1', [T]));
    assert.deepEqual((await claim(db, O)).paths, [again.p.public_path]);
    assert.equal((await done(db, O, [again.p.public_path])).removed, 1);
  } finally { await db.close(); }
});
