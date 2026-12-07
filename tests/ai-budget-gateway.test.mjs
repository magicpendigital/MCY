// S4 (plans/active/2026-12-05-ai-provider-gateway.md): the practice assistant wired to the budget and provider layer.
// Offline only: fake RPCs shaped like the draft migration 20261205111355 (NOT applied) and fake provider fetches; no
// network, no real key, no money amount. Live staging, real providers and concurrent requests stay CHƯA CHẠY.
import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { ACTOR, ATTEMPT, harness, request, REQUEST, SESSION } from "./fixtures/practice-harness.mjs";
import {
  AI_ACK_TEXT_VERSIONS, AI_FREE_TIER_ACK_TEXT_VERSION, AI_FREE_TIER_TEST_DAYS, ackCurrent, ackKindForDb, ackKindFromDb, ackTextVersionFor, anyProviderKey,
  freeTierAckVersionFor, freeTierTestWindow, ownerAckKinds, parsePriorityOrder, providerMode, providerRoutes, requiredAckKinds,
} from "../supabase/functions/_shared/aiProviderSelection.ts";
const DAY_MS = 24 * 60 * 60 * 1000;
import { AI_TURN_LIMITS, failoverStep, turnLimits, withDeadline, AiDeadlineError } from "../supabase/functions/_shared/aiFailover.ts";

const OPENROUTER_KEY = "fictional-provider-key";
const ANTHROPIC_KEY = "fixture-anthropic-key-never-real";
const GEMINI_KEY = "fixture-gemini-key-never-real";
const CLAUDE = "claude-fixture-model";
const GEMINI = "gemini-fixture-model";
const fp = key => createHash("sha256").update(key).digest("hex").slice(0, 12);
const ALL_KEYS = { ANTHROPIC_API_KEY: ANTHROPIC_KEY, GEMINI_API_KEY: GEMINI_KEY };
const names = h => h.calls.map(c => c.name);
const callsOf = (h, name) => h.calls.filter(c => c.name === name);
const finishOf = h => { const f = callsOf(h, "mcy_ai_finish_request"); assert.equal(f.length, 1, "exactly one usage finish"); return f[0].args; };
const pgError = (code, message) => ({ data: null, error: { code, message, details: null, hint: null } });
const priority = (providers, models = []) => ({ data: { providers, models, revision: 2, updated_at: "2026-12-04T00:00:00Z" }, error: null });
const decision = JSON.stringify({ status: "selected", sessionId: SESSION.id });
const capabilities = { structured_outputs: { supported: true }, thinking: { types: { disabled: { supported: true } } }, effort: { low: { supported: true } } };

/**
 * Fake provider network: Anthropic and Gemini catalogues and answers, OpenRouter answers. A behaviour is a string, or a
 * function of the requested model id (so two models of one provider can behave differently). Behaviours: ok, down (529 /
 * 503; Gemini 429), truncated, spend (402 credit exhausted), forbidden (Gemini 403), refused (Anthropic refusal), blocked
 * (Gemini block), badjson, list-down (the model catalogue answers 401, as for a rejected key).
 */
function providerNet({ anthropic = "ok", gemini = "ok", openrouter = "ok", anthropicModels = [CLAUDE], geminiModels = [GEMINI] } = {}) {
  const mode = (behaviour, model) => typeof behaviour === "function" ? behaviour(model) : behaviour;
  return async (url, init) => {
    if (url.startsWith("https://api.anthropic.com/v1/models")) {
      if (anthropic === "list-down") return Response.json({ type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }, { status: 401 });
      return Response.json({ data: anthropicModels.map(id => ({ id, display_name: `Fixture ${id}`, capabilities })), has_more: false });
    }
    if (url === "https://api.anthropic.com/v1/messages") {
      const model = JSON.parse(init.body).model;
      const m = mode(anthropic, model);
      if (m === "down") return Response.json({ type: "error", error: { type: "overloaded_error", message: "Overloaded" } }, { status: 529 });
      if (m === "spend") return Response.json({ type: "error", error: { type: "billing_error", message: "credit" } }, { status: 402 });
      const stop = m === "truncated" ? "max_tokens" : m === "refused" ? "refusal" : "end_turn";
      return Response.json({ id: "msg_fixture", type: "message", role: "assistant", model, content: [{ type: "text", text: m === "badjson" ? "not json" : decision }], stop_reason: stop, usage: { input_tokens: 70, output_tokens: 20 } });
    }
    if (url.startsWith("https://generativelanguage.googleapis.com/") && (init?.method ?? "GET") === "GET") {
      if (gemini === "list-down") return Response.json({ error: { code: 403 } }, { status: 403 });
      return Response.json({ models: geminiModels.map(id => ({ name: `models/${id}`, supportedGenerationMethods: ["generateContent"] })) });
    }
    if (url.startsWith("https://generativelanguage.googleapis.com/")) {
      const m = mode(gemini, decodeURIComponent(url.split("/models/")[1]?.split(":")[0] ?? ""));
      if (m === "down") return Response.json({ error: { code: 429, status: "RESOURCE_EXHAUSTED" } }, { status: 429 });
      if (m === "spend") return Response.json({ error: { code: 402 } }, { status: 402 });
      if (m === "forbidden") return Response.json({ error: { code: 403, status: "PERMISSION_DENIED" } }, { status: 403 });
      if (m === "blocked") return Response.json({ promptFeedback: { blockReason: "SAFETY" }, usageMetadata: { promptTokenCount: 60, candidatesTokenCount: 0, totalTokenCount: 60 } });
      return Response.json({ candidates: [{ content: { parts: [{ text: decision }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 60, candidatesTokenCount: 20, totalTokenCount: 80 } });
    }
    if (url === "https://openrouter.ai/api/v1/chat/completions") {
      const m = mode(openrouter, JSON.parse(init.body).model);
      if (m === "down") return Response.json({ error: { code: 503 } }, { status: 503 });
      if (m === "spend") return Response.json({ error: { code: 402 } }, { status: 402 });
      return Response.json({ model: "provider/model", usage: { prompt_tokens: 80, completion_tokens: 20 }, choices: [{ finish_reason: m === "truncated" ? "length" : "stop", message: { content: decision } }] });
    }
    throw new Error(`unexpected fetch ${url}`);
  };
}

/** Override only the RPCs named; everything else answers as the default harness does. */
function rpcs(map) {
  return (name, args) => (typeof map[name] === "function" ? map[name](args) : map[name]) ?? null;
}

test("S4 success: begin, order, reserve, call, settle with real usage, then finish; reserve carries bytes, fingerprint and text version", async () => {
  const h = harness();
  assert.equal((await h.handler(request())).status, 200);
  assert.deepEqual(names(h), ["mcy_ai_read_admission_state", "mcy_ai_begin_request", "mcy_ai_get_priority_order", "mcy_ai_reserve_budget", "mcy_ai_read_admission_state", "mcy_ai_settle_budget", "mcy_ai_read_admission_state", "mcy_ai_finish_request"]);
  const reserve = callsOf(h, "mcy_ai_reserve_budget")[0].args;
  const sent = h.providerCalls[0].body;
  const bytes = new TextEncoder().encode(sent.messages[0].content + sent.messages[1].content).length;
  // The attempt reserves under its own id, tied to the learner turn that begin_request admitted.
  assert.equal(callsOf(h, "mcy_ai_begin_request")[0].args.p_request_id, REQUEST);
  assert.deepEqual(reserve, { p_actor_id: callsOf(h, "mcy_ai_begin_request")[0].args.p_actor_id, p_request_id: ATTEMPT(1), p_turn_request_id: REQUEST, p_provider: "openrouter", p_model_id: "provider/model", p_prompt_bytes: bytes, p_key_fingerprint: fp(OPENROUTER_KEY), p_ack_version: AI_ACK_TEXT_VERSIONS.openrouter, p_free_tier_ack_version: null });
  assert.ok(bytes > sent.messages[1].content.length - 1, "UTF-8 bytes, not characters");
  assert.equal(JSON.stringify(h.calls).includes(OPENROUTER_KEY), false, "the key never reaches an RPC");
  assert.deepEqual(callsOf(h, "mcy_ai_settle_budget")[0].args, { p_actor_id: reserve.p_actor_id, p_request_id: reserve.p_request_id, p_sent: true, p_input_tokens: 80, p_output_tokens: 20 });
  const finish = finishOf(h); assert.equal(finish.p_status, "succeeded"); assert.equal(finish.p_model_id, "provider/model"); assert.equal(finish.p_error_code, null);
});

test("S4: the output cap returned by the reserve RPC is the one sent; an out-of-range or unreadable hold calls nothing and is released", async () => {
  const lower = harness({ rpc: rpcs({ mcy_ai_reserve_budget: args => ({ data: { request_id: args.p_request_id, provider: args.p_provider, model_id: args.p_model_id, max_output_tokens: 128, free_tier: false, status: "reserved", repeat: false }, error: null }) }) });
  assert.equal((await lower.handler(request())).status, 200);
  assert.equal(lower.providerCalls[0].body.max_tokens, 128, "config said 320; the reservation priced 128");
  const wide = harness({ rpc: rpcs({ mcy_ai_begin_request: { data: { enabled: true, version_no: 1, model_id: "provider/model", temperature: .3, max_output_tokens: 2048 }, error: null }, mcy_ai_reserve_budget: args => ({ data: { request_id: args.p_request_id, provider: args.p_provider, model_id: args.p_model_id, max_output_tokens: 2048, free_tier: false, status: "reserved", repeat: false }, error: null }) }) });
  assert.equal((await wide.handler(request())).status, 200);
  assert.equal(wide.providerCalls[0].body.max_tokens, 2048, "the S3 bound (2048) is accepted");
  for (const max of [4096, 32, "320", null, 320.5]) {
    const h = harness({ rpc: rpcs({ mcy_ai_reserve_budget: args => ({ data: { request_id: args.p_request_id, provider: args.p_provider, model_id: args.p_model_id, max_output_tokens: max, free_tier: false, status: "reserved", repeat: false }, error: null }) }) });
    const r = await h.handler(request());
    assert.equal(r.status, 503, String(max)); assert.equal(h.providerCalls.length, 0, String(max));
    const settle = callsOf(h, "mcy_ai_settle_budget"); assert.equal(settle.length, 1, String(max)); assert.equal(settle[0].args.p_sent, false); assert.equal(settle[0].args.p_input_tokens, null);
    assert.ok(names(h).indexOf("mcy_ai_settle_budget") < names(h).indexOf("mcy_ai_finish_request"), "settle before finish");
    assert.equal(finishOf(h).p_error_code, "ai_budget_unavailable");
  }
  const tooWideConfig = harness({ rpc: rpcs({ mcy_ai_begin_request: { data: { enabled: true, version_no: 1, model_id: "provider/model", temperature: .3, max_output_tokens: 4096 }, error: null } }) });
  assert.equal((await tooWideConfig.handler(request())).status, 503); assert.equal(tooWideConfig.providerCalls.length, 0); assert.equal(callsOf(tooWideConfig, "mcy_ai_reserve_budget").length, 0);
});

test("S4: budget exhausted (PT429) is a quiet temporary-unavailable answer with no provider call, no money text and a blocked-turn code", async () => {
  const h = harness({ env: ALL_KEYS, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: priority(["openrouter", "anthropic"], [{ provider: "anthropic", model_id: CLAUDE }]), mcy_ai_reserve_budget: pgError("PT429", "ai_budget_exhausted") }) });
  const r = await h.handler(request()); const text = await r.text();
  assert.equal(r.status, 503); assert.deepEqual(JSON.parse(text), { error: "ai_temporarily_unavailable" });
  for (const word of ["budget", "usd", "USD", "$", "micro", "cap", "exhausted"]) assert.equal(text.includes(word), false, word);
  assert.equal(h.providerCalls.length, 0); assert.equal(h.modelCalls.length, 0, "not even the model catalogue is read");
  assert.equal(callsOf(h, "mcy_ai_reserve_budget").length, 1, "the next provider is not tried on a budget refusal");
  assert.equal(callsOf(h, "mcy_ai_settle_budget").length, 0, "nothing was held");
  const finish = finishOf(h); assert.equal(finish.p_status, "failed"); assert.equal(finish.p_error_code, "ai_budget_exhausted");
});

test("Failover: a stale or missing price (PT412 ai_price_stale) holds nothing and calls nothing for that model; the next model is tried", async () => {
  // Owner 5/12 rule (replaces S4 "stop on a stale price"): the stale model is never called; the turn moves on.
  const order = priority(["openrouter", "anthropic"], [{ provider: "anthropic", model_id: CLAUDE }]);
  const h = harness({ env: ALL_KEYS, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: order, mcy_ai_reserve_budget: args => args.p_provider === "openrouter" ? pgError("PT412", "ai_price_stale") : null }) });
  assert.equal((await h.handler(request())).status, 200);
  assert.deepEqual(callsOf(h, "mcy_ai_reserve_budget").map(c => [c.args.p_provider, c.args.p_request_id]), [["openrouter", ATTEMPT(1)], ["anthropic", ATTEMPT(2)]]);
  assert.deepEqual(h.providerCalls.map(c => c.url), ["https://api.anthropic.com/v1/messages"], "the stale-priced model is never called");
  assert.deepEqual(callsOf(h, "mcy_ai_settle_budget").map(c => [c.args.p_request_id, c.args.p_sent]), [[ATTEMPT(2), true]], "nothing was held for the refused attempt");
  assert.equal(finishOf(h).p_status, "succeeded");
  // Every model stale: no call, no hold, the blocked-turn code is the price.
  const all = harness({ env: ALL_KEYS, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: order, mcy_ai_reserve_budget: pgError("PT412", "ai_price_stale") }) });
  assert.equal((await all.handler(request())).status, 503);
  assert.equal(all.providerCalls.length, 0); assert.equal(callsOf(all, "mcy_ai_reserve_budget").length, 2); assert.equal(callsOf(all, "mcy_ai_settle_budget").length, 0);
  assert.equal(finishOf(all).p_error_code, "ai_price_stale");
});

test("S4: a repeat, closed or conflicting reservation (PT409) and any other reserve failure never reach a provider", async () => {
  // Database refusals (with a SQLSTATE) committed nothing: no release either.
  // A second keyed provider is in the order: none of these refusals moves on to it (PT409 and the rest stop the turn).
  const order = priority(["openrouter", "anthropic"], [{ provider: "anthropic", model_id: CLAUDE }]);
  for (const result of [pgError("PT409", "request_closed"), pgError("PT409", "request_conflict"), pgError("PT409", "ai_model_not_selected"), pgError("PT409", "attempt_open"), pgError("PT409", "attempt_limit"), pgError("55000", "request_not_admitted"), pgError("22023", "invalid_request"), pgError("42501", "account_blocked"), pgError("PGRST202", "function not found")]) {
    const h = harness({ env: ALL_KEYS, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: order, mcy_ai_reserve_budget: result }) });
    assert.equal((await h.handler(request())).status, 503, result.error.message);
    assert.equal(h.providerCalls.length, 0, result.error.message); assert.equal(h.modelCalls.length, 0, result.error.message);
    assert.equal(callsOf(h, "mcy_ai_reserve_budget").length, 1, `${result.error.message}: no further attempt`);
    assert.equal(callsOf(h, "mcy_ai_settle_budget").length, 0, result.error.message);
    assert.match(finishOf(h).p_error_code, /^ai_budget_(conflict|unavailable)$/, result.error.message);
  }
  // A repeat returns the open hold of an earlier attempt: this attempt holds nothing of its own and calls nothing.
  const repeat = harness({ rpc: rpcs({ mcy_ai_reserve_budget: args => ({ data: { request_id: args.p_request_id, provider: args.p_provider, model_id: args.p_model_id, max_output_tokens: 320, status: "reserved", repeat: true }, error: null }) }) });
  assert.equal((await repeat.handler(request())).status, 503); assert.equal(repeat.providerCalls.length, 0);
  assert.equal(callsOf(repeat, "mcy_ai_settle_budget").length, 0, "the earlier attempt's hold is not released by this one");
});

test("S4: a reserve whose reply was lost (thrown, or an error without a code) calls nothing and releases a possible hold once, best effort", async () => {
  const lost = [
    ["thrown", name => { if (name === "mcy_ai_reserve_budget") throw new Error("socket hang up"); return null; }],
    ["uncoded", rpcs({ mcy_ai_reserve_budget: { data: null, error: { message: "TypeError: fetch failed", code: "" } } })],
    ["no code", rpcs({ mcy_ai_reserve_budget: { data: null, error: { message: "fetch failed" } } })],
  ];
  for (const [label, rpc] of lost) {
    const h = harness({ env: ALL_KEYS, fetchProvider: providerNet(), rpc: async (name, args) => {
      if (name === "mcy_ai_get_priority_order") return priority(["openrouter", "anthropic"], [{ provider: "anthropic", model_id: CLAUDE }]);
      return rpc(name, args);
    } });
    assert.equal((await h.handler(request())).status, 503, label);
    assert.equal(h.providerCalls.length, 0, label); assert.equal(h.modelCalls.length, 0, label);
    assert.deepEqual(callsOf(h, "mcy_ai_reserve_budget").map(c => c.args.p_provider), ["openrouter"], `${label}: the next provider is not tried`);
    const releases = callsOf(h, "mcy_ai_settle_budget").map(c => c.args);
    assert.deepEqual(releases, [{ p_actor_id: ACTOR, p_request_id: ATTEMPT(1), p_sent: false, p_input_tokens: null, p_output_tokens: null }], label);
    assert.equal(finishOf(h).p_error_code, "ai_budget_unavailable", label);
    const order = names(h);
    assert.ok(order.indexOf("mcy_ai_settle_budget") < order.indexOf("mcy_ai_finish_request"), `${label}: release before finish`);
  }
  // The best-effort release itself failing (thrown or refused as reservation_not_found) changes nothing for the learner.
  for (const settleResult of [() => { throw new Error("down"); }, () => pgError("22023", "reservation_not_found")]) {
    const h = harness({ rpc: (name, args) => {
      if (name === "mcy_ai_reserve_budget") throw new Error("socket hang up");
      if (name === "mcy_ai_settle_budget") return settleResult(args);
      return null;
    } });
    const response = await h.handler(request());
    assert.equal(response.status, 503); assert.deepEqual(await response.json(), { error: "ai_temporarily_unavailable" });
    assert.equal(callsOf(h, "mcy_ai_settle_budget").length, 1, "never retried");
    assert.equal(finishOf(h).p_error_code, "ai_budget_unavailable");
  }
});

test("S4: a skipped unacknowledged provider does not leave its code on a request that fails later for another reason", async () => {
  const order = priority(["gemini", "anthropic"], [{ provider: "gemini", model_id: GEMINI }, { provider: "anthropic", model_id: CLAUDE }]);
  let reserveSeen = false;
  const h = harness({ env: ALL_KEYS, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: order, mcy_ai_reserve_budget: () => { reserveSeen = true; return pgError("PT412", "ai_provider_not_acknowledged"); } }) });
  // Reading the next provider's key throws (an unexpected runtime fault) after Gemini was skipped.
  const read = h.env.get.bind(h.env);
  h.env.get = name => { if (reserveSeen && name === "ANTHROPIC_API_KEY") throw new Error("env fault"); return read(name); };
  assert.equal((await h.handler(request())).status, 503);
  assert.equal(h.providerCalls.length, 0);
  assert.equal(finishOf(h).p_error_code, "request_failed");
});

test("S4 selection: the Owner's order is followed; a provider without a key is skipped; a missing acknowledgement moves to the next provider before any call", async () => {
  const order = priority(["gemini", "anthropic", "openrouter"], [{ provider: "gemini", model_id: GEMINI }, { provider: "anthropic", model_id: CLAUDE }]);
  const h = harness({ env: ALL_KEYS, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: order, mcy_ai_reserve_budget: args => args.p_provider === "gemini" ? pgError("PT412", "ai_provider_not_acknowledged") : null }) });
  assert.equal((await h.handler(request())).status, 200);
  const reserves = callsOf(h, "mcy_ai_reserve_budget").map(c => c.args);
  assert.deepEqual(reserves.map(a => [a.p_provider, a.p_model_id]), [["gemini", GEMINI], ["anthropic", CLAUDE]]);
  assert.equal(reserves[0].p_key_fingerprint, fp(GEMINI_KEY)); assert.equal(reserves[0].p_ack_version, AI_ACK_TEXT_VERSIONS.gemini);
  assert.equal(reserves[1].p_key_fingerprint, fp(ANTHROPIC_KEY)); assert.equal(reserves[1].p_ack_version, AI_ACK_TEXT_VERSIONS.anthropic);
  assert.deepEqual(h.providerCalls.map(c => c.url), ["https://api.anthropic.com/v1/messages"], "only the chosen provider is called");
  assert.equal("temperature" in h.providerCalls[0].body, false, "Anthropic gets no sampling parameter");
  assert.equal(h.providerCalls[0].body.max_tokens, 320);
  assert.equal(finishOf(h).p_model_id, CLAUDE);
  assert.deepEqual(callsOf(h, "mcy_ai_settle_budget")[0].args.p_sent, true);

  // No Gemini key: Gemini is skipped without a reservation.
  const noGemini = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY }, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: order }) });
  assert.equal((await noGemini.handler(request())).status, 200);
  assert.deepEqual(callsOf(noGemini, "mcy_ai_reserve_budget").map(c => c.args.p_provider), ["anthropic"]);

  // Nobody acknowledged: every keyed provider is checked once, nothing is called, the turn counts as blocked.
  const none = harness({ env: ALL_KEYS, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: order, mcy_ai_reserve_budget: pgError("PT412", "ai_provider_not_acknowledged") }) });
  assert.equal((await none.handler(request())).status, 503);
  assert.deepEqual(callsOf(none, "mcy_ai_reserve_budget").map(c => c.args.p_provider), ["gemini", "anthropic", "openrouter"]);
  assert.equal(none.providerCalls.length, 0); assert.equal(finishOf(none).p_error_code, "ai_provider_not_acknowledged");
});

// Gemini test mode (Owner 5/12): a hold as the draft reserve RPC answers it in free mode (0 micro-USD, free_tier true).
// Whether a turn may run free is decided by the database alone (free_tier_test current for this key and text AND a free
// 0/0 price row); Edge only offers the free-tier text version for Gemini.
const freeHold = args => ({ data: { request_id: args.p_request_id, budget_day: "2026-10-10", provider: args.p_provider, model_id: args.p_model_id, max_output_tokens: 320, reserved_micro_usd: 0, free_tier: true, status: "reserved", usage_missing: false, settled_micro_usd: null, input_tokens: null, output_tokens: null, repeat: false }, error: null });
// Before a free hold is called, Edge re-reads the test mode and the learner's free-tier consent (AI6): on, granted.
const FREE_ON = { mcy_ai_read_free_tier_test_state: { data: { mode: "on", ends_at: "2027-01-04T09:00:00+00:00", ended_at: null, policy_version: "ai-free-tier-test-review-1.0", consent: { state: "granted", at: "2026-12-05T09:00:00+00:00" } }, error: null } };
const geminiFirst = priority(["gemini", "anthropic"], [{ provider: "gemini", model_id: GEMINI }, { provider: "anthropic", model_id: CLAUDE }]);

test("Gemini test mode: Gemini's reserve also offers the free-tier text version (other providers null); a free hold is called, settled and finished like any other", async () => {
  const h = harness({ env: ALL_KEYS, fetchProvider: providerNet(), rpc: rpcs({ ...FREE_ON, mcy_ai_get_priority_order: geminiFirst, mcy_ai_reserve_budget: args => args.p_provider === "gemini" ? freeHold(args) : null }) });
  assert.equal((await h.handler(request())).status, 200);
  const reserves = callsOf(h, "mcy_ai_reserve_budget").map(c => c.args);
  assert.equal(reserves.length, 1);
  assert.deepEqual([reserves[0].p_provider, reserves[0].p_key_fingerprint, reserves[0].p_ack_version, reserves[0].p_free_tier_ack_version],
    ["gemini", fp(GEMINI_KEY), AI_ACK_TEXT_VERSIONS.gemini, AI_FREE_TIER_ACK_TEXT_VERSION]);
  assert.deepEqual(h.providerCalls.map(c => new URL(c.url).hostname), ["generativelanguage.googleapis.com"]);
  // Free requests are still settled with their usage (the ledger counts the request at 0) and finished.
  assert.deepEqual(callsOf(h, "mcy_ai_settle_budget").map(c => c.args), [{ p_actor_id: ACTOR, p_request_id: reserves[0].p_request_id, p_sent: true, p_input_tokens: 60, p_output_tokens: 20 }]);
  const finish = finishOf(h); assert.equal(finish.p_status, "succeeded"); assert.equal(finish.p_model_id, GEMINI);

  const anthropic = harness({ env: ALL_KEYS, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: priority(["anthropic"], [{ provider: "anthropic", model_id: CLAUDE }]) }) });
  assert.equal((await anthropic.handler(request())).status, 200);
  assert.equal(callsOf(anthropic, "mcy_ai_reserve_budget")[0].args.p_free_tier_ack_version, null, "only Gemini has a free-tier mode");

  // The database refusing the mode (no current acknowledgement, or a price row of the other mode) calls nothing on Gemini.
  for (const refusal of [pgError("PT412", "ai_provider_not_acknowledged"), pgError("PT412", "ai_price_stale")]) {
    const refused = harness({ env: ALL_KEYS, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: geminiFirst, mcy_ai_reserve_budget: args => args.p_provider === "gemini" ? refusal : null }) });
    assert.equal((await refused.handler(request())).status, 200, refusal.error.message);
    assert.deepEqual(refused.providerCalls.map(c => new URL(c.url).hostname), ["api.anthropic.com"], refusal.error.message);
  }
});

test("Gemini test mode: a free-tier 429 or 403 from Google is an ordinary provider_unavailable; the attempt is settled as sent and the turn moves on in the Owner's order", async () => {
  for (const behaviour of ["down", "forbidden"]) {
    const h = harness({ env: ALL_KEYS, fetchProvider: providerNet({ gemini: behaviour }), rpc: rpcs({ ...FREE_ON, mcy_ai_get_priority_order: geminiFirst, mcy_ai_reserve_budget: args => args.p_provider === "gemini" ? freeHold(args) : null }) });
    assert.equal((await h.handler(request())).status, 200, behaviour);
    assert.deepEqual(callsOf(h, "mcy_ai_reserve_budget").map(c => c.args.p_provider), ["gemini", "anthropic"], behaviour);
    assert.deepEqual(callsOf(h, "mcy_ai_settle_budget").map(c => c.args.p_sent), [true, true], behaviour);
    assert.deepEqual(h.providerCalls.map(c => new URL(c.url).hostname), ["generativelanguage.googleapis.com", "api.anthropic.com"], behaviour);
    assert.equal(finishOf(h).p_model_id, CLAUDE, behaviour);
  }
  // Gemini alone: the turn ends with the rule-based answer and the failure code, never a retry of the same free call.
  const alone = harness({ env: { GEMINI_API_KEY: GEMINI_KEY, OPENROUTER_API_KEY: "" }, fetchProvider: providerNet({ gemini: "down" }), rpc: rpcs({ ...FREE_ON, mcy_ai_get_priority_order: priority(["gemini"], [{ provider: "gemini", model_id: GEMINI }]), mcy_ai_reserve_budget: freeHold, mcy_ai_begin_request: { data: { enabled: true, version_no: 1, provider: "gemini", model_id: GEMINI, temperature: .3, max_output_tokens: 320 }, error: null } }) });
  assert.equal((await alone.handler(request())).status, 503);
  assert.equal(alone.providerCalls.length, 1); assert.equal(finishOf(alone).p_error_code, "provider_unavailable");
});

test("Gemini test mode works only for the pilot group: an account outside MCY_AI_PILOT_ACTORS gets no admission, no reservation and no provider call", async () => {
  const OTHER = "22222222-2222-4222-8222-222222222222";
  const env = { GEMINI_API_KEY: GEMINI_KEY, OPENROUTER_API_KEY: "" };
  const freeEverything = rpcs({ ...FREE_ON, mcy_ai_get_priority_order: priority(["gemini"], [{ provider: "gemini", model_id: GEMINI }]), mcy_ai_reserve_budget: freeHold });
  for (const [label, options] of [
    ["another account in the pilot list", { env: { ...env, MCY_AI_PILOT_ACTORS: JSON.stringify([OTHER]) } }],
    ["an empty pilot list", { env: { ...env, MCY_AI_PILOT_ACTORS: "[]" } }],
    ["no pilot list", { env: { ...env, MCY_AI_PILOT_ACTORS: undefined } }],
    ["a signed-in account that is not in the list", { env, user: { id: OTHER, email_confirmed_at: "2026-01-01T00:00:00Z" } }],
  ]) {
    const h = harness({ ...options, fetchProvider: providerNet(), rpc: freeEverything });
    const r = await h.handler(request());
    assert.equal(r.status, 404, label); assert.deepEqual(await r.json(), { error: "ai_temporarily_unavailable" }, label);
    assert.deepEqual(h.calls, [], `${label}: no RPC at all`); assert.deepEqual(h.providerCalls, [], label); assert.deepEqual(h.modelCalls, [], label);
    const capability = await harness({ ...options, fetchProvider: providerNet(), rpc: freeEverything }).handler(request({ action: "capability" }));
    assert.equal((await capability.json()).available, false, label);
  }
  // Control: the same setup for a pilot account runs the free Gemini attempt.
  const pilot = harness({ env, fetchProvider: providerNet(), rpc: freeEverything });
  assert.equal((await pilot.handler(request())).status, 200);
  assert.deepEqual(callsOf(pilot, "mcy_ai_reserve_budget").map(c => c.args.p_free_tier_ack_version), [AI_FREE_TIER_ACK_TEXT_VERSION]);
});

test("Gemini test mode: providerMode mirrors the reserve RPC (paid first, free only with its own text, bound to the key)", () => {
  const FP = fp(GEMINI_KEY);
  // Status rows as the database returns them; a free_tier_test row recorded one day ago is current (30 days, see below).
  const at = Date.now() - DAY_MS;
  const ack = (provider, ack_kind, text_version, key_fingerprint = FP) => ({ provider, ack_kind, text_version, key_fingerprint,
    acknowledged_at: new Date(at).toISOString(), expires_at: ack_kind === "free_tier_test" ? new Date(at + 30 * DAY_MS).toISOString() : null, expired: false });
  const privacy = ack("gemini", "privacy", AI_ACK_TEXT_VERSIONS.gemini);
  const paid = ack("gemini", "paid_project", AI_ACK_TEXT_VERSIONS.gemini);
  const free = ack("gemini", "free_tier_test", AI_FREE_TIER_ACK_TEXT_VERSION);
  assert.equal(providerMode("gemini", [privacy, paid], FP), "paid");
  assert.equal(providerMode("gemini", [privacy, free], FP), "free_test");
  assert.equal(providerMode("gemini", [privacy, paid, free], FP), "paid", "paid wins, as in reserve");
  assert.equal(providerMode("gemini", [privacy], FP), "none");
  assert.equal(providerMode("gemini", [free, paid], FP), "none", "privacy is always required");
  assert.equal(providerMode("gemini", [privacy, free], null), "none", "no key, no mode");
  assert.equal(providerMode("gemini", [privacy, ack("gemini", "free_tier_test", AI_FREE_TIER_ACK_TEXT_VERSION, "0123456789ab")], FP), "none", "another key");
  assert.equal(providerMode("gemini", [privacy, ack("gemini", "free_tier_test", AI_ACK_TEXT_VERSIONS.gemini)], FP), "none", "the paid text does not count for free mode");
  assert.equal(providerMode("gemini", [privacy, ack("gemini", "paid_project", AI_FREE_TIER_ACK_TEXT_VERSION)], FP), "none", "the free text does not count for paid mode");
  const AFP = fp(ANTHROPIC_KEY);
  assert.equal(providerMode("anthropic", [ack("anthropic", "privacy", AI_ACK_TEXT_VERSIONS.anthropic, AFP)], AFP), "paid");
  assert.equal(providerMode("anthropic", [ack("anthropic", "free_tier_test", AI_FREE_TIER_ACK_TEXT_VERSION, AFP)], AFP), "none");
  assert.equal(providerMode("anthropic", [ack("anthropic", "privacy", "anthropic-ack-older", AFP)], AFP), "none");
  assert.equal(providerMode("openrouter", [null, "x", ack("gemini", "privacy", AI_ACK_TEXT_VERSIONS.openrouter)], FP), "none");
});

test("Gemini test mode expires 30 days after it was recorded (Owner 4/12): providerMode is 'none' once expired, the window fails closed, paid mode never expires", () => {
  assert.equal(AI_FREE_TIER_TEST_DAYS, 30);
  const FP = fp(GEMINI_KEY);
  const T0 = Date.parse("2026-12-04T10:00:00Z");
  const row = (ack_kind, text_version, over = {}) => ({ provider: "gemini", ack_kind, text_version, key_fingerprint: FP, acknowledged_at: new Date(T0).toISOString(),
    expires_at: ack_kind === "free_tier_test" ? new Date(T0 + 30 * DAY_MS).toISOString() : null, expired: false, ...over });
  const privacy = row("privacy", AI_ACK_TEXT_VERSIONS.gemini);
  const free = row("free_tier_test", AI_FREE_TIER_ACK_TEXT_VERSION);
  // Day 29 and the last millisecond: current. Day 30 exactly and later: expired (the database uses the same "> now" rule).
  for (const [label, now, mode] of [["day 0", T0, "free_test"], ["day 29", T0 + 29 * DAY_MS, "free_test"], ["last ms", T0 + 30 * DAY_MS - 1, "free_test"],
    ["day 30", T0 + 30 * DAY_MS, "none"], ["day 45", T0 + 45 * DAY_MS, "none"]]) {
    assert.equal(providerMode("gemini", [privacy, free], FP, now), mode, label);
    assert.deepEqual(freeTierTestWindow([privacy, free], FP, now), { expiresAt: "2027-01-03T10:00:00.000Z", expired: mode === "none" }, label);
    assert.equal(ackCurrent("gemini", "free_tier_test", [privacy, free], FP, now), mode !== "none", label);
  }
  const day1 = T0 + DAY_MS;
  // The database flag wins even when the clocks disagree; a missing or unreadable field is expired (fail closed).
  for (const [label, over] of [["database says expired", { expired: true }], ["expired missing", { expired: undefined }], ["expired not boolean", { expired: "false" }],
    ["expires_at missing", { expires_at: undefined }], ["expires_at unreadable", { expires_at: "next month" }], ["database expiry passed", { expires_at: new Date(day1 - 1).toISOString() }],
    ["acknowledged_at missing", { acknowledged_at: null }], ["Edge rule: recorded 31 days before", { acknowledged_at: new Date(day1 - 31 * DAY_MS).toISOString() }]]) {
    assert.equal(providerMode("gemini", [privacy, row("free_tier_test", AI_FREE_TIER_ACK_TEXT_VERSION, over)], FP, day1), "none", label);
    assert.equal(freeTierTestWindow([privacy, row("free_tier_test", AI_FREE_TIER_ACK_TEXT_VERSION, over)], FP, day1).expired, true, label);
  }
  // The shown end is the earlier of the database's and Edge's: never a later date than the one enforced.
  const later = row("free_tier_test", AI_FREE_TIER_ACK_TEXT_VERSION, { expires_at: new Date(T0 + 40 * DAY_MS).toISOString() });
  assert.deepEqual(freeTierTestWindow([privacy, later], FP, T0 + 31 * DAY_MS), { expiresAt: "2027-01-03T10:00:00.000Z", expired: true });
  const earlier = row("free_tier_test", AI_FREE_TIER_ACK_TEXT_VERSION, { expires_at: new Date(T0 + 20 * DAY_MS).toISOString() });
  assert.deepEqual(freeTierTestWindow([privacy, earlier], FP, T0 + 21 * DAY_MS), { expiresAt: new Date(T0 + 20 * DAY_MS).toISOString(), expired: true });
  assert.deepEqual(freeTierTestWindow([privacy, row("free_tier_test", AI_FREE_TIER_ACK_TEXT_VERSION, { expires_at: "x", acknowledged_at: "y" })], FP, T0), { expiresAt: null, expired: true });
  // No free-tier row for this key and text: nothing to expire.
  assert.deepEqual(freeTierTestWindow([privacy], FP, day1), { expiresAt: null, expired: false });
  assert.deepEqual(freeTierTestWindow([privacy, free], "0123456789ab", day1), { expiresAt: null, expired: false });
  assert.deepEqual(freeTierTestWindow([privacy, row("free_tier_test", AI_ACK_TEXT_VERSIONS.gemini)], FP, day1), { expiresAt: null, expired: false });
  // Paid mode and privacy never expire, however old.
  const years = T0 + 3 * 365 * DAY_MS;
  assert.equal(providerMode("gemini", [privacy, row("paid_project", AI_ACK_TEXT_VERSIONS.gemini)], FP, years), "paid");
  assert.equal(providerMode("anthropic", [{ ...privacy, provider: "anthropic", text_version: AI_ACK_TEXT_VERSIONS.anthropic, key_fingerprint: fp(ANTHROPIC_KEY) }], fp(ANTHROPIC_KEY), years), "paid");
});

test("Gemini test mode length: the migration's constant and Edge's pre-filter are the same 30 days", async () => {
  const { readFile } = await import("node:fs/promises");
  const sql = await readFile(new URL("../supabase/migrations/20261205111355_ai_providers_and_budget.sql", import.meta.url), "utf8");
  const body = /create function private\.mcy_ai_free_tier_test_expires_at\(p_acknowledged_at timestamptz\)[\s\S]*?\$\$([\s\S]*?)\$\$;/.exec(sql);
  assert.ok(body, "the expiry helper exists");
  assert.equal(body[1].trim(), "select p_acknowledged_at + interval '720 hours'");
  assert.equal(AI_FREE_TIER_TEST_DAYS * 24, 720);
});

test("Gemini test mode expired: the reserve RPC refuses with ai_provider_not_acknowledged, so the turn skips every Gemini model and goes to the next provider; Gemini is never called", async () => {
  const GEMINI2 = "gemini-fixture-model-two";
  const order = priority(["gemini", "anthropic"], [{ provider: "gemini", model_id: GEMINI }, { provider: "gemini", model_id: GEMINI2 }, { provider: "anthropic", model_id: CLAUDE }]);
  // As the draft database answers after day 30: free-tier text offered, no current mode, refused before the price check.
  const h = harness({ env: ALL_KEYS, fetchProvider: providerNet({ geminiModels: [GEMINI, GEMINI2] }),
    rpc: rpcs({ mcy_ai_get_priority_order: order, mcy_ai_reserve_budget: args => args.p_provider === "gemini" ? pgError("PT412", "ai_provider_not_acknowledged") : null }) });
  assert.equal((await h.handler(request())).status, 200);
  const reserves = callsOf(h, "mcy_ai_reserve_budget").map(c => c.args);
  assert.deepEqual(reserves.map(a => [a.p_provider, a.p_model_id]), [["gemini", GEMINI], ["anthropic", CLAUDE]], "the second Gemini model is skipped too");
  assert.equal(reserves[0].p_free_tier_ack_version, AI_FREE_TIER_ACK_TEXT_VERSION);
  assert.equal(h.providerCalls.some(c => c.url.includes("googleapis")), false, "Gemini is never called");
  assert.deepEqual(h.providerCalls.map(c => new URL(c.url).hostname), ["api.anthropic.com"]);
  assert.equal(callsOf(h, "mcy_ai_settle_budget").length, 1, "only the Anthropic hold is settled; the refusal held nothing");
  const finish = finishOf(h); assert.equal(finish.p_status, "succeeded"); assert.equal(finish.p_error_code, null);
  // Gemini alone and expired: nothing is called, the learner gets the rule-based answer path (503), the turn is blocked.
  const alone = harness({ env: ALL_KEYS, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: priority(["gemini"], [{ provider: "gemini", model_id: GEMINI }]),
    mcy_ai_reserve_budget: pgError("PT412", "ai_provider_not_acknowledged") }) });
  assert.equal((await alone.handler(request())).status, 503);
  assert.equal(alone.providerCalls.length, 0);
  assert.equal(finishOf(alone).p_error_code, "ai_provider_not_acknowledged");
});

test("S4 selection: an ownerless or empty order uses the configured pair (OpenRouter as before); a configured provider outside the order comes last; a broken order fails closed", async () => {
  for (const data of [null, { providers: [], models: [] }, { providers: ["openrouter"], models: [], revision: 1 }]) {
    const h = harness({ rpc: rpcs({ mcy_ai_get_priority_order: { data, error: null } }) });
    assert.equal((await h.handler(request())).status, 200, JSON.stringify(data));
    assert.deepEqual(callsOf(h, "mcy_ai_reserve_budget").map(c => [c.args.p_provider, c.args.p_model_id]), [["openrouter", "provider/model"]]);
  }
  // Configured Anthropic, order still the default, only an Anthropic key: the configured pair is used.
  const anthropicConfig = { data: { enabled: true, version_no: 1, provider: "anthropic", model_id: CLAUDE, temperature: .3, max_output_tokens: 320 }, error: null };
  const h = harness({ env: { OPENROUTER_API_KEY: "", ANTHROPIC_API_KEY: ANTHROPIC_KEY }, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_begin_request: anthropicConfig }) });
  assert.equal((await h.handler(request())).status, 200, "the spend gate opens on any provider key");
  assert.deepEqual(h.providerCalls.map(c => c.url), ["https://api.anthropic.com/v1/messages"]);
  // An order whose own providers have no valid model falls through to the configured pair.
  const fallThrough = harness({ env: ALL_KEYS, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_begin_request: anthropicConfig, mcy_ai_get_priority_order: priority(["gemini"], [{ provider: "gemini", model_id: "not-a-gemini-id" }]) }) });
  assert.equal((await fallThrough.handler(request())).status, 200);
  assert.deepEqual(callsOf(fallThrough, "mcy_ai_reserve_budget").map(c => c.args.p_provider), ["anthropic"]);
  for (const result of [{ data: null, error: { message: "boom" } }, { data: { providers: ["openai"], models: [] }, error: null }, { data: { providers: "openrouter" }, error: null }, { data: { providers: ["openrouter"], models: [{ provider: "openrouter" }] }, error: null }]) {
    const broken = harness({ rpc: rpcs({ mcy_ai_get_priority_order: result }) });
    assert.equal((await broken.handler(request())).status, 503, JSON.stringify(result));
    assert.equal(callsOf(broken, "mcy_ai_reserve_budget").length, 0); assert.equal(broken.providerCalls.length, 0);
    assert.equal(finishOf(broken).p_error_code, "ai_priority_unavailable");
  }
  // A configured provider whose key is missing and nothing else keyed: no reservation, no call.
  const keyless = harness({ env: { GEMINI_API_KEY: GEMINI_KEY }, rpc: rpcs({ mcy_ai_begin_request: anthropicConfig }) });
  assert.equal((await keyless.handler(request())).status, 503); assert.equal(callsOf(keyless, "mcy_ai_reserve_budget").length, 0);
  assert.equal(finishOf(keyless).p_error_code, "ai_provider_not_configured");
  for (const provider of ["openai", "", 1]) {
    const bad = harness({ rpc: rpcs({ mcy_ai_begin_request: { data: { enabled: true, version_no: 1, provider, model_id: "provider/model", temperature: .3, max_output_tokens: 320 }, error: null } }) });
    assert.equal((await bad.handler(request())).status, 503); assert.equal(callsOf(bad, "mcy_ai_get_priority_order").length, 0); assert.equal(finishOf(bad).p_error_code, "ai_config_invalid");
  }
});

// ---- Automatic failover (Owner 5/12, plan "Quy tắc tự chuyển"). Replaces the S4 test "no failover", whose rule the
// Owner withdrew: a failed provider is now followed by the next model / provider, under the same money rules.

const ANTHROPIC_FIRST = priority(["anthropic", "openrouter"], [{ provider: "anthropic", model_id: CLAUDE }]);
const CLAUDE_2 = "claude-fixture-model-two";
const TWO_CLAUDES = priority(["anthropic", "openrouter"], [{ provider: "anthropic", model_id: CLAUDE }, { provider: "anthropic", model_id: CLAUDE_2 }]);
/** Every reserve and settle in call order, as [rpc, attempt id, provider or sent]. */
const money = h => h.calls.filter(c => c.name === "mcy_ai_reserve_budget" || c.name === "mcy_ai_settle_budget").map(c => c.name === "mcy_ai_reserve_budget" ? ["reserve", c.args.p_request_id, c.args.p_provider, c.args.p_model_id] : ["settle", c.args.p_request_id, c.args.p_sent]);
const providerUrls = h => h.providerCalls.map(c => c.url === "https://api.anthropic.com/v1/messages" ? `anthropic:${c.body.model}` : c.url.startsWith("https://generativelanguage") ? "gemini" : "openrouter");

test("Failover: first try succeeds; one attempt, one hold, one settle, one usage row; nothing else is touched", async () => {
  const h = harness({ env: ALL_KEYS, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: TWO_CLAUDES }) });
  assert.equal((await h.handler(request())).status, 200);
  assert.deepEqual(money(h), [["reserve", ATTEMPT(1), "anthropic", CLAUDE], ["settle", ATTEMPT(1), true]]);
  assert.deepEqual(providerUrls(h), [`anthropic:${CLAUDE}`]);
  assert.equal(callsOf(h, "mcy_ai_begin_request").length, 1); assert.equal(finishOf(h).p_status, "succeeded");
});

test("Failover: a provider error moves on; the sent attempt is settled at worst case before the next one reserves", async () => {
  const h = harness({ env: ALL_KEYS, fetchProvider: providerNet({ anthropic: "down" }), rpc: rpcs({ mcy_ai_get_priority_order: ANTHROPIC_FIRST }) });
  assert.equal((await h.handler(request())).status, 200);
  assert.deepEqual(providerUrls(h), [`anthropic:${CLAUDE}`, "openrouter"]);
  assert.deepEqual(money(h), [["reserve", ATTEMPT(1), "anthropic", CLAUDE], ["settle", ATTEMPT(1), true], ["reserve", ATTEMPT(2), "openrouter", "provider/model"], ["settle", ATTEMPT(2), true]]);
  const settles = callsOf(h, "mcy_ai_settle_budget").map(c => c.args);
  assert.equal(settles[0].p_input_tokens, null, "529 without usage: the first hold stays at the worst case");
  assert.equal(settles[1].p_input_tokens, 80);
  for (const reserve of callsOf(h, "mcy_ai_reserve_budget")) assert.equal(reserve.args.p_turn_request_id, REQUEST, "every attempt is tied to the one learner turn");
  const finish = finishOf(h); assert.equal(finish.p_status, "succeeded"); assert.equal(finish.p_model_id, "provider/model"); assert.equal(finish.p_request_id, REQUEST);
  assert.equal(callsOf(h, "mcy_ai_begin_request").length, 1);
});

test("Failover: next model of the same provider on unavailable, truncated, unreadable output or a model missing from the live list", async () => {
  for (const [label, first] of [["529 overload", "down"], ["truncated", "truncated"], ["unreadable output", "badjson"]]) {
    const h = harness({ env: ALL_KEYS, fetchProvider: providerNet({ anthropic: m => m === CLAUDE ? first : "ok", anthropicModels: [CLAUDE, CLAUDE_2] }), rpc: rpcs({ mcy_ai_get_priority_order: TWO_CLAUDES }) });
    assert.equal((await h.handler(request())).status, 200, label);
    assert.deepEqual(providerUrls(h), [`anthropic:${CLAUDE}`, `anthropic:${CLAUDE_2}`], label);
    assert.deepEqual(money(h), [["reserve", ATTEMPT(1), "anthropic", CLAUDE], ["settle", ATTEMPT(1), true], ["reserve", ATTEMPT(2), "anthropic", CLAUDE_2], ["settle", ATTEMPT(2), true]], label);
    assert.equal(finishOf(h).p_model_id, CLAUDE_2, label);
  }
  // The first model is not in the live list: its hold is released (never sent) and the second model is used.
  const unlisted = harness({ env: ALL_KEYS, fetchProvider: providerNet({ anthropicModels: [CLAUDE_2] }), rpc: rpcs({ mcy_ai_get_priority_order: TWO_CLAUDES }) });
  assert.equal((await unlisted.handler(request())).status, 200);
  assert.deepEqual(providerUrls(unlisted), [`anthropic:${CLAUDE_2}`]);
  assert.deepEqual(money(unlisted), [["reserve", ATTEMPT(1), "anthropic", CLAUDE], ["settle", ATTEMPT(1), false], ["reserve", ATTEMPT(2), "anthropic", CLAUDE_2], ["settle", ATTEMPT(2), true]]);
  // Known missing from the list already read this turn: not even reserved.
  const known = harness({ env: ALL_KEYS, fetchProvider: providerNet({ anthropic: m => m === CLAUDE ? "down" : "ok", anthropicModels: [CLAUDE] }), rpc: rpcs({ mcy_ai_get_priority_order: TWO_CLAUDES }) });
  assert.equal((await known.handler(request())).status, 200);
  assert.deepEqual(money(known).filter(m => m[0] === "reserve").map(m => m[3]), [CLAUDE, "provider/model"], "the unlisted second Claude is skipped without a hold");
  assert.equal(known.modelCalls.length, 1, "each provider's live list is read once per turn (OpenRouter here)");
});

test("Failover: a provider-level failure (spend limit, unreadable model list) skips that provider's other models", async () => {
  const spend = harness({ env: ALL_KEYS, fetchProvider: providerNet({ anthropic: "spend", anthropicModels: [CLAUDE, CLAUDE_2] }), rpc: rpcs({ mcy_ai_get_priority_order: TWO_CLAUDES }) });
  assert.equal((await spend.handler(request())).status, 200);
  assert.deepEqual(providerUrls(spend), [`anthropic:${CLAUDE}`, "openrouter"], "the second Claude is not tried after a spend limit");
  assert.deepEqual(money(spend), [["reserve", ATTEMPT(1), "anthropic", CLAUDE], ["settle", ATTEMPT(1), true], ["reserve", ATTEMPT(2), "openrouter", "provider/model"], ["settle", ATTEMPT(2), true]]);

  const listDown = harness({ env: ALL_KEYS, fetchProvider: providerNet({ anthropic: "list-down" }), rpc: rpcs({ mcy_ai_get_priority_order: TWO_CLAUDES }) });
  assert.equal((await listDown.handler(request())).status, 200);
  assert.deepEqual(providerUrls(listDown), ["openrouter"]);
  assert.deepEqual(money(listDown), [["reserve", ATTEMPT(1), "anthropic", CLAUDE], ["settle", ATTEMPT(1), false], ["reserve", ATTEMPT(2), "openrouter", "provider/model"], ["settle", ATTEMPT(2), true]], "the unsent attempt is released, not billed");

  // Gemini 402 and its 429 (free or paid tier) follow the same table: spend limit -> next provider, 429 -> next model.
  const gem = priority(["gemini", "openrouter"], [{ provider: "gemini", model_id: GEMINI }]);
  for (const [behaviour, label] of [["spend", "402"], ["down", "429"]]) {
    const h = harness({ env: ALL_KEYS, fetchProvider: providerNet({ gemini: behaviour }), rpc: rpcs({ mcy_ai_get_priority_order: gem }) });
    assert.equal((await h.handler(request())).status, 200, label);
    assert.deepEqual(providerUrls(h), ["gemini", "openrouter"], label);
  }
});

test("Failover: refused, blocked, budget exhausted and a context change stop the turn; no other gateway is called", async () => {
  const refused = harness({ env: ALL_KEYS, fetchProvider: providerNet({ anthropic: "refused" }), rpc: rpcs({ mcy_ai_get_priority_order: TWO_CLAUDES }) });
  assert.equal((await refused.handler(request())).status, 503);
  assert.deepEqual(providerUrls(refused), [`anthropic:${CLAUDE}`]);
  assert.deepEqual(money(refused), [["reserve", ATTEMPT(1), "anthropic", CLAUDE], ["settle", ATTEMPT(1), true]]);
  assert.equal(finishOf(refused).p_error_code, "provider_refused");

  const blocked = harness({ env: ALL_KEYS, fetchProvider: providerNet({ gemini: "blocked" }), rpc: rpcs({ mcy_ai_get_priority_order: priority(["gemini", "openrouter"], [{ provider: "gemini", model_id: GEMINI }]) }) });
  assert.equal((await blocked.handler(request())).status, 503);
  assert.deepEqual(providerUrls(blocked), ["gemini"]); assert.equal(finishOf(blocked).p_error_code, "provider_blocked");

  // Budget exhausted on the second attempt: the first was settled, the turn stops there.
  let n = 0;
  const exhausted = harness({ env: ALL_KEYS, fetchProvider: providerNet({ anthropic: "down" }), rpc: rpcs({ mcy_ai_get_priority_order: ANTHROPIC_FIRST, mcy_ai_reserve_budget: () => (++n === 2 ? pgError("PT429", "ai_budget_exhausted") : null) }) });
  const r = await exhausted.handler(request());
  assert.equal(r.status, 503); assert.deepEqual(await r.json(), { error: "ai_temporarily_unavailable" });
  assert.deepEqual(providerUrls(exhausted), [`anthropic:${CLAUDE}`]);
  assert.deepEqual(money(exhausted), [["reserve", ATTEMPT(1), "anthropic", CLAUDE], ["settle", ATTEMPT(1), true], ["reserve", ATTEMPT(2), "openrouter", "provider/model"]]);
  assert.equal(finishOf(exhausted).p_error_code, "ai_budget_exhausted");

  // Consent withdrawn between two attempts: the second hold is released, nothing more is called, 409 for the client.
  const ok = { enabled: true, consent_current: true, version_no: 1 };
  const changed = harness({ env: ALL_KEYS, fetchProvider: providerNet({ anthropic: "down" }), states: [ok, ok, { ...ok, consent_current: false }], rpc: rpcs({ mcy_ai_get_priority_order: ANTHROPIC_FIRST }) });
  assert.equal((await changed.handler(request())).status, 409);
  assert.deepEqual(providerUrls(changed), [`anthropic:${CLAUDE}`]);
  assert.deepEqual(money(changed), [["reserve", ATTEMPT(1), "anthropic", CLAUDE], ["settle", ATTEMPT(1), true], ["reserve", ATTEMPT(2), "openrouter", "provider/model"], ["settle", ATTEMPT(2), false]]);
  assert.equal(finishOf(changed).p_error_code, "admission_changed");
});

test("Failover limits: at most AI_TURN_LIMITS.maxAttempts attempts and one deadline per turn; past either the turn stops", async () => {
  assert.equal(AI_TURN_LIMITS.maxAttempts, 3, "main -> tier 1 -> tier 2 (Owner 6/12); never above the reserve RPC's attempt_limit backstop (4)");
  assert.ok(AI_TURN_LIMITS.maxAttempts <= 4);
  assert.equal(AI_TURN_LIMITS.turnDeadlineMs, 120_000);
  assert.equal(AI_TURN_LIMITS.attemptTimeoutMs, 40_000);
  assert.ok(AI_TURN_LIMITS.turnDeadlineMs < 150_000, "inside the Supabase Edge request idle timeout (150 s)");
  assert.ok(AI_TURN_LIMITS.attemptTimeoutMs + AI_TURN_LIMITS.bodyMarginMs <= AI_TURN_LIMITS.turnDeadlineMs);
  assert.ok(Object.isFrozen(AI_TURN_LIMITS));
  // Five models across three providers, every call fails: exactly 3 attempts, each settled before the next reserve.
  const five = priority(["anthropic", "gemini", "openrouter"], [{ provider: "anthropic", model_id: CLAUDE }, { provider: "anthropic", model_id: CLAUDE_2 }, { provider: "gemini", model_id: GEMINI }, { provider: "gemini", model_id: "gemini-fixture-two" }]);
  const h = harness({ env: ALL_KEYS, fetchProvider: providerNet({ anthropic: "down", gemini: "down", openrouter: "down", anthropicModels: [CLAUDE, CLAUDE_2], geminiModels: [GEMINI, "gemini-fixture-two"] }), rpc: rpcs({ mcy_ai_get_priority_order: five }) });
  assert.equal((await h.handler(request())).status, 503);
  assert.equal(callsOf(h, "mcy_ai_reserve_budget").length, 3); assert.equal(h.providerCalls.length, 3);
  const m = money(h);
  for (let i = 0; i < 3; i++) { assert.deepEqual(m[2 * i].slice(0, 2), ["reserve", ATTEMPT(i + 1)]); assert.deepEqual(m[2 * i + 1], ["settle", ATTEMPT(i + 1), true]); }
  assert.equal(finishOf(h).p_error_code, "ai_attempt_limit");

  // Deadline: a fake clock jumps 112 s per provider call; with a 120 s turn the second attempt is never started.
  let now = 0;
  const slow = harness({ env: ALL_KEYS, clock: () => now, fetchProvider: async (url, init) => { if (init?.method === "POST") now += 112_000; return providerNet({ anthropic: "down", openrouter: "down", anthropicModels: [CLAUDE, CLAUDE_2] })(url, init); }, rpc: rpcs({ mcy_ai_get_priority_order: TWO_CLAUDES }) });
  assert.equal((await slow.handler(request())).status, 503);
  assert.equal(slow.providerCalls.length, 1, "after 112 s only 8 s remain: less than a call plus its body margin");
  assert.deepEqual(money(slow), [["reserve", ATTEMPT(1), "anthropic", CLAUDE], ["settle", ATTEMPT(1), true]]);
  assert.equal(finishOf(slow).p_error_code, "ai_turn_deadline");

  // A provider that never answers (and ignores its abort signal) is cut by the outer bound (call + body margin = 150 ms
  // here) and billed as sent; with a 250 ms turn the next model cannot get its minimum, so the turn stops on its deadline.
  const hang = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY, OPENROUTER_API_KEY: "" }, turnLimits: { turnDeadlineMs: 250, attemptTimeoutMs: 100, bodyMarginMs: 50, minCallMs: 100 }, fetchProvider: async (url, init) => url.includes("/v1/messages") ? new Promise(() => {}) : providerNet({ anthropicModels: [CLAUDE, CLAUDE_2] })(url, init), rpc: rpcs({ mcy_ai_get_priority_order: TWO_CLAUDES }) });
  const started = Date.now();
  assert.equal((await hang.handler(request())).status, 503);
  assert.ok(Date.now() - started < 2000, "the turn ends near its own deadline");
  assert.deepEqual(money(hang), [["reserve", ATTEMPT(1), "anthropic", CLAUDE], ["settle", ATTEMPT(1), true]], "a call that may have left is billed as sent");
  assert.equal(finishOf(hang).p_error_code, "ai_turn_deadline");
});

test("Failover money: an unconfirmed settle stops the failover (no second hold on top of an unknown one)", async () => {
  const h = harness({ env: ALL_KEYS, fetchProvider: providerNet({ anthropic: "down" }), rpc: rpcs({ mcy_ai_get_priority_order: ANTHROPIC_FIRST, mcy_ai_settle_budget: pgError("PT409", "reservation_expired") }) });
  assert.equal((await h.handler(request())).status, 503);
  assert.deepEqual(providerUrls(h), [`anthropic:${CLAUDE}`]);
  assert.equal(callsOf(h, "mcy_ai_reserve_budget").length, 1); assert.equal(callsOf(h, "mcy_ai_settle_budget").length, 1, "never retried");
  assert.equal(finishOf(h).p_error_code, "provider_unavailable");
  // An attempt id that repeats one already used in this turn is refused before any reserve.
  const dup = harness({ env: ALL_KEYS, newRequestId: () => REQUEST, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: ANTHROPIC_FIRST }) });
  assert.equal((await dup.handler(request())).status, 503); assert.equal(callsOf(dup, "mcy_ai_reserve_budget").length, 0);
  assert.equal(finishOf(dup).p_error_code, "ai_budget_unavailable");
});

test("Failover (R3): a request the learner aborted stops the turn; no further reservation and no further provider call", async () => {
  const abortable = () => { const controller = new AbortController(); return { controller, req: new Request(request(), { signal: controller.signal }) }; };
  // Aborted while the order is read: nothing is reserved, nothing is called.
  const early = abortable();
  const before = harness({ env: ALL_KEYS, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: () => { early.controller.abort(); return TWO_CLAUDES; } }) });
  assert.equal((await before.handler(early.req)).status, 503);
  assert.equal(callsOf(before, "mcy_ai_reserve_budget").length, 0); assert.equal(before.providerCalls.length, 0);
  assert.equal(finishOf(before).p_error_code, "request_aborted");
  // Aborted while the first attempt reserves: its hold is released unsent and the provider's generate endpoint is never called.
  const mid = abortable();
  const during = harness({ env: ALL_KEYS, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: TWO_CLAUDES, mcy_ai_reserve_budget: () => { mid.controller.abort(); return null; } }) });
  assert.equal((await during.handler(mid.req)).status, 503);
  assert.deepEqual(money(during), [["reserve", ATTEMPT(1), "anthropic", CLAUDE], ["settle", ATTEMPT(1), false]]);
  assert.deepEqual(providerUrls(during), [], "no generate call after the abort");
  assert.equal(finishOf(during).p_error_code, "request_aborted");
  // Aborted while the first provider answers with an error: that attempt is settled as sent, no second hold, no failover.
  const late = abortable();
  const net = providerNet({ anthropic: "down" });
  const after = harness({ env: ALL_KEYS, fetchProvider: async (url, init) => { if (init?.method === "POST") late.controller.abort(); return net(url, init); }, rpc: rpcs({ mcy_ai_get_priority_order: ANTHROPIC_FIRST }) });
  assert.equal((await after.handler(late.req)).status, 503);
  assert.deepEqual(money(after), [["reserve", ATTEMPT(1), "anthropic", CLAUDE], ["settle", ATTEMPT(1), true]]);
  assert.deepEqual(providerUrls(after), [`anthropic:${CLAUDE}`], "OpenRouter is not tried for a learner who left");
  assert.equal(finishOf(after).p_error_code, "request_aborted");
});

test("Failover: a provider without a key or a current acknowledgement is never called, even when it comes first", async () => {
  const order = priority(["gemini", "anthropic", "openrouter"], [{ provider: "gemini", model_id: GEMINI }, { provider: "anthropic", model_id: CLAUDE }]);
  // Gemini unacknowledged; Anthropic down: the turn reaches OpenRouter without ever touching Gemini's generate endpoint.
  const h = harness({ env: ALL_KEYS, fetchProvider: providerNet({ anthropic: "down" }), rpc: rpcs({ mcy_ai_get_priority_order: order, mcy_ai_reserve_budget: args => args.p_provider === "gemini" ? pgError("PT412", "ai_provider_not_acknowledged") : null }) });
  assert.equal((await h.handler(request())).status, 200);
  assert.deepEqual(providerUrls(h), [`anthropic:${CLAUDE}`, "openrouter"]);
  assert.equal(h.providerCalls.some(c => c.url.includes("googleapis")), false);
  // No Anthropic key: the failover goes straight from a failed Gemini to OpenRouter, Anthropic is never reserved.
  const noKey = harness({ env: { GEMINI_API_KEY: GEMINI_KEY }, fetchProvider: providerNet({ gemini: "down" }), rpc: rpcs({ mcy_ai_get_priority_order: order }) });
  assert.equal((await noKey.handler(request())).status, 200);
  assert.deepEqual(callsOf(noKey, "mcy_ai_reserve_budget").map(c => c.args.p_provider), ["gemini", "openrouter"]);
});

test("Failover rule table (aiFailover.ts) and its bounded wait", async () => {
  for (const code of ["provider_unavailable", "provider_timeout", "provider_truncated", "invalid_model_output", "ai_model_unavailable", "ai_price_stale", "models_unavailable"]) assert.equal(failoverStep(code), "next_model", code);
  for (const code of ["provider_spend_limit", "ai_models_list_unavailable", "ai_provider_not_acknowledged", "ai_free_tier_consent_required"]) assert.equal(failoverStep(code), "next_provider", code);
  // R3 review: an oversized answer stops (it was already paid at the worst case; another model would only add spend), and a
  // learner who left (request aborted) is never answered by another provider.
  for (const code of ["provider_response_too_large", "request_aborted", "provider_refused", "provider_blocked", "ai_budget_exhausted", "ai_budget_conflict", "ai_budget_unavailable", "admission_changed", "usage_unavailable", "ai_attempt_limit", "ai_turn_deadline", "request_failed", "unknown_code", ""]) assert.equal(failoverStep(code), "stop", code);
  assert.deepEqual(turnLimits({ maxAttempts: -1, turnDeadlineMs: 1.5, minCallMs: "1" }), AI_TURN_LIMITS, "invalid overrides keep the fixed limits");
  assert.equal(turnLimits({ maxAttempts: 2 }).maxAttempts, 2);
  assert.equal(await withDeadline(Promise.resolve(7), 50), 7);
  await assert.rejects(withDeadline(new Promise(() => {}), 10), e => e instanceof AiDeadlineError && e.message === "ai_turn_deadline");
});

test("S4 settle: truncated, timed-out and usage-less answers are sent (p_sent true); a call that never left releases its hold", async () => {
  const truncated = harness({ fetchProvider: providerNet({ openrouter: "truncated" }) });
  assert.equal((await truncated.handler(request())).status, 503);
  assert.deepEqual(callsOf(truncated, "mcy_ai_settle_budget")[0].args, { ...callsOf(truncated, "mcy_ai_settle_budget")[0].args, p_sent: true, p_input_tokens: 80, p_output_tokens: 20 });
  assert.equal(finishOf(truncated).p_error_code, "provider_truncated"); assert.equal(finishOf(truncated).p_input_tokens, 80);

  // Only Anthropic is keyed here (no other gateway to fail over to), so the truncated answer ends the turn.
  const anthropicTruncated = harness({ env: { ...ALL_KEYS, OPENROUTER_API_KEY: "" }, fetchProvider: providerNet({ anthropic: "truncated" }), rpc: rpcs({ mcy_ai_get_priority_order: priority(["anthropic"], [{ provider: "anthropic", model_id: CLAUDE }]) }) });
  assert.equal((await anthropicTruncated.handler(request())).status, 503);
  assert.equal(callsOf(anthropicTruncated, "mcy_ai_settle_budget")[0].args.p_sent, true); assert.equal(finishOf(anthropicTruncated).p_error_code, "provider_truncated");

  const timeout = harness({ fetchProvider: async () => { throw Object.assign(new Error("signal timed out"), { name: "TimeoutError" }); } });
  assert.equal((await timeout.handler(request())).status, 503);
  const settle = callsOf(timeout, "mcy_ai_settle_budget")[0].args; assert.equal(settle.p_sent, true); assert.equal(settle.p_input_tokens, null); assert.equal(settle.p_output_tokens, null);
  assert.equal(finishOf(timeout).p_error_code, "provider_timeout");

  const noUsage = harness({ fetchProvider: async () => Response.json({ model: "provider/model", choices: [{ finish_reason: "stop", message: { content: decision } }] }) });
  assert.equal((await noUsage.handler(request())).status, 503);
  assert.equal(callsOf(noUsage, "mcy_ai_settle_budget")[0].args.p_sent, true); assert.equal(callsOf(noUsage, "mcy_ai_settle_budget")[0].args.p_input_tokens, null);
  assert.equal(finishOf(noUsage).p_error_code, "usage_unavailable");

  const halfUsage = harness({ fetchProvider: async () => Response.json({ model: "provider/model", usage: { prompt_tokens: 80 }, choices: [{ finish_reason: "stop", message: { content: decision } }] }) });
  await halfUsage.handler(request());
  const half = callsOf(halfUsage, "mcy_ai_settle_budget")[0].args; assert.equal(half.p_input_tokens, null); assert.equal(half.p_output_tokens, null, "a partial count is the worst case, never half a count");

  // Never left: the model is not in the provider catalogue, or consent changed after the hold.
  const notListed = harness({ rpc: rpcs({ mcy_ai_reserve_budget: args => ({ data: { request_id: args.p_request_id, provider: args.p_provider, model_id: args.p_model_id, max_output_tokens: 320, status: "reserved", repeat: false }, error: null }), mcy_ai_begin_request: { data: { enabled: true, version_no: 1, model_id: "provider/unlisted", temperature: .3, max_output_tokens: 320 }, error: null } }) });
  assert.equal((await notListed.handler(request())).status, 503); assert.equal(notListed.providerCalls.length, 0);
  assert.deepEqual(callsOf(notListed, "mcy_ai_settle_budget").map(c => [c.args.p_sent, c.args.p_input_tokens, c.args.p_output_tokens]), [[false, null, null]]);
  assert.equal(finishOf(notListed).p_error_code, "ai_model_unavailable");
  const ok = { enabled: true, consent_current: true, version_no: 1 };
  const withdrawn = harness({ states: [ok, { ...ok, consent_current: false }] });
  assert.equal((await withdrawn.handler(request())).status, 409); assert.equal(withdrawn.providerCalls.length, 0);
  assert.deepEqual(callsOf(withdrawn, "mcy_ai_settle_budget").map(c => c.args.p_sent), [false]);
  assert.equal(names(withdrawn).at(-1), "mcy_ai_finish_request");

  // After the call, a consent change still records the spend (sent) before the usage row closes.
  const late = harness({ states: [ok, ok, { ...ok, consent_current: false }] });
  assert.equal((await late.handler(request())).status, 409);
  assert.deepEqual(callsOf(late, "mcy_ai_settle_budget").map(c => [c.args.p_sent, c.args.p_input_tokens]), [[true, 80]]);
  assert.equal(finishOf(late).p_error_code, "admission_changed");

  // A settle that fails is not retried and does not hold the answer back (an unsettled hold counts as spent after 5 minutes).
  const settleDown = harness({ rpc: rpcs({ mcy_ai_settle_budget: pgError("PT409", "reservation_expired") }) });
  assert.equal((await settleDown.handler(request())).status, 200); assert.equal(callsOf(settleDown, "mcy_ai_settle_budget").length, 1);
});

test("S4 invalid model output is settled with its usage and finished as invalid_model_output", async () => {
  const h = harness({ decision: { status: "selected", sessionId: "foreign-session" } });
  assert.equal((await h.handler(request())).status, 503);
  assert.deepEqual(callsOf(h, "mcy_ai_settle_budget").map(c => [c.args.p_sent, c.args.p_input_tokens, c.args.p_output_tokens]), [[true, 80, 20]]);
  assert.equal(finishOf(h).p_error_code, "invalid_model_output");
});

test("S4 selection helpers: acknowledgement kinds, required kinds, key presence and strict order parsing", () => {
  assert.equal(ackKindForDb("paid_tier_no_logs"), "paid_project"); assert.equal(ackKindForDb("privacy"), "privacy");
  assert.equal(ackKindFromDb("paid_project"), "paid_tier_no_logs"); assert.equal(ackKindFromDb("other"), null);
  assert.deepEqual(requiredAckKinds("gemini"), ["privacy", "paid_project"], "a paid Gemini run needs both; the free tier is never part of the paid check");
  assert.deepEqual(requiredAckKinds("anthropic"), ["privacy"]); assert.deepEqual(requiredAckKinds("openrouter"), ["privacy"]);
  for (const version of Object.values(AI_ACK_TEXT_VERSIONS)) assert.match(version, /^[a-z0-9][a-z0-9.-]{2,80}$/);
  // Gemini test mode (Owner 5/12): a separate Gemini-only kind with its own text version.
  assert.equal(ackKindForDb("free_tier_test"), "free_tier_test"); assert.equal(ackKindFromDb("free_tier_test"), "free_tier_test");
  assert.deepEqual(ownerAckKinds("gemini"), ["privacy", "paid_tier_no_logs", "free_tier_test"]);
  assert.deepEqual(ownerAckKinds("anthropic"), ["privacy"]); assert.deepEqual(ownerAckKinds("openrouter"), ["privacy"]);
  assert.match(AI_FREE_TIER_ACK_TEXT_VERSION, /^[a-z0-9][a-z0-9.-]{2,80}$/);
  assert.equal(Object.values(AI_ACK_TEXT_VERSIONS).includes(AI_FREE_TIER_ACK_TEXT_VERSION), false, "never the same text as a paid acknowledgement");
  assert.equal(ackTextVersionFor("gemini", "free_tier_test"), AI_FREE_TIER_ACK_TEXT_VERSION);
  assert.equal(ackTextVersionFor("gemini", "paid_tier_no_logs"), AI_ACK_TEXT_VERSIONS.gemini); assert.equal(ackTextVersionFor("gemini", "privacy"), AI_ACK_TEXT_VERSIONS.gemini);
  assert.equal(freeTierAckVersionFor("gemini"), AI_FREE_TIER_ACK_TEXT_VERSION);
  assert.equal(freeTierAckVersionFor("anthropic"), null); assert.equal(freeTierAckVersionFor("openrouter"), null);
  assert.equal(anyProviderKey(k => ({ OPENROUTER_API_KEY: " ", ANTHROPIC_API_KEY: "" })[k]), undefined);
  assert.equal(anyProviderKey(k => ({ GEMINI_API_KEY: "g" })[k]), "g");
  assert.equal(parsePriorityOrder({ providers: ["openrouter", "openrouter"], models: [] }), null);
  assert.equal(parsePriorityOrder({ providers: ["openrouter"], models: Array.from({ length: 31 }, () => ({ provider: "openrouter", model_id: "a/b" })) }), null);
  assert.equal(parsePriorityOrder([]), null);
  const order = parsePriorityOrder({ providers: ["anthropic", "openrouter"], models: [{ provider: "anthropic", model_id: "bad id" }, { provider: "anthropic", model_id: CLAUDE }] });
  const all = () => true;
  const valid = (p, v) => p === "anthropic" ? /^claude-[a-z0-9-]{1,100}$/.test(v) : /\//.test(v);
  assert.deepEqual(providerRoutes({ order, configProvider: "openrouter", configModel: "provider/model", hasKey: all, isModelId: valid }), [{ provider: "anthropic", models: [CLAUDE] }, { provider: "openrouter", models: ["provider/model"] }]);
  assert.deepEqual(providerRoutes({ order, configProvider: "openrouter", configModel: "provider/model", hasKey: p => p === "openrouter", isModelId: valid }), [{ provider: "openrouter", models: ["provider/model"] }]);
  // Several models of one provider keep the Owner's order; the configured model joins its provider last, once.
  const many = parsePriorityOrder({ providers: ["anthropic"], models: [{ provider: "anthropic", model_id: "claude-b" }, { provider: "anthropic", model_id: "claude-a" }, { provider: "anthropic", model_id: "claude-b" }] });
  assert.deepEqual(providerRoutes({ order: many, configProvider: "anthropic", configModel: "claude-a", hasKey: all, isModelId: valid }), [{ provider: "anthropic", models: ["claude-b", "claude-a"] }]);
});

test("W: a learner turn on Anthropic sends ANTHROPIC_WORKSPACE_ID as anthropic-workspace-id (list and message); none when unset or invalid", async () => {
  const workspace = "wrkspc_01FixtureWorkspace0007";
  const anthropicConfig = { data: { enabled: true, version_no: 1, provider: "anthropic", model_id: CLAUDE, temperature: .3, max_output_tokens: 320 }, error: null };
  for (const [value, expected] of [[workspace, workspace], [undefined, undefined], ["wrkspc_bad-value", undefined]]) {
    const seen = [];
    const net = providerNet();
    const env = { OPENROUTER_API_KEY: "", ANTHROPIC_API_KEY: ANTHROPIC_KEY };
    if (value !== undefined) env.ANTHROPIC_WORKSPACE_ID = value;
    const h = harness({ env, fetchProvider: async (url, init) => { seen.push({ url, header: init?.headers?.["anthropic-workspace-id"] }); return net(url, init); }, rpc: rpcs({ mcy_ai_begin_request: anthropicConfig }) });
    const response = await h.handler(request());
    assert.equal(response.status, 200);
    assert.equal((await response.text()).includes("wrkspc_"), false, "never in the learner's answer");
    assert.ok(seen.some(s => s.url === "https://api.anthropic.com/v1/messages"));
    for (const s of seen) assert.equal(s.header, expected, `${s.url} ${value}`);
    assert.equal(JSON.stringify(h.calls).includes("wrkspc_"), false, "never in an RPC argument (audit rows)");
  }
});
