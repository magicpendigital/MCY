// S4 Owner actions for the AI budget, acknowledgements, prices, provider order and the provider-aware save
// (supabase/functions/_shared/aiBudgetOwner.ts over draft migration 20261203183103). Offline: fake RPCs and fake provider
// lists only; no key below is real and no provider is called.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { createOwnerControlPlaneHandler } from "../supabase/functions/_shared/ownerControlPlane.ts";
import { AI_ACK_TEXT_VERSIONS, AI_FREE_TIER_ACK_TEXT_VERSION } from "../supabase/functions/_shared/aiProviderSelection.ts";
import { readBoundedJson, RequestBodyTimeoutError, RequestBodyTooLargeError } from "../supabase/functions/_shared/boundedRequest.ts";

const STAGING_URL = "https://mhumbczqrzutdnraafhs.supabase.co";
const OWNER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ID = "99999999-9999-4999-8999-999999999999";
const TOKEN = "verified-owner-access-token";
const OPENROUTER_KEY = "fixture-openrouter-key-never-real";
const ANTHROPIC_KEY = "fixture-anthropic-key-never-real";
const GEMINI_KEY = "fixture-gemini-key-never-real";
const CLAUDE = "claude-fixture-model";
const GEMINI = "gemini-fixture-flash";
const fp = key => createHash("sha256").update(key).digest("hex").slice(0, 12);
const OPEN_GATE = { MCY_AI_ENABLE_STAGING: "true", MCY_AI_SPEND_CONTROL_APPROVED: "true" };
const CONFIG = {
  enabled: false, model_id: "", system_prompt: "Keep a gentle tone and ask at most one clarifying question.",
  temperature: 0.3, max_output_tokens: 320, per_user_daily_limit: 10, global_daily_limit: 100, version_no: 1,
};
const capabilities = { structured_outputs: { supported: true }, thinking: { types: { disabled: { supported: true } } }, effort: { low: { supported: true } } };

function harness(options = {}) {
  const env = new Map(Object.entries({ SUPABASE_URL: STAGING_URL, ...options.env }));
  const calls = [], providerRequests = [], modelsCalls = [];
  const handler = createOwnerControlPlaneHandler({
    env: name => env.get(name),
    clients: () => ({
      user: { auth: { getUser: async token => ({ data: { user: token === TOKEN ? { id: OWNER_ID, email_confirmed_at: "2026-09-01T00:00:00Z" } : null }, error: null }) } },
      server: { rpc: async (name, args) => {
        calls.push({ name, args });
        const configured = options.rpc?.[name];
        if (typeof configured === "function") return await configured(args);
        if (configured) return configured;
        if (name === "mcy_ai_get_owner_config") return { data: CONFIG, error: null };
        return { data: { ok: true }, error: null };
      } },
    }),
    readModels: async key => { modelsCalls.push(key); if (options.modelError) throw new Error("down"); return options.models ?? [{ id: "provider/model-a" }]; },
    fetchProvider: async (url, init) => {
      providerRequests.push({ url, method: init?.method, hasBody: Boolean(init?.body) });
      if (options.providerError) return new Response("{}", { status: 500 });
      if (url.startsWith("https://api.anthropic.com/v1/models")) {
        return Response.json({ data: (options.anthropicModels ?? [CLAUDE]).map(id => ({ id, display_name: id, capabilities })), has_more: false });
      }
      if (url.startsWith("https://generativelanguage.googleapis.com/v1beta/models?")) {
        return Response.json({ models: (options.geminiModels ?? [GEMINI]).map(id => ({ name: `models/${id}`, supportedGenerationMethods: ["generateContent"] })) });
      }
      return new Response("{}", { status: 404 });
    },
    readJson: readBoundedJson,
    isBodyTooLarge: error => error instanceof RequestBodyTooLargeError,
    isBodyTimeout: error => error instanceof RequestBodyTimeoutError,
  });
  return { handler, calls, providerRequests, modelsCalls };
}

function request(body) {
  return new Request("https://function.invalid/owner-control-plane", {
    method: "POST", headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
}

async function send(h, body) {
  const response = await h.handler(request(body));
  const text = await response.text();
  for (const key of [OPENROUTER_KEY, ANTHROPIC_KEY, GEMINI_KEY]) assert.equal(text.includes(key), false, "a key never leaves Edge");
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  return { status: response.status, body: JSON.parse(text) };
}

const status = acknowledgements => ({
  budget_day: "2026-12-04", timezone: "Asia/Ho_Chi_Minh", daily_cap_micro_usd: 7, cap_enabled: true, cap_revision: 2, spent_micro_usd: 1,
  held_micro_usd: 0, remaining_micro_usd: 6, warning: false, prices: [], priority: { providers: ["openrouter"], models: [] },
  acknowledgements,
});

test("read_ai_budget returns the status and, per provider, key presence, fingerprint and current acknowledgements only", async () => {
  const acks = [
    { provider: "openrouter", ack_kind: "privacy", text_version: AI_ACK_TEXT_VERSIONS.openrouter, key_fingerprint: fp(OPENROUTER_KEY) },
    { provider: "gemini", ack_kind: "privacy", text_version: AI_ACK_TEXT_VERSIONS.gemini, key_fingerprint: fp(GEMINI_KEY) },
    // Gemini paid-tier acknowledgement for an older key: not current.
    { provider: "gemini", ack_kind: "paid_project", text_version: AI_ACK_TEXT_VERSIONS.gemini, key_fingerprint: "0123456789ab" },
    // Anthropic acknowledgement of an older text: not current, and there is no key anyway.
    { provider: "anthropic", ack_kind: "privacy", text_version: "anthropic-ack-older", key_fingerprint: fp(ANTHROPIC_KEY) },
  ];
  const h = harness({ env: { OPENROUTER_API_KEY: OPENROUTER_KEY, GEMINI_API_KEY: GEMINI_KEY }, rpc: { mcy_ai_get_budget_status: { data: status(acks), error: null } } });
  const r = await send(h, { action: "read_ai_budget", actor_id: OTHER_ID });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.budget, status(acks));
  assert.deepEqual(r.body.providers, [
    { provider: "openrouter", keyConfigured: true, keyFingerprint: fp(OPENROUTER_KEY), ackTextVersion: AI_ACK_TEXT_VERSIONS.openrouter, freeTierAckTextVersion: null, acknowledgements: [{ kind: "privacy", current: true }], mode: "paid", acknowledgementsCurrent: true },
    { provider: "anthropic", keyConfigured: false, keyFingerprint: null, ackTextVersion: AI_ACK_TEXT_VERSIONS.anthropic, freeTierAckTextVersion: null, acknowledgements: [{ kind: "privacy", current: false }], mode: "none", acknowledgementsCurrent: false },
    { provider: "gemini", keyConfigured: true, keyFingerprint: fp(GEMINI_KEY), ackTextVersion: AI_ACK_TEXT_VERSIONS.gemini, freeTierAckTextVersion: AI_FREE_TIER_ACK_TEXT_VERSION, acknowledgements: [{ kind: "privacy", current: true }, { kind: "paid_tier_no_logs", current: false }, { kind: "free_tier_test", current: false }], mode: "none", acknowledgementsCurrent: false },
  ]);
  assert.deepEqual(h.calls, [{ name: "mcy_ai_get_budget_status", args: { p_actor_id: OWNER_ID } }], "actor from the JWT only");
  assert.deepEqual(h.providerRequests, []);
  assert.deepEqual(h.modelsCalls, []);
});

test("budget RPC failures become stable codes; database text is never echoed", async () => {
  for (const [error, data, code, publicError] of [
    [{ code: "42501", message: "owner_required private detail" }, null, 403, "owner_access_required"],
    [{ code: "XX000", message: "internal private detail" }, null, 503, "owner_service_unavailable"],
    [null, null, 503, "owner_service_unavailable"],
    [null, ["not", "an", "object"], 503, "owner_service_unavailable"],
  ]) {
    const h = harness({ rpc: { mcy_ai_get_budget_status: { data, error } } });
    const r = await send(h, { action: "read_ai_budget" });
    assert.deepEqual(r, { status: code, body: { error: publicError } });
  }
});

test("set_ai_budget_cap forwards a whole micro-USD cap with no coded maximum, the cap switch and the no-cap confirmation, and maps stale revisions", async () => {
  for (const [cap, capEnabled, confirmNoCap] of [[0, true, false], [1, true, false], [Number.MAX_SAFE_INTEGER, true, false], [5, false, true], [5, false, false], [5, true, true]]) {
    const h = harness({ rpc: { mcy_ai_set_budget_cap: args => ({ data: { daily_cap_micro_usd: args.p_daily_cap_micro_usd, cap_enabled: args.p_cap_enabled, revision: 3 }, error: null }) } });
    const r = await send(h, { action: "set_ai_budget_cap", expectedRevision: 2, dailyCapMicroUsd: cap, capEnabled, confirmNoCap, actor_id: OTHER_ID });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.cap, { daily_cap_micro_usd: cap, cap_enabled: capEnabled, revision: 3 });
    // Edge forwards both booleans as sent; whether switching off needed the confirmation is the database's check (PT409 below).
    assert.deepEqual(h.calls, [{ name: "mcy_ai_set_budget_cap", args: {
      p_actor_id: OWNER_ID, p_expected_revision: 2, p_daily_cap_micro_usd: cap, p_cap_enabled: capEnabled, p_confirm_no_cap: confirmNoCap,
    } }]);
  }
  const flags = { capEnabled: true, confirmNoCap: false };
  for (const body of [{ expectedRevision: 2, dailyCapMicroUsd: -1, ...flags }, { expectedRevision: 2, dailyCapMicroUsd: 1.5, ...flags },
    { expectedRevision: 2, dailyCapMicroUsd: "5", ...flags }, { expectedRevision: -1, dailyCapMicroUsd: 5, ...flags }, { dailyCapMicroUsd: 5, ...flags },
    { expectedRevision: 2, ...flags }, { expectedRevision: 2, dailyCapMicroUsd: Number.MAX_SAFE_INTEGER + 1, ...flags },
    // The switch and the confirmation are explicit booleans: missing, null, a string or a number is refused before any RPC.
    { expectedRevision: 2, dailyCapMicroUsd: 5 }, { expectedRevision: 2, dailyCapMicroUsd: 5, capEnabled: true },
    { expectedRevision: 2, dailyCapMicroUsd: 5, confirmNoCap: false }, { expectedRevision: 2, dailyCapMicroUsd: 5, capEnabled: null, confirmNoCap: false },
    { expectedRevision: 2, dailyCapMicroUsd: 5, capEnabled: "false", confirmNoCap: true }, { expectedRevision: 2, dailyCapMicroUsd: 5, capEnabled: false, confirmNoCap: 1 }]) {
    const h = harness();
    assert.deepEqual(await send(h, { action: "set_ai_budget_cap", ...body }), { status: 400, body: { error: "invalid_request" } }, JSON.stringify(body));
    assert.deepEqual(h.calls, []);
  }
  for (const [error, code, body] of [
    [{ code: "PT409", message: "stale_revision" }, 409, { error: "revision_conflict" }],
    // Switching the cap off without the confirmation: a confirmation step the UI can show, then resend with confirmNoCap true.
    [{ code: "PT409", message: "ai_no_cap_unconfirmed" }, 409, { error: "no_cap_unconfirmed", confirmationRequired: "no_cap" }],
    [{ code: "22023", message: "invalid_request" }, 400, { error: "request_rejected" }],
    [{ code: "42501", message: "owner_required" }, 403, { error: "owner_access_required" }],
    [{ code: "40001", message: "could not serialize" }, 503, { error: "owner_service_unavailable" }],
  ]) {
    const h = harness({ rpc: { mcy_ai_set_budget_cap: { data: null, error } } });
    assert.deepEqual(await send(h, { action: "set_ai_budget_cap", expectedRevision: 1, dailyCapMicroUsd: 5, capEnabled: false, confirmNoCap: false }), { status: code, body });
  }
});

test("read_ai_budget forwards the no-cap status as the database gives it: cap_enabled false, remaining null, no warning", async () => {
  const noCap = { ...status([]), cap_enabled: false, remaining_micro_usd: null, warning: false, held_micro_usd: 9 };
  const h = harness({ rpc: { mcy_ai_get_budget_status: { data: noCap, error: null } } });
  const r = await send(h, { action: "read_ai_budget" });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.budget, noCap);
  assert.deepEqual([r.body.budget.cap_enabled, r.body.budget.remaining_micro_usd, r.body.budget.daily_cap_micro_usd], [false, null, 7], "the stored amount is kept for re-enabling");
});

test("set_ai_provider_ack binds the current text and the Edge-computed key fingerprint; withdraw needs no key", async () => {
  const h = harness({ env: { GEMINI_API_KEY: GEMINI_KEY } });
  const r = await send(h, { action: "set_ai_provider_ack", provider: "gemini", kind: "paid_tier_no_logs", acknowledged: true, textVersion: AI_ACK_TEXT_VERSIONS.gemini, keyFingerprint: "ffffffffffff" });
  assert.equal(r.status, 200);
  assert.deepEqual(h.calls, [{ name: "mcy_ai_get_owner_config", args: { p_actor_id: OWNER_ID } }, { name: "mcy_ai_set_provider_ack", args: {
    p_actor_id: OWNER_ID, p_provider: "gemini", p_ack_kind: "paid_project", p_text_version: AI_ACK_TEXT_VERSIONS.gemini,
    p_key_fingerprint: fp(GEMINI_KEY), p_acknowledged: true,
  } }], "the client never chooses the fingerprint");

  const outdated = harness({ env: { GEMINI_API_KEY: GEMINI_KEY } });
  assert.deepEqual(await send(outdated, { action: "set_ai_provider_ack", provider: "gemini", kind: "privacy", acknowledged: true, textVersion: "gemini-ack-older" }),
    { status: 409, body: { error: "ack_text_outdated" } });
  assert.deepEqual(outdated.calls.map(c => c.name), ["mcy_ai_get_owner_config"], "the Owner is checked before any key or text answer");

  const keyless = harness();
  assert.deepEqual(await send(keyless, { action: "set_ai_provider_ack", provider: "anthropic", kind: "privacy", acknowledged: true, textVersion: AI_ACK_TEXT_VERSIONS.anthropic }),
    { status: 409, body: { error: "ai_key_missing" } });
  assert.deepEqual(keyless.calls.map(c => c.name), ["mcy_ai_get_owner_config"], "the Owner is checked before any key answer");

  const withdraw = harness();
  assert.equal((await send(withdraw, { action: "set_ai_provider_ack", provider: "anthropic", kind: "privacy", acknowledged: false })).status, 200);
  assert.deepEqual(withdraw.calls.map(c => c.name), ["mcy_ai_get_owner_config", "mcy_ai_set_provider_ack"]);
  assert.deepEqual(withdraw.calls[1].args,{ p_actor_id: OWNER_ID, p_provider: "anthropic", p_ack_kind: "privacy", p_text_version: null, p_key_fingerprint: null, p_acknowledged: false });

  for (const body of [
    { provider: "anthropic", kind: "paid_tier_no_logs", acknowledged: true, textVersion: AI_ACK_TEXT_VERSIONS.anthropic },
    { provider: "openrouter", kind: "paid_project", acknowledged: true, textVersion: AI_ACK_TEXT_VERSIONS.openrouter },
    { provider: "other", kind: "privacy", acknowledged: true, textVersion: "x-ack" },
    { provider: "gemini", kind: "privacy", acknowledged: "yes", textVersion: AI_ACK_TEXT_VERSIONS.gemini },
    { provider: "gemini", kind: "privacy", acknowledged: true },
  ]) {
    const bad = harness({ env: { GEMINI_API_KEY: GEMINI_KEY, ANTHROPIC_API_KEY: ANTHROPIC_KEY, OPENROUTER_API_KEY: OPENROUTER_KEY } });
    assert.deepEqual(await send(bad, { action: "set_ai_provider_ack", ...body }), { status: 400, body: { error: "invalid_request" } });
    assert.deepEqual(bad.calls, []);
  }
});

const price = (overrides = {}) => ({
  action: "set_ai_model_price", provider: "anthropic", modelId: CLAUDE, inputMicroUsdPerMtok: 11, outputMicroUsdPerMtok: 13,
  sourceUrl: "https://example.invalid/pricing", observedOn: "2026-12-01", expectedRevision: 0,
  confirmLargeChange: false, confirmUnchangedReverified: true, freeTier: false, ...overrides,
});

test("set_ai_model_price forwards both confirmations and turns the two unconfirmed cases into a confirmation step", async () => {
  const h = harness();
  assert.equal((await send(h, price({ actor_id: OTHER_ID }))).status, 200);
  assert.deepEqual(h.calls, [{ name: "mcy_ai_set_model_price", args: {
    p_actor_id: OWNER_ID, p_provider: "anthropic", p_model_id: CLAUDE, p_input_micro_usd_per_mtok: 11, p_output_micro_usd_per_mtok: 13,
    p_source_url: "https://example.invalid/pricing", p_observed_on: "2026-12-01", p_expected_revision: 0,
    p_confirm_large_change: false, p_confirm_unchanged_reverified: true, p_free_tier: false,
  } }]);

  for (const [message, publicError, confirmationRequired] of [
    ["ai_price_change_unconfirmed", "price_change_unconfirmed", "large_change"],
    ["ai_price_reverify_unconfirmed", "price_reverify_unconfirmed", "unchanged_reverified"],
  ]) {
    const unconfirmed = harness({ rpc: { mcy_ai_set_model_price: { data: null, error: { code: "PT409", message } } } });
    assert.deepEqual(await send(unconfirmed, price()), { status: 409, body: { error: publicError, confirmationRequired } });
  }
  const stale = harness({ rpc: { mcy_ai_set_model_price: { data: null, error: { code: "PT409", message: "stale_revision" } } } });
  assert.deepEqual(await send(stale, price()), { status: 409, body: { error: "revision_conflict" } });

  for (const overrides of [
    { inputMicroUsdPerMtok: 0 }, { outputMicroUsdPerMtok: -3 }, { inputMicroUsdPerMtok: 1.25 }, { outputMicroUsdPerMtok: "13" },
    { sourceUrl: "http://example.invalid/pricing" }, { sourceUrl: "https://a.b" }, { sourceUrl: "https://example.invalid/a b" },
    { observedOn: "2026-02-30" }, { observedOn: "01/12/2026" }, { expectedRevision: -1 }, { expectedRevision: "0" },
    { confirmLargeChange: undefined }, { confirmUnchangedReverified: "true" },
    { provider: "openrouter", modelId: "provider/model:free" }, { provider: "gemini", modelId: CLAUDE }, { provider: "other" },
    // freeTier is an explicit boolean; a free row is Gemini only and exactly 0/0; a paid row is never 0.
    { freeTier: undefined }, { freeTier: "false" }, { freeTier: null },
    { freeTier: true, inputMicroUsdPerMtok: 0, outputMicroUsdPerMtok: 0 },
    { freeTier: true, provider: "openrouter", modelId: "provider/model-a", inputMicroUsdPerMtok: 0, outputMicroUsdPerMtok: 0 },
    { freeTier: true, provider: "gemini", modelId: GEMINI }, { freeTier: true, provider: "gemini", modelId: GEMINI, inputMicroUsdPerMtok: 0 },
    { freeTier: true, provider: "gemini", modelId: GEMINI, inputMicroUsdPerMtok: 0, outputMicroUsdPerMtok: -1 },
    { provider: "gemini", modelId: GEMINI, inputMicroUsdPerMtok: 0, outputMicroUsdPerMtok: 0 },
  ]) {
    const bad = harness();
    assert.deepEqual(await send(bad, price(overrides)), { status: 400, body: { error: "invalid_request" } }, JSON.stringify(overrides));
    assert.deepEqual(bad.calls, []);
  }
});

test("Gemini test mode: a free 0/0 Gemini price row is forwarded with p_free_tier true; the confirmation steps still apply", async () => {
  const h = harness();
  const free = price({ provider: "gemini", modelId: GEMINI, inputMicroUsdPerMtok: 0, outputMicroUsdPerMtok: 0, freeTier: true });
  assert.equal((await send(h, free)).status, 200);
  assert.deepEqual(h.calls, [{ name: "mcy_ai_set_model_price", args: {
    p_actor_id: OWNER_ID, p_provider: "gemini", p_model_id: GEMINI, p_input_micro_usd_per_mtok: 0, p_output_micro_usd_per_mtok: 0,
    p_source_url: "https://example.invalid/pricing", p_observed_on: "2026-12-01", p_expected_revision: 0,
    p_confirm_large_change: false, p_confirm_unchanged_reverified: true, p_free_tier: true,
  } }]);
  // Flipping a row between paid and free is a large change the database asks the Owner to confirm (rehearsal); Edge maps it.
  const unconfirmed = harness({ rpc: { mcy_ai_set_model_price: { data: null, error: { code: "PT409", message: "ai_price_change_unconfirmed" } } } });
  assert.deepEqual(await send(unconfirmed, free), { status: 409, body: { error: "price_change_unconfirmed", confirmationRequired: "large_change" } });
});

const geminiStatus = acks => ({ mcy_ai_get_budget_status: { data: status(acks), error: null } });
const gAck = (ack_kind, text_version, key_fingerprint = fp(GEMINI_KEY)) => ({ provider: "gemini", ack_kind, text_version, key_fingerprint });

test("Gemini test mode: read_ai_budget gives each provider's mode ('paid' | 'free_test' | 'none') for the current key and texts", async () => {
  const privacy = gAck("privacy", AI_ACK_TEXT_VERSIONS.gemini);
  for (const [label, acks, mode, kinds] of [
    ["paid project", [privacy, gAck("paid_project", AI_ACK_TEXT_VERSIONS.gemini)], "paid", [true, true, false]],
    ["free-tier test", [privacy, gAck("free_tier_test", AI_FREE_TIER_ACK_TEXT_VERSION)], "free_test", [true, false, true]],
    ["privacy only", [privacy], "none", [true, false, false]],
    ["free-tier test without privacy", [gAck("free_tier_test", AI_FREE_TIER_ACK_TEXT_VERSION)], "none", [false, false, true]],
    ["free-tier test for another key", [privacy, gAck("free_tier_test", AI_FREE_TIER_ACK_TEXT_VERSION, "0123456789ab")], "none", [true, false, false]],
    ["free-tier test of the paid text", [privacy, gAck("free_tier_test", AI_ACK_TEXT_VERSIONS.gemini)], "none", [true, false, false]],
  ]) {
    const h = harness({ env: { GEMINI_API_KEY: GEMINI_KEY }, rpc: geminiStatus(acks) });
    const r = await send(h, { action: "read_ai_budget" });
    const gemini = r.body.providers.find(p => p.provider === "gemini");
    assert.equal(gemini.mode, mode, label);
    assert.equal(gemini.acknowledgementsCurrent, mode !== "none", label);
    assert.deepEqual(gemini.acknowledgements.map(a => a.current), kinds, label);
    assert.equal(gemini.freeTierAckTextVersion, AI_FREE_TIER_ACK_TEXT_VERSION);
  }
  // Without the Gemini key there is no mode, whatever was recorded.
  const keyless = harness({ rpc: geminiStatus([gAck("privacy", AI_ACK_TEXT_VERSIONS.gemini), gAck("free_tier_test", AI_FREE_TIER_ACK_TEXT_VERSION)]) });
  assert.equal((await send(keyless, { action: "read_ai_budget" })).body.providers.find(p => p.provider === "gemini").mode, "none");
});

test("Gemini test mode: set_ai_provider_ack takes free_tier_test for Gemini only, with its own text; the database's mode switch is passed through", async () => {
  const switched = { provider: "gemini", ack_kind: "free_tier_test", text_version: AI_FREE_TIER_ACK_TEXT_VERSION, key_fingerprint: fp(GEMINI_KEY), withdrawn_kind: "paid_project" };
  const h = harness({ env: { GEMINI_API_KEY: GEMINI_KEY }, rpc: { mcy_ai_set_provider_ack: { data: switched, error: null } } });
  const r = await send(h, { action: "set_ai_provider_ack", provider: "gemini", kind: "free_tier_test", acknowledged: true, textVersion: AI_FREE_TIER_ACK_TEXT_VERSION });
  assert.deepEqual(r, { status: 200, body: { acknowledgement: switched } }, "withdrawn_kind tells the screen paid mode was withdrawn");
  assert.deepEqual(h.calls[1], { name: "mcy_ai_set_provider_ack", args: {
    p_actor_id: OWNER_ID, p_provider: "gemini", p_ack_kind: "free_tier_test", p_text_version: AI_FREE_TIER_ACK_TEXT_VERSION,
    p_key_fingerprint: fp(GEMINI_KEY), p_acknowledged: true,
  } });
  // The paid texts never stand in for the free-tier text, and the reverse.
  for (const [kind, textVersion] of [["free_tier_test", AI_ACK_TEXT_VERSIONS.gemini], ["paid_tier_no_logs", AI_FREE_TIER_ACK_TEXT_VERSION], ["privacy", AI_FREE_TIER_ACK_TEXT_VERSION]]) {
    const outdated = harness({ env: { GEMINI_API_KEY: GEMINI_KEY } });
    assert.deepEqual(await send(outdated, { action: "set_ai_provider_ack", provider: "gemini", kind, acknowledged: true, textVersion }), { status: 409, body: { error: "ack_text_outdated" } }, kind);
    assert.deepEqual(outdated.calls.map(c => c.name), ["mcy_ai_get_owner_config"]);
  }
  // Withdrawing free-tier test mode needs no key.
  const withdraw = harness();
  assert.equal((await send(withdraw, { action: "set_ai_provider_ack", provider: "gemini", kind: "free_tier_test", acknowledged: false })).status, 200);
  assert.deepEqual(withdraw.calls[1].args, { p_actor_id: OWNER_ID, p_provider: "gemini", p_ack_kind: "free_tier_test", p_text_version: null, p_key_fingerprint: null, p_acknowledged: false });
  // Any other provider: 400 before any RPC.
  for (const provider of ["anthropic", "openrouter"]) {
    const bad = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY, OPENROUTER_API_KEY: OPENROUTER_KEY } });
    assert.deepEqual(await send(bad, { action: "set_ai_provider_ack", provider, kind: "free_tier_test", acknowledged: true, textVersion: AI_FREE_TIER_ACK_TEXT_VERSION }), { status: 400, body: { error: "invalid_request" } }, provider);
    assert.deepEqual(bad.calls, []);
  }
});

test("read_ai_priority checks the Owner before reading an order any account may read", async () => {
  const denied = harness({ rpc: { mcy_ai_get_owner_config: { data: null, error: { code: "42501", message: "Owner role required" } } } });
  assert.deepEqual(await send(denied, { action: "read_ai_priority" }), { status: 403, body: { error: "owner_access_required" } });
  assert.deepEqual(denied.calls.map(c => c.name), ["mcy_ai_get_owner_config"]);

  const order = { providers: ["anthropic", "openrouter"], models: [{ provider: "anthropic", model_id: CLAUDE }], revision: 4, updated_at: null };
  const h = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY }, rpc: { mcy_ai_get_priority_order: { data: order, error: null } } });
  const r = await send(h, { action: "read_ai_priority" });
  assert.deepEqual(r, { status: 200, body: { order, providers: [
    { provider: "openrouter", keyConfigured: false }, { provider: "anthropic", keyConfigured: true }, { provider: "gemini", keyConfigured: false },
  ] } });
  assert.deepEqual(h.calls, [
    { name: "mcy_ai_get_owner_config", args: { p_actor_id: OWNER_ID } },
    { name: "mcy_ai_get_priority_order", args: { p_actor_id: OWNER_ID } },
  ]);
});

test("set_ai_priority sends a strictly checked order with database field names", async () => {
  const h = harness();
  const body = { action: "set_ai_priority", expectedRevision: 4, providers: ["gemini", "anthropic"], models: [{ provider: "gemini", modelId: GEMINI }, { provider: "anthropic", modelId: CLAUDE }] };
  assert.equal((await send(h, body)).status, 200);
  assert.deepEqual(h.calls, [{ name: "mcy_ai_set_priority_order", args: {
    p_actor_id: OWNER_ID, p_expected_revision: 4, p_providers: ["gemini", "anthropic"],
    p_models: [{ provider: "gemini", model_id: GEMINI }, { provider: "anthropic", model_id: CLAUDE }],
  } }]);

  for (const overrides of [
    { providers: [] }, { providers: ["gemini", "gemini"] }, { providers: ["gemini", "anthropic", "openrouter", "other"] }, { providers: "gemini" },
    { models: [{ provider: "openrouter", modelId: "provider/model-a" }] },
    { models: [{ provider: "gemini", modelId: GEMINI }, { provider: "gemini", modelId: GEMINI }] },
    { models: [{ provider: "gemini", modelId: GEMINI, extra: 1 }] },
    { models: [{ provider: "gemini", model_id: GEMINI }] },
    { models: [{ provider: "anthropic", modelId: GEMINI }] },
    { models: Array.from({ length: 31 }, (_, i) => ({ provider: "gemini", modelId: `gemini-fixture-${i}` })) },
    { expectedRevision: undefined },
  ]) {
    const bad = harness();
    assert.deepEqual(await send(bad, { ...body, ...overrides }), { status: 400, body: { error: "invalid_request" } }, JSON.stringify(overrides));
    assert.deepEqual(bad.calls, []);
  }
  const stale = harness({ rpc: { mcy_ai_set_priority_order: { data: null, error: { code: "PT409", message: "stale_revision" } } } });
  assert.deepEqual(await send(stale, body), { status: 409, body: { error: "revision_conflict" } });
});

const save = (overrides = {}) => ({ action: "save_ai", config: { ...CONFIG, provider: "anthropic", ...overrides } });

test("save_ai with a provider uses the v2 RPC; disabled saves need no key and call no provider", async () => {
  const h = harness();
  const r = await send(h, { ...save(), actor_id: OTHER_ID });
  assert.equal(r.status, 200);
  assert.deepEqual(h.calls, [{ name: "mcy_ai_save_owner_config_v2", args: {
    p_actor_id: OWNER_ID, p_expected_version: 1, p_enabled: false, p_provider: "anthropic", p_model_id: "",
    p_system_prompt: CONFIG.system_prompt, p_temperature: 0.3, p_max_output_tokens: 320, p_per_user_daily_limit: 10, p_global_daily_limit: 100,
  } }]);
  assert.deepEqual(h.providerRequests, []);
  assert.deepEqual(h.modelsCalls, []);

  for (const config of [{ provider: "other" }, { provider: null }, { temperature: "low" }, { version_no: 1.5 }]) {
    const bad = harness();
    assert.deepEqual(await send(bad, save(config)), { status: 400, body: { error: "invalid_configuration" } });
    assert.deepEqual(bad.calls, []);
  }
});

test("enabling a provider needs that provider's key behind the staging gate, the current version and its live catalogue", async () => {
  // Only the OpenRouter key is set: enabling Anthropic stays closed.
  const otherKey = harness({ env: { OPENROUTER_API_KEY: OPENROUTER_KEY, ...OPEN_GATE } });
  assert.deepEqual(await send(otherKey, save({ enabled: true, model_id: CLAUDE })), { status: 409, body: { error: "ai_staging_gate_closed" } });
  assert.deepEqual(otherKey.calls.map(c => c.name), ["mcy_ai_get_owner_config"], "the Owner is checked before the gate answer");
  assert.deepEqual(otherKey.providerRequests, []);
  const gateClosed = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY, MCY_AI_ENABLE_STAGING: "true" } });
  assert.deepEqual(await send(gateClosed, save({ enabled: true, model_id: CLAUDE })), { status: 409, body: { error: "ai_staging_gate_closed" } });

  const ok = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY, ...OPEN_GATE } });
  assert.equal((await send(ok, save({ enabled: true, model_id: CLAUDE }))).status, 200);
  assert.deepEqual(ok.calls.map(c => c.name), ["mcy_ai_get_owner_config", "mcy_ai_save_owner_config_v2"]);
  assert.equal(ok.providerRequests.length, 1);
  assert.match(ok.providerRequests[0].url, /^https:\/\/api\.anthropic\.com\/v1\/models\?/);
  assert.equal(ok.providerRequests[0].hasBody, false, "only the model list is read; nothing is generated");

  const gemini = harness({ env: { GEMINI_API_KEY: GEMINI_KEY, ...OPEN_GATE } });
  assert.equal((await send(gemini, save({ provider: "gemini", enabled: true, model_id: GEMINI }))).status, 200);
  assert.equal(gemini.calls[gemini.calls.length - 1].args.p_provider, "gemini");

  const openrouter = harness({ env: { OPENROUTER_API_KEY: OPENROUTER_KEY, ...OPEN_GATE } });
  assert.equal((await send(openrouter, save({ provider: "openrouter", enabled: true, model_id: "provider/model-a" }))).status, 200);
  assert.deepEqual(openrouter.modelsCalls, [OPENROUTER_KEY]);

  const notListed = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY, ...OPEN_GATE }, anthropicModels: ["claude-fixture-other"] });
  assert.deepEqual(await send(notListed, save({ enabled: true, model_id: CLAUDE })), { status: 400, body: { error: "unsupported_model" } });
  assert.equal(notListed.calls.some(c => c.name === "mcy_ai_save_owner_config_v2"), false);

  const wrongShape = harness({ env: { OPENROUTER_API_KEY: OPENROUTER_KEY, ...OPEN_GATE }, models: [{ id: "provider/model:free" }] });
  assert.deepEqual(await send(wrongShape, save({ provider: "openrouter", enabled: true, model_id: "provider/model:free" })), { status: 400, body: { error: "unsupported_model" } });
  assert.deepEqual(wrongShape.modelsCalls, []);

  const down = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY, ...OPEN_GATE }, providerError: true });
  assert.deepEqual(await send(down, save({ enabled: true, model_id: CLAUDE })), { status: 503, body: { error: "model_catalog_unavailable" } });

  const changed = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY, ...OPEN_GATE }, rpc: { mcy_ai_get_owner_config: { data: { ...CONFIG, version_no: 2 }, error: null } } });
  assert.deepEqual(await send(changed, save({ enabled: true, model_id: CLAUDE })), { status: 409, body: { error: "configuration_conflict" } });
  assert.deepEqual(changed.providerRequests, []);
});

test("a signed-in non-Owner gets the same 403 whether or not a provider key is set, and learns nothing about keys or gates", async () => {
  const notOwner = { mcy_ai_get_owner_config: { data: null, error: { code: "42501", message: "owner_required" } } };
  const requests = [
    { action: "set_ai_provider_ack", provider: "anthropic", kind: "privacy", acknowledged: true, textVersion: AI_ACK_TEXT_VERSIONS.anthropic },
    { action: "set_ai_provider_ack", provider: "gemini", kind: "paid_tier_no_logs", acknowledged: true, textVersion: "gemini-ack-older" },
    { action: "set_ai_provider_ack", provider: "anthropic", kind: "privacy", acknowledged: false },
    { action: "set_ai_provider_ack", provider: "gemini", kind: "free_tier_test", acknowledged: true, textVersion: AI_FREE_TIER_ACK_TEXT_VERSION },
    save({ enabled: true, model_id: CLAUDE }),
    save({ provider: "gemini", enabled: true, model_id: GEMINI }),
    { action: "read_ai_priority" },
  ];
  for (const body of requests) {
    const answers = [];
    for (const env of [{}, { ANTHROPIC_API_KEY: ANTHROPIC_KEY, GEMINI_API_KEY: GEMINI_KEY, ...OPEN_GATE }]) {
      const h = harness({ env, rpc: notOwner });
      const r = await send(h, body);
      assert.deepEqual(r, { status: 403, body: { error: "owner_access_required" } }, JSON.stringify(body));
      assert.deepEqual(h.calls.map(c => c.name), ["mcy_ai_get_owner_config"], "nothing runs after the failed Owner check");
      assert.deepEqual(h.providerRequests, []); assert.deepEqual(h.modelsCalls, []);
      answers.push(r);
    }
    assert.deepEqual(answers[0], answers[1], "the answer does not depend on which keys exist");
  }
});

test("v2 save errors keep the applied save's public codes", async () => {
  for (const [code, status, publicError] of [
    ["PT409", 409, "configuration_conflict"], ["40001", 503, "owner_service_unavailable"],
    ["42501", 403, "owner_access_required"], ["22023", 400, "configuration_rejected"],
  ]) {
    const h = harness({ rpc: { mcy_ai_save_owner_config_v2: { data: null, error: { code, message: "ai_config_changed; private row data" } } } });
    assert.deepEqual(await send(h, save()), { status, body: { error: publicError } });
  }
});

test("budget code imports no money amount and sets no cap maximum", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../supabase/functions/_shared/aiBudgetOwner.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /\$\s?\d|\bUSD\s?\d|max(?:imum)?_?cap|cap_?max/i);
  assert.doesNotMatch(source, /console\.|\.from\(/, "no logging and no direct table access");
});
