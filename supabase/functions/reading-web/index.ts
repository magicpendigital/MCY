import { createClient } from "npm:@supabase/supabase-js@2.117.2";
import { createReadingWebHandler, type ReadingWebServer } from "../_shared/readingWeb.ts";

// Public list of the reading lessons that may have a web page (verify_jwt = false: the pages are public and built by a server without a
// signed-in user). Read-only, GET only, no input. See ../_shared/readingWeb.ts. NOT deployed: the Owner decides when.
let cached: ReadingWebServer | null = null;
function server(): ReadingWebServer {
  if (cached) return cached;
  const url = Deno.env.get("SUPABASE_URL");
  const serverKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serverKey) throw new Error("backend_unavailable");
  cached = createClient(url, serverKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  }) as unknown as ReadingWebServer;
  return cached;
}

Deno.serve(createReadingWebHandler({ server }));
