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

  constructor(code: AiProviderErrorCode, details: { sentToProvider?: boolean; usage?: AiUsage | null; reportedTokens?: AiReportedTokens; providerRequestId?: string | null } = {}) {
    super(code);
    this.name = "AiProviderError";
    this.code = code;
    this.sentToProvider = details.sentToProvider ?? true;
    this.usage = details.usage ?? null;
    this.reportedTokens = details.reportedTokens ?? NO_TOKENS;
    this.providerRequestId = details.providerRequestId ?? null;
  }

  toJSON() {
    return { name: this.name, code: this.code };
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
