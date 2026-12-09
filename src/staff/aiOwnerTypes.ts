// Shapes the Owner AI screen reads from owner-control-plane (S4 actions). Everything is checked again by the server.
import type { AiProviderId, AckRow, LiveModel, ModelPair } from "./aiOwnerHelpers";

export type AiConfig = {
  enabled: boolean;
  provider?: string;
  model_id: string;
  system_prompt: string;
  temperature: number;
  max_output_tokens: number;
  per_user_daily_limit: number;
  global_daily_limit: number;
  version_no: number;
};

export type PriceRow = {
  provider: AiProviderId;
  model_id: string;
  free_tier: boolean;
  input_micro_usd_per_mtok: number;
  output_micro_usd_per_mtok: number;
  fee_factor?: number;
  source_url: string;
  observed_on: string;
  stale: boolean;
  revision: number;
  recorded_at?: string;
};

export type Budget = {
  budget_day: string;
  daily_cap_micro_usd: number;
  cap_enabled: boolean;
  cap_revision: number;
  cap_updated_at: string | null;
  spent_micro_usd: number;
  held_micro_usd: number;
  remaining_micro_usd: number | null;
  warning: boolean;
  settled_count: number;
  held_count: number;
  expired_hold_count: number;
  blocked_count: number;
  free_tier_attempt_count: number;
  prices: PriceRow[];
  acknowledgements: AckRow[];
  priority: { providers: AiProviderId[]; models: ModelPair[]; revision: number; updated_at: string | null };
};

export type AckKind = "privacy" | "paid_tier_no_logs" | "free_tier_test";

export type ProviderStatus = {
  provider: AiProviderId;
  keyConfigured: boolean;
  keyFingerprint: string | null;
  ackTextVersion: string;
  freeTierAckTextVersion: string | null;
  acknowledgements: Array<{ kind: AckKind; current: boolean }>;
  mode: "paid" | "free_test" | "none";
  acknowledgementsCurrent: boolean;
  freeTierExpiresAt: string | null;
  freeTierExpired: boolean;
  /** Anthropic only (7/12): whether a well-formed ANTHROPIC_WORKSPACE_ID is set on the server. Never its value. */
  workspaceConfigured?: boolean;
};

export type ModelListState =
  | { state: "loading" }
  | { state: "nokey" }
  /** message: the server's reason in plain Vietnamese (aiErrorMessage); absent = generic retry text. */
  | { state: "error"; message?: string }
  | { state: "loaded"; models: LiveModel[]; truncated: boolean; loadedAt: number };
