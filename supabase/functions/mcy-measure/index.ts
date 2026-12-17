import { createClient } from "npm:@supabase/supabase-js@2.117.2";
import { readBoundedJson, RequestBodyTimeoutError, RequestBodyTooLargeError } from "../_shared/boundedRequest.ts";
import { createMeasureHandler, type MeasureServer } from "../_shared/measureSubmit.ts";

// P1-1 anonymous consented measurement (verify_jwt = false so guests can send): see ../_shared/measureSubmit.ts and the plan
// plans/active/2026-12-18-anonymous-measurement-p1-1.md. NOT deployed: the Owner decides when this goes to staging, and the database
// switch stays off until the Owner turns it on.
let cached: MeasureServer | null = null;
function server(): MeasureServer {
  if (cached) return cached;
  const url = Deno.env.get("SUPABASE_URL");
  const serverKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serverKey) throw new Error("backend_unavailable");
  cached = createClient(url, serverKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  }) as unknown as MeasureServer;
  return cached;
}

Deno.serve(createMeasureHandler({
  server,
  readJson: readBoundedJson,
  isBodyTooLarge: error => error instanceof RequestBodyTooLargeError,
  isBodyTimeout: error => error instanceof RequestBodyTimeoutError,
}));
