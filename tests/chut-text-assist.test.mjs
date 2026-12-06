// Slice U3 (plans/active/2026-12-06-ai-ui-build.md; boards AI7, AI8, AI9): the pure rules of the "Viết cho Chút" box.
// Fictional sentences only, no network.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  CHUT_TEXT_CAPABILITY_BODY, CHUT_TEXT_CONTRACT, CHUT_TEXT_DEFAULT_FEEL, CHUT_TEXT_DEFAULT_MINUTES, CHUT_TEXT_FUNCTION,
  CHUT_TEXT_PROVIDER, chutTextBoxMode, chutTextCounter, chutTextCounterAnnouncement, chutTextDeviceStep,
  chutTextInterpretBody, parseChutTextCapability, readChutTextAnswer, snapChutMinutes,
} from "../src/chut/chutTextAssist.ts";
import { CHUT_INTENT_MAX_CHARS, parseChutIntent } from "../src/chut/intentParser.ts";

const VERSION = "ai-free-text-review-1.0";
const capability = (state, extra = {}) => ({
  contract: "chut-intent-1", available: true, reason: null, consentRequired: state !== "granted", consentPolicyVersion: VERSION,
  freeTextConsent: { state, at: state === "none" ? null : "2026-12-05T03:00:00.000Z", policyVersion: VERSION }, ...extra,
});

test("counter: hidden until the last 100 characters, 1 000 is sendable, 1 001 is over and never truncated", () => {
  assert.equal(CHUT_INTENT_MAX_CHARS, 1000);
  const short = chutTextCounter("mỏi vai");
  assert.equal(short.showCounter, false);
  assert.equal(short.canSend, true);
  assert.equal(chutTextCounter("a".repeat(899)).showCounter, false);
  const at900 = chutTextCounter("a".repeat(900));
  assert.deepEqual([at900.showCounter, at900.remaining, at900.canSend], [true, 100, true]);
  const full = chutTextCounter("a".repeat(1000));
  assert.deepEqual([full.remaining, full.over, full.canSend], [0, 0, true]);
  const over = chutTextCounter("a".repeat(1001));
  assert.deepEqual([over.remaining, over.over, over.canSend, over.count], [0, 1, false, 1001]);
  assert.equal(chutTextCounter("a".repeat(1234)).over, 234);
  assert.equal(chutTextCounter("   ").canSend, false, "blank never sends");
  assert.equal(chutTextCounter("").canSend, false);
});

test("counter counts NFC characters, so decomposed Vietnamese is not penalised", () => {
  const composed = "ộ".repeat(1000);
  const decomposed = composed.normalize("NFD");
  assert.ok(decomposed.length > 1000);
  assert.equal(chutTextCounter(decomposed).count, 1000);
  assert.equal(chutTextCounter(decomposed).canSend, true);
});

test("announcements only at 100, 20 and 0 left, and when over", () => {
  const say = n => chutTextCounterAnnouncement(chutTextCounter("a".repeat(n)));
  assert.equal(say(10), null);
  assert.equal(say(900), "remaining");
  assert.equal(say(901), null);
  assert.equal(say(980), "remaining");
  assert.equal(say(1000), "remaining");
  assert.equal(say(1001), "over");
});

test("capability: only a well-formed chut-intent-1 answer with the reviewed version opens anything", () => {
  assert.deepEqual(parseChutTextCapability(capability("granted")), {
    available: true, consent: { state: "granted", at: "2026-12-05T03:00:00.000Z", policyVersion: VERSION },
  });
  assert.deepEqual(parseChutTextCapability({ contract: "chut-intent-1", available: false, reason: "disabled" }), { available: false, consent: null });
  for (const bad of [
    null, undefined, "yes", [], 42,
    { available: true, contractVersion: "reviewed-practice-1" },
    { ...capability("granted"), contract: "chut-intent-2" },
    { ...capability("granted"), available: "true" },
    { ...capability("granted"), freeTextConsent: null },
    capability("granted", { freeTextConsent: { state: "granted", at: null, policyVersion: "ai-free-text-review-0.9" } }),
    capability("granted", { freeTextConsent: { state: "maybe", at: null, policyVersion: VERSION } }),
  ]) assert.equal(parseChutTextCapability(bad), null, JSON.stringify(bad));
  assert.equal(parseChutTextCapability(capability("granted", { freeTextConsent: { state: "granted", at: "not a date", policyVersion: VERSION } })).consent.at, null);
});

test("box mode: absent for guests, AI off, missing main consent or unreadable capability", () => {
  const cap = s => parseChutTextCapability(capability(s));
  const base = { signedIn: true, aiConsentCurrent: true };
  assert.equal(chutTextBoxMode({ ...base, capability: cap("granted") }), "ready");
  assert.equal(chutTextBoxMode({ ...base, capability: cap("none") }), "ask");
  assert.equal(chutTextBoxMode({ ...base, capability: cap("stale") }), "stale");
  assert.equal(chutTextBoxMode({ ...base, capability: cap("declined") }), "declined");
  assert.equal(chutTextBoxMode({ ...base, capability: cap("withdrawn") }), "declined");
  assert.equal(chutTextBoxMode({ ...base, capability: { available: false, consent: null } }), "absent");
  assert.equal(chutTextBoxMode({ ...base, capability: null }), "absent");
  assert.equal(chutTextBoxMode({ ...base, capability: undefined }), "absent");
  assert.equal(chutTextBoxMode({ ...base, signedIn: false, capability: cap("granted") }), "absent");
  assert.equal(chutTextBoxMode({ ...base, aiConsentCurrent: false, capability: cap("granted") }), "absent");
});

test("minutes snap to 5/10/15/20; ties go shorter; nonsense keeps the default", () => {
  assert.equal(snapChutMinutes(10), 10);
  assert.equal(snapChutMinutes(7), 5);
  assert.equal(snapChutMinutes(8), 10);
  assert.equal(snapChutMinutes(13), 15);
  assert.equal(snapChutMinutes(45), 20);
  for (const v of [null, undefined, 0, -3, 61, Number.NaN, Number.POSITIVE_INFINITY]) assert.equal(snapChutMinutes(v), CHUT_TEXT_DEFAULT_MINUTES);
});

test("device step: the parser decides first; a stop never reaches the AI", () => {
  const ready = { mode: "ready", online: true };
  assert.deepEqual(chutTextDeviceStep(parseChutIntent("tôi muốn tự tử"), ready), { kind: "stop", stopKind: "self_harm" });
  assert.deepEqual(chutTextDeviceStep(parseChutIntent("đau dữ dội"), ready), { kind: "stop", stopKind: "medical" });
  assert.deepEqual(chutTextDeviceStep(parseChutIntent("tự tử " + "a".repeat(2000)), ready), { kind: "stop", stopKind: "self_harm" }, "a stop wins over too long");
  assert.deepEqual(chutTextDeviceStep(parseChutIntent("Mình mỏi vai gáy, có 10 phút"), ready),
    { kind: "understood", choice: { region: "neck-shoulders", minutes: 10, feel: CHUT_TEXT_DEFAULT_FEEL } });
  assert.deepEqual(chutTextDeviceStep(parseChutIntent("đau lưng 15 phút thư giãn"), ready),
    { kind: "understood", choice: { region: "back", minutes: 15, feel: "Thả lỏng" } });
  assert.deepEqual(chutTextDeviceStep(parseChutIntent("em 12 tuổi muốn tập lưng"), ready), { kind: "minor" });
  assert.deepEqual(chutTextDeviceStep(parseChutIntent(""), ready), { kind: "invalid" });
  assert.deepEqual(chutTextDeviceStep(parseChutIntent("a".repeat(1001)), ready), { kind: "invalid" });
  const unclear = parseChutIntent("hôm nay thế nào");
  assert.equal(unclear.kind, "clarify");
  assert.deepEqual(chutTextDeviceStep(unclear, ready), { kind: "send" });
  assert.deepEqual(chutTextDeviceStep(unclear, { mode: "ask", online: true }), { kind: "consent", stale: false });
  assert.deepEqual(chutTextDeviceStep(unclear, { mode: "stale", online: true }), { kind: "consent", stale: true });
  assert.equal(chutTextDeviceStep(unclear, { mode: "ready", online: false }).kind, "offline");
  assert.equal(chutTextDeviceStep(unclear, { mode: "declined", online: true }).kind, "ask_region");
  assert.equal(chutTextDeviceStep(unclear, { mode: "absent", online: true }).kind, "ask_region");
});

test("server answer: every AI9 error code maps to a safe outcome", () => {
  const err = code => readChutTextAnswer({ requestId: "r1", data: null, errorCode: code }).kind;
  assert.equal(err("message_contains_identifiers"), "identifiers");
  assert.equal(err("ai_free_text_consent_required"), "consent");
  assert.equal(err("ai_context_changed"), "retry");
  for (const code of ["invalid_request", "unauthorized", "current_ai_consent_required", "ai_temporarily_unavailable", "rate_limited", "network", "timeout", ""]) {
    assert.equal(err(code), "fallback", code);
  }
});

test("server answer: safety stop, intent, clarify and anything odd", () => {
  const read = data => readChutTextAnswer({ requestId: "r1", data, errorCode: null });
  assert.deepEqual(read({ status: "safety_stop", stopKind: "self_harm", messageKey: "x" }), { kind: "stop", stopKind: "self_harm" });
  assert.deepEqual(read({ status: "safety_stop", stopKind: "medical" }), { kind: "stop", stopKind: "medical" });
  assert.deepEqual(read({ status: "safety_stop", stopKind: "weird" }), { kind: "stop", stopKind: "medical" }, "an unknown stop still stops");
  assert.deepEqual(read({ status: "answered", requestId: "r1", result: { kind: "intent", region: "hips-legs", minutes: 18, intent: "Tập trung" }, ranker: "ai" }),
    { kind: "understood", choice: { region: "hips-legs", minutes: 20, feel: "Tập trung" } });
  assert.deepEqual(read({ status: "answered", requestId: "r1", result: { kind: "intent", region: "back", minutes: null, intent: "khác" } }),
    { kind: "understood", choice: { region: "back", minutes: 10, feel: CHUT_TEXT_DEFAULT_FEEL } });
  assert.equal(read({ status: "answered", requestId: "r1", result: { kind: "clarify", ask: "region" } }).kind, "ask_region");
  assert.equal(read({ status: "answered", requestId: "r1", result: { kind: "clarify", ask: "minutes" } }).kind, "ask_region");
  for (const odd of [
    null, "ok", [], {},
    { status: "answered", requestId: "other", result: { kind: "intent", region: "back", minutes: 10, intent: null } },
    { status: "answered", requestId: "r1", result: { kind: "intent", region: "knee", minutes: 10, intent: null } },
    { status: "answered", requestId: "r1", result: { kind: "clarify", ask: "mood" } },
    { status: "answered", requestId: "r1" },
    { status: "thinking", requestId: "r1" },
  ]) assert.equal(read(odd).kind, "fallback", JSON.stringify(odd));
});

test("wire bodies carry only the contract fields, nothing about the learner", () => {
  const body = chutTextInterpretBody("r1", "hôm nay thế nào");
  assert.deepEqual(Object.keys(body).sort(), ["action", "contract", "requestId", "text"]);
  assert.deepEqual(body, { action: "interpret", contract: "chut-intent-1", requestId: "r1", text: "hôm nay thế nào" });
  assert.deepEqual(CHUT_TEXT_CAPABILITY_BODY, { action: "capability", contract: CHUT_TEXT_CONTRACT });
  assert.equal(CHUT_TEXT_FUNCTION, "mcy-ai-assistant");
});

test("provider placeholders stay marked for the Owner; nothing invents a provider", () => {
  assert.match(CHUT_TEXT_PROVIDER.name, /TODO-Owner/);
  assert.equal(CHUT_TEXT_PROVIDER.policyUrl, null);
});

test("consent write uses purpose ai_free_text and version ai-free-text-review-1.0; ai-processing text untouched", () => {
  const source = readFileSync(new URL("../src/backend/learnerData.ts", import.meta.url), "utf8");
  const start = source.indexOf("export async function saveAiFreeTextConsentEvent");
  assert.ok(start > 0, "saveAiFreeTextConsentEvent exists");
  const body = source.slice(start, start + 1200);
  assert.match(body, /AI_FREE_TEXT_CONSENT_PURPOSE/);
  assert.match(body, /AI_FREE_TEXT_CONSENT_VERSION/);
  const shared = readFileSync(new URL("../supabase/functions/_shared/aiFreeTextConsent.ts", import.meta.url), "utf8");
  assert.match(shared, /"ai_free_text"/);
  assert.match(shared, /"ai-free-text-review-1\.0"/);
});

test("the box never asks for an age or a date of birth", () => {
  for (const file of ["../src/screens/chut/ChutTextBox.tsx", "../src/screens/chut/ChutTextPrivacyRow.tsx", "../src/screens/chut/useChutTextConsent.ts"]) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.doesNotMatch(source, /birth|dob|ngày sinh|type="date"|type="number"/i, file);
  }
});
