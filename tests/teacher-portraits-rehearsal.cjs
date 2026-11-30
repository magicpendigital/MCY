// Replays the migration chain applied on mcy-staging (through 20261130140259, teacher public pages) and then
// 20261130180000_teacher_portraits.sql LAST, with fictional platform scaffolding. Wave B, slice B4 (Owner 29/11): a teacher uploads a
// portrait into the private bucket, the Owner approves it like profile text, and only an approved portrait whose public copy is
// confirmed reaches the snapshot, under a random name. Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite.
const { test } = require('node:test');
const { assert, read, one, newDb } = require('./support/pglite-chain.cjs');

const later = ['20261023171210_delete_my_account.sql', '20261102173348_reading_publication.sql', '20261102173513_add_glute_body_region.sql',
  '20261108111116_content_foundation.sql', '20261108162119_content_display.sql', '20261109022545_content_publication.sql',
  '20261110175347_content_snapshot_screens.sql', '20261127031613_teacher_control_plane_rpcs.sql', '20261127072022_teacher_invite_account_kind.sql',
  '20261128030007_teacher_course_groups.sql', '20261128043923_teacher_content_tracking.sql', '20261128053426_content_review_shares.sql',
  '20261128190142_owner_teacher_roster.sql', '20261129152639_transfer_content_to_teacher.sql', '20261129153526_teacher_profiles.sql',
  '20261129153729_transfer_reading_units.sql', '20261129161719_teacher_certificates.sql', '20261130015023_teacher_course_guidance.sql',
  '20261130021317_teacher_reading_units.sql', '20261130030511_invite_open_count.sql', '20261130030555_practice_entries.sql',
  '20261130030610_wellbeing_consent_0_2.sql', '20261130065700_course_expert_review.sql', '20261130140259_teacher_public_pages.sql'];
const candidate = '20261130180000_teacher_portraits.sql';
const CONSENT = 'teacher-portrait-2026-11-30';

const id = n => `59400000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const O = id(1), T = id(2), U = id(3), L = id(5);
const newNames = ['mcy_teacher_portraits', 'mcy_teacher_portrait_', 'mcy_owner_teacher_portrait', 'mcy_owner_portrait_cleanup_claim',
  'mcy_portrait_cleanup_done', 'mcy_teacher_public_json'];
const services = ['public.mcy_teacher_portrait_read(uuid)', 'public.mcy_teacher_portrait_begin(uuid,integer,text)',
  'public.mcy_teacher_portrait_finish(uuid,uuid,integer,text)', 'public.mcy_teacher_portrait_delete(uuid,uuid)', 'public.mcy_teacher_portrait_open(uuid,uuid)',
  'public.mcy_owner_teacher_portrait_read(uuid,uuid)', 'public.mcy_owner_teacher_portraits_pending(uuid)',
  'public.mcy_owner_teacher_portrait_decide(uuid,uuid,uuid,text,text)', 'public.mcy_owner_teacher_portrait_published(uuid,uuid,uuid)', 'public.mcy_owner_teacher_portrait_unpublished(uuid,uuid,uuid)',
  'public.mcy_owner_portrait_cleanup_claim(uuid)', 'public.mcy_portrait_cleanup_done(uuid,text,text[])'];
const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
const asAdmin = async (db, fn) => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };

const begin = (db, a, size = 40960, consent = CONSENT) => q(db, 'select public.mcy_teacher_portrait_begin($1::uuid,$2::int,$3) as v', [a, size, consent]);
const finish = (db, a, pid, size = 40960, mime = 'image/jpeg') => q(db, 'select public.mcy_teacher_portrait_finish($1::uuid,$2::uuid,$3::int,$4) as v', [a, pid, size, mime]);
const decide = (db, a, t, pid, d, note = null) => q(db, 'select public.mcy_owner_teacher_portrait_decide($1::uuid,$2::uuid,$3::uuid,$4,$5) as v', [a, t, pid, d, note]);
const published = (db, a, t, pid) => q(db, 'select public.mcy_owner_teacher_portrait_published($1::uuid,$2::uuid,$3::uuid) as v', [a, t, pid]);
const teacherRead = (db, a) => q(db, 'select public.mcy_teacher_portrait_read($1::uuid) as v', [a]);
const ownerRead = (db, a, t) => q(db, 'select public.mcy_owner_teacher_portrait_read($1::uuid,$2::uuid) as v', [a, t]);
const snapshot = db => q(db, 'select public.mcy_content_snapshot($1::uuid) as v', [O]);
const queued = db => asAdmin(db, () => db.query('select bucket, path from private.mcy_storage_cleanup order by bucket, path').then(r => r.rows.map(x => `${x.bucket}:${x.path}`)));
async function uploaded(db, t) { const b = await begin(db, t); await finish(db, t, b.id); return b; }

const profile = { displayName: 'Fictional Teacher', tagline: 'Gentle yoga for desk days.', story: '', style: '', suitedFor: '', cautions: '', yearsTeaching: 6,
  languages: ['vi'], expertise: ['hatha'], introVideoId: null, socialLinks: [] };
async function approveProfile(db, t) {
  await q(db, 'select public.mcy_teacher_profile_save($1::uuid,$2::jsonb,0) as v', [t, JSON.stringify(profile)]);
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
    ($3,'other.fictional@example.test',now()),($4,'learner.fictional@example.test',now())`, [O, T, U, L]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture'),
    ($2,'teacher','global','Fictional fixture'),($3,'teacher','global','Fictional fixture')`, [O, T, U]);
  await db.query(`insert into public.teachers(user_id,public_name,active) values($1,'Invite name T',true),($2,'Invite name U',true)`, [T, U]);
  await db.exec('set role service_role;');
  return { db, before, after };
}

test('the candidate adds one locked table, a public jpeg-only bucket and service-only definer functions, and changes nothing else', async () => {
  const { db, before, after } = await fixture();
  try {
    assert.deepEqual(strip(after), strip(before));
    await db.exec('reset role;');
    const b = await one(db, `select public, file_size_limit::int as l, allowed_mime_types as m from storage.buckets where id='teacher-public'`);
    assert.deepEqual([b.public, b.l, b.m], [true, 1048576, ['image/jpeg']]);
    assert.equal((await one(db, `select count(*)::int as v from pg_policies where schemaname='storage'`)).v, 0);
    const t = await one(db, `select c.relrowsecurity as rls from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='private' and c.relname='mcy_teacher_portraits'`);
    assert.equal(t.rls, true);
    for (const role of ['anon', 'authenticated', 'service_role']) for (const p of ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) {
      assert.equal((await one(db, `select has_table_privilege($1,'private.mcy_teacher_portraits',$2) as v`, [role, p])).v, false, `${role} ${p}`);
    }
    for (const fn of services) {
      const f = await one(db, `select p.prosecdef as d, array_to_string(p.proconfig,',') as c from pg_proc p where p.oid=$1::regprocedure`, [fn]);
      assert.deepEqual([f.d, f.c], [true, 'search_path=""'], fn);
      for (const [role, want] of [['public', false], ['anon', false], ['authenticated', false], ['service_role', true]]) {
        const r = role === 'public' ? await one(db, `select exists(select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid=$1::regprocedure and a.grantee=0 and a.privilege_type='EXECUTE') as v`, [fn])
          : await one(db, `select has_function_privilege($1,$2,'EXECUTE') as v`, [role, fn]);
        assert.equal(r.v, want, `${fn} ${role}`);
      }
    }
    const privateFns = await db.query(`select p.oid::regprocedure::text as f, array_to_string(p.proconfig,',') as c from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='private' and (p.proname like 'mcy_teacher_portrait%' or p.proname = 'mcy_teacher_public_json')`);
    assert.equal(privateFns.rows.length, 7);
    for (const { f, c } of privateFns.rows) {
      assert.equal(c, 'search_path=""', f);
      for (const role of ['anon', 'authenticated', 'service_role']) assert.equal((await one(db, `select has_function_privilege($1,$2,'EXECUTE') as v`, [role, f])).v, false, `${f} ${role}`);
    }
  } finally { await db.close(); }
});

test('the drift guard refuses a teacher page function that changed since slice B3', async () => {
  const db = await chainDb();
  try {
    await db.exec(`create or replace function private.mcy_teacher_public_json(p_teacher_id uuid) returns jsonb language sql stable set search_path = '' as $$ select '{}'::jsonb $$;`);
    await assert.rejects(db.exec(read(candidate)), /not the slice B3 version/);
    assert.equal((await one(db, `select to_regclass('private.mcy_teacher_portraits') is null as v`)).v, true);
  } finally { await db.close(); }
});

test('an approved portrait reaches the snapshot only after its public copy is confirmed, under a random name', async () => {
  const { db } = await fixture();
  try {
    await approveProfile(db, T);
    await shownLesson(db, 'video-t', T);
    const b = await begin(db, T);
    assert.match(b.path, new RegExp(`^portraits/${T}/[0-9a-f-]{36}$`));
    assert.deepEqual((await teacherRead(db, T)).items, []);             // still uploading: nobody sees it
    const f = await finish(db, T, b.id);
    assert.deepEqual([f.status, f.unchanged, f.superseded], ['pending', false, []]);
    assert.equal((await finish(db, T, b.id)).unchanged, true);           // a retried finish is harmless
    await refused(() => finish(db, T, b.id, 999), 'PT409', 'portrait_conflict');
    const pend = await q(db, 'select public.mcy_owner_teacher_portraits_pending($1::uuid) as v', [O]);
    assert.deepEqual(pend.items, [{ teacher_id: T, id: b.id }]);
    const o = await ownerRead(db, O, T);
    assert.deepEqual([o.items[0].status, o.items[0].consent_version], ['pending', CONSENT]);
    assert.equal((await teacherRead(db, T)).items[0].consent_version, undefined);
    const d = await decide(db, O, T, b.id, 'approved', '');
    assert.match(d.public_path, /^[0-9a-f]{32}\.jpg$/);
    assert.ok(!d.public_path.includes(T.replace(/-/g, '')) && !d.public_path.includes(T));
    let page = (await snapshot(db)).teachers[0];
    assert.equal(page.portrait, null);                                    // approved, not copied yet
    assert.deepEqual((await q(db, 'select public.mcy_owner_teacher_portraits_pending($1::uuid) as v', [O])).unpublished, [{ teacher_id: T, id: b.id }]);
    const unp = (a, pid) => q(db, 'select public.mcy_owner_teacher_portrait_unpublished($1::uuid,$2::uuid,$3::uuid) as v', [a, T, pid]);
    assert.deepEqual(await unp(O, b.id), { id: b.id, path: b.path, public_path: d.public_path });
    await refused(() => unp(T, b.id), '42501', 'owner_access_required');
    const p = await published(db, O, T, b.id);
    await refused(() => unp(O, b.id), 'PT409', 'portrait_conflict');      // already copied
    assert.deepEqual([p.public_path, p.replaced], [d.public_path, 0]);
    assert.equal((await published(db, O, T, b.id)).replaced, 0);          // repeating changes nothing
    page = (await snapshot(db)).teachers[0];
    assert.equal(page.portrait, d.public_path);
    assert.deepEqual(Object.keys(page).sort(), ['cautions', 'expertise', 'intro_video_id', 'languages', 'name', 'portrait', 'ref', 'story', 'style', 'suited_for', 'tagline', 'verified', 'verified_month', 'years_teaching']);
    assert.equal((await teacherRead(db, T)).items[0].shown, true);
    const audit = await asAdmin(db, () => db.query(`select action from private.audit_events where object_table='mcy_teacher_portraits' order by occurred_at, action`).then(r => r.rows.map(x => x.action)));
    assert.deepEqual(audit.sort(), ['owner.teacher_portrait.approved', 'owner.teacher_portrait.published', 'teacher.portrait.submitted']);

    // A newer approved portrait replaces the older one only once its own copy is confirmed; the old files are queued.
    const b2 = await uploaded(db, T);
    const d2 = await decide(db, O, T, b2.id, 'approved', 'Clear face, plain background.');
    assert.equal((await snapshot(db)).teachers[0].portrait, d.public_path);
    assert.equal((await published(db, O, T, b2.id)).replaced, 1);
    assert.equal((await snapshot(db)).teachers[0].portrait, d2.public_path);
    assert.deepEqual(await queued(db), [`teacher-private:${b.path}`, `teacher-public:${d.public_path}`]);

    // The Owner removes the shown portrait: the page falls back to no portrait and the public copy is queued.
    await refused(() => decide(db, O, T, b2.id, 'removed', ''), '22023', 'invalid_decision');
    await decide(db, O, T, b2.id, 'removed', 'Please send a photo without a logo.');
    assert.equal((await snapshot(db)).teachers[0].portrait, null);
    assert.ok((await queued(db)).includes(`teacher-public:${d2.public_path}`));
    const mine = (await teacherRead(db, T)).items.find(x => x.id === b2.id);
    assert.deepEqual([mine.status, mine.teacher_note], ['removed', 'Please send a photo without a logo.']);
  } finally { await db.close(); }
});

test('not approved carries a note the teacher sees; a new upload withdraws the one waiting; only the right people act', async () => {
  const { db } = await fixture();
  try {
    await refused(() => begin(db, T, 40960, 'old-consent'), '22023', 'consent_required');
    await refused(() => begin(db, T, 2 * 1048576), '22023', 'invalid_portrait');
    await refused(() => begin(db, L), '42501', 'content_review_access_required');
    await refused(() => begin(db, O), '42501', 'active_teacher_required');
    const b = await begin(db, T);
    await refused(() => finish(db, U, b.id), '22023', 'portrait_not_found');
    await refused(() => finish(db, T, b.id, 40960, 'image/png'), '22023', 'upload_mismatch');
    await finish(db, T, b.id);
    await refused(() => q(db, 'select public.mcy_teacher_portrait_open($1::uuid,$2::uuid) as v', [U, b.id]), '22023', 'portrait_not_found');
    await refused(() => q(db, 'select public.mcy_teacher_portrait_open($1::uuid,$2::uuid) as v', [L, b.id]), '42501');
    assert.equal((await q(db, 'select public.mcy_teacher_portrait_open($1::uuid,$2::uuid) as v', [T, b.id])).path, b.path);
    assert.equal((await q(db, 'select public.mcy_teacher_portrait_open($1::uuid,$2::uuid) as v', [O, b.id])).path, b.path);
    assert.equal(await asAdmin(db, () => one(db, `select count(*)::int as v from private.audit_events where action='owner.teacher_portrait.viewed'`).then(r => r.v)), 1);
    await refused(() => decide(db, U, T, b.id, 'approved'), '42501', 'owner_access_required');
    await refused(() => decide(db, O, U, b.id, 'approved'), '22023', 'portrait_not_found');
    await refused(() => decide(db, O, T, b.id, 'not_approved', ''), '22023', 'invalid_decision');
    await refused(() => decide(db, O, T, b.id, 'approved', '<b>'), '22023', 'invalid_decision');
    await refused(() => decide(db, O, T, b.id, 'removed', 'Not shown yet.'), 'PT409', 'portrait_conflict');
    await refused(() => ownerRead(db, U, T), '42501', 'owner_access_required');
    await refused(() => published(db, O, T, b.id), 'PT409', 'portrait_conflict');
    await decide(db, O, T, b.id, 'not_approved', 'The face is too small; please crop closer.');
    const mine = (await teacherRead(db, T)).items[0];
    assert.deepEqual([mine.status, mine.teacher_note, mine.owner_note], ['not_approved', 'The face is too small; please crop closer.', undefined]);
    await refused(() => decide(db, O, T, b.id, 'approved'), 'PT409', 'portrait_conflict');

    // A second upload while one waits withdraws the waiting one and queues its file.
    const b2 = await uploaded(db, T);
    const b3 = await begin(db, T);
    const f3 = await finish(db, T, b3.id);
    assert.deepEqual(f3.superseded, [b2.path]);
    const statuses = Object.fromEntries((await ownerRead(db, O, T)).items.map(x => [x.id, x.status]));
    assert.deepEqual(statuses, { [b.id]: 'not_approved', [b3.id]: 'pending' });
    assert.ok((await queued(db)).includes(`teacher-private:${b2.path}`));
  } finally { await db.close(); }
});

test('quotas, immutability, the teacher deleting a shown portrait, the cleanup queue and account deletion', async () => {
  const { db } = await fixture();
  try {
    await begin(db, U); await begin(db, U); await begin(db, U);
    await refused(() => begin(db, U), 'PT429', 'portrait_limit_reached');

    await approveProfile(db, T);
    await shownLesson(db, 'video-t', T);
    const b = await uploaded(db, T);
    const d = await decide(db, O, T, b.id, 'approved');
    await published(db, O, T, b.id);
    await asAdmin(db, async () => {
      for (const sql of [`update private.mcy_teacher_portraits set object_path='portraits/${T}/${U}' where id='${b.id}'`,
        `update private.mcy_teacher_portraits set public_path='${'0'.repeat(32)}.jpg' where id='${b.id}'`,
        `update private.mcy_teacher_portraits set published_at=now() where id='${b.id}'`,
        `update private.mcy_teacher_portraits set status='pending' where id='${b.id}'`]) {
        await assert.rejects(db.query(sql), e => e.message === 'portrait_change_not_allowed', sql);
      }
    });

    // The cleanup queue: a teacher confirms only their own files; the Owner claims portrait files of both buckets.
    const del = await q(db, 'select public.mcy_teacher_portrait_delete($1::uuid,$2::uuid) as v', [T, b.id]);
    assert.deepEqual([del.was_shown, del.path, del.public_path], [true, b.path, d.public_path]);
    assert.equal((await snapshot(db)).teachers[0].portrait, null);
    assert.equal((await q(db, 'select public.mcy_portrait_cleanup_done($1::uuid,$2,$3::text[]) as v', [U, 'teacher-public', [d.public_path]])).removed, 0);
    await refused(() => q(db, 'select public.mcy_portrait_cleanup_done($1::uuid,$2,$3::text[]) as v', [T, 'content-published', [d.public_path]]), '22023', 'invalid_request');
    assert.equal((await q(db, 'select public.mcy_portrait_cleanup_done($1::uuid,$2,$3::text[]) as v', [T, 'teacher-public', [d.public_path]])).removed, 1);
    const claim = await q(db, 'select public.mcy_owner_portrait_cleanup_claim($1::uuid) as v', [O]);
    assert.deepEqual(claim.items, [{ bucket: 'teacher-private', path: b.path }]);
    await refused(() => q(db, 'select public.mcy_owner_portrait_cleanup_claim($1::uuid) as v', [T]), '42501', 'owner_access_required');
    assert.equal((await q(db, 'select public.mcy_portrait_cleanup_done($1::uuid,$2,$3::text[]) as v', [O, 'teacher-private', [b.path]])).removed, 1);
    assert.deepEqual(await queued(db), []);

    // Deleting the account removes the rows and queues both files (a file already removed is queued again; removing it twice is harmless).
    const b2 = await uploaded(db, T);
    const d2 = await decide(db, O, T, b2.id, 'approved');
    await published(db, O, T, b2.id);
    await asAdmin(db, () => db.query('delete from auth.users where id=$1', [T]));
    const left = await queued(db);
    for (const f of [`teacher-private:${b2.path}`, `teacher-public:${d2.public_path}`, `teacher-private:${b.path}`]) assert.ok(left.includes(f), f);
    assert.equal(await asAdmin(db, () => one(db, `select count(*)::int as v from private.mcy_teacher_portraits where teacher_id='${T}'`).then(r => r.v)), 0);
  } finally { await db.close(); }
});
