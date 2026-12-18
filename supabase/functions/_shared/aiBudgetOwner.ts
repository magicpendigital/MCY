// S4 (plans/active/2026-12-05-ai-provider-gateway.md): the Owner's AI budget, provider acknowledgements, model prices,
// provider order, provider-aware save and the providers' live model lists, over the draft RPCs of migration 20261205111355
// (NOT applied; the Edge and the migration go out together). Owner-only: every RPC re-checks the actor taken from the
// verified JWT. Inputs are checked strictly here and again in the database; errors are stable codes, never database text.
// Keys never leave Edge: only whether one is set and its 12-character fingerprint. A model id the Owner adds (priority
// order or save) must be in that provider's live list, read server-side with its key (Owner 5/12: no typo can be saved). No money ceiling is coded anywhere (the Owner decides one later);
// amounts are only required to be exact whole micro-USD numbers.
import { aiSpendGateOpen, aiSpendGateStatus, type AiGateStatus } from "./aiGates.ts";
import { AI_PROJECT_URLS_ENV } from "./projectGate.ts";
import { isAnthropicModelId } from "./aiProviders/anthropic.ts";
import { isAiModelListReason, modelListDetail, type AiModelListDetail, type AiModelListReason } from "./aiProviders/errors.ts";
import { keyFingerprint } from "./aiProviders/fingerprint.ts";
import { isGeminiModelId } from "./aiProviders/gemini.ts";
import { isOpenRouterModelId } from "./aiProviders/openrouter.ts";
import { AI_PROVIDER_IDS, createAiProvider, isAiProviderId } from "./aiProviders/registry.ts";
import type { AiFetch, AiModelInfo, AiProviderId } from "./aiProviders/types.ts";
import {
  AI_ACK_TEXT_VERSIONS, AI_FREE_TIER_ACK_TEXT_VERSION, ackCurrent, ackKindForDb, ackTextVersionFor, freeTierTestWindow, ownerAckKinds,
  parsePriorityOrder, providerKey, providerMode, providerWorkspaceId, type AiOwnerAckKind,
} from "./aiProviderSelection.ts";

type RpcError = { code?: string; message?: string } | null;
type Server = { rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: RpcError }> };
type Env = (name: string) => string | undefined;
export type AiBudgetOwnerDependencies = {
  env: Env;
  readModels(apiKey: string): Promise<Array<{ id: string }>>;
  /** Provider HTTP for the Anthropic and Gemini model lists (save with a provider). OpenRouter keeps readModels. */
  fetchProvider?: AiFetch;
};
export type AiBudgetOwnerResult = { status: number; body: Record<string, unknown> } | null;

const ACTIONS = new Set([
  "read_ai_budget", "set_ai_budget_cap", "set_ai_provider_ack", "set_ai_model_price", "read_ai_priority", "set_ai_priority",
  "read_ai_models",
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const isRevision = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
// Whole micro-USD. Number.isSafeInteger is an exactness check for JSON numbers, not a money ceiling.
const isMicroUsd = (value: unknown, min: number): value is number => Number.isSafeInteger(value) && (value as number) >= min;
const reject = (status: number, error: string, extra: Record<string, unknown> = {}) => ({ status, body: { error, ...extra } });

function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// The adapter's shape check, plus the stored-id rule for OpenRouter: the database cannot persist ':' variants (read_ai
// already hides them), so they are refused here instead of surfacing as a database rejection.
const OPENROUTER_STORED_ID = /^[a-z0-9][a-z0-9._/-]{1,200}$/;
function isModelIdFor(provider: AiProviderId, value: unknown): value is string {
  if (provider === "openrouter") return isOpenRouterModelId(value) && OPENROUTER_STORED_ID.test(value);
  return provider === "anthropic" ? isAnthropicModelId(value) : isGeminiModelId(value);
}

/** Stable public codes for the budget RPCs. Database messages are matched, never returned. */
function mapRpcError(error: RpcError): { status: number; body: Record<string, unknown> } {
  const code = error?.code;
  const message = error?.message;
  if (code === "42501") return reject(403, "owner_access_required");
  if (code === "PT409") {
    if (message === "ai_price_change_unconfirmed") return reject(409, "price_change_unconfirmed", { confirmationRequired: "large_change" });
    if (message === "ai_price_reverify_unconfirmed") return reject(409, "price_reverify_unconfirmed", { confirmationRequired: "unchanged_reverified" });
    // Switching the daily cap off ("no cap") without the explicit confirmation: the UI shows its confirmation step and resends.
    if (message === "ai_no_cap_unconfirmed") return reject(409, "no_cap_unconfirmed", { confirmationRequired: "no_cap" });
    return reject(409, "revision_conflict");
  }
  if (code === "22023") return reject(400, "request_rejected");
  return reject(503, "owner_service_unavailable");
}

/** The applied Owner read re-checks the actor in the database; anything but a configuration row is "not the Owner". */
async function isOwner(actorId: string, server: Server): Promise<boolean> {
  const { data, error } = await server.rpc("mcy_ai_get_owner_config", { p_actor_id: actorId });
  return !error && isRecord(data);
}

async function call(server: Server, name: string, args: Record<string, unknown>) {
  const { data, error } = await server.rpc(name, args);
  if (error) return { failure: mapRpcError(error) };
  if (!isRecord(data)) return { failure: reject(503, "owner_service_unavailable") };
  return { data };
}

/**
 * The provider's LIVE model list, read server-side with the key from its Edge secret (the key is never returned), filtered
 * to ids this gateway can store and call. When the list cannot be read, `reason` says why from a closed set (errors.ts;
 * Owner diagnostics 6/12): never provider text. A list that is read but filtered to nothing is `models: []` here; the
 * read_ai_models answer turns it into reason no_usable_models.
 */
type LiveModels = { models: AiModelInfo[]; reason?: undefined } | { models: null; reason: AiModelListReason; detail: AiModelListDetail | null };
async function liveModels(provider: AiProviderId, key: string, deps: AiBudgetOwnerDependencies): Promise<LiveModels> {
  const adapter = createAiProvider(provider, {
    apiKey: key, fetcher: deps.fetchProvider, readModels: deps.readModels, workspaceId: providerWorkspaceId(deps.env, provider),
  });
  try {
    const listed = await adapter.listModels();
    return Array.isArray(listed)
      ? { models: listed.filter(model => isRecord(model) && isModelIdFor(provider, model.id)) }
      : { models: null, reason: "bad_response", detail: null };
  } catch (error) {
    const carried = error && typeof error === "object" ? error as { reason?: unknown; reasonDetail?: unknown } : {};
    const reason = isAiModelListReason(carried.reason) ? carried.reason : "network";
    // Only a generic request_rejected carries the numeric status and closed error type (Anthropic, 9/12), re-validated here.
    return { models: null, reason, detail: reason === "request_rejected" ? modelListDetail(carried.reasonDetail) : null };
  }
}

/** The public fields of a failed list read: the closed reason, plus httpStatus and providerErrorType when known. */
function listFailure(live: { reason: AiModelListReason; detail: AiModelListDetail | null }): Record<string, unknown> {
  return live.detail
    ? { reason: live.reason, httpStatus: live.detail.httpStatus, providerErrorType: live.detail.providerErrorType }
    : { reason: live.reason };
}

/** Staging spend-gate conditions as booleans, for the Owner only (every caller checks the Owner first). */
function gateStatus(env: Env, key: string | null | undefined): AiGateStatus {
  return aiSpendGateStatus({
    supabaseUrl: env("SUPABASE_URL"), allowedProjectUrls: env(AI_PROJECT_URLS_ENV), stagingEnabled: env("MCY_AI_ENABLE_STAGING"),
    spendControlApproved: env("MCY_AI_SPEND_CONTROL_APPROVED"), providerApiKey: key ?? undefined,
  });
}

/**
 * Every (provider, model) pair must be in that provider's live list now, so a typo can never be saved. A provider whose
 * key is missing gets no new model at all (409 ai_key_missing), never free text. null when every pair is listed.
 */
async function requireListed(
  pairs: ReadonlyArray<{ provider: AiProviderId; model_id: string }>, deps: AiBudgetOwnerDependencies,
): Promise<{ status: number; body: Record<string, unknown> } | null> {
  const providers = [...new Set(pairs.map(pair => pair.provider))];
  for (const provider of providers) {
    const key = providerKey(deps.env, provider);
    if (!key) return reject(409, "ai_key_missing", { provider });
    const live = await liveModels(provider, key, deps);
    if (!live.models) return reject(503, "models_unavailable", { provider, ...listFailure(live) });
    const ids = new Set(live.models.map(model => model.id));
    const missing = pairs.find(pair => pair.provider === provider && !ids.has(pair.model_id));
    if (missing) return reject(400, "model_not_listed", { provider, modelId: missing.model_id });
  }
  return null;
}

/** Most models one read_ai_models answer returns (R3 review): OpenRouter lists a few hundred; the Owner screen stays bounded. */
export const AI_MODEL_LIST_MAX = 500;
// Control, zero-width and bidirectional-override characters are removed from provider display names before they reach
// the Owner screen (a name could otherwise reorder or hide text around it). Built from a string: Node's type stripping
// rewrites \u escapes in a regex literal into raw characters, and a raw U+2028 ends the literal.
const NAME_CONTROL = new RegExp("[\\u0000-\\u001f\\u007f-\\u009f\\u200b-\\u200f\\u2028\\u2029\\u202a-\\u202e\\u2060-\\u2064\\u2066-\\u2069\\ufeff]", "g");

// A provider's price string as listed (OpenRouter: USD per token as a decimal string); anything else is left out.
const PRICE_TEXT = /^(?:0|[1-9]\d{0,8})(?:\.\d{1,20})?(?:[eE]-?\d{1,3})?$/;

async function readModelList(payload: Record<string, unknown>, actorId: string, server: Server, deps: AiBudgetOwnerDependencies): Promise<AiBudgetOwnerResult> {
  // Strict: exactly {action, provider}.
  if (Object.keys(payload).sort().join(",") !== "action,provider" || !isAiProviderId(payload.provider)) return reject(400, "invalid_request");
  const provider = payload.provider;
  // Owner first: the answers below say whether a key is set, which nobody else may learn.
  if (!await isOwner(actorId, server)) return reject(403, "owner_access_required");
  const key = providerKey(deps.env, provider);
  if (!key) return reject(409, "ai_key_missing");
  const live = await liveModels(provider, key, deps);
  if (!live.models) return reject(503, "models_unavailable", listFailure(live));
  const listed = live.models;
  // Read, but nothing passes this gateway's filter (Anthropic: structured output, thinking off, effort low): its own answer,
  // never an empty dropdown.
  if (listed.length === 0) return reject(503, "models_unavailable", { reason: "no_usable_models" });
  // Ids and display names only, plus the provider's own price when it lists one (OpenRouter). Nothing else is passed on.
  // At most AI_MODEL_LIST_MAX entries in the provider's order (truncated says so); the save check above still reads the
  // full list, so a model past the cut can still be saved by its exact id.
  const models = listed.slice(0, AI_MODEL_LIST_MAX).map(model => {
    const clean = typeof model.name === "string" ? model.name.replace(NAME_CONTROL, "").trim() : "";
    const name = clean ? clean.slice(0, 200) : model.id;
    const entry: Record<string, string> = { id: model.id, name };
    if (typeof model.inputCostPerToken === "string" && PRICE_TEXT.test(model.inputCostPerToken)
      && typeof model.outputCostPerToken === "string" && PRICE_TEXT.test(model.outputCostPerToken)) {
      entry.inputCostPerToken = model.inputCostPerToken;
      entry.outputCostPerToken = model.outputCostPerToken;
    }
    return entry;
  });
  return { status: 200, body: { provider, models, truncated: listed.length > AI_MODEL_LIST_MAX } };
}

async function providerKeys(env: Env) {
  const result: Record<AiProviderId, { key: string | null; fingerprint: string | null }> = {
    openrouter: { key: null, fingerprint: null }, anthropic: { key: null, fingerprint: null }, gemini: { key: null, fingerprint: null },
  };
  for (const id of AI_PROVIDER_IDS) {
    const key = providerKey(env, id);
    result[id] = { key, fingerprint: key ? await keyFingerprint(key) : null };
  }
  return result;
}

async function readBudget(actorId: string, server: Server, env: Env): Promise<AiBudgetOwnerResult> {
  const read = await call(server, "mcy_ai_get_budget_status", { p_actor_id: actorId });
  if (read.failure) return read.failure;
  const status = read.data;
  const acknowledgements = Array.isArray(status.acknowledgements) ? status.acknowledgements.filter(isRecord) : [];
  const keys = await providerKeys(env);
  const providers = AI_PROVIDER_IDS.map(id => {
    const { fingerprint } = keys[id];
    const now = Date.now();
    const kinds = ownerAckKinds(id).map(kind => ({ kind, current: ackCurrent(id, kind, acknowledgements, fingerprint, now) }));
    // mode: 'paid' | 'free_test' | 'none' (Owner 5/12). 'free_test' is Gemini's free tier for the pilot group only: the
    // Owner screen shows a permanent banner while it is the mode. It ends by itself 30 days after the Owner recorded it
    // (Owner 4/12): freeTierExpiresAt says when (ISO, null without a current-key free-tier row, and always null outside
    // Gemini), freeTierExpired whether it has (then mode is 'none' unless paid is current; recording it again restarts it).
    const mode = providerMode(id, acknowledgements, fingerprint, now);
    const freeWindow = id === "gemini" ? freeTierTestWindow(acknowledgements, fingerprint, now) : { expiresAt: null, expired: false };
    return {
      provider: id,
      keyConfigured: Boolean(fingerprint),
      keyFingerprint: fingerprint,
      ackTextVersion: AI_ACK_TEXT_VERSIONS[id],
      freeTierAckTextVersion: id === "gemini" ? AI_FREE_TIER_ACK_TEXT_VERSION : null,
      acknowledgements: kinds,
      mode,
      acknowledgementsCurrent: mode !== "none",
      freeTierExpiresAt: freeWindow.expiresAt,
      freeTierExpired: freeWindow.expired,
      // Anthropic only (7/12): whether a well-formed ANTHROPIC_WORKSPACE_ID is set (an organization-scoped key needs it).
      // A boolean only; the id is never returned and never changes the fingerprint or any acknowledgement.
      ...(id === "anthropic" ? { workspaceConfigured: providerWorkspaceId(env, id) !== null } : {}),
    };
  });
  // Staging spend-gate conditions (Owner only: mcy_ai_get_budget_status re-checks the actor above). Booleans only; each
  // provider's key presence is its keyConfigured.
  const { stagingUrl, stagingFlag, spendControlFlag } = gateStatus(env, null);
  return { status: 200, body: { budget: status, providers, gate: { stagingUrl, stagingFlag, spendControlFlag } } };
}

async function setCap(payload: Record<string, unknown>, actorId: string, server: Server): Promise<AiBudgetOwnerResult> {
  // No upper bound by design: the Owner sets the ceiling; 0 stops every new reservation. capEnabled false = no cap (Owner 5/12
  // follow-up); switching it off needs confirmNoCap true, which the database checks (PT409 -> no_cap_unconfirmed). Both booleans
  // are explicit; the amount is always sent so switching the cap on again restores it.
  if (!isRevision(payload.expectedRevision) || !isMicroUsd(payload.dailyCapMicroUsd, 0)
    || typeof payload.capEnabled !== "boolean" || typeof payload.confirmNoCap !== "boolean") return reject(400, "invalid_request");
  const saved = await call(server, "mcy_ai_set_budget_cap", {
    p_actor_id: actorId, p_expected_revision: payload.expectedRevision, p_daily_cap_micro_usd: payload.dailyCapMicroUsd,
    p_cap_enabled: payload.capEnabled, p_confirm_no_cap: payload.confirmNoCap,
  });
  return saved.failure ?? { status: 200, body: { cap: saved.data } };
}

async function setAck(payload: Record<string, unknown>, actorId: string, server: Server, env: Env): Promise<AiBudgetOwnerResult> {
  const { provider, kind, acknowledged, textVersion } = payload;
  // free_tier_test (Gemini's free tier, pilot group only) is accepted for Gemini only. Recording it withdraws paid_project
  // and recording paid_project withdraws it, in the same database transaction (one mode at a time, audited; the response's
  // withdrawn_kind says which one went).
  if (!isAiProviderId(provider) || typeof acknowledged !== "boolean" || (acknowledged && typeof textVersion !== "string")
    || !ownerAckKinds(provider).includes(kind as AiOwnerAckKind)) {
    return reject(400, "invalid_request");
  }
  const ownerKind = kind as AiOwnerAckKind;
  // Owner first: the answers below say whether a key is set, which nobody else may learn.
  if (!await isOwner(actorId, server)) return reject(403, "owner_access_required");
  let fingerprint: string | null = null;
  let version: string | null = null;
  if (acknowledged) {
    // The Owner confirms the text the screen showed; an older text is never recorded as the current one.
    if (textVersion !== ackTextVersionFor(provider, ownerKind)) return reject(409, "ack_text_outdated");
    const key = providerKey(env, provider);
    if (!key) return reject(409, "ai_key_missing");
    fingerprint = await keyFingerprint(key);
    version = textVersion;
  }
  const saved = await call(server, "mcy_ai_set_provider_ack", {
    p_actor_id: actorId, p_provider: provider, p_ack_kind: ackKindForDb(ownerKind),
    p_text_version: version, p_key_fingerprint: fingerprint, p_acknowledged: acknowledged,
  });
  if (saved.failure) return saved.failure;
  // free_tier_test runs 30 days from this recording; recording it again (even the same text and key) restarts the 30 days
  // and the database audits it as a renewal (acknowledgement.renewed). freeTierExpiresAt is the new end (ISO), null for any
  // other kind or a withdrawal; a recorded free-tier test whose expiry cannot be read is answered as a service failure.
  let freeTierExpiresAt: string | null = null;
  if (ownerKind === "free_tier_test" && acknowledged) {
    const end = typeof saved.data.expires_at === "string" ? Date.parse(saved.data.expires_at) : Number.NaN;
    if (!Number.isFinite(end)) return reject(503, "owner_service_unavailable");
    freeTierExpiresAt = new Date(end).toISOString();
  }
  return { status: 200, body: { acknowledgement: saved.data, freeTierExpiresAt } };
}

async function setPrice(payload: Record<string, unknown>, actorId: string, server: Server): Promise<AiBudgetOwnerResult> {
  const p = payload;
  // freeTier marks a Gemini free-tier row: exactly 0/0, usable only while free_tier_test is the provider's mode. Every other
  // row is a paid price of at least 1 micro-USD per million tokens, usable only in paid mode (the database enforces both).
  if (typeof p.freeTier !== "boolean") return reject(400, "invalid_request");
  const minPrice = p.freeTier ? 0 : 1;
  if (!isAiProviderId(p.provider) || !isModelIdFor(p.provider, p.modelId) || (p.freeTier && p.provider !== "gemini")
    || !isMicroUsd(p.inputMicroUsdPerMtok, minPrice) || !isMicroUsd(p.outputMicroUsdPerMtok, minPrice)
    || (p.freeTier && (p.inputMicroUsdPerMtok !== 0 || p.outputMicroUsdPerMtok !== 0))
    || typeof p.sourceUrl !== "string" || p.sourceUrl.length < 12 || p.sourceUrl.length > 500 || !/^https:\/\/[!-~]+$/.test(p.sourceUrl)
    || !isCalendarDate(p.observedOn) || !isRevision(p.expectedRevision)
    || typeof p.confirmLargeChange !== "boolean" || typeof p.confirmUnchangedReverified !== "boolean") {
    return reject(400, "invalid_request");
  }
  const saved = await call(server, "mcy_ai_set_model_price", {
    p_actor_id: actorId, p_provider: p.provider, p_model_id: p.modelId,
    p_input_micro_usd_per_mtok: p.inputMicroUsdPerMtok, p_output_micro_usd_per_mtok: p.outputMicroUsdPerMtok,
    p_source_url: p.sourceUrl, p_observed_on: p.observedOn, p_expected_revision: p.expectedRevision,
    p_confirm_large_change: p.confirmLargeChange, p_confirm_unchanged_reverified: p.confirmUnchangedReverified,
    p_free_tier: p.freeTier,
  });
  return saved.failure ?? { status: 200, body: { price: saved.data } };
}

async function readPriority(actorId: string, server: Server, env: Env): Promise<AiBudgetOwnerResult> {
  // mcy_ai_get_priority_order serves any confirmed actor (the learner gateway reads it), so the Owner is checked first.
  if (!await isOwner(actorId, server)) return reject(403, "owner_access_required");
  const read = await call(server, "mcy_ai_get_priority_order", { p_actor_id: actorId });
  if (read.failure) return read.failure;
  const providers = AI_PROVIDER_IDS.map(id => ({ provider: id, keyConfigured: Boolean(providerKey(env, id)) }));
  return { status: 200, body: { order: read.data, providers } };
}

async function setPriority(payload: Record<string, unknown>, actorId: string, server: Server, deps: AiBudgetOwnerDependencies): Promise<AiBudgetOwnerResult> {
  const { expectedRevision, providers, models } = payload;
  if (!isRevision(expectedRevision) || !Array.isArray(providers) || providers.length < 1 || providers.length > AI_PROVIDER_IDS.length
    || !providers.every(isAiProviderId) || new Set(providers).size !== providers.length
    || !Array.isArray(models) || models.length > 30) {
    return reject(400, "invalid_request");
  }
  const pairs: Array<{ provider: AiProviderId; model_id: string }> = [];
  const seen = new Set<string>();
  for (const entry of models) {
    if (!isRecord(entry) || Object.keys(entry).sort().join(",") !== "modelId,provider") return reject(400, "invalid_request");
    const { provider, modelId } = entry;
    if (!isAiProviderId(provider) || !providers.includes(provider) || !isModelIdFor(provider, modelId)) return reject(400, "invalid_request");
    const pairKey = `${provider} ${modelId}`;
    if (seen.has(pairKey)) return reject(400, "invalid_request");
    seen.add(pairKey);
    pairs.push({ provider, model_id: modelId });
  }
  // Owner first: the answers below say whether a key is set, which nobody else may learn.
  if (!await isOwner(actorId, server)) return reject(403, "owner_access_required");
  // Entries already in the stored order are kept untouched (a model the provider dropped later stays until the Owner removes
  // it; learner turns skip it through the live list). Only newly added pairs must be in their provider's live list.
  const stored = await call(server, "mcy_ai_get_priority_order", { p_actor_id: actorId });
  if (stored.failure) return stored.failure;
  const current = parsePriorityOrder(stored.data);
  if (!current) return reject(503, "owner_service_unavailable");
  const existing = new Set(current.models.map(m => `${m.provider} ${m.model_id}`));
  const unlisted = await requireListed(pairs.filter(p => !existing.has(`${p.provider} ${p.model_id}`)), deps);
  if (unlisted) return unlisted;
  const saved = await call(server, "mcy_ai_set_priority_order", {
    p_actor_id: actorId, p_expected_revision: expectedRevision, p_providers: providers, p_models: pairs,
  });
  return saved.failure ?? { status: 200, body: { order: saved.data } };
}

/** The S4 Owner actions (ACTIONS above); null for any other action. */
export async function handleAiBudgetOwner(
  payload: Record<string, unknown>, actorId: string, server: Server, deps: AiBudgetOwnerDependencies,
): Promise<AiBudgetOwnerResult> {
  if (typeof payload.action !== "string" || !ACTIONS.has(payload.action)) return null;
  const env = deps.env;
  switch (payload.action) {
    case "read_ai_budget": return await readBudget(actorId, server, env);
    case "set_ai_budget_cap": return await setCap(payload, actorId, server);
    case "set_ai_provider_ack": return await setAck(payload, actorId, server, env);
    case "set_ai_model_price": return await setPrice(payload, actorId, server);
    case "read_ai_priority": return await readPriority(actorId, server, env);
    case "set_ai_priority": return await setPriority(payload, actorId, server, deps);
    case "read_ai_models": return await readModelList(payload, actorId, server, deps);
    default: return null;
  }
}

/**
 * save_ai with a provider (mcy_ai_save_owner_config_v2). Without `config.provider` the caller keeps the applied
 * OpenRouter-only path unchanged. Same gates as before, per provider: enabling needs the staging spend gate with THIS
 * provider's key, the current configuration version, and the model in this provider's live list (400 model_not_listed
 * otherwise, so a typo is never saved). A switched-off save that names a model other than the stored one needs that model
 * in the live list too (no key: 409 ai_key_missing); an empty or unchanged model is saved with no provider call, so
 * switching AI off always works.
 */
export async function saveAiWithProvider(
  config: Record<string, unknown>, actorId: string, server: Server, dependencies: AiBudgetOwnerDependencies,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const provider = config.provider;
  if (!isAiProviderId(provider) || typeof config.enabled !== "boolean" || typeof config.model_id !== "string"
    || typeof config.system_prompt !== "string" || typeof config.temperature !== "number"
    || !Number.isInteger(config.max_output_tokens) || !Number.isInteger(config.per_user_daily_limit)
    || !Number.isInteger(config.global_daily_limit) || !Number.isInteger(config.version_no)) {
    return reject(400, "invalid_configuration");
  }
  const key = providerKey(dependencies.env, provider);
  if (config.enabled) {
    // Owner first: the gate answer says whether this provider's key is set, which nobody else may learn.
    const { data: current, error: ownerError } = await server.rpc("mcy_ai_get_owner_config", { p_actor_id: actorId });
    if (ownerError || !isRecord(current)) return reject(403, "owner_access_required");
    // Which condition is missing goes to the Owner only (checked just above), as booleans.
    if (!aiSpendGateOpen({
      supabaseUrl: dependencies.env("SUPABASE_URL"),
      allowedProjectUrls: dependencies.env(AI_PROJECT_URLS_ENV),
      stagingEnabled: dependencies.env("MCY_AI_ENABLE_STAGING"),
      spendControlApproved: dependencies.env("MCY_AI_SPEND_CONTROL_APPROVED"),
      providerApiKey: key ?? undefined,
    }) || !key) return reject(409, "ai_staging_gate_closed", { provider, gate: gateStatus(dependencies.env, key) });
    if (Number(current.version_no) !== config.version_no) return reject(409, "configuration_conflict");
    if (!isModelIdFor(provider, config.model_id)) return reject(400, "unsupported_model");
    const live = await liveModels(provider, key, dependencies);
    if (!live.models) return reject(503, "model_catalog_unavailable", { provider, ...listFailure(live) });
    if (!live.models.some(item => item.id === config.model_id)) return reject(400, "model_not_listed");
  } else if (config.model_id !== "") {
    // Owner first (the answers below say whether a key is set). Before migration 20261205111355 the row has no provider: OpenRouter.
    const { data: current, error: ownerError } = await server.rpc("mcy_ai_get_owner_config", { p_actor_id: actorId });
    if (ownerError || !isRecord(current)) return reject(403, "owner_access_required");
    const storedProvider = current.provider === undefined ? "openrouter" : current.provider;
    if (storedProvider !== provider || current.model_id !== config.model_id) {
      if (!isModelIdFor(provider, config.model_id)) return reject(400, "unsupported_model");
      if (!key) return reject(409, "ai_key_missing");
      const live = await liveModels(provider, key, dependencies);
      if (!live.models) return reject(503, "model_catalog_unavailable", { provider, ...listFailure(live) });
      if (!live.models.some(item => item.id === config.model_id)) return reject(400, "model_not_listed");
    }
  }
  const { data: saved, error } = await server.rpc("mcy_ai_save_owner_config_v2", {
    p_actor_id: actorId,
    p_expected_version: config.version_no,
    p_enabled: config.enabled,
    p_provider: provider,
    p_model_id: config.model_id,
    p_system_prompt: config.system_prompt,
    p_temperature: config.temperature,
    p_max_output_tokens: config.max_output_tokens,
    p_per_user_daily_limit: config.per_user_daily_limit,
    p_global_daily_limit: config.global_daily_limit,
  });
  if (error || !saved) {
    if (error?.code === "40001") return reject(503, "owner_service_unavailable");
    if (error?.code === "PT409") return reject(409, "configuration_conflict");
    if (error?.code === "42501") return reject(403, "owner_access_required");
    return reject(400, "configuration_rejected");
  }
  return { status: 200, body: { config: saved } };
}
