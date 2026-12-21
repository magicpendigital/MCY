import { useCallback, useRef } from "react";
import { getAccountBoundSupabaseClient } from "../backend/supabase";
import { announceStaffMfa } from "./staffMfa";
import { announceAgreementRequired } from "./teacherAgreementApi";

// body: the refusal's JSON body when the function sent one (for example confirmationRequired, provider, modelId); never a
// success payload. Callers that only read `code` are unchanged.
export type ControlPlaneResult = { data: Record<string, unknown> | null; code: string; body?: Record<string, unknown> | null };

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
        let errorBody: Record<string, unknown> | null = null;
        const response = (failure as { context?: unknown }).context;
        if (response instanceof Response) {
          try {
            const parsed: unknown = await response.clone().json();
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
              errorBody = parsed as Record<string, unknown>;
              code = typeof errorBody.error === "string" ? errorBody.error : "";
            }
          } catch { /* unknown */ }
        }
        if (account.current !== actor) return { data: null, code: "stale" };
        // B10: a refusal for an unverified session opens the code screen over the panel (the panel keeps its state).
        announceStaffMfa(code);
        // TM10: a teacher write refused by the media agreement guard; the teacher page re-reads the agreement and turns read-only.
        announceAgreementRequired(code);
        return { data: null, code, body: errorBody };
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
