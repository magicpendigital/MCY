// Board AI10b "Owner dự phòng": the failover chain the Owner sees above the provider cards. Pure (Node tests import it).
// The order itself stays the provider cards' order (AI2); this only reads which (provider, model) pairs a turn would try.
import { AI_TURN_LIMITS } from "../../supabase/functions/_shared/aiFailover.ts";
import type { AiProviderId, ModelPair } from "./aiOwnerHelpers.ts";

export { AI_TURN_LIMITS };

export const TIER_LABEL = ["Chính", "Dự phòng 1", "Dự phòng 2"] as const;

/**
 * The attempts of one turn in order: providers in the Owner's order, inside each its models in order, skipping a provider that
 * is not ready and a model that would be skipped at run time, cut at the fixed attempt limit (3: main, fallback 1, fallback 2).
 */
export function failoverTiers(
  order: readonly AiProviderId[], models: readonly ModelPair[],
  ready: (provider: AiProviderId) => boolean, usable: (provider: AiProviderId, modelId: string) => boolean,
  limit: number = AI_TURN_LIMITS.maxAttempts,
): ModelPair[] {
  const out: ModelPair[] = [];
  for (const provider of order) {
    if (!ready(provider)) continue;
    for (const pair of models) {
      if (out.length >= limit) return out;
      if (pair.provider === provider && usable(provider, pair.model_id)) out.push(pair);
    }
  }
  return out;
}
