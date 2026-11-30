// Replays the migration chain applied on mcy-staging (through 20261130065700, course expert review) and then
// 20261130140259_teacher_public_pages.sql LAST, with fictional platform scaffolding. Wave B, slice B3 (Owner 29/11): the content
// snapshot lists teachers with a random public reference, the approved public profile text only and the verify badge; a teacher can
// ask for the snapshot to be rebuilt. Supplements, and is not, live Supabase evidence. Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
const { test } = require('node:test');
const { assert, read, one, newDb } = require('./support/pglite-chain.cjs');

const later = ['20261023171210_delete_my_account.sql', '20261102173348_reading_publication.sql', '20261102173513_add_glute_body_region.sql',
  '20261108111116_content_foundation.sql', '20261108162119_content_display.sql', '20261109022545_content_publication.sql',
  '20261110175347_content_snapshot_screens.sql', '20261127031613_teacher_control_plane_rpcs.sql', '20261127072022_teacher_invite_account_kind.sql',
  '20261128030007_teacher_course_groups.sql', '20261128043923_teacher_content_tracking.sql', '20261128053426_content_review_shares.sql',
  '20261128190142_owner_teacher_roster.sql', '20261129152639_transfer_content_to_teacher.sql', '20261129153526_teacher_profiles.sql',
  '20261129153729_transfer_reading_units.sql', '20261129161719_teacher_certificates.sql', '20261130015023_teacher_course_guidance.sql',
  '20261130021317_teacher_reading_units.sql', '20261130030511_invite_open_count.sql', '20261130030555_practice_entries.sql',
  '20261130030610_wellbeing_consent_0_2.sql', '20261130065700_course_expert_review.sql'];
const candidate = '20261130140259_teacher_public_pages.sql';

const id = n => `59300000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const O = id(1), T = id(2), U = id(3), E = id(4), L = id(5);
const newNames = ['mcy_teacher_public_refs', 'mcy_teacher_public_page', 'mcy_teacher_public_ref', 'mcy_teacher_public_json', 'mcy_content_snapshot_build',
  'mcy_teacher_snapshot_refresh'];
const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const snapshot = (db, a) => q(db, 'select public.mcy_content_snapshot($1::uuid) as v', [a]);
const refresh = (db, a) => q(db, 'select public.mcy_teacher_snapshot_refresh($1::uuid) as v', [a]);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
const asAdmin = async (db, fn) => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };

const profile = (over = {}) => ({ displayName: 'Fictional Teacher', tagline: 'Gentle yoga for desk days.', story: 'Fictional story.', style: 'Slow.',
  suitedFor: 'Beginners.', cautions: 'Stop if it hurts.', yearsTeaching: 6, languages: ['vi'], expertise: ['hatha', 'desk'], introVideoId: 'BBBBBBBBBBB',
  socialLinks: ['https://social.example.test/fictional'], ...over });
async function approveProfile(db, t, over) {
  await q(db, 'select public.mcy_teacher_profile_save($1::uuid,$2::jsonb,0) as v', [t, JSON.stringify(profile(over))]);
  const s = await q(db, 'select public.mcy_teacher_profile_submit($1::uuid,1) as v', [t]);
  await q(db, 'select public.mcy_owner_teacher_profile_decide($1::uuid,$2::uuid,$3::int,\'approved\',null) as v', [O, t, s.seq]);
}
// Shown content made directly as the platform owner: an item, a version, an approved review of that version and switched on.
async function shown(db, item, kind, author) {
  const hash = require('node:crypto').createHash('sha256').update(item).digest('hex');
  const payload = kind === 'video_lesson' ? { youtubeId: 'AAAAAAAAAAA', summary: 'Fictional summary', durationLabel: '0:43', orientation: 'portrait' } : { summary: 'Fictional group', lessonIds: [] };
  await asAdmin(db, async () => {
    await db.query(`insert into private.mcy_content_items(item_id,kind,author_kind,author_id) values($1,$2,$3,$4)`, [item, kind, author ? 'teacher' : 'mcy', author]);
    await db.query(`insert into private.mcy_content_versions(item_id,seq,content_hash,title,payload,status) values($1,1,$2,$3,$4::jsonb,'submitted')`, [item, hash, `Fictional ${item}`, JSON.stringify(payload)]);
    await db.query(`insert into private.mcy_content_review_states(candidate_id,content_version,title,scope,decision,updated_at) values($1,$2,$3,$4,'approved',now()-interval '1 minute')`, [item, hash, `Fictional ${item}`, kind]);
    await db.query(`insert into private.mcy_content_visibility(item_id,content_hash,visible) values($1,$2,true)`, [item, hash]);
  });
}
async function acceptCertificate(db, t) {
  const b = await q(db, 'select public.mcy_teacher_certificate_begin($1::uuid,$2,$3,$4::int,$5,$6,$7::int,$8) as v',
    [t, 'RYT 200 (fictional)', 'Fictional School', 2020, '', 'image/jpeg', 2048, 'teacher-certificate-2026-11-29']);
  await q(db, 'select public.mcy_teacher_certificate_finish($1::uuid,$2::uuid,2048,\'image/jpeg\') as v', [t, b.id]);
  await q(db, 'select public.mcy_owner_teacher_certificate_decide($1::uuid,$2::uuid,$3::uuid,\'accepted\',$4) as v', [O, t, b.id, 'Checked the fictional school list.']);
  return b.id;
}

const aclSnapshot = db => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
) s`);
const strip = snap => Object.fromEntries(Object.entries(snap).filter(([k]) => !newNames.some(n => k.includes(`.${n}(`) || k.endsWith(`.${n}`) || k.includes(`.${n}_`))));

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
    ($2,'teacher','global','Fictional fixture'),($3,'teacher','global','Fictional fixture'),($4,'teacher','global','Fictional fixture')`, [O, T, U, E]);
  await db.query(`insert into public.teachers(user_id,public_name,active) values($1,'Invite name T',true),($2,'Invite name U',true),($3,'Invite name E',true)`, [T, U, E]);
  await db.exec('set role service_role;');
  return { db, before, after };
}

test('the candidate adds one locked table and service-only definer functions, and changes nothing else', async () => {
  const { db, before, after } = await fixture();
  try {
    assert.deepEqual(strip(after), strip(before));
    await db.exec('reset role;');
    const t = await one(db, `select c.relrowsecurity as rls, coalesce(c.relacl::text,'') as acl from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='private' and c.relname='mcy_teacher_public_refs'`);
    assert.equal(t.rls, true);
    for (const role of ['anon', 'authenticated', 'service_role']) for (const p of ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) {
      assert.equal((await one(db, `select has_table_privilege($1,'private.mcy_teacher_public_refs',$2) as v`, [role, p])).v, false, `${role} ${p}`);
    }
    for (const fn of ['public.mcy_content_snapshot(uuid)', 'public.mcy_teacher_snapshot_refresh(uuid)']) {
      const f = await one(db, `select p.prosecdef as d, array_to_string(p.proconfig,',') as c from pg_proc p where p.oid=$1::regprocedure`, [fn]);
      assert.deepEqual([f.d, f.c], [true, 'search_path=""'], fn);
      for (const [role, want] of [['public', false], ['anon', false], ['authenticated', false], ['service_role', true]]) {
        const r = role === 'public' ? await one(db, `select exists(select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid=$1::regprocedure and a.grantee=0 and a.privilege_type='EXECUTE') as v`, [fn])
          : await one(db, `select has_function_privilege($1,$2,'EXECUTE') as v`, [role, fn]);
        assert.equal(r.v, want, `${fn} ${role}`);
      }
    }
    for (const fn of ['private.mcy_teacher_public_page(uuid)', 'private.mcy_teacher_public_ref(uuid)', 'private.mcy_teacher_public_json(uuid)', 'private.mcy_content_snapshot_build()']) {
      for (const role of ['anon', 'authenticated', 'service_role']) assert.equal((await one(db, `select has_function_privilege($1,$2,'EXECUTE') as v`, [role, fn])).v, false, `${fn} ${role}`);
      assert.equal((await one(db, `select array_to_string(proconfig,',') as v from pg_proc where oid=$1::regprocedure`, [fn])).v, 'search_path=""', fn);
    }
  } finally { await db.close(); }
});

test('the drift guard refuses a snapshot function that changed since the expected text', async () => {
  const db = await chainDb();
  try {
    await db.exec(`create or replace function public.mcy_content_snapshot(p_actor_id uuid) returns jsonb language plpgsql security definer set search_path = '' as $$ begin return '{}'::jsonb; end $$;`);
    await assert.rejects(db.exec(read(candidate)), e => e.message === 'snapshot_function_drift');
    assert.equal((await one(db, `select to_regclass('private.mcy_teacher_public_refs') is null as v`)).v, true);
  } finally { await db.close(); }
});

test('the snapshot lists only teachers with an approved profile and shown content, with an allow-listed public profile and a stable random reference', async () => {
  const { db } = await fixture();
  try {
    await approveProfile(db, T);
    await approveProfile(db, E, { displayName: 'Ended Teacher' });
    await shown(db, 'video-t', 'video_lesson', T);
    await shown(db, 'video-u', 'video_lesson', U);             // U has no approved profile: name only, no page
    await shown(db, 'video-e', 'video_lesson', E);
    await shown(db, 'video-m', 'video_lesson', null);
    await asAdmin(db, () => db.query(`update public.teachers set active=false where user_id=$1`, [E]));   // ended teacher: no name, no page
    const s = await snapshot(db, O);
    const byId = Object.fromEntries(s.items.map(i => [i.item_id, i]));
    assert.equal(s.teachers.length, 1);
    const page = s.teachers[0];
    assert.match(page.ref, /^t-[a-z0-9]{12}$/);
    assert.deepEqual(Object.keys(page).sort(), ['cautions', 'expertise', 'intro_video_id', 'languages', 'name', 'ref', 'story', 'style', 'suited_for', 'tagline', 'verified', 'verified_month', 'years_teaching']);
    assert.deepEqual([page.name, page.tagline, page.years_teaching, page.expertise, page.verified, page.verified_month], ['Fictional Teacher', 'Gentle yoga for desk days.', 6, ['hatha', 'desk'], false, null]);
    assert.deepEqual([byId['video-t'].author_ref, byId['video-t'].author_label], [page.ref, 'Fictional Teacher']);
    assert.deepEqual([byId['video-u'].author_ref, byId['video-u'].author_label], [null, 'Invite name U']);
    assert.deepEqual([byId['video-e'].author_ref, byId['video-e'].author_label], [null, null]);
    assert.equal(byId['video-m'].author_ref, null);
    const text = JSON.stringify(s);
    for (const secret of ['@example.test', 'social.example.test', 'RYT', 'Fictional School', T, U, E, O]) assert.ok(!text.includes(secret), secret);
    assert.equal((await snapshot(db, O)).teachers[0].ref, page.ref);                  // the reference does not change between publications
  } finally { await db.close(); }
});

test('the badge follows accepted certificates, and a teacher can rebuild the same snapshot while others cannot', async () => {
  const { db } = await fixture();
  try {
    await approveProfile(db, T);
    await shown(db, 'video-t', 'video_lesson', T);
    const cert = await acceptCertificate(db, T);
    let page = (await snapshot(db, O)).teachers[0];
    assert.equal(page.verified, true);
    assert.match(page.verified_month, /^20[0-9]{2}-[01][0-9]$/);
    assert.deepEqual(await refresh(db, T), await snapshot(db, O));
    await q(db, 'select public.mcy_teacher_certificate_delete($1::uuid,$2::uuid) as v', [T, cert]);
    page = (await refresh(db, T)).teachers[0];
    assert.deepEqual([page.verified, page.verified_month], [false, null]);
    await refused(() => refresh(db, L), '42501', 'teacher_access_required');
    await refused(() => refresh(db, null), '42501', 'teacher_access_required');
    await refused(() => snapshot(db, T), '42501', 'owner_access_required');
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`reset role; set role ${role};`);
      await assert.rejects(refresh(db, T), e => e.code === '42501');
      await assert.rejects(snapshot(db, O), e => e.code === '42501');
    }
  } finally { await db.close(); }
});

test('the rebuilt snapshot keeps the per-version expert-reviewed flag of course guidance (20261130065700)', async () => {
  const { db } = await fixture();
  try {
    const hash = require('node:crypto').createHash('sha256').update('group-g').digest('hex');
    await asAdmin(db, async () => {
      await db.query(`insert into private.mcy_content_items(item_id,kind,author_kind,author_id) values('group-g','course_group','mcy',null)`);
      await db.query(`insert into private.mcy_content_versions(item_id,seq,content_hash,title,payload,status) values('group-g',1,$1,'Fictional group',$2::jsonb,'submitted')`,
        [hash, JSON.stringify({ summary: 'Fictional group', lessonIds: [], guidance: { benefits: ['Fictional benefit'], cautions: [] } })]);
      await db.query(`insert into private.mcy_content_review_states(candidate_id,content_version,title,scope,decision,updated_at) values('group-g',$1,'Fictional group','course_group','approved',now()-interval '1 minute')`, [hash]);
      await db.query(`insert into private.mcy_content_visibility(item_id,content_hash,visible) values('group-g',$1,true)`, [hash]);
    });
    const reviewed = async () => (await snapshot(db, O)).items.find(i => i.item_id === 'group-g').payload.guidance.reviewed;
    assert.equal(await reviewed(), false);
    await asAdmin(db, () => db.query(`insert into private.mcy_content_expert_review(item_id,content_hash,reviewed,expert_name) values('group-g',$1,true,'Fictional Expert')`, [hash]));
    assert.equal(await reviewed(), true);
  } finally { await db.close(); }
});
