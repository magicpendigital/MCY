import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

// Early access 1a: static guards on the LOCAL DRAFT migration (plans/active/2026-12-08-early-access-backend-1a.md). PGlite is one
// connection and cannot prove locking, so these assertions make sure the locks that keep the seat count exact (and the lock order
// that keeps account deletion from deadlocking with an RPC) cannot be removed without a failing test.
const sql = readFileSync(new URL("../supabase/migrations/20261208172747_early_access_programs.sql", import.meta.url), "utf8");
const leaver = readFileSync(new URL("../supabase/migrations/20261210014754_early_access_leaver_contact_hidden.sql", import.meta.url), "utf8");

const functions = new Map();
for (const match of sql.matchAll(/create function (\w+)\.(\w+)\(([\s\S]*?)\$\$([\s\S]*?)\$\$;/g)) {
  functions.set(match[2], { header: match[3], body: match[4] });
}
const body = name => {
  const fn = functions.get(name);
  assert.ok(fn, `function ${name} exists`);
  return fn.body;
};
const header = name => functions.get(name).header;
const PROGRAMME_LOCK = /from private\.mcy_programs \w+ where \w+\.id = p_program(?:_id)? for no key update/;

test("seat allocation runs under the programme row lock: join, leave, set_contact, lock, promote, settle take it themselves", () => {
  for (const name of ["mcy_program_join", "mcy_program_leave", "mcy_program_set_contact", "mcy_program_lock", "mcy_program_promote", "mcy_program_settle"]) {
    assert.match(body(name), PROGRAMME_LOCK, `${name} locks the programme row`);
  }
  for (const name of ["mcy_program_update", "mcy_program_add_capacity", "mcy_program_close", "mcy_program_reopen", "mcy_program_remove_member",
    "mcy_program_drop_from_waitlist", "mcy_program_admit_from_waitlist"]) {
    assert.match(body(name), /p := private\.mcy_program_lock\(/, `${name} goes through private.mcy_program_lock`);
  }
  assert.match(body("mcy_program_promote"), /w\.status = 'waitlist'\s+order by w\.joined_at, w\.id limit 1 for update;/, "promote locks the waitlist head row");
  assert.match(body("mcy_program_admit_from_waitlist"), /w\.status = 'waitlist'\s+order by w\.joined_at, w\.id limit 1 for update;/);
  for (const name of ["mcy_program_remove_member", "mcy_program_drop_from_waitlist"]) {
    assert.match(body(name), /where x\.id = p_member_id for update;/, `${name} locks the member row after the programme`);
  }
  assert.match(body("mcy_program_join"), /pg_catalog\.pg_advisory_xact_lock\(pg_catalog\.hashtextextended\('mcy\.program-join:' \|\| p_request_id::text, 0\)\)/,
    "join serialises one request id before the programme lock");
  assert.ok(body("mcy_program_join").indexOf("pg_advisory_xact_lock") < body("mcy_program_join").search(PROGRAMME_LOCK), "advisory lock first");
  assert.match(body("mcy_program_purge"), /for no key update of p loop/);
});

test("lock order: the programme row is never locked FOR UPDATE (it would wait on the audit insert's KEY SHARE of the deletion cascade)", () => {
  for (const statement of sql.split(";")) {
    if (/private\.mcy_programs\b/.test(statement)) assert.equal(/\bfor update\b/.test(statement), false, statement.trim().slice(0, 160));
  }
});

test("account deletion trigger: security definer, empty search_path, audit row only, no lock and no promotion", () => {
  const deleted = body("mcy_program_member_deleted");
  assert.match(header("mcy_program_member_deleted"), /returns trigger language plpgsql security definer set search_path = ''/);
  assert.equal(/for (?:no key )?update|for share|for key share/.test(deleted), false, "no row lock");
  assert.equal(/mcy_program_promote|mcy_program_settle|mcy_program_lock/.test(deleted), false, "no promotion");
  assert.match(deleted, /'member\.account_deleted'/);
  assert.match(sql, /revoke all on function [\s\S]*private\.mcy_program_member_deleted\(\)[\s\S]*from public, anon, authenticated, service_role;/);
});

test("settle runs first in status, join, leave, add_capacity and the Owner's list and get", () => {
  for (const name of ["mcy_program_status", "mcy_program_join", "mcy_program_leave", "mcy_program_add_capacity", "mcy_program_owner_list", "mcy_program_owner_get"]) {
    assert.match(body(name), /perform private\.mcy_program_settle\(/, name);
  }
  assert.match(body("mcy_program_settle"), /private\.mcy_program_promote\(p_program, 'auto_waitlist_withdraw', null, 'system'\)/);
});

test("update refuses an ended wave, a moved opens_at or a return to draft once opened, and a consent change with live members", () => {
  const update = body("mcy_program_update");
  assert.match(update, /mcy_program_state\(p\) = 'ended' then raise exception using errcode = 'PT409', message = 'program_ended_create_new_wave'/);
  assert.match(update, /p_opens_at is distinct from p\.opens_at or p_status = 'draft'\) then\s+raise exception using errcode = 'PT409', message = 'program_already_opened'/);
  assert.match(update, /p_consent_text_version is distinct from p\.consent_text_version and exists[\s\S]*?m\.status in \('active', 'waitlist'\)\) then\s+raise exception using errcode = 'PT409', message = 'program_has_members'/);
  assert.ok(update.indexOf("mcy_program_lock(") < update.indexOf("program_ended_create_new_wave"), "state checks run after the lock");
});

test("the applied 20261208172747 body is the text the leaver patch pins (it must stay byte-identical)", () => {
  const member = body("mcy_program_member_json");
  assert.match(member, /'display_name', case when m\.allow_contact then/);
  assert.match(member, /'email', case when m\.allow_contact then/);
  // 20261210014754 refuses to apply unless this exact body occurs once; keep the two files in step.
  const pinned = /v_old text := \$old\$([\s\S]*?)\$old\$;/.exec(leaver);
  assert.ok(pinned, "the leaver patch pins the old body");
  assert.equal(pinned[1], member, "pinned text equals the applied body");
});

test("leaver patch: name and email only while contact is allowed AND the member is active or waiting; guarded, no new grants", () => {
  assert.match(leaver, /^-- LOCAL DRAFT, NOT APPLIED/);
  const fresh = /if p\.prosrc <> \$new\$([\s\S]*?)\$new\$/.exec(leaver)?.[1];
  assert.ok(fresh, "the read-back pins the new body");
  assert.match(fresh, /'display_name', case when m\.allow_contact and m\.status in \('active', 'waitlist'\) then/);
  assert.match(fresh, /'email', case when m\.allow_contact and m\.status in \('active', 'waitlist'\) then/);
  // Every other key is unchanged: the new body is the old one with exactly the two conditions added.
  const old = body("mcy_program_member_json");
  assert.equal(fresh.replaceAll(" and m.status in ('active', 'waitlist')", ""), old);
  assert.match(leaver, /drift in private\.mcy_program_member_json/);
  assert.match(leaver, /already patched/);
  const code = leaver.replace(/^--.*$/gm, "");
  assert.doesNotMatch(code, /\bgrant\b|\brevoke\b|security definer|\balter\b|\bdrop\b/i, "no ACL, definer or schema change");
});
