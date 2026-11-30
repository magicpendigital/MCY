import { createClient } from "npm:@supabase/supabase-js@2.117.2";
import { readBoundedJson, RequestBodyTimeoutError, RequestBodyTooLargeError } from "../_shared/boundedRequest.ts";
import { createLearnerPracticeHandler, type LearnerPracticeClients } from "../_shared/learnerPractice.ts";

// X3: practice sessions and answers follow the account (JWT required; see ../_shared/learnerPractice.ts).
function clients(authorization: string): LearnerPracticeClients {
  const url = Deno.env.get("SUPABASE_URL");
  const publishable = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY");
  const serverKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !publishable || !serverKey) throw new Error("backend_unavailable");
  const user = createClient(url, publishable, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const server = createClient(url, serverKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  return {
    user: user as unknown as LearnerPracticeClients["user"],
    server: server as unknown as LearnerPracticeClients["server"],
  };
}

Deno.serve(createLearnerPracticeHandler({
  clients,
  readJson: readBoundedJson,
  isBodyTooLarge: error => error instanceof RequestBodyTooLargeError,
  isBodyTimeout: error => error instanceof RequestBodyTimeoutError,
}));
