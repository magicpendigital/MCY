import type { AiReportedTokens, AiUsage } from "./types.ts";

/**
 * Stable codes (plan section 6). The adapter never retries. What happens next is decided by the caller's failover rules
 * (aiFailover.ts, Owner 5/12): try the next model, the next provider, or stop and give the learner the rule-based answer.
 */
export type AiProviderErrorCode =
  | "models_unavailable"
  | "provider_unavailable"
  | "provider_timeout"
  | "provider_response_too_large"
  | "provider_refused"
  | "provider_blocked"
  | "provider_truncated"
  | "provider_spend_limit"
  | "invalid_model_output";

/**
 * Why a provider's model list could not be read (Owner diagnostics, 6/12). A closed set derived only from the HTTP status,
 * the fetch failure's error name or our own parse: never provider text, headers or request ids.
 * key_rejected 401/403 · request_rejected 400/404 (other 4xx) · rate_limited 429 · provider_error 5xx · timeout ·
 * network (DNS/TLS/refused redirect) · bad_response (too large, not JSON, wrong shape) · no_usable_models (read, but no
 * model passes this gateway's filter) · key_missing (no usable key text, nothing sent).
 * Anthropic only (9/12), classified from the error body's `type` and a fixed list of documented message prefixes, never
 * by passing any of its text on: workspace_required (400, key scoped to the organization, no workspace named) ·
 * workspace_header_invalid (400, the workspace header is not a valid id) · workspace_not_found (404, the workspace is not
 * reachable with this key) · permission_denied (403 permission_error).
 */
export type AiModelListReason =
  | "key_rejected" | "request_rejected" | "rate_limited" | "provider_error" | "timeout" | "network" | "bad_response"
  | "no_usable_models" | "key_missing"
  | "workspace_required" | "workspace_header_invalid" | "workspace_not_found" | "permission_denied";

export const AI_MODEL_LIST_REASONS: readonly AiModelListReason[] = [
  "key_rejected", "request_rejected", "rate_limited", "provider_error", "timeout", "network", "bad_response", "no_usable_models", "key_missing",
  "workspace_required", "workspace_header_invalid", "workspace_not_found", "permission_denied",
];

export function isAiModelListReason(value: unknown): value is AiModelListReason {
  return typeof value === "string" && (AI_MODEL_LIST_REASONS as readonly string[]).includes(value);
}

/**
 * The provider's error `type` as a closed value: one of the types Anthropic documents, otherwise "other" (also for a
 * missing, non-string or unreadable type). Only this value, never the provider's string, is passed on.
 */
export const AI_PROVIDER_ERROR_TYPES = [
  "invalid_request_error", "not_found_error", "permission_error", "authentication_error", "rate_limit_error", "api_error",
  "billing_error", "overloaded_error", "other",
] as const;
export type AiProviderErrorType = typeof AI_PROVIDER_ERROR_TYPES[number];

export function providerErrorType(value: unknown): AiProviderErrorType {
  return typeof value === "string" && value !== "other" && (AI_PROVIDER_ERROR_TYPES as readonly string[]).includes(value)
    ? value as AiProviderErrorType : "other";
}

/**
 * What a generic `request_rejected` may carry so the Owner can report it: the numeric HTTP status (400-499) and the closed
 * error type. Nothing else from the answer.
 */
export type AiModelListDetail = { httpStatus: number; providerErrorType: AiProviderErrorType };

/** The detail when both fields are valid, otherwise null (a partial or odd detail is dropped, never repaired). */
export function modelListDetail(value: unknown): AiModelListDetail | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { httpStatus, providerErrorType: type } = value as Record<string, unknown>;
  if (!Number.isInteger(httpStatus) || (httpStatus as number) < 400 || (httpStatus as number) > 499) return null;
  if (typeof type !== "string" || !(AI_PROVIDER_ERROR_TYPES as readonly string[]).includes(type)) return null;
  return { httpStatus: httpStatus as number, providerErrorType: type as AiProviderErrorType };
}

/** The reason for a non-2xx model-list answer, from its status only. */
export function modelListStatusReason(status: number): AiModelListReason {
  if (status === 401 || status === 403) return "key_rejected";
  if (status === 429) return "rate_limited";
  if (status >= 500) return "provider_error";
  return "request_rejected";
}

/** The reason for a thrown fetch or body-read failure, from its name or our own stable message only. */
export function modelListFailureReason(error: unknown): AiModelListReason {
  const carried = error && typeof error === "object" && "reason" in error ? (error as { reason?: unknown }).reason : undefined;
  if (isAiModelListReason(carried)) return carried;
  const name = error && typeof error === "object" && "name" in error ? (error as { name?: unknown }).name : undefined;
  if (name === "TimeoutError" || name === "AbortError") return "timeout";
  const message = error instanceof Error ? error.message : "";
  if (message === "provider_response_timeout") return "timeout";
  if (error instanceof ModelListShapeError || message === "provider_response_too_large" || message === "empty_provider_response" || error instanceof SyntaxError) return "bad_response";
  return "network";
}

/** A plain `Error("models_unavailable")` (the shape older callers match) that also carries the safe reason. */
export function modelListError(reason: AiModelListReason): Error & { reason: AiModelListReason } {
  return Object.assign(new Error("models_unavailable"), { reason });
}

/** Our own "the list answer has the wrong shape" marker (never carries provider text). */
export class ModelListShapeError extends Error {
  constructor() { super("models_unavailable"); this.name = "ModelListShapeError"; }
}

const NO_TOKENS: AiReportedTokens = { input: null, output: null };

/**
 * Error raised by an adapter. The message is the stable code only: no provider text, status line, URL, header or key
 * is ever attached, so the error is safe to map to a response or an audit row. `sentToProvider` tells the budget
 * (S4) whether the request may have been billed; `usage` carries what the provider reported, if anything.
 */
export class AiProviderError extends Error {
  readonly code: AiProviderErrorCode;
  readonly sentToProvider: boolean;
  readonly usage: AiUsage | null;
  readonly reportedTokens: AiReportedTokens;
  readonly providerRequestId: string | null;
  /** Only on models_unavailable from listModels(): why the list could not be read (closed set, safe to return to the Owner). */
  readonly reason: AiModelListReason | null;
  /** Only with reason request_rejected: the numeric status and closed error type (Anthropic, 9/12); otherwise null. */
  readonly reasonDetail: AiModelListDetail | null;

  constructor(code: AiProviderErrorCode, details: { sentToProvider?: boolean; usage?: AiUsage | null; reportedTokens?: AiReportedTokens; providerRequestId?: string | null; reason?: AiModelListReason | null; reasonDetail?: AiModelListDetail | null } = {}) {
    super(code);
    this.name = "AiProviderError";
    this.code = code;
    this.sentToProvider = details.sentToProvider ?? true;
    this.usage = details.usage ?? null;
    this.reportedTokens = details.reportedTokens ?? NO_TOKENS;
    this.providerRequestId = details.providerRequestId ?? null;
    this.reason = isAiModelListReason(details.reason) ? details.reason : null;
    this.reasonDetail = this.reason === "request_rejected" ? modelListDetail(details.reasonDetail) : null;
  }

  toJSON() {
    if (!this.reason) return { name: this.name, code: this.code };
    return this.reasonDetail
      ? { name: this.name, code: this.code, reason: this.reason, ...this.reasonDetail }
      : { name: this.name, code: this.code, reason: this.reason };
  }
}

export function isAiProviderError(value: unknown): value is AiProviderError {
  return value instanceof AiProviderError;
}

/** Map a thrown fetch failure (timeout, abort, refused redirect, DNS/TLS) to a stable code without reading its text. */
export function fetchFailureCode(error: unknown): AiProviderErrorCode {
  const name = error && typeof error === "object" && "name" in error ? (error as { name?: unknown }).name : undefined;
  return name === "TimeoutError" || name === "AbortError" ? "provider_timeout" : "provider_unavailable";
}

/** Map a bounded-body read failure to a stable code. */
export function bodyFailureCode(error: unknown): AiProviderErrorCode {
  const message = error instanceof Error ? error.message : "";
  if (message === "provider_response_too_large") return "provider_response_too_large";
  if (message === "provider_response_timeout") return "provider_timeout";
  return "invalid_model_output";
}

/** A token count the gateway accepts (non-negative integer, bounded); anything else is treated as missing. */
export function tokenCount(value: unknown): number | null {
  return Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 100000 ? Number(value) : null;
}

export function usageFrom(tokens: AiReportedTokens): AiUsage | null {
  return tokens.input === null || tokens.output === null ? null : { inputTokens: tokens.input, outputTokens: tokens.output };
}
