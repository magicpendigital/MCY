import { useCallback, useRef } from "react";
import { getAccountBoundSupabaseClient } from "../backend/supabase";

export type ControlPlaneResult = { data: Record<string, unknown> | null; code: string };

// Calls the owner-control-plane Edge function as the signed-in account. A reply that arrives after the account changed is "stale"
// and must be ignored; a refusal carries the stable error code the function returned, "network" when nothing came back.
export function useControlPlane(userId: string) {
  const account = useRef(userId); account.current = userId;
  const invoke = useCallback(async (body: Record<string, unknown>): Promise<ControlPlaneResult> => {
    const actor = userId;
    try {
      const client = await getAccountBoundSupabaseClient(actor);
      const { data, error: failure } = await client.functions.invoke("owner-control-plane", { body });
      if (account.current !== actor) return { data: null, code: "stale" };
      if (failure) {
        let code = "";
        const response = (failure as { context?: unknown }).context;
        if (response instanceof Response) { try { code = (await response.clone().json()).error ?? ""; } catch { /* unknown */ } }
        return { data: null, code };
      }
      return { data: data && typeof data === "object" ? data as Record<string, unknown> : null, code: "" };
    } catch { return { data: null, code: "network" }; }
  }, [userId]);
  // Uploads a file to a one-time signed URL the Edge function issued. Returns true only when Storage accepted the file.
  const upload = useCallback(async (bucket: string, path: string, token: string, file: File): Promise<boolean | "stale"> => {
    const actor = userId;
    try {
      const client = await getAccountBoundSupabaseClient(actor);
      const { error } = await client.storage.from(bucket).uploadToSignedUrl(path, token, file, { contentType: file.type });
      if (account.current !== actor) return "stale";
      return !error;
    } catch { return false; }
  }, [userId]);
  return { invoke, upload, account };
}
