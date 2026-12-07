// Provider registry: picks an adapter by id. Which provider and model are used, and in which order, is the Owner's
// configuration read by the gate (slices S3/S4); this file only knows how to build each adapter.
import { ANTHROPIC_DESCRIPTOR, createAnthropicProvider } from "./anthropic.ts";
import { createGeminiProvider, GEMINI_DESCRIPTOR } from "./gemini.ts";
import { createOpenRouterProvider, OPENROUTER_DESCRIPTOR } from "./openrouter.ts";
import type { AiFetch, AiProvider, AiProviderDescriptor, AiProviderId } from "./types.ts";

export const AI_PROVIDER_IDS: readonly AiProviderId[] = ["openrouter", "anthropic", "gemini"];

export const AI_PROVIDER_DESCRIPTORS: Readonly<Record<string, AiProviderDescriptor>> = {
  openrouter: OPENROUTER_DESCRIPTOR,
  anthropic: ANTHROPIC_DESCRIPTOR,
  gemini: GEMINI_DESCRIPTOR,
};

export function isAiProviderId(value: unknown): value is AiProviderId {
  return typeof value === "string" && (AI_PROVIDER_IDS as readonly string[]).includes(value);
}

export type AiProviderDependencies = {
  apiKey: string;
  fetcher?: AiFetch;
  /** Anthropic only: the validated ANTHROPIC_WORKSPACE_ID (aiProviderSelection.providerWorkspaceId), or null. */
  workspaceId?: string | null;
  /** OpenRouter only: injected model catalog reader. */
  readModels?: (apiKey: string) => Promise<ReadonlyArray<{ id: string }>>;
};

export function createAiProvider(id: AiProviderId, dependencies: AiProviderDependencies): AiProvider {
  if (!isAiProviderId(id)) throw new Error("unknown_ai_provider");
  switch (id) {
    case "openrouter": return createOpenRouterProvider(dependencies);
    case "anthropic": return createAnthropicProvider({ apiKey: dependencies.apiKey, fetcher: dependencies.fetcher, workspaceId: dependencies.workspaceId });
    case "gemini": return createGeminiProvider({ apiKey: dependencies.apiKey, fetcher: dependencies.fetcher });
    default: throw new Error("unknown_ai_provider");
  }
}
