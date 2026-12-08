// S2 (plans/active/2026-12-05-ai-provider-gateway.md, section 6): Anthropic Messages adapter. Offline only: every call
// goes to a fake fetch built from the documented response and error shapes [A1, A8, A10, A11, A18, A19]; no network,
// no real key. Real provider calls stay CHƯA CHẠY.
import assert from "node:assert/strict";
import test from "node:test";
import { ANTHROPIC_MESSAGES_URL, ANTHROPIC_MODELS_URL, ANTHROPIC_VERSION, anthropicWorkspaceId, createAnthropicProvider, isAnthropicModelId } from "../supabase/functions/_shared/aiProviders/anthropic.ts";
import { keyFingerprint } from "../supabase/functions/_shared/aiProviders/fingerprint.ts";
import { providerKey, providerWorkspaceId } from "../supabase/functions/_shared/aiProviderSelection.ts";
import { AiProviderError } from "../supabase/functions/_shared/aiProviders/errors.ts";
import { AI_PROVIDER_DESCRIPTORS, AI_PROVIDER_IDS, createAiProvider } from "../supabase/functions/_shared/aiProviders/registry.ts";

const KEY = "fixture-anthropic-key-never-real-0002";
const MODEL = "claude-fixture-model";
const SCHEMA = { type: "object", additionalProperties: false, properties: { status: { type: "string", enum: ["selected", "no_match"] } }, required: ["status"] };
const REQUEST = { model: MODEL, system: "system text", user: "{\"preferences\":{}}", schemaName: "reviewed_session_choice", schema: SCHEMA, maxOutputTokens: 320, temperature: 0.2, timeoutMs: 25000 };
const REQUEST_ID = "req_011CSHoEeqs5C35K2UUqR7Fy";
const USAGE = { input_tokens: 70, cache_creation_input_tokens: 6, cache_read_input_tokens: 4, output_tokens: 20, output_tokens_details: { thinking_tokens: 0 }, service_tier: "standard" };
const OK_BODY = {
  id: "msg_01XFDUDYJgAACzvnptvVoYEL", type: "message", role: "assistant", model: MODEL,
  content: [{ type: "text", text: "{\"status\":\"no_match\"}" }],
  stop_reason: "end_turn", stop_sequence: null, stop_details: null, usage: USAGE,
};

function fakeFetch(respond) {
  const calls = [];
  const fetcher = async (url, init) => { calls.push({ url, init, body: init.body ? JSON.parse(init.body) : undefined }); return respond(url, init, calls.length); };
  return { calls, fetcher };
}

function errorBody(type, message, extra = {}) {
  return { type: "error", error: { type, message, ...extra }, request_id: REQUEST_ID };
}

async function rejectsWith(promise, code) {
  const error = await promise.then(() => assert.fail("expected an AiProviderError"), e => e);
  assert.ok(error instanceof AiProviderError, `expected AiProviderError, got ${error}`);
  assert.equal(error.code, code);
  assert.equal(error.message, code, "the message is the stable code only");
  assert.ok(!JSON.stringify(error).includes(KEY) && !String(error.stack).includes(KEY), "the key never reaches an error");
  return error;
}

const provider = respond => createAnthropicProvider({ apiKey: KEY, fetcher: fakeFetch(respond).fetcher });

test("Anthropic adapter sends the pinned version, JSON schema output, thinking off, effort low and no sampling parameters", async () => {
  const { calls, fetcher } = fakeFetch(() => Response.json(OK_BODY, { headers: { "request-id": REQUEST_ID } }));
  const result = await createAnthropicProvider({ apiKey: KEY, fetcher }).complete(REQUEST);
  assert.equal(calls.length, 1);
  const [{ url, init, body }] = calls;
  assert.equal(url, ANTHROPIC_MESSAGES_URL);
  assert.equal(ANTHROPIC_VERSION, "2026-10-21");
  assert.ok(!url.includes(KEY), "the key is never in the URL");
  assert.equal(init.method, "POST");
  assert.equal(init.redirect, "error");
  assert.ok(init.signal instanceof AbortSignal);
  assert.deepEqual(init.headers, { "x-api-key": KEY, "anthropic-version": "2026-10-21", "content-type": "application/json" });
  assert.deepEqual(body, {
    model: MODEL, max_tokens: 320, system: "system text",
    messages: [{ role: "user", content: "{\"preferences\":{}}" }],
    output_config: { format: { type: "json_schema", schema: SCHEMA }, effort: "low" },
    thinking: { type: "disabled" },
  });
  for (const key of ["temperature", "top_p", "top_k", "stop_sequences", "tools"]) assert.ok(!(key in body), `${key} is never sent`);
  assert.equal(body.messages[body.messages.length - 1].role, "user", "no assistant prefill");
  assert.deepEqual(result, {
    provider: "anthropic", model: MODEL, text: "{\"status\":\"no_match\"}",
    usage: { inputTokens: 80, outputTokens: 20 }, reportedTokens: { input: 80, output: 20 },
    stopReason: "end", providerRequestId: REQUEST_ID,
  });
});

test("Anthropic adapter takes text blocks by type, never the first block", async () => {
  const content = [{ type: "thinking", thinking: "", signature: "sig" }, { type: "text", text: "{\"status\":" }, { type: "text", text: "\"selected\"}" }];
  const result = await provider(() => Response.json({ ...OK_BODY, content })).complete(REQUEST);
  assert.equal(result.text, "{\"status\":\"selected\"}");
});

test("Anthropic adapter passes schema-breaking text through unchanged: the caller validates keys, enums and lengths", async () => {
  for (const text of ["{\"status\":\"no_match\",\"extra\":1}", "{\"status\":\"maybe\"}", `{"status":"${"x".repeat(400)}"}`, "not json"]) {
    const result = await provider(() => Response.json({ ...OK_BODY, content: [{ type: "text", text }] })).complete(REQUEST);
    assert.equal(result.text, text);
  }
});

test("Anthropic adapter accepts the requested alias resolved to its dated snapshot, nothing else", async () => {
  assert.equal((await provider(() => Response.json({ ...OK_BODY, model: `${MODEL}-20261001` })).complete(REQUEST)).model, MODEL);
  for (const model of ["claude-other", `${MODEL}-latest`, `${MODEL}-2026100`, `${MODEL}x`, undefined]) {
    const error = await rejectsWith(provider(() => Response.json({ ...OK_BODY, model })).complete(REQUEST), "invalid_model_output");
    assert.deepEqual(error.reportedTokens, { input: 80, output: 20 });
  }
});

test("Anthropic refusal (HTTP 200) is provider_refused and keeps the billed usage", async () => {
  for (const category of ["bio", "cyber", null]) {
    const body = { ...OK_BODY, content: [], stop_reason: "refusal", stop_details: { type: "refusal", category, explanation: "provider text" }, usage: { input_tokens: 90, output_tokens: 0 } };
    const error = await rejectsWith(provider(() => Response.json(body, { headers: { "request-id": REQUEST_ID } })).complete(REQUEST), "provider_refused");
    assert.deepEqual(error.usage, { inputTokens: 90, outputTokens: 0 });
    assert.equal(error.providerRequestId, REQUEST_ID);
    assert.equal(error.sentToProvider, true);
    assert.ok(!JSON.stringify(error).includes("provider text"));
  }
});

test("Anthropic max_tokens is provider_truncated, including a reply that holds only a thinking block", async () => {
  for (const content of [[{ type: "text", text: "{\"status\":\"no" }], [{ type: "thinking", thinking: "…", signature: "sig" }], []]) {
    const error = await rejectsWith(provider(() => Response.json({ ...OK_BODY, content, stop_reason: "max_tokens", usage: { input_tokens: 80, output_tokens: 320 } })).complete(REQUEST), "provider_truncated");
    assert.deepEqual(error.usage, { inputTokens: 80, outputTokens: 320 }, "thinking tokens are billed as output");
  }
});

test("Anthropic stop reasons other than end_turn are never an answer", async () => {
  for (const stop_reason of ["pause_turn", "model_context_window_exceeded", "stop_sequence", "tool_use", "something_new", null, undefined]) {
    const error = await rejectsWith(provider(() => Response.json({ ...OK_BODY, stop_reason })).complete(REQUEST), "invalid_model_output");
    assert.deepEqual(error.reportedTokens, { input: 80, output: 20 }, String(stop_reason));
  }
  for (const content of [[], [{ type: "thinking", thinking: "" }], [{ type: "text", text: 1 }], [{ type: "text" }], "text", null]) {
    await rejectsWith(provider(() => Response.json({ ...OK_BODY, content })).complete(REQUEST), "invalid_model_output");
  }
});

test("Anthropic usage: cache tokens count as input, missing or malformed counts are null, never zero", async () => {
  const cases = [
    [{ input_tokens: 80, output_tokens: 20 }, { input: 80, output: 20 }],
    [{ input_tokens: 70, cache_creation_input_tokens: null, cache_read_input_tokens: 10, output_tokens: 20 }, { input: 80, output: 20 }],
    [undefined, { input: null, output: null }],
    [{ input_tokens: 80 }, { input: 80, output: null }],
    [{ output_tokens: 20 }, { input: null, output: 20 }],
    [{ input_tokens: 80, cache_read_input_tokens: -1, output_tokens: 20 }, { input: null, output: 20 }],
    [{ input_tokens: 80, cache_creation_input_tokens: "6", output_tokens: 20 }, { input: null, output: 20 }],
    [{ input_tokens: 1.5, output_tokens: 20 }, { input: null, output: 20 }],
    [{ input_tokens: 60000, cache_read_input_tokens: 60000, output_tokens: 20 }, { input: null, output: 20 }],
  ];
  for (const [usage, reported] of cases) {
    const result = await provider(() => Response.json({ ...OK_BODY, usage })).complete(REQUEST);
    assert.deepEqual(result.reportedTokens, reported, JSON.stringify(usage));
    assert.equal(result.usage === null, reported.input === null || reported.output === null);
  }
});

test("Anthropic HTTP errors map to stable codes: 529, 5xx, both 429 kinds, the monthly-cap 400, 402 and other 4xx", async () => {
  const cases = [
    [529, errorBody("overloaded_error", "Overloaded"), "provider_unavailable"],
    [500, errorBody("api_error", "Internal server error"), "provider_unavailable"],
    [502, "bad gateway", "provider_unavailable"],
    [504, errorBody("timeout_error", "Request timed out"), "provider_unavailable"],
    [429, errorBody("rate_limit_error", "Number of request tokens has exceeded your per-minute rate limit"), "provider_unavailable"],
    [429, errorBody("rate_limit_error", "Ramp limit", { details: { error_code: "ramp_limit_exceeded" } }), "provider_unavailable"],
    [429, errorBody("rate_limit_error", "Spend limit reached", { details: { error_code: "enforced_spend_limit_reached" } }), "provider_spend_limit"],
    [429, "not json", "provider_unavailable"],
    [400, errorBody("invalid_request_error", "You have reached your specified API usage limits. You will regain access on 2027-01-01 at 00:00 UTC."), "provider_spend_limit"],
    [400, errorBody("invalid_request_error", "You have reached your specified workspace API usage limits. You will regain access on 2027-01-01 at 00:00 UTC."), "provider_spend_limit"],
    [400, errorBody("invalid_request_error", "temperature: Extra inputs are not permitted"), "provider_unavailable"],
    [400, errorBody("invalid_request_error", "Your credit balance is too low. You have reached your specified API usage limits"), "provider_unavailable"],
    [402, errorBody("billing_error", "Your credit balance is too low"), "provider_spend_limit"],
    [401, errorBody("authentication_error", "invalid x-api-key"), "provider_unavailable"],
    [403, errorBody("permission_error", "Forbidden"), "provider_unavailable"],
    [404, errorBody("not_found_error", "model: claude-fixture-model"), "provider_unavailable"],
    [413, errorBody("request_too_large", "Request exceeds the maximum allowed size"), "provider_unavailable"],
  ];
  for (const [status, body, code] of cases) {
    const { calls, fetcher } = fakeFetch(() => typeof body === "string" ? new Response(body, { status }) : Response.json(body, { status, headers: { "request-id": REQUEST_ID } }));
    const error = await rejectsWith(createAnthropicProvider({ apiKey: KEY, fetcher }).complete(REQUEST), code);
    assert.equal(calls.length, 1, `${status}: exactly one call, no retry`);
    assert.deepEqual(error.reportedTokens, { input: null, output: null });
    assert.equal(error.providerRequestId, typeof body === "string" ? null : REQUEST_ID, `${status}: request id kept for tracing`);
    const serialized = JSON.stringify(error) + error.message + String(error.stack);
    for (const fragment of ["Overloaded", "credit", "usage limits", "rate limit", "x-api-key", "Forbidden"]) assert.ok(!serialized.includes(fragment), `${status}: provider text is never echoed`);
  }
});

test("Anthropic request id is validated before it is kept", async () => {
  for (const header of ["req_<script>", "msg_123", "req_" + "a".repeat(101), KEY]) {
    const result = await provider(() => Response.json(OK_BODY, { headers: { "request-id": header } })).complete(REQUEST);
    assert.equal(result.providerRequestId, null, header);
  }
  const error = await rejectsWith(provider(() => Response.json({ ...errorBody("rate_limit_error", "x"), request_id: "not-an-id" }, { status: 429 })).complete(REQUEST), "provider_unavailable");
  assert.equal(error.providerRequestId, null);
});

test("Anthropic adapter maps transport failures, refused redirects, oversized and malformed bodies", async () => {
  const timeout = Object.assign(new Error("signal timed out"), { name: "TimeoutError" });
  await rejectsWith(provider(async () => { throw timeout; }).complete(REQUEST), "provider_timeout");
  await rejectsWith(provider(async () => { throw Object.assign(new Error("aborted"), { name: "AbortError" }); }).complete(REQUEST), "provider_timeout");
  await rejectsWith(provider(async () => { throw new TypeError("redirect mode is set to error"); }).complete(REQUEST), "provider_unavailable");
  await rejectsWith(provider(() => new Response("{}", { headers: { "content-length": "70000" } })).complete(REQUEST), "provider_response_too_large");
  await rejectsWith(provider(() => new Response("x".repeat(65537))).complete(REQUEST), "provider_response_too_large");
  await rejectsWith(provider(() => new Response("not json")).complete(REQUEST), "invalid_model_output");
  await rejectsWith(provider(() => new Response(null)).complete(REQUEST), "invalid_model_output");
  await rejectsWith(provider(() => Response.json([OK_BODY])).complete(REQUEST), "invalid_model_output");
});

test("Anthropic adapter refuses a malformed model id before any network call", async () => {
  const { calls, fetcher } = fakeFetch(() => Response.json(OK_BODY));
  const anthropic = createAnthropicProvider({ apiKey: KEY, fetcher });
  for (const model of ["", "claude-", "Claude-haiku", "claude_haiku", "anthropic/claude-haiku", "claude-haiku/../x", `claude-${"a".repeat(101)}`, "gpt-5"]) {
    const error = await rejectsWith(anthropic.complete({ ...REQUEST, model }), "models_unavailable");
    assert.equal(error.sentToProvider, false);
  }
  assert.equal(calls.length, 0);
  assert.equal(isAnthropicModelId("claude-haiku-5-5"), true);
});

function modelEntry(id, overrides = {}) {
  const leaf = value => ({ supported: value });
  return {
    type: "model", id, display_name: `Display ${id}`, created_at: "2026-10-01T00:00:00Z", lifecycle: "active", line: "haiku",
    max_input_tokens: 1000000, max_tokens: 128000,
    capabilities: {
      structured_outputs: leaf(true),
      thinking: { supported: true, types: { enabled: leaf(false), adaptive: leaf(true), disabled: leaf(true) } },
      effort: { supported: true, low: leaf(true), medium: leaf(true), high: leaf(true), max: leaf(false) },
      ...overrides.capabilities,
    },
    ...Object.fromEntries(Object.entries(overrides).filter(([key]) => key !== "capabilities")),
  };
}

test("Anthropic model list keeps only active models with structured output, thinking off and effort low", async () => {
  const data = [
    modelEntry("claude-haiku-fixture"),
    modelEntry("claude-sonnet-fixture", { capabilities: { thinking: { supported: true, types: { adaptive: { supported: true }, disabled: { supported: false } } } } }),
    modelEntry("claude-no-json-fixture", { capabilities: { structured_outputs: { supported: false } } }),
    modelEntry("claude-no-low-fixture", { capabilities: { effort: { supported: true, low: { supported: false } } } }),
    modelEntry("claude-old-fixture", { lifecycle: "deprecated" }),
    modelEntry("claude-missing-caps-fixture", { capabilities: { thinking: undefined } }),
    modelEntry("Claude-Bad-Id"),
    modelEntry("claude-haiku-fixture"),
    { ...modelEntry("claude-plain-name"), display_name: "" },
    "not an object",
  ];
  const { calls, fetcher } = fakeFetch(() => Response.json({ data, has_more: false, first_id: "claude-haiku-fixture", last_id: "claude-plain-name" }));
  const models = await createAnthropicProvider({ apiKey: KEY, fetcher }).listModels();
  assert.deepEqual(models, [
    { id: "claude-haiku-fixture", name: "Display claude-haiku-fixture", provider: "anthropic" },
    { id: "claude-plain-name", name: "claude-plain-name", provider: "anthropic" },
  ]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.anthropic.com/v1/models?limit=1000&lifecycle=active");
  assert.equal(calls[0].init.method, "GET");
  assert.equal(calls[0].init.redirect, "error");
  assert.deepEqual(calls[0].init.headers, { "x-api-key": KEY, "anthropic-version": "2026-10-21", "content-type": "application/json" });
  assert.ok(!("inputCostPerToken" in models[0]), "Anthropic lists no prices: the gate reads the Owner price table");
});

test("Anthropic model list follows has_more/last_id and fails closed on any bad page", async () => {
  const pages = [
    { data: [modelEntry("claude-a")], has_more: true, last_id: "claude-a" },
    { data: [modelEntry("claude-b")], has_more: false, last_id: "claude-b" },
  ];
  const { calls, fetcher } = fakeFetch((_url, _init, n) => Response.json(pages[n - 1]));
  assert.deepEqual((await createAnthropicProvider({ apiKey: KEY, fetcher }).listModels()).map(model => model.id), ["claude-a", "claude-b"]);
  assert.equal(calls[1].url, "https://api.anthropic.com/v1/models?limit=1000&lifecycle=active&after_id=claude-a");

  const failing = [
    ["key_rejected", () => Response.json(errorBody("authentication_error", "invalid x-api-key"), { status: 401 })],
    // 9/12: a 403 permission_error is now its own reason; a 403 of any other type stays key_rejected (see the W2 tests below).
    ["permission_denied", () => Response.json(errorBody("permission_error", "no access"), { status: 403 })],
    ["request_rejected", () => Response.json(errorBody("invalid_request_error", "workspace"), { status: 400 })],
    ["request_rejected", () => Response.json(errorBody("not_found_error", "nope"), { status: 404 })],
    ["rate_limited", () => Response.json(errorBody("rate_limit_error", "slow down"), { status: 429 })],
    ["provider_error", () => Response.json(errorBody("overloaded_error", "Overloaded"), { status: 529 })],
    ["provider_error", () => Response.json(errorBody("api_error", "boom"), { status: 500 })],
    ["bad_response", () => Response.json({ data: "x" })],
    ["bad_response", () => new Response("not json")],
    ["bad_response", () => new Response("x", { headers: { "content-length": String(5 * 1024 * 1024) } })],
    ["bad_response", () => Response.json({ data: [], has_more: true, last_id: "../../v1/messages" })],
    ["bad_response", () => Response.json({ data: [], has_more: true })],
    ["bad_response", () => Response.json({ data: [modelEntry("claude-loop")], has_more: true, last_id: "claude-loop" })],
    ["network", async () => { throw new TypeError("redirect mode is set to error"); }],
    ["timeout", async () => { throw Object.assign(new Error("aborted"), { name: "TimeoutError" }); }],
    ["timeout", async () => { throw Object.assign(new Error("aborted"), { name: "AbortError" }); }],
  ];
  for (const [reason, respond] of failing) {
    const error = await rejectsWith(provider(respond).listModels(), "models_unavailable");
    assert.equal(error.sentToProvider, false);
    assert.equal(error.reason, reason, `${reason}: ${respond}`);
    assert.equal(JSON.parse(JSON.stringify(error)).reason, reason);
  }
  const looping = fakeFetch(() => Response.json({ data: [], has_more: true, last_id: "claude-loop" }));
  await rejectsWith(createAnthropicProvider({ apiKey: KEY, fetcher: looping.fetcher }).listModels(), "models_unavailable");
  assert.equal(looping.calls.length, 10, "at most 10 pages");
  const empty = fakeFetch(() => Response.json({ data: [] }));
  assert.equal((await rejectsWith(createAnthropicProvider({ apiKey: " ", fetcher: empty.fetcher }).listModels(), "models_unavailable")).reason, "key_missing");
  assert.equal(empty.calls.length, 0, "no key, no call");
});

test("Anthropic adapter trims a pasted key (space or line break) before it is sent, for both the list and a reply", async () => {
  const listed = fakeFetch(() => Response.json({ data: [modelEntry("claude-a")], has_more: false }));
  await createAnthropicProvider({ apiKey: ` ${KEY}\r\n`, fetcher: listed.fetcher }).listModels();
  assert.equal(listed.calls[0].init.headers["x-api-key"], KEY);
  const replied = fakeFetch(() => Response.json(OK_BODY));
  await createAnthropicProvider({ apiKey: `${KEY}\n`, fetcher: replied.fetcher }).complete(REQUEST);
  assert.equal(replied.calls[0].init.headers["x-api-key"], KEY);
});

test("the Anthropic adapter never logs, whatever the outcome", async () => {
  const original = { log: console.log, warn: console.warn, error: console.error, info: console.info, debug: console.debug };
  const printed = [];
  for (const name of Object.keys(original)) console[name] = (...args) => printed.push(args.map(String).join(" "));
  try {
    const responders = [
      () => Response.json(OK_BODY),
      () => Response.json({ ...OK_BODY, stop_reason: "refusal", content: [] }),
      () => Response.json(errorBody("invalid_request_error", KEY), { status: 400 }),
      () => Response.json(errorBody("rate_limit_error", KEY, { details: { error_code: "enforced_spend_limit_reached" } }), { status: 429 }),
      () => new Response("x".repeat(70000)),
    ];
    for (const respond of responders) await provider(respond).complete(REQUEST).catch(() => undefined);
    await provider(() => Response.json({ data: [] }, { status: 500 })).listModels().catch(() => undefined);
    await provider(() => Response.json(errorBody("invalid_request_error", `This API key is not scoped to a workspace ${KEY}`), { status: 400 })).listModels().catch(() => undefined);
    await provider(() => new Response(`not json ${KEY}`, { status: 404 })).listModels().catch(() => undefined);
  } finally {
    Object.assign(console, original);
  }
  assert.equal(printed.length, 0, "adapters never log");
});

test("the registry builds the Anthropic adapter with its descriptor", async () => {
  assert.ok(AI_PROVIDER_IDS.includes("anthropic"));
  assert.deepEqual(AI_PROVIDER_DESCRIPTORS.anthropic, { id: "anthropic", apiKeyEnv: "ANTHROPIC_API_KEY", workspaceIdEnv: "ANTHROPIC_WORKSPACE_ID", priceSource: "owner_table", requiredAcknowledgements: ["privacy"], acceptsTemperature: false });
  const { calls, fetcher } = fakeFetch(() => Response.json(OK_BODY));
  const anthropic = createAiProvider("anthropic", { apiKey: KEY, fetcher });
  assert.equal(anthropic.descriptor.id, "anthropic");
  assert.equal((await anthropic.complete(REQUEST)).provider, "anthropic");
  assert.equal(calls[0].url, ANTHROPIC_MESSAGES_URL);
  assert.ok(!JSON.stringify(anthropic.descriptor).includes(KEY));
});

// W (plans/active/2026-12-07-ai-anthropic-workspace.md): an organization-scoped key must name its workspace in
// `anthropic-workspace-id` on every request (Anthropic docs, API keys > "Select a workspace"). Optional secret
// ANTHROPIC_WORKSPACE_ID; an invalid value is treated as absent; the id never appears in an error or a response.
const WORKSPACE = "wrkspc_01FixtureWorkspace0007";

test("W: a configured workspace id is sent as anthropic-workspace-id on the model list (every page) and on messages", async () => {
  const listed = fakeFetch((url, init, n) => Response.json(n === 1
    ? { data: [modelEntry("claude-a")], has_more: true, last_id: "claude-a" }
    : { data: [modelEntry("claude-b")], has_more: false }));
  await createAnthropicProvider({ apiKey: KEY, fetcher: listed.fetcher, workspaceId: WORKSPACE }).listModels();
  assert.equal(listed.calls.length, 2);
  for (const call of listed.calls) {
    assert.ok(call.url.startsWith(ANTHROPIC_MODELS_URL));
    assert.ok(!call.url.includes(WORKSPACE), "never in the URL");
    assert.deepEqual(call.init.headers, { "x-api-key": KEY, "anthropic-version": "2026-10-21", "content-type": "application/json", "anthropic-workspace-id": WORKSPACE });
  }
  const replied = fakeFetch(() => Response.json(OK_BODY));
  await createAnthropicProvider({ apiKey: KEY, fetcher: replied.fetcher, workspaceId: ` ${WORKSPACE}\r\n` }).complete(REQUEST);
  assert.equal(replied.calls[0].init.headers["anthropic-workspace-id"], WORKSPACE, "trimmed before it is sent");
  assert.ok(!replied.calls[0].init.body.includes(WORKSPACE), "never in the body");
  // Through the registry, as the Owner list and the learner turn build it.
  const viaRegistry = fakeFetch(() => Response.json(OK_BODY));
  await createAiProvider("anthropic", { apiKey: KEY, fetcher: viaRegistry.fetcher, workspaceId: WORKSPACE }).complete(REQUEST);
  assert.equal(viaRegistry.calls[0].init.headers["anthropic-workspace-id"], WORKSPACE);
});

test("W: no workspace id, or one with the wrong shape, sends no workspace header at all", async () => {
  const invalid = [undefined, null, "", "   ", "wrkspc_", "wrkspc_short", "WRKSPC_01FixtureWorkspace0007", "wrkspc_01Fixture-Workspace0007",
    "wrkspc_01FixtureWorkspace0007\nx-evil: 1", `wrkspc_${"a".repeat(65)}`, "org_01FixtureWorkspace0007", 42, {}];
  for (const workspaceId of invalid) {
    assert.equal(anthropicWorkspaceId(workspaceId), null, String(workspaceId));
    const listed = fakeFetch(() => Response.json({ data: [modelEntry("claude-a")], has_more: false }));
    await createAnthropicProvider({ apiKey: KEY, fetcher: listed.fetcher, workspaceId }).listModels();
    assert.ok(!("anthropic-workspace-id" in listed.calls[0].init.headers));
    const replied = fakeFetch(() => Response.json(OK_BODY));
    await createAnthropicProvider({ apiKey: KEY, fetcher: replied.fetcher, workspaceId }).complete(REQUEST);
    assert.deepEqual(replied.calls[0].init.headers, { "x-api-key": KEY, "anthropic-version": "2026-10-21", "content-type": "application/json" });
  }
  assert.equal(anthropicWorkspaceId(`wrkspc_${"a".repeat(10)}`), `wrkspc_${"a".repeat(10)}`);
  assert.equal(anthropicWorkspaceId(`wrkspc_${"a".repeat(64)}`), `wrkspc_${"a".repeat(64)}`);
});

test("W: the secret is read from ANTHROPIC_WORKSPACE_ID for Anthropic only and never changes the key or its fingerprint", async () => {
  const env = values => name => values[name];
  assert.equal(providerWorkspaceId(env({ ANTHROPIC_WORKSPACE_ID: ` ${WORKSPACE}\n` }), "anthropic"), WORKSPACE);
  assert.equal(providerWorkspaceId(env({ ANTHROPIC_WORKSPACE_ID: "not-a-workspace" }), "anthropic"), null);
  assert.equal(providerWorkspaceId(env({}), "anthropic"), null);
  for (const other of ["openrouter", "gemini"]) assert.equal(providerWorkspaceId(env({ ANTHROPIC_WORKSPACE_ID: WORKSPACE }), other), null);
  const withWorkspace = env({ ANTHROPIC_API_KEY: KEY, ANTHROPIC_WORKSPACE_ID: WORKSPACE });
  const without = env({ ANTHROPIC_API_KEY: KEY });
  assert.equal(providerKey(withWorkspace, "anthropic"), providerKey(without, "anthropic"));
  assert.equal(await keyFingerprint(providerKey(withWorkspace, "anthropic")), await keyFingerprint(providerKey(without, "anthropic")));
});

test("W: the workspace id never reaches an error, whatever the provider answers", async () => {
  const answers = [
    () => Response.json(errorBody("invalid_request_error", `This API key is not scoped to a workspace ${WORKSPACE}`), { status: 400 }),
    () => Response.json(errorBody("not_found_error", WORKSPACE), { status: 404 }),
    () => Response.json(errorBody("authentication_error", WORKSPACE), { status: 401 }),
    () => Response.json(errorBody("rate_limit_error", WORKSPACE), { status: 429 }),
    () => Response.json({ ...OK_BODY, stop_reason: "refusal", content: [{ type: "text", text: WORKSPACE }] }),
    async () => { throw new TypeError(WORKSPACE); },
  ];
  for (const respond of answers) {
    for (const run of [p => p.listModels(), p => p.complete(REQUEST)]) {
      const error = await run(createAnthropicProvider({ apiKey: KEY, fetcher: fakeFetch(respond).fetcher, workspaceId: WORKSPACE })).then(() => null, e => e);
      if (!error) continue;
      assert.ok(error instanceof AiProviderError);
      assert.ok(!JSON.stringify(error).includes(WORKSPACE) && !String(error.stack).includes(WORKSPACE) && !error.message.includes(WORKSPACE));
    }
  }
  // The 400 a missing header causes is classified (9/12) as the closed reason workspace_required, with no detail.
  const rejected = await createAnthropicProvider({ apiKey: KEY, fetcher: fakeFetch(answers[0]).fetcher }).listModels().then(() => null, e => e);
  assert.equal(rejected.reason, "workspace_required");
  assert.equal(rejected.reasonDetail, null);
});

// W2 (9/12, plan section 13): a refused model list names its real cause from a closed set. The adapter reads the bounded
// error body, matches the documented `type` and message prefixes, and passes on only the reason, the numeric status and a
// closed error type, never the provider's text.
const SECRETISH = "sk-ant-api03-FAKEfixtureSECRETnever-real-AAAA";

test("W2: each documented model-list refusal maps to its own closed reason", async () => {
  const cases = [
    ["workspace_required", 400, errorBody("invalid_request_error", "This API key is not scoped to a workspace. Please include the anthropic-workspace-id header.")],
    ["workspace_header_invalid", 400, errorBody("invalid_request_error", "anthropic-workspace-id header must be a valid workspace ID.")],
    ["workspace_not_found", 404, errorBody("not_found_error", `Workspace ${WORKSPACE} not found.`)],
    ["permission_denied", 403, errorBody("permission_error", "Your API key does not have permission to use the specified resource.")],
  ];
  for (const [reason, status, body] of cases) {
    const { calls, fetcher } = fakeFetch(() => Response.json(body, { status }));
    const error = await rejectsWith(createAnthropicProvider({ apiKey: KEY, fetcher, workspaceId: WORKSPACE }).listModels(), "models_unavailable");
    assert.equal(calls.length, 1, "nothing is retried");
    assert.equal(error.sentToProvider, false);
    assert.equal(error.reason, reason);
    assert.equal(error.reasonDetail, null, `${reason} carries no detail`);
    assert.deepEqual(JSON.parse(JSON.stringify(error)), { name: "AiProviderError", code: "models_unavailable", reason });
    assert.ok(!JSON.stringify(error).includes(WORKSPACE) && !String(error.stack).includes(WORKSPACE));
  }
});

test("W2: matching is case-sensitive, on the documented prefix only, and tied to the documented status", async () => {
  const near = [
    [400, errorBody("invalid_request_error", "this api key is not scoped to a workspace")],
    [400, errorBody("invalid_request_error", ` This API key is not scoped to a workspace`)],
    [400, errorBody("invalid_request_error", `${"x".repeat(5)} This API key is not scoped to a workspace`)],
    [404, errorBody("not_found_error", "This API key is not scoped to a workspace")],
    [400, errorBody("invalid_request_error", "Anthropic-Workspace-Id header must be a valid workspace ID.")],
    [400, errorBody("not_found_error", `Workspace ${WORKSPACE} not found.`)],
    [404, errorBody("not_found_error", "Model claude-x not found.")],
    [404, errorBody("not_found_error", "workspace wrkspc_x not found")],
    [400, errorBody("invalid_request_error", ["This API key is not scoped to a workspace"])],
    [400, { error: "This API key is not scoped to a workspace" }],
  ];
  for (const [status, body] of near) {
    const error = await rejectsWith(provider(() => Response.json(body, { status })).listModels(), "models_unavailable");
    assert.equal(error.reason, "request_rejected", JSON.stringify(body));
    assert.equal(error.reasonDetail.httpStatus, status);
  }
  // A prefix found only after the first 200 characters is not looked at.
  const late = await rejectsWith(provider(() => Response.json(errorBody("invalid_request_error", `${" ".repeat(200)}This API key is not scoped to a workspace`), { status: 400 })).listModels(), "models_unavailable");
  assert.equal(late.reason, "request_rejected");
  // 403 without permission_error keeps the earlier status-only answer.
  for (const body of [errorBody("authentication_error", "nope"), errorBody("weird_error", "nope"), { nothing: true }]) {
    const error = await rejectsWith(provider(() => Response.json(body, { status: 403 })).listModels(), "models_unavailable");
    assert.equal(error.reason, "key_rejected");
    assert.equal(error.reasonDetail, null);
  }
});

test("W2: any other 4xx is request_rejected with only the numeric status and a closed error type", async () => {
  const cases = [
    [400, errorBody("invalid_request_error", "something new"), "invalid_request_error"],
    [404, errorBody("not_found_error", "Not found"), "not_found_error"],
    [402, errorBody("billing_error", "credit"), "billing_error"],
    [413, errorBody("request_too_large", "big"), "other"],
    [400, errorBody("Invalid_Request_Error", "case"), "other"],
    [400, errorBody(SECRETISH, SECRETISH), "other"],
    [400, errorBody("other", "literal other"), "other"],
    [400, { error: { message: "no type" } }, "other"],
    [422, [], "other"],
  ];
  for (const [status, body, type] of cases) {
    const error = await rejectsWith(provider(() => Response.json(body, { status })).listModels(), "models_unavailable");
    assert.equal(error.reason, "request_rejected");
    assert.deepEqual(error.reasonDetail, { httpStatus: status, providerErrorType: type }, JSON.stringify(body));
    assert.deepEqual(JSON.parse(JSON.stringify(error)), { name: "AiProviderError", code: "models_unavailable", reason: "request_rejected", httpStatus: status, providerErrorType: type });
  }
});

test("W2: nothing from the body leaks (secret-like text, request id, workspace), whatever the answer", async () => {
  const bodies = [
    [400, errorBody("invalid_request_error", `This API key is not scoped to a workspace ${SECRETISH} ${KEY}`)],
    [400, errorBody("invalid_request_error", `anthropic-workspace-id header must be a valid workspace ID. Got ${SECRETISH}`)],
    [404, errorBody("not_found_error", `Workspace ${SECRETISH} not found.`)],
    [403, errorBody("permission_error", SECRETISH)],
    [400, errorBody("invalid_request_error", SECRETISH, { details: { hint: SECRETISH } })],
    [404, { type: "error", error: { type: SECRETISH, message: SECRETISH }, request_id: REQUEST_ID }],
  ];
  for (const [status, body] of bodies) {
    const error = await rejectsWith(createAnthropicProvider({ apiKey: KEY, fetcher: fakeFetch(() => Response.json(body, { status })).fetcher, workspaceId: WORKSPACE }).listModels(), "models_unavailable");
    const seen = `${JSON.stringify(error)} ${String(error.stack)} ${error.message} ${JSON.stringify(error.reasonDetail)} ${String(error.providerRequestId)}`;
    for (const secret of [SECRETISH, KEY, WORKSPACE, REQUEST_ID, "not scoped", "header must"]) assert.equal(seen.includes(secret), false, `${secret} leaked for ${status}`);
  }
});

test("W2: a non-JSON, oversized, slow or empty error body falls back to request_rejected (type other); 401 stays key_rejected", async () => {
  const unreadable = [
    () => new Response(`This API key is not scoped to a workspace ${SECRETISH}`, { status: 400 }),
    () => new Response(JSON.stringify(errorBody("invalid_request_error", `This API key is not scoped to a workspace ${"x".repeat(20000)}`)), { status: 400 }),
    () => new Response("x", { status: 400, headers: { "content-length": String(1024 * 1024) } }),
    () => new Response(null, { status: 400 }),
    () => new Response(new ReadableStream({ start() { /* never sends a byte */ } }), { status: 404 }),
  ];
  for (const respond of unreadable) {
    const error = await rejectsWith(provider(respond).listModels(), "models_unavailable");
    assert.equal(error.reason, "request_rejected");
    assert.equal(error.reasonDetail.providerErrorType, "other");
    assert.ok([400, 404].includes(error.reasonDetail.httpStatus));
    assert.equal(JSON.stringify(error).includes(SECRETISH), false);
  }
  // 401: the key is wrong; the body is not needed and never changes the answer.
  for (const body of [errorBody("authentication_error", "invalid x-api-key"), errorBody("invalid_request_error", "This API key is not scoped to a workspace")]) {
    const error = await rejectsWith(provider(() => Response.json(body, { status: 401 })).listModels(), "models_unavailable");
    assert.equal(error.reason, "key_rejected");
    assert.equal(error.reasonDetail, null);
  }
  // 429 and 5xx keep their status-only reasons.
  assert.equal((await rejectsWith(provider(() => Response.json(errorBody("invalid_request_error", "This API key is not scoped to a workspace"), { status: 429 })).listModels(), "models_unavailable")).reason, "rate_limited");
  assert.equal((await rejectsWith(provider(() => Response.json(errorBody("invalid_request_error", "This API key is not scoped to a workspace"), { status: 500 })).listModels(), "models_unavailable")).reason, "provider_error");
});

test("W2: a reply refused with a workspace error keeps its existing reply code (only the model list is classified)", async () => {
  const error = await rejectsWith(provider(() => Response.json(errorBody("invalid_request_error", "This API key is not scoped to a workspace"), { status: 400 })).complete(REQUEST), "provider_unavailable");
  assert.equal(error.reason, null);
});
