// Shared scaffolding for the PGlite rehearsals of the 2026-11 migrations: fictional platform pieces (roles, auth, storage)
// plus the staging migration chain in order. Supplements, and is not, live Supabase evidence.
// Needs an installed @electric-sql/pglite (set MCY_PGLITE_MODULE_PATH to its folder).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = process.env.MCY_PGLITE_MODULE_PATH || '@electric-sql/pglite';
const { PGlite } = require(engine);
const { pgcrypto } = require(path.join(engine, 'dist/contrib/pgcrypto.cjs'));
const dir = path.join(__dirname, '../../supabase/migrations');
const baseline = fs.readdirSync(dir).filter(n => /^\d{14}_.+\.sql$/.test(n) && n.slice(0, 14) <= '20261001043554').sort();
assert.equal(baseline.length, 18);
// The order staging has: baseline, Owner repair, content review, actor-bound check-in writer, body status, reading scope and bucket.
const chain = [...baseline, '20261007174155_fix_owner_config_conflict_sqlstate.sql', '20261010113419_owner_content_review.sql',
  '20261002120000_bind_checkin_writes_to_current_actor_and_consent.sql', '20261023171158_add_tired_uncomfortable_body_status.sql',
  '20261030063241_content_review_reading_scope.sql', '20261030063252_reading_preview_bucket.sql'];
const bootstrap = `create role anon; create role authenticated; create role service_role bypassrls;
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
// Opt-in (not in the bootstrap, so the other rehearsals keep their exact baseline): the GoTrue session tables a migration may touch,
// with the columns, types and foreign keys of Supabase Auth's own schema that matter to "end every session of a user": a session row
// per sign-in (cascade from auth.users), its refresh tokens and its MFA method claims both cascade from auth.sessions. Columns no
// rehearsal reads are left out. GoTrue's own behaviour (whether /user refuses an access token whose session row is gone) is NOT
// modelled here and stays a live check.
const authSessionsStub = `create type auth.aal_level as enum ('aal1','aal2','aal3');
 create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id) on delete cascade,created_at timestamptz default now(),
  updated_at timestamptz default now(),factor_id uuid,aal auth.aal_level,not_after timestamptz,refreshed_at timestamp,user_agent text,ip inet,tag text);
 create index sessions_user_id_idx on auth.sessions(user_id);
 create table auth.refresh_tokens(instance_id uuid,id bigserial primary key,token varchar(255) unique,user_id varchar(255),revoked boolean,
  created_at timestamptz default now(),updated_at timestamptz default now(),parent varchar(255),session_id uuid references auth.sessions(id) on delete cascade);
 create table auth.mfa_amr_claims(id uuid primary key default gen_random_uuid(),session_id uuid not null references auth.sessions(id) on delete cascade,
  created_at timestamptz not null default now(),updated_at timestamptz not null default now(),authentication_method text not null,unique(session_id,authentication_method));`;
const read = file => fs.readFileSync(path.join(dir, file), 'utf8');
const one = async (db, sql, args = []) => (await db.query(sql, args)).rows[0];
const newDb = async () => { const db = new PGlite({ extensions: { pgcrypto } }); await db.exec(bootstrap); for (const file of chain) await db.exec(read(file)); return db; };
const identity = (db, id) => db.exec(`set role authenticated; set request.jwt.claim.sub='${id}'; set request.jwt.claim.role='authenticated';`);
const consent = (db, purpose) => db.query('select public.record_my_consent($1,$2,$3,$4,$5,$6)', [purpose, 'granted', purpose === 'wellbeing_data' ? 'wellbeing-data-review-0.1' : `${purpose}-review-0.1`, 'settings', crypto.randomUUID(), 'web']);
const saveCheckin = (db, user, key, observations = []) => one(db, `select * from public.save_my_checkin_for_current_user_with_current_consent($1::uuid,'2026-10-11','Asia/Bangkok',2::smallint,'none_now','standalone',$2::jsonb,$3)`, [user, JSON.stringify(observations), key]);
const denied = (fn, code) => assert.rejects(fn, error => error.code === code);
const hex = c => c.repeat(64);
// The AI migration chain on staging (read-only check of mcy-staging on 5/12): the ledger ends at 20261203141401; the AI chain starts
// with 20261205110955_ai_read_admission_state.sql. 20261003031137 (consent limit) and 20261005004000 remain deliberately unapplied on
// staging; the AI chain does not depend on them. Staging's learner consent functions are the baseline bodies (no 20-grant cap):
// pg_get_functiondef md5 equal to the PGlite chain without 20261003031137, read 5/12. Their ACL on staging also lists service_role
// (Supabase default privileges at creation; the PGlite baseline has none), so stagingConsentAcl() adds that grant to match staging.
const aiChainFirst = '20261205110955_ai_read_admission_state.sql';
const stagingConsent = {
  fns: ['public.record_my_consent(text,text,text,text,text,text)', 'public.get_my_consent_state()', 'public.get_my_consent_policy_versions()'],
  md5: ['96218c2e6d993843f4609c9b723b3b68', '76d6feeb3da1fef6bc3ef13d90df878a', 'c2388938cab69db1eec3c1df056dc685'],
  acl: '{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}',
  comment: 'Appends an owner-scoped consent grant/revoke event to the private ledger.',
};
const stagingConsentAcl = db => db.exec(`grant execute on function ${stagingConsent.fns.join(', ')} to service_role;`);
module.exports = { assert, fs, path, PGlite, pgcrypto, dir, read, one, newDb, identity, consent, saveCheckin, denied, hex, chain,
  aiChainFirst, stagingConsent, stagingConsentAcl, authSessionsStub };
