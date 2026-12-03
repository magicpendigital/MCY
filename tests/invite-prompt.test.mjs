import test from "node:test";
import assert from "node:assert/strict";
import {
  EMPTY_INVITE_PROMPT, INVITE_MORE_ENABLED, INVITE_PROMPT_KEY, dismissInvite, isMonday, latestAnswerWorse, markInviteShown,
  markInvited, nextMonday, parseInvitePrompt, readInvitePrompt, serializeInvitePrompt, shouldOfferInvite, snoozeInvite,
  updateInvitePrompt, weekInviteTopic, writeInvitePrompt,
} from "../src/share/invitePrompt.ts";

// CL2 N1 (plan 2026-12-05-chut-invite-friends, Owner 5/12): the weekly "Rủ một người bạn tập một chút?" card on Hôm nay.
// Device-only memory with Monday dates and a hide flag; fictional dates only.
const MONDAY = "2026-11-30";
const NEXT = "2026-12-07";
const offer = (overrides = {}) => shouldOfferInvite({
  enabled: true, memory: { ...EMPTY_INVITE_PROMPT }, monday: MONDAY, weekCount: 1, latestWorse: false, otherNotice: false, ...overrides,
});

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return { getItem: key => values.has(key) ? values.get(key) : null, setItem: (key, value) => { values.set(key, String(value)); }, values };
}

test("the switch is on and the key is the one named in the plan", () => {
  assert.equal(INVITE_MORE_ENABLED, true);
  assert.equal(INVITE_PROMPT_KEY, "mcy.invite.prompt.v1");
});

test("Monday helpers accept only real Mondays", () => {
  assert.equal(isMonday(MONDAY), true);
  assert.equal(isMonday("2026-12-01"), false);
  for (const odd of ["2026-02-30", "30/11/2026", "", null, 20261130, "2026-11-30T00:00"]) assert.equal(isMonday(odd), false);
  assert.equal(nextMonday(MONDAY), NEXT);
  assert.equal(nextMonday("2026-12-28"), "2027-01-04");
});

test("shown once: a week with a session and no worse answer; never for a first-time guest or after 'Khó chịu hơn'", () => {
  assert.equal(offer(), true);
  assert.equal(offer({ weekCount: 0 }), false, "no session this week (first-time guest)");
  assert.equal(offer({ latestWorse: true }), false);
  assert.equal(offer({ otherNotice: true }), false, "one notice at a time");
  assert.equal(offer({ enabled: false }), false, "INVITE_MORE_ENABLED or INVITE_LINKS_ENABLED off");
  assert.equal(offer({ monday: "2026-12-01" }), false, "not a Monday");
});

test("at most once a week; 'Để tuần sau' waits for next Monday; the close button hides it for good", () => {
  const shown = markInviteShown({ ...EMPTY_INVITE_PROMPT }, MONDAY);
  assert.equal(offer({ memory: shown }), false);
  assert.equal(offer({ memory: shown, monday: NEXT }), true);
  const snoozed = snoozeInvite({ ...EMPTY_INVITE_PROMPT }, MONDAY);
  assert.equal(snoozed.snoozedUntil, NEXT);
  assert.equal(offer({ memory: snoozed }), false);
  assert.equal(offer({ memory: snoozed, monday: NEXT }), true);
  const dismissed = dismissInvite(shown);
  assert.equal(offer({ memory: dismissed, monday: NEXT }), false);
  assert.equal(offer({ memory: dismissed, monday: "2027-06-07" }), false);
});

test("an invite tapped elsewhere this week stops the card until next week", () => {
  const invited = markInvited({ ...EMPTY_INVITE_PROMPT }, MONDAY);
  assert.equal(offer({ memory: invited }), false);
  assert.equal(offer({ memory: invited, monday: NEXT }), true);
});

test("corrupted or foreign values count as empty and never throw", () => {
  for (const raw of [null, "", "{", "[]", "null", "42", JSON.stringify({ version: 2, dismissed: true }), JSON.stringify({ shownWeek: MONDAY })]) {
    assert.deepEqual(parseInvitePrompt(raw), EMPTY_INVITE_PROMPT);
  }
  const odd = parseInvitePrompt(JSON.stringify({ version: 1, shownWeek: "2026-12-01", snoozedUntil: "soon", invitedWeek: 5, dismissed: "yes" }));
  assert.deepEqual(odd, EMPTY_INVITE_PROMPT);
});

test("the stored value holds only Monday dates and the hide flag", () => {
  const memory = dismissInvite(markInvited(snoozeInvite({ ...EMPTY_INVITE_PROMPT, name: "An", answer: "worse" }, MONDAY), MONDAY));
  const raw = serializeInvitePrompt(memory);
  assert.deepEqual(Object.keys(JSON.parse(raw)).sort(), ["dismissed", "invitedWeek", "shownWeek", "snoozedUntil", "version"]);
  assert.doesNotMatch(raw, /An|worse/);
  assert.deepEqual(parseInvitePrompt(raw), { shownWeek: MONDAY, snoozedUntil: NEXT, invitedWeek: MONDAY, dismissed: true });
});

test("storage: read, write and update; blocked storage is ignored", () => {
  const storage = memoryStorage({ [INVITE_PROMPT_KEY]: "not json" });
  assert.deepEqual(readInvitePrompt(storage), EMPTY_INVITE_PROMPT);
  assert.equal(writeInvitePrompt(markInviteShown({ ...EMPTY_INVITE_PROMPT }, MONDAY), storage), true);
  assert.equal(readInvitePrompt(storage).shownWeek, MONDAY);
  const next = updateInvitePrompt(memory => dismissInvite(memory), storage);
  assert.equal(next.dismissed, true);
  assert.equal(readInvitePrompt(storage).dismissed, true);
  const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
  assert.deepEqual(readInvitePrompt(blocked), EMPTY_INVITE_PROMPT);
  assert.equal(writeInvitePrompt(EMPTY_INVITE_PROMPT, blocked), false);
  assert.equal(writeInvitePrompt(EMPTY_INVITE_PROMPT, null), false);
});

test("N2 link topic: the one most practised area this week; a tie or no area opens whole body", () => {
  assert.deepEqual(weekInviteTopic(new Map()), { regionId: "whole-body", top: null });
  assert.deepEqual(weekInviteTopic(new Map([["back", 2], ["hips-legs", 1]])), { regionId: "back", top: "back" });
  assert.deepEqual(weekInviteTopic(new Map([["hips-legs", 1], ["back", 3]])), { regionId: "back", top: "back" });
  assert.deepEqual(weekInviteTopic(new Map([["back", 2], ["neck-shoulders", 2]])), { regionId: "whole-body", top: null });
  assert.deepEqual(weekInviteTopic(new Map([["back", 1], ["neck-shoulders", 1], ["hips-legs", 2]])), { regionId: "hips-legs", top: "hips-legs" });
  assert.deepEqual(weekInviteTopic(new Map([["whole-body", 1]])), { regionId: "whole-body", top: "whole-body" });
});

test("latest answer: the newest 'Sau tập' wins, later in the list within one day", () => {
  assert.equal(latestAnswerWorse([]), false);
  assert.equal(latestAnswerWorse([{ kind: "Sau tập", date: "2026-12-01", outcome: "Khó chịu hơn" }]), true);
  assert.equal(latestAnswerWorse([
    { kind: "Sau tập", date: "2026-12-02", outcome: "Khó chịu hơn" },
    { kind: "Sau tập", date: "2026-12-01", outcome: "Dễ chịu hơn" },
  ]), true);
  assert.equal(latestAnswerWorse([
    { kind: "Sau tập", date: "2026-12-02", outcome: "Khó chịu hơn" },
    { kind: "Sau tập", date: "2026-12-02", outcome: "Như cũ" },
  ]), false);
  assert.equal(latestAnswerWorse([
    { kind: "Sau tập", date: "2026-12-01", outcome: "Khó chịu hơn" },
    { kind: "Sau tập", date: "2026-12-02", outcome: null },
  ]), false, "a skipped answer is newer");
  assert.equal(latestAnswerWorse([{ kind: "Ghi riêng", date: "2026-12-03", outcome: "Khó chịu hơn" }]), false);
});
