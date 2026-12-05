import { createClient } from "npm:@supabase/supabase-js@2.117.2";
import { readOpenRouterModels } from "../_shared/openRouter.ts";
import { createPracticeAssistantHandler } from "../_shared/practiceAssistant.ts";
import { createAiAssistantRouter, createChutIntentHandler } from "../_shared/chutIntentAssistant.ts";
import { reviewedPracticeCatalog } from "../_shared/reviewedPracticeCatalog.ts";
import { readBoundedJson, RequestBodyTimeoutError, RequestBodyTooLargeError } from "../_shared/boundedRequest.ts";

// One endpoint, two wire contracts: Chút layer 3b ("chut-intent-1", chutIntentAssistant.ts) and the practice contracts
// v1/v2 (practiceAssistant.ts, unchanged for every body that does not name "chut-intent-1").
const handler = createAiAssistantRouter({
  env: name => Deno.env.get(name),
  clients: authorization => {
    const url = Deno.env.get("SUPABASE_URL");
    const publishable = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY");
    const serviceSecret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !publishable || !serviceSecret) throw new Error("backend_unavailable");
    const options = { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } };
    const user = createClient(url, publishable, {
      ...options,
      global: { headers: { Authorization: authorization } },
    });
    const server = createClient(url, serviceSecret, options);
    return { user, server };
  },
  readModels: readOpenRouterModels,
  fetchProvider: (input, init) => fetch(input, init),
  readJson: readBoundedJson,
  isBodyTooLarge: error => error instanceof RequestBodyTooLargeError,
  isBodyTimeout: error => error instanceof RequestBodyTimeoutError,
  newRequestId: () => crypto.randomUUID(),
  catalog: () => reviewedPracticeCatalog,
  now: () => Date.now(),
}, createPracticeAssistantHandler, createChutIntentHandler);

Deno.serve(handler);
