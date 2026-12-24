// E3 wave 2a: the pure learner-side helpers behind the early-access screen and the feedback form
// (src/earlyAccess/programView.ts, src/feedback/feedbackDraft.ts). Offline, no network, no storage.
import test from "node:test";
import assert from "node:assert/strict";
import {
  RECENT_CLOSED_DAYS, admissionNotices, applyContact, applyJoin, applyLeave, dayMonth, fillText, homeCardProgram, offeredStatus, programPhase,
  sameJoin, visiblePrograms,
} from "../src/earlyAccess/programView.ts";
import {
  EMPTY_FEEDBACK_DRAFT, feedbackDraftKey, feedbackFailureCopy, feedbackFingerprint, isEmptyDraft, parseFeedbackDraft, requestIdFor,
} from "../src/feedback/feedbackDraft.ts";
import { EARLY_ACCESS_TERMS, termsFor } from "../src/earlyAccess/terms.ts";
import { FEEDBACK_SUBMIT_ERRORS } from "../supabase/functions/_shared/feedbackContract.ts";

const NOW = Date.parse("2026-12-08T03:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const iso = ms => new Date(ms).toISOString();

function program(overrides = {}) {
  return {
    id: "11111111-1111-4111-8111-111111111111", key: "chut-1", title: "Chút trợ lý", featureKey: "chut_assistant", state: "open",
    opensAt: iso(NOW - DAY), closesAt: iso(NOW + 30 * DAY), capacity: 20, seatsLeft: 3, consentTextVersion: "dts-1",
    membership: null, blocked: false, ...overrides,
  };
}
function member(overrides = {}) {
  return {
    status: "active", joinedAt: iso(NOW - DAY), admittedAt: iso(NOW - DAY), endedAt: null, allowContact: false,
    consentVersion: "dts-1", waitlistPosition: null, ...overrides,
  };
}
const status = (...programs) => ({ emailConfirmed: true, programs });

test("programPhase covers every learner state", () => {
  assert.equal(programPhase(program()), "open_seats");
  assert.equal(programPhase(program({ seatsLeft: 0 })), "open_full");
  assert.equal(programPhase(program({ membership: member() })), "active");
  assert.equal(programPhase(program({ membership: member({ status: "waitlist", waitlistPosition: 2 }) })), "waitlist");
  assert.equal(programPhase(program({ membership: member({ status: "withdrawn" }) })), "withdrawn");
  assert.equal(programPhase(program({ membership: member({ status: "removed" }) })), "removed");
  assert.equal(programPhase(program({ blocked: true })), "blocked");
  assert.equal(programPhase(program({ state: "upcoming" })), null);
  assert.equal(programPhase(program({ state: "closed" })), "closed");
  // Board E0b screen 8: a learner still in the programme (seat or waitlist) gets the thank-you text when it closes.
  assert.equal(programPhase(program({ state: "ended", membership: member({ status: "waitlist" }) })), "closed_member");
  assert.equal(programPhase(program({ state: "closed", membership: member({ status: "waitlist", admittedAt: null, waitlistPosition: 2 }) })), "closed_member");
  assert.equal(programPhase(program({ state: "ended", membership: member() })), "closed_member");
});

test("visiblePrograms orders live memberships first and hides old closed programmes", () => {
  const open = program({ id: "a" });
  const mine = program({ id: "b", membership: member() });
  const recent = program({ id: "c", state: "closed", closesAt: iso(NOW - 5 * DAY) });
  const old = program({ id: "d", state: "closed", closesAt: iso(NOW - (RECENT_CLOSED_DAYS + 1) * DAY) });
  const upcoming = program({ id: "e", state: "upcoming" });
  const list = visiblePrograms(status(recent, open, old, upcoming, mine), NOW);
  assert.deepEqual(list.map(entry => entry.program.id), ["b", "a", "c"]);
});

test("homeCardProgram invites only a confirmed, unblocked learner without a membership", () => {
  assert.equal(homeCardProgram(status(program()))?.key, "chut-1");
  assert.equal(homeCardProgram({ emailConfirmed: false, programs: [program()] }), null);
  assert.equal(homeCardProgram(status(program({ blocked: true }))), null);
  assert.equal(homeCardProgram(status(program({ membership: member() }))), null);
  assert.equal(homeCardProgram(status(program({ state: "upcoming" }))), null);
});

test("offeredStatus: with AI off only people already in the AI programme keep it; other programmes and AI on are untouched", () => {
  const all = status(
    program({ id: "open" }),
    program({ id: "seat", membership: member() }),
    program({ id: "queue", membership: member({ status: "waitlist", waitlistPosition: 2 }) }),
    program({ id: "left", membership: member({ status: "withdrawn" }) }),
    program({ id: "out", membership: member({ status: "removed" }), blocked: true }),
    program({ id: "other", featureKey: "another_feature" }),
  );
  assert.deepEqual(offeredStatus(all, false).programs.map(item => item.id), ["seat", "queue", "other"]);
  assert.equal(offeredStatus(all, false).emailConfirmed, true);
  assert.equal(offeredStatus(all, true), all);
  assert.equal(homeCardProgram(offeredStatus(status(program()), false)), null);
});

test("admissionNotices shows an admission from the waitlist once", () => {
  const admitted = program({ membership: member({ joinedAt: iso(NOW - 3 * DAY), admittedAt: iso(NOW - DAY) }) });
  const direct = program({ id: "x", membership: member({ joinedAt: iso(NOW - DAY), admittedAt: iso(NOW - DAY + 500) }) });
  const notices = admissionNotices(status(admitted, direct), []);
  assert.equal(notices.length, 1);
  assert.equal(notices[0].key, `${admitted.id}:${admitted.membership.admittedAt}`);
  assert.deepEqual(admissionNotices(status(admitted), [notices[0].key]), []);
  assert.deepEqual(admissionNotices(status({ ...admitted, state: "closed" }), []), []);
});

test("fillText and dayMonth", () => {
  assert.equal(fillText("Còn {n} chỗ, {missing}", { n: 3 }), "Còn 3 chỗ, {missing}");
  assert.equal(dayMonth("2026-12-07T18:30:00Z"), "8/12");
  assert.equal(dayMonth(null), "");
  assert.equal(dayMonth("not a date"), "");
});

test("sameJoin keeps the request id only for the same request", () => {
  const pending = { action: "join", programId: "p", consentVersion: "dts-1", allowContact: false, requestId: "r" };
  assert.equal(sameJoin(pending, "p", "dts-1", false), true);
  assert.equal(sameJoin(pending, "p", "dts-1", true), false);
  assert.equal(sameJoin(pending, "q", "dts-1", false), false);
  assert.equal(sameJoin(null, "p", "dts-1", false), false);
});

test("applyJoin never builds a membership from the request: a new or repeated join asks for a re-read", () => {
  const base = status(program({ seatsLeft: 3 }));
  const request = { action: "join", programId: base.programs[0].id, consentVersion: "dts-1", allowContact: true, requestId: "r" };
  // No local membership yet: the switch and consent version must come from the server, so the screen re-reads.
  assert.equal(applyJoin(base, request, { result: "active", repeat: false, programId: request.programId, waitlistPosition: null, seatsLeft: 2 }), null);
  assert.equal(applyJoin(base, request, { result: "waitlist", repeat: false, programId: request.programId, waitlistPosition: 4, seatsLeft: 0 }), null);
  // A repeat answers with the stored membership, which may differ from this request (allowContact false on the server).
  const stored = status(program({ seatsLeft: 2, membership: member({ allowContact: false }) }));
  assert.equal(applyJoin(stored, request, { result: "active", repeat: true, programId: request.programId, waitlistPosition: null, seatsLeft: 2 }), null);
  assert.equal(applyJoin(stored, request, { result: "waitlist", repeat: true, programId: request.programId, waitlistPosition: 1, seatsLeft: 0 }), null);
  assert.equal(applyJoin(base, request, { result: "withdrawn", repeat: true, programId: request.programId, waitlistPosition: null, seatsLeft: null }), null);
  assert.equal(applyJoin(base, request, { result: "active", repeat: false, programId: "other", waitlistPosition: null, seatsLeft: 1 }), null);
  // A fresh answer that matches the membership already shown only refreshes the counts, never the member's fields.
  const shown = applyJoin(stored, request, { result: "active", repeat: false, programId: request.programId, waitlistPosition: null, seatsLeft: 1 });
  assert.equal(shown.programs[0].seatsLeft, 1);
  assert.equal(shown.programs[0].membership.allowContact, false);
  const waitingBase = status(program({ seatsLeft: 0, membership: member({ status: "waitlist", admittedAt: null, waitlistPosition: 5, allowContact: false }) }));
  const waiting = applyJoin(waitingBase, request, { result: "waitlist", repeat: false, programId: request.programId, waitlistPosition: 4, seatsLeft: 0 });
  assert.equal(waiting.programs[0].membership.waitlistPosition, 4);
  assert.equal(waiting.programs[0].membership.allowContact, false);
  // A different status than the one shown is a re-read too.
  assert.equal(applyJoin(waitingBase, request, { result: "active", repeat: false, programId: request.programId, waitlistPosition: null, seatsLeft: 0 }), null);
  const blocked = applyJoin(base, request, { result: "blocked", repeat: false, programId: request.programId, waitlistPosition: null, seatsLeft: null });
  assert.equal(blocked.programs[0].blocked, true);
  // The input status is not mutated.
  assert.equal(base.programs[0].membership, null);
  assert.equal(stored.programs[0].seatsLeft, 2);
});

test("applyLeave ends the membership without guessing seats; applyContact updates the switch", () => {
  const base = status(program({ seatsLeft: 0, membership: member() }));
  const id = base.programs[0].id;
  const left = applyLeave(base, id, { result: "withdrawn", repeat: false, programId: id }, iso(NOW));
  assert.equal(left.programs[0].membership.status, "withdrawn");
  assert.equal(left.programs[0].membership.endedAt, iso(NOW));
  assert.equal(left.programs[0].seatsLeft, 0);
  assert.equal(applyLeave(base, id, { result: "none", repeat: false, programId: id }, iso(NOW)), null);
  const contact = applyContact(base, { result: "updated", programId: id, allowContact: true });
  assert.equal(contact.programs[0].membership.allowContact, true);
});

test("the bundled dts-1 terms exist and unknown versions are not invented", () => {
  assert.ok(EARLY_ACCESS_TERMS["dts-1"]);
  assert.equal(termsFor("dts-1"), EARLY_ACCESS_TERMS["dts-1"]);
  assert.equal(termsFor("dts-99"), null);
});

test("feedback drafts parse safely and are kept per account", () => {
  assert.equal(feedbackDraftKey(null), "mcy.feedback.draft.v1:guest");
  assert.equal(feedbackDraftKey("u1"), "mcy.feedback.draft.v1:u1");
  assert.deepEqual(parseFeedbackDraft(null), EMPTY_FEEDBACK_DRAFT);
  assert.deepEqual(parseFeedbackDraft("{broken"), EMPTY_FEEDBACK_DRAFT);
  const parsed = parseFeedbackDraft(JSON.stringify({ kind: "spam", body: "Xin chào", includeContext: false, allowContact: "yes", requestId: 5 }));
  assert.equal(parsed.kind, null);
  assert.equal(parsed.body, "Xin chào");
  assert.equal(parsed.includeContext, false);
  assert.equal(parsed.allowContact, false);
  assert.equal(parsed.requestId, null);
  assert.equal(EMPTY_FEEDBACK_DRAFT.includeContext, true, "context switch is on by default");
  assert.equal(isEmptyDraft(EMPTY_FEEDBACK_DRAFT), true);
  assert.equal(isEmptyDraft({ ...EMPTY_FEEDBACK_DRAFT, body: "a" }), false);
});

test("a retry of the same text reuses the request id; a changed text gets a new one", () => {
  const input = { kind: "bug", body: " Video dừng ", includeContext: true, allowContact: false, context: { screen: "profile", appVersion: "web", locale: "vi-VN" } };
  const fp = feedbackFingerprint(input);
  assert.equal(fp, feedbackFingerprint({ ...input, body: "Video dừng" }));
  assert.notEqual(fp, feedbackFingerprint({ ...input, body: "Video dừng hẳn" }));
  assert.notEqual(fp, feedbackFingerprint({ ...input, includeContext: false }));
  const draft = { ...EMPTY_FEEDBACK_DRAFT, requestId: "kept", requestFingerprint: fp };
  assert.equal(requestIdFor(draft, fp, () => "new"), "kept");
  assert.equal(requestIdFor(draft, "other", () => "new"), "new");
});

test("every failed feedback answer maps to safe copy; 429 is calm and not marked as an error", () => {
  const copy = { failed: "FAILED", uncertain: "UNCERTAIN", length: "LENGTH", rateLimited: "LIMIT" };
  const fail = (error, retryable = false) => feedbackFailureCopy({ ok: false, error, retryable }, copy);
  assert.deepEqual(fail("feedback_rate_limited"), { tone: "limit", text: "LIMIT" });
  assert.equal(fail("feedback_body_too_long").text, "LENGTH");
  assert.equal(fail("feedback_body_empty").text, "LENGTH");
  // Board E0c screen 10: when the request may have landed, say so and reload with the same request id.
  assert.deepEqual(fail("network", true), { tone: "uncertain", text: "UNCERTAIN" });
  assert.deepEqual(fail("request_timeout", true), { tone: "uncertain", text: "UNCERTAIN" });
  assert.deepEqual(fail("unavailable", true), { tone: "uncertain", text: "UNCERTAIN" });
  assert.deepEqual(fail("unavailable", false), { tone: "error", text: "FAILED" });
  for (const error of [...FEEDBACK_SUBMIT_ERRORS, "network"]) {
    const notice = fail(error);
    assert.equal(notice.tone, error === "feedback_rate_limited" ? "limit" : "error");
    assert.equal(typeof notice.text, "string");
    assert.ok(notice.text.length > 0, `${error} has copy`);
    assert.ok(!/\b(sql|stack|undefined|null|exception)\b/i.test(notice.text), `${error} copy leaks no internals`);
  }
});
