// Provider-neutral contract of the MCY AI gateway (plans/active/2026-12-05-ai-provider-gateway.md, sections 2A and 6).
// Adapters only talk to their provider; admission, consent, budget, provider order and acknowledgements stay with the
// caller and the gate (slices S3/S4). No adapter retries, switches provider, logs, or returns raw provider text on error.

export type AiProviderId = "openrouter" | "anthropic" | "gemini";

export type AiFetch = (input: string, init: RequestInit) => Promise<Response>;

/** One model the provider currently offers to this key, filtered to what the gateway can call safely. */
export type AiModelInfo = {
  id: string;
  name: string;
  provider: string;
  /** Per-token USD price as the provider lists it (OpenRouter only). Anthropic and Gemini publish no price by API. */
  inputCostPerToken?: string;
  outputCostPerToken?: string;
};

/** Billable token counts, complete or absent. A partial or invalid count makes the whole usage null (budget: worst case). */
export type AiUsage = { inputTokens: number; outputTokens: number };

/** Counts exactly as reported, kept for the audit row even when one side is missing. */
export type AiReportedTokens = { input: number | null; output: number | null };

export type AiCompletionRequest = {
  model: string;
  system: string;
  user: string;
  schemaName: string;
  /** JSON schema with additionalProperties:false. Providers do not enforce string lengths: the caller re-checks. */
  schema: Record<string, unknown>;
  maxOutputTokens: number;
  /** Total time for the provider call (default 25 s); the response body has its own 5 s bound. */
  timeoutMs?: number;
  /** Sent only by adapters whose API accepts it (OpenRouter). Anthropic and Gemini adapters never send sampling parameters. */
  temperature?: number;
};

/** Normalised reason the provider stopped; anything but "end" never reaches the caller as a result (it is an error). */
export type AiStopReason = "end";

export type AiCompletion = {
  provider: AiProviderId;
  model: string;
  /** The model's raw text (expected to be JSON). The caller parses and validates it strictly. */
  text: string;
  usage: AiUsage | null;
  reportedTokens: AiReportedTokens;
  stopReason: AiStopReason;
  /** Provider request id for tracing (Anthropic `req_…`), validated, never a secret. */
  providerRequestId: string | null;
};

/** Where the gate must look up a model's price: the provider's own list or the Owner-maintained price table (S3). */
export type AiPriceSource = "provider_list" | "owner_table";

/** Owner acknowledgements the gate (S4) must find, bound to the current key fingerprint, before the provider may be called. */
export type AiAcknowledgementKind = "privacy" | "paid_tier_no_logs";

export type AiProviderDescriptor = {
  id: AiProviderId;
  /** Name of the Edge secret holding the key. The key itself never appears in code, logs or responses. */
  apiKeyEnv: "OPENROUTER_API_KEY" | "ANTHROPIC_API_KEY" | "GEMINI_API_KEY";
  /**
   * Anthropic only (7/12): name of the OPTIONAL Edge secret naming the workspace an organization-scoped key acts in. Not a
   * key, but server-only configuration: never returned, logged or put in an error; the Owner screen learns a boolean only.
   * It never changes the key fingerprint or any acknowledgement.
   */
  workspaceIdEnv?: "ANTHROPIC_WORKSPACE_ID";
  priceSource: AiPriceSource;
  requiredAcknowledgements: readonly AiAcknowledgementKind[];
  /** Whether the adapter sends a sampling temperature at all. */
  acceptsTemperature: boolean;
};

/** Price lookup hook for the budget gate (implemented in S4 against private.ai_model_prices or the OpenRouter list). */
export type AiModelPrice = { inputMicroUsdPerMillion: number; outputMicroUsdPerMillion: number; observedAt: string; sourceUrl: string };
export type AiPriceLookup = (provider: AiProviderId, model: string) => Promise<AiModelPrice | null>;

export interface AiProvider {
  readonly descriptor: AiProviderDescriptor;
  /** Shape check only (before any network call); the model must also appear in listModels() to be used. */
  isModelId(value: unknown): value is string;
  listModels(): Promise<AiModelInfo[]>;
  complete(request: AiCompletionRequest): Promise<AiCompletion>;
}
