// Replays the migration chain applied on mcy-staging (through 20261130161223, teacher portraits) and then
// 20261201095044_teacher_profile_save_send.sql LAST, with fictional platform scaffolding. Fix B5 (Owner 1/12, "save is send"): one call
// saves the draft and sends it when complete; a status read tells the teacher (or the Owner) whether the teacher page is shown and
// what is missing; complete drafts never sent become pending versions once. Supplements, and is not, live Supabase evidence.
// Needs @electric-sql/pglite (MCY_PGLITE_MODULE_PATH).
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
  '20261130161223_teacher_portraits.sql'];
const candidate = '20261201095044_teacher_profile_save_send.sql';

const id = n => `59600000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const O = id(1), T = id(2), U = id(3), V = id(4), X = id(5), L = id(6);
const services = ['public.mcy_teacher_profile_save_send(uuid,jsonb,integer)', 'public.mcy_teacher_profile_status(uuid,uuid)'];
const q = (db, sql, args) => one(db, sql, args).then(r => r.v);
const refused = (fn, code, message) => assert.rejects(fn, e => e.code === code && (!message || e.message === message), `${code} ${message ?? ''}`);
const asAdmin = async (db, fn) => { await db.exec('reset role;'); try { return await fn(); } finally { await db.exec('set role service_role;'); } };
const profile = (over = {}) => ({ displayName: 'Fictional Teacher', tagline: 'Gentle yoga for desk days.', story: '', style: '', suitedFor: '', cautions: '',
  yearsTeaching: null, languages: ['vi'], expertise: [], introVideoId: null, socialLinks: [], ...over });
const incomplete = () => profile({ displayName: '', tagline: '' });
const save = (db, a, p, rev) => q(db, 'select public.mcy_teacher_profile_save($1::uuid,$2::jsonb,$3::int) as v', [a, JSON.stringify(p), rev]);
const saveSend = (db, a, p, rev) => q(db, 'select public.mcy_teacher_profile_save_send($1::uuid,$2::jsonb,$3::int) as v', [a, JSON.stringify(p), rev]);
const status = (db, a, t = null) => q(db, 'select public.mcy_teacher_profile_status($1::uuid,$2::uuid) as v', [a, t]);
const decide = (db, t, seq, d, note = null) => q(db, 'select public.mcy_owner_teacher_profile_decide($1::uuid,$2::uuid,$3::int,$4,$5) as v', [O, t, seq, d, note]);
const versions = (db, t) => asAdmin(db, () => db.query('select seq, decision from private.mcy_teacher_profile_versions where teacher_id=$1 order by seq', [t]).then(r => r.rows.map(x => `${x.seq}:${x.decision}`)));

async function shown(db, item, kind, author, payload) {
  const hash = require('node:crypto').createHash('sha256').update(item).digest('hex');
  await asAdmin(db, async () => {
    await db.query(`insert into private.mcy_content_items(item_id,kind,author_kind,author_id) values($1,$2,$3,$4)`, [item, kind, author ? 'teacher' : 'mcy', author]);
    await db.query(`insert into private.mcy_content_versions(item_id,seq,content_hash,title,payload,status) values($1,1,$2,$3,$4::jsonb,'submitted')`, [item, hash, `Fictional ${item}`, JSON.stringify(payload)]);
    await db.query(`insert into private.mcy_content_review_states(candidate_id,content_version,title,scope,decision,updated_at) values($1,$2,$3,$4,'approved',now()-interval '1 minute')`, [item, hash, `Fictional ${item}`, kind]);
    await db.query(`insert into private.mcy_content_visibility(item_id,content_hash,visible) values($1,$2,true)`, [item, hash]);
  });
}
const lesson = { youtubeId: 'AAAAAAAAAAA', summary: 'Fictional summary', durationLabel: '0:43', orientation: 'portrait' };

const aclSnapshot = db => q(db, `select jsonb_object_agg(k, v) as v from (
  select 'rel:' || n.nspname || '.' || c.relname as k, coalesce(c.relacl::text, '') || '|rls=' || c.relrowsecurity as v
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'storage', 'auth') and c.relkind in ('r', 'p', 'v', 'm', 'S')
  union all select 'fn:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(p.proacl::text, '') || '|' || p.prosecdef || '|' || coalesce(array_to_string(p.proconfig, ','), '')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')
  union all select 'pol:' || schemaname || '.' || tablename || '.' || policyname, cmd || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies
) s`);
const strip = snap => Object.fromEntries(Object.entries(snap).filter(([k]) => !k.includes('.mcy_teacher_profile_save_send(') && !k.includes('.mcy_teacher_profile_status(')));

async function chainDb() {
  const db = await newDb();
  for (const f of later) await db.exec(read(f));
  await db.exec('alter default privileges in schema public grant all on functions to anon, authenticated, service_role;');
  await db.exec('alter default privileges in schema private grant all on functions to anon, authenticated, service_role;');
  await db.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'owner.fictional@example.test',now()),($2,'teacher.fictional@example.test',now()),
    ($3,'other.fictional@example.test',now()),($4,'sent.fictional@example.test',now()),($5,'inactive.fictional@example.test',now()),($6,'learner.fictional@example.test',now())`, [O, T, U, V, X, L]);
  await db.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture'),
    ($2,'teacher','global','Fictional fixture'),($3,'teacher','global','Fictional fixture'),($4,'teacher','global','Fictional fixture'),($5,'teacher','global','Fictional fixture')`, [O, T, U, V, X]);
  await db.query(`insert into public.teachers(user_id,public_name,active) values($1,'Invite name T',true),($2,'Invite name U',true),($3,'Invite name V',true),($4,'Invite name X',true)`, [T, U, V, X]);
  await db.exec('set role service_role;');
  return db;
}
// Before the candidate: T saved a complete draft and never sent it; U saved an incomplete one; V already sent a version and then
// saved a newer complete draft; X saved a complete draft and was then deactivated.
async function fixture() {
  const db = await chainDb();
  await save(db, T, profile(), 0);
  await save(db, U, incomplete(), 0);
  await save(db, V, profile({ displayName: 'Sent Teacher' }), 0);
  await q(db, 'select public.mcy_teacher_profile_submit($1::uuid,1) as v', [V]);
  await save(db, V, profile({ displayName: 'Sent Teacher', tagline: 'Newer line.' }), 1);
  await save(db, X, profile({ displayName: 'Inactive Teacher' }), 0);
  await asAdmin(db, () => db.query(`update public.teachers set active=false where user_id=$1`, [X]));
  const before = await asAdmin(db, () => aclSnapshot(db));
  await asAdmin(db, () => db.exec(read(candidate)));
  const after = await asAdmin(db, () => aclSnapshot(db));
  return { db, before, after };
}

test('the candidate adds two service-only definer functions and changes no other privilege', async () => {
  const { db, before, after } = await fixture();
  try {
    assert.deepEqual(strip(after), strip(before));
    await db.exec('reset role;');
    for (const fn of services) {
      const f = await one(db, `select p.prosecdef as d, array_to_string(p.proconfig,',') as c from pg_proc p where p.oid=$1::regprocedure`, [fn]);
      assert.deepEqual([f.d, f.c], [true, 'search_path=""'], fn);
      for (const [role, want] of [['public', false], ['anon', false], ['authenticated', false], ['service_role', true]]) {
        const r = role === 'public' ? await one(db, `select exists(select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid=$1::regprocedure and a.grantee=0 and a.privilege_type='EXECUTE') as v`, [fn])
          : await one(db, `select has_function_privilege($1,$2,'EXECUTE') as v`, [role, fn]);
        assert.equal(r.v, want, `${fn} ${role}`);
      }
    }
  } finally { await db.close(); }
});

test('the data step turns only complete, never-sent drafts of active teachers into pending versions, with a system audit event', async () => {
  const { db } = await fixture();
  try {
    assert.deepEqual(await versions(db, T), ['1:pending']);
    assert.deepEqual(await versions(db, U), []);
    assert.deepEqual(await versions(db, V), ['1:pending']);          // already sent: the newer draft is not sent for them
    assert.deepEqual(await versions(db, X), []);
    const audit = await asAdmin(db, () => db.query(`select actor_id, actor_type, object_id, metadata from private.audit_events where action='teacher.profile.submitted' and actor_type='system'`).then(r => r.rows));
    assert.equal(audit.length, 1);
    assert.deepEqual([audit[0].actor_id, audit[0].object_id, audit[0].metadata.seq, audit[0].metadata.migration], [null, T, 1, true]);
    assert.equal(await asAdmin(db, () => q(db, `select count(*)::int as v from private.mcy_teacher_profile_versions where decision='approved'`)), 0);   // nothing approved
    const s = await status(db, T);
    assert.deepEqual([s.profile.state, s.profile.seq, s.profile.draft_unsent, s.page_live], ['pending', 1, false, false]);
    assert.equal((await status(db, V)).profile.draft_unsent, true);
  } finally { await db.close(); }
});

test('the drift guard refuses a submit function whose daily limit changed', async () => {
  const db = await chainDb();
  try {
    await db.exec('reset role;');
    const def = (await one(db, `select pg_get_functiondef('public.mcy_teacher_profile_submit(uuid,integer)'::regprocedure) as v`)).v;
    await db.exec(def.replace("interval '24 hours') >= 10", "interval '24 hours') >= 20"));
    await assert.rejects(db.exec(read(candidate)), /profile_submit_drift/);
    assert.equal((await one(db, `select to_regprocedure('public.mcy_teacher_profile_status(uuid,uuid)') is null as v`)).v, true);
  } finally { await db.close(); }
});

test('save_send saves always, sends when complete, replaces the waiting version and keeps the draft past the daily limit', async () => {
  const { db } = await fixture();
  try {
    let r = await saveSend(db, U, incomplete(), 1);
    assert.deepEqual([r.revision, r.sent, r.seq], [2, 'incomplete', undefined]);
    assert.deepEqual(await versions(db, U), []);
    r = await saveSend(db, U, profile({ displayName: 'U Teacher' }), 2);
    assert.deepEqual([r.revision, r.sent, r.seq], [3, 'sent', 1]);
    r = await saveSend(db, U, profile({ displayName: 'U Teacher' }), 3);
    assert.deepEqual([r.revision, r.sent, r.seq], [4, 'already_waiting', 1]);
    r = await saveSend(db, U, profile({ displayName: 'U Teacher', story: 'More.' }), 4);
    assert.deepEqual([r.sent, r.seq], ['sent', 2]);
    assert.deepEqual(await versions(db, U), ['1:superseded', '2:pending']);
    await refused(() => saveSend(db, U, profile(), 4), 'PT409', 'profile_conflict');
    await refused(() => saveSend(db, U, profile({ story: '<b>' }), 5), '22023', 'invalid_profile');

    // Back to exactly the approved text: the waiting version is withdrawn; saving the approved text again sends nothing.
    await decide(db, U, 2, 'approved');
    r = await saveSend(db, U, profile({ displayName: 'U Teacher', story: 'Changed.' }), 5);
    assert.equal(r.sent, 'sent');
    r = await saveSend(db, U, profile({ displayName: 'U Teacher', story: 'More.' }), 6);
    assert.equal(r.sent, 'withdrawn');
    r = await saveSend(db, U, profile({ displayName: 'U Teacher', story: 'More.' }), 7);
    assert.deepEqual([r.revision, r.sent], [8, 'same_as_shown']);

    // The Owner's limit: 10 versions in 24 hours. Past it the draft is saved and nothing is queued.
    let rev = 8;
    const count = () => asAdmin(db, () => q(db, `select count(*)::int as v from private.mcy_teacher_profile_versions where teacher_id=$1`, [U]));
    while (await count() < 10) { r = await saveSend(db, U, profile({ displayName: 'U Teacher', story: `Try ${rev}` }), rev); rev = r.revision; assert.equal(r.sent, 'sent'); }
    r = await saveSend(db, U, profile({ displayName: 'U Teacher', story: 'Over the limit' }), rev);
    assert.deepEqual([r.revision, r.sent], [rev + 1, 'limit_reached']);
    assert.equal(await count(), 10);
    const draft = await asAdmin(db, () => q(db, `select payload->>'story' as v from private.mcy_teacher_profile_drafts where teacher_id=$1`, [U]));
    assert.equal(draft, 'Over the limit');
    assert.equal((await status(db, U)).profile.draft_unsent, true);

    await refused(() => saveSend(db, O, profile(), 0), '42501', 'active_teacher_required');
    await refused(() => saveSend(db, L, profile(), 0), '42501');
  } finally { await db.close(); }
});

test('status: each state, the Owner sees any teacher, a teacher only themself, and the page is live only with an approved profile and a shown course', async () => {
  const { db } = await fixture();
  try {
    assert.deepEqual((await status(db, U)).profile.state, 'draft');
    await refused(() => status(db, T, U), '42501', 'active_teacher_required');
    await refused(() => status(db, L), '42501');
    await refused(() => status(db, O, L), '22023', 'teacher_not_found');
    await refused(() => status(db, O, null), '22023', 'teacher_not_found');
    assert.equal((await status(db, T, T)).profile.state, 'pending');

    await decide(db, T, 1, 'changes_requested', 'Please shorten the line.');
    let s = await status(db, O, T);
    assert.deepEqual([s.profile.state, s.profile.seq, s.profile.owner_note, s.profile.has_shown], ['changes_requested', 1, 'Please shorten the line.', false]);
    const r = await saveSend(db, T, profile({ tagline: 'Short line.' }), 1);
    assert.deepEqual([r.sent, r.seq], ['sent', 2]);
    await decide(db, T, 2, 'approved');
    s = await status(db, T);
    assert.deepEqual([s.profile.state, s.profile.has_shown, s.public_name, s.live_courses, s.page_live, s.portrait, s.certificates, s.verified, s.names_shown],
      ['approved', true, 'Fictional Teacher', 0, false, 'none', { accepted: 0, pending: 0 }, false, true]);

    // A shown lesson by T inside a shown MCY group, and a shown group by T with a lesson by someone else: both count.
    await shown(db, 'l-t', 'video_lesson', T, lesson);
    await shown(db, 'l-mcy', 'video_lesson', null, lesson);
    await shown(db, 'g-mcy', 'course_group', null, { summary: 'Fictional group', lessonIds: ['l-t'] });
    await shown(db, 'g-t', 'course_group', T, { summary: 'Fictional group', lessonIds: ['l-mcy'] });
    await shown(db, 'g-empty', 'course_group', T, { summary: 'Fictional group', lessonIds: ['l-missing'] });
    await shown(db, 'g-other', 'course_group', null, { summary: 'Fictional group', lessonIds: ['l-mcy'] });
    s = await status(db, T);
    assert.deepEqual([s.live_courses, s.page_live], [2, true]);
    const other = await status(db, O, U);
    assert.deepEqual([other.live_courses, other.page_live], [0, false]);

    await asAdmin(db, () => db.query(`update private.mcy_display_config set config = jsonb_set(config, '{policies,show_teacher_names}', 'false') where singleton`));
    s = await status(db, T);
    assert.deepEqual([s.names_shown, s.page_live], [false, false]);
    // Nothing in the answer is profile text, an email or a file path.
    assert.equal(JSON.stringify(s).includes('@'), false);
    assert.deepEqual(Object.keys(s).sort(), ['certificates', 'live_courses', 'names_shown', 'page_live', 'portrait', 'profile', 'public_name', 'verified']);
  } finally { await db.close(); }
});
