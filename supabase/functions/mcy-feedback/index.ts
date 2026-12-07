import { createClient } from "npm:@supabase/supabase-js@2.117.2";
import { readBoundedJson, RequestBodyTimeoutError, RequestBodyTooLargeError } from "../_shared/boundedRequest.ts";
import { createFeedbackHandler, type FeedbackServer } from "../_shared/feedbackSubmit.ts";

// E4 user feedback (verify_jwt = false so guests can send; a token that is sent is verified inside): see ../_shared/feedbackSubmit.ts.
// NOT deployed: the Owner decides when this goes to staging.
let cached: FeedbackServer | null = null;
function server(): FeedbackServer {
  if (cached) return cached;
  const url = Deno.env.get("SUPABASE_URL");
  const serverKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serverKey) throw new Error("backend_unavailable");
  cached = createClient(url, serverKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  }) as unknown as FeedbackServer;
  return cached;
}

Deno.serve(createFeedbackHandler({
  server,
  readJson: readBoundedJson,
  isBodyTooLarge: error => error instanceof RequestBodyTooLargeError,
  isBodyTimeout: error => error instanceof RequestBodyTimeoutError,
}));
