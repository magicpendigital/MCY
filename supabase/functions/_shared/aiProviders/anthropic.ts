// Anthropic Messages API adapter (slice S2, plan section 6). Raw fetch, no SDK, so the Edge bundle stays small and every
// header, timeout and byte limit is visible here. Real calls: CHƯA CHẠY (fixture tests only).
//
// Rules this file keeps:
// - `anthropic-version` is pinned; the key goes in `x-api-key`, never in a URL, error, log or response.
// - An organization-scoped key must name its workspace in `anthropic-workspace-id` on every request, or the API answers
//   400 invalid_request_error (Anthropic docs, API keys > "Select a workspace", read 7/12). The id comes from the optional
//   Edge secret ANTHROPIC_WORKSPACE_ID, is sent only when it has the documented shape, and is never echoed or logged.
// - No `temperature`, `top_p` or `top_k` (400 on every model at this version), no assistant prefill.
// - Thinking disabled and effort low, so a 64-512 token budget is not spent before any text appears.
// - Text is taken from blocks of `type:"text"`, never from the first block.
// - `refusal` (HTTP 200) is an error that may still be billed: the usage is kept on the error.
// - Both 429 kinds and the monthly-cap 400 are told apart; nothing is retried.
// - A refused model list (4xx except 401/429) is classified from a bounded error body into a closed reason (9/12); only
//   that reason, the numeric status and a closed error type leave this file, never the provider's message.
// - String lengths are not enforced by the provider: the caller's server checks (360 / 2 000 characters) stay.
import { isRecord, readBoundedProviderJson, readProviderErrorBody } from "./boundedJson.ts";
import {
  AiProviderError, ModelListShapeError, bodyFailureCode, fetchFailureCode, isAiProviderError, modelListFailureReason, modelListStatusReason,
  providerErrorType, tokenCount, usageFrom,
} from "./errors.ts";
import type { AiModelListDetail, AiModelListReason, AiProviderErrorCode } from "./errors.ts";
import type { AiCompletion, AiCompletionRequest, AiFetch, AiModelInfo, AiProvider, AiProviderDescriptor, AiReportedTokens } from "./types.ts";

export const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";
export const ANTHROPIC_MODELS_URL = "https://api.anthropic.com/v1/models";
/** Pinned API version (plan section 6, [A6]). Changing it is a reviewed change, never automatic. */
export const ANTHROPIC_VERSION = "2026-10-21";

const MODEL_LIST_PAGES = 10;
const MODEL_LIST_BYTES = 4 * 1024 * 1024;
const RESPONSE_BYTES = 65536;
const USAGE_LIMIT_MESSAGES = [
  "You have reached your specified API usage limits",
  "You have reached your specified workspace API usage limits",
];

export const ANTHROPIC_DESCRIPTOR: AiProviderDescriptor = {
  id: "anthropic",
  apiKeyEnv: "ANTHROPIC_API_KEY",
  workspaceIdEnv: "ANTHROPIC_WORKSPACE_ID",
  priceSource: "owner_table",
  requiredAcknowledgements: ["privacy"],
  acceptsTemperature: false,
};

export function isAnthropicModelId(value: unknown): value is string {
  return typeof value === "string" && /^claude-[a-z0-9-]{1,100}$/.test(value);
}

function isRequestId(value: unknown): value is string {
  return typeof value === "string" && /^req_[A-Za-z0-9]{1,100}$/.test(value);
}

/** Shape of a Console workspace id (`wrkspc_` + letters/digits). Anything else is never sent. */
const WORKSPACE_ID_PATTERN = /^wrkspc_[A-Za-z0-9]{10,64}$/;

/** The workspace id, trimmed, when it has the documented shape; otherwise null (treated as not configured). */
export function anthropicWorkspaceId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = value.trim();
  return WORKSPACE_ID_PATTERN.test(id) ? id : null;
}

function headers(apiKey: string, workspaceId: string | null): Record<string, string> {
  const sent: Record<string, string> = { "x-api-key": apiKey, "anthropic-version": ANTHROPIC_VERSION, "content-type": "application/json" };
  if (workspaceId) sent["anthropic-workspace-id"] = workspaceId;
  return sent;
}

function requestIdFrom(response: Response, body?: unknown): string | null {
  if (isRecord(body) && isRequestId(body.request_id)) return body.request_id;
  const header = response.headers.get("request-id");
  return isRequestId(header) ? header : null;
}

/** `{supported: true}` at a leaf of the capability tree; anything else (missing, malformed) counts as unsupported. */
function supported(root: unknown, ...path: string[]): boolean {
  let node: unknown = root;
  for (const key of path) {
    if (!isRecord(node)) return false;
    node = node[key];
  }
  return isRecord(node) && node.supported === true;
}

/** The gateway can only call a model that is active, returns structured JSON, and lets thinking be off at effort low. */
function usableModel(item: Record<string, unknown>): boolean {
  if (item.lifecycle !== undefined && item.lifecycle !== "active") return false;
  const capabilities = item.capabilities;
  return supported(capabilities, "structured_outputs")
    && supported(capabilities, "thinking", "types", "disabled")
    && supported(capabilities, "effort", "low");
}

/**
 * Billable input = input_tokens + cache_creation_input_tokens + cache_read_input_tokens; output_tokens already
 * includes thinking [A19]. A missing cache field counts as 0; a malformed one makes the input count unknown.
 */
function reportedTokensFrom(usage: unknown): AiReportedTokens {
  const record = isRecord(usage) ? usage : {};
  const parts = [record.input_tokens, record.cache_creation_input_tokens ?? 0, record.cache_read_input_tokens ?? 0].map(tokenCount);
  const input = parts.some(part => part === null) ? null : tokenCount((parts as number[]).reduce((sum, part) => sum + part, 0));
  return { input, output: tokenCount(record.output_tokens) };
}

function errorStatusCode(status: number, body: unknown): AiProviderErrorCode {
  const error = isRecord(body) && isRecord(body.error) ? body.error : null;
  if (status === 429) {
    const details = error && isRecord(error.details) ? error.details : null;
    return details?.error_code === "enforced_spend_limit_reached" ? "provider_spend_limit" : "provider_unavailable";
  }
  if (status === 400) {
    const message = typeof error?.message === "string" ? error.message : "";
    return USAGE_LIMIT_MESSAGES.some(prefix => message.startsWith(prefix)) ? "provider_spend_limit" : "provider_unavailable";
  }
  // 402 billing_error: prepaid credit exhausted (behaviour CHƯA XÁC MINH, treated as the spend limit, not retried).
  if (status === 402) return "provider_spend_limit";
  return "provider_unavailable";
}

// Documented model-list refusals (Anthropic docs, API keys > "Select a workspace", read 9/12). Matched case-sensitively on
// the first 200 characters of `error.message`; the message itself is dropped right after and never leaves this function.
const WORKSPACE_REQUIRED_PREFIX = "This API key is not scoped to a workspace";
const WORKSPACE_HEADER_INVALID_PREFIX = "anthropic-workspace-id header must be a valid workspace ID";
const WORKSPACE_NOT_FOUND_PATTERN = /^Workspace \S{1,120} not found/;
const MESSAGE_SCAN_CHARS = 200;

/**
 * Why a 4xx model-list answer (other than 401 and 429) was refused, from the status, the error `type` and the fixed
 * prefixes above. Returns only closed values: a reason, plus for the generic request_rejected the numeric status and the
 * closed type so the Owner can report it.
 */
export function anthropicModelListRejection(status: number, body: unknown): { reason: AiModelListReason; reasonDetail: AiModelListDetail | null } {
  const error = isRecord(body) && isRecord(body.error) ? body.error : null;
  const type = providerErrorType(error?.type);
  const message = typeof error?.message === "string" ? error.message.slice(0, MESSAGE_SCAN_CHARS) : "";
  if (status === 400 && message.startsWith(WORKSPACE_REQUIRED_PREFIX)) return { reason: "workspace_required", reasonDetail: null };
  if (status === 400 && message.startsWith(WORKSPACE_HEADER_INVALID_PREFIX)) return { reason: "workspace_header_invalid", reasonDetail: null };
  if (status === 404 && WORKSPACE_NOT_FOUND_PATTERN.test(message)) return { reason: "workspace_not_found", reasonDetail: null };
  if (status === 403 && type === "permission_error") return { reason: "permission_denied", reasonDetail: null };
  // A 403 that is not a permission_error keeps the earlier status-only answer (key_rejected).
  if (status === 403) return { reason: modelListStatusReason(status), reasonDetail: null };
  return { reason: "request_rejected", reasonDetail: { httpStatus: status, providerErrorType: type } };
}

/** The echoed model is the requested id, or the requested alias resolved to its dated snapshot (`-YYYYMMDD`). */
function sameModel(echoed: unknown, requested: string): boolean {
  return echoed === requested || (typeof echoed === "string" && echoed.startsWith(`${requested}-`) && /^-\d{8}$/.test(echoed.slice(requested.length)));
}

export type AnthropicProviderOptions = {
  apiKey: string;
  fetcher?: AiFetch;
  /** Optional workspace for an organization-scoped key; re-validated here, an invalid value is not sent. */
  workspaceId?: string | null;
};

export function createAnthropicProvider(options: AnthropicProviderOptions): AiProvider {
  const fetcher: AiFetch = options.fetcher ?? ((input, init) => fetch(input, init));
  // A secret pasted with a trailing newline or space is sent without it (6/12). Never logged.
  const apiKey = options.apiKey.trim();
  const workspaceId = anthropicWorkspaceId(options.workspaceId);

  async function listModels(): Promise<AiModelInfo[]> {
    if (!apiKey) throw new AiProviderError("models_unavailable", { sentToProvider: false, reason: "key_missing" });
    try {
      const signal = AbortSignal.timeout(8000);
      const models: AiModelInfo[] = [];
      const seen = new Set<string>();
      let afterId: string | null = null;
      for (let page = 0; page < MODEL_LIST_PAGES; page += 1) {
        // No `lifecycle` parameter (9/12): the docs type it as an array but never say how to encode it, and staging answered
        // HTTP 400 invalid_request_error (suspected cause, not yet confirmed). The default list is active + deprecated; usableModel drops the rest.
        const url = `${ANTHROPIC_MODELS_URL}?limit=1000${afterId ? `&after_id=${encodeURIComponent(afterId)}` : ""}`;
        const response = await fetcher(url, { method: "GET", redirect: "error", signal, headers: headers(apiKey, workspaceId) });
        if (!response.ok) {
          const status = response.status;
          // 4xx other than 401 (key) and 429 (rate): read a small bounded body only to classify it (never throws, never
          // passed on). Everything else keeps the status-only reason and its body is dropped unread.
          if (status >= 400 && status <= 499 && status !== 401 && status !== 429) {
            const rejection = anthropicModelListRejection(status, await readProviderErrorBody(response));
            throw new AiProviderError("models_unavailable", { sentToProvider: false, ...rejection });
          }
          void response.body?.cancel().catch(() => undefined);
          throw new AiProviderError("models_unavailable", { sentToProvider: false, reason: modelListStatusReason(status) });
        }
        const body = await readBoundedProviderJson(response, MODEL_LIST_BYTES);
        if (!isRecord(body) || !Array.isArray(body.data)) throw new ModelListShapeError();
        for (const item of body.data) {
          if (!isRecord(item) || !isAnthropicModelId(item.id) || seen.has(item.id) || !usableModel(item)) continue;
          seen.add(item.id);
          const name = typeof item.display_name === "string" && item.display_name.trim() ? item.display_name.slice(0, 200) : item.id;
          models.push({ id: item.id, name, provider: "anthropic" });
        }
        if (body.has_more !== true) return models;
        // The cursor is only ever a model id; anything else ends the listing as unavailable rather than being sent on.
        if (!isAnthropicModelId(body.last_id)) throw new ModelListShapeError();
        afterId = body.last_id;
      }
      throw new ModelListShapeError();
    } catch (error) {
      // Our own models_unavailable (with its reason and any closed detail) goes out as it is.
      if (isAiProviderError(error) && error.reason) throw error;
      throw new AiProviderError("models_unavailable", { sentToProvider: false, reason: modelListFailureReason(error) });
    }
  }

  async function complete(request: AiCompletionRequest): Promise<AiCompletion> {
    if (!isAnthropicModelId(request.model)) throw new AiProviderError("models_unavailable", { sentToProvider: false });
    let response: Response;
    try {
      response = await fetcher(ANTHROPIC_MESSAGES_URL, {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(request.timeoutMs ?? 25000),
        headers: headers(apiKey, workspaceId),
        // Never temperature/top_p/top_k, never a prefilled assistant turn: the last message is the user's.
        body: JSON.stringify({
          model: request.model,
          max_tokens: request.maxOutputTokens,
          system: request.system,
          messages: [{ role: "user", content: request.user }],
          output_config: { format: { type: "json_schema", schema: request.schema }, effort: "low" },
          thinking: { type: "disabled" },
        }),
      });
    } catch (error) {
      throw new AiProviderError(fetchFailureCode(error));
    }
    if (!response.ok) {
      const needsBody = response.status === 400 || response.status === 429;
      const body = needsBody ? await readProviderErrorBody(response) : null;
      if (!needsBody) void response.body?.cancel().catch(() => undefined);
      throw new AiProviderError(errorStatusCode(response.status, body), { providerRequestId: requestIdFrom(response, body) });
    }
    const providerRequestId = requestIdFrom(response);
    let data: unknown;
    try { data = await readBoundedProviderJson(response, RESPONSE_BYTES, 5000); }
    catch (error) { throw new AiProviderError(bodyFailureCode(error), { providerRequestId }); }
    const root = isRecord(data) ? data : {};
    // Usage is read before anything is judged, so a refused, cut or rejected answer is still recorded with its cost.
    const reportedTokens = reportedTokensFrom(root.usage);
    const details = { usage: usageFrom(reportedTokens), reportedTokens, providerRequestId };
    if (!sameModel(root.model, request.model)) throw new AiProviderError("invalid_model_output", details);
    switch (root.stop_reason) {
      case "end_turn": break;
      case "refusal": throw new AiProviderError("provider_refused", details);
      case "max_tokens": throw new AiProviderError("provider_truncated", details);
      // pause_turn, model_context_window_exceeded, stop_sequence, tool_use and unknown values are never an answer.
      default: throw new AiProviderError("invalid_model_output", details);
    }
    const blocks = Array.isArray(root.content) ? root.content : [];
    const texts = blocks.filter(block => isRecord(block) && block.type === "text").map(block => (block as Record<string, unknown>).text);
    if (texts.length === 0 || texts.some(text => typeof text !== "string")) throw new AiProviderError("invalid_model_output", details);
    return { provider: "anthropic", model: request.model, text: (texts as string[]).join(""), usage: details.usage, reportedTokens, stopReason: "end", providerRequestId };
  }

  return { descriptor: ANTHROPIC_DESCRIPTOR, isModelId: isAnthropicModelId, listModels, complete };
}
