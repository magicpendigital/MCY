import { createClient } from "npm:@supabase/supabase-js@2.117.2";
import { readBoundedJson, RequestBodyTimeoutError, RequestBodyTooLargeError } from "../_shared/boundedRequest.ts";
import { createInviteOpenHandler, type InviteOpenServer } from "../_shared/inviteOpen.ts";

// Public, write-only (verify_jwt = false, the Owner's exception of 30/11): see ../_shared/inviteOpen.ts.
let cached: InviteOpenServer | null = null;
function server(): InviteOpenServer {
  if (cached) return cached;
  const url = Deno.env.get("SUPABASE_URL");
  const serverKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serverKey) throw new Error("backend_unavailable");
  cached = createClient(url, serverKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  }) as unknown as InviteOpenServer;
  return cached;
}

Deno.serve(createInviteOpenHandler({
  server,
  readJson: readBoundedJson,
  isBodyTooLarge: error => error instanceof RequestBodyTooLargeError,
  isBodyTimeout: error => error instanceof RequestBodyTimeoutError,
}));
