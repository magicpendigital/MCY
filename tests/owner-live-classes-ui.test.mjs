// LC0 staff UI: pure helpers of the Owner tab "Lớp trực tuyến" and the teacher section "Đợt học của tôi" (src/staff/liveClassesStaff.ts).
// Offline; no network, no React. Fictional ids only. Runs in the `unit` suite (scripts/run-suite.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  LIVE_REASON_CODES, meetingUrlOk, within24h, teacherCanChange, canMarkHeld, cohortIn, rowExpiring, readStaffRead, readActiveTeachers,
  readCourseOptions, readEntitlements, validateCohortForm, cohortSaveBody, validateGrant, validateUpdate, revokeBody, validateSessionForm,
  liveErrorView, COPY, grantKey, isAccountId, accountCode, auditLine, auditFor, entitlementStatus, expiringNowIfCap, sessionTime, sessionReasonText,
} from "../src/staff/liveClassesStaff.ts";
import { liveFailure, liveReasonCodes } from "../supabase/functions/_shared/liveClasses.ts";

const NOW = Date.parse("2026-12-10T03:00:00Z"); // 10:00 in Vietnam
const HOUR = 3600000;
const iso = ms => new Date(ms).toISOString();
const vnInput = ms => new Date(ms + 7 * HOUR).toISOString().slice(0, 16); // datetime-local value in Vietnam time
const LEARNER = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const TEACHER = "33333333-3333-4333-8333-333333333333";

const session = (over = {}) => ({ id: "s1", cohort_id: "c1", seq: 1, starts_at: iso(NOW + 48 * HOUR), duration_minutes: 60, status: "scheduled",
  has_link: false, status_reason: null, revision: 2, ...over });
const cohort = (over = {}) => ({ id: "c1", kind: "group", title: "Đợt thử", teacher_id: TEACHER, teacher_name: "Cô Mai", max_learners: null,
  course_item_id: null, paid_sessions: null, auto_max_days: 120, status: "open", revision: 3, created_at: iso(NOW), sessions: [session()],
  enrolled_count: 0, hidden_count: 0, roster: [], ...over });

test("the reason codes are the Edge list, in the same order", () => {
  assert.deepEqual([...LIVE_REASON_CODES], [...liveReasonCodes]);
});

test("meetingUrlOk mirrors private.mcy_live_meeting_url_ok", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261203141401_entitlements_and_cohorts.sql", import.meta.url), "utf8");
  // The rules this mirror copies are still the ones in the migration.
  for (const piece of ["between 11 and 500", "'^https://[!-~]+$'", "'^https://([^/?#]*)'", "'^[^:]+(:[0-9]{1,5})?$'", "between 1 and 65535",
    "'^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])?$'", "v_host = 'localhost' or v_host like '%.localhost'"]) {
    assert.ok(sql.includes(piece), `migration still has ${piece}`);
  }
  for (const ok of ["https://meet.google.com/abc-defg-hij", "https://us02web.zoom.us/j/123?pwd=x", "https://example.vn:8443/room", "https://A.Example.COM/x"]) {
    assert.equal(meetingUrlOk(ok), true, ok);
  }
  for (const bad of ["http://meet.google.com/abc", "https://ab","https://meet google.com/x", "https://user:pw@meet.google.com/x",
    "https://localhost/x", "https://room.localhost/x", "https://10.0.0.1/xxxx", "https://example.com:0/x", "https://example.com:70000/x",
    "https://example/xyzabc", "https://-bad.example.com/x", "https://example.com/đường", "javascript:alert(1)", "https://" + "a".repeat(495) + ".com"]) {
    assert.equal(meetingUrlOk(bad), false, bad);
  }
});

test("24-hour rule: teacher blocked under 24 hours, mark-held only after the start", () => {
  assert.equal(within24h(iso(NOW + 23 * HOUR), NOW), true);
  assert.equal(within24h(iso(NOW + 24 * HOUR), NOW), false);
  assert.equal(teacherCanChange(session({ starts_at: iso(NOW + 25 * HOUR) }), NOW), true);
  assert.equal(teacherCanChange(session({ starts_at: iso(NOW + 2 * HOUR) }), NOW), false);
  assert.equal(teacherCanChange(session({ status: "held" }), NOW), false);
  assert.equal(canMarkHeld(session({ starts_at: iso(NOW - HOUR) }), NOW), true);
  assert.equal(canMarkHeld(session(), NOW), false);
});

test("session form: teacher add under 24h is refused with the notice copy; the Owner may, and the payload keys are exact", () => {
  const input = { startsAt: vnInput(NOW + 3 * HOUR), duration: "60", meetingUrl: "", removeLink: false, reason: "" };
  const teacher = validateSessionForm(input, { mode: "add", role: "teacher", now: NOW, session: null });
  assert.equal(teacher.payload, null);
  assert.equal(teacher.errors.startsAt, COPY.notice24);
  const owner = validateSessionForm(input, { mode: "add", role: "owner", now: NOW, session: null });
  assert.deepEqual(Object.keys(owner.payload).sort(), ["action", "durationMinutes", "expectedRevision", "startsAt"]);
  assert.equal(owner.payload.expectedRevision, 0);
  const far = validateSessionForm({ ...input, startsAt: vnInput(NOW + 30 * HOUR), meetingUrl: "https://meet.google.com/abc-defg-hij" },
    { mode: "add", role: "teacher", now: NOW, session: null });
  assert.equal(far.payload.meetingUrl, "https://meet.google.com/abc-defg-hij");
  const badUrl = validateSessionForm({ ...input, startsAt: vnInput(NOW + 30 * HOUR), meetingUrl: "http://zoom.us/j/1" },
    { mode: "add", role: "teacher", now: NOW, session: null });
  assert.equal(badUrl.errors.meetingUrl, COPY.meetingUrl);
  const past = validateSessionForm({ ...input, startsAt: vnInput(NOW - HOUR) }, { mode: "add", role: "owner", now: NOW, session: null });
  assert.equal(past.errors.startsAt, COPY.invalidTime);
});

test("session form: a move needs a new time and a reason; a teacher cannot move a session that starts within 24 hours", () => {
  const s = session();
  const same = validateSessionForm({ startsAt: vnInput(Date.parse(s.starts_at)), duration: "60", meetingUrl: "", removeLink: false, reason: "x" },
    { mode: "move", role: "teacher", now: NOW, session: s });
  assert.equal(same.payload, null);
  const noReason = validateSessionForm({ startsAt: vnInput(NOW + 72 * HOUR), duration: "60", meetingUrl: "", removeLink: false, reason: " " },
    { mode: "move", role: "teacher", now: NOW, session: s });
  assert.equal(noReason.errors.reason, COPY.reasonRequired);
  const ok = validateSessionForm({ startsAt: vnInput(NOW + 72 * HOUR), duration: "90", meetingUrl: "", removeLink: false, reason: "Giảng viên bận" },
    { mode: "move", role: "teacher", now: NOW, session: s });
  assert.equal(ok.moved, true);
  assert.deepEqual(Object.keys(ok.payload).sort(), ["action", "durationMinutes", "expectedRevision", "reason", "sessionId", "startsAt"]);
  assert.equal(ok.payload.expectedRevision, 2);
  const soon = session({ starts_at: iso(NOW + 5 * HOUR) });
  const late = { startsAt: vnInput(NOW + 72 * HOUR), duration: "60", meetingUrl: "", removeLink: false, reason: "Sự cố kỹ thuật" };
  assert.equal(validateSessionForm(late, { mode: "move", role: "teacher", now: NOW, session: soon }).errors.startsAt, COPY.notice24);
  assert.ok(validateSessionForm(late, { mode: "move", role: "owner", now: NOW, session: soon }).payload, "the Owner is exempt (the server records late_notice)");
});

test("session form: link mode keeps the time, sends only the link or an empty string to remove it", () => {
  const s = session({ has_link: true, starts_at: iso(NOW + 2 * HOUR) });
  const set = validateSessionForm({ startsAt: "", duration: "", meetingUrl: "https://meet.google.com/abc-defg-hij", removeLink: false, reason: "" },
    { mode: "link", role: "teacher", now: NOW, session: s });
  assert.equal(set.moved, false);
  assert.equal(set.payload.startsAt, s.starts_at);
  assert.equal(set.payload.meetingUrl, "https://meet.google.com/abc-defg-hij");
  assert.equal("reason" in set.payload, false);
  const remove = validateSessionForm({ startsAt: "", duration: "", meetingUrl: "", removeLink: true, reason: "" }, { mode: "link", role: "owner", now: NOW, session: s });
  assert.equal(remove.payload.meetingUrl, "");
  const empty = validateSessionForm({ startsAt: "", duration: "", meetingUrl: "", removeLink: false, reason: "" }, { mode: "link", role: "owner", now: NOW, session: s });
  assert.equal(empty.payload, null);
  assert.equal(sessionReasonText("busy", ""), "Giảng viên bận");
  assert.equal(sessionReasonText("other", "  mưa lớn "), "mưa lớn");
  assert.equal(sessionReasonText("", "x"), "");
});

test("cohort form: the teacher is required, PT forces one learner, the cap cannot go under the enrolled count", () => {
  const base = { kind: "group", title: " Đợt 1 ", teacherId: "", maxLearners: "", courseItemId: "", paidSessions: "", autoMaxDays: "120", status: "open" };
  assert.equal(validateCohortForm(base, 0).errors.teacherId, "Hãy chọn giảng viên giảng dạy.");
  const group = validateCohortForm({ ...base, teacherId: TEACHER }, 0);
  assert.deepEqual(cohortSaveBody(group.value, null), { action: "live_cohort_save", kind: "group", title: "Đợt 1", teacherId: TEACHER, autoMaxDays: 120,
    status: "open", expectedRevision: 0 });
  assert.equal(validateCohortForm({ ...base, teacherId: TEACHER, maxLearners: "3" }, 5).errors.maxLearners,
    "Sĩ số tối đa không thể thấp hơn số học viên đã ghi danh (5).");
  const pt = validateCohortForm({ ...base, kind: "pt_1_1", teacherId: TEACHER, maxLearners: "9", paidSessions: "10", courseItemId: "course-1" }, 0);
  const body = cohortSaveBody(pt.value, { id: "c9", revision: 4 });
  assert.deepEqual(Object.keys(body).sort(), ["action", "autoMaxDays", "cohortId", "courseItemId", "expectedRevision", "kind", "paidSessions", "status", "teacherId", "title"]);
  assert.equal(body.expectedRevision, 4);
  assert.equal("maxLearners" in body, false, "PT never sends a cap; the server fixes it at 1");
  assert.equal(validateCohortForm({ ...base, kind: "pt_1_1", teacherId: TEACHER, paidSessions: "20", autoMaxDays: "100" }, 0).errors.autoMaxDays, COPY.autoTooShort);
  // Only keys the Edge accepts for live_cohort_save.
  const edge = ["cohortId", "kind", "title", "teacherId", "maxLearners", "courseItemId", "paidSessions", "autoMaxDays", "status", "expectedRevision"];
  for (const k of Object.keys(body)) if (k !== "action") assert.ok(edge.includes(k), k);
});

test("grant, update and revoke bodies: exact keys, no amount, one idempotency key per dialog", () => {
  const key = grantKey("8a7b-ZZ!!");
  assert.equal(key, "lc0-grant-8a7b-ZZ");
  assert.notEqual(grantKey(), grantKey());
  const input = { account: ` ${LEARNER.toUpperCase()} `, source: "transfer", from: "", mode: "auto", until: "", note: "", confirmed: true };
  const g = validateGrant(input, { cohortId: "c1", key, now: NOW });
  assert.deepEqual(g.body, { action: "live_entitlement_grant", userId: LEARNER, subjectKind: "cohort", subjectRef: "c1", source: "manual_transfer",
    validUntilMode: "auto", reasonCode: "bank_transfer", idempotencyKey: key });
  assert.equal(validateGrant({ ...input, confirmed: false }, { cohortId: "c1", key, now: NOW }).body, null);
  assert.ok(validateGrant({ ...input, account: "chi@example.com" }, { cohortId: "c1", key, now: NOW }).errors.account);
  assert.equal(validateGrant({ ...input, mode: "date", until: vnInput(NOW - HOUR) }, { cohortId: "c1", key, now: NOW }).errors.until, COPY.invalidPeriod);
  const dated = validateGrant({ ...input, source: "gift", mode: "date", until: vnInput(NOW + 30 * 24 * HOUR), note: " ghi chú " }, { cohortId: "c1", key, now: NOW });
  assert.equal(dated.body.reasonCode, "gift");
  assert.equal(dated.body.source, "owner_grant");
  assert.equal(dated.body.note, "ghi chú");
  for (const k of Object.keys(dated.body)) assert.ok(["action", "userId", "subjectKind", "subjectRef", "source", "validFrom", "validUntilMode", "validUntil",
    "reasonCode", "note", "idempotencyKey"].includes(k), k);
  const ent = { id: "e1", valid_from: iso(NOW - 24 * HOUR), revision: 7 };
  const u = validateUpdate({ mode: "date", until: vnInput(NOW + 10 * 24 * HOUR), reason: "extension", note: "" }, ent, NOW);
  assert.deepEqual(Object.keys(u.body).sort(), ["action", "entitlementId", "expectedRevision", "reasonCode", "validUntil", "validUntilMode"]);
  assert.deepEqual(revokeBody(ent, "refund", "  "), { action: "live_entitlement_revoke", entitlementId: "e1", reasonCode: "refund", expectedRevision: 7 });
  assert.equal(isAccountId(LEARNER), true);
  assert.equal(accountCode(LEARNER), "Tài khoản …aaaaaa");
});

test("liveErrorView: every Edge code maps to calm copy, unknown codes never echo the server text", () => {
  const ctx = { online: true, role: "owner", scope: "entitlement" };
  const secret = "duplicate key value violates unique constraint mcy_entitlements_pkey";
  const unknown = liveErrorView(secret, ctx);
  assert.equal(unknown.message, COPY.saveFailed);
  assert.ok(!unknown.message.includes("constraint"));
  // Every business code the Edge can answer gets its own line (not the generic "not saved").
  const codes = ["stale_revision", "cohort_closed", "cohort_over_capacity", "session_overlap", "idempotency_key_reused", "entitlement_exists", "cohort_full",
    "entitlement_revoked", "too_many_sessions", "teacher_notice_24h", "session_closed", "session_not_started", "entitlement_limit_reached", "owner_required",
    "staff_required", "feature_disabled", "account_blocked", "actor_required", "cohort_not_found", "session_not_found", "entitlement_not_found",
    "learner_not_found", "course_not_found", "invalid_request", "pt_1_1_max_is_one", "teacher_not_active", "cohort_kind_fixed", "teacher_enrolled_in_cohort",
    "source_not_open", "invalid_period", "teacher_cannot_enroll_own_cohort", "schedule_required", "invalid_time", "reason_required", "paid_sessions_required",
    "auto_max_days_too_short", "live_conflict", "live_limit_reached", "live_access_denied", "live_classes_unavailable"];
  for (const code of codes) {
    const view = liveErrorView(code, ctx);
    assert.notEqual(view.message, COPY.saveFailed, code);
    assert.ok(!view.message.includes(code), `${code} is not echoed`);
  }
  // Codes the Edge emits through liveFailure are all named above (live_unavailable is the generic 503 → "not saved").
  for (const [code, message] of [["PT409", "x"], ["PT429", "x"], ["42501", "x"], ["22023", "x"], ["XX000", "x"]]) {
    const out = liveFailure({ code, message }).body.error;
    assert.ok(codes.includes(out) || out === "live_unavailable", out);
  }
  assert.equal(liveErrorView("teacher_notice_24h", { online: true, role: "teacher", scope: "session" }).message, COPY.notice24);
  assert.equal(liveErrorView("stale_revision", { online: true, role: "teacher", scope: "session" }).message, COPY.sessionStale);
  assert.equal(liveErrorView("stale_revision", ctx).reload, true);
  assert.equal(liveErrorView("idempotency_key_reused", ctx).regenerateKey, true);
  assert.equal(liveErrorView("owner_required", { online: true, role: "teacher" }).message, COPY.teacherForbidden);
  assert.equal(liveErrorView("feature_disabled", { online: true, role: "teacher", scope: "read" }).message, COPY.teacherOff);
  assert.equal(liveErrorView("network", { online: false, role: "owner" }).message, COPY.offline);
  assert.equal(liveErrorView("cohort_over_capacity", { online: true, role: "owner", scope: "cohort", enrolled: 4 }).message,
    "Sĩ số tối đa không thể thấp hơn số học viên đã ghi danh (4).");
});

test("readActiveTeachers keeps only active teachers and never an email", () => {
  const list = readActiveTeachers({ teachers: [
    { user_id: "t1", label: "Thầy Bình", email: "binh@example.com", verified: true, role_active: true, profile_active: true },
    { user_id: "t2", label: "Cô An", verified: true, role_active: true, profile_active: true },
    { user_id: "t3", label: "Ngừng", verified: true, role_active: false, profile_active: true },
    { user_id: "t4", label: "Chưa xác nhận", verified: false, role_active: true, profile_active: true },
    { user_id: "t5", label: "Hồ sơ tắt", verified: true, role_active: true, profile_active: false },
    { user_id: "t6", label: " ", verified: true, role_active: true, profile_active: true },
  ] });
  assert.deepEqual(list.map(t => t.label), ["Cô An", "Giảng viên", "Thầy Bình"]);
  for (const t of list) assert.deepEqual(Object.keys(t).sort(), ["label", "user_id"]);
  assert.equal(list.find(t => t.user_id === "t6").label, "Giảng viên");
  assert.equal(readActiveTeachers({ error: "x" }), null);
  assert.deepEqual(readCourseOptions({ items: [{ kind: "course_group", item_id: "k1", title: "Khóa A" }, { kind: "video", item_id: "v1" },
    { kind: "course_group", item_id: "k1", title: "dup" }] }), [{ item_id: "k1", title: "Khóa A" }]);
});

test("readers drop malformed rows; filters, statuses and audit lines", () => {
  const read = readStaffRead({ enabled: true, role: "owner", settings: { enabled: true, revision: 1 }, cohorts: [
    cohort({ roster: [{ entitlement_id: "e1", user_id: LEARNER, display_name: null, valid_from: iso(NOW - 200 * 24 * HOUR), valid_until: iso(NOW + 2 * 24 * HOUR),
      valid_until_mode: "auto", state: "active", revision: 1, teacher_sharing: false }] }),
    cohort({ id: "c2", status: "finished" }), { id: "broken" },
  ] });
  assert.equal(read.cohorts.length, 2);
  assert.equal(readStaffRead({ enabled: false, role: "teacher" }).cohorts.length, 0);
  assert.equal(readStaffRead(null), null);
  const [open, ended] = read.cohorts;
  assert.equal(cohortIn(open, "open", NOW), true);
  assert.equal(cohortIn(open, "expiring", NOW), true);
  assert.equal(cohortIn(ended, "ended", NOW), true);
  assert.equal(cohortIn(ended, "open", NOW), false);
  assert.equal(rowExpiring(iso(NOW + 8 * 24 * HOUR), "active", NOW), false);
  assert.equal(expiringNowIfCap(open.roster, 120, NOW), 1);
  assert.equal(expiringNowIfCap(open.roster, 300, NOW), 0);
  assert.equal(readEntitlements({ entitlements: [{ id: "x" }] }).length, 0);
  assert.equal(entitlementStatus({ state: "active", valid_until: iso(NOW + 2 * 24 * HOUR) }, NOW).label, "Sắp hết hạn");
  assert.equal(entitlementStatus({ state: "active", valid_until: null }, NOW).label, "Còn hạn");
  assert.equal(sessionTime("2027-01-21T12:30:00Z"), "Thứ Năm 21/01 · 19:30");
  const me = "22222222-2222-4222-8222-222222222222";
  const line = auditLine({ occurred_at: iso(NOW), actor_id: me, action: "live.session_reschedule", object_table: null, object_id: "s1",
    reason: "Chị Lan ốm", metadata: { seq: 1, late_notice: true } }, me);
  assert.ok(line.includes("Bạn · Dời buổi 1 · báo muộn"));
  assert.ok(!line.includes("Lan"), "free text never reaches the audit line");
  const teacherLine = auditLine({ occurred_at: iso(NOW), actor_id: TEACHER, action: "entitlement.revoke", object_table: null, object_id: "e1",
    reason: "refund", metadata: { by_role: "teacher" } }, me);
  assert.ok(teacherLine.includes("Giảng viên · Thu hồi ghi danh · lý do: hoàn tiền theo chính sách"));
  assert.ok(!teacherLine.includes(TEACHER));
  const events = [{ object_id: "c1", metadata: {} }, { object_id: "s1", metadata: {} }, { object_id: "e9", metadata: {} }, { object_id: "zz", metadata: { cohort_id: "c1" } },
    { object_id: "other", metadata: {} }];
  assert.equal(auditFor(events, cohort(), ["e9"]).length, 4);
});
