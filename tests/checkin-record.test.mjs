import assert from "node:assert/strict";
import test from "node:test";
import { BODY_REGIONS } from "../src/bodyRegions.ts";
import { alreadyRecordedToday, checkinKey, checkinSaveFailed, isNetworkFailure, lessonsStep } from "../src/app/checkinRecord.ts";
import { appendGuestEntry, parseGuestJournal, serializeGuestJournal } from "../src/app/guestJournal.ts";

// D1-1 (Owner approved 24/12/2026): "Xem bài học" saves a check-in once, before it opens Khám phá. Fictional data only.
const neck = { regionCode: "neck", state: "discomfort", level: 3, note: null };
const payload = (extra = {}) => ({ bodyStatus: "reported", energyLevel: null, observations: [neck], ...extra });
const step = extra => lessonsStep({ key: "k", savedKey: null, running: null, inFlightKey: null, signedIn: false, consent: false, guestJournal: true, ...extra });

test("nothing chosen, or the feeling part skipped, has no key", () => {
  assert.equal(checkinKey(null, payload({ bodyStatus: null, observations: [] })), null);
  assert.equal(checkinKey(null, payload({ bodyStatus: "skipped", observations: [] })), null);
  assert.notEqual(checkinKey(null, payload({ bodyStatus: "tired", observations: [] })), null);
});

test("the key changes with the owner and with every recorded choice, and with nothing else", () => {
  const key = checkinKey(null, payload());
  assert.equal(checkinKey(null, { ...payload(), idempotencyKey: "another", localDate: "2026-01-01" }), key);
  for (const other of [
    checkinKey("user-1", payload()),
    checkinKey(null, payload({ bodyStatus: "tired" })),
    checkinKey(null, payload({ energyLevel: 2 })),
    checkinKey(null, payload({ observations: [{ ...neck, level: 1 }] })),
    checkinKey(null, payload({ observations: [{ ...neck, note: "ghi chú" }] })),
    checkinKey(null, payload({ observations: [neck, { ...neck, regionCode: "left_shoulder" }] })),
  ]) assert.notEqual(other, key);
});

test("a guest saves on the device; a restoring sign-in writes nothing", () => {
  assert.equal(step({}), "save");
  assert.equal(step({ guestJournal: false }), "go");
});

test("an account is written to only with the saving consent", () => {
  assert.equal(step({ signedIn: true, consent: true, guestJournal: false }), "save");
  assert.equal(step({ signedIn: true, consent: false, guestJournal: false }), "go");
});

test("nothing to record, the same choices again, or a save already on its way is never a second record", () => {
  assert.equal(step({ key: null }), "go");
  assert.equal(step({ savedKey: "k" }), "go");
  assert.equal(step({ savedKey: "other" }), "save");
  assert.equal(step({ signedIn: true, consent: true, inFlightKey: "k" }), "go");
  assert.equal(step({ signedIn: true, consent: true, running: "record" }), "go");
  assert.equal(step({ signedIn: true, consent: true, running: "lessons" }), "wait");
});

test("Chỉ ghi lại counts an earlier save only while that record exists and is today's", () => {
  const entry = { id: "e1", date: "2026-12-24" };
  const guest = { signedIn: false, savedCheckin: { key: "k", entryId: "e1" }, guestJournal: [entry], remoteCheckins: [] };
  assert.equal(alreadyRecordedToday(guest, "k", "2026-12-24"), true);
  assert.equal(alreadyRecordedToday(guest, "other", "2026-12-24"), false);
  assert.equal(alreadyRecordedToday(guest, "k", "2026-12-25"), false);
  assert.equal(alreadyRecordedToday({ ...guest, guestJournal: [] }, "k", "2026-12-24"), false);
  assert.equal(alreadyRecordedToday({ ...guest, savedCheckin: null }, null, "2026-12-24"), false);
  assert.equal(alreadyRecordedToday({ ...guest, signedIn: true }, "k", "2026-12-24"), false);
  assert.equal(alreadyRecordedToday({ ...guest, signedIn: true, remoteCheckins: [entry] }, "k", "2026-12-24"), true);
});

test("the way on without saving appears only after an account save failed", () => {
  assert.equal(checkinSaveFailed({ signedIn: true, pendingCheckinPayload: payload(), backendStatus: "ready" }), true);
  assert.equal(checkinSaveFailed({ signedIn: true, pendingCheckinPayload: payload(), backendStatus: "loading" }), false);
  assert.equal(checkinSaveFailed({ signedIn: true, pendingCheckinPayload: null, backendStatus: "ready" }), false);
  assert.equal(checkinSaveFailed({ signedIn: false, pendingCheckinPayload: payload(), backendStatus: "ready" }), false);
});

test("only a request that never got an answer is called a network problem", () => {
  for (const message of ["TypeError: Failed to fetch", "TypeError: Load failed", "TypeError: NetworkError when attempting to fetch resource.", "AbortError: The operation was aborted."]) assert.equal(isNetworkFailure(new Error(message)), true, message);
  for (const cause of [new Error("account_changed"), new Error("wellbeing_data consent is required"), "text", null]) assert.equal(isNetworkFailure(cause), false);
});

// Rollback: a build from before this change reads the same key with the same version and drops entries it cannot parse. The
// answer after a video therefore uses only fields and values that build already knew; the note and the pace are never written.
test("a guest's answer after a video is stored in the unchanged journal format", () => {
  const answer = {
    id: "a1", day: 0, date: "2026-12-24", time: "09:20", kind: "Sau tập", status: "reported",
    observations: [{ region: "neck", side: "unspecified", level: "Nhẹ", status: "reported", note: "" }],
    lessonTitle: "Một chút chuyển động nhẹ · 01 · Thư giãn nhẹ", outcome: "Dễ chịu hơn", pace: "Hơi nhanh", note: "Ghi chú thử nghiệm", feedbackSkipped: false,
  };
  const raw = serializeGuestJournal(appendGuestEntry([], answer));
  const data = JSON.parse(raw);
  assert.equal(data.version, 1);
  assert.deepEqual(Object.keys(data.entries[0]).sort(), ["date", "id", "kind", "lessonTitle", "observations", "outcome", "status", "time"].sort());
  const [read] = parseGuestJournal(raw, BODY_REGIONS);
  assert.equal(read.outcome, "Dễ chịu hơn");
  assert.equal(read.lessonTitle, answer.lessonTitle);
  assert.equal(read.observations.length, 1);
  // Saved with nothing chosen: still one readable record of the session.
  const bare = parseGuestJournal(serializeGuestJournal([{ ...answer, id: "a2", status: null, observations: [], outcome: null }]), BODY_REGIONS);
  assert.equal(bare.length, 1);
  assert.equal(bare[0].outcome, undefined);
});
