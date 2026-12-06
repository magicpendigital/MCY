// OpenRouter adapter (slice S1). The request it sends and the checks it makes are the ones practiceAssistant.ts made
// before S1, unchanged: same URL, body, provider routing flags, timeouts and byte limits.
import { isRecord, readBoundedProviderJson, readProviderErrorBody } from "./boundedJson.ts";
import {
  AiProviderError, ModelListShapeError, bodyFailureCode, fetchFailureCode, modelListError, modelListFailureReason, modelListStatusReason, tokenCount, usageFrom,
} from "./errors.ts";
import type { AiCompletion, AiCompletionRequest, AiFetch, AiModelInfo, AiProvider, AiProviderDescriptor } from "./types.ts";

export type AiProviderModel = {
  id: string;
  name: string;
  provider: string;
  inputCostPerToken: string;
  outputCostPerToken: string;
};

export const OPENROUTER_CHAT_URL = "https://openrouter.ai/api/v1/chat/completions";
const MODELS_URL = "https://openrouter.ai/api/v1/models/user";

export const OPENROUTER_DESCRIPTOR: AiProviderDescriptor = {
  id: "openrouter",
  apiKeyEnv: "OPENROUTER_API_KEY",
  priceSource: "provider_list",
  requiredAcknowledgements: ["privacy"],
  acceptsTemperature: true,
};

export function isOpenRouterModelId(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9][a-z0-9._:/-]{1,200}$/.test(value)
    && value.includes("/") && !value.startsWith("openrouter/");
}

function validPrice(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== ""
    && Number.isFinite(Number(value)) && Number(value) >= 0;
}

/**
 * Throws a plain Error("models_unavailable") whose `reason` (closed set, errors.ts) says why; never provider text.
 * A secret pasted with a trailing newline or space is sent without it (6/12).
 */
export async function readOpenRouterModels(rawApiKey: string, fetcher: typeof fetch = fetch): Promise<AiProviderModel[]> {
  const apiKey = rawApiKey.trim();
  if (!apiKey) throw modelListError("key_missing");
  try {
    const response = await fetcher(MODELS_URL, {
      signal: AbortSignal.timeout(8000),
      redirect: "error",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    });
    if (!response.ok) {
      void response.body?.cancel().catch(() => undefined);
      throw modelListError(modelListStatusReason(response.status));
    }
    const body = await readBoundedProviderJson(response, 4 * 1024 * 1024);
    if (!isRecord(body) || !Array.isArray(body.data)) throw new ModelListShapeError();
    const models: AiProviderModel[] = [];
    const seen = new Set<string>();
    for (const item of body.data) {
      if (!isRecord(item) || !isOpenRouterModelId(item.id) || seen.has(item.id)) continue;
      const architecture = isRecord(item.architecture) ? item.architecture : null;
      const pricing = isRecord(item.pricing) ? item.pricing : null;
      const parameters = item.supported_parameters;
      if (!Array.isArray(architecture?.input_modalities) || !architecture.input_modalities.includes("text")
        || !Array.isArray(architecture?.output_modalities) || !architecture.output_modalities.includes("text")
        || !Array.isArray(parameters)
        || !["temperature", "max_tokens", "response_format", "structured_outputs"].every(value => parameters.includes(value))
        || !validPrice(pricing?.prompt) || !validPrice(pricing?.completion)) continue;
      seen.add(item.id);
      models.push({
        id: item.id,
        name: typeof item.name === "string" && item.name.trim() ? item.name.slice(0, 200) : item.id,
        provider: item.id.split("/")[0],
        inputCostPerToken: pricing.prompt,
        outputCostPerToken: pricing.completion,
      });
    }
    return models;
  } catch (error) {
    throw modelListError(modelListFailureReason(error));
  }
}

/** OpenRouter reports an exhausted key limit as 402, or as 403 with `error.metadata.limit_source` (plan section 6, [O1]). */
function isKeyLimit(body: unknown): boolean {
  const error = isRecord(body) && isRecord(body.error) ? body.error : null;
  const metadata = error && isRecord(error.metadata) ? error.metadata : null;
  return metadata?.limit_source === "openrouter_key_limit";
}

export type OpenRouterProviderOptions = {
  apiKey: string;
  fetcher?: AiFetch;
  /** Model catalog reader (injected by Edge functions and tests); defaults to readOpenRouterModels. */
  readModels?: (apiKey: string) => Promise<ReadonlyArray<{ id: string; name?: string; provider?: string; inputCostPerToken?: string; outputCostPerToken?: string }>>;
};

export function createOpenRouterProvider(options: OpenRouterProviderOptions): AiProvider {
  const fetcher: AiFetch = options.fetcher ?? ((input, init) => fetch(input, init));
  const readModels = options.readModels ?? ((apiKey: string) => readOpenRouterModels(apiKey, fetcher as typeof fetch));
  // A secret pasted with a trailing newline or space is sent without it (6/12). Never logged.
  const apiKey = options.apiKey.trim();
  return {
    descriptor: OPENROUTER_DESCRIPTOR,
    isModelId: isOpenRouterModelId,
    async listModels(): Promise<AiModelInfo[]> {
      let models: Awaited<ReturnType<typeof readModels>>;
      try { models = await readModels(apiKey); }
      catch (error) { throw new AiProviderError("models_unavailable", { sentToProvider: false, reason: modelListFailureReason(error) }); }
      return models.map(model => ({
        id: model.id,
        name: model.name ?? model.id,
        provider: model.provider ?? model.id.split("/")[0],
        ...(model.inputCostPerToken !== undefined ? { inputCostPerToken: model.inputCostPerToken } : {}),
        ...(model.outputCostPerToken !== undefined ? { outputCostPerToken: model.outputCostPerToken } : {}),
      }));
    },
    async complete(request: AiCompletionRequest): Promise<AiCompletion> {
      if (!isOpenRouterModelId(request.model)) throw new AiProviderError("models_unavailable", { sentToProvider: false });
      let response: Response;
      try {
        response = await fetcher(OPENROUTER_CHAT_URL, {
          method: "POST", redirect: "error", signal: AbortSignal.timeout(request.timeoutMs ?? 25000),
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model: request.model, temperature: request.temperature, max_tokens: request.maxOutputTokens,
            messages: [{ role: "system", content: request.system }, { role: "user", content: request.user }],
            response_format: { type: "json_schema", json_schema: { name: request.schemaName, strict: true, schema: request.schema } },
            provider: { require_parameters: true, data_collection: "deny", zdr: true, allow_fallbacks: false },
          }),
        });
      } catch (error) {
        throw new AiProviderError(fetchFailureCode(error));
      }
      if (!response.ok) {
        if (response.status === 403) throw new AiProviderError(isKeyLimit(await readProviderErrorBody(response)) ? "provider_spend_limit" : "provider_unavailable");
        void response.body?.cancel().catch(() => undefined);
        throw new AiProviderError(response.status === 402 ? "provider_spend_limit" : "provider_unavailable");
      }
      let data: unknown;
      try { data = await readBoundedProviderJson(response, 65536, 5000); }
      catch (error) { throw new AiProviderError(bodyFailureCode(error)); }
      const root = isRecord(data) ? data : {};
      const usage = isRecord(root.usage) ? root.usage : {};
      // Usage is read before the content is judged, so a rejected answer is still recorded with what it cost.
      const reportedTokens = { input: tokenCount(usage.prompt_tokens), output: tokenCount(usage.completion_tokens) };
      const choices = root.choices as { [index: number]: unknown } | null | undefined;
      const first = choices === null || choices === undefined ? undefined : choices[0];
      const message = isRecord(first) && isRecord(first.message) ? first.message : null;
      // S4 (decided): an answer cut at the output cap is never parsed; it was sent and billed, so the budget settles it.
      if (isRecord(first) && first.finish_reason === "length") {
        throw new AiProviderError("provider_truncated", { usage: usageFrom(reportedTokens), reportedTokens });
      }
      if (root.model !== request.model || typeof message?.content !== "string") {
        throw new AiProviderError("invalid_model_output", { usage: usageFrom(reportedTokens), reportedTokens });
      }
      return { provider: "openrouter", model: request.model, text: message.content, usage: usageFrom(reportedTokens), reportedTokens, stopReason: "end", providerRequestId: null };
    },
  };
}
