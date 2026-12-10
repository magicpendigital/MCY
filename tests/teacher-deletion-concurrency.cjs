// LC3 concurrency evidence on a REAL Postgres (opt-in, local Docker scratch server only; never staging, never Supabase Auth or Edge).
// Replays the same migration chain as tests/teacher-deletion-rehearsal.cjs (fictional example.test people) into a template database,
// then, per scenario group, a fresh database (create database ... template) where two real connections race the Owner's
// mcy_owner_teacher_deletion_execute against one other write path. Every session is its own pg connection with `set role service_role`
// (what the Edge uses). Race windows are widened deterministically: (a) test-only pg_sleep triggers toggled per session by the GUC
// zz.sleep_on / zz.sleep_ms (they sleep while the session holds its locks), (b) a "conductor" connection that holds one advisory key
// so a session stops half way through its lock order, sequenced by watching pg_stat_activity. Both orders run, then N runs with random
// jitter and no sleep. The test-only schema zz_test and its triggers exist only in the scratch databases.
// Plan: plans/active/2026-12-05-lc3-teacher-deletion-request.md (Owner 10/12: "Thử hai phiên", real Postgres in Docker, no staging).
// C1 (found here 11/12, Owner 11/12 "Sửa C1"): every race runs against the DRAFT fix 20261211090000_lc3_execute_lock_timeout.sql
// (plan 2026-12-11-lc3-c1-deadlock-fix.md); a deterministic C1 reproduction at the end runs against BOTH the applied body (it must
// deadlock: the reproduction is real) and the fixed body (no raw error, the request finishes).
// Run: MCY_PG_URL=postgres://postgres:<pw>@127.0.0.1:<port>/postgres MCY_PG_MODULE_PATH=<folder of the pg driver>
//      [MCY_PG_DOCKER_CONTAINER=<name> for deadlock lines] [MCY_CONC_RUNS=20] [MCY_CONC_OUT=<json file>] npm run test:teacher-deletion-concurrency
// Not in scripts/run-suite.mjs and not in CI: it needs a scratch Postgres superuser.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID, createHash } = require('node:crypto');

const PG_URL = process.env.MCY_PG_URL;
const PG_MODULE = process.env.MCY_PG_MODULE_PATH;
if (!PG_URL || !PG_MODULE) {
  test('LC3 concurrency on real Postgres', { skip: 'set MCY_PG_URL (superuser URL of a scratch Postgres, never staging) and MCY_PG_MODULE_PATH (folder of the pg driver) to run' }, () => {});
  return;
}
const { Client } = require(PG_MODULE);
const RUNS = Math.max(1, Number(process.env.MCY_CONC_RUNS || 20));
const SLEEP_MS = 400;
const dir = path.join(__dirname, '../supabase/migrations');
const read = f => fs.readFileSync(path.join(dir, f), 'utf8');

// Same chain as tests/support/pglite-chain.cjs + tests/teacher-deletion-rehearsal.cjs (duplicated: that helper loads PGlite at require time).
const baseline = fs.readdirSync(dir).filter(n => /^\d{14}_.+\.sql$/.test(n) && n.slice(0, 14) <= '20261001043554').sort();
assert.equal(baseline.length, 18);
const chain = [...baseline, '20261007174155_fix_owner_config_conflict_sqlstate.sql', '20261010113419_owner_content_review.sql',
  '20261002120000_bind_checkin_writes_to_current_actor_and_consent.sql', '20261023171158_add_tired_uncomfortable_body_status.sql',
  '20261030063241_content_review_reading_scope.sql', '20261030063252_reading_preview_bucket.sql'];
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
const aiChain = ['20261205110955_ai_read_admission_state.sql', '20261205111355_ai_providers_and_budget.sql', '20261205111434_ai_free_tier_test_consent.sql',
  '20261205111538_ai_layer2_catalog.sql', '20261205111626_ai_free_text_consent.sql'];
const applied = ['20261208172747_early_access_programs.sql', '20261208172917_user_feedback.sql', '20261209015848_owner_contact_copy_audit.sql',
  '20261210014754_early_access_leaver_contact_hidden.sql', '20261210014845_owner_contact_copy_log_viewer.sql'];
const drafts = ['20261210105118_lc2_teacher_proposals.sql', '20261210105531_lc1a_notifications.sql'];
const candidate = '20261210163215_teacher_deletion_requests.sql';
const fix = '20261211090000_lc3_execute_lock_timeout.sql';
// Roles are cluster-wide on a real server: create them only once.
const bootstrap = `do $r$ begin
   if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
   if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
   if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role bypassrls; end if; end $r$;
 create schema auth; create schema storage; create schema extensions;
 create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb,raw_app_meta_data jsonb default '{}'::jsonb,email_confirmed_at timestamptz,created_at timestamptz default now(),banned_until timestamptz,deleted_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function auth.role() returns text language sql stable as $$select nullif(current_setting('request.jwt.claim.role',true),'')$$;
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
 create table storage.buckets(id text primary key,name text,public boolean default false,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,owner uuid);
 alter table storage.objects enable row level security;
 create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;
 grant usage on schema auth,storage,public to anon,authenticated,service_role;
 grant select,insert,update,delete on storage.objects to authenticated;`;
// Test-only: a session that sets zz.sleep_on to a list of table names sleeps zz.sleep_ms in a BEFORE row trigger on those tables,
// i.e. while it holds every lock it took so far. Other sessions are unaffected (the GUC is per session).
const sleepTables = ['private.mcy_teacher_profile_drafts', 'private.mcy_teacher_profile_versions', 'private.mcy_teacher_certificates',
  'private.mcy_teacher_portraits', 'private.mcy_live_cohort_proposals', 'private.mcy_content_versions', 'private.mcy_notify_prefs',
  'private.workspace_invites', 'private.mcy_live_cohorts', 'private.role_assignments', 'private.mcy_teacher_deletion_requests'];
const sleepHooks = `create schema zz_test;
 create function zz_test.sleep_hook() returns trigger language plpgsql as $$
 begin
   if pg_catalog.strpos(coalesce(pg_catalog.current_setting('zz.sleep_on', true), ''), TG_TABLE_NAME) > 0 then
     perform pg_catalog.pg_sleep(coalesce(nullif(pg_catalog.current_setting('zz.sleep_ms', true), ''), '0')::int / 1000.0);
   end if;
   return coalesce(new, old);
 end $$;
 ${sleepTables.map(t => `create trigger zz_sleep before insert or update or delete on ${t} for each row execute function zz_test.sleep_hook();`).join('\n ')}`;

const id = n => `c3000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const O = id(1);
const OWNER_HASH = 'e'.repeat(64);
const CONFIRM = 'REQUEST_ACCOUNT_DELETION';
const sha = s => createHash('sha256').update(s).digest('hex');
const profile = { displayName: 'Fictional Teacher', tagline: 'Gentle yoga for desk days.', story: '', style: '', suitedFor: '', cautions: '',
  yearsTeaching: 6, languages: ['vi'], expertise: ['hatha'], introVideoId: null, socialLinks: [] };
const TEMPLATE = 'mcy_lc3_tpl';
const TEMPLATE_BASE = 'mcy_lc3_tpl_base'; // the applied LC3 body, without the C1 fix (only for the C1 reproduction)
const created = [];
let admin; // superuser on the postgres database
let pgVersion = '';
const startedAt = new Date();
const results = [];

const urlFor = db => { const u = new URL(PG_URL); u.pathname = `/${db}`; return u.toString(); };
async function connect(db) { const c = new Client({ connectionString: urlFor(db) }); await c.connect(); c.on('error', () => {}); return c; }
const v = async (c, sql, args = []) => (await c.query(sql, args)).rows[0]?.v;

async function buildTemplate() {
  await admin.query(`drop database if exists ${TEMPLATE} with (force)`);
  await admin.query(`drop database if exists ${TEMPLATE_BASE} with (force)`);
  await admin.query(`create database ${TEMPLATE_BASE}`);
  const c = await connect(TEMPLATE_BASE);
  try {
    await c.query(bootstrap);
    for (const f of chain) await c.query(read(f));
    for (const f of later) await c.query(read(f));
    for (const schema of ['public', 'private']) {
      await c.query(`alter default privileges in schema ${schema} grant all on functions to anon, authenticated, service_role;`);
      await c.query(`alter default privileges in schema ${schema} grant all on tables to anon, authenticated, service_role;`);
    }
    await c.query('grant execute on function public.record_my_consent(text,text,text,text,text,text), public.get_my_consent_state(), public.get_my_consent_policy_versions() to service_role;');
    for (const f of aiChain) await c.query(read(f));
    await c.query('alter table auth.users add column if not exists is_anonymous boolean not null default false;');
    for (const f of applied) await c.query(read(f));
    for (const f of drafts) await c.query(read(f));
    await c.query(read(candidate));
    await c.query(sleepHooks);
    // The Owner, LC0 on, LC2 proposals on, LC1a in-app notifications on (through the Owner RPCs).
    await c.query(`insert into auth.users(id,email,email_confirmed_at) values($1,'owner.fictional@example.test',now())`, [O]);
    await c.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture')`, [O]);
    const liveRev = await v(c, 'select revision as v from private.mcy_live_settings where id = 1');
    await c.query('select public.mcy_owner_live_settings_set($1::uuid,true,null,null,null,null,null,$2::int)', [O, liveRev]);
    const liveRev2 = await v(c, 'select revision as v from private.mcy_live_settings where id = 1');
    await c.query('select public.mcy_owner_live_proposals_settings_set($1::uuid,true,$2::int)', [O, liveRev2]);
    const nRev = await v(c, 'select (public.mcy_owner_notify_settings_read($1::uuid) ->> \'revision\')::int as v', [O]);
    await c.query('select public.mcy_owner_notify_settings_set($1::uuid,true,$2,10,$3::int)', [O, 'notifications-review-0.2', nRev]);
  } finally { await c.end(); }
  await admin.query(`create database ${TEMPLATE} template ${TEMPLATE_BASE}`);
  const f = await connect(TEMPLATE);
  try {
    const md5 = () => v(f, `select md5(pg_get_functiondef('public.mcy_owner_teacher_deletion_execute(uuid,uuid)'::regprocedure)) as v`);
    console.log(`# execute md5 before the fix (this server): ${await md5()}`);
    await f.query(read(fix));
    console.log(`# execute md5 after the fix (this server): ${await md5()}`);
    await assert.rejects(f.query(read(fix)), e => e.code === '55000' && /already applied/.test(e.message));
  } finally { await f.end(); }
}

async function freshDb(name, template = TEMPLATE) {
  const db = `mcy_lc3_${name}`;
  await admin.query(`drop database if exists ${db} with (force)`);
  await admin.query(`create database ${db} template ${template}`);
  created.push(db);
  return db;
}

// A fresh teacher per run: confirmed account, active role, teacher row, profile name, one shown lesson, one approved course group,
// one accepted invitation (email hash), then submit (teacher) and, unless told otherwise, approve (Owner).
async function teacherFixture(c, n, { approve = true, course = false } = {}) {
  const t = randomUUID();
  const email = `td-conc-${n}-${t.slice(0, 8)}.fictional@example.test`;
  const short = t.replace(/-/g, '').slice(0, 12);
  const video = `vid-${short}`, courseId = `course-${short}`;
  await c.query(`insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())`, [t, email]);
  await c.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'teacher','global','Fictional fixture')`, [t]);
  await c.query(`insert into public.teachers(user_id, public_name, active) values($1,'Fictional Teacher',true)`, [t]);
  await c.query(`insert into public.profiles(user_id, display_name) values($1,'Fictional Teacher')`, [t]);
  for (const [item, kind] of course ? [[video, 'video_lesson'], [courseId, 'course_group']] : [[video, 'video_lesson']]) {
    const h = sha(item);
    await c.query(`insert into private.mcy_content_items(item_id,kind,author_kind,author_id,created_by) values($1,$2,'teacher',$3,$3)`, [item, kind, t]);
    await c.query(`insert into private.mcy_content_versions(item_id,seq,content_hash,title,payload,status,created_by) values($1,1,$2,$3,$4::jsonb,'submitted',$5)`,
      [item, h, `Bài ${item}`, JSON.stringify({ summary: 'Fictional summary' }), t]);
    await c.query(`insert into private.mcy_content_review_states(candidate_id,content_version,title,scope,decision,updated_at) values($1,$2,$3,$4,'approved',now()-interval '1 minute')`,
      [item, h, `Bài ${item}`, kind]);
    await c.query(`insert into private.mcy_content_visibility(item_id,content_hash,visible) values($1,$2,true)`, [item, h]);
  }
  const hash = sha(email);
  await c.query(`insert into private.workspace_invites(email_hash, role, scope_type, token_hash, expires_at, accepted_at, accepted_by, invited_by)
    values($1,'teacher','global',$2,now()+interval '10 days',now(),$3,$4)`, [hash, `tok-${short}`, t, O]);
  const s = await v(c, 'select public.mcy_teacher_deletion_request_submit($1::uuid,$2) as v', [t, CONFIRM]);
  const rid = s.request.id;
  if (approve) await c.query('select public.mcy_owner_teacher_deletion_approve($1::uuid,$2::uuid,$3,false,1)', [O, rid, s.request.request_code]);
  return { t, rid, code: s.request.request_code, email, hash, video, course: courseId };
}
const pendingProposal = (c, f, key) => v(c, `insert into private.mcy_live_cohort_proposals(teacher_id, kind, title, course_item_id, idempotency_key, request_hash)
  values($1,'group','Đề xuất hư cấu',$2,$3,$4) returning id as v`, [f.t, f.course, key, 'c'.repeat(64)]);
const proposalRev = (c, pid) => v(c, 'select revision as v from private.mcy_live_cohort_proposals where id = $1', [pid]);

// One RPC call in its own transaction (like PostgREST), with SQLSTATE and the JSON answer recorded.
async function call(s, sql, args) {
  const t0 = Date.now();
  try {
    const r = await s.c.query(sql, args);
    return { ok: true, value: r.rows[0]?.v, ms: Date.now() - t0 };
  } catch (e) {
    return { ok: false, code: e.code, message: e.message, ms: Date.now() - t0 };
  }
}
async function session(db, sleepOn = '') {
  const c = await connect(db);
  await c.query('set role service_role');
  await c.query(`select set_config('zz.sleep_on', $1, false), set_config('zz.sleep_ms', $2, false)`, [sleepOn, String(SLEEP_MS)]);
  const pid = await v(c, 'select pg_backend_pid() as v');
  return { c, pid };
}
async function state(mon, pid) {
  const r = (await mon.query('select state, wait_event_type, wait_event, query from pg_stat_activity where pid = $1', [pid])).rows[0];
  return r || { state: 'gone' };
}
// Waits until the session is blocked on a lock ('lock'), sleeping in the hook ('sleep') or finished ('idle' with this statement as
// its last query; an idle session still showing its previous query has not received the call yet, so keep waiting).
async function waitFor(mon, pid, kinds, sql, timeout = 3000) {
  const t0 = Date.now();
  for (;;) {
    const s = await state(mon, pid);
    if (kinds.includes('lock') && s.wait_event_type === 'Lock') return 'lock';
    if (kinds.includes('sleep') && s.wait_event === 'PgSleep') return 'sleep';
    if (s.state === 'gone' || (s.state === 'idle' && s.query === sql)) return 'idle';
    if (Date.now() - t0 > timeout) return 'timeout';
    await new Promise(r => setTimeout(r, 3));
  }
}
const delay = ms => new Promise(r => setTimeout(r, ms));

const EXEC = 'select public.mcy_owner_teacher_deletion_execute($1::uuid,$2::uuid) as v';
const execOp = f => ({ label: 'execute', side: 'owner', sql: EXEC, args: [O, f.rid], table: 'role_assignments' });
const outcome = r => {
  if (!r) return 'not-run';
  if (!r.ok) return `raise ${r.code}${r.message ? ` ${r.message}` : ''}`;
  const x = r.value;
  if (x && typeof x === 'object' && 'ok' in x) {
    if (x.ok === false) return `ok:false ${x.error}`;
    if (x.replayed) return 'ok replayed';
    if (x.request?.status) return `ok ${x.request.status}`;
  }
  if (x && typeof x === 'object' && x.status) return `ok ${x.status}`;
  return 'ok';
};
const raw = r => r && !r.ok && ['40P01', '40001', '55P03'].includes(r.code);
const unexpected = r => r && !r.ok && !/^(PT\d{3}|22023|42501|23505)$/.test(r.code || '');

// Final state: the request ends done, or (retryable) execute is pressed again; blockers (pending proposal) are closed by the scenario's
// cleanup first when it has one. Then the invariants: no half-deleted teacher, the audit carries no UUID of a deleted teacher.
async function settle(db, f, cleanup) {
  const retries = [];
  const s = await session(db);
  try {
    for (let i = 0; i < 4; i += 1) {
      const status = await v(admin2(db), 'select status as v from private.mcy_teacher_deletion_requests where id = $1', [f.rid]);
      if (status !== 'executing') break;
      let r = await call(s, EXEC, [O, f.rid]);
      if (r.ok && r.value?.ok === false && r.value.error === 'blockers_remain' && cleanup) {
        const cl = await cleanup();
        retries.push(`cleanup:${cl}`);
        r = await call(s, EXEC, [O, f.rid]);
      }
      retries.push(outcome(r));
      if (r.ok && r.value?.ok === false && r.value.error === 'blockers_remain') break;
    }
  } finally { await s.c.end(); }
  return retries;
}
// The superuser connection of each scenario database (for setup reads and invariants), cached.
const dbAdmins = new Map();
function admin2(db) { return dbAdmins.get(db); }

async function invariants(c, f) {
  const req = (await c.query('select status, teacher_id, last_error_code, executed_step from private.mcy_teacher_deletion_requests where id = $1', [f.rid])).rows[0];
  const user = await v(c, 'select count(*)::int as v from auth.users where id = $1', [f.t]);
  const roles = await v(c, `select count(*)::int as v from private.role_assignments where user_id = $1 and status = 'active'`, [f.t]);
  const teacher = (await c.query('select active from public.teachers where user_id = $1', [f.t])).rows[0];
  const auditUuid = await v(c, `select count(*)::int as v from private.audit_events where metadata::text like $1 or object_id = $2::uuid or actor_id = $2::uuid`, [`%${f.t}%`, f.t]);
  const auditUuidMetaObj = await v(c, `select count(*)::int as v from private.audit_events where metadata ->> 'teacher_id' = $1 or object_id = $2::uuid`, [f.t, f.t]);
  const doneRows = await v(c, `select count(*)::int as v from private.audit_events where action = 'teacher_deletion.done' and object_id = $1`, [f.rid]);
  const stepRows = await v(c, `select count(*)::int as v from private.audit_events where action = 'teacher_deletion.execute_step' and object_id = $1`, [f.rid]);
  const failedRows = await v(c, `select count(*)::int as v from private.audit_events where action = 'teacher_deletion.failed' and object_id = $1`, [f.rid]);
  const problems = [];
  if (req.status === 'done') {
    if (user !== 0) problems.push('done but the account exists');
    if (req.teacher_id !== null) problems.push('done but teacher_id kept');
    if (auditUuidMetaObj !== 0) problems.push(`audit metadata.teacher_id/object_id still names the teacher (${auditUuidMetaObj})`);
    if (doneRows !== 1) problems.push(`teacher_deletion.done rows ${doneRows}`);
    if (stepRows !== 4) problems.push(`execute_step rows ${stepRows} (expected 4: failed attempts roll their steps back)`);
  } else {
    if (user !== 1 || roles !== 1 || !teacher?.active) problems.push(`half-deleted: user=${user} activeRoles=${roles} teacherActive=${teacher?.active}`);
    if (stepRows !== 0) problems.push(`execute_step rows ${stepRows} survived a failed run`);
  }
  return { status: req.status, last_error_code: req.last_error_code, auditUuidAnyField: auditUuid, doneRows, stepRows, failedRows, problems };
}

// One race. mode: 'sleep' (first session sleeps in the hook while holding its locks, second starts when it sleeps),
// 'held' (a conductor holds `key`; the first session blocks on it half way, the second starts, then the conductor commits),
// 'jitter' (random first, random 0-20 ms offset, no sleep, no conductor).
async function race(db, sc, modeIn, order, n) {
  // 'held-display' stops execute at the display-config key (start of its content/invite keys); 'held' at the teacher's invitation
  // hash key, the last advisory lock before the account row lock.
  const mode = modeIn === 'held-display' ? 'held' : modeIn;
  sc = modeIn === 'held-display' ? { ...sc, execHeld: 'display' } : sc;
  const c = admin2(db);
  const f = await teacherFixture(c, n, sc.fixture || {});
  const ctx = sc.prep ? await sc.prep(c, f) : {};
  const ops = { exec: { ...execOp(f), ...(sc.exec ? sc.exec(f, ctx) : {}) }, other: sc.other(f, ctx) };
  const firstKey = order === 'exec-first' ? 'exec' : 'other';
  const secondKey = firstKey === 'exec' ? 'other' : 'exec';
  const first = ops[firstKey], second = ops[secondKey];
  const mon = await connect(db);
  const s1 = await session(db, mode === 'sleep' ? first.table || '' : '');
  const s2 = await session(db);
  let conductor = null, overlap = 'unknown', offset = 0, heldKey = null;
  const res = {};
  try {
    if (mode === 'held') {
      heldKey = order === 'exec-first' ? (mode === 'held' && sc.execHeld !== 'display' ? f.hash : 'mcy-display-config') : sc.otherKey(f, ctx);
      conductor = await connect(db);
      await conductor.query('begin');
      await conductor.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [heldKey]);
    }
    const t0 = Date.now();
    let p1, p2;
    if (mode === 'jitter') {
      offset = Math.floor(Math.random() * 21);
      p1 = call(s1, first.sql, first.args);
      await delay(offset);
      p2 = call(s2, second.sql, second.args);
      overlap = 'random';
    } else {
      p1 = call(s1, first.sql, first.args);
      // C1 fix: execute no longer waits on a lock after the request row; when a lock is busy it sleeps (PgSleep) before trying again.
      const w = await waitFor(mon, s1.pid, ['sleep', 'lock'], first.sql);
      offset = Date.now() - t0;
      p2 = call(s2, second.sql, second.args);
      if (mode === 'held') {
        const w2 = await waitFor(mon, s2.pid, ['lock', 'sleep'], second.sql, 1500);
        overlap = `first:${w} second:${w2}`;
        await conductor.query('commit');
      } else overlap = `first:${w}`;
    }
    [res[firstKey], res[secondKey]] = await Promise.all([p1, p2]);
  } finally {
    if (conductor) { await conductor.query('rollback').catch(() => {}); await conductor.end(); }
    // R3 N2: the deletion marker is transaction-local; nothing of it is left in the execute session after the call.
    const sx = firstKey === 'exec' ? s1 : s2;
    res.marker = await v(sx.c, `select coalesce(current_setting('mcy.teacher_deletion', true), '<unset>') as v`).catch(e => `err ${e.code}`);
    await Promise.all([s1.c.end(), s2.c.end(), mon.end()]);
  }
  const retries = await settle(db, f, sc.cleanup ? () => sc.cleanup(c, f, ctx) : null);
  const inv = await invariants(c, f);
  const row = { scenario: sc.name, mode: modeIn, order, offset, overlap, heldKey: heldKey && (heldKey === 'mcy-display-config' ? heldKey : heldKey === f.hash ? 'invite-hash' : heldKey.replace(f.t, 'T')),
    exec: outcome(res.exec), other: outcome(res.other), execMs: res.exec?.ms, otherMs: res.other?.ms,
    rawDeadlock: [raw(res.exec) && `execute:${res.exec.code}`, raw(res.other) && `${ops.other.label}:${res.other.code}`].filter(Boolean),
    unexpected: [unexpected(res.exec) && `execute:${res.exec.code}`, unexpected(res.other) && `${ops.other.label}:${res.other.code}`].filter(Boolean),
    teacherBusy: [res.exec, ...retries].filter(x => (typeof x === 'string' ? x : outcome(x)) === 'ok:false teacher_busy').length,
    retries, marker: res.marker, ...inv };
  results.push(row);
  return row;
}

const P = (sql, args, label, table, side = 'teacher') => ({ sql, args, label, table, side });
const scenarios = [
  { name: '1a profile save', otherKey: f => `mcy-teacher-profile:${f.t}`,
    other: f => P('select public.mcy_teacher_profile_save($1::uuid,$2::jsonb,0) as v', [f.t, JSON.stringify(profile)], 'profile_save', 'mcy_teacher_profile_drafts') },
  { name: '1b profile submit', otherKey: f => `mcy-teacher-profile:${f.t}`,
    prep: async (c, f) => { await c.query('select public.mcy_teacher_profile_save($1::uuid,$2::jsonb,0)', [f.t, JSON.stringify(profile)]); return {}; },
    other: f => P('select public.mcy_teacher_profile_submit($1::uuid,1) as v', [f.t], 'profile_submit', 'mcy_teacher_profile_versions') },
  { name: '2a certificate begin', otherKey: f => `mcy-teacher-certificates:${f.t}`,
    other: f => P('select public.mcy_teacher_certificate_begin($1::uuid,$2,$3,2020,$4,$5,2048,$6) as v',
      [f.t, 'RYT 200 (fictional)', 'Fictional School', '', 'image/jpeg', 'teacher-certificate-2026-12-03'], 'certificate_begin', 'mcy_teacher_certificates') },
  { name: '2b certificate finish',
    prep: async (c, f) => ({ cert: (await v(c, `select public.mcy_teacher_certificate_begin($1::uuid,'RYT 200 (fictional)','Fictional School',2020,'','image/jpeg',2048,'teacher-certificate-2026-12-03') as v`, [f.t])).id }),
    other: (f, x) => P('select public.mcy_teacher_certificate_finish($1::uuid,$2::uuid,2048,$3) as v', [f.t, x.cert, 'image/jpeg'], 'certificate_finish', 'mcy_teacher_certificates') },
  { name: '2c certificate delete',
    prep: async (c, f) => {
      const cert = (await v(c, `select public.mcy_teacher_certificate_begin($1::uuid,'RYT 200 (fictional)','Fictional School',2020,'','image/jpeg',2048,'teacher-certificate-2026-12-03') as v`, [f.t])).id;
      await c.query(`select public.mcy_teacher_certificate_finish($1::uuid,$2::uuid,2048,'image/jpeg')`, [f.t, cert]);
      return { cert };
    },
    other: (f, x) => P('select public.mcy_teacher_certificate_delete($1::uuid,$2::uuid) as v', [f.t, x.cert], 'certificate_delete', 'mcy_teacher_certificates') },
  { name: '3a portrait begin', otherKey: f => `mcy-teacher-portraits:${f.t}`,
    other: f => P('select public.mcy_teacher_portrait_begin($1::uuid,40960,$2) as v', [f.t, 'teacher-portrait-2026-12-03'], 'portrait_begin', 'mcy_teacher_portraits') },
  { name: '3b portrait finish', otherKey: f => `mcy-teacher-portraits:${f.t}`,
    prep: async (c, f) => ({ por: (await v(c, `select public.mcy_teacher_portrait_begin($1::uuid,40960,'teacher-portrait-2026-12-03') as v`, [f.t])).id }),
    other: (f, x) => P('select public.mcy_teacher_portrait_finish($1::uuid,$2::uuid,40960,$3) as v', [f.t, x.por, 'image/jpeg'], 'portrait_finish', 'mcy_teacher_portraits') },
  { name: '4a LC2 proposal save', fixture: { course: true }, otherKey: f => `mcy.live-quota:${f.t}`,
    other: f => P(`select public.mcy_teacher_live_proposal_save($1::uuid,null,'group','Lớp hư cấu',$2,null,8,12,now()+interval '14 days',60,$3,0) as v`,
      [f.t, f.course, `conc-${randomUUID()}`], 'proposal_save', 'mcy_live_cohort_proposals'),
    cleanup: async (c, f) => {
      const rows = (await c.query(`select id, revision from private.mcy_live_cohort_proposals where teacher_id = $1 and status = 'pending'`, [f.t])).rows;
      for (const r of rows) await c.query('select public.mcy_teacher_live_proposal_withdraw($1::uuid,$2::uuid,$3::int)', [f.t, r.id, r.revision]);
      return `withdrew ${rows.length}`;
    } },
  { name: '4b LC2 proposal withdraw', fixture: { course: true },
    prep: async (c, f) => { const pid = await pendingProposal(c, f, `conc-${randomUUID()}`); return { pid, rev: await proposalRev(c, pid) }; },
    other: (f, x) => P('select public.mcy_teacher_live_proposal_withdraw($1::uuid,$2::uuid,$3::int) as v', [f.t, x.pid, x.rev], 'proposal_withdraw', 'mcy_live_cohort_proposals'),
    cleanup: async (c, f, x) => { const r = await call({ c }, 'select public.mcy_teacher_live_proposal_withdraw($1::uuid,$2::uuid,$3::int) as v', [f.t, x.pid, await proposalRev(c, x.pid)]); return outcome(r); } },
  { name: '5a Owner opens a class (decide open)', fixture: { course: true },
    prep: async (c, f) => { const pid = await pendingProposal(c, f, `conc-${randomUUID()}`); return { pid, rev: await proposalRev(c, pid) }; },
    other: (f, x) => P(`select public.mcy_owner_live_proposal_decide($1::uuid,$2::uuid,'open',null,12,null,null,$3::int) as v`, [O, x.pid, x.rev], 'decide_open', 'mcy_live_cohorts', 'owner') },
  { name: '5b Owner declines (decide decline)', fixture: { course: true },
    prep: async (c, f) => { const pid = await pendingProposal(c, f, `conc-${randomUUID()}`); return { pid, rev: await proposalRev(c, pid) }; },
    other: (f, x) => P(`select public.mcy_owner_live_proposal_decide($1::uuid,$2::uuid,'decline','other',null,null,null,$3::int) as v`, [O, x.pid, x.rev], 'decide_decline', 'mcy_live_cohort_proposals', 'owner'),
    cleanup: async (c, f, x) => { const r = await call({ c }, `select public.mcy_owner_live_proposal_decide($1::uuid,$2::uuid,'decline','other',null,null,null,$3::int) as v`, [O, x.pid, await proposalRev(c, x.pid)]); return outcome(r); } },
  { name: '6 LC1a notify list (materialise)', otherKey: f => `mcy_notify:${f.t}`,
    other: f => P(`select public.mcy_notify_my_list($1::uuid,'staff',null,null,null) as v`, [f.t], 'notify_list', 'mcy_notify_prefs') },
  { name: '8a content save (own lesson)', otherKey: f => `mcy-content-item:${f.video}`,
    other: f => P(`select public.mcy_content_save_version($1::uuid,$2,'video_lesson','Bài hư cấu mới',$3::jsonb,1) as v`, [f.t, f.video, JSON.stringify({ summary: 'Fictional summary 2' })], 'content_save', 'mcy_content_versions') },
  { name: '8b content save (new lesson)',
    other: f => P(`select public.mcy_content_save_version($1::uuid,null,'video_lesson','Bài hư cấu khác',$2::jsonb,0) as v`, [f.t, JSON.stringify({ summary: 'Fictional summary 3' })], 'content_new', 'mcy_content_versions') },
  { name: '9a invite accept (teacher)',
    other: f => P('select public.mcy_teacher_accept_own_invite($1::uuid,$2,$3) as v', [f.t, f.hash, 'Fictional Teacher'], 'invite_accept', 'workspace_invites') },
  // A second Owner per run (the invitation hourly cap is per Owner and is not what this race is about).
  { name: '9b invite prepare (Owner, same email hash)', otherKey: f => f.hash, execHeld: 'display',
    prep: async c => {
      const o2 = randomUUID();
      await c.query(`insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())`, [o2, `owner-${o2.slice(0, 8)}.fictional@example.test`]);
      await c.query(`insert into private.role_assignments(user_id,role,scope_type,reason) values($1,'owner','global','Fictional fixture')`, [o2]);
      return { o2 };
    },
    other: (f, x) => P(`select public.mcy_teacher_prepare_invite($1::uuid,$2,$3,$4::uuid,'teacher','global',72) as v`, [x.o2, f.hash, OWNER_HASH, randomUUID()], 'invite_prepare', 'workspace_invites', 'owner') },
  { name: '10a double execute',
    other: f => ({ ...execOp(f), label: 'execute#2', side: 'owner' }) },
  { name: '10b refuse vs execute',
    other: f => P(`select public.mcy_owner_teacher_deletion_refuse($1::uuid,$2::uuid,'other',null,2) as v`, [O, f.rid], 'refuse', 'mcy_teacher_deletion_requests', 'owner') },
  { name: '10c withdraw vs execute',
    other: f => P('select public.mcy_teacher_deletion_request_withdraw($1::uuid,$2::uuid,2) as v', [f.t, f.rid], 'withdraw', 'mcy_teacher_deletion_requests') },
];
// Scenario 7 races approve (not execute) with a proposal save / an Owner decision: the request is only submitted.
const APPROVE = 'select public.mcy_owner_teacher_deletion_approve($1::uuid,$2::uuid,$3,false,1) as v';
scenarios.push(
  { name: '7a approve vs proposal save', fixture: { course: true, approve: false },
    exec: f => ({ label: 'approve', sql: APPROVE, args: [O, f.rid, f.code], table: 'mcy_teacher_deletion_requests' }),
    other: f => P(`select public.mcy_teacher_live_proposal_save($1::uuid,null,'group','Lớp hư cấu',$2,null,8,12,now()+interval '14 days',60,$3,0) as v`,
      [f.t, f.course, `conc-${randomUUID()}`], 'proposal_save', 'mcy_live_cohort_proposals'),
    cleanup: async (c, f) => {
      const rows = (await c.query(`select id, revision from private.mcy_live_cohort_proposals where teacher_id = $1 and status = 'pending'`, [f.t])).rows;
      for (const r of rows) await c.query('select public.mcy_teacher_live_proposal_withdraw($1::uuid,$2::uuid,$3::int)', [f.t, r.id, r.revision]);
      return `withdrew ${rows.length}`;
    } },
  { name: '7b approve vs decide decline', fixture: { course: true, approve: false },
    prep: async (c, f) => { const pid = await pendingProposal(c, f, `conc-${randomUUID()}`); return { pid, rev: await proposalRev(c, pid) }; },
    exec: f => ({ label: 'approve', sql: APPROVE, args: [O, f.rid, f.code], table: 'mcy_teacher_deletion_requests' }),
    other: (f, x) => P(`select public.mcy_owner_live_proposal_decide($1::uuid,$2::uuid,'decline','other',null,null,null,$3::int) as v`, [O, x.pid, x.rev], 'decide_decline', 'mcy_live_cohort_proposals', 'owner') },
);

before(async () => {
  admin = new Client({ connectionString: PG_URL });
  await admin.connect();
  pgVersion = await v(admin, 'select version() as v');
  const settings = (await admin.query(`select name, setting from pg_settings where name in ('deadlock_timeout','log_lock_waits','server_version')`)).rows;
  console.log(`# ${pgVersion}`);
  console.log(`# ${settings.map(s => `${s.name}=${s.setting}`).join(' ')}`);
  await buildTemplate();
});
after(async () => {
  for (const c of dbAdmins.values()) await c.end().catch(() => {});
  for (const db of [...created, TEMPLATE]) await admin.query(`drop database if exists ${db} with (force)`).catch(() => {});
  await admin?.end();
  // Deadlock lines from the server log (docker logs), when the container name is given; the STATEMENT line names the victim.
  let deadlocks = [];
  if (process.env.MCY_PG_DOCKER_CONTAINER) {
    const { spawnSync } = require('node:child_process');
    const out = spawnSync('docker', ['logs', '--since', startedAt.toISOString(), process.env.MCY_PG_DOCKER_CONTAINER], { encoding: 'utf8' });
    const lines = `${out.stdout || ''}\n${out.stderr || ''}`.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      if (!/ERROR:\s+deadlock detected/.test(lines[i])) continue;
      const block = lines.slice(i, i + 12);
      const stmt = block.find(l => /STATEMENT:/.test(l)) || '';
      const victim = (stmt.match(/public\.(mcy_[a-z_]+)/) || [])[1] || 'unknown';
      deadlocks.push({ victim, detail: block.filter(l => /DETAIL:|Process \d+/.test(l)).map(l => l.replace(/^.*?(DETAIL:|Process)/, '$1').trim()).slice(0, 3) });
    }
  }
  const summary = {};
  for (const r of results) {
    const k = `${r.scenario} | ${r.mode} | ${r.order}`;
    const s = summary[k] ||= { runs: 0, exec: {}, other: {}, rawDeadlock: 0, teacherBusy: 0, done: 0, finals: {}, problems: 0, unexpected: 0 };
    s.runs += 1; s.exec[r.exec] = (s.exec[r.exec] || 0) + 1; s.other[r.other] = (s.other[r.other] || 0) + 1;
    s.rawDeadlock += r.rawDeadlock.length; s.teacherBusy += r.teacherBusy; s.done += r.status === 'done' ? 1 : 0;
    s.finals[r.status] = (s.finals[r.status] || 0) + 1; s.problems += r.problems.length; s.unexpected += r.unexpected.length;
  }
  console.log('# scenario | mode | order | runs | execute outcomes | other outcomes | raw 40P01/40001 to a caller | teacher_busy | final status | invariant problems');
  for (const [k, s] of Object.entries(summary)) {
    console.log(`# ${k} | ${s.runs} | ${JSON.stringify(s.exec)} | ${JSON.stringify(s.other)} | ${s.rawDeadlock} | ${s.teacherBusy} | ${JSON.stringify(s.finals)} | ${s.problems}`);
  }
  console.log(`# deadlock lines in the server log: ${deadlocks.length}; victims ${JSON.stringify(deadlocks.reduce((a, d) => ({ ...a, [d.victim]: (a[d.victim] || 0) + 1 }), {}))}`);
  if (process.env.MCY_CONC_OUT) fs.writeFileSync(process.env.MCY_CONC_OUT, JSON.stringify({ pgVersion, runs: RUNS, results, summary, deadlocks }, null, 2));
});

// Finding C1 (this test, 11/12): the teacher write paths call private.mcy_content_review_actor FIRST, which takes FOR SHARE on the
// teacher's auth.users row, and only THEN their advisory key (profile, certificates, portraits) or row/item lock; the applied execute took
// those keys first and the account row FOR UPDATE last, so the two deadlocked and a raw 40P01 reached a caller (INC-002). With the draft
// fix every scenario must show NO raw 40P01/40001/55P03 to any caller, and the request must end (never left on teacher_busy).
for (const sc of scenarios) {
  test(`${sc.name}: execute${sc.exec ? '/approve' : ''} races ${sc.other({ t: 'T', rid: 'R', hash: 'H', course: 'C', video: 'V', code: 'X' }, {}).label}`, async () => {
    const dbName = await freshDb(sc.name.split(' ')[0].replace(/[^a-z0-9]/gi, '').toLowerCase());
    const c = await connect(dbName);
    dbAdmins.set(dbName, c);
    let n = 0;
    const modes = [['sleep', 'exec-first'], ['sleep', 'other-first'], ['held-display', 'exec-first'], ['held', 'exec-first']];
    if (sc.otherKey) modes.push(['held', 'other-first']);
    for (const [mode, order] of modes) await race(dbName, sc, mode, order, n += 1);
    for (let i = 0; i < RUNS; i += 1) await race(dbName, sc, 'jitter', Math.random() < 0.5 ? 'exec-first' : 'other-first', n += 1);
    for (const r of results.filter(x => x.scenario === sc.name)) {
      assert.deepEqual(r.problems, [], `${r.mode}/${r.order}: invariants ${JSON.stringify(r)}`);
      assert.ok(['', '<unset>'].includes(r.marker), `marker left in the execute session: ${r.marker}`);
      assert.deepEqual(r.rawDeadlock, [], `raw deadlock/serialization/lock-timeout error reached a caller (INC-002, C1): ${JSON.stringify(r)}`);
      assert.deepEqual(r.unexpected, [], `unexpected SQLSTATE: ${JSON.stringify(r)}`);
      assert.notEqual(r.last_error_code, 'teacher_busy', `the request stayed busy after the retries: ${JSON.stringify(r)}`);
    }
  });
}

// Deterministic C1 reproduction. A copy of execute with ONE added line (a pause, set per session by zz.pause_ms) right after the key
// of the teacher path under test holds that key while the teacher path takes its share on the account row and then waits on the key.
// On the applied body execute then waits on the account row: a cycle, a real deadlock, a raw 40P01. On the fixed body the account row
// is tried (NOWAIT), the attempt rolls back and frees the key, the teacher finishes, and execute's next attempt finishes the deletion.
const pauseLine = "  perform pg_catalog.pg_sleep(coalesce(nullif(pg_catalog.current_setting('zz.pause_ms', true), ''), '0')::int / 1000.0);";
async function instrument(c, original, keyText) {
  const lines = original.split('\n');
  const at = lines.findIndex(l => l.includes(keyText));
  assert.ok(at > 0, `${keyText} line found`);
  lines.splice(at + 1, 0, pauseLine);
  await c.query(lines.join('\n'));
}
const c1Paths = [
  { label: 'profile_save', key: "'mcy-teacher-profile:'", sql: 'select public.mcy_teacher_profile_save($1::uuid,$2::jsonb,0) as v', args: f => [f.t, JSON.stringify(profile)] },
  { label: 'certificate_begin', key: "'mcy-teacher-certificates:'", sql: 'select public.mcy_teacher_certificate_begin($1::uuid,$2,$3,2020,$4,$5,2048,$6) as v',
    args: f => [f.t, 'RYT 200 (fictional)', 'Fictional School', '', 'image/jpeg', 'teacher-certificate-2026-12-03'] },
  { label: 'portrait_begin', key: "'mcy-teacher-portraits:'", sql: 'select public.mcy_teacher_portrait_begin($1::uuid,40960,$2) as v', args: f => [f.t, 'teacher-portrait-2026-12-03'] },
];
const C1_REPEAT = 3;
const c1Results = [];
for (const body of ['applied', 'fixed']) {
  test(`C1 reproduction on the ${body} execute body (execute pauses holding the teacher path key; the path waits on it holding its account-row share)`, async () => {
    const dbName = await freshDb(`c1${body}`, body === 'applied' ? TEMPLATE_BASE : TEMPLATE);
    const c = await connect(dbName);
    dbAdmins.set(dbName, c);
    const original = await v(c, `select pg_get_functiondef('public.mcy_owner_teacher_deletion_execute(uuid,uuid)'::regprocedure) as v`);
    let n = 100;
    for (const p of c1Paths) {
      await instrument(c, original, p.key);
      for (let i = 0; i < C1_REPEAT; i += 1) {
        const f = await teacherFixture(c, n += 1);
        const mon = await connect(dbName);
        const s1 = await session(dbName);
        const s2 = await session(dbName);
        await s1.c.query(`select set_config('zz.pause_ms', '600', false)`);
        let res;
        try {
          const p1 = call(s1, EXEC, [O, f.rid]);
          const w1 = await waitFor(mon, s1.pid, ['sleep'], EXEC);
          const p2 = call(s2, p.sql, p.args(f));
          const w2 = await waitFor(mon, s2.pid, ['lock'], p.sql, 1500);
          const [re, ro] = await Promise.all([p1, p2]);
          res = { w1, w2, exec: outcome(re), other: outcome(ro), execMs: re.ms, otherMs: ro.ms,
            raw: [raw(re) && `execute:${re.code}`, raw(ro) && `${p.label}:${ro.code}`].filter(Boolean),
            unexpected: [unexpected(re) && `execute:${re.code}`, unexpected(ro) && `${p.label}:${ro.code}`].filter(Boolean) };
        } finally { await Promise.all([s1.c.end(), s2.c.end(), mon.end()]); }
        const retries = await settle(dbName, f, null);
        const inv = await invariants(c, f);
        c1Results.push({ body, path: p.label, ...res, retries, ...inv });
      }
    }
    await c.query(original);
    const mine = c1Results.filter(r => r.body === body);
    for (const r of mine) assert.deepEqual(r.problems, [], JSON.stringify(r));
    if (body === 'applied') {
      // The reproduction is real: on the applied body every path deadlocks at least once and the 40P01 reaches a caller raw.
      for (const p of c1Paths) assert.ok(mine.some(r => r.path === p.label && r.raw.some(x => /40P01/.test(x))), `${p.label}: the applied body did not deadlock: ${JSON.stringify(mine)}`);
    } else {
      for (const r of mine) {
        assert.equal(r.w1, 'sleep', 'execute paused while holding the key');
        assert.equal(r.w2, 'lock', 'the teacher path waited on the key (holding its account-row share)');
        assert.deepEqual(r.raw, [], `raw error to a caller: ${JSON.stringify(r)}`);
        assert.deepEqual(r.unexpected, [], `unexpected SQLSTATE: ${JSON.stringify(r)}`);
        assert.equal(r.status, 'done', JSON.stringify(r));
      }
    }
  });
}
// The fixed body when a lock stays busy past every attempt: a conductor holds the teacher's invitation hash key (the last advisory key)
// for longer than the five attempts; execute must answer teacher_busy within about one second without ever waiting in the lock
// manager, record it (executed_step 1, one failed audit row with step 1, no step rows), leave everything else as it was, and finish
// on the next press once the key is free.
test('C1 fixed body: a lock busy past the five attempts is answered teacher_busy (no wait, recorded), the next press finishes', async () => {
  const dbName = await freshDb('c1busy');
  const c = await connect(dbName);
  dbAdmins.set(dbName, c);
  for (let i = 0; i < 3; i += 1) {
    const f = await teacherFixture(c, 200 + i);
    const conductor = await connect(dbName);
    const mon = await connect(dbName);
    const s = await session(dbName);
    let r, lockWaits = 0;
    try {
      await conductor.query('begin');
      await conductor.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [f.hash]);
      const p = call(s, EXEC, [O, f.rid]);
      for (let k = 0; k < 400; k += 1) {
        const st = await state(mon, s.pid);
        if (st.wait_event_type === 'Lock') lockWaits += 1;
        if (st.state === 'idle' && st.query === EXEC) break;
        await delay(3);
      }
      r = await p;
    } finally { await conductor.query('rollback').catch(() => {}); await Promise.all([conductor.end(), mon.end(), s.c.end()]); }
    assert.equal(outcome(r), 'ok:false teacher_busy', JSON.stringify(r));
    assert.ok(r.ms < 2000, `answered in ${r.ms} ms`);
    assert.equal(lockWaits, 0, 'execute never waited in the lock manager');
    const req = (await c.query('select status, last_error_code, executed_step from private.mcy_teacher_deletion_requests where id = $1', [f.rid])).rows[0];
    assert.deepEqual(req, { status: 'executing', last_error_code: 'teacher_busy', executed_step: 1 });
    const failed = (await c.query(`select metadata from private.audit_events where action = 'teacher_deletion.failed' and object_id = $1`, [f.rid])).rows;
    assert.deepEqual(failed.map(x => x.metadata), [{ request_id: f.rid, step: 1 }]);
    const inv = await invariants(c, f);
    assert.deepEqual([inv.status, inv.stepRows, inv.problems], ['executing', 0, []]);
    const retries = await settle(dbName, f, null);
    const done = await invariants(c, f);
    assert.deepEqual([retries, done.status, done.last_error_code, done.problems], [['ok done'], 'done', null, []]);
    c1Results.push({ body: 'fixed', path: 'busy-past-retries', w1: '-', w2: '-', exec: outcome(r), execMs: r.ms, other: 'conductor holds the invite hash key', otherMs: '-', raw: [], retries, status: done.status });
  }
});
test('C1 reproduction summary', () => {
  for (const r of c1Results) console.log(`# C1 ${r.body} | ${r.path} | first:${r.w1} second:${r.w2} | execute ${r.exec} (${r.execMs} ms) | ${r.path} ${r.other} (${r.otherMs} ms) | raw ${JSON.stringify(r.raw)} | retries ${JSON.stringify(r.retries)} | final ${r.status}`);
  if (process.env.MCY_CONC_OUT) fs.writeFileSync(process.env.MCY_CONC_OUT.replace(/\.json$/, '') + '.c1.json', JSON.stringify(c1Results, null, 2));
});
