// Gemini API adapter, `generateContent` only (slice S5, plan section 6). Raw fetch, no SDK. The Interactions API is not
// used (it stores requests by default). Real calls: CHƯA CHẠY; the response and error shapes of `generateContent`
// (blocked replies, error body, thinking counts) are CHƯA XÁC MINH, so every unknown shape fails closed.
//
// Rules this file keeps:
// - The key goes in the `x-goog-api-key` header, never in the URL (`?key=`), an error, a log or a response.
// - No `temperature`, `topP`, `topK` (ignored by Gemini 3.6+, announced to become a 400) and no thinking settings:
//   thinking tokens count toward `maxOutputTokens` and are billed even when the reply is cut, so the output count
//   below is the conservative maximum.
// - A blocked prompt, no candidate, no text, or any finishReason other than STOP is provider_blocked; MAX_TOKENS is
//   provider_truncated. Nothing is retried, no provider text is echoed.
// - The free tier cannot be detected from code: the gate (S4) must find both Owner acknowledgements in the descriptor,
//   bound to the key fingerprint, before this adapter is ever called.
// - String lengths are not enforced by the provider (`maxLength` is ignored): the caller's server checks stay.
import { isRecord, readBoundedProviderJson, readProviderErrorBody } from "./boundedJson.ts";
import {
  AiProviderError, ModelListShapeError, bodyFailureCode, fetchFailureCode, modelListFailureReason, modelListStatusReason, tokenCount, usageFrom,
} from "./errors.ts";
import type { AiProviderErrorCode } from "./errors.ts";
import type { AiCompletion, AiCompletionRequest, AiFetch, AiModelInfo, AiProvider, AiProviderDescriptor, AiReportedTokens } from "./types.ts";

export const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";

const MODEL_LIST_PAGES = 10;
const MODEL_LIST_BYTES = 4 * 1024 * 1024;
const RESPONSE_BYTES = 65536;
/** Model families that do not return plain text from generateContent (speech, images, live audio, embeddings). */
const NON_TEXT_VARIANT = /(^|-)(tts|image|live|audio|embedding|native)(-|$)/;
const BLOCK_ERROR_CODES = new Set(["safety", "prohibited_content", "blocklist"]);

export const GEMINI_DESCRIPTOR: AiProviderDescriptor = {
  id: "gemini",
  apiKeyEnv: "GEMINI_API_KEY",
  priceSource: "owner_table",
  // Free-tier block (Owner 5/12): privacy plus a separate "this key is on the paid tier, no data used for training"
  // acknowledgement, both bound to the key fingerprint.
  requiredAcknowledgements: ["privacy", "paid_tier_no_logs"],
  acceptsTemperature: false,
};

export function isGeminiModelId(value: unknown): value is string {
  return typeof value === "string" && /^gemini-[a-z0-9.-]{1,100}$/.test(value) && !value.includes("..");
}

export function geminiGenerateUrl(model: string): string {
  if (!isGeminiModelId(model)) throw new Error("models_unavailable");
  return `${GEMINI_API_BASE}/models/${model}:generateContent`;
}

function headers(apiKey: string): Record<string, string> {
  return { "x-goog-api-key": apiKey, "Content-Type": "application/json" };
}

/**
 * Input = promptTokenCount. Output = max(candidatesTokenCount + thoughtsTokenCount, totalTokenCount − promptTokenCount),
 * because whether candidatesTokenCount already holds thinking is unverified (research §2.3). Zero counts may be omitted
 * from the JSON, so a missing candidates/thoughts count is 0 only when another output figure is present.
 */
function reportedTokensFrom(metadata: unknown): AiReportedTokens {
  const record = isRecord(metadata) ? metadata : {};
  const present = (value: unknown) => value !== undefined && value !== null;
  const prompt = tokenCount(record.promptTokenCount);
  const candidates = present(record.candidatesTokenCount) ? tokenCount(record.candidatesTokenCount) : 0;
  const thoughts = present(record.thoughtsTokenCount) ? tokenCount(record.thoughtsTokenCount) : 0;
  const total = present(record.totalTokenCount) ? tokenCount(record.totalTokenCount) : undefined;
  // A malformed figure, or a total below the prompt, means the provider's counts cannot be trusted at all.
  if (candidates === null || thoughts === null || total === null || (total !== undefined && prompt !== null && total < prompt)) {
    return { input: prompt, output: null };
  }
  const fromParts = present(record.candidatesTokenCount) || present(record.thoughtsTokenCount) ? candidates + thoughts : null;
  const fromTotal = total !== undefined && prompt !== null ? total - prompt : null;
  const output = fromParts === null ? fromTotal : fromTotal === null ? fromParts : Math.max(fromParts, fromTotal);
  return { input: prompt, output: output === null ? null : tokenCount(output) };
}

function errorStatusCode(status: number, body: unknown): AiProviderErrorCode {
  // 402: prepaid balance exhausted (applies to every key of the project, ~10 min delay) -> spend limit, never retried.
  if (status === 402) return "provider_spend_limit";
  if (status === 400) {
    const error = isRecord(body) && isRecord(body.error) ? body.error : null;
    const code = typeof error?.code === "string" ? error.code.toLowerCase() : "";
    const message = typeof error?.message === "string" ? error.message : "";
    if (BLOCK_ERROR_CODES.has(code) || message.startsWith("Input blocked")) return "provider_blocked";
  }
  // 429 RESOURCE_EXHAUSTED (rate, daily quota, 10-minute spend window), 403, 503, 504, other 4xx/5xx.
  return "provider_unavailable";
}

/** `error.details[].reason === "API_KEY_INVALID"` in a Google error body; nothing else is read. */
function geminiKeyInvalid(body: unknown): boolean {
  const error = isRecord(body) && isRecord(body.error) ? body.error : null;
  const details = Array.isArray(error?.details) ? error.details : [];
  return details.some(item => isRecord(item) && item.reason === "API_KEY_INVALID");
}

export type GeminiProviderOptions = {
  apiKey: string;
  fetcher?: AiFetch;
};

export function createGeminiProvider(options: GeminiProviderOptions): AiProvider {
  const fetcher: AiFetch = options.fetcher ?? ((input, init) => fetch(input, init));
  // A secret pasted with a trailing newline or space is sent without it (6/12). Never logged.
  const apiKey = options.apiKey.trim();

  async function listModels(): Promise<AiModelInfo[]> {
    if (!apiKey) throw new AiProviderError("models_unavailable", { sentToProvider: false, reason: "key_missing" });
    try {
      const signal = AbortSignal.timeout(8000);
      const models: AiModelInfo[] = [];
      const seen = new Set<string>();
      let pageToken: string | null = null;
      for (let page = 0; page < MODEL_LIST_PAGES; page += 1) {
        const url = `${GEMINI_API_BASE}/models?pageSize=1000${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`;
        const response = await fetcher(url, { method: "GET", redirect: "error", signal, headers: headers(apiKey) });
        if (!response.ok) {
          // Google answers an invalid key with 400 INVALID_ARGUMENT whose details carry reason API_KEY_INVALID; only that
          // one field is read (the text is dropped), so a bad key is not reported as a bad request.
          const keyInvalid = response.status === 400 && geminiKeyInvalid(await readProviderErrorBody(response));
          if (response.status !== 400) void response.body?.cancel().catch(() => undefined);
          throw new AiProviderError("models_unavailable", { sentToProvider: false, reason: keyInvalid ? "key_rejected" : modelListStatusReason(response.status) });
        }
        const body = await readBoundedProviderJson(response, MODEL_LIST_BYTES);
        if (!isRecord(body) || !Array.isArray(body.models)) throw new ModelListShapeError();
        for (const item of body.models) {
          if (!isRecord(item) || typeof item.name !== "string" || !item.name.startsWith("models/")) continue;
          const id = item.name.slice("models/".length);
          if (!isGeminiModelId(id) || seen.has(id) || NON_TEXT_VARIANT.test(id)) continue;
          const methods = item.supportedGenerationMethods;
          if (!Array.isArray(methods) || !methods.includes("generateContent")) continue;
          seen.add(id);
          const name = typeof item.displayName === "string" && item.displayName.trim() ? item.displayName.slice(0, 200) : id;
          models.push({ id, name, provider: "gemini" });
        }
        const next = body.nextPageToken;
        if (next === undefined || next === null || next === "") return models;
        // Page tokens are opaque; only a bounded, URL-safe token is sent on, anything else fails closed.
        if (typeof next !== "string" || !/^[A-Za-z0-9_=-]{1,512}$/.test(next)) throw new ModelListShapeError();
        pageToken = next;
      }
      throw new ModelListShapeError();
    } catch (error) {
      throw new AiProviderError("models_unavailable", { sentToProvider: false, reason: modelListFailureReason(error) });
    }
  }

  async function complete(request: AiCompletionRequest): Promise<AiCompletion> {
    if (!isGeminiModelId(request.model)) throw new AiProviderError("models_unavailable", { sentToProvider: false });
    let response: Response;
    try {
      response = await fetcher(geminiGenerateUrl(request.model), {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(request.timeoutMs ?? 25000),
        headers: headers(apiKey),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: request.system }] },
          contents: [{ role: "user", parts: [{ text: request.user }] }],
          generationConfig: {
            responseMimeType: "application/json",
            responseJsonSchema: request.schema,
            maxOutputTokens: request.maxOutputTokens,
            candidateCount: 1,
          },
        }),
      });
    } catch (error) {
      throw new AiProviderError(fetchFailureCode(error));
    }
    if (!response.ok) {
      const body = response.status === 400 ? await readProviderErrorBody(response) : null;
      if (response.status !== 400) void response.body?.cancel().catch(() => undefined);
      throw new AiProviderError(errorStatusCode(response.status, body));
    }
    let data: unknown;
    try { data = await readBoundedProviderJson(response, RESPONSE_BYTES, 5000); }
    catch (error) { throw new AiProviderError(bodyFailureCode(error)); }
    if (!isRecord(data)) throw new AiProviderError("invalid_model_output");
    // Usage is read before anything is judged: a blocked or cut reply may still be billed (thinking counts).
    const reportedTokens = reportedTokensFrom(data.usageMetadata);
    const details = { usage: usageFrom(reportedTokens), reportedTokens };
    const feedback = isRecord(data.promptFeedback) ? data.promptFeedback : null;
    if (feedback && feedback.blockReason !== undefined && feedback.blockReason !== null) throw new AiProviderError("provider_blocked", details);
    const candidates = Array.isArray(data.candidates) ? data.candidates : [];
    const candidate = isRecord(candidates[0]) ? candidates[0] : null;
    if (!candidate) throw new AiProviderError("provider_blocked", details);
    if (candidate.finishReason === "MAX_TOKENS") throw new AiProviderError("provider_truncated", details);
    if (candidate.finishReason !== "STOP") throw new AiProviderError("provider_blocked", details);
    const content = isRecord(candidate.content) ? candidate.content : null;
    const parts = Array.isArray(content?.parts) ? content.parts : [];
    // Thought summaries (if a model ever returns them) are never part of the answer.
    const texts = parts.filter(part => isRecord(part) && part.thought !== true && typeof part.text === "string").map(part => (part as Record<string, unknown>).text as string);
    const text = texts.join("");
    if (!text) throw new AiProviderError("provider_blocked", details);
    return { provider: "gemini", model: request.model, text, usage: details.usage, reportedTokens, stopReason: "end", providerRequestId: null };
  }

  return { descriptor: GEMINI_DESCRIPTOR, isModelId: isGeminiModelId, listModels, complete };
}
