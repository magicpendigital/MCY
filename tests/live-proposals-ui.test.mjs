// LC2 part 2 staff UI: pure helpers of the teacher section "Đề xuất lớp" and the Owner's proposal section (src/staff/liveProposalsStaff.ts).
// Offline; no network, no React. Fictional ids only. Runs in the `unit` suite (scripts/run-suite.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  COPY, DECLINE_LABEL, LIVE_PROPOSAL_DECLINE_CODES, PROPOSAL_STATUS_LABEL, canCreate, canEdit, declineBody, declineLine, openBody, openFormFrom,
  ownerCardDetail, proposalErrorView, proposalFormFrom, proposalIn, proposalKey, proposalOkText, proposalSaveBody, writeAnswerCode, quotaState, readOwnerProposals,
  readProposalAnswer, readProposalSettings, readTeacherProposals, scheduleLine, settingsBody, validateOpenForm, validateProposalForm, withdrawBody,
} from "../src/staff/liveProposalsStaff.ts";
import { COPY as LIVE_COPY } from "../src/staff/liveClassesStaff.ts";
import { LIVE_PROPOSAL_ERRORS } from "../supabase/functions/_shared/liveProposalsContract.ts";

const NOW = Date.parse("2026-12-10T03:00:00Z"); // 10:00 in Vietnam
const HOUR = 3600000;
const DAY = 24 * HOUR;
const iso = ms => new Date(ms).toISOString();
const vnInput = ms => new Date(ms + 7 * HOUR).toISOString().slice(0, 16);
const PID = "9a9a9a9a-0000-4000-8000-000000000001";
const TEACHER = "33333333-3333-4333-8333-333333333333";

const proposal = (over = {}) => ({ id: PID, kind: "group", title: "Thở chậm cuối tuần", course_item_id: "khoa-tho", course_title: "Khóa thở",
  desired_sessions: 8, desired_capacity: 12, planned_first_session_at: iso(NOW + 5 * DAY), duration_minutes: 60, status: "pending",
  decline_reason_code: null, cohort_id: null, has_note: false, revision: 1, created_at: iso(NOW - DAY), updated_at: iso(NOW - DAY), closed_at: null, ...over });
const ownerProposal = (over = {}) => ({ ...proposal(), teacher_id: TEACHER, teacher_name: "Cô Lan", note: null, ...over });
const form = (over = {}) => ({ courseItemId: "khoa-tho", kind: "group", title: "Thở chậm", desiredCapacity: "", firstSessionAt: "", durationMinutes: "",
  desiredSessions: "", note: "", removeNote: false, ...over });

test("readers accept only the contract shapes and the right role", () => {
  const teacher = { enabled: true, role: "teacher", limits: { pending_max: 10, daily_writes_max: 20, pending: 1, writes_24h: 2 },
    courses: [{ item_id: "khoa-tho", title: "Khóa thở" }], proposals: [proposal()] };
  assert.equal(readTeacherProposals(teacher)?.proposals.length, 1);
  assert.equal(readOwnerProposals(teacher), null);
  assert.deepEqual(readTeacherProposals({ enabled: false, role: "teacher" }), { enabled: false, role: "teacher" });
  // A teacher answer never carries the note or the teacher id.
  assert.equal(readTeacherProposals({ ...teacher, proposals: [ownerProposal()] }), null);
  const owner = { enabled: true, role: "owner", settings: { live_enabled: true, teacher_proposals_enabled: true, revision: 4 }, proposals: [ownerProposal()] };
  assert.equal(readOwnerProposals(owner)?.settings.revision, 4);
  assert.equal(readTeacherProposals(owner), null);
  assert.equal(readOwnerProposals({ ...owner, extra: 1 }), null);
  assert.ok(readProposalAnswer({ ...proposal(), replayed: false }, "teacher"));
  assert.equal(readProposalAnswer(proposal(), "teacher"), null);
  assert.ok(readProposalSettings({ live_enabled: true, teacher_proposals_enabled: false, revision: 5, replayed: false }));
  assert.equal(readProposalSettings({ live_enabled: true, teacher_proposals_enabled: false, revision: 5 }), null);
});

test("labels: board status names, decline options in board order, teacher reason line", () => {
  assert.deepEqual(Object.values(PROPOSAL_STATUS_LABEL), ["Chờ Owner mở", "Đã mở", "Owner chưa mở", "Đã rút"]);
  assert.deepEqual(Object.keys(DECLINE_LABEL), [...LIVE_PROPOSAL_DECLINE_CODES]);
  assert.deepEqual(Object.values(DECLINE_LABEL), ["Trùng lịch", "Khóa chưa sẵn sàng", "Chưa đủ chỗ hoặc học viên", "Chưa chốt gói, giá", "Lý do khác"]);
  assert.equal(declineLine("schedule_conflict"), "Lý do: trùng lịch");
  assert.equal(declineLine("other"), "Lý do: khác");
  assert.equal(declineLine(null), "");
});

test("schedule and owner card lines", () => {
  assert.match(scheduleLine(proposal()), /^8 buổi · từ \d\d\/\d\d \d\d:\d\d · 60 phút$/);
  assert.equal(scheduleLine({ desired_sessions: null, planned_first_session_at: null, duration_minutes: null }), "—");
  assert.equal(ownerCardDetail(ownerProposal({ kind: "pt_1_1", desired_capacity: null, has_note: true })), "8 buổi dự kiến · cần đặt số buổi trả phí · có ghi chú");
  assert.equal(proposalIn(proposal(), "pending"), true);
  assert.equal(proposalIn(proposal({ status: "withdrawn" }), "done"), true);
});

test("quota: 10 pending blocks new proposals only; 20 writes block new and edit; withdraw is never blocked", () => {
  const l = (pending, writes) => ({ pending_max: 10, daily_writes_max: 20, pending, writes_24h: writes });
  assert.equal(quotaState(l(9, 19)), null);
  assert.equal(quotaState(l(10, 3)), "pending_full");
  assert.equal(quotaState(l(2, 20)), "daily_full");
  assert.equal(canCreate("pending_full"), false);
  assert.equal(canEdit("pending_full"), true);
  assert.equal(canEdit("daily_full"), false);
});

test("teacher form mirrors the server checks", () => {
  assert.deepEqual(Object.keys(validateProposalForm(form({ courseItemId: "" }), { now: NOW }).errors), ["courseItemId"]);
  assert.equal(validateProposalForm(form({ title: " ?!  " }), { now: NOW }).errors.title, COPY.errTitle);
  assert.equal(validateProposalForm(form({ title: "a".repeat(121) }), { now: NOW }).errors.title, COPY.errTitleLong);
  assert.equal(validateProposalForm(form({ desiredCapacity: "501" }), { now: NOW }).errors.desiredCapacity, COPY.errCapacity);
  assert.equal(validateProposalForm(form({ desiredSessions: "0" }), { now: NOW }).errors.desiredSessions, COPY.errSessions);
  assert.equal(validateProposalForm(form({ durationMinutes: "10" }), { now: NOW }).errors.durationMinutes, COPY.errDuration);
  assert.equal(validateProposalForm(form({ firstSessionAt: vnInput(NOW - HOUR) }), { now: NOW }).errors.firstSessionAt, COPY.errFirst);
  assert.equal(validateProposalForm(form({ firstSessionAt: vnInput(NOW + 367 * DAY) }), { now: NOW }).errors.firstSessionAt, COPY.errFirst);
  assert.equal(validateProposalForm(form({ note: "x".repeat(301) }), { now: NOW }).errors.note, COPY.errNote);
  // Invisible characters are cleaned the same way as on the server before the length check.
  const ok = validateProposalForm(form({ title: "  Thở\u200B chậm  ", desiredCapacity: "12", firstSessionAt: vnInput(NOW + 2 * DAY), durationMinutes: "60",
    desiredSessions: "8", note: " muốn mở trước Tết " }), { now: NOW });
  assert.deepEqual(ok.errors, {});
  assert.equal(ok.value.title, "Thở chậm");
  assert.equal(ok.value.note, "muốn mở trước Tết");
  assert.match(ok.value.plannedFirstSessionAt, /\+07:00$/);
  // PT: the wished capacity is not sent (the server allows only null or 1).
  assert.equal(validateProposalForm(form({ kind: "pt_1_1", desiredCapacity: "9" }), { now: NOW }).value.desiredCapacity, null);
  // Edit: a stored planned time that has passed may stay.
  const past = iso(NOW - DAY);
  assert.equal(validateProposalForm(form({ firstSessionAt: proposalFormFrom(proposal({ planned_first_session_at: past }), []).firstSessionAt }),
    { now: NOW, keepPlanned: past }).value.plannedFirstSessionAt, past);
});

test("save bodies: new carries a key and revision 0; edit carries id and revision; note absent keeps, '' removes", () => {
  const v = validateProposalForm(form({ note: "ghi chú" }), { now: NOW }).value;
  const created = proposalSaveBody(v, null, "lc2-proposal-abc12345");
  assert.equal(created.action, "live_proposal_save");
  assert.equal(created.idempotencyKey, "lc2-proposal-abc12345");
  assert.equal(created.expectedRevision, 0);
  assert.equal(created.note, "ghi chú");
  assert.equal("proposalId" in created, false);
  const keep = proposalSaveBody({ ...v, note: "" }, { id: PID, revision: 3 }, "ignored");
  assert.equal(keep.proposalId, PID);
  assert.equal(keep.expectedRevision, 3);
  assert.equal("note" in keep, false);
  assert.equal("idempotencyKey" in keep, false);
  assert.equal(proposalSaveBody({ ...v, note: "", removeNote: true }, { id: PID, revision: 3 }, "x").note, "");
  // R2 M2: "Xóa ghi chú đã gửi" wins over text typed before the box was ticked ("abc" then tick → note '').
  const typedThenRemoved = validateProposalForm(form({ note: "abc", removeNote: true }), { now: NOW });
  assert.equal(typedThenRemoved.value.note, "");
  assert.equal(proposalSaveBody(typedThenRemoved.value, { id: PID, revision: 3 }, "x").note, "");
  assert.equal(proposalSaveBody({ ...v, note: "abc", removeNote: true }, { id: PID, revision: 3 }, "x").note, "");
  // A note too long for the server does not block removing it.
  assert.deepEqual(validateProposalForm(form({ note: "x".repeat(301), removeNote: true }), { now: NOW }).errors, {});
  assert.deepEqual(withdrawBody({ id: PID, revision: 2 }), { action: "live_proposal_withdraw", proposalId: PID, expectedRevision: 2 });
  assert.match(proposalKey(), /^lc2-proposal-[A-Za-z0-9_-]{8,87}$/);
  assert.equal(proposalKey("a-b c"), "lc2-proposal-a-bc");
});

test("open and decline bodies follow the Edge reader", () => {
  assert.deepEqual(openFormFrom(ownerProposal()), { maxLearners: "12", paidSessions: "", autoMaxDays: "120" });
  assert.deepEqual(openFormFrom(ownerProposal({ kind: "pt_1_1", desired_capacity: null })), { maxLearners: "", paidSessions: "8", autoMaxDays: "120" });
  assert.equal(validateOpenForm("pt_1_1", { maxLearners: "", paidSessions: "", autoMaxDays: "120" }).errors.paidSessions, COPY.errPaidSessions);
  assert.equal(validateOpenForm("pt_1_1", { maxLearners: "", paidSessions: "20", autoMaxDays: "120" }).errors.autoMaxDays, LIVE_COPY.autoTooShort);
  assert.equal(validateOpenForm("group", { maxLearners: "0", paidSessions: "", autoMaxDays: "120" }).errors.maxLearners, COPY.errMaxLearners);
  assert.equal(validateOpenForm("group", { maxLearners: "", paidSessions: "", autoMaxDays: "3" }).errors.autoMaxDays, COPY.errAutoMaxDays);
  const g = validateOpenForm("group", { maxLearners: "", paidSessions: "", autoMaxDays: "90" });
  assert.deepEqual(openBody({ id: PID, revision: 1 }, g.body), { action: "live_proposal_decide", proposalId: PID, decision: "open", maxLearners: null,
    paidSessions: null, autoMaxDays: 90, expectedRevision: 1 });
  assert.deepEqual(declineBody({ id: PID, revision: 1 }, "capacity"), { action: "live_proposal_decide", proposalId: PID, decision: "decline",
    reasonCode: "capacity", expectedRevision: 1 });
  assert.deepEqual(settingsBody({ live_enabled: true, teacher_proposals_enabled: false, revision: 7 }),
    { action: "live_proposals_settings_set", enabled: true, expectedRevision: 7 });
});

test("every Edge error name has calm copy; off, forbidden and reload are flagged", () => {
  const all = [...LIVE_PROPOSAL_ERRORS.conflict, ...LIVE_PROPOSAL_ERRORS.limit, ...LIVE_PROPOSAL_ERRORS.forbidden, ...LIVE_PROPOSAL_ERRORS.notFound,
    ...LIVE_PROPOSAL_ERRORS.invalid, "live_conflict", "live_limit_reached", "live_access_denied", "live_proposals_unavailable", "live_unavailable"];
  for (const role of ["teacher", "owner"]) for (const code of all) {
    const view = proposalErrorView(code, { online: true, role });
    assert.ok(view.message && !view.message.includes(code), `${role} ${code}`);
    // Fails when a code falls through to the generic fallback (R2 L11): every listed code needs its own entry.
    assert.equal(view.known, true, `${role} ${code} has no copy of its own`);
  }
  assert.equal(proposalErrorView("weird_code", { online: true, role: "teacher" }).known, false);
  const t = (code, extra = {}) => proposalErrorView(code, { online: true, role: "teacher", ...extra });
  assert.equal(t("teacher_proposals_disabled").message, COPY.teacherOff);
  assert.equal(t("live_proposals_unavailable").off, true);
  assert.equal(t("live_unavailable", { read: true }).off, false);
  assert.equal(t("proposal_closed").message, COPY.closed);
  assert.equal(t("proposal_closed").reload, true);
  assert.equal(t("idempotency_key_reused").regenerateKey, true);
  assert.equal(t("idempotency_key_reused").reload, true);
  assert.equal(t("idempotency_key_reused").message, COPY.keyReused);
  assert.doesNotMatch(COPY.keyReused, /mở lại hộp thoại/);
  // R2 L6: a 429 on an edit is the 24-hour limit only, never the 10-pending line.
  assert.equal(t("proposal_limit_reached", { edit: true, pendingFull: true }).message, COPY.dailyFullEdit);
  assert.equal(t("proposal_limit_reached", { pendingFull: true }).message, COPY.pendingFull);
  assert.equal(t("proposal_limit_reached").message, COPY.dailyFull);
  assert.equal(t("course_not_reviewed").message, COPY.courseInvalid);
  assert.equal(t("teacher_required").forbidden, true);
  assert.equal(proposalErrorView("owner_required", { online: true, role: "owner" }).message, LIVE_COPY.ownerTabForbidden);
  assert.equal(proposalErrorView("network", { online: false, role: "teacher" }).message, LIVE_COPY.offline);
  assert.equal(proposalErrorView("weird_code", { online: true, role: "owner" }).message, LIVE_COPY.saveFailed);
});

test("success lines: the kind of write decides before replayed (R2 L4)", () => {
  assert.equal(proposalOkText("create", false), COPY.sent);
  assert.equal(proposalOkText("create", true), COPY.sentAgain);
  assert.equal(proposalOkText("edit", false), COPY.saved);
  assert.equal(proposalOkText("edit", true), COPY.editUnchanged);
  assert.notEqual(proposalOkText("edit", true), COPY.sentAgain);
  assert.equal(proposalOkText("withdraw", true), COPY.withdrawn);
});

test("staff components: no raw ids or emails rendered, every NHÁP string is marked, iOS 15 bans absent", () => {
  const files = ["src/staff/liveProposalsStaff.ts", "src/staff/LiveProposalsTeacherPanel.tsx", "src/staff/LiveProposalsOwnerPanel.tsx",
    "src/staff/LiveProposalsSwitch.tsx"].map(f => [f, readFileSync(new URL(`../${f}`, import.meta.url), "utf8")]);
  const code = src => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");
  for (const [name, src] of files) {
    assert.doesNotMatch(code(src), /\.at\(|structuredClone|findLast|toSorted|AbortSignal\.timeout|randomUUID/, name);
    assert.doesNotMatch(src, /\{[a-z.]*(teacher_id|cohort_id|email)\}/, `${name} renders an id or email`);
  }
  const css = readFileSync(new URL("../src/staff/owner-live-proposals.css", import.meta.url), "utf8");
  assert.doesNotMatch(code(css), /:has\(|@container|@layer|color-mix|[0-9](dvh|svh|lvh)/);
  // Every draft line in COPY after the "NHÁP" header carries the marker.
  const helper = files[0][1];
  const drafts = helper.slice(helper.indexOf("// NHÁP (not on the board"), helper.indexOf("} as const;"));
  for (const line of drafts.split("\n").filter(l => /^\s+[a-zA-Z]+: "/.test(l))) assert.match(line, /\/\/ NHÁP$/, line);
  // R2 M3: the designer's notes never reach the screen (question numbers, audit names, phase names, "second layer").
  const designerNotes = /\(Q\d\)|câu hỏi Q\d|\bLC0\b|Nhật ký:|live\.cohort|lớp thứ hai|thêm ô bắt buộc/;
  for (const v of Object.values(COPY)) assert.doesNotMatch(v, designerNotes, v);
  for (const [name, src] of files.slice(1)) assert.doesNotMatch(code(src), designerNotes, name);
  // R2 L7: a course without a title is never shown by its slug.
  assert.doesNotMatch(files[1][1], /c\.title \|\| c\.item_id/);
});

test("a write answer with no code and no data is a lost connection, never a success", () => {
  assert.equal(writeAnswerCode({ data: null, code: "" }), "network");
  assert.equal(writeAnswerCode({ data: { proposal: {} }, code: "" }), "");
  assert.equal(writeAnswerCode({ data: null, code: "stale_revision" }), "stale_revision");
  for (const file of ["LiveProposalsTeacherPanel.tsx", "LiveProposalsOwnerPanel.tsx", "LiveProposalsSwitch.tsx"]) {
    const src = readFileSync(new URL(`../src/staff/${file}`, import.meta.url), "utf8");
    assert.match(src, /code: writeAnswerCode\(answer\)/, file);
  }
});
