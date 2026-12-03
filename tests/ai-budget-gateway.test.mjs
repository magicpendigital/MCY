// S4 (plans/active/2026-12-05-ai-provider-gateway.md): the practice assistant wired to the budget and provider layer.
// Offline only: fake RPCs shaped like the draft migration 20261203183103 (NOT applied) and fake provider fetches; no
// network, no real key, no money amount. Live staging, real providers and concurrent requests stay CHƯA CHẠY.
import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { ACTOR, harness, request, REQUEST, SESSION } from "./fixtures/practice-harness.mjs";
import { AI_ACK_TEXT_VERSIONS, ackKindForDb, ackKindFromDb, anyProviderKey, parsePriorityOrder, providerCandidates, requiredAckKinds } from "../supabase/functions/_shared/aiProviderSelection.ts";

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

/** Fake provider network: Anthropic and Gemini catalogues and answers, OpenRouter answers. */
function providerNet({ anthropic = "ok", gemini = "ok", openrouter = "ok" } = {}) {
  return async (url, init) => {
    if (url.startsWith("https://api.anthropic.com/v1/models")) return Response.json({ data: [{ id: CLAUDE, display_name: "Claude fixture", capabilities }], has_more: false });
    if (url === "https://api.anthropic.com/v1/messages") {
      if (anthropic === "down") return Response.json({ type: "error", error: { type: "overloaded_error", message: "Overloaded" } }, { status: 529 });
      return Response.json({ id: "msg_fixture", type: "message", role: "assistant", model: CLAUDE, content: [{ type: "text", text: decision }], stop_reason: anthropic === "truncated" ? "max_tokens" : "end_turn", usage: { input_tokens: 70, output_tokens: 20 } });
    }
    if (url.startsWith("https://generativelanguage.googleapis.com/") && (init?.method ?? "GET") === "GET") return Response.json({ models: [{ name: `models/${GEMINI}`, supportedGenerationMethods: ["generateContent"] }] });
    if (url.startsWith("https://generativelanguage.googleapis.com/")) return Response.json({ candidates: [{ content: { parts: [{ text: decision }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 60, candidatesTokenCount: 20, totalTokenCount: 80 } });
    if (url === "https://openrouter.ai/api/v1/chat/completions") {
      if (openrouter === "down") return Response.json({ error: { code: 503 } }, { status: 503 });
      return Response.json({ model: "provider/model", usage: { prompt_tokens: 80, completion_tokens: 20 }, choices: [{ finish_reason: openrouter === "truncated" ? "length" : "stop", message: { content: decision } }] });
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
  assert.deepEqual(reserve, { p_actor_id: callsOf(h, "mcy_ai_begin_request")[0].args.p_actor_id, p_request_id: callsOf(h, "mcy_ai_begin_request")[0].args.p_request_id, p_provider: "openrouter", p_model_id: "provider/model", p_prompt_bytes: bytes, p_key_fingerprint: fp(OPENROUTER_KEY), p_ack_version: AI_ACK_TEXT_VERSIONS.openrouter });
  assert.ok(bytes > sent.messages[1].content.length - 1, "UTF-8 bytes, not characters");
  assert.equal(JSON.stringify(h.calls).includes(OPENROUTER_KEY), false, "the key never reaches an RPC");
  assert.deepEqual(callsOf(h, "mcy_ai_settle_budget")[0].args, { p_actor_id: reserve.p_actor_id, p_request_id: reserve.p_request_id, p_sent: true, p_input_tokens: 80, p_output_tokens: 20 });
  const finish = finishOf(h); assert.equal(finish.p_status, "succeeded"); assert.equal(finish.p_model_id, "provider/model"); assert.equal(finish.p_error_code, null);
});

test("S4: the output cap returned by the reserve RPC is the one sent; an out-of-range or unreadable hold calls nothing and is released", async () => {
  const lower = harness({ rpc: rpcs({ mcy_ai_reserve_budget: args => ({ data: { request_id: args.p_request_id, provider: args.p_provider, model_id: args.p_model_id, max_output_tokens: 128, status: "reserved", repeat: false }, error: null }) }) });
  assert.equal((await lower.handler(request())).status, 200);
  assert.equal(lower.providerCalls[0].body.max_tokens, 128, "config said 320; the reservation priced 128");
  const wide = harness({ rpc: rpcs({ mcy_ai_begin_request: { data: { enabled: true, version_no: 1, model_id: "provider/model", temperature: .3, max_output_tokens: 2048 }, error: null }, mcy_ai_reserve_budget: args => ({ data: { request_id: args.p_request_id, provider: args.p_provider, model_id: args.p_model_id, max_output_tokens: 2048, status: "reserved", repeat: false }, error: null }) }) });
  assert.equal((await wide.handler(request())).status, 200);
  assert.equal(wide.providerCalls[0].body.max_tokens, 2048, "the S3 bound (2048) is accepted");
  for (const max of [4096, 32, "320", null, 320.5]) {
    const h = harness({ rpc: rpcs({ mcy_ai_reserve_budget: args => ({ data: { request_id: args.p_request_id, provider: args.p_provider, model_id: args.p_model_id, max_output_tokens: max, status: "reserved", repeat: false }, error: null }) }) });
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

test("S4: a stale or missing price (PT412 ai_price_stale) stops before any call and is not passed to the next provider", async () => {
  const h = harness({ env: ALL_KEYS, fetchProvider: providerNet(), rpc: rpcs({ mcy_ai_get_priority_order: priority(["openrouter", "anthropic"], [{ provider: "anthropic", model_id: CLAUDE }]), mcy_ai_reserve_budget: pgError("PT412", "ai_price_stale") }) });
  assert.equal((await h.handler(request())).status, 503);
  assert.equal(h.providerCalls.length, 0); assert.equal(callsOf(h, "mcy_ai_reserve_budget").length, 1);
  assert.equal(finishOf(h).p_error_code, "ai_price_stale");
});

test("S4: a repeat, closed or conflicting reservation (PT409) and any other reserve failure never reach a provider", async () => {
  // Database refusals (with a SQLSTATE) committed nothing: no release either.
  for (const result of [pgError("PT409", "request_closed"), pgError("PT409", "request_conflict"), pgError("PT409", "ai_model_not_selected"), pgError("55000", "request_not_admitted"), pgError("22023", "invalid_request"), pgError("42501", "account_blocked"), pgError("PGRST202", "function not found")]) {
    const h = harness({ rpc: rpcs({ mcy_ai_reserve_budget: result }) });
    assert.equal((await h.handler(request())).status, 503, result.error.message);
    assert.equal(h.providerCalls.length, 0, result.error.message); assert.equal(h.modelCalls.length, 0, result.error.message);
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
    assert.deepEqual(releases, [{ p_actor_id: ACTOR, p_request_id: REQUEST, p_sent: false, p_input_tokens: null, p_output_tokens: null }], label);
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

test("S4 no failover: an error from the chosen provider is the answer; the next provider is never called; the sent request is settled at worst case", async () => {
  const order = priority(["anthropic", "openrouter"], [{ provider: "anthropic", model_id: CLAUDE }]);
  const h = harness({ env: ALL_KEYS, fetchProvider: providerNet({ anthropic: "down" }), rpc: rpcs({ mcy_ai_get_priority_order: order }) });
  assert.equal((await h.handler(request())).status, 503);
  assert.deepEqual(h.providerCalls.map(c => c.url), ["https://api.anthropic.com/v1/messages"]);
  assert.equal(callsOf(h, "mcy_ai_reserve_budget").length, 1);
  assert.deepEqual(callsOf(h, "mcy_ai_settle_budget").map(c => c.args.p_sent), [true]);
  assert.equal(callsOf(h, "mcy_ai_settle_budget")[0].args.p_input_tokens, null, "no usage: the hold stays at the worst case");
  assert.equal(finishOf(h).p_error_code, "provider_unavailable");
  assert.ok(names(h).indexOf("mcy_ai_settle_budget") < names(h).indexOf("mcy_ai_finish_request"));
});

test("S4 settle: truncated, timed-out and usage-less answers are sent (p_sent true); a call that never left releases its hold", async () => {
  const truncated = harness({ fetchProvider: providerNet({ openrouter: "truncated" }) });
  assert.equal((await truncated.handler(request())).status, 503);
  assert.deepEqual(callsOf(truncated, "mcy_ai_settle_budget")[0].args, { ...callsOf(truncated, "mcy_ai_settle_budget")[0].args, p_sent: true, p_input_tokens: 80, p_output_tokens: 20 });
  assert.equal(finishOf(truncated).p_error_code, "provider_truncated"); assert.equal(finishOf(truncated).p_input_tokens, 80);

  const anthropicTruncated = harness({ env: ALL_KEYS, fetchProvider: providerNet({ anthropic: "truncated" }), rpc: rpcs({ mcy_ai_get_priority_order: priority(["anthropic"], [{ provider: "anthropic", model_id: CLAUDE }]) }) });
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
  assert.deepEqual(requiredAckKinds("gemini"), ["privacy", "paid_project"], "Gemini needs both: the free tier stays blocked");
  assert.deepEqual(requiredAckKinds("anthropic"), ["privacy"]); assert.deepEqual(requiredAckKinds("openrouter"), ["privacy"]);
  for (const version of Object.values(AI_ACK_TEXT_VERSIONS)) assert.match(version, /^[a-z0-9][a-z0-9.-]{2,80}$/);
  assert.equal(anyProviderKey(k => ({ OPENROUTER_API_KEY: " ", ANTHROPIC_API_KEY: "" })[k]), undefined);
  assert.equal(anyProviderKey(k => ({ GEMINI_API_KEY: "g" })[k]), "g");
  assert.equal(parsePriorityOrder({ providers: ["openrouter", "openrouter"], models: [] }), null);
  assert.equal(parsePriorityOrder({ providers: ["openrouter"], models: Array.from({ length: 31 }, () => ({ provider: "openrouter", model_id: "a/b" })) }), null);
  assert.equal(parsePriorityOrder([]), null);
  const order = parsePriorityOrder({ providers: ["anthropic", "openrouter"], models: [{ provider: "anthropic", model_id: "bad id" }, { provider: "anthropic", model_id: CLAUDE }] });
  const all = () => true;
  const valid = (p, v) => p === "anthropic" ? /^claude-[a-z0-9-]{1,100}$/.test(v) : /\//.test(v);
  assert.deepEqual(providerCandidates({ order, configProvider: "openrouter", configModel: "provider/model", hasKey: all, isModelId: valid }), [{ provider: "anthropic", model: CLAUDE }, { provider: "openrouter", model: "provider/model" }]);
  assert.deepEqual(providerCandidates({ order, configProvider: "openrouter", configModel: "provider/model", hasKey: p => p === "openrouter", isModelId: valid }), [{ provider: "openrouter", model: "provider/model" }]);
});
