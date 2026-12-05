import { createAiAssistantRouter, createChutIntentHandler } from "../../supabase/functions/_shared/chutIntentAssistant.ts";
import { createPracticeAssistantHandler } from "../../supabase/functions/_shared/practiceAssistant.ts";
import { readBoundedJson, RequestBodyTimeoutError, RequestBodyTooLargeError } from "../../supabase/functions/_shared/boundedRequest.ts";
import { ACTOR, ATTEMPT, SESSION, SESSION_B } from "./practice-harness.mjs";

// Offline harness for the Chút layer-3b route (contract "chut-intent-1"). Fictional ids and keys only; no network, no provider.
// The handler is reached through the same router the mcy-ai-assistant Edge function uses, so the wiring is tested too.
export { ACTOR, ATTEMPT };
export const TURN = "bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee";
export const SENTENCE = "hôm nay mình hơi uể oải sau giờ làm";
export const INTENT = { kind: "intent", region: "neck-shoulders", minutes: 5, intent: "Thả lỏng" };
export const FREE_TEXT_READ = "mcy_ai_read_free_text_consent_state";
export const freeTextRow = (state = "granted", at = state === "none" ? null : "2026-12-05T08:00:00+00:00") => ({ policy_version: "ai-free-text-review-1.0", consent: { state, at } });

export function chutRequest(body = {}, token = "fictional-token") {
  return new Request("https://function.invalid/mcy-ai-assistant", { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ contract: "chut-intent-1", action: "interpret", requestId: TURN, text: SENTENCE, ...body }) });
}

export function chutHarness(options = {}) {
  const calls = [], providerCalls = [], modelCalls = [], providerRequests = []; let reads = 0, freeReads = 0, attempts = 0;
  const env = new Map(Object.entries({ SUPABASE_URL: "https://mhumbczqrzutdnraafhs.supabase.co", MCY_AI_ENABLE_STAGING: "true", MCY_AI_SPEND_CONTROL_APPROVED: "true", OPENROUTER_API_KEY: "fictional-provider-key", MCY_AI_PILOT_ACTORS: JSON.stringify([ACTOR]), ...options.env }));
  const deps = {
    env: k => env.get(k), now: () => Date.parse("2026-10-10T00:00:00Z"), catalog: () => [SESSION, SESSION_B], newRequestId: options.newRequestId ?? (() => ATTEMPT(++attempts)),
    ...(options.clock ? { clock: options.clock } : {}), ...(options.turnLimits ? { turnLimits: options.turnLimits } : {}),
    clients: () => ({ user: { auth: { getUser: async token => ({ data: { user: token === "fictional-token" ? (options.user ?? { id: ACTOR, email_confirmed_at: "2026-01-01T00:00:00Z" }) : null }, error: null }) } }, server: { rpc: async (name, args) => {
      calls.push({ name, args });
      if (options.rpc) { const result = await options.rpc(name, args); if (result) return result; }
      if (name === "mcy_ai_read_admission_state") return { data: options.states?.[reads++] ?? { enabled: true, consent_current: true, version_no: 1 }, error: null };
      if (name === FREE_TEXT_READ) { const row = options.freeText?.[freeReads++]; return row instanceof Error ? { data: null, error: { message: row.message, code: "42883" } } : { data: row ?? freeTextRow(), error: null }; }
      if (name === "mcy_ai_begin_request") return { data: { enabled: true, version_no: 1, model_id: "provider/model", temperature: .3, max_output_tokens: 320 }, error: null };
      if (name === "mcy_ai_finish_request") return { data: options.finish ?? true, error: null };
      if (name === "mcy_ai_get_priority_order") return { data: options.priority ?? { providers: ["openrouter"], models: [], revision: 1, updated_at: null }, error: null };
      if (name === "mcy_ai_reserve_budget") return { data: { request_id: args.p_request_id, budget_day: "2026-10-10", provider: args.p_provider, model_id: args.p_model_id, max_output_tokens: 320, reserved_micro_usd: 1, free_tier: options.freeTier ?? false, status: "reserved", usage_missing: false, settled_micro_usd: null, input_tokens: null, output_tokens: null, repeat: false }, error: null };
      if (name === "mcy_ai_settle_budget") return { data: { request_id: args.p_request_id, status: args.p_sent ? "settled" : "released", repeat: false }, error: null };
      return { data: null, error: { message: "unsupported" } };
    } } }),
    readModels: async key => { modelCalls.push(key); return [{ id: "provider/model" }, { id: "provider/model-b" }]; },
    fetchProvider: async (url, init) => {
      providerRequests.push({ url: String(url), init });
      if (init?.body) providerCalls.push({ url: String(url), body: JSON.parse(init.body) });
      if (options.fetchProvider) return options.fetchProvider(url, init);
      if (options.onProvider) await options.onProvider();
      return Response.json({ model: "provider/model", usage: { prompt_tokens: 80, completion_tokens: 20 }, choices: [{ message: { content: options.rawContent ?? JSON.stringify(options.answer ?? INTENT) } }] });
    },
    readJson: readBoundedJson, isBodyTooLarge: e => e instanceof RequestBodyTooLargeError, isBodyTimeout: e => e instanceof RequestBodyTimeoutError,
  };
  const handler = options.direct ? createChutIntentHandler(deps) : createAiAssistantRouter(deps, createPracticeAssistantHandler, createChutIntentHandler);
  return { handler, calls, providerCalls, providerRequests, modelCalls, env, names: () => calls.map(c => c.name) };
}
