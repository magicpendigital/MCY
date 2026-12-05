// Learner consent for the Gemini free-tier test (Owner 5/12, board AI6 Bản A; plans/active/2026-12-05-ai-free-tier-consent.md).
// Offline only: fake RPCs shaped like the draft migration 20261205111355 (NOT applied) and fake provider fetches; no network,
// no real key. Live staging and real Gemini stay CHƯA CHẠY.
import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { ACTOR, harness, request } from "./fixtures/practice-harness.mjs";
import { AI_FREE_TIER_ACK_TEXT_VERSION } from "../supabase/functions/_shared/aiProviderSelection.ts";
import { failoverStep } from "../supabase/functions/_shared/aiFailover.ts";
import { AI_FREE_TIER_CONSENT_PURPOSE, AI_FREE_TIER_CONSENT_VERSION, parseFreeTierTestCapability, parseFreeTierTestRow } from "../supabase/functions/_shared/aiFreeTierConsent.ts";

const ANTHROPIC_KEY = "fixture-anthropic-key-never-real";
const GEMINI_KEY = "fixture-gemini-key-never-real";
const CLAUDE = "claude-fixture-model";
const GEMINI = "gemini-fixture-model";
const READ = "mcy_ai_read_free_tier_test_state";
const fp = key => createHash("sha256").update(key).digest("hex").slice(0, 12);
const ALL_KEYS = { ANTHROPIC_API_KEY: ANTHROPIC_KEY, GEMINI_API_KEY: GEMINI_KEY };
const GEMINI_ONLY = { GEMINI_API_KEY: GEMINI_KEY, OPENROUTER_API_KEY: "" };
const callsOf = (h, name) => h.calls.filter(c => c.name === name);
const finishOf = h => { const f = callsOf(h, "mcy_ai_finish_request"); assert.equal(f.length, 1, "exactly one usage finish"); return f[0].args; };
const hosts = h => h.providerCalls.map(c => new URL(c.url).hostname);
const pgError = (code, message) => ({ data: null, error: { code, message, details: null, hint: null } });
const priority = (providers, models = []) => ({ data: { providers, models, revision: 2, updated_at: "2026-12-04T00:00:00Z" }, error: null });
const rpcs = map => (name, args) => (typeof map[name] === "function" ? map[name](args) : map[name]) ?? null;
const geminiFirst = priority(["gemini", "anthropic"], [{ provider: "gemini", model_id: GEMINI }, { provider: "anthropic", model_id: CLAUDE }]);
const geminiAlone = priority(["gemini"], [{ provider: "gemini", model_id: GEMINI }]);
const geminiBegin = { data: { enabled: true, version_no: 1, provider: "gemini", model_id: GEMINI, temperature: .3, max_output_tokens: 320 }, error: null };
const hold = free => args => ({ data: { request_id: args.p_request_id, budget_day: "2026-10-10", provider: args.p_provider, model_id: args.p_model_id, max_output_tokens: 320, reserved_micro_usd: free ? 0 : 1, free_tier: free, status: "reserved", usage_missing: false, settled_micro_usd: null, input_tokens: null, output_tokens: null, repeat: false }, error: null });
const consentRequired = pgError("PT412", "ai_free_tier_consent_required");
const decision = JSON.stringify({ status: "selected", sessionId: "offline-reviewed-session" });
const capabilities = { structured_outputs: { supported: true }, thinking: { types: { disabled: { supported: true } } }, effort: { low: { supported: true } } };
function providerNet() {
  return async (url, init) => {
    if (url.startsWith("https://api.anthropic.com/v1/models")) return Response.json({ data: [{ id: CLAUDE, display_name: "Fixture", capabilities }], has_more: false });
    if (url === "https://api.anthropic.com/v1/messages") return Response.json({ id: "msg_fixture", type: "message", role: "assistant", model: CLAUDE, content: [{ type: "text", text: decision }], stop_reason: "end_turn", usage: { input_tokens: 70, output_tokens: 20 } });
    if (url.startsWith("https://generativelanguage.googleapis.com/") && (init?.method ?? "GET") === "GET") return Response.json({ models: [{ name: `models/${GEMINI}`, supportedGenerationMethods: ["generateContent"] }] });
    if (url.startsWith("https://generativelanguage.googleapis.com/")) return Response.json({ candidates: [{ content: { parts: [{ text: decision }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 60, candidatesTokenCount: 20, totalTokenCount: 80 } });
    throw new Error(`unexpected fetch ${url}`);
  };
}
// What the draft read RPC returns (timestamptz in jsonb keeps microseconds and an offset).
const row = (mode, consent = "granted", extra = {}) => ({
  mode, ends_at: mode === "on" ? "2027-01-04T09:00:00.123456+00:00" : null, ended_at: mode === "ended" ? "2026-12-20T09:00:00+00:00" : null,
  policy_version: AI_FREE_TIER_CONSENT_VERSION, consent: { state: consent, at: consent === "none" ? null : "2026-12-05T02:30:00.5+07:00" }, ...extra,
});
const readOk = value => ({ data: value, error: null });

test("constants: a separate purpose and its own reviewed text version (ai-processing-review-1.0 is untouched)", () => {
  assert.equal(AI_FREE_TIER_CONSENT_PURPOSE, "ai_free_tier_test");
  assert.equal(AI_FREE_TIER_CONSENT_VERSION, "ai-free-tier-test-review-1.0");
  assert.equal(failoverStep("ai_free_tier_consent_required"), "next_provider", "a missing learner consent skips Gemini, never stops the turn");
});

test("parse: the RPC row is normalised to ISO Z; inconsistent, unknown or other-version answers are unreadable (fail closed)", () => {
  assert.deepEqual(parseFreeTierTestRow(row("on")), { mode: "on", endsAt: "2027-01-04T09:00:00.123Z", endedAt: null, consent: { state: "granted", at: "2026-12-04T19:30:00.500Z" }, policyVersion: AI_FREE_TIER_CONSENT_VERSION });
  assert.equal(parseFreeTierTestRow(row("ended", "withdrawn")).endedAt, "2026-12-20T09:00:00.000Z");
  assert.deepEqual(parseFreeTierTestRow(row("none", "none")).consent, { state: "none", at: null });
  for (const [label, bad] of [
    ["unknown mode", row("paused")], ["unknown consent", row("on", "maybe")], ["other text", row("on", "granted", { policy_version: "ai-free-tier-test-review-2.0" })],
    ["on without end", row("on", "granted", { ends_at: null })], ["none with an end", row("none", "none", { ends_at: "2027-01-04T09:00:00Z" })],
    ["ended without time", row("ended", "granted", { ended_at: null })], ["bad time", row("on", "granted", { ends_at: "soon" })],
    ["consent none with a time", { ...row("on"), consent: { state: "none", at: "2026-12-05T00:00:00Z" } }],
    ["granted without a time", { ...row("on"), consent: { state: "granted", at: null } }], ["no consent", { ...row("on"), consent: null }],
    ["null", null], ["array", []], ["string", "on"],
  ]) assert.equal(parseFreeTierTestRow(bad), null, label);
  // The wire form is strict: only the exact ISO Z form the Edge writes (Safari on iOS 15 parses it).
  const wire = parseFreeTierTestRow(row("on"));
  assert.deepEqual(parseFreeTierTestCapability(wire), wire);
  assert.equal(parseFreeTierTestCapability({ ...wire, endsAt: "2027-01-04T09:00:00.123456+00:00" }), null);
  assert.equal(parseFreeTierTestCapability({ ...wire, endsAt: "2027-01-04 09:00:00" }), null);
  assert.equal(parseFreeTierTestCapability(undefined), null);
});

test("free test mode without the learner's consent: Gemini is skipped (nothing held, nothing sent to Google) and the next provider answers", async () => {
  const h = harness({ env: ALL_KEYS, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: geminiFirst, mcy_ai_reserve_budget: args => args.p_provider === "gemini" ? consentRequired : null }) });
  const r = await h.handler(request());
  assert.equal(r.status, 200);
  assert.deepEqual(callsOf(h, "mcy_ai_reserve_budget").map(c => c.args.p_provider), ["gemini", "anthropic"]);
  assert.deepEqual(hosts(h), ["api.anthropic.com"], "no Gemini list or call");
  assert.deepEqual(callsOf(h, "mcy_ai_settle_budget").length, 1, "only the Anthropic hold is settled; the refused reserve held nothing");
  assert.equal(callsOf(h, READ).length, 0, "the read runs only for a free hold");
  const finish = finishOf(h); assert.equal(finish.p_status, "succeeded"); assert.equal(finish.p_model_id, CLAUDE);
});

test("Gemini alone, no learner consent: the learner gets the rule-based answer (503), no provider call, usage row code ai_free_tier_consent_required", async () => {
  const h = harness({ env: GEMINI_ONLY, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: geminiAlone, mcy_ai_begin_request: geminiBegin, mcy_ai_reserve_budget: consentRequired }) });
  assert.equal((await h.handler(request())).status, 503);
  assert.deepEqual(h.providerCalls, []); assert.deepEqual(h.modelCalls, []);
  assert.equal(callsOf(h, "mcy_ai_settle_budget").length, 0);
  const finish = finishOf(h); assert.equal(finish.p_status, "failed"); assert.equal(finish.p_error_code, "ai_free_tier_consent_required");
  assert.match(finish.p_error_code, /^[a-z0-9_]{1,60}$/, "fits ai_usage_events.error_code");
  // An Owner block on the other provider keeps its own code (the Owner's blocked-turn count reads it first).
  const both = harness({ env: { ...ALL_KEYS, OPENROUTER_API_KEY: "" }, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: geminiFirst, mcy_ai_begin_request: geminiBegin, mcy_ai_reserve_budget: args => args.p_provider === "gemini" ? consentRequired : pgError("PT412", "ai_provider_not_acknowledged") }) });
  assert.equal((await both.handler(request())).status, 503);
  assert.deepEqual(both.providerCalls, []);
  assert.equal(finishOf(both).p_error_code, "ai_provider_not_acknowledged");
});

test("paid mode needs no free-tier consent: a paid Gemini hold is called without reading the free-tier state", async () => {
  const h = harness({ env: GEMINI_ONLY, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: geminiAlone, mcy_ai_begin_request: geminiBegin, mcy_ai_reserve_budget: hold(false), [READ]: pgError("42883", "function does not exist") }) });
  assert.equal((await h.handler(request())).status, 200);
  assert.equal(callsOf(h, READ).length, 0);
  assert.equal(hosts(h).filter(x => x === "generativelanguage.googleapis.com").length, 1);
  assert.equal(finishOf(h).p_status, "succeeded");
});

test("free hold: the test and the learner's consent are re-read before Gemini is called; current consent calls, anything else releases and stops", async () => {
  const ok = harness({ env: GEMINI_ONLY, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: geminiAlone, mcy_ai_begin_request: geminiBegin, mcy_ai_reserve_budget: hold(true), [READ]: readOk(row("on")) }) });
  assert.equal((await ok.handler(request())).status, 200);
  assert.deepEqual(callsOf(ok, READ).map(c => c.args), [{ p_actor_id: ACTOR, p_key_fingerprint: fp(GEMINI_KEY), p_free_tier_ack_version: AI_FREE_TIER_ACK_TEXT_VERSION }]);
  assert.equal(finishOf(ok).p_status, "succeeded");

  for (const [label, answer] of [
    ["withdrawn after the reserve", readOk(row("on", "withdrawn"))], ["declined", readOk(row("on", "declined"))], ["older text", readOk(row("on", "stale"))],
    ["test ended", readOk(row("ended"))], ["no test for this key", readOk(row("none"))], ["read refused", pgError("42501", "service_role_required")],
    ["unreadable", readOk({ mode: "on" })],
  ]) {
    const h = harness({ env: GEMINI_ONLY, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: geminiAlone, mcy_ai_begin_request: geminiBegin, mcy_ai_reserve_budget: hold(true), [READ]: answer }) });
    const r = await h.handler(request());
    assert.equal(r.status, 409, label); assert.deepEqual(await r.json(), { error: "ai_context_changed" }, label);
    assert.equal(h.providerCalls.filter(c => !c.url.includes("/models?") && c.body).length, 0, `${label}: nothing sent to Google`);
    assert.deepEqual(callsOf(h, "mcy_ai_settle_budget").map(c => c.args.p_sent), [false], `${label}: the hold is released`);
    assert.equal(finishOf(h).p_error_code, "admission_changed", label);
  }
});

test("a Gemini hold without the free_tier flag is treated as free (fail closed): it is re-read, and without consent nothing is sent", async () => {
  const noFlag = args => { const h = hold(true)(args); delete h.data.free_tier; return h; };
  const h = harness({ env: GEMINI_ONLY, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: geminiAlone, mcy_ai_begin_request: geminiBegin, mcy_ai_reserve_budget: noFlag, [READ]: readOk(row("on", "none")) }) });
  const r = await h.handler(request());
  assert.equal(r.status, 409); assert.deepEqual(await r.json(), { error: "ai_context_changed" });
  assert.equal(callsOf(h, READ).length, 1, "the missing flag does not skip the re-read");
  assert.equal(h.providerCalls.filter(c => !c.url.includes("/models?") && c.body).length, 0, "nothing sent to Google");
  assert.deepEqual(callsOf(h, "mcy_ai_settle_budget").map(c => c.args.p_sent), [false]);
  assert.equal(finishOf(h).p_error_code, "admission_changed");
});

test("the consent text version agrees across both migrations and the Edge/client constant", async () => {
  const { readFileSync } = await import("node:fs");
  for (const file of ["supabase/migrations/20261205111355_ai_providers_and_budget.sql", "supabase/migrations/20261205111434_ai_free_tier_test_consent.sql"]) {
    const sql = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    const found = sql.match(/ai-free-tier-test-[a-z0-9.-]+/g) ?? [];
    for (const v of found) assert.equal(v.replace(/[.-]+$/, ""), AI_FREE_TIER_CONSENT_VERSION, `${file}: ${v}`);
    assert.ok(found.length > 0, `${file} names the version`);
  }
});

test("capability: pilot learners get freeTierTest from the read RPC (bound to the Gemini key and free-tier text); otherwise null; outside the pilot nothing", async () => {
  const on = harness({ env: ALL_KEYS, rpc: rpcs({ [READ]: readOk(row("on", "none")) }) });
  const body = await (await on.handler(request({ action: "capability" }))).json();
  assert.deepEqual(body.freeTierTest, { mode: "on", endsAt: "2027-01-04T09:00:00.123Z", endedAt: null, consent: { state: "none", at: null }, policyVersion: AI_FREE_TIER_CONSENT_VERSION });
  assert.deepEqual(callsOf(on, READ).map(c => c.args), [{ p_actor_id: ACTOR, p_key_fingerprint: fp(GEMINI_KEY), p_free_tier_ack_version: AI_FREE_TIER_ACK_TEXT_VERSION }]);
  assert.deepEqual(parseFreeTierTestCapability(body.freeTierTest), body.freeTierTest, "the client parser reads what the Edge writes");
  assert.equal(body.consentPolicyVersion, "ai-processing-review-1.0", "the main AI consent is unchanged");

  const noGemini = harness({ rpc: rpcs({ [READ]: readOk(row("on")) }) });
  assert.equal((await (await noGemini.handler(request({ action: "capability" }))).json()).freeTierTest, null);
  assert.equal(callsOf(noGemini, READ).length, 0, "no Gemini key: nothing to ask about");
  for (const answer of [pgError("42883", "function does not exist"), readOk({ mode: "on" })]) {
    const h = harness({ env: ALL_KEYS, rpc: rpcs({ [READ]: answer }) });
    assert.equal((await (await h.handler(request({ action: "capability" }))).json()).freeTierTest, null);
  }
  const outside = harness({ env: { ...ALL_KEYS, MCY_AI_PILOT_ACTORS: "[]" }, rpc: rpcs({ [READ]: readOk(row("on")) }) });
  const closed = await (await outside.handler(request({ action: "capability" }))).json();
  assert.equal("freeTierTest" in closed, false); assert.deepEqual(outside.calls, []);
});
