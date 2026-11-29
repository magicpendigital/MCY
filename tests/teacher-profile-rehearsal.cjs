// Replays the migration chain applied on mcy-staging (through 20261128190142, Owner teacher roster) and then
// 20261129153526_teacher_profiles.sql LAST, with fictional platform scaffolding. Wave B, slice B1 (Owner 29/11): a teacher writes and
// submits their own profile as immutable versions; the Owner approves or asks for changes and keeps internal notes.
// Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const { assert, read, one, newDb } = require('./support/pglite-chain.cjs');

const later = ['20261023171210_delete_my_account.sql', '20261102173348_reading_publication.sql', '20261102173513_add_glute_body_region.sql',
  '20261108111116_content_foundation.sql', '20261108162119_content_display.sql', '20261109022545_content_publication.sql',
  '20261110175347_content_snapshot_screens.sql', '20261127031613_teacher_control_plane_rpcs.sql', '20261127072022_teacher_invite_account_kind.sql',
  '20261128030007_teacher_course_groups.sql', '20261128043923_teacher_content_tracking.sql', '20261128053426_content_review_shares.sql',
  '20261128190142_owner_teacher_roster.sql', '20261129152639_transfer_content_to_teacher.sql'];
const candidate = '20261129153526_teacher_profiles.sql'; // applied on mcy-staging 29/11 as remote version 20261129153526

const id = n => `59000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const O = id(1), T = id(2), U = id(3), E = id(4), L = id(5);
const newTables = ['mcy_teacher_profile_drafts', 'mcy_teacher_profile_versions', 'mcy_teacher_profile_internal'];
const newRpcs = ['mcy_teacher_profile_read', 'mcy_teacher_profile_save', 'mcy_teacher_profile_submit', 'mcy_owner_teacher_profile_read',
  'mcy_owner_teacher_profiles_pending', 'mcy_owner_teacher_profile_decide', 'mcy_owner_teacher_internal_save'];
const newHelpers = ['mcy_teacher_profile_versions_guard', 'mcy_teacher_profile_text_ok', 'mcy_teacher_profile_valid', 'mcy_teacher_profile_hash',
  'mcy_teacher_profile_subject', 'mcy_teacher_profile_version_json'];

const profile = (over = {}) => ({ displayName: 'Fictional Teacher', tagline: 'Gentle yoga for people who sit a lot.', story: 'A short fictional story.\nSecond line.',
  style: 'Slow and clear.', suitedFor: 'Beginners.', cautions: 'Stop if it hurts.', yearsTeaching: 6, languages: ['vi'], expertise: ['hatha', 'gentle'],
  introVideoId: null, socialLinks: ['https://example.test/fictional'], ...over });
const blank = () => profile({ displayName: '', tagline: '', story: '', style: '', suitedFor: '', cautions: '', yearsTeaching: null, languages: [], expertise: [], socialLinks: [] });

const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const tRead = (db, a) => q(db, 'select public.mcy_teacher_profile_read($1::uuid) as v', [a]);
const tSave = (db, a, p, rev) => q(db, 'select public.mcy_teacher_profile_save($1::uuid,$2::jsonb,$3::int) as v', [a, JSON.stringify(p), rev]);
const tSubmit = (db, a, rev) => q(db, 'select public.mcy_teacher_profile_submit($1::uuid,$2::int) as v', [a, rev]);
const oRead = (db, a, t) => q(db, 'select public.mcy_owner_teacher_profile_read($1::uuid,$2::uuid) as v', [a, t]);
const oPending = (db, a) => q(db, 'select public.mcy_owner_teacher_profiles_pending($1::uuid) as v', [a]);
const oDecide = (db, a, t, seq, d, note) => q(db, 'select public.mcy_owner_teacher_profile_decide($1::uuid,$2::uuid,$3::int,$4,$5) as v', [a, t, seq, d, note]);
const oInternal = (db, a, t, note, reason, rev) => q(db, 'select public.mcy_owner_teacher_internal_save($1::uuid,$2::uuid,$3,$4,$5::int) as v', [a, t, note, reason, rev]);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
const asAdmin = async (db, fn) => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };

const isNew = name => [...newTables, ...newRpcs, ...newHelpers].some(n => name.includes(`.${n}`));
const aclSnapshot = db => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
) s`);
const strip = snap => Object.fromEntries(Object.entries(snap).filter(([k]) => !isNew(k)));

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

test('the candidate adds three locked private tables and seven service-only definer RPCs, and changes nothing else', async () => {
  const { db, before, after } = await fixture();
  try {
    assert.deepEqual(strip(after), before);
    await db.exec('reset role;');
    for (const t of newTables) {
      const r = await one(db, `select c.relrowsecurity as rls, ${['anon', 'authenticated', 'service_role'].map(role =>
        ['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger'].map(p => `has_table_privilege('${role}', c.oid, '${p}')`).join(' or ')).map((x, i) => `(${x}) as r${i}`).join(', ')}
        from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'private' and c.relname = $1`, [t]);
      assert.deepEqual([r.rls, r.r0, r.r1, r.r2], [true, false, false, false], t);
      const pol = await one(db, `select count(*)::int as n from pg_policies where schemaname = 'private' and tablename = $1`, [t]);
      assert.equal(pol.n, 0, `${t} has no policy`);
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
      const fn = await one(db, `select p.prosecdef as definer, array_to_string(p.proconfig, ',') as config,
        has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')
          or has_function_privilege('service_role', p.oid, 'execute') as anyone
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = $1`, [name]);
      assert.deepEqual([fn.definer, fn.config, fn.anyone], [false, 'search_path=""', false], name);
    }
    await db.exec('set role authenticated;');
    await refused(() => tRead(db, T), '42501');
    await refused(() => oRead(db, O, T), '42501');
    await db.exec('set role anon;');
    await refused(() => tSave(db, T, profile(), 0), '42501');
  } finally { await db.close(); }
});

test('a teacher drafts, submits, gets a change request, resubmits, and the Owner approves; the byline name follows the approval', async () => {
  const { db } = await fixture();
  try {
    const empty = await tRead(db, T);
    assert.deepEqual([empty.public_name, empty.draft, empty.shown, empty.pending, empty.versions], ['Invite name T', null, null, null, []]);
    assert.equal((await tSave(db, T, blank(), 0)).revision, 1);
    await refused(() => tSave(db, T, blank(), 0), 'PT409', 'profile_conflict');
    await refused(() => tSubmit(db, T, 1), '22023', 'profile_incomplete');
    assert.equal((await tSave(db, T, profile(), 1)).revision, 2);
    await refused(() => tSubmit(db, T, 1), 'PT409', 'profile_conflict');
    const first = await tSubmit(db, T, 2);
    assert.deepEqual([first.seq, first.unchanged], [1, false]);
    assert.deepEqual(await tSubmit(db, T, 2), { ...first, unchanged: true }, 'a repeated submit returns the waiting version');
    assert.deepEqual((await oPending(db, O)).items.map(i => [i.teacher_id, i.seq]), [[T, 1]]);

    const owner = await oRead(db, O, T);
    assert.deepEqual([owner.shown, owner.pending.seq, owner.pending.payload.displayName, owner.internal.revision], [null, 1, 'Fictional Teacher', 0]);
    await refused(() => oDecide(db, O, T, 1, 'changes_requested', '  '), '22023', 'invalid_decision');
    await refused(() => oDecide(db, O, T, 1, 'superseded', 'x'), '22023', 'invalid_decision');
    await oDecide(db, O, T, 1, 'changes_requested', 'Please shorten the tagline.');
    await refused(() => oDecide(db, O, T, 1, 'approved', null), 'PT409', 'profile_conflict');
    const after = await tRead(db, T);
    assert.deepEqual([after.pending, after.versions[0].decision, after.versions[0].owner_note], [null, 'changes_requested', 'Please shorten the tagline.']);
    assert.equal(after.public_name, 'Invite name T', 'a change request does not touch the byline');

    await tSave(db, T, profile({ displayName: 'Approved Name', tagline: 'Shorter tagline.' }), 2);
    const second = await tSubmit(db, T, 3);
    assert.equal(second.seq, 2);
    await oDecide(db, O, T, 2, 'approved', null);
    const shown = await tRead(db, T);
    assert.deepEqual([shown.public_name, shown.shown.seq, shown.shown.payload.tagline, shown.pending], ['Approved Name', 2, 'Shorter tagline.', null]);
    await refused(() => tSubmit(db, T, 4), 'PT409', 'profile_conflict');
    await refused(() => tSubmit(db, T, 3), '22023', 'profile_unchanged');

    // A newer submission supersedes the waiting one; going back to the shown text withdraws it.
    await tSave(db, T, profile({ displayName: 'Approved Name', tagline: 'Third try.' }), 3);
    assert.equal((await tSubmit(db, T, 4)).seq, 3);
    await tSave(db, T, profile({ displayName: 'Approved Name', tagline: 'Fourth try.' }), 4);
    assert.equal((await tSubmit(db, T, 5)).seq, 4);
    await refused(() => oDecide(db, O, T, 3, 'approved', null), 'PT409', 'profile_conflict');
    await tSave(db, T, profile({ displayName: 'Approved Name', tagline: 'Shorter tagline.' }), 5);
    const withdrawn = await tSubmit(db, T, 6);
    assert.deepEqual([withdrawn.seq, withdrawn.withdrawn], [2, true]);
    const log = await tRead(db, T);
    assert.deepEqual(log.versions.map(v => [v.seq, v.decision]), [[4, 'superseded'], [3, 'superseded'], [2, 'approved'], [1, 'changes_requested']]);
    assert.equal(log.versions.every(v => v.payload === undefined), true, 'the history lists no payloads');
    assert.deepEqual((await oPending(db, O)).items, []);

    const audit = await asAdmin(db, () => db.query(`select action, object_id, metadata from private.audit_events order by occurred_at, action`));
    assert.deepEqual(audit.rows.map(r => r.action).sort(), ['owner.teacher_profile.approved', 'owner.teacher_profile.changes_requested',
      'teacher.profile.submitted', 'teacher.profile.submitted', 'teacher.profile.submitted', 'teacher.profile.submitted', 'teacher.profile.withdrawn'].sort());
    assert.equal(JSON.stringify(audit.rows).includes('Shorter tagline'), false, 'audit holds no profile text');
  } finally { await db.close(); }
});

test('only an active teacher reaches their own profile, only the Owner reads and decides, never their own', async () => {
  const { db } = await fixture();
  try {
    await tSave(db, T, profile(), 0);
    await tSubmit(db, T, 1);
    for (const actor of [O, E, L]) await refused(() => tRead(db, actor), '42501');
    for (const actor of [T, U, E, L]) {
      await refused(() => oRead(db, actor, T), '42501');
      await refused(() => oPending(db, actor), '42501');
      await refused(() => oDecide(db, actor, T, 1, 'approved', null), '42501');
      await refused(() => oInternal(db, actor, T, 'x', '', 0), '42501');
    }
    const other = await tRead(db, U);
    assert.deepEqual([other.draft, other.pending], [null, null], 'another teacher sees nothing of T');
    await refused(() => oDecide(db, O, O, 1, 'approved', null), '42501', 'self_review_not_allowed');
    await refused(() => oRead(db, O, L), '22023', 'teacher_not_found');
    await refused(() => oInternal(db, O, L, 'x', '', 0), '22023', 'teacher_not_found');
    assert.equal((await oRead(db, O, E)).pending, null, 'an ended teacher can still be looked up by the Owner');
  } finally { await db.close(); }
});

test('the payload contract rejects unknown keys, markup, unknown chips, bad links and video ids', async () => {
  const { db } = await fixture();
  try {
    const bad = [
      { ...profile(), extra: 'x' }, (() => { const p = profile(); delete p.story; return p; })(), profile({ story: '<b>bold</b>' }),
      profile({ displayName: 'x'.repeat(81) }), profile({ tagline: 'two\nlines' }), profile({ displayName: ' padded' }), profile({ cautions: 'bell\u0007' }),
      profile({ yearsTeaching: 61 }), profile({ yearsTeaching: 2.5 }), profile({ yearsTeaching: '6' }), profile({ languages: ['fr'] }),
      profile({ languages: ['vi', 'vi'] }), profile({ expertise: ['therapy'] }), profile({ expertise: ['yin', 'yin'] }),
      profile({ introVideoId: 'short' }), profile({ introVideoId: 'https://youtu.be/AAAAAAAAAAA' }), profile({ socialLinks: ['http://example.test'] }),
      profile({ socialLinks: ['javascript:alert(1)'] }), profile({ socialLinks: ['https://a.test', 'https://b.test', 'https://c.test', 'https://d.test'] }),
      profile({ socialLinks: ['https://example.test/' + 'x'.repeat(190)] }), profile({ story: 'x'.repeat(1201) }), [], 'text',
    ];
    for (const p of bad) await refused(() => tSave(db, T, p, 0), '22023', 'invalid_profile');
    await tSave(db, T, profile({ introVideoId: 'AbC_-123456', languages: ['vi', 'en'], expertise: ['hatha', 'gentle', 'yin', 'desk', 'breath', 'short_meditation'],
      socialLinks: ['https://www.facebook.com/fictional.teacher', 'https://instagram.com/fictional'] }), 0);
    await tSave(db, T, profile({ languages: [] }), 1);
    await refused(() => tSubmit(db, T, 2), '22023', 'profile_incomplete');
  } finally { await db.close(); }
});

test('versions are immutable, submissions are capped at 10 per day, and the account deletion cascade still works', async () => {
  const { db } = await fixture();
  try {
    let rev = 0;
    for (let n = 1; n <= 10; n += 1) { rev = (await tSave(db, T, profile({ tagline: `Version ${n}.` }), rev)).revision; await tSubmit(db, T, rev); }
    rev = (await tSave(db, T, profile({ tagline: 'Version 11.' }), rev)).revision;
    await refused(() => tSubmit(db, T, rev), 'PT429', 'profile_limit_reached');
    await asAdmin(db, async () => {
      await refused(() => db.query(`update private.mcy_teacher_profile_versions set payload = '{}'::jsonb where teacher_id = $1 and seq = 10`, [T]), '42501', 'profile_versions_are_immutable');
      await refused(() => db.query(`update private.mcy_teacher_profile_versions set decision = 'approved', decided_at = now() where teacher_id = $1 and seq = 1`, [T]), '42501', 'profile_versions_are_immutable');
      await refused(() => db.query(`update private.mcy_teacher_profile_versions set decision = 'approved' where teacher_id = $1 and seq = 10`, [T]), '42501', 'profile_versions_are_immutable');
    });
    await oDecide(db, O, T, 10, 'approved', null);
    await asAdmin(db, async () => {
      await refused(() => db.query(`update private.mcy_teacher_profile_versions set owner_note = 'changed', decision = 'changes_requested' where teacher_id = $1 and seq = 10`, [T]), '42501', 'profile_versions_are_immutable');
      await db.query('delete from auth.users where id = $1', [T]);
      const left = await one(db, `select (select count(*) from private.mcy_teacher_profile_versions)::int as v, (select count(*) from private.mcy_teacher_profile_drafts)::int as d`);
      assert.deepEqual([left.v, left.d], [0, 0]);
    });
  } finally { await db.close(); }
});

test('the Owner keeps internal notes with an optimistic revision; the audit row carries no note text', async () => {
  const { db } = await fixture();
  try {
    assert.equal((await oInternal(db, O, T, '  Contact by phone. ', 'Teaches gentle classes.', 0)).revision, 1);
    await refused(() => oInternal(db, O, T, 'Other', '', 0), 'PT409', 'profile_conflict');
    await refused(() => oInternal(db, O, T, 'x'.repeat(2001), '', 1), '22023', 'invalid_note');
    await refused(() => oInternal(db, O, T, '', '<script>', 1), '22023', 'invalid_note');
    const r = await oRead(db, O, T);
    assert.deepEqual([r.internal.owner_note, r.internal.invite_reason, r.internal.revision], ['Contact by phone.', 'Teaches gentle classes.', 1]);
    assert.equal(JSON.stringify(await tRead(db, T)).includes('Contact by phone'), false, 'the teacher never sees the internal note');
    const audit = await asAdmin(db, () => db.query(`select metadata::text as m from private.audit_events where action = 'owner.teacher_internal.saved'`));
    assert.equal(audit.rows.length, 1);
    assert.equal(audit.rows[0].m.includes('Contact'), false);
  } finally { await db.close(); }
});
