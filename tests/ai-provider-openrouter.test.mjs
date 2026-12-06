// S1 (plans/active/2026-12-05-ai-provider-gateway.md): OpenRouter adapter behind the provider interface. Offline only:
// every call goes to a fake fetch; no network, no real key.
import assert from "node:assert/strict";
import test from "node:test";
import { createOpenRouterProvider, OPENROUTER_CHAT_URL, readOpenRouterModels } from "../supabase/functions/_shared/aiProviders/openrouter.ts";
import { AiProviderError } from "../supabase/functions/_shared/aiProviders/errors.ts";
import { AI_PROVIDER_IDS, createAiProvider, isAiProviderId } from "../supabase/functions/_shared/aiProviders/registry.ts";
import * as legacy from "../supabase/functions/_shared/openRouter.ts";
import { readBoundedProviderJson } from "../supabase/functions/_shared/aiProviders/boundedJson.ts";
import * as moved from "../supabase/functions/_shared/aiProviders/openrouter.ts";

const KEY = "fixture-openrouter-key-never-real-0001";
const MODEL = "provider/model";
const SCHEMA = { type: "object", additionalProperties: false, properties: { status: { type: "string", enum: ["selected", "no_match"] } }, required: ["status"] };
const REQUEST = { model: MODEL, system: "system text", user: "{\"preferences\":{}}", schemaName: "reviewed_session_choice", schema: SCHEMA, maxOutputTokens: 320, temperature: 0.2, timeoutMs: 25000 };
const OK_BODY = { id: "gen-1", model: MODEL, choices: [{ finish_reason: "stop", message: { role: "assistant", content: "{\"status\":\"no_match\"}" } }], usage: { prompt_tokens: 80, completion_tokens: 20, total_tokens: 100 } };

function fakeFetch(respond) {
  const calls = [];
  const fetcher = async (url, init) => { calls.push({ url, init, body: init.body ? JSON.parse(init.body) : undefined }); return respond(url, init); };
  return { calls, fetcher };
}

async function rejectsWith(promise, code) {
  const error = await promise.then(() => assert.fail("expected an AiProviderError"), e => e);
  assert.ok(error instanceof AiProviderError, `expected AiProviderError, got ${error}`);
  assert.equal(error.code, code);
  assert.equal(error.message, code, "the message is the stable code only");
  assert.ok(!JSON.stringify(error).includes(KEY) && !String(error.stack).includes(KEY), "the key never reaches an error");
  return error;
}

test("OpenRouter adapter sends the same request practiceAssistant sent before S1", async () => {
  const { calls, fetcher } = fakeFetch(() => Response.json(OK_BODY));
  const result = await createOpenRouterProvider({ apiKey: KEY, fetcher }).complete(REQUEST);
  assert.equal(calls.length, 1);
  const [{ url, init, body }] = calls;
  assert.equal(url, OPENROUTER_CHAT_URL);
  assert.equal(init.method, "POST");
  assert.equal(init.redirect, "error");
  assert.ok(init.signal instanceof AbortSignal);
  assert.deepEqual(init.headers, { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" });
  assert.deepEqual(Object.keys(body), ["model", "temperature", "max_tokens", "messages", "response_format", "provider"]);
  assert.deepEqual(body, {
    model: MODEL, temperature: 0.2, max_tokens: 320,
    messages: [{ role: "system", content: "system text" }, { role: "user", content: "{\"preferences\":{}}" }],
    response_format: { type: "json_schema", json_schema: { name: "reviewed_session_choice", strict: true, schema: SCHEMA } },
    provider: { require_parameters: true, data_collection: "deny", zdr: true, allow_fallbacks: false },
  });
  assert.deepEqual(result, { provider: "openrouter", model: MODEL, text: "{\"status\":\"no_match\"}", usage: { inputTokens: 80, outputTokens: 20 }, reportedTokens: { input: 80, output: 20 }, stopReason: "end", providerRequestId: null });
});

test("OpenRouter adapter keeps the reported tokens on an answer it rejects", async () => {
  for (const body of [{ ...OK_BODY, model: "provider/other" }, { ...OK_BODY, choices: [{ message: { content: { status: "no_match" } } }] }, { ...OK_BODY, choices: [] }]) {
    const { fetcher } = fakeFetch(() => Response.json(body));
    const error = await rejectsWith(createOpenRouterProvider({ apiKey: KEY, fetcher }).complete(REQUEST), "invalid_model_output");
    assert.deepEqual(error.reportedTokens, { input: 80, output: 20 });
    assert.deepEqual(error.usage, { inputTokens: 80, outputTokens: 20 });
  }
});

test("S4: an OpenRouter answer cut at the output cap (finish_reason length) is provider_truncated, sent, with its usage kept", async () => {
  for (const usage of [OK_BODY.usage, undefined]) {
    const { calls, fetcher } = fakeFetch(() => Response.json({ ...OK_BODY, usage, choices: [{ finish_reason: "length", message: { role: "assistant", content: "{\"status\":\"no_" } }] }));
    const error = await rejectsWith(createOpenRouterProvider({ apiKey: KEY, fetcher }).complete(REQUEST), "provider_truncated");
    assert.equal(calls.length, 1, "never retried");
    assert.equal(error.sentToProvider, true, "the request left the server, so the budget settles it");
    if (usage) { assert.deepEqual(error.usage, { inputTokens: 80, outputTokens: 20 }); assert.deepEqual(error.reportedTokens, { input: 80, output: 20 }); }
    else { assert.equal(error.usage, null, "missing usage stays null: the budget keeps the worst case"); }
  }
  for (const finish_reason of ["stop", null, undefined]) {
    const { fetcher } = fakeFetch(() => Response.json({ ...OK_BODY, choices: [{ finish_reason, message: { role: "assistant", content: "{\"status\":\"no_match\"}" } }] }));
    assert.equal((await createOpenRouterProvider({ apiKey: KEY, fetcher }).complete(REQUEST)).text, "{\"status\":\"no_match\"}", String(finish_reason));
  }
});

test("OpenRouter adapter reports missing or invalid usage as null, never as zero", async () => {
  for (const usage of [undefined, { prompt_tokens: 80 }, { prompt_tokens: -1, completion_tokens: 20 }, { prompt_tokens: 1.5, completion_tokens: 20 }, { prompt_tokens: "80", completion_tokens: 20 }, { prompt_tokens: 100001, completion_tokens: 20 }]) {
    const { fetcher } = fakeFetch(() => Response.json({ ...OK_BODY, usage }));
    const result = await createOpenRouterProvider({ apiKey: KEY, fetcher }).complete(REQUEST);
    assert.equal(result.usage, null, JSON.stringify(usage));
  }
});

test("OpenRouter adapter maps HTTP failures to stable codes and never retries", async () => {
  const cases = [
    [402, { error: { code: 402, message: "Insufficient credits" } }, "provider_spend_limit"],
    [403, { error: { code: 403, message: "Key limit exceeded", metadata: { limit_source: "openrouter_key_limit" } } }, "provider_spend_limit"],
    [403, { error: { code: 403, message: "Forbidden" } }, "provider_unavailable"],
    [403, "not json", "provider_unavailable"],
    [400, { error: { code: 400, message: "bad request" } }, "provider_unavailable"],
    [401, { error: { code: 401, message: "No auth" } }, "provider_unavailable"],
    [429, { error: { code: 429, message: "Rate limited" } }, "provider_unavailable"],
    [500, { error: { code: 500 } }, "provider_unavailable"],
    [502, { error: { code: 502 } }, "provider_unavailable"],
    [503, { error: { code: 503 } }, "provider_unavailable"],
  ];
  for (const [status, body, code] of cases) {
    const { calls, fetcher } = fakeFetch(() => typeof body === "string" ? new Response(body, { status }) : Response.json(body, { status }));
    const error = await rejectsWith(createOpenRouterProvider({ apiKey: KEY, fetcher }).complete(REQUEST), code);
    assert.equal(calls.length, 1, `${status}: exactly one call`);
    assert.deepEqual(error.reportedTokens, { input: null, output: null });
    assert.ok(!error.message.includes("credits") && !error.message.includes("Forbidden"), "provider text is never echoed");
  }
});

test("OpenRouter adapter maps transport failures, oversized and malformed bodies", async () => {
  const timeout = Object.assign(new Error("signal timed out"), { name: "TimeoutError" });
  await rejectsWith(createOpenRouterProvider({ apiKey: KEY, fetcher: async () => { throw timeout; } }).complete(REQUEST), "provider_timeout");
  await rejectsWith(createOpenRouterProvider({ apiKey: KEY, fetcher: async () => { throw new TypeError("redirect mode is set to error"); } }).complete(REQUEST), "provider_unavailable");
  await rejectsWith(createOpenRouterProvider({ apiKey: KEY, fetcher: async () => new Response("{}", { headers: { "content-length": "70000" } }) }).complete(REQUEST), "provider_response_too_large");
  await rejectsWith(createOpenRouterProvider({ apiKey: KEY, fetcher: async () => new Response("x".repeat(65537)) }).complete(REQUEST), "provider_response_too_large");
  await rejectsWith(createOpenRouterProvider({ apiKey: KEY, fetcher: async () => new Response("not json") }).complete(REQUEST), "invalid_model_output");
  await rejectsWith(createOpenRouterProvider({ apiKey: KEY, fetcher: async () => new Response(null) }).complete(REQUEST), "invalid_model_output");
});

test("OpenRouter adapter refuses a malformed model id before any network call", async () => {
  const { calls, fetcher } = fakeFetch(() => Response.json(OK_BODY));
  const provider = createOpenRouterProvider({ apiKey: KEY, fetcher });
  for (const model of ["", "no-slash", "openrouter/auto", "Provider/Model", "../x/y"]) {
    const error = await rejectsWith(provider.complete({ ...REQUEST, model }), "models_unavailable");
    assert.equal(error.sentToProvider, false);
  }
  assert.equal(calls.length, 0);
});

test("OpenRouter adapter lists models through the injected reader and fails closed", async () => {
  const keys = [];
  const provider = createOpenRouterProvider({ apiKey: KEY, readModels: async key => { keys.push(key); return [{ id: "a/b" }, { id: "c/d", name: "D", provider: "c", inputCostPerToken: "0.000001", outputCostPerToken: "0.000002" }]; } });
  assert.deepEqual(await provider.listModels(), [
    { id: "a/b", name: "a/b", provider: "a" },
    { id: "c/d", name: "D", provider: "c", inputCostPerToken: "0.000001", outputCostPerToken: "0.000002" },
  ]);
  assert.deepEqual(keys, [KEY]);
  const failing = createOpenRouterProvider({ apiKey: KEY, readModels: async () => { throw new Error(`upstream said ${KEY}`); } });
  assert.equal((await rejectsWith(failing.listModels(), "models_unavailable")).reason, "network");
  const trimmed = [];
  await createOpenRouterProvider({ apiKey: ` ${KEY}\n`, readModels: async key => { trimmed.push(key); return []; } }).listModels();
  assert.deepEqual(trimmed, [KEY], "a pasted key is trimmed before it is used");
});

test("OpenRouter catalogue reader names one reason per failure and never the key or provider text", async () => {
  const cases = [
    ["key_rejected", () => Response.json({ error: { message: KEY } }, { status: 401 })],
    ["key_rejected", () => Response.json({ error: { message: KEY } }, { status: 403 })],
    ["request_rejected", () => Response.json({ error: {} }, { status: 404 })],
    ["rate_limited", () => Response.json({ error: {} }, { status: 429 })],
    ["provider_error", () => Response.json({ error: {} }, { status: 502 })],
    ["bad_response", () => Response.json({ data: "x" })],
    ["bad_response", () => new Response("not json")],
    ["network", async () => { throw new TypeError("fetch failed"); }],
    ["timeout", async () => { throw Object.assign(new Error("aborted"), { name: "TimeoutError" }); }],
  ];
  for (const [reason, respond] of cases) {
    const error = await readOpenRouterModels(KEY, async () => respond()).then(() => assert.fail("expected a failure"), e => e);
    assert.equal(error.message, "models_unavailable");
    assert.equal(error.reason, reason, reason);
    assert.ok(!JSON.stringify(error).includes(KEY) && !String(error.stack).includes(KEY));
    const viaProvider = await createOpenRouterProvider({ apiKey: KEY, fetcher: async () => respond() }).listModels().then(() => assert.fail("expected"), e => e);
    assert.ok(viaProvider instanceof AiProviderError);
    assert.equal(viaProvider.reason, reason);
  }
  const calls = [];
  const missing = await readOpenRouterModels("  ", async (...args) => { calls.push(args); return Response.json({ data: [] }); }).then(() => assert.fail("expected"), e => e);
  assert.equal(missing.reason, "key_missing");
  assert.equal(calls.length, 0);
  const padded = [];
  await readOpenRouterModels(`${KEY}\r\n`, async (url, init) => { padded.push(init.headers); return Response.json({ data: [] }); });
  assert.ok(JSON.stringify(padded[0]).includes(`Bearer ${KEY}"`), "the Authorization header carries the trimmed key");
});

test("OpenRouter adapter default catalog reader uses the bounded /models/user reader", async () => {
  const { calls, fetcher } = fakeFetch(() => Response.json({ data: [{ id: "a/b", name: "B", architecture: { input_modalities: ["text"], output_modalities: ["text"] }, supported_parameters: ["temperature", "max_tokens", "response_format", "structured_outputs"], pricing: { prompt: "0.000001", completion: "0.000002" } }] }));
  const models = await createOpenRouterProvider({ apiKey: KEY, fetcher }).listModels();
  assert.equal(calls[0].url, "https://openrouter.ai/api/v1/models/user");
  assert.deepEqual(models, [{ id: "a/b", name: "B", provider: "a", inputCostPerToken: "0.000001", outputCostPerToken: "0.000002" }]);
});

test("the key never reaches the console during any adapter outcome", async () => {
  const original = { log: console.log, warn: console.warn, error: console.error, info: console.info, debug: console.debug };
  const printed = [];
  for (const name of Object.keys(original)) console[name] = (...args) => printed.push(args.map(String).join(" "));
  try {
    for (const respond of [() => Response.json(OK_BODY), () => Response.json({ error: { message: KEY } }, { status: 403 }), () => new Response("x".repeat(70000))]) {
      await createOpenRouterProvider({ apiKey: KEY, fetcher: async () => respond() }).complete(REQUEST).catch(() => undefined);
    }
  } finally {
    Object.assign(console, original);
  }
  assert.equal(printed.length, 0, "adapters never log");
});

test("the old openRouter.ts import path re-exports the moved functions unchanged", () => {
  assert.equal(legacy.readOpenRouterJson, readBoundedProviderJson);
  assert.equal(legacy.readOpenRouterModels, moved.readOpenRouterModels);
  assert.equal(legacy.isOpenRouterModelId, moved.isOpenRouterModelId);
  assert.equal(legacy.OPENROUTER_CHAT_URL, moved.OPENROUTER_CHAT_URL);
});

test("the registry builds adapters by provider id only", () => {
  assert.ok(AI_PROVIDER_IDS.includes("openrouter"));
  assert.equal(isAiProviderId("openrouter"), true);
  for (const value of ["", "OpenRouter", "openai", null, 1]) assert.equal(isAiProviderId(value), false);
  const provider = createAiProvider("openrouter", { apiKey: KEY, fetcher: async () => Response.json(OK_BODY) });
  assert.equal(provider.descriptor.id, "openrouter");
  assert.equal(provider.descriptor.apiKeyEnv, "OPENROUTER_API_KEY");
  assert.ok(!JSON.stringify(provider.descriptor).includes(KEY));
  assert.throws(() => createAiProvider("openai", { apiKey: KEY }), /unknown_ai_provider/);
});
