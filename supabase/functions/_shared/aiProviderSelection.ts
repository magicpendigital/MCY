// S4 (plans/active/2026-12-05-ai-provider-gateway.md): which provider and model a learner request may use, and the facts
// the budget RPCs need about it. Pure helpers: no network, no database, no key ever returned (only a fingerprint).
// The Owner's priority order is the order a learner turn tries gateways in, and inside each gateway the Owner's models in
// order (Owner 5/12 follow-up, automatic failover). Where to go after a failed attempt is decided by aiFailover.ts.
import { anthropicWorkspaceId } from "./aiProviders/anthropic.ts";
import { AI_PROVIDER_DESCRIPTORS, AI_PROVIDER_IDS, isAiProviderId } from "./aiProviders/registry.ts";
import type { AiAcknowledgementKind, AiProviderId } from "./aiProviders/types.ts";

/**
 * Version id of the acknowledgement text the Owner confirms, per provider. One id per provider covers every kind that
 * provider needs for a paid run (the reserve RPC takes one version; Gemini's free-tier test has its own id below). The texts are drafted with the S6 screen (design canvas, Owner
 * approval); until then these ids name the plan section 6 wording. Changing an id voids every acknowledgement of that
 * provider, by design: the Owner must confirm the new text.
 */
export const AI_ACK_TEXT_VERSIONS: Readonly<Record<AiProviderId, string>> = {
  openrouter: "openrouter-ack-plan-2026-12-05",
  anthropic: "anthropic-ack-plan-2026-12-05",
  gemini: "gemini-ack-plan-2026-12-05",
};

/**
 * Gemini test mode (Owner 5/12): the Owner may run the pilot on Gemini's FREE tier, where Google may use prompts to improve
 * its products and people may read them. That is a separate, explicit acknowledgement with its own text (never a loosening
 * of the paid-project one), so it has its own version id. Temporary id naming the plan wording until the S6 screen text is
 * approved; changing it voids every free-tier acknowledgement.
 */
export const AI_FREE_TIER_ACK_TEXT_VERSION = "gemini-free-tier-test-plan-2026-12-05";

/** Acknowledgement kinds as the database stores them. */
export type AiAckKindDb = "privacy" | "paid_project" | "free_tier_test";
/** Kinds the Owner may record: the providers' required ones plus Gemini's separate free-tier test opt-in. */
export type AiOwnerAckKind = AiAcknowledgementKind | "free_tier_test";

export function ackKindForDb(kind: AiOwnerAckKind): AiAckKindDb {
  return kind === "paid_tier_no_logs" ? "paid_project" : kind === "free_tier_test" ? "free_tier_test" : "privacy";
}

export function ackKindFromDb(kind: unknown): AiOwnerAckKind | null {
  return kind === "privacy" ? "privacy" : kind === "paid_project" ? "paid_tier_no_logs" : kind === "free_tier_test" ? "free_tier_test" : null;
}

/** What a paid run needs. Gemini's free-tier test is an alternative to paid_project, never part of this list. */
export function requiredAckKinds(provider: AiProviderId): AiAckKindDb[] {
  return AI_PROVIDER_DESCRIPTORS[provider].requiredAcknowledgements.map(ackKindForDb);
}

/** The kinds the Owner may record for a provider: the required ones, plus free_tier_test for Gemini only. */
export function ownerAckKinds(provider: AiProviderId): AiOwnerAckKind[] {
  const kinds: AiOwnerAckKind[] = [...AI_PROVIDER_DESCRIPTORS[provider].requiredAcknowledgements];
  if (provider === "gemini") kinds.push("free_tier_test");
  return kinds;
}

/** The text version the Owner must have confirmed for this kind. */
export function ackTextVersionFor(provider: AiProviderId, kind: AiOwnerAckKind): string {
  return kind === "free_tier_test" ? AI_FREE_TIER_ACK_TEXT_VERSION : AI_ACK_TEXT_VERSIONS[provider];
}

/** The free-tier text version the reserve RPC may accept for this provider (Gemini only; null elsewhere). */
export function freeTierAckVersionFor(provider: AiProviderId): string | null {
  return provider === "gemini" ? AI_FREE_TIER_ACK_TEXT_VERSION : null;
}

/**
 * Gemini test mode lasts 30 days from the Owner's acknowledgement (Owner 4/12). The database owns the rule (a constant in
 * migration 20261205111355, private.mcy_ai_free_tier_test_expires_at, checked by the reserve RPC before any provider call);
 * this copy only pre-filters what the Owner screen shows. Keep both at 30. Recording the acknowledgement again restarts it.
 */
export const AI_FREE_TIER_TEST_DAYS = 30;
const FREE_TIER_TEST_MS = AI_FREE_TIER_TEST_DAYS * 24 * 60 * 60 * 1000;

/** How a provider may run for its current key: paid, Gemini free-tier test, or not at all. Mirrors the reserve RPC. */
export type AiProviderMode = "paid" | "free_test" | "none";

type AckRow = Record<string, unknown>;
const asRow = (ack: unknown): AckRow | null => ack && typeof ack === "object" && !Array.isArray(ack) ? ack as AckRow : null;
const parseTime = (value: unknown): number | null => {
  if (typeof value !== "string") return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
};

/** The status row of this kind for this key and this kind's current text (expiry not checked here), or null. */
function matchingAck(provider: AiProviderId, kind: AiOwnerAckKind, acknowledgements: readonly unknown[], fingerprint: string | null): AckRow | null {
  if (!fingerprint) return null;
  for (const ack of acknowledgements) {
    const row = asRow(ack);
    if (row && row.provider === provider && row.ack_kind === ackKindForDb(kind) && row.text_version === ackTextVersionFor(provider, kind)
      && row.key_fingerprint === fingerprint) return row;
  }
  return null;
}

/** Gemini's free-tier test window for the current key: when it ends (ISO) and whether it has ended. */
export type AiFreeTierWindow = { expiresAt: string | null; expired: boolean };

/**
 * The free-tier test window from the status row. No current-key row: { expiresAt: null, expired: false } (nothing to
 * expire). With a row it has ended unless ALL hold (fail closed): the database says expired false, its expires_at is later
 * than now, and acknowledged_at + 30 days is later than now (Edge's own rule, only as a pre-filter; the reserve RPC decides).
 */
export function freeTierTestWindow(acknowledgements: readonly unknown[], fingerprint: string | null, now: number = Date.now()): AiFreeTierWindow {
  const row = matchingAck("gemini", "free_tier_test", acknowledgements, fingerprint);
  if (!row) return { expiresAt: null, expired: false };
  const dbExpiry = parseTime(row.expires_at);
  const acknowledgedAt = parseTime(row.acknowledged_at);
  const edgeExpiry = acknowledgedAt === null ? null : acknowledgedAt + FREE_TIER_TEST_MS;
  // The Owner screen never shows a later end than the one enforced: the earlier of the two when both parse.
  const shown = dbExpiry !== null && edgeExpiry !== null ? Math.min(dbExpiry, edgeExpiry) : dbExpiry ?? edgeExpiry;
  const expired = row.expired !== false || dbExpiry === null || dbExpiry <= now || edgeExpiry === null || edgeExpiry <= now;
  return { expiresAt: shown === null ? null : new Date(shown).toISOString(), expired };
}

/**
 * Whether one kind is in force for this key: this kind's current text and, for free_tier_test, its 30 days not over.
 */
export function ackCurrent(provider: AiProviderId, kind: AiOwnerAckKind, acknowledgements: readonly unknown[], fingerprint: string | null,
  now: number = Date.now()): boolean {
  if (!matchingAck(provider, kind, acknowledgements, fingerprint)) return false;
  return kind !== "free_tier_test" || !freeTierTestWindow(acknowledgements, fingerprint, now).expired;
}

/**
 * The provider's mode from the status acknowledgements and the key fingerprint Edge computed. An acknowledgement is current
 * only for this key and this kind's current text; Gemini's free-tier test also only for 30 days (expired: none). Paid wins if
 * both were ever present (the database keeps one mode at a time and reserve checks paid first).
 */
export function providerMode(provider: AiProviderId, acknowledgements: readonly unknown[], fingerprint: string | null,
  now: number = Date.now()): AiProviderMode {
  if (!fingerprint) return "none";
  const current = (kind: AiOwnerAckKind) => ackCurrent(provider, kind, acknowledgements, fingerprint, now);
  if (!current("privacy")) return "none";
  if (AI_PROVIDER_DESCRIPTORS[provider].requiredAcknowledgements.every(current)) return "paid";
  return provider === "gemini" && current("free_tier_test") ? "free_test" : "none";
}

type Env = (name: string) => string | undefined;

/**
 * The provider's key from its Edge secret, trimmed, or null when the secret is unset or blank. Never logged or returned.
 * Trimmed (6/12) so a secret pasted with a trailing newline or space is used, and fingerprinted, without it.
 */
export function providerKey(env: Env, provider: AiProviderId): string | null {
  const value = env(AI_PROVIDER_DESCRIPTORS[provider].apiKeyEnv);
  const key = typeof value === "string" ? value.trim() : "";
  return key ? key : null;
}

/**
 * The provider's optional workspace id from its Edge secret (Anthropic's ANTHROPIC_WORKSPACE_ID, 7/12), trimmed and
 * validated; null when the provider has none, the secret is unset, or its value has the wrong shape. Never logged or
 * returned (the Owner screen gets a boolean), and never part of the key fingerprint.
 */
export function providerWorkspaceId(env: Env, provider: AiProviderId): string | null {
  const name = AI_PROVIDER_DESCRIPTORS[provider]?.workspaceIdEnv;
  return name ? anthropicWorkspaceId(env(name)) : null;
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

export type AiRoute = { provider: AiProviderId; models: string[] };

/**
 * The gateways a learner turn may try, in the Owner's order: providers whose key secret is set, each with every model
 * whose id is valid for that provider, in order (the Owner's listed models first, then the configured model if it belongs
 * to that provider and is not listed already). A provider with no usable model is left out (it cannot be called). The
 * configured pair is always allowed by the reserve RPC, so when its provider is not in the order it is added last.
 * Acknowledgements are checked by the caller through the reserve RPC (no learner-side RPC reads them).
 */
export function providerRoutes(input: {
  order: AiPriorityOrder;
  configProvider: AiProviderId;
  configModel: string;
  hasKey(provider: AiProviderId): boolean;
  isModelId(provider: AiProviderId, value: unknown): boolean;
}): AiRoute[] {
  const providers = [...input.order.providers];
  if (!providers.includes(input.configProvider)) providers.push(input.configProvider);
  const routes: AiRoute[] = [];
  for (const provider of providers) {
    if (!input.hasKey(provider)) continue;
    const listed = input.order.models.filter(m => m.provider === provider).map(m => m.model_id);
    if (provider === input.configProvider) listed.push(input.configModel);
    const models: string[] = [];
    for (const model of listed) if (!models.includes(model) && input.isModelId(provider, model)) models.push(model);
    if (models.length) routes.push({ provider, models });
  }
  return routes;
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
