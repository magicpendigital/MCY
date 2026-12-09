// S5 (plans/active/2026-12-05-ai-provider-gateway.md, section 6): Gemini `generateContent` adapter and the key
// fingerprint. Offline only: every call goes to a fake fetch built from the documented shapes [G6, G7, G8, G10, G11,
// G14, G17]; no network, no real key. Real provider calls stay CHƯA CHẠY, and so does every shape the research marks
// CHƯA XÁC MINH for generateContent (blocked replies, error body, thinking counts): these tests pin fail-closed handling.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { createGeminiProvider, GEMINI_API_BASE, geminiGenerateUrl, isGeminiModelId } from "../supabase/functions/_shared/aiProviders/gemini.ts";
import { AiProviderError } from "../supabase/functions/_shared/aiProviders/errors.ts";
import { isKeyFingerprint, keyFingerprint } from "../supabase/functions/_shared/aiProviders/fingerprint.ts";
import { AI_PROVIDER_DESCRIPTORS, AI_PROVIDER_IDS, createAiProvider, isAiProviderId } from "../supabase/functions/_shared/aiProviders/registry.ts";

const KEY = "fixture-gemini-key-never-real-0003";
const MODEL = "gemini-fixture-flash-lite";
const SCHEMA = { type: "object", additionalProperties: false, properties: { status: { type: "string", enum: ["selected", "no_match"] } }, required: ["status"] };
const REQUEST = { model: MODEL, system: "system text", user: "{\"preferences\":{}}", schemaName: "reviewed_session_choice", schema: SCHEMA, maxOutputTokens: 320, temperature: 0.2, timeoutMs: 25000 };
const USAGE = { promptTokenCount: 80, candidatesTokenCount: 15, thoughtsTokenCount: 5, totalTokenCount: 100 };
const OK_BODY = {
  candidates: [{ content: { role: "model", parts: [{ text: "{\"status\":\"no_match\"}" }] }, finishReason: "STOP", index: 0 }],
  usageMetadata: USAGE, modelVersion: MODEL, responseId: "fixture-response-id",
};

function fakeFetch(respond) {
  const calls = [];
  const fetcher = async (url, init) => { calls.push({ url, init, body: init.body ? JSON.parse(init.body) : undefined }); return respond(url, init, calls.length); };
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

const provider = respond => createGeminiProvider({ apiKey: KEY, fetcher: fakeFetch(respond).fetcher });

test("Gemini adapter calls generateContent with the key in the header only, a JSON schema and no sampling or thinking settings", async () => {
  const { calls, fetcher } = fakeFetch(() => Response.json(OK_BODY));
  const result = await createGeminiProvider({ apiKey: KEY, fetcher }).complete(REQUEST);
  assert.equal(calls.length, 1);
  const [{ url, init, body }] = calls;
  assert.equal(url, `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`);
  assert.ok(!url.includes(KEY) && !url.includes("key="), "the key is never in the URL");
  assert.equal(init.method, "POST");
  assert.equal(init.redirect, "error");
  assert.ok(init.signal instanceof AbortSignal);
  assert.deepEqual(init.headers, { "x-goog-api-key": KEY, "Content-Type": "application/json" });
  assert.deepEqual(body, {
    systemInstruction: { parts: [{ text: "system text" }] },
    contents: [{ role: "user", parts: [{ text: "{\"preferences\":{}}" }] }],
    generationConfig: { responseMimeType: "application/json", responseJsonSchema: SCHEMA, maxOutputTokens: 320, candidateCount: 1 },
  });
  for (const key of ["temperature", "topP", "topK", "thinkingConfig", "responseSchema", "seed", "stopSequences"]) assert.ok(!(key in body.generationConfig), `${key} is never sent`);
  assert.ok(!("safetySettings" in body) && !("tools" in body) && !("cachedContent" in body));
  assert.deepEqual(result, {
    provider: "gemini", model: MODEL, text: "{\"status\":\"no_match\"}",
    usage: { inputTokens: 80, outputTokens: 20 }, reportedTokens: { input: 80, output: 20 },
    stopReason: "end", providerRequestId: null,
  });
});

test("Gemini adapter joins text parts and never returns thought parts", async () => {
  const parts = [{ text: "thinking out loud", thought: true }, { text: "{\"status\":" }, { inlineData: { mimeType: "image/png", data: "" } }, { text: "\"selected\"}" }];
  const result = await provider(() => Response.json({ ...OK_BODY, candidates: [{ content: { parts }, finishReason: "STOP" }] })).complete(REQUEST);
  assert.equal(result.text, "{\"status\":\"selected\"}");
});

test("Gemini adapter passes schema-breaking text through unchanged: maxLength is ignored by Gemini, the caller re-checks", async () => {
  for (const text of ["{\"status\":\"no_match\",\"extra\":1}", "{\"status\":\"maybe\"}", `{"status":"${"x".repeat(400)}"}`, "not json"]) {
    const result = await provider(() => Response.json({ ...OK_BODY, candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }] })).complete(REQUEST);
    assert.equal(result.text, text);
  }
});

test("Gemini blocked prompts, missing candidates, missing text and non-STOP finish reasons are provider_blocked, usage kept", async () => {
  const bodies = [
    { promptFeedback: { blockReason: "SAFETY", safetyRatings: [] }, usageMetadata: { promptTokenCount: 80, totalTokenCount: 80 } },
    { promptFeedback: { blockReason: "PROHIBITED_CONTENT" }, candidates: OK_BODY.candidates, usageMetadata: USAGE },
    { candidates: [], usageMetadata: USAGE },
    { usageMetadata: USAGE },
    { candidates: [null], usageMetadata: USAGE },
    ...["SAFETY", "RECITATION", "LANGUAGE", "OTHER", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII", "MALFORMED_RESPONSE", "FINISH_REASON_UNSPECIFIED", undefined]
      .map(finishReason => ({ candidates: [{ content: { parts: [{ text: "{\"status\":\"no_match\"}" }] }, finishReason }], usageMetadata: USAGE })),
    { candidates: [{ finishReason: "STOP" }], usageMetadata: USAGE },
    { candidates: [{ content: { parts: [] }, finishReason: "STOP" }], usageMetadata: USAGE },
    { candidates: [{ content: { parts: [{ text: "" }] }, finishReason: "STOP" }], usageMetadata: USAGE },
    { candidates: [{ content: { parts: [{ text: "only a thought", thought: true }] }, finishReason: "STOP" }], usageMetadata: USAGE },
    { candidates: [{ content: { parts: [{ text: 1 }] }, finishReason: "STOP" }], usageMetadata: USAGE },
  ];
  for (const body of bodies) {
    const error = await rejectsWith(provider(() => Response.json(body)).complete(REQUEST), "provider_blocked");
    assert.equal(error.sentToProvider, true, "a blocked request left the server and may be billed");
    assert.equal(error.reportedTokens.input, 80, JSON.stringify(body));
  }
});

test("Gemini MAX_TOKENS is provider_truncated and keeps the thinking tokens billed with it", async () => {
  for (const parts of [[{ text: "{\"status\":\"no" }], []]) {
    const usageMetadata = { promptTokenCount: 80, candidatesTokenCount: 10, thoughtsTokenCount: 310, totalTokenCount: 400 };
    const error = await rejectsWith(provider(() => Response.json({ candidates: [{ content: { parts }, finishReason: "MAX_TOKENS" }], usageMetadata })).complete(REQUEST), "provider_truncated");
    assert.deepEqual(error.usage, { inputTokens: 80, outputTokens: 320 });
  }
});

test("Gemini usage: output is max(candidates + thoughts, total - prompt); missing or malformed counts are null, never zero", async () => {
  const cases = [
    [{ promptTokenCount: 80, candidatesTokenCount: 15, thoughtsTokenCount: 5, totalTokenCount: 100 }, { input: 80, output: 20 }],
    [{ promptTokenCount: 80, candidatesTokenCount: 15, thoughtsTokenCount: 5, totalTokenCount: 130 }, { input: 80, output: 50 }],
    [{ promptTokenCount: 80, candidatesTokenCount: 40, thoughtsTokenCount: 5, totalTokenCount: 100 }, { input: 80, output: 45 }],
    [{ promptTokenCount: 80, candidatesTokenCount: 20 }, { input: 80, output: 20 }],
    [{ promptTokenCount: 80, totalTokenCount: 100 }, { input: 80, output: 20 }],
    [{ promptTokenCount: 80, cachedContentTokenCount: 30, candidatesTokenCount: 20, totalTokenCount: 100 }, { input: 80, output: 20 }],
    [{ promptTokenCount: 80 }, { input: 80, output: null }],
    [undefined, { input: null, output: null }],
    [{ candidatesTokenCount: 20, totalTokenCount: 100 }, { input: null, output: 20 }],
    [{ promptTokenCount: 80, candidatesTokenCount: -1, totalTokenCount: 100 }, { input: 80, output: null }],
    [{ promptTokenCount: 80, candidatesTokenCount: "20", totalTokenCount: 100 }, { input: 80, output: null }],
    [{ promptTokenCount: 80, candidatesTokenCount: 20, totalTokenCount: 50 }, { input: 80, output: null }],
    [{ promptTokenCount: 1.5, candidatesTokenCount: 20 }, { input: null, output: 20 }],
    [{ promptTokenCount: 80, candidatesTokenCount: 60000, thoughtsTokenCount: 60000 }, { input: 80, output: null }],
  ];
  for (const [usageMetadata, reported] of cases) {
    const result = await provider(() => Response.json({ ...OK_BODY, usageMetadata })).complete(REQUEST);
    assert.deepEqual(result.reportedTokens, reported, JSON.stringify(usageMetadata));
    assert.equal(result.usage === null, reported.input === null || reported.output === null);
  }
});

test("Gemini HTTP errors map to stable codes: 402 spend limit, 429/403/5xx unavailable, 400 safety blocks", async () => {
  const cases = [
    [402, { error: { code: "payment_required", message: "Prepaid balance exhausted" } }, "provider_spend_limit"],
    [402, "not json", "provider_spend_limit"],
    [429, { error: { code: 429, message: "Resource has been exhausted (e.g. check quota).", status: "RESOURCE_EXHAUSTED" } }, "provider_unavailable"],
    [429, { error: { code: "quota_exceeded", message: "Daily quota exceeded" } }, "provider_unavailable"],
    [503, { error: { code: 503, message: "The model is overloaded.", status: "UNAVAILABLE" } }, "provider_unavailable"],
    [504, { error: { code: 504, message: "Deadline exceeded", status: "DEADLINE_EXCEEDED" } }, "provider_unavailable"],
    [500, { error: { code: 500, message: "Internal error", status: "INTERNAL" } }, "provider_unavailable"],
    [403, { error: { code: 403, message: "Permission denied: API key leaked", status: "PERMISSION_DENIED" } }, "provider_unavailable"],
    [401, { error: { code: 401, message: "API key not valid", status: "UNAUTHENTICATED" } }, "provider_unavailable"],
    [404, { error: { code: 404, message: "models/gemini-fixture-flash-lite is not found", status: "NOT_FOUND" } }, "provider_unavailable"],
    [400, { error: { code: 400, message: "Invalid JSON payload received", status: "INVALID_ARGUMENT" } }, "provider_unavailable"],
    [400, { error: { code: "failed_precondition", message: "User location is not supported" } }, "provider_unavailable"],
    [400, { error: { code: "safety", message: "Input blocked: safety" } }, "provider_blocked"],
    [400, { error: { code: "prohibited_content", message: "x" } }, "provider_blocked"],
    [400, { error: { code: "BLOCKLIST", message: "x" } }, "provider_blocked"],
    [400, { error: { code: 400, message: "Input blocked: the prompt was blocked", status: "INVALID_ARGUMENT" } }, "provider_blocked"],
    [400, "not json", "provider_unavailable"],
  ];
  for (const [status, body, code] of cases) {
    const { calls, fetcher } = fakeFetch(() => typeof body === "string" ? new Response(body, { status }) : Response.json(body, { status }));
    const error = await rejectsWith(createGeminiProvider({ apiKey: KEY, fetcher }).complete(REQUEST), code);
    assert.equal(calls.length, 1, `${status}: exactly one call, no retry`);
    assert.deepEqual(error.reportedTokens, { input: null, output: null });
    const serialized = JSON.stringify(error) + error.message + String(error.stack);
    for (const fragment of ["balance", "exhausted", "overloaded", "API key", "Input blocked", "location"]) assert.ok(!serialized.includes(fragment), `${status}: provider text is never echoed`);
  }
});

test("Gemini adapter maps transport failures, refused redirects, oversized and malformed bodies", async () => {
  await rejectsWith(provider(async () => { throw Object.assign(new Error("signal timed out"), { name: "TimeoutError" }); }).complete(REQUEST), "provider_timeout");
  await rejectsWith(provider(async () => { throw new TypeError("redirect mode is set to error"); }).complete(REQUEST), "provider_unavailable");
  await rejectsWith(provider(() => new Response("{}", { headers: { "content-length": "70000" } })).complete(REQUEST), "provider_response_too_large");
  await rejectsWith(provider(() => new Response("x".repeat(65537))).complete(REQUEST), "provider_response_too_large");
  await rejectsWith(provider(() => new Response("not json")).complete(REQUEST), "invalid_model_output");
  await rejectsWith(provider(() => new Response(null)).complete(REQUEST), "invalid_model_output");
  await rejectsWith(provider(() => Response.json([OK_BODY])).complete(REQUEST), "invalid_model_output");
});

test("Gemini adapter refuses a malformed model id before any network call, including path tricks", async () => {
  const { calls, fetcher } = fakeFetch(() => Response.json(OK_BODY));
  const gemini = createGeminiProvider({ apiKey: KEY, fetcher });
  for (const model of ["", "gemini-", "Gemini-flash", "models/gemini-flash", "gemini-flash:generateContent", "gemini-flash/../x", "gemini-..", "gemini-a?key=x", `gemini-${"a".repeat(101)}`, "claude-haiku"]) {
    const error = await rejectsWith(gemini.complete({ ...REQUEST, model }), "models_unavailable");
    assert.equal(error.sentToProvider, false);
    assert.throws(() => geminiGenerateUrl(model), /models_unavailable/);
  }
  assert.equal(calls.length, 0);
  assert.equal(isGeminiModelId("gemini-3.5-flash-lite"), true);
});

test("Gemini model list strips models/, keeps generateContent text models only and fails closed", async () => {
  const models = [
    { name: "models/gemini-fixture-flash-lite", displayName: "Fixture Flash-Lite", supportedGenerationMethods: ["generateContent", "countTokens"], thinking: true },
    { name: "models/gemini-fixture-flash", displayName: "", supportedGenerationMethods: ["generateContent"] },
    { name: "models/gemini-fixture-flash-tts", supportedGenerationMethods: ["generateContent"] },
    { name: "models/gemini-fixture-flash-image", supportedGenerationMethods: ["generateContent"] },
    { name: "models/gemini-fixture-live", supportedGenerationMethods: ["generateContent"] },
    { name: "models/gemini-embedding-fixture", supportedGenerationMethods: ["embedContent"] },
    { name: "models/gemini-fixture-pro", supportedGenerationMethods: ["countTokens"] },
    { name: "models/gemma-fixture", supportedGenerationMethods: ["generateContent"] },
    { name: "gemini-no-prefix", supportedGenerationMethods: ["generateContent"] },
    { name: "models/gemini-fixture-flash-lite", supportedGenerationMethods: ["generateContent"] },
    "not an object",
  ];
  const { calls, fetcher } = fakeFetch(() => Response.json({ models }));
  const listed = await createGeminiProvider({ apiKey: KEY, fetcher }).listModels();
  assert.deepEqual(listed, [
    { id: "gemini-fixture-flash-lite", name: "Fixture Flash-Lite", provider: "gemini" },
    { id: "gemini-fixture-flash", name: "gemini-fixture-flash", provider: "gemini" },
  ]);
  assert.equal(calls[0].url, `${GEMINI_API_BASE}/models?pageSize=1000`);
  assert.ok(!calls[0].url.includes(KEY));
  assert.deepEqual(calls[0].init.headers, { "x-goog-api-key": KEY, "Content-Type": "application/json" });
  assert.equal(calls[0].init.redirect, "error");
  assert.ok(!("inputCostPerToken" in listed[0]), "Gemini lists no prices: the gate reads the Owner price table");
});

test("Gemini model list follows nextPageToken and fails closed on any bad page", async () => {
  const pages = [
    { models: [{ name: "models/gemini-a", supportedGenerationMethods: ["generateContent"] }], nextPageToken: "Cg-tok_en=" },
    { models: [{ name: "models/gemini-b", supportedGenerationMethods: ["generateContent"] }], nextPageToken: "" },
  ];
  const { calls, fetcher } = fakeFetch((_url, _init, n) => Response.json(pages[n - 1]));
  assert.deepEqual((await createGeminiProvider({ apiKey: KEY, fetcher }).listModels()).map(model => model.id), ["gemini-a", "gemini-b"]);
  assert.equal(calls[1].url, `${GEMINI_API_BASE}/models?pageSize=1000&pageToken=Cg-tok_en%3D`);
  const failing = [
    ["key_rejected", () => Response.json({ error: { code: 403, message: "API key leaked", status: "PERMISSION_DENIED" } }, { status: 403 })],
    ["key_rejected", () => Response.json({ error: { code: 400, message: "API key not valid", status: "INVALID_ARGUMENT", details: [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "API_KEY_INVALID" }] } }, { status: 400 })],
    ["request_rejected", () => Response.json({ error: { code: 400, message: "bad", status: "INVALID_ARGUMENT" } }, { status: 400 })],
    ["rate_limited", () => Response.json({ error: { code: 429, status: "RESOURCE_EXHAUSTED" } }, { status: 429 })],
    ["provider_error", () => Response.json({ error: { code: 503, status: "UNAVAILABLE" } }, { status: 503 })],
    ["bad_response", () => Response.json({ models: "x" })],
    ["bad_response", () => Response.json({})],
    ["bad_response", () => new Response("not json")],
    ["bad_response", () => new Response("x", { headers: { "content-length": String(5 * 1024 * 1024) } })],
    ["bad_response", () => Response.json({ models: [], nextPageToken: "a&key=b" })],
    ["bad_response", () => Response.json({ models: [], nextPageToken: 5 })],
    ["network", async () => { throw new TypeError("redirect mode is set to error"); }],
    ["timeout", async () => { throw Object.assign(new Error("aborted"), { name: "TimeoutError" }); }],
  ];
  for (const [reason, respond] of failing) {
    const error = await rejectsWith(provider(respond).listModels(), "models_unavailable");
    assert.equal(error.sentToProvider, false);
    assert.equal(error.reason, reason, `${reason}: ${respond}`);
  }
  const looping = fakeFetch(() => Response.json({ models: [], nextPageToken: "again" }));
  await rejectsWith(createGeminiProvider({ apiKey: KEY, fetcher: looping.fetcher }).listModels(), "models_unavailable");
  assert.equal(looping.calls.length, 10, "at most 10 pages");
  const empty = fakeFetch(() => Response.json({ models: [] }));
  assert.equal((await rejectsWith(createGeminiProvider({ apiKey: " \n", fetcher: empty.fetcher }).listModels(), "models_unavailable")).reason, "key_missing");
  assert.equal(empty.calls.length, 0, "no key, no call");
  const padded = fakeFetch(() => Response.json({ models: [] }));
  await createGeminiProvider({ apiKey: `\t${KEY} \n`, fetcher: padded.fetcher }).listModels();
  assert.ok(JSON.stringify(padded.calls[0].init.headers).includes(`"${KEY}"`), "a pasted key is trimmed before it is sent");
});

test("the Gemini adapter never logs, whatever the outcome", async () => {
  const original = { log: console.log, warn: console.warn, error: console.error, info: console.info, debug: console.debug };
  const printed = [];
  for (const name of Object.keys(original)) console[name] = (...args) => printed.push(args.map(String).join(" "));
  try {
    const responders = [
      () => Response.json(OK_BODY),
      () => Response.json({ promptFeedback: { blockReason: "SAFETY" } }),
      () => Response.json({ error: { code: "safety", message: KEY } }, { status: 400 }),
      () => Response.json({ error: { code: 402, message: KEY } }, { status: 402 }),
      () => new Response("x".repeat(70000)),
    ];
    for (const respond of responders) await provider(respond).complete(REQUEST).catch(() => undefined);
    await provider(() => Response.json({}, { status: 500 })).listModels().catch(() => undefined);
  } finally {
    Object.assign(console, original);
  }
  assert.equal(printed.length, 0, "adapters never log");
});

test("the registry builds the Gemini adapter; its descriptor keeps the free-tier block (two acknowledgements)", async () => {
  assert.deepEqual([...AI_PROVIDER_IDS], ["openrouter", "anthropic", "gemini"]);
  assert.equal(isAiProviderId("gemini"), true);
  assert.deepEqual(AI_PROVIDER_DESCRIPTORS.gemini, { id: "gemini", apiKeyEnv: "GEMINI_API_KEY", priceSource: "owner_table", requiredAcknowledgements: ["privacy", "paid_tier_no_logs"], acceptsTemperature: false });
  const { calls, fetcher } = fakeFetch(() => Response.json(OK_BODY));
  const gemini = createAiProvider("gemini", { apiKey: KEY, fetcher });
  assert.equal((await gemini.complete(REQUEST)).provider, "gemini");
  assert.ok(calls[0].url.startsWith(GEMINI_API_BASE));
  for (const id of AI_PROVIDER_IDS) {
    const descriptor = AI_PROVIDER_DESCRIPTORS[id];
    assert.equal(descriptor.id, id);
    assert.ok(descriptor.requiredAcknowledgements.includes("privacy"), `${id}: privacy acknowledgement required`);
    assert.equal(descriptor.priceSource, id === "openrouter" ? "provider_list" : "owner_table");
  }
});

test("key fingerprint is the first 12 hex of SHA-256, deterministic, and never contains the key", async () => {
  const fingerprint = await keyFingerprint(KEY);
  assert.equal(fingerprint, createHash("sha256").update(KEY).digest("hex").slice(0, 12));
  assert.equal(await keyFingerprint(KEY), fingerprint);
  assert.equal(isKeyFingerprint(fingerprint), true);
  assert.notEqual(await keyFingerprint(`${KEY}x`), fingerprint, "a changed key voids the old acknowledgement");
  assert.ok(!KEY.includes(fingerprint) && !fingerprint.includes(KEY.slice(0, 6)));
  for (const value of ["", "   "]) await assert.rejects(keyFingerprint(value), /ai_key_missing/);
  for (const value of ["ABCDEF123456", "abc", "abcdef1234567", 123, null]) assert.equal(isKeyFingerprint(value), false);
});
