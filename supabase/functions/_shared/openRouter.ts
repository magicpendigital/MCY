// Moved to ./aiProviders/ in slice S1 (plans/active/2026-12-05-ai-provider-gateway.md). This file keeps the old import
// path working for existing callers (aiAssistant.ts, aiGateway.ts, Edge entry points, tests); add nothing new here.
export { readBoundedProviderJson as readOpenRouterJson } from "./aiProviders/boundedJson.ts";
export { isOpenRouterModelId, OPENROUTER_CHAT_URL, readOpenRouterModels } from "./aiProviders/openrouter.ts";
export type { AiProviderModel } from "./aiProviders/openrouter.ts";
