// Replays the migration chain applied on mcy-staging (through 20261129153729, reading-unit transfer) and then
// 20261129161719_teacher_certificates.sql LAST, with fictional platform scaffolding. Wave B, slice B2 (Owner 29/11): a teacher adds
// yoga certificates with a file in the private bucket; the Owner accepts, does not accept or revokes them; the verify badge needs an
// accepted certificate and an approved profile. Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const { assert, read, one, newDb } = require('./support/pglite-chain.cjs');

const later = ['20261023171210_delete_my_account.sql', '20261102173348_reading_publication.sql', '20261102173513_add_glute_body_region.sql',
  '20261108111116_content_foundation.sql', '20261108162119_content_display.sql', '20261109022545_content_publication.sql',
  '20261110175347_content_snapshot_screens.sql', '20261127031613_teacher_control_plane_rpcs.sql', '20261127072022_teacher_invite_account_kind.sql',
  '20261128030007_teacher_course_groups.sql', '20261128043923_teacher_content_tracking.sql', '20261128053426_content_review_shares.sql',
  '20261128190142_owner_teacher_roster.sql', '20261129152639_transfer_content_to_teacher.sql', '20261129153526_teacher_profiles.sql', '20261129153729_transfer_reading_units.sql'];
const candidate = '20261129161719_teacher_certificates.sql';

const id = n => `59100000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const O = id(1), T = id(2), U = id(3), E = id(4), L = id(5);
const newTables = ['mcy_teacher_certificates', 'mcy_storage_cleanup'];
const newRpcs = ['mcy_teacher_certificates_read', 'mcy_teacher_certificate_begin', 'mcy_teacher_certificate_finish', 'mcy_teacher_certificate_delete',
  'mcy_teacher_certificate_open', 'mcy_owner_teacher_certificates_read', 'mcy_owner_teacher_certificates_pending', 'mcy_owner_teacher_certificate_decide',
  'mcy_owner_storage_cleanup_claim', 'mcy_storage_cleanup_done'];
const newHelpers = ['mcy_teacher_certificates_guard', 'mcy_teacher_certificates_queue_file', 'mcy_teacher_certificate_line_ok', 'mcy_teacher_verified',
  'mcy_teacher_badge_json', 'mcy_teacher_certificate_json'];
const consent = 'teacher-certificate-2026-11-29';

const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const begin = (db, a, over = {}) => { const c = { title: 'RYT 200 (fictional)', issuer: 'Fictional School', year: 2020, url: '', mime: 'image/jpeg', size: 2048, consent, ...over };
  return q(db, 'select public.mcy_teacher_certificate_begin($1::uuid,$2,$3,$4::int,$5,$6,$7::int,$8) as v', [a, c.title, c.issuer, c.year, c.url, c.mime, c.size, c.consent]); };
const finish = (db, a, cid, size = 2048, mime = 'image/jpeg') => q(db, 'select public.mcy_teacher_certificate_finish($1::uuid,$2::uuid,$3::int,$4) as v', [a, cid, size, mime]);
const del = (db, a, cid) => q(db, 'select public.mcy_teacher_certificate_delete($1::uuid,$2::uuid) as v', [a, cid]);
const open = (db, a, cid) => q(db, 'select public.mcy_teacher_certificate_open($1::uuid,$2::uuid) as v', [a, cid]);
const tRead = (db, a) => q(db, 'select public.mcy_teacher_certificates_read($1::uuid) as v', [a]);
const oRead = (db, a, t) => q(db, 'select public.mcy_owner_teacher_certificates_read($1::uuid,$2::uuid) as v', [a, t]);
const oPending = (db, a) => q(db, 'select public.mcy_owner_teacher_certificates_pending($1::uuid) as v', [a]);
const decide = (db, a, t, cid, d, note) => q(db, 'select public.mcy_owner_teacher_certificate_decide($1::uuid,$2::uuid,$3::uuid,$4,$5) as v', [a, t, cid, d, note]);
const claim = (db, a) => q(db, 'select public.mcy_owner_storage_cleanup_claim($1::uuid) as v', [a]);
const done = (db, a, paths) => q(db, 'select public.mcy_storage_cleanup_done($1::uuid,$2::text[]) as v', [a, paths]);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
const asAdmin = async (db, fn) => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };
const approveProfile = async (db, t) => {
  const p = { displayName: 'Fictional Teacher', tagline: 'Gentle yoga.', story: 'Story.', style: '', suitedFor: '', cautions: 'Stop if it hurts.',
    yearsTeaching: 3, languages: ['vi'], expertise: ['hatha'], introVideoId: null, socialLinks: [] };
  await q(db, 'select public.mcy_teacher_profile_save($1::uuid,$2::jsonb,0) as v', [t, JSON.stringify(p)]);
  const s = await q(db, 'select public.mcy_teacher_profile_submit($1::uuid,1) as v', [t]);
  await q(db, 'select public.mcy_owner_teacher_profile_decide($1::uuid,$2::uuid,$3::int,\'approved\',null) as v', [O, t, s.seq]);
};

const isNew = name => [...newTables, ...newRpcs, ...newHelpers].some(n => name.includes(`.${n}(`) || name.endsWith(`.${n}`) || name.includes(`.${n}.`));
const aclSnapshot = db => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
) s`);
const strip = snap => Object.fromEntries(Object.entries(snap).filter(([k]) => !isNew(k) && !/mcy_teacher_certificates_(teacher|pending|pkey|object_path_key)$/.test(k)
  && !/mcy_storage_cleanup_pkey$/.test(k)));

async function fixture() {
  const db = await newDb();
  for (const f of later) await db.exec(read(f));
  await db.exec('alter default privileges in schema public grant all on functions to anon, authenticated, service_role;');
  await db.exec('alter default privileges in schema private grant all on functions to anon, authenticated, service_role;');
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

test('the candidate adds a private 10 MB bucket, two locked tables and service-only definer RPCs, and changes nothing else', async () => {
  const { db, before, after } = await fixture();
  try {
    assert.deepEqual(strip(after), before);
    await db.exec('reset role;');
    const b = await one(db, `select public, file_size_limit::int as lim, allowed_mime_types::text as mimes from storage.buckets where id = 'teacher-private'`);
    assert.deepEqual([b.public, b.lim, b.mimes], [false, 10485760, '{image/jpeg,image/png,application/pdf}']);
    const pol = await one(db, `select count(*)::int as n from pg_policies where schemaname = 'storage' and (coalesce(qual,'') || coalesce(with_check,'')) like '%teacher-private%'`);
    assert.equal(pol.n, 0, 'no storage policy opens the bucket to clients');
    for (const t of newTables) {
      const r = await one(db, `select c.relrowsecurity as rls, ${['anon', 'authenticated', 'service_role'].map(role =>
        ['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger'].map(p => `has_table_privilege('${role}', c.oid, '${p}')`).join(' or ')).map((x, i) => `(${x}) as r${i}`).join(', ')}
        from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'private' and c.relname = $1`, [t]);
      assert.deepEqual([r.rls, r.r0, r.r1, r.r2], [true, false, false, false], t);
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
    await db.exec('set role authenticated;');
    await refused(() => tRead(db, T), '42501');
    await db.exec('set role anon;');
    await refused(() => begin(db, T), '42501');
  } finally { await db.close(); }
});

test('upload, Owner review and the badge: accepted certificate AND approved profile, off again on revoke or delete', async () => {
  const { db } = await fixture();
  try {
    const first = await begin(db, T, { url: 'https://example.test/check/1' });
    assert.match(first.path, new RegExp(`^certificates/${T}/${first.id}$`));
    assert.deepEqual((await tRead(db, T)).items, [], 'an unfinished upload is not listed');
    await refused(() => open(db, O, first.id), '22023', 'certificate_not_found');
    await refused(() => finish(db, T, first.id, 2048, 'application/pdf'), '22023', 'upload_mismatch');
    await refused(() => finish(db, U, first.id), '22023', 'certificate_not_found');
    assert.deepEqual([(await finish(db, T, first.id)).status, (await finish(db, T, first.id)).unchanged], ['pending', true]);
    const listed = (await tRead(db, T)).items;
    assert.deepEqual([listed.length, listed[0].status, listed[0].verify_url, 'owner_note' in listed[0]], [1, 'pending', 'https://example.test/check/1', false]);
    assert.deepEqual((await oPending(db, O)).items, [{ teacher_id: T, count: 1 }]);

    // Opening: the Owner (audited) or the teacher for their own; nobody else.
    assert.equal((await open(db, O, first.id)).path, first.path);
    assert.equal((await open(db, T, first.id)).path, first.path);
    await refused(() => open(db, U, first.id), '22023', 'certificate_not_found');
    await refused(() => open(db, L, first.id), '42501');
    await refused(() => open(db, E, first.id), '42501');
    const views = await asAdmin(db, () => one(db, `select count(*)::int as n from private.audit_events where action = 'owner.teacher_certificate.viewed' and object_id = $1`, [first.id]));
    assert.equal(views.n, 1);

    // Decisions: notes, state paths, self review, only the Owner.
    await refused(() => decide(db, T, T, first.id, 'accepted', 'x'), '42501', 'owner_access_required');
    await refused(() => decide(db, O, O, first.id, 'accepted', 'x'), '42501', 'self_review_not_allowed');
    await refused(() => decide(db, O, T, first.id, 'accepted', ' '), '22023', 'invalid_decision');
    await refused(() => decide(db, O, T, first.id, 'not_accepted', ''), '22023', 'invalid_decision');
    await refused(() => decide(db, O, T, first.id, 'revoked', ''), 'PT409', 'certificate_conflict');
    await refused(() => decide(db, O, U, first.id, 'accepted', 'Checked'), '22023', 'certificate_not_found');
    const accepted = await decide(db, O, T, first.id, 'accepted', 'Checked the registry page.');
    assert.deepEqual([accepted.status, accepted.badge.on, accepted.badge.accepted, accepted.badge.profile_approved], ['accepted', false, 1, false]);
    await refused(() => decide(db, O, T, first.id, 'accepted', 'again'), 'PT409', 'certificate_conflict');
    const ownerView = (await oRead(db, O, T)).items[0];
    assert.deepEqual([ownerView.owner_note, ownerView.consent_version], ['Checked the registry page.', consent]);
    assert.equal('owner_note' in (await tRead(db, T)).items[0], false, 'the teacher never sees the Owner note');

    await approveProfile(db, T);
    assert.equal((await tRead(db, T)).badge.on, true, 'badge on with an accepted certificate and an approved profile');
    assert.equal((await decide(db, O, T, first.id, 'revoked', '')).badge.on, false, 'revoking turns the badge off');
    await refused(() => decide(db, O, T, first.id, 'accepted', 'x'), 'PT409', 'certificate_conflict');

    const second = await begin(db, T, { mime: 'application/pdf', size: 5000 });
    await finish(db, T, second.id, 4990, 'application/pdf');
    const nope = await decide(db, O, T, second.id, 'not_accepted', 'The photo is blurry; please upload the whole page.');
    assert.equal(nope.status, 'not_accepted');
    assert.equal((await tRead(db, T)).items.find(i => i.id === second.id).teacher_note, 'The photo is blurry; please upload the whole page.');

    const third = await begin(db, T);
    await finish(db, T, third.id);
    await decide(db, O, T, third.id, 'accepted', 'Checked.');
    assert.equal((await tRead(db, T)).badge.on, true);
    const gone = await del(db, T, third.id);
    assert.deepEqual([gone.path, gone.badge.on], [third.path, false], 'deleting the only accepted certificate turns the badge off at once');
    assert.deepEqual(await del(db, T, third.id), gone, 'delete is idempotent');
    await refused(() => open(db, O, third.id), '22023', 'certificate_not_found');
    await refused(() => del(db, U, third.id), '22023', 'certificate_not_found');
    const audit = await asAdmin(db, () => q(db, `select jsonb_agg(action order by created_at, action) as v from private.audit_events where object_table = 'mcy_teacher_certificates'`));
    for (const a of ['teacher.certificate.submitted', 'owner.teacher_certificate.accepted', 'owner.teacher_certificate.revoked', 'owner.teacher_certificate.not_accepted', 'teacher.certificate.deleted']) {
      assert.ok(audit.includes(a), a);
    }
  } finally { await db.close(); }
});

test('input rules, consent, quotas and inactive actors are refused before anything is stored', async () => {
  const { db } = await fixture();
  try {
    for (const over of [{ title: '' }, { title: ' x' }, { title: '<b>' }, { title: 'x'.repeat(121) }, { issuer: '' }, { year: 1949 }, { year: 2999 },
      { url: 'http://example.test' }, { url: 'javascript:alert(1)' }, { url: 'https://' + 'a'.repeat(300) + '.test' }, { mime: 'image/gif' }, { size: 0 }, { size: 10485761 }]) {
      await refused(() => begin(db, T, over), '22023', 'invalid_certificate');
    }
    await refused(() => begin(db, T, { consent: 'old-version' }), '22023', 'consent_required');
    await refused(() => begin(db, E), '42501'); // the shared actor check refuses expired roles and learners
    await refused(() => begin(db, L), '42501');
    await refused(() => begin(db, O), '42501', 'active_teacher_required');
    await refused(() => oRead(db, T, U), '42501', 'owner_access_required');
    await refused(() => oPending(db, U), '42501', 'owner_access_required');
    await refused(() => oRead(db, O, L), '22023', 'teacher_not_found');

    const ids = [];
    for (let i = 0; i < 5; i++) ids.push((await begin(db, T)).id);
    await refused(() => begin(db, T), 'PT429', 'certificate_limit_reached');
    for (const cid of ids.slice(0, 3)) await del(db, T, cid);
    for (let i = 0; i < 3; i++) await begin(db, T);
    await refused(() => begin(db, T), 'PT429', 'certificate_limit_reached');
    for (const cid of ids.slice(3)) await del(db, T, cid);
    for (let i = 0; i < 2; i++) await begin(db, T); // 3 active again, 10 begins today
    await refused(() => begin(db, T), 'PT429', 'certificate_limit_reached'); // 10 begins in 24 hours
  } finally { await db.close(); }
});

test('the guard keeps declared fields immutable, and deleted files wait in the cleanup queue, also after an account deletion', async () => {
  const { db } = await fixture();
  try {
    const c = await begin(db, U);
    await finish(db, U, c.id);
    await asAdmin(db, async () => {
      await assert.rejects(db.query(`update private.mcy_teacher_certificates set title = 'Changed' where id = $1`, [c.id]), e => e.code === '42501');
      await assert.rejects(db.query(`update private.mcy_teacher_certificates set status = 'uploading' where id = $1`, [c.id]), e => e.code === '42501');
      await assert.rejects(db.query(`update private.mcy_teacher_certificates set size_bytes = 9 where id = $1`, [c.id]), e => e.code === '42501');
    });
    const t = await begin(db, T);
    await del(db, T, t.id);
    assert.deepEqual((await claim(db, O)).paths, [t.path]);
    await refused(() => claim(db, T), '42501', 'owner_access_required');
    assert.equal((await done(db, U, [t.path])).removed, 0, 'a teacher confirms only files in their own folder');
    assert.equal((await done(db, T, [t.path])).removed, 1);
    assert.deepEqual((await claim(db, O)).paths, []);

    await asAdmin(db, () => db.query('delete from auth.users where id = $1', [U]));
    assert.deepEqual((await claim(db, O)).paths, [c.path], 'an account deletion queues the file for removal');
    const left = await asAdmin(db, () => one(db, `select count(*)::int as n from private.mcy_teacher_certificates where teacher_id = $1`, [U]));
    assert.equal(left.n, 0);
    assert.equal((await done(db, O, [c.path])).removed, 1);
    await refused(() => done(db, O, Array.from({ length: 21 }, () => c.path)), '22023', 'invalid_request');
  } finally { await db.close(); }
});
