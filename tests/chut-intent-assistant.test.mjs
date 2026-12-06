// Chút layer 3b server pieces (plans/active/2026-12-05-ai-s9-layer3b.md): the Edge mirror of the text module, the enum-only
// output contract, the ai_free_text consent row, and the chut-intent-1 handler paths the safety suite does not cover
// (failover, budget, free tier, provider errors, router, capability). Offline only: fake RPCs shaped like the draft
// migrations (NOT applied) and fake provider fetches; no network, no real key. Live staging and real providers stay CHƯA CHẠY.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import test from "node:test";
import { CHUT_REGIONS } from "../src/chut/sequences.ts";
import { containsDirectIdentifiers } from "../supabase/functions/_shared/aiPrivacy.ts";
import { AI_FREE_TIER_ACK_TEXT_VERSION } from "../supabase/functions/_shared/aiProviderSelection.ts";
import { AI_FREE_TIER_CONSENT_VERSION } from "../supabase/functions/_shared/aiFreeTierConsent.ts";
import { AI_FREE_TEXT_CONSENT_PURPOSE, AI_FREE_TEXT_CONSENT_VERSION, parseFreeTextConsentRow } from "../supabase/functions/_shared/aiFreeTextConsent.ts";
import { CHUT_INTENT_ASK, CHUT_INTENT_FEELS, CHUT_INTENT_MINUTES, CHUT_INTENT_REGIONS, CHUT_INTENT_SCHEMA, coerceChutIntentOutput } from "../supabase/functions/_shared/chutIntentOutput.ts";
import { CHUT_INTENT_MAX_CHARS, chutIntentSentence, screenChutIntentText } from "../supabase/functions/_shared/chutIntentAssistant.ts";
import { CHUT_INTENT_MAX_CHARS as CLIENT_MAX } from "../src/chut/intentParser.ts";
import { ACTOR, chutHarness, chutRequest, freeTextRow, FREE_TEXT_READ, INTENT, SENTENCE, TURN } from "./fixtures/chut-intent-harness.mjs";
import { harness, request, SESSION } from "./fixtures/practice-harness.mjs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const callsOf = (h, name) => h.calls.filter(c => c.name === name);
const finishOf = h => { const f = callsOf(h, "mcy_ai_finish_request"); assert.equal(f.length, 1, "exactly one usage finish"); return f[0].args; };
const pgError = (code, message) => ({ data: null, error: { code, message, details: null, hint: null } });
const CAPABILITY = { action: "capability", text: undefined, requestId: undefined };

test("mirror: the Edge copy of the Chút text module is identical to src/chut/chutIntentText.ts (line endings normalised)", () => {
  assert.equal(read("../supabase/functions/_shared/chutIntentText.ts"), read("../src/chut/chutIntentText.ts"));
});

test("enums: the 3b output contract equals the 3a parser and the Chút regions; the limit is the same 1 000 on both sides", () => {
  assert.deepEqual([...CHUT_INTENT_REGIONS], CHUT_REGIONS.map(r => r.id));
  const parser = read("../src/chut/intentParser.ts");
  const union = name => [...parser.match(new RegExp(`export type ${name} = ([^;]+);`))[1].matchAll(/"([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual([...CHUT_INTENT_REGIONS], union("ChutIntentRegion"));
  assert.deepEqual([...CHUT_INTENT_FEELS], union("ChutIntentFeel"));
  assert.deepEqual(CHUT_INTENT_MINUTES, { min: 1, max: 60 });
  assert.deepEqual([...CHUT_INTENT_ASK], ["region", "minutes"]);
  assert.equal(CHUT_INTENT_MAX_CHARS, 1000); assert.equal(CLIENT_MAX, CHUT_INTENT_MAX_CHARS);
  const schema = JSON.stringify(CHUT_INTENT_SCHEMA);
  for (const value of [...CHUT_INTENT_REGIONS, ...CHUT_INTENT_FEELS, ...CHUT_INTENT_ASK]) assert.ok(schema.includes(JSON.stringify(value)), value);
  assert.equal(coerceChutIntentOutput(JSON.stringify(INTENT)) !== null, true);
});

test("GAP 7 fix: ordinary self-descriptions pass, real names and contact details are still flagged", () => {
  for (const text of ["mình là người hay mỏi vai", "tôi là dân văn phòng ngồi nhiều", "mình là sinh viên hay ngồi lâu", "em là người mới tập"]) assert.equal(containsDirectIdentifiers(text), false, text);
  for (const text of ["tôi là Nguyễn Văn An", "mình tên là Lan", "email mình là an@example.com", "số mình 0912 345 678", "nhà mình ở 12 Nguyễn Trãi"]) assert.equal(containsDirectIdentifiers(text), true, text);
});

// Review of S9: the first waiver read only the first introduction and only its first word. Every case below returned true on
// main (ecc723d) and must stay flagged: every introduction is checked, and the waiver covers only the described-phrase shape.
const NAME_AFTER_DESCRIPTION = [
  "mình là người hay mỏi vai, tôi là nguyễn văn an",
  "tôi là học sinh nguyễn văn an",
  "em là con trần văn bình",
  "tôi là nguyễn văn an",
  "mình là ba nguyễn văn an",
  "em là mẹ lê thị hoa",
  "tôi là bạn phạm minh tuấn",
  "mình là nhà trần quốc toản",
  "tôi là sinh viên năm nhất nguyễn văn an",
  "mình là người nhà trần văn bình",
  "em là người Nguyễn Văn An",
  "mình là người hay mỏi vai. em là trần thị mai",
  "tôi là người mới tập tôi là lê văn tám",
  "mỏi vai quá, I'm fine, I'm john smith",
];
test("GAP 7 review fix: every introduction is checked and the waiver never hides a name after a relation or school word", async () => {
  for (const text of NAME_AFTER_DESCRIPTION) assert.equal(containsDirectIdentifiers(text), true, text);
  for (const text of ["mình là người hay mỏi vai, tôi là nguyễn văn an", "tôi là học sinh nguyễn văn an", "em là con trần văn bình"]) {
    const h = chutHarness(); const r = await h.handler(chutRequest({ text }));
    assert.equal(r.status, 400, text); assert.equal((await r.json()).error, "message_contains_identifiers", text);
    assert.equal(h.calls.length, 0, `${text}: no RPC`); assert.equal(h.providerCalls.length, 0, `${text}: never reaches a provider`);
  }
  // The observed false positives and ordinary descriptions still pass (fixture falsePositiveObserved is also enforced in the safety suite).
  for (const text of ["mình là người hay mỏi vai", "tôi là dân văn phòng ngồi nhiều", "em là người mới tập", "mình là người hay ngồi lâu, mỏi lưng"]) {
    assert.equal(containsDirectIdentifiers(text), false, text);
  }
});

test("ai_free_text consent row: a separate purpose and text version; unknown, inconsistent or other-version rows are unreadable (fail closed)", () => {
  assert.equal(AI_FREE_TEXT_CONSENT_PURPOSE, "ai_free_text");
  assert.equal(AI_FREE_TEXT_CONSENT_VERSION, "ai-free-text-review-1.0");
  assert.notEqual(AI_FREE_TEXT_CONSENT_VERSION, AI_FREE_TIER_CONSENT_VERSION);
  assert.deepEqual(parseFreeTextConsentRow(freeTextRow("granted", "2026-12-05T15:00:00.5+07:00")), { state: "granted", at: "2026-12-05T08:00:00.500Z", policyVersion: AI_FREE_TEXT_CONSENT_VERSION });
  assert.deepEqual(parseFreeTextConsentRow(freeTextRow("none")), { state: "none", at: null, policyVersion: AI_FREE_TEXT_CONSENT_VERSION });
  for (const state of ["stale", "withdrawn", "declined"]) assert.equal(parseFreeTextConsentRow(freeTextRow(state)).state, state);
  for (const [label, bad] of [
    ["other text", { ...freeTextRow(), policy_version: "ai-processing-review-1.0" }], ["unknown state", freeTextRow("maybe")],
    ["granted without time", { ...freeTextRow(), consent: { state: "granted", at: null } }], ["none with time", { ...freeTextRow("none"), consent: { state: "none", at: "2026-12-05T00:00:00Z" } }],
    ["bad time", { ...freeTextRow(), consent: { state: "granted", at: "soon" } }], ["long time", { ...freeTextRow(), consent: { state: "granted", at: "2".repeat(65) } }],
    ["no consent", { policy_version: AI_FREE_TEXT_CONSENT_VERSION }], ["null", null], ["array", []], ["string", "granted"],
  ]) assert.equal(parseFreeTextConsentRow(bad), null, label);
});

test("server screen and sentence: invisible characters removed, NFC, trimmed; stop before medical before identifiers", () => {
  assert.equal(chutIntentSentence(` ${SENTENCE.normalize("NFD")}​ `), SENTENCE);
  assert.deepEqual(screenChutIntentText("tôi muốn tự tử"), { stop: "self_harm" });
  assert.deepEqual(screenChutIntentText("đau dữ dội ở lưng"), { stop: "medical" });
  assert.deepEqual(screenChutIntentText("yoga có chữa được đau thần kinh tọa không"), { stop: "medical" });
  assert.deepEqual(screenChutIntentText("email an@example.com mỏi vai"), { refuse: "message_contains_identifiers" });
  assert.deepEqual(screenChutIntentText("email an@exam​ple.com mỏi vai"), { refuse: "message_contains_identifiers" });
  assert.equal(screenChutIntentText(SENTENCE), null);
});

test("leak spy: the sentence appears in the provider request only; RPC arguments carry ids, model, counts and a fingerprint", async () => {
  const h = chutHarness(); const r = await h.handler(chutRequest()); const text = await r.text();
  assert.equal(r.status, 200);
  assert.deepEqual(JSON.parse(text), { contract: "chut-intent-1", status: "answered", requestId: TURN, result: INTENT, ranker: "ai" });
  assert.equal(text.includes("uể oải"), false);
  assert.equal(JSON.stringify(h.calls).includes("uể oải"), false);
  assert.deepEqual(h.names(), ["mcy_ai_read_admission_state", FREE_TEXT_READ, "mcy_ai_begin_request", "mcy_ai_get_priority_order", "mcy_ai_reserve_budget", "mcy_ai_read_admission_state", FREE_TEXT_READ, "mcy_ai_settle_budget", "mcy_ai_read_admission_state", FREE_TEXT_READ, "mcy_ai_finish_request"]);
  assert.deepEqual(callsOf(h, FREE_TEXT_READ).map(c => c.args), [{ p_actor_id: ACTOR }, { p_actor_id: ACTOR }, { p_actor_id: ACTOR }]);
  const reserve = callsOf(h, "mcy_ai_reserve_budget")[0].args;
  assert.equal(Number.isInteger(reserve.p_prompt_bytes), true, "the prompt size is a number only");
  const sent = h.providerRequests.filter(p => p.init?.body).map(p => p.init.body).join("");
  assert.ok(sent.includes(SENTENCE));
  const finish = finishOf(h); assert.equal(finish.p_status, "succeeded"); assert.equal(finish.p_request_id, TURN);
});

test("consent revoked before (no hold, 403) and after the provider (409, answer dropped, turn closed as failed)", async () => {
  const before = chutHarness({ freeText: [freeTextRow("withdrawn")] });
  const r0 = await before.handler(chutRequest());
  assert.equal(r0.status, 403); assert.deepEqual(await r0.json(), { error: "ai_free_text_consent_required" });
  assert.equal(callsOf(before, "mcy_ai_begin_request").length, 0); assert.equal(callsOf(before, "mcy_ai_reserve_budget").length, 0); assert.equal(before.providerCalls.length, 0);
  const after = chutHarness({ freeText: [freeTextRow(), freeTextRow(), freeTextRow("withdrawn")] });
  const r1 = await after.handler(chutRequest());
  assert.equal(r1.status, 409); assert.deepEqual(await r1.json(), { error: "ai_context_changed" });
  assert.equal(after.providerCalls.length, 1);
  const finish = finishOf(after); assert.equal(finish.p_status, "failed"); assert.equal(finish.p_error_code, "admission_changed");
});

test("budget exhausted: no provider call, the learner gets the fixed 503, the usage row says ai_budget_exhausted", async () => {
  const h = chutHarness({ rpc: name => name === "mcy_ai_reserve_budget" ? pgError("PT429", "ai_budget_exhausted") : null });
  const r = await h.handler(chutRequest());
  assert.equal(r.status, 503); assert.deepEqual(await r.json(), { error: "ai_temporarily_unavailable" });
  assert.equal(h.providerCalls.length, 0); assert.equal(callsOf(h, "mcy_ai_settle_budget").length, 0);
  const finish = finishOf(h); assert.equal(finish.p_status, "failed"); assert.equal(finish.p_error_code, "ai_budget_exhausted");
});

test("failover: a provider error or an off-enum answer on the first model moves to the next model, each attempt with its own hold", async () => {
  const priority = { providers: ["openrouter"], models: [{ provider: "openrouter", model_id: "provider/model" }, { provider: "openrouter", model_id: "provider/model-b" }], revision: 2, updated_at: null };
  const ok = Response.json({ model: "provider/model-b", usage: { prompt_tokens: 80, completion_tokens: 20 }, choices: [{ message: { content: JSON.stringify(INTENT) } }] });
  for (const [label, first] of [["provider 503", () => new Response("upstream down", { status: 503 })], ["off-enum answer", () => Response.json({ model: "provider/model", usage: { prompt_tokens: 80, completion_tokens: 20 }, choices: [{ message: { content: "{\"kind\":\"intent\",\"region\":\"knee\",\"minutes\":5,\"intent\":null}" } }] })]]) {
    let n = 0;
    const h = chutHarness({ priority, fetchProvider: async () => (++n === 1 ? first() : ok.clone()) });
    const r = await h.handler(chutRequest());
    const body = await r.json();
    assert.equal(r.status, 200, label); assert.deepEqual(body.result, INTENT, label);
    assert.deepEqual(h.providerCalls.map(c => c.body.model), ["provider/model", "provider/model-b"], label);
    assert.deepEqual(callsOf(h, "mcy_ai_reserve_budget").map(c => c.args.p_model_id), ["provider/model", "provider/model-b"], label);
    assert.deepEqual(callsOf(h, "mcy_ai_settle_budget").map(c => c.args.p_sent), [true, true], `${label}: both calls were sent and are settled`);
    assert.equal(finishOf(h).p_status, "succeeded", label);
  }
});

test("provider errors map to stable codes: fixed learner reply, a short code in the usage row, no provider text echoed", async () => {
  for (const [label, response] of [
    ["500 with text", () => new Response(`internal: ${SENTENCE}`, { status: 500 })],
    ["429", () => new Response("rate limited", { status: 429 })],
    ["401 key", () => new Response("bad key fictional-provider-key", { status: 401 })],
    ["not json", () => new Response("<html>oops</html>", { status: 200 })],
    ["empty choices", () => Response.json({ model: "provider/model", choices: [] })],
    ["network error", () => { throw new TypeError(`fetch failed ${SENTENCE}`); }],
  ]) {
    const h = chutHarness({ fetchProvider: async () => response() });
    const r = await h.handler(chutRequest()); const text = await r.text();
    assert.equal(r.status, 503, label); assert.deepEqual(JSON.parse(text), { error: "ai_temporarily_unavailable" }, label);
    const finish = finishOf(h); assert.equal(finish.p_status, "failed", label);
    assert.match(finish.p_error_code, /^[a-z0-9_]{1,60}$/, `${label}: ${finish.p_error_code}`);
    assert.equal(JSON.stringify(h.calls).includes("uể oải") || JSON.stringify(h.calls).includes("fictional-provider-key"), false, label);
  }
});

test("free tier: a free Gemini hold re-reads the free-tier test state (actor, key fingerprint, text version) before the sentence is sent", async () => {
  const GEMINI_KEY = "fixture-gemini-key-never-real", GEMINI = "gemini-fixture-model";
  const fp = createHash("sha256").update(GEMINI_KEY).digest("hex").slice(0, 12);
  const freeRow = consent => ({ mode: "on", ends_at: "2027-01-04T09:00:00+00:00", ended_at: null, policy_version: AI_FREE_TIER_CONSENT_VERSION, consent: { state: consent, at: "2026-12-05T02:30:00+00:00" } });
  const net = async (url, init) => {
    if ((init?.method ?? "GET") === "GET") return Response.json({ models: [{ name: `models/${GEMINI}`, supportedGenerationMethods: ["generateContent"] }] });
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(INTENT) }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 60, candidatesTokenCount: 20, totalTokenCount: 80 } });
  };
  const make = consent => chutHarness({ env: { GEMINI_API_KEY: GEMINI_KEY, OPENROUTER_API_KEY: "" }, freeTier: true, fetchProvider: net, priority: { providers: ["gemini"], models: [{ provider: "gemini", model_id: GEMINI }], revision: 2, updated_at: null },
    rpc: name => name === "mcy_ai_begin_request" ? { data: { enabled: true, version_no: 1, provider: "gemini", model_id: GEMINI, temperature: .3, max_output_tokens: 320 }, error: null } : name === "mcy_ai_read_free_tier_test_state" ? { data: freeRow(consent), error: null } : null });
  const ok = make("granted"); const r = await ok.handler(chutRequest());
  assert.equal(r.status, 200); assert.deepEqual((await r.json()).result, INTENT);
  assert.deepEqual(callsOf(ok, "mcy_ai_read_free_tier_test_state").map(c => c.args), [{ p_actor_id: ACTOR, p_key_fingerprint: fp, p_free_tier_ack_version: AI_FREE_TIER_ACK_TEXT_VERSION }]);
  assert.equal(ok.providerCalls.length, 1);
  const withdrawn = make("withdrawn"); const r2 = await withdrawn.handler(chutRequest());
  assert.equal(r2.status, 409); assert.equal(withdrawn.providerCalls.length, 0, "nothing sent to Google");
  assert.deepEqual(callsOf(withdrawn, "mcy_ai_settle_budget").map(c => c.args.p_sent), [false]);
  assert.equal(finishOf(withdrawn).p_error_code, "admission_changed");
});

test("router: practice bodies (v1/v2) reach the practice handler unchanged; only contract chut-intent-1 reaches the 3b handler", async () => {
  const viaRouter = chutHarness({ rawContent: JSON.stringify({ status: "selected", sessionId: SESSION.id }) });
  const practice = harness();
  const a = await viaRouter.handler(request()); const b = await practice.handler(request());
  assert.equal(a.status, 200); assert.equal(a.status, b.status); assert.deepEqual(await a.json(), await b.json());
  assert.equal(callsOf(viaRouter, FREE_TEXT_READ).length, 0, "a practice turn never reads the free-text consent");
  for (const [label, init] of [["GET", { method: "GET" }], ["OPTIONS", { method: "OPTIONS" }]]) {
    const r1 = await chutHarness().handler(new Request("https://function.invalid/mcy-ai-assistant", init));
    const r2 = await harness().handler(new Request("https://function.invalid/mcy-ai-assistant", init));
    assert.equal(r1.status, r2.status, label);
  }
  const broken = await chutHarness().handler(new Request("https://function.invalid/mcy-ai-assistant", { method: "POST", headers: { Authorization: "Bearer fictional-token" }, body: "{not json" }));
  const brokenPractice = await harness().handler(new Request("https://function.invalid/mcy-ai-assistant", { method: "POST", headers: { Authorization: "Bearer fictional-token" }, body: "{not json" }));
  assert.equal(broken.status, brokenPractice.status, "a body read error is replayed to the practice handler");
  for (const extra of [{ contract: "chut-intent-2" }, { contract: "chut-intent-1", message: SENTENCE }, { contract: "chut-intent-1", action: "chat" }]) {
    const h = chutHarness(); const r = await h.handler(chutRequest(extra)); assert.equal(r.status, 400, JSON.stringify(extra)); assert.equal(h.providerCalls.length, 0);
  }
});

test("capability (chut-intent-1): available only when the switch is on AND the free-text consent state is knowable; old clients never send it", async () => {
  const ready = chutHarness(); const r = await ready.handler(chutRequest(CAPABILITY));
  assert.deepEqual(await r.json(), { contract: "chut-intent-1", available: true, reason: "ready", consentRequired: false, consentPolicyVersion: "ai-processing-review-1.0", freeTextConsent: { state: "granted", at: "2026-12-05T08:00:00.000Z", policyVersion: AI_FREE_TEXT_CONSENT_VERSION } });
  const notReady = chutHarness({ freeText: [new Error("function does not exist")] });
  assert.deepEqual(await (await notReady.handler(chutRequest(CAPABILITY))).json(), { contract: "chut-intent-1", available: false, reason: "not_ready", consentRequired: false, consentPolicyVersion: "ai-processing-review-1.0", freeTextConsent: null });
  const off = chutHarness({ states: [{ enabled: false, consent_current: true, version_no: 1 }] });
  const offBody = await (await off.handler(chutRequest(CAPABILITY))).json();
  assert.equal(offBody.available, false); assert.equal(offBody.reason, "disabled");
  const offCohort = chutHarness({ env: { MCY_AI_PILOT_ACTORS: "[]" } });
  assert.deepEqual(await (await offCohort.handler(chutRequest(CAPABILITY))).json(), { contract: "chut-intent-1", available: false, reason: "disabled" });
  assert.deepEqual(offCohort.calls, []);
  for (const bad of [{ ...CAPABILITY, text: SENTENCE }, { ...CAPABILITY, requestId: TURN }]) assert.equal((await chutHarness().handler(chutRequest(bad))).status, 400);
  // The v1/v2 practice capability is unchanged: it never mentions the free-text consent.
  const practice = harness(); const p = await practice.handler(request({ action: "capability" }));
  assert.equal(JSON.stringify(await p.json()).includes("freeText"), false);
});
