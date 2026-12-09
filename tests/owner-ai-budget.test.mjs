// S4 Owner actions for the AI budget, acknowledgements, prices, provider order and the provider-aware save
// (supabase/functions/_shared/aiBudgetOwner.ts over draft migration 20261205111355). Offline: fake RPCs and fake provider
// lists only; no key below is real and no provider is called.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { createOwnerControlPlaneHandler } from "../supabase/functions/_shared/ownerControlPlane.ts";
import { AI_ACK_TEXT_VERSIONS, AI_FREE_TIER_ACK_TEXT_VERSION } from "../supabase/functions/_shared/aiProviderSelection.ts";
import { readBoundedJson, RequestBodyTimeoutError, RequestBodyTooLargeError } from "../supabase/functions/_shared/boundedRequest.ts";
import { AI_MODEL_LIST_MAX } from "../supabase/functions/_shared/aiBudgetOwner.ts";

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
  const calls = [], providerRequests = [], modelsCalls = [], providerHeaders = [];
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
    readModels: async key => { modelsCalls.push(key); if (options.modelError) throw options.modelError === true ? new Error("down") : options.modelError; return options.models ?? [{ id: "provider/model-a" }]; },
    fetchProvider: async (url, init) => {
      providerRequests.push({ url, method: init?.method, hasBody: Boolean(init?.body) });
      providerHeaders.push(init?.headers ?? {});
      if (options.providerError) return new Response("{}", { status: 500 });
      if (options.providerResponse) return await options.providerResponse(url);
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
  return { handler, calls, providerRequests, modelsCalls, providerHeaders };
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
  assert.deepEqual(r.body.gate, { stagingUrl: true, stagingFlag: false, spendControlFlag: false }, "booleans only; the key half is per provider");
  assert.deepEqual(r.body.providers, [
    { provider: "openrouter", keyConfigured: true, keyFingerprint: fp(OPENROUTER_KEY), ackTextVersion: AI_ACK_TEXT_VERSIONS.openrouter, freeTierAckTextVersion: null, acknowledgements: [{ kind: "privacy", current: true }], mode: "paid", acknowledgementsCurrent: true, freeTierExpiresAt: null, freeTierExpired: false },
    { provider: "anthropic", keyConfigured: false, keyFingerprint: null, ackTextVersion: AI_ACK_TEXT_VERSIONS.anthropic, freeTierAckTextVersion: null, acknowledgements: [{ kind: "privacy", current: false }], mode: "none", acknowledgementsCurrent: false, freeTierExpiresAt: null, freeTierExpired: false, workspaceConfigured: false },
    { provider: "gemini", keyConfigured: true, keyFingerprint: fp(GEMINI_KEY), ackTextVersion: AI_ACK_TEXT_VERSIONS.gemini, freeTierAckTextVersion: AI_FREE_TIER_ACK_TEXT_VERSION, acknowledgements: [{ kind: "privacy", current: true }, { kind: "paid_tier_no_logs", current: false }, { kind: "free_tier_test", current: false }], mode: "none", acknowledgementsCurrent: false, freeTierExpiresAt: null, freeTierExpired: false },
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
const DAY_MS = 24 * 60 * 60 * 1000;
const iso = ms => new Date(ms).toISOString();
// Status rows as the database returns them: a free_tier_test row carries expires_at (acknowledged_at + 30 days) and expired;
// by default it was recorded one day ago (current). Other kinds never expire.
const gAck = (ack_kind, text_version, key_fingerprint = fp(GEMINI_KEY), over = {}) => {
  const at = Date.now() - DAY_MS;
  const free = ack_kind === "free_tier_test";
  return { provider: "gemini", ack_kind, text_version, key_fingerprint, acknowledged_at: iso(at),
    expires_at: free ? iso(at + 30 * DAY_MS) : null, expired: false, ...over };
};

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
  const switched = { provider: "gemini", ack_kind: "free_tier_test", text_version: AI_FREE_TIER_ACK_TEXT_VERSION, key_fingerprint: fp(GEMINI_KEY), withdrawn_kind: "paid_project",
    acknowledged_at: "2026-12-04T10:00:00.123456+00:00", expires_at: "2027-01-03T10:00:00.123456+00:00", renewed: false };
  const h = harness({ env: { GEMINI_API_KEY: GEMINI_KEY }, rpc: { mcy_ai_set_provider_ack: { data: switched, error: null } } });
  const r = await send(h, { action: "set_ai_provider_ack", provider: "gemini", kind: "free_tier_test", acknowledged: true, textVersion: AI_FREE_TIER_ACK_TEXT_VERSION });
  assert.deepEqual(r, { status: 200, body: { acknowledgement: switched, freeTierExpiresAt: "2027-01-03T10:00:00.123Z" } },
    "withdrawn_kind tells the screen paid mode was withdrawn; freeTierExpiresAt is the new end of the 30 days");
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

test("Gemini test mode expires 30 days after it was recorded: read_ai_budget gives freeTierExpiresAt and freeTierExpired, and an expired test is mode 'none'", async () => {
  const privacy = gAck("privacy", AI_ACK_TEXT_VERSIONS.gemini);
  const now = Date.now();
  const read = async acks => (await send(harness({ env: { GEMINI_API_KEY: GEMINI_KEY }, rpc: geminiStatus(acks) }), { action: "read_ai_budget" }))
    .body.providers.find(p => p.provider === "gemini");
  // Current (day 1 and day 29): free_test, with the database's expiry passed on as ISO.
  for (const age of [1, 29]) {
    const at = now - age * DAY_MS;
    const g = await read([privacy, gAck("free_tier_test", AI_FREE_TIER_ACK_TEXT_VERSION, undefined, { acknowledged_at: iso(at), expires_at: iso(at + 30 * DAY_MS) })]);
    assert.deepEqual([g.mode, g.freeTierExpiresAt, g.freeTierExpired, g.acknowledgements.map(a => a.current)],
      ["free_test", iso(at + 30 * DAY_MS), false, [true, false, true]], `day ${age}`);
  }
  // Expired: the database says so, or its expiry has passed, or Edge's own 30-day rule says so, or the expiry is missing
  // or unreadable (fail closed). Each gives mode 'none', the free-tier kind not current, freeTierExpired true.
  const at31 = now - 31 * DAY_MS;
  for (const [label, over, shown] of [
    ["database flag", { expired: true }, undefined],
    ["expiry passed", { acknowledged_at: iso(at31), expires_at: iso(at31 + 30 * DAY_MS) }, iso(at31 + 30 * DAY_MS)],
    // Never a future date next to freeTierExpired: the earlier of the two ends is shown.
    ["Edge 30-day rule (database expiry later)", { acknowledged_at: iso(at31), expires_at: iso(now + DAY_MS) }, iso(at31 + 30 * DAY_MS)],
    ["expires_at missing", { expires_at: null }, "edge"],
    ["expires_at unreadable", { expires_at: "soon" }, "edge"],
    ["expired flag missing", { expired: undefined }, undefined],
    ["acknowledged_at missing", { acknowledged_at: undefined }, undefined],
  ]) {
    const row = gAck("free_tier_test", AI_FREE_TIER_ACK_TEXT_VERSION, undefined, over);
    const g = await read([privacy, row]);
    assert.deepEqual([g.mode, g.freeTierExpired, g.acknowledgementsCurrent, g.acknowledgements.map(a => a.current)],
      ["none", true, false, [true, false, false]], label);
    const expected = shown === undefined ? row.expires_at : shown === "edge" ? iso(Date.parse(row.acknowledged_at) + 30 * DAY_MS) : shown;
    assert.equal(g.freeTierExpiresAt, expected, label);
  }
  // Paid mode never expires: an old paid_project stays paid, and a leftover expired free row beside it does not matter.
  const oldPaid = gAck("paid_project", AI_ACK_TEXT_VERSIONS.gemini, undefined, { acknowledged_at: iso(now - 90 * DAY_MS) });
  const paid = await read([privacy, oldPaid]);
  assert.deepEqual([paid.mode, paid.freeTierExpiresAt, paid.freeTierExpired], ["paid", null, false]);
  // A free row for another key or another text is not this key's test: nothing to expire.
  const other = await read([privacy, gAck("free_tier_test", AI_FREE_TIER_ACK_TEXT_VERSION, "0123456789ab", { expired: true })]);
  assert.deepEqual([other.mode, other.freeTierExpiresAt, other.freeTierExpired], ["none", null, false]);
  // Other providers never carry a free-tier window.
  const h = harness({ env: { GEMINI_API_KEY: GEMINI_KEY, ANTHROPIC_API_KEY: ANTHROPIC_KEY }, rpc: geminiStatus([privacy]) });
  for (const p of (await send(h, { action: "read_ai_budget" })).body.providers.filter(p => p.provider !== "gemini")) {
    assert.deepEqual([p.freeTierExpiresAt, p.freeTierExpired], [null, false], p.provider);
  }
});

test("Gemini test mode: recording free_tier_test again restarts the 30 days (the database's renewal is passed through); other kinds and withdrawals carry no expiry; an unreadable expiry fails closed", async () => {
  const renewed = { provider: "gemini", ack_kind: "free_tier_test", acknowledged: true, changed: true, renewed: true, withdrawn_kind: null,
    text_version: AI_FREE_TIER_ACK_TEXT_VERSION, key_fingerprint: fp(GEMINI_KEY), acknowledged_at: "2026-12-04T10:00:00+00:00", expires_at: "2027-01-03T10:00:00+00:00" };
  const body = { action: "set_ai_provider_ack", provider: "gemini", kind: "free_tier_test", acknowledged: true, textVersion: AI_FREE_TIER_ACK_TEXT_VERSION };
  const h = harness({ env: { GEMINI_API_KEY: GEMINI_KEY }, rpc: { mcy_ai_set_provider_ack: { data: renewed, error: null } } });
  assert.deepEqual(await send(h, body), { status: 200, body: { acknowledgement: renewed, freeTierExpiresAt: "2027-01-03T10:00:00.000Z" } });
  // There is no "extend" input: a renewal is the same recording, with the same text, key and Owner checks.
  assert.deepEqual(h.calls[1].args, { p_actor_id: OWNER_ID, p_provider: "gemini", p_ack_kind: "free_tier_test", p_text_version: AI_FREE_TIER_ACK_TEXT_VERSION,
    p_key_fingerprint: fp(GEMINI_KEY), p_acknowledged: true });
  for (const expires_at of [undefined, null, "soon"]) {
    const broken = harness({ env: { GEMINI_API_KEY: GEMINI_KEY }, rpc: { mcy_ai_set_provider_ack: { data: { ...renewed, expires_at }, error: null } } });
    assert.deepEqual(await send(broken, body), { status: 503, body: { error: "owner_service_unavailable" } }, String(expires_at));
  }
  const paidAck = { provider: "gemini", ack_kind: "paid_project", changed: true, expires_at: null, renewed: false };
  const paid = harness({ env: { GEMINI_API_KEY: GEMINI_KEY }, rpc: { mcy_ai_set_provider_ack: { data: paidAck, error: null } } });
  assert.deepEqual(await send(paid, { action: "set_ai_provider_ack", provider: "gemini", kind: "paid_tier_no_logs", acknowledged: true, textVersion: AI_ACK_TEXT_VERSIONS.gemini }),
    { status: 200, body: { acknowledgement: paidAck, freeTierExpiresAt: null } });
  const withdrawn = { provider: "gemini", ack_kind: "free_tier_test", acknowledged: false, changed: true };
  const withdraw = harness({ rpc: { mcy_ai_set_provider_ack: { data: withdrawn, error: null } } });
  assert.deepEqual(await send(withdraw, { action: "set_ai_provider_ack", provider: "gemini", kind: "free_tier_test", acknowledged: false }),
    { status: 200, body: { acknowledgement: withdrawn, freeTierExpiresAt: null } });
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

const BOTH_KEYS = { ANTHROPIC_API_KEY: ANTHROPIC_KEY, GEMINI_API_KEY: GEMINI_KEY };

test("set_ai_priority sends a strictly checked order with database field names", async () => {
  const h = harness({ env: BOTH_KEYS });
  const body = { action: "set_ai_priority", expectedRevision: 4, providers: ["gemini", "anthropic"], models: [{ provider: "gemini", modelId: GEMINI }, { provider: "anthropic", modelId: CLAUDE }] };
  assert.equal((await send(h, body)).status, 200);
  assert.deepEqual(h.calls, [
    { name: "mcy_ai_get_owner_config", args: { p_actor_id: OWNER_ID } },
    { name: "mcy_ai_get_priority_order", args: { p_actor_id: OWNER_ID } },
    { name: "mcy_ai_set_priority_order", args: {
      p_actor_id: OWNER_ID, p_expected_revision: 4, p_providers: ["gemini", "anthropic"],
      p_models: [{ provider: "gemini", model_id: GEMINI }, { provider: "anthropic", model_id: CLAUDE }],
    } },
  ]);
  assert.equal(h.providerRequests.length, 2, "each new model is checked against its provider's live list");
  assert.ok(h.providerRequests.every(r => r.hasBody === false), "list reads only; nothing is generated");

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
  const stale = harness({ env: BOTH_KEYS, rpc: { mcy_ai_set_priority_order: { data: null, error: { code: "PT409", message: "stale_revision" } } } });
  assert.deepEqual(await send(stale, body), { status: 409, body: { error: "revision_conflict" } });
});

const priority = models => ({ action: "set_ai_priority", expectedRevision: 4, providers: ["gemini", "anthropic", "openrouter"], models });
const storedOrder = models => ({ mcy_ai_get_priority_order: { data: { providers: ["gemini", "anthropic", "openrouter"], models, revision: 4, updated_at: null }, error: null } });

test("Model list (Owner 5/12): set_ai_priority refuses a new model id that is not in its provider's live list, so a typo is never saved", async () => {
  const typo = harness({ env: BOTH_KEYS });
  assert.deepEqual(await send(typo, priority([{ provider: "gemini", modelId: "gemini-fixture-flahs" }])),
    { status: 400, body: { error: "model_not_listed", provider: "gemini", modelId: "gemini-fixture-flahs" } });
  assert.equal(typo.calls.some(c => c.name === "mcy_ai_set_priority_order"), false);

  // A second provider's typo is found after the first provider passes.
  const second = harness({ env: BOTH_KEYS });
  assert.deepEqual(await send(second, priority([{ provider: "gemini", modelId: GEMINI }, { provider: "anthropic", modelId: "claude-fixture-typo" }])),
    { status: 400, body: { error: "model_not_listed", provider: "anthropic", modelId: "claude-fixture-typo" } });
  assert.equal(second.calls.some(c => c.name === "mcy_ai_set_priority_order"), false);

  // No key for that provider: no new model at all (never free text), and the provider is not called.
  const keyless = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY } });
  assert.deepEqual(await send(keyless, priority([{ provider: "gemini", modelId: GEMINI }])), { status: 409, body: { error: "ai_key_missing", provider: "gemini" } });
  assert.deepEqual(keyless.providerRequests, []);
  assert.equal(keyless.calls.some(c => c.name === "mcy_ai_set_priority_order"), false);
  const openrouterKeyless = harness({ env: BOTH_KEYS });
  assert.deepEqual(await send(openrouterKeyless, priority([{ provider: "openrouter", modelId: "provider/model-a" }])), { status: 409, body: { error: "ai_key_missing", provider: "openrouter" } });
  assert.deepEqual(openrouterKeyless.modelsCalls, []);

  // The list cannot be read: nothing is saved.
  const down = harness({ env: BOTH_KEYS, providerError: true });
  assert.deepEqual(await send(down, priority([{ provider: "anthropic", modelId: CLAUDE }])), { status: 503, body: { error: "models_unavailable", provider: "anthropic", reason: "provider_error" } });
  assert.equal(down.calls.some(c => c.name === "mcy_ai_set_priority_order"), false);
  const openrouterDown = harness({ env: { OPENROUTER_API_KEY: OPENROUTER_KEY }, modelError: true });
  assert.deepEqual(await send(openrouterDown, priority([{ provider: "openrouter", modelId: "provider/model-a" }])), { status: 503, body: { error: "models_unavailable", provider: "openrouter", reason: "network" } });

  // OpenRouter: listed through readModels with its own key.
  const openrouter = harness({ env: { OPENROUTER_API_KEY: OPENROUTER_KEY } });
  assert.equal((await send(openrouter, priority([{ provider: "openrouter", modelId: "provider/model-a" }]))).status, 200);
  assert.deepEqual(openrouter.modelsCalls, [OPENROUTER_KEY]);

  // The stored order cannot be read: stable code, nothing saved, no provider call.
  const unread = harness({ env: BOTH_KEYS, rpc: { mcy_ai_get_priority_order: { data: null, error: { code: "XX000", message: "private detail" } } } });
  assert.deepEqual(await send(unread, priority([{ provider: "gemini", modelId: GEMINI }])), { status: 503, body: { error: "owner_service_unavailable" } });
  assert.deepEqual(unread.providerRequests, []);
});

test("Model list (Owner 5/12): entries already in the stored order are kept untouched; only newly added models are checked", async () => {
  // The provider no longer lists the stored Gemini model and its key is gone: re-saving the order (here: a new provider
  // order) still works, and nothing is called for it.
  const kept = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY }, geminiModels: [], rpc: storedOrder([{ provider: "gemini", model_id: GEMINI }]) });
  const reordered = { ...priority([{ provider: "gemini", modelId: GEMINI }]), providers: ["anthropic", "gemini", "openrouter"] };
  assert.equal((await send(kept, reordered)).status, 200);
  assert.deepEqual(kept.providerRequests, []);
  assert.deepEqual(kept.calls[kept.calls.length - 1].args.p_models, [{ provider: "gemini", model_id: GEMINI }]);

  // Adding a new Anthropic model next to the stored Gemini one checks Anthropic only.
  const added = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY }, rpc: storedOrder([{ provider: "gemini", model_id: GEMINI }]) });
  assert.equal((await send(added, priority([{ provider: "gemini", modelId: GEMINI }, { provider: "anthropic", modelId: CLAUDE }]))).status, 200);
  assert.equal(added.providerRequests.length, 1);
  assert.match(added.providerRequests[0].url, /^https:\/\/api\.anthropic\.com\/v1\/models\?/);

  // Removing a model needs no list either.
  const removed = harness({ rpc: storedOrder([{ provider: "gemini", model_id: GEMINI }]) });
  assert.equal((await send(removed, priority([]))).status, 200);
  assert.deepEqual(removed.providerRequests, []);
});

test("Model list (Owner 5/12): read_ai_models returns the live ids and names only (plus a price only where the provider lists one)", async () => {
  const anthropic = harness({ env: BOTH_KEYS, anthropicModels: [CLAUDE, "claude-fixture-second"] });
  assert.deepEqual(await send(anthropic, { action: "read_ai_models", provider: "anthropic" }), { status: 200, body: { provider: "anthropic", models: [
    { id: CLAUDE, name: CLAUDE }, { id: "claude-fixture-second", name: "claude-fixture-second" },
  ], truncated: false } });
  assert.deepEqual(anthropic.calls.map(c => c.name), ["mcy_ai_get_owner_config"], "Owner first; no other RPC");
  assert.equal(anthropic.providerRequests.length, 1);
  assert.equal(anthropic.providerRequests[0].hasBody, false);

  const gemini = harness({ env: BOTH_KEYS });
  assert.deepEqual(await send(gemini, { action: "read_ai_models", provider: "gemini" }), { status: 200, body: { provider: "gemini", models: [{ id: GEMINI, name: GEMINI }], truncated: false } });

  // OpenRouter lists its own per-token price; an id the database cannot store (':' variant) and a malformed price are left out.
  const openrouter = harness({ env: { OPENROUTER_API_KEY: OPENROUTER_KEY }, models: [
    { id: "provider/model-a", name: "Model A", inputCostPerToken: "0.0000001", outputCostPerToken: "0.0000004" },
    { id: "provider/model-b", name: "Model B", inputCostPerToken: "-1", outputCostPerToken: "0.1" },
    { id: "provider/model-c:free", name: "Model C free" },
  ] });
  assert.deepEqual(await send(openrouter, { action: "read_ai_models", provider: "openrouter" }), { status: 200, body: { provider: "openrouter", models: [
    { id: "provider/model-a", name: "Model A", inputCostPerToken: "0.0000001", outputCostPerToken: "0.0000004" },
    { id: "provider/model-b", name: "Model B" },
  ], truncated: false } });
  assert.deepEqual(openrouter.modelsCalls, [OPENROUTER_KEY]);

  // Strict request.
  for (const body of [
    { action: "read_ai_models" }, { action: "read_ai_models", provider: "other" }, { action: "read_ai_models", provider: "gemini", extra: 1 },
    { action: "read_ai_models", provider: ["gemini"] }, { action: "read_ai_models", provider: "Gemini" },
  ]) {
    const bad = harness({ env: BOTH_KEYS });
    assert.deepEqual(await send(bad, body), { status: 400, body: { error: "invalid_request" } }, JSON.stringify(body));
    assert.deepEqual(bad.calls, []); assert.deepEqual(bad.providerRequests, []);
  }

  // No key: stable code, no provider call. List down: stable code, provider text never echoed.
  const keyless = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY } });
  assert.deepEqual(await send(keyless, { action: "read_ai_models", provider: "gemini" }), { status: 409, body: { error: "ai_key_missing" } });
  assert.deepEqual(keyless.providerRequests, []);
  const down = harness({ env: BOTH_KEYS, providerError: true });
  assert.deepEqual(await send(down, { action: "read_ai_models", provider: "anthropic" }), { status: 503, body: { error: "models_unavailable", reason: "provider_error" } });
  const openrouterDown = harness({ env: { OPENROUTER_API_KEY: OPENROUTER_KEY }, modelError: true });
  assert.deepEqual(await send(openrouterDown, { action: "read_ai_models", provider: "openrouter" }), { status: 503, body: { error: "models_unavailable", reason: "network" } });
});

test("Model list (R3): read_ai_models returns at most AI_MODEL_LIST_MAX (500) models with truncated set; names lose control and bidi characters", async () => {
  assert.equal(AI_MODEL_LIST_MAX, 500);
  const many = Array.from({ length: AI_MODEL_LIST_MAX + 1 }, (_, i) => ({ id: `provider/model-${String(i).padStart(3, "0")}`, name: `Model ${i}` }));
  many[0].name = "Mo\u0000del\u001b[31m Zero\u0007";
  many[1].name = "‮evil‬ ​name⁦⁩";
  many[2].name = "\u0000​‮";  // nothing printable left: the id stands in
  many[3].name = "  \n\t ";
  const h = harness({ env: { OPENROUTER_API_KEY: OPENROUTER_KEY }, models: many });
  const r = await send(h, { action: "read_ai_models", provider: "openrouter" });
  assert.equal(r.status, 200); assert.equal(r.body.truncated, true);
  assert.equal(r.body.models.length, AI_MODEL_LIST_MAX);
  assert.deepEqual(r.body.models.slice(0, 4).map(m => m.name), ["Model[31m Zero", "evil name", "provider/model-002", "provider/model-003"]);
  assert.equal(r.body.models[r.body.models.length - 1].id, `provider/model-${AI_MODEL_LIST_MAX - 1}`, "the provider's order is kept up to the cut");
  for (const m of r.body.models) assert.equal(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/.test(m.name), false, m.id);
  // The cut is for the screen only: a model past it is still in the live list, so its exact id can be saved.
  const past = harness({ env: { OPENROUTER_API_KEY: OPENROUTER_KEY }, models: many });
  assert.equal((await send(past, priority([{ provider: "openrouter", modelId: `provider/model-${AI_MODEL_LIST_MAX}` }]))).status, 200);
  // Exactly the cap: not truncated.
  const exact = harness({ env: { OPENROUTER_API_KEY: OPENROUTER_KEY }, models: many.slice(0, AI_MODEL_LIST_MAX) });
  const e = await send(exact, { action: "read_ai_models", provider: "openrouter" });
  assert.equal(e.body.models.length, AI_MODEL_LIST_MAX); assert.equal(e.body.truncated, false);
});

test("Model list (Owner 5/12): a switched-off save naming a new model needs it in the live list; an empty or unchanged model needs nothing", async () => {
  // Unchanged stored model (stored provider missing before the migration = OpenRouter): no key, no list call.
  const unchanged = harness({ rpc: { mcy_ai_get_owner_config: { data: { ...CONFIG, model_id: "provider/model-a" }, error: null } } });
  assert.equal((await send(unchanged, save({ provider: "openrouter", model_id: "provider/model-a" }))).status, 200);
  assert.deepEqual(unchanged.modelsCalls, []); assert.deepEqual(unchanged.providerRequests, []);
  const unchangedClaude = harness({ rpc: { mcy_ai_get_owner_config: { data: { ...CONFIG, provider: "anthropic", model_id: CLAUDE }, error: null } } });
  assert.equal((await send(unchangedClaude, save({ model_id: CLAUDE }))).status, 200);
  assert.deepEqual(unchangedClaude.providerRequests, []);

  // A new model: no key -> ai_key_missing; typo -> model_not_listed; listed -> saved; list down -> catalogue code.
  const keyless = harness();
  assert.deepEqual(await send(keyless, save({ model_id: CLAUDE })), { status: 409, body: { error: "ai_key_missing" } });
  assert.equal(keyless.calls.some(c => c.name === "mcy_ai_save_owner_config_v2"), false);
  const typo = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY } });
  assert.deepEqual(await send(typo, save({ model_id: "claude-fixture-modle" })), { status: 400, body: { error: "model_not_listed" } });
  assert.equal(typo.calls.some(c => c.name === "mcy_ai_save_owner_config_v2"), false);
  const listed = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY } });
  assert.equal((await send(listed, save({ model_id: CLAUDE }))).status, 200);
  assert.deepEqual(listed.calls.map(c => c.name), ["mcy_ai_get_owner_config", "mcy_ai_save_owner_config_v2"]);
  const down = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY }, providerError: true });
  assert.deepEqual(await send(down, save({ model_id: CLAUDE })), { status: 503, body: { error: "model_catalog_unavailable", provider: "anthropic", reason: "provider_error" } });
  // Same id under another provider counts as a new model.
  const moved = harness({ env: { GEMINI_API_KEY: GEMINI_KEY }, rpc: { mcy_ai_get_owner_config: { data: { ...CONFIG, provider: "anthropic", model_id: GEMINI }, error: null } } });
  assert.equal((await send(moved, save({ provider: "gemini", model_id: GEMINI }))).status, 200);
  assert.equal(moved.providerRequests.length, 1);
  // Wrong shape for the provider: refused before any key or list question.
  const shape = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY } });
  assert.deepEqual(await send(shape, save({ model_id: "provider/model-a" })), { status: 400, body: { error: "unsupported_model" } });
  assert.deepEqual(shape.providerRequests, []);
  // A non-Owner learns nothing about keys.
  const notOwner = harness({ rpc: { mcy_ai_get_owner_config: { data: null, error: { code: "42501", message: "owner_required" } } } });
  assert.deepEqual(await send(notOwner, save({ model_id: CLAUDE })), { status: 403, body: { error: "owner_access_required" } });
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
  assert.deepEqual(await send(otherKey, save({ enabled: true, model_id: CLAUDE })), { status: 409, body: { error: "ai_staging_gate_closed", provider: "anthropic",
    gate: { stagingUrl: true, stagingFlag: true, spendControlFlag: true, providerKey: false } } });
  assert.deepEqual(otherKey.calls.map(c => c.name), ["mcy_ai_get_owner_config"], "the Owner is checked before the gate answer");
  assert.deepEqual(otherKey.providerRequests, []);
  const gateClosed = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY, MCY_AI_ENABLE_STAGING: "true" } });
  assert.deepEqual(await send(gateClosed, save({ enabled: true, model_id: CLAUDE })), { status: 409, body: { error: "ai_staging_gate_closed", provider: "anthropic",
    gate: { stagingUrl: true, stagingFlag: true, spendControlFlag: false, providerKey: true } } });
  assert.deepEqual(gateClosed.providerRequests, []);
  // A key that is only whitespace counts as missing; a padded flag is not "true".
  const blankKey = harness({ env: { ANTHROPIC_API_KEY: "  \n", ...OPEN_GATE, MCY_AI_SPEND_CONTROL_APPROVED: "true " } });
  assert.deepEqual((await send(blankKey, save({ enabled: true, model_id: CLAUDE }))).body.gate,
    { stagingUrl: true, stagingFlag: true, spendControlFlag: false, providerKey: false });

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
  assert.deepEqual(await send(notListed, save({ enabled: true, model_id: CLAUDE })), { status: 400, body: { error: "model_not_listed" } });
  assert.equal(notListed.calls.some(c => c.name === "mcy_ai_save_owner_config_v2"), false);

  const wrongShape = harness({ env: { OPENROUTER_API_KEY: OPENROUTER_KEY, ...OPEN_GATE }, models: [{ id: "provider/model:free" }] });
  assert.deepEqual(await send(wrongShape, save({ provider: "openrouter", enabled: true, model_id: "provider/model:free" })), { status: 400, body: { error: "unsupported_model" } });
  assert.deepEqual(wrongShape.modelsCalls, []);

  const down = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY, ...OPEN_GATE }, providerError: true });
  assert.deepEqual(await send(down, save({ enabled: true, model_id: CLAUDE })), { status: 503, body: { error: "model_catalog_unavailable", provider: "anthropic", reason: "provider_error" } });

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
    { action: "read_ai_models", provider: "gemini" },
    { action: "read_ai_models", provider: "anthropic" },
    { action: "set_ai_priority", expectedRevision: 4, providers: ["gemini"], models: [{ provider: "gemini", modelId: GEMINI }] },
    save({ provider: "gemini", model_id: GEMINI }),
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

test("Model list (6/12): models_unavailable names one reason from a closed set per failure, never provider text or the key", async () => {
  const leak = "provider-secret-detail-never-echo";
  const cases = [
    ["key_rejected", () => Response.json({ error: { message: leak } }, { status: 401 })],
    ["key_rejected", () => Response.json({ error: { message: leak } }, { status: 403 })],
    // 9/12: a generic Anthropic refusal also carries the numeric status and a closed error type (no `type` here: other).
    ["request_rejected", () => Response.json({ error: { message: leak } }, { status: 400 }), { httpStatus: 400, providerErrorType: "other" }],
    ["request_rejected", () => Response.json({ error: { message: leak } }, { status: 404 }), { httpStatus: 404, providerErrorType: "other" }],
    ["rate_limited", () => Response.json({ error: { message: leak } }, { status: 429 })],
    ["provider_error", () => Response.json({ error: { message: leak } }, { status: 529 })],
    ["timeout", () => { throw Object.assign(new Error(leak), { name: "TimeoutError" }); }],
    ["network", () => { throw new TypeError(leak); }],
    ["bad_response", () => new Response(`not json ${leak}`, { status: 200 })],
    ["bad_response", () => Response.json({ data: "not-a-list", note: leak })],
  ];
  for (const [reason, providerResponse, detail = {}] of cases) {
    const h = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY }, providerResponse });
    const read = await send(h, { action: "read_ai_models", provider: "anthropic" });
    assert.deepEqual(read, { status: 503, body: { error: "models_unavailable", reason, ...detail } }, reason);
    assert.equal(JSON.stringify(read).includes(leak), false);
    const listed = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY }, providerResponse });
    assert.deepEqual(await send(listed, priority([{ provider: "anthropic", modelId: CLAUDE }])),
      { status: 503, body: { error: "models_unavailable", provider: "anthropic", reason, ...detail } }, reason);
    assert.equal(listed.calls.some(c => c.name === "mcy_ai_set_priority_order"), false);
  }
  // Gemini answers an invalid key with 400 API_KEY_INVALID: that is the key, not the request.
  const geminiKey = harness({ env: { GEMINI_API_KEY: GEMINI_KEY }, providerResponse: () => Response.json({
    error: { code: 400, status: "INVALID_ARGUMENT", details: [{ reason: "API_KEY_INVALID" }] } }, { status: 400 }) });
  assert.deepEqual(await send(geminiKey, { action: "read_ai_models", provider: "gemini" }), { status: 503, body: { error: "models_unavailable", reason: "key_rejected" } });
  // OpenRouter carries its reason through readModels.
  const openrouter = harness({ env: { OPENROUTER_API_KEY: OPENROUTER_KEY }, modelError: Object.assign(new Error("models_unavailable"), { reason: "rate_limited" }) });
  assert.deepEqual(await send(openrouter, { action: "read_ai_models", provider: "openrouter" }), { status: 503, body: { error: "models_unavailable", reason: "rate_limited" } });
  // An unknown reason value is never passed through.
  const odd = harness({ env: { OPENROUTER_API_KEY: OPENROUTER_KEY }, modelError: Object.assign(new Error("x"), { reason: leak }) });
  assert.deepEqual(await send(odd, { action: "read_ai_models", provider: "openrouter" }), { status: 503, body: { error: "models_unavailable", reason: "network" } });
});

test("Model list (6/12): a valid key whose list has no usable model is its own answer, not an empty list", async () => {
  const noCapability = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY }, providerResponse: () => Response.json({
    data: [{ id: CLAUDE, display_name: CLAUDE, capabilities: { structured_outputs: { supported: false } } }], has_more: false }) });
  assert.deepEqual(await send(noCapability, { action: "read_ai_models", provider: "anthropic" }), { status: 503, body: { error: "models_unavailable", reason: "no_usable_models" } });
  const unstorable = harness({ env: { OPENROUTER_API_KEY: OPENROUTER_KEY }, models: [{ id: "provider/model:free" }] });
  assert.deepEqual(await send(unstorable, { action: "read_ai_models", provider: "openrouter" }), { status: 503, body: { error: "models_unavailable", reason: "no_usable_models" } });
});

test("Model list (6/12): a non-Owner gets 403 before any list reason or gate diagnostic", async () => {
  const notOwner = { mcy_ai_get_owner_config: { data: null, error: { code: "42501", message: "owner_required" } } };
  for (const body of [{ action: "read_ai_models", provider: "anthropic" }, save({ enabled: true, model_id: CLAUDE })]) {
    const h = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY }, providerError: true, rpc: notOwner });
    assert.deepEqual(await send(h, body), { status: 403, body: { error: "owner_access_required" } });
    assert.deepEqual(h.providerRequests, []);
  }
});
// W (plans/active/2026-12-07-ai-anthropic-workspace.md): optional ANTHROPIC_WORKSPACE_ID for an organization-scoped key.
const WORKSPACE = "wrkspc_01FixtureWorkspace0007";

test("W: read_ai_budget says whether the Anthropic workspace is set (boolean only); the fingerprint and acknowledgement stay the same", async () => {
  const acks = [{ provider: "anthropic", ack_kind: "privacy", text_version: AI_ACK_TEXT_VERSIONS.anthropic, key_fingerprint: fp(ANTHROPIC_KEY) }];
  const read = async env => {
    const h = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY, ...env }, rpc: { mcy_ai_get_budget_status: { data: status(acks), error: null } } });
    const response = await h.handler(request({ action: "read_ai_budget" }));
    const text = await response.text();
    assert.equal(text.includes(WORKSPACE) || text.includes("wrkspc_"), false, "the workspace id never leaves Edge");
    return JSON.parse(text).providers;
  };
  const withWorkspace = await read({ ANTHROPIC_WORKSPACE_ID: WORKSPACE });
  const without = await read({});
  const invalid = await read({ ANTHROPIC_WORKSPACE_ID: "wrkspc_bad-value" });
  const anthropic = list => list.find(p => p.provider === "anthropic");
  assert.equal(anthropic(withWorkspace).workspaceConfigured, true);
  assert.equal(anthropic(without).workspaceConfigured, false);
  assert.equal(anthropic(invalid).workspaceConfigured, false, "an invalid value counts as absent");
  const { workspaceConfigured: _a, ...rest } = anthropic(withWorkspace);
  const { workspaceConfigured: _b, ...restWithout } = anthropic(without);
  assert.deepEqual(rest, restWithout, "fingerprint, mode and acknowledgements do not depend on the workspace id");
  assert.equal(rest.keyFingerprint, fp(ANTHROPIC_KEY));
  assert.equal(rest.mode, "paid");
  for (const list of [withWorkspace, without]) {
    for (const p of list.filter(p => p.provider !== "anthropic")) assert.equal("workspaceConfigured" in p, false, "Anthropic only");
  }
});

test("W: read_ai_models sends the configured workspace header to Anthropic only; none when unset or invalid; never echoed", async () => {
  for (const [value, expected] of [[WORKSPACE, WORKSPACE], [` ${WORKSPACE}\n`, WORKSPACE], [undefined, undefined], ["wrkspc_bad-value", undefined]]) {
    const env = { ANTHROPIC_API_KEY: ANTHROPIC_KEY, GEMINI_API_KEY: GEMINI_KEY };
    if (value !== undefined) env.ANTHROPIC_WORKSPACE_ID = value;
    const h = harness({ env });
    const anthropicRead = await h.handler(request({ action: "read_ai_models", provider: "anthropic" }));
    const text = await anthropicRead.text();
    assert.equal(anthropicRead.status, 200);
    assert.equal(text.includes("wrkspc_"), false);
    assert.equal(h.providerHeaders[0]["anthropic-workspace-id"], expected);
    await h.handler(request({ action: "read_ai_models", provider: "gemini" }));
    assert.equal(JSON.stringify(h.providerHeaders.slice(1)).includes("wrkspc_"), false, "never sent to another provider");
  }
  // An organization-scoped key without the header: Anthropic answers 400; the Owner gets the classified closed reason only (9/12).
  const rejected = harness({ env: { ANTHROPIC_API_KEY: ANTHROPIC_KEY }, providerResponse: async () => Response.json({ type: "error", error: { type: "invalid_request_error", message: "This API key is not scoped to a workspace, so this request must include the anthropic-workspace-id header" } }, { status: 400 }) });
  assert.deepEqual(await send(rejected, { action: "read_ai_models", provider: "anthropic" }), { status: 503, body: { error: "models_unavailable", reason: "workspace_required" } });
});

// W2 (9/12, plan section 13): every Owner answer that reports a model-list failure carries the classified Anthropic reason,
// plus httpStatus/providerErrorType for a generic refusal only; never provider text, the key, the workspace or a request id.
test("W2: read_ai_models, set_ai_priority and save_ai carry the classified reason and only closed detail", async () => {
  const secret = "sk-ant-api03-FAKEfixtureSECRETnever-real-BBBB";
  const body = (type, message) => ({ type: "error", error: { type, message }, request_id: "req_011FixtureNeverEchoed" });
  const cases = [
    [400, body("invalid_request_error", `This API key is not scoped to a workspace. ${secret}`), { reason: "workspace_required" }],
    [400, body("invalid_request_error", `anthropic-workspace-id header must be a valid workspace ID. ${secret}`), { reason: "workspace_header_invalid" }],
    [404, body("not_found_error", `Workspace ${WORKSPACE} not found.`), { reason: "workspace_not_found" }],
    [403, body("permission_error", secret), { reason: "permission_denied" }],
    [403, body("authentication_error", secret), { reason: "key_rejected" }],
    [401, body("authentication_error", secret), { reason: "key_rejected" }],
    [400, body("invalid_request_error", secret), { reason: "request_rejected", httpStatus: 400, providerErrorType: "invalid_request_error" }],
    [404, body(secret, secret), { reason: "request_rejected", httpStatus: 404, providerErrorType: "other" }],
  ];
  for (const [status, answer, expected] of cases) {
    const providerResponse = async () => Response.json(answer, { status });
    const env = { ANTHROPIC_API_KEY: ANTHROPIC_KEY, ANTHROPIC_WORKSPACE_ID: WORKSPACE, ...OPEN_GATE };
    const label = `${status} ${expected.reason}`;
    const reads = [
      [{ action: "read_ai_models", provider: "anthropic" }, { error: "models_unavailable", ...expected }],
      [priority([{ provider: "anthropic", modelId: CLAUDE }]), { error: "models_unavailable", provider: "anthropic", ...expected }],
      [save({ provider: "anthropic", enabled: true, model_id: CLAUDE }), { error: "model_catalog_unavailable", provider: "anthropic", ...expected }],
    ];
    for (const [request_, expectedBody] of reads) {
      const h = harness({ env, providerResponse });
      const response = await h.handler(request(request_));
      const text = await response.text();
      assert.equal(response.status, 503, label);
      assert.deepEqual(JSON.parse(text), expectedBody, label);
      for (const hidden of [secret, ANTHROPIC_KEY, WORKSPACE, "wrkspc_", "req_011", "not scoped", "header must"]) assert.equal(text.includes(hidden), false, `${hidden} leaked: ${label}`);
    }
  }
});

test("W2: a detail that is not exactly a 4xx status and a closed type is never passed on", async () => {
  // OpenRouter carries errors through readModels: a forged detail on a plain error is re-validated, then dropped.
  for (const reasonDetail of [{ httpStatus: 500, providerErrorType: "api_error" }, { httpStatus: 400, providerErrorType: "free text" },
    { httpStatus: "400", providerErrorType: "other" }, { httpStatus: 400.5, providerErrorType: "other" }, "HTTP 400"]) {
    const h = harness({ env: { OPENROUTER_API_KEY: OPENROUTER_KEY }, modelError: Object.assign(new Error("models_unavailable"), { reason: "request_rejected", reasonDetail }) });
    assert.deepEqual(await send(h, { action: "read_ai_models", provider: "openrouter" }), { status: 503, body: { error: "models_unavailable", reason: "request_rejected" } }, JSON.stringify(reasonDetail));
  }
  // A valid detail on any other reason is dropped too.
  const other = harness({ env: { OPENROUTER_API_KEY: OPENROUTER_KEY }, modelError: Object.assign(new Error("models_unavailable"), { reason: "rate_limited", reasonDetail: { httpStatus: 400, providerErrorType: "other" } }) });
  assert.deepEqual(await send(other, { action: "read_ai_models", provider: "openrouter" }), { status: 503, body: { error: "models_unavailable", reason: "rate_limited" } });
  // Gemini and OpenRouter keep their status-only reasons (no detail).
  const gemini = harness({ env: { GEMINI_API_KEY: GEMINI_KEY }, providerResponse: () => Response.json({ error: { code: 400, message: "bad", status: "INVALID_ARGUMENT" } }, { status: 400 }) });
  assert.deepEqual(await send(gemini, { action: "read_ai_models", provider: "gemini" }), { status: 503, body: { error: "models_unavailable", reason: "request_rejected" } });
});
