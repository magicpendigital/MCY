// E3 wave 2b: pure helpers of the Owner tabs "Dùng thử sớm" and "Góp ý" (src/staff/earlyAccessOwner.ts, src/staff/feedbackOwnerView.ts).
// Offline; no network, no React. Runs in the `unit` suite (scripts/run-suite.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import {
  validateProgramForm, fromVnInput, toVnInput, vnDay, vnDayTime, vnFull, validateSeatDelta, seatsAdmitted, programKeyFor,
  canReopen, needsNewWave, canEdit, canAddSeats, canClose, opensAtLocked, readOwnerMember, readOwnerProgram, readOwnerProgramList,
  readOwnerProgramDetail, readOwnerMemberChange, earlyAccessErrorView, EA_COPY, FORM_COPY, memberCode, programGroup, programStateLine,
  auditLine, EARLY_ACCESS_LIMITS, REMOVE_REASON_ORDER, REMOVE_REASON_LABEL, EARLY_ACCESS_REMOVE_REASONS,
} from "../src/staff/earlyAccessOwner.ts";
import {
  feedbackErrorView, FB_COPY, mergeItems, shiftCounts, matchesSender, senderLine, feedbackCode, excerpt,
} from "../src/staff/feedbackOwnerView.ts";

const NOW = Date.parse("2026-12-08T03:00:00Z"); // 10:00 in Vietnam
const PID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const MID = "7c1e2222-2222-4222-8222-2222222222a2";

function program(over = {}) {
  return {
    id: PID, key: "chut-dot-1-abcd1234", title: "Trợ lý Chút · đợt 1", feature_key: "chut_assistant", capacity: 20,
    opens_at: "2026-12-01T01:00:00Z", closes_at: "2027-01-15T16:59:00Z", status: "open", state: "open", closed_at: null,
    consent_text_version: "dts-1", revision: 3, created_at: "2026-11-30T01:00:00Z", updated_at: "2026-12-01T01:00:00Z",
    counts: { active: 19, waitlist: 4, left: 2 }, ...over,
  };
}
function member(over = {}) {
  return {
    member_id: MID, status: "active", display_name: "Lan", email: "lan@example.invalid", allow_contact: true,
    consent_version: "dts-1", consented_at: "2026-12-02T01:00:00Z", joined_at: "2026-12-02T01:00:00Z",
    admitted_at: "2026-12-02T01:00:00Z", admit_source: "auto_available", ended_at: null, removed_reason: null,
    blocked_reenroll: false, waitlist_position: null, ...over,
  };
}
const form = (over = {}) => ({ title: "Đợt 2", capacity: "20", opensAt: "2026-12-10T08:00", closesAt: "2027-01-10T23:59", ...over });

test("closing date is required", () => {
  const r = validateProgramForm(form({ closesAt: "" }), NOW, { checkCapacity: true });
  assert.equal(r.ok, false);
  assert.equal(r.errors.closesAt, FORM_COPY.closesRequired);
});

test("closing date more than 90 days after opening is refused; exactly 90 days is allowed", () => {
  const tooLong = validateProgramForm(form({ opensAt: "2026-12-10T08:00", closesAt: "2027-03-10T08:01" }), NOW, { checkCapacity: true });
  assert.equal(tooLong.ok, false);
  assert.equal(tooLong.errors.closesAt, FORM_COPY.closesTooLate);
  const edge = validateProgramForm(form({ opensAt: "2026-12-10T08:00", closesAt: "2027-03-10T08:00" }), NOW, { checkCapacity: true });
  assert.equal(edge.ok, true);
});

test("closing date must be after opening and in the future", () => {
  const before = validateProgramForm(form({ closesAt: "2026-12-10T08:00" }), NOW, { checkCapacity: true });
  assert.equal(before.errors.closesAt, FORM_COPY.closesBeforeOpens);
  const past = validateProgramForm(form({ opensAt: "2026-12-01T08:00", closesAt: "2026-12-08T09:59" }), NOW, { checkCapacity: true });
  assert.equal(past.errors.closesAt, FORM_COPY.closesPast);
  const missingOpen = validateProgramForm(form({ opensAt: "", closesAt: "2026-12-08T09:00" }), NOW, { checkCapacity: true });
  assert.equal(missingOpen.errors.opensAt, FORM_COPY.opensRequired);
  assert.equal(missingOpen.errors.closesAt, FORM_COPY.closesPast);
});

test("title and capacity rules; capacity skipped when editing", () => {
  assert.equal(validateProgramForm(form({ title: "   " }), NOW, { checkCapacity: true }).errors.title, FORM_COPY.titleRequired);
  assert.equal(validateProgramForm(form({ title: "x".repeat(121) }), NOW, { checkCapacity: true }).errors.title, FORM_COPY.titleTooLong);
  // The Edge refuses any control character with a bare invalid_request: the form names the problem first.
  for (const bad of ["Đợt\t2", "Đợt\n2", "Đợt\u00002", "Đợt\u007f2"]) {
    assert.equal(validateProgramForm(form({ title: bad }), NOW, { checkCapacity: true }).errors.title, FORM_COPY.titleControl, JSON.stringify(bad));
  }
  for (const bad of ["0", "501", "1.5", "-3", "abc", ""]) {
    assert.equal(validateProgramForm(form({ capacity: bad }), NOW, { checkCapacity: true }).errors.capacity, FORM_COPY.capacity, bad);
  }
  const edit = validateProgramForm(form({ capacity: "" }), NOW, { checkCapacity: false });
  assert.equal(edit.ok, true);
  const ok = validateProgramForm(form({ title: "  Đợt 2  ", capacity: "500" }), NOW, { checkCapacity: true });
  assert.deepEqual(ok, { ok: true, value: { title: "Đợt 2", capacity: 500, opensAt: "2026-12-10T08:00:00+07:00", closesAt: "2027-01-10T23:59:00+07:00" } });
});

test("Vietnam time round trip and impossible dates", () => {
  assert.equal(fromVnInput("2026-12-10T08:00"), "2026-12-10T08:00:00+07:00");
  assert.equal(toVnInput("2026-12-10T01:00:00Z"), "2026-12-10T08:00");
  assert.equal(toVnInput(fromVnInput("2027-01-01T00:30")), "2027-01-01T00:30");
  for (const bad of ["2026-02-31T08:00", "2026-12-10T25:00", "2026-12-10", "", "10/12/2026 08:00"]) assert.equal(fromVnInput(bad), null, bad);
  assert.equal(toVnInput("not a date"), "");
  assert.equal(vnDay("2026-12-31T17:30:00Z"), "01/01");
  assert.equal(vnDayTime("2026-12-11T03:30:00Z"), "11/12 10:30");
  assert.equal(vnFull("2026-12-11T03:30:00Z"), "11/12/2026 10:30");
  assert.equal(vnDay(null), "—");
});

test("seats: delta rule and who gets admitted from the waitlist", () => {
  assert.equal(validateSeatDelta("5", 20), 5);
  assert.equal(validateSeatDelta(" 480 ", 20), 480);
  assert.equal(validateSeatDelta("481", 20), null);
  for (const bad of ["0", "-1", "2.5", "", "x"]) assert.equal(validateSeatDelta(bad, 20), null, bad);
  const p = program({ capacity: 20, counts: { active: 19, waitlist: 4, left: 0 } });
  assert.equal(seatsAdmitted(p, 1), 2);
  assert.equal(seatsAdmitted(p, 10), 4);
  assert.equal(seatsAdmitted(program({ capacity: 20, counts: { active: 20, waitlist: 0, left: 0 } }), 5), 0);
});

test("programme key matches the server pattern and never collides for one title", () => {
  const a = programKeyFor("Trợ lý Chút · Đợt 2!", "1A2B3C4D-xxxx");
  assert.equal(a, "tro-ly-chut-dot-2-1a2b3c4d");
  assert.ok(EARLY_ACCESS_LIMITS.keyPattern.test(a));
  assert.ok(EARLY_ACCESS_LIMITS.keyPattern.test(programKeyFor("!!!", "abcd")));
  assert.ok(EARLY_ACCESS_LIMITS.keyPattern.test(programKeyFor("a".repeat(120))));
  assert.notEqual(programKeyFor("Đợt 2"), programKeyFor("Đợt 2"));
});

test("reopen only a manually closed wave whose closing date is ahead; otherwise a new wave", () => {
  const closedAhead = program({ status: "closed", state: "closed", closed_at: "2026-12-05T01:00:00Z", closes_at: "2027-01-15T16:59:00Z" });
  assert.equal(canReopen(closedAhead, NOW), true);
  assert.equal(needsNewWave(closedAhead, NOW), false);
  const closedPast = program({ status: "closed", state: "closed", closes_at: "2026-12-07T16:59:00Z" });
  assert.equal(canReopen(closedPast, NOW), false);
  assert.equal(needsNewWave(closedPast, NOW), true);
  const ended = program({ status: "open", state: "ended", closes_at: "2026-12-07T16:59:00Z" });
  assert.equal(canReopen(ended, NOW), false);
  assert.equal(needsNewWave(ended, NOW), true);
  assert.equal(canEdit(ended), false);
  assert.equal(canAddSeats(ended), false);
  const open = program();
  assert.equal(canEdit(open), true);
  assert.equal(canClose(open), true);
  assert.equal(opensAtLocked(open), true);
  assert.equal(opensAtLocked(program({ state: "upcoming" })), false);
  assert.equal(canAddSeats(program({ capacity: 500 })), false);
  assert.equal(canClose(program({ status: "draft", state: "draft" })), false);
});

test("readers keep only contract fields and drop name/email when contact is not allowed", () => {
  const hidden = readOwnerMember(member({ allow_contact: false }));
  assert.equal(hidden.display_name, null);
  assert.equal(hidden.email, null);
  const shown = readOwnerMember({ ...member(), user_id: "should-not-survive" });
  assert.equal(shown.email, "lan@example.invalid");
  assert.equal("user_id" in shown, false);
  // A member who left or was removed never keeps a name or an email, even with contact on (migration 20261210014754).
  for (const status of ["withdrawn", "removed"]) {
    const left = readOwnerMember(member({ status, ended_at: "2026-12-05T01:00:00Z" }));
    assert.deepEqual([left.status, left.allow_contact, left.display_name, left.email], [status, true, null, null], status);
  }
  assert.equal(readOwnerMember(member({ status: "waitlist", waitlist_position: 1 })).email, "lan@example.invalid");
  assert.equal(readOwnerMember(member({ member_id: "nope" })), null);
  assert.equal(readOwnerMember(member({ status: "banned" })), null);
  assert.equal(readOwnerProgram(program({ capacity: -1 })), null);
  assert.equal(readOwnerProgram(program({ state: "weird" })), null);
  const list = readOwnerProgramList({ purged_members: 2, programs: [program()] });
  assert.equal(list.purged, 2);
  assert.equal(list.programs.length, 1);
  assert.equal(readOwnerProgramList({ purged_members: 0, programs: [program(), { id: 1 }] }), null);
  const detail = readOwnerProgramDetail({
    program: program(), active: [member()], waitlist: [member({ status: "waitlist", waitlist_position: 1, admitted_at: null, admit_source: null })],
    left: [member({ status: "removed", removed_reason: "conduct", blocked_reenroll: true })],
    audit: [{ id: 7, action: "program.capacity", actor_kind: "owner", member_id: null, before: { capacity: 19 }, after: { capacity: 20 }, created_at: "2026-12-11T03:30:00Z" }],
  });
  assert.equal(detail.audit[0].id, "7");
  assert.equal(detail.left[0].blocked_reenroll, true);
  assert.equal(readOwnerProgramDetail({ program: program(), active: [], waitlist: [], left: [] }), null);
  assert.ok(readOwnerMemberChange({ program: program(), member: member() }));
  assert.equal(readOwnerMemberChange({ program: program() }), null);
});

test("labels: member code, groups, state lines, audit lines, removal reasons", () => {
  assert.equal(memberCode(MID), "TK · 7c1e…a2");
  assert.equal(programGroup(program({ state: "upcoming" })), "open");
  assert.equal(programGroup(program({ state: "ended" })), "closed");
  assert.equal(programGroup(program({ status: "draft", state: "draft" })), "draft");
  assert.equal(programStateLine(program({ counts: { active: 20, waitlist: 0, left: 0 } })), "Đang mở · đã đủ chỗ");
  assert.equal(auditLine({ id: "1", action: "program.capacity", actor_kind: "owner", member_id: null, before: { capacity: 19 }, after: { capacity: 20 }, created_at: "2026-12-11T03:30:00Z" }),
    "11/12 10:30 · Owner · thêm chỗ 19 → 20");
  assert.equal(auditLine({ id: "2", action: "member.remove", actor_kind: "owner", member_id: MID, before: null, after: { removed_reason: "conduct", blocked_reenroll: true }, created_at: "2026-12-11T03:30:00Z" }),
    "11/12 10:30 · Owner · TK · 7c1e…a2 · rút ra · lý do: dùng sai mục đích · không cho đăng ký lại");
  assert.deepEqual([...REMOVE_REASON_ORDER].sort(), [...EARLY_ACCESS_REMOVE_REASONS].sort());
  for (const r of EARLY_ACCESS_REMOVE_REASONS) assert.ok(REMOVE_REASON_LABEL[r], r);
});

test("early access errors: PT409-like conflicts reload, forbidden stops, offline is calm", () => {
  assert.deepEqual(earlyAccessErrorView("stale_revision", true), { message: EA_COPY.conflict, reload: true, forbidden: false });
  assert.deepEqual(earlyAccessErrorView("early_access_conflict", true), { message: EA_COPY.conflict, reload: true, forbidden: false });
  assert.equal(earlyAccessErrorView("owner_access_required", true).forbidden, true);
  assert.equal(earlyAccessErrorView("network", false).message, EA_COPY.offline);
  assert.equal(earlyAccessErrorView("network", true).message, EA_COPY.saveFailed);
  assert.equal(earlyAccessErrorView("program_window_too_long", true).message, FORM_COPY.closesTooLate);
  assert.equal(earlyAccessErrorView("program_ended_create_new_wave", true).message, EA_COPY.endedNewWave);
  assert.match(earlyAccessErrorView("capacity_below_active", true, 12).message, /12 người/);
  assert.equal(earlyAccessErrorView("member_not_found", true).reload, true);
  assert.equal(earlyAccessErrorView("something_else", true).message, EA_COPY.saveFailed);
});

function item(id, over = {}) {
  return {
    id, kind: "bug", body: "Nút   lưu\nkhông chạy", status: "new", owner_note: null, revision: 1, created_at: "2026-12-07T03:00:00Z",
    updated_at: "2026-12-07T03:00:00Z", from_account: true, contact_email: null, screen_hint: null, app_version: null, locale: null, ...over,
  };
}

test("feedback helpers: sender filter, merge, counts, code, excerpt", () => {
  const guest = item("11111111-0000-4000-8000-000000000001", { from_account: false });
  const acct = item("22222222-0000-4000-8000-000000000002", { contact_email: "a@example.invalid" });
  assert.equal(matchesSender(guest, "guest"), true);
  assert.equal(matchesSender(guest, "account"), false);
  assert.equal(matchesSender(acct, "all"), true);
  assert.equal(senderLine(guest), "Khách · không có tài khoản");
  assert.equal(senderLine(acct), "Cho phép liên hệ");
  assert.equal(senderLine(item("x", { contact_email: null })), "Không để lại liên hệ");
  assert.deepEqual(mergeItems([guest, acct], [acct, item("33333333-0000-4000-8000-000000000003")]).map(i => i.id.slice(0, 1)), ["1", "2", "3"]);
  assert.deepEqual(shiftCounts({ new: 1, triaged: 0, done: 4 }, "new", "done"), { new: 0, triaged: 0, done: 5 });
  assert.deepEqual(shiftCounts({ new: 0, triaged: 0, done: 0 }, "new", "triaged"), { new: 0, triaged: 1, done: 0 });
  assert.equal(feedbackCode("1a2b3c4d-0000-4000-8000-000000000001"), "G-1a2b3c4d");
  assert.equal(excerpt("Nút   lưu\nkhông chạy"), "Nút lưu không chạy");
  assert.equal(excerpt("x".repeat(200), 10), "xxxxxxxxx…");
});

test("feedback errors", () => {
  assert.deepEqual(feedbackErrorView("feedback_changed", true), { message: FB_COPY.conflict, reload: true, forbidden: false });
  assert.equal(feedbackErrorView("owner_access_required", true).forbidden, true);
  assert.equal(feedbackErrorView("feedback_not_found", true).reload, true);
  assert.equal(feedbackErrorView("owner_note_too_long", true).message, FB_COPY.noteTooLong);
  assert.equal(feedbackErrorView("network", false).message, FB_COPY.offline);
  assert.equal(feedbackErrorView("x", true).message, FB_COPY.saveFailed);
});
