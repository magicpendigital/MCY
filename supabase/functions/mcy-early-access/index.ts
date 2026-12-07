import { createClient } from "npm:@supabase/supabase-js@2.117.2";
import { readBoundedJson, RequestBodyTimeoutError, RequestBodyTooLargeError } from "../_shared/boundedRequest.ts";
import { createEarlyAccessLearnerHandler, type EarlyAccessLearnerClients } from "../_shared/earlyAccessLearner.ts";

// Early access programme, learner side (JWT required; see ../_shared/earlyAccessLearner.ts). Not deployed.
function clients(authorization: string): EarlyAccessLearnerClients {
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
    user: user as unknown as EarlyAccessLearnerClients["user"],
    server: server as unknown as EarlyAccessLearnerClients["server"],
  };
}

Deno.serve(createEarlyAccessLearnerHandler({
  clients,
  readJson: readBoundedJson,
  isBodyTooLarge: error => error instanceof RequestBodyTooLargeError,
  isBodyTimeout: error => error instanceof RequestBodyTimeoutError,
}));
