// S4 (plans/active/2026-12-05-ai-provider-gateway.md): which provider and model a learner request may use, and the facts
// the budget RPCs need about it. Pure helpers: no network, no database, no key ever returned (only a fingerprint).
// The Owner's priority order decides which gateway is CHOSEN; there is no automatic switch to the next provider after a
// provider error (Owner question 8 unanswered, default kept: error -> rule-based answer).
import { AI_PROVIDER_DESCRIPTORS, AI_PROVIDER_IDS, isAiProviderId } from "./aiProviders/registry.ts";
import type { AiAcknowledgementKind, AiProviderId } from "./aiProviders/types.ts";

/**
 * Version id of the acknowledgement text the Owner confirms, per provider. One id per provider covers every kind that
 * provider needs (the reserve RPC takes one version). The texts are drafted with the S6 screen (design canvas, Owner
 * approval); until then these ids name the plan section 6 wording. Changing an id voids every acknowledgement of that
 * provider, by design: the Owner must confirm the new text.
 */
export const AI_ACK_TEXT_VERSIONS: Readonly<Record<AiProviderId, string>> = {
  openrouter: "openrouter-ack-plan-2026-12-05",
  anthropic: "anthropic-ack-plan-2026-12-05",
  gemini: "gemini-ack-plan-2026-12-05",
};

/** Acknowledgement kinds as the database stores them. */
export type AiAckKindDb = "privacy" | "paid_project";

export function ackKindForDb(kind: AiAcknowledgementKind): AiAckKindDb {
  return kind === "paid_tier_no_logs" ? "paid_project" : "privacy";
}

export function ackKindFromDb(kind: unknown): AiAcknowledgementKind | null {
  return kind === "privacy" ? "privacy" : kind === "paid_project" ? "paid_tier_no_logs" : null;
}

export function requiredAckKinds(provider: AiProviderId): AiAckKindDb[] {
  return AI_PROVIDER_DESCRIPTORS[provider].requiredAcknowledgements.map(ackKindForDb);
}

type Env = (name: string) => string | undefined;

/** The provider's key from its Edge secret, or null when the secret is unset or blank. Never logged or returned. */
export function providerKey(env: Env, provider: AiProviderId): string | null {
  const value = env(AI_PROVIDER_DESCRIPTORS[provider].apiKeyEnv);
  return typeof value === "string" && value.trim() ? value : null;
}

/** Any configured provider key, for the spend gate (staging, flags and at least one key). */
export function anyProviderKey(env: Env): string | undefined {
  for (const id of AI_PROVIDER_IDS) {
    const key = providerKey(env, id);
    if (key) return key;
  }
  return undefined;
}

export type AiPriorityOrder = { providers: AiProviderId[]; models: Array<{ provider: AiProviderId; model_id: string }> };

/** The order nobody has set yet: OpenRouter only, no listed models (the configured model is used, as before S4). */
export const DEFAULT_PRIORITY_ORDER: AiPriorityOrder = { providers: ["openrouter"], models: [] };

/**
 * Strictly parse what mcy_ai_get_priority_order returns. Absent data or an empty provider list is the default order;
 * anything malformed is null so the caller fails closed.
 */
export function parsePriorityOrder(data: unknown): AiPriorityOrder | null {
  if (data === null || data === undefined) return DEFAULT_PRIORITY_ORDER;
  if (typeof data !== "object" || Array.isArray(data)) return null;
  const record = data as Record<string, unknown>;
  const providers = record.providers ?? [];
  const models = record.models ?? [];
  if (!Array.isArray(providers) || providers.length > AI_PROVIDER_IDS.length || !providers.every(isAiProviderId)
    || new Set(providers).size !== providers.length) return null;
  if (!Array.isArray(models) || models.length > 30) return null;
  const parsed: AiPriorityOrder["models"] = [];
  for (const entry of models) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
    const { provider, model_id } = entry as Record<string, unknown>;
    if (!isAiProviderId(provider) || typeof model_id !== "string") return null;
    parsed.push({ provider, model_id });
  }
  if (!providers.length) return { providers: DEFAULT_PRIORITY_ORDER.providers, models: parsed };
  return { providers: providers as AiProviderId[], models: parsed };
}

export type AiCandidate = { provider: AiProviderId; model: string };

/**
 * One candidate per provider, in the Owner's order: providers whose key secret is set, each with its first model whose
 * id is valid for that provider (the Owner's listed models first, then the configured model if it belongs to that
 * provider). The configured pair is always allowed by the reserve RPC, so when its provider is not in the order it is
 * added last. Acknowledgements are checked by the caller through the reserve RPC (no learner-side RPC reads them).
 */
export function providerCandidates(input: {
  order: AiPriorityOrder;
  configProvider: AiProviderId;
  configModel: string;
  hasKey(provider: AiProviderId): boolean;
  isModelId(provider: AiProviderId, value: unknown): boolean;
}): AiCandidate[] {
  const providers = [...input.order.providers];
  if (!providers.includes(input.configProvider)) providers.push(input.configProvider);
  const candidates: AiCandidate[] = [];
  for (const provider of providers) {
    if (!input.hasKey(provider)) continue;
    const models = input.order.models.filter(m => m.provider === provider).map(m => m.model_id);
    if (provider === input.configProvider && !models.includes(input.configModel)) models.push(input.configModel);
    const model = models.find(m => input.isModelId(provider, m));
    if (model) candidates.push({ provider, model });
  }
  return candidates;
}

/** UTF-8 byte length (the reserve RPC's upper bound for tokens). */
export function utf8Bytes(text: string): number {
  return new TextEncoder().encode(text).length;
}

/** A token count the settle RPC accepts (0..1 000 000), else null (the budget then keeps the worst case). */
export function settleTokens(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 1000000 ? value : null;
}

/** A token count the usage RPC accepts (0..100 000), else null. */
export function usageTokens(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100000 ? value : null;
}
