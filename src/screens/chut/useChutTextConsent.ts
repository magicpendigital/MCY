import { useRef, useState } from "react";
import { newId } from "../../compat";
import { clientChannel, getAccountBoundSupabaseClient } from "../../backend/supabase";
import { saveAiFreeTextConsentEvent } from "../../backend/learnerData";
import { useDemo } from "../../app/state";
import { useLearnerContinuation } from "../../app/useLearnerContinuation";
import { AI_FREE_TEXT_CONSENT_VERSION } from "../../../supabase/functions/_shared/aiFreeTextConsent";

/**
 * Slice U3 (board AI7): records the learner's answer on the separate ai_free_text consent through record_my_consent
 * (grant, a "Không" that is a decline, or a withdrawal from Quyền riêng tư), then updates the local copy of the state the
 * capability reported. Nothing about age is sent: the 16+ line is part of the consent text only. Resolves true when saved.
 */
export function useChutTextConsent() {
  const { state, setState } = useDemo();
  const captureContinuation = useLearnerContinuation();
  const writing = useRef(false);
  const [pending, setPending] = useState(false);
  const save = async (granted: boolean): Promise<boolean> => {
    const userId = state.userId;
    const consent = state.chutText?.consent;
    if (writing.current || !state.signedIn || !userId || !consent) return false;
    const next = granted ? "granted" : consent.state === "granted" || consent.state === "stale" || consent.state === "withdrawn" ? "withdrawn" : "declined";
    writing.current = true;
    setPending(true);
    const current = captureContinuation();
    try {
      const client = await getAccountBoundSupabaseClient(userId);
      if (!current()) return false;
      await saveAiFreeTextConsentEvent(client, granted, newId(), clientChannel());
      if (!current()) return false;
      const at = new Date().toISOString();
      setState(previous => current(previous) && previous.chutText
        ? { ...previous, chutText: { ...previous.chutText, consent: { state: next, at, policyVersion: AI_FREE_TEXT_CONSENT_VERSION } }, chutTextNotice: granted ? "granted" : "withdrawn" }
        : previous);
      return true;
    } catch {
      if (current()) setState(previous => current(previous) ? { ...previous, chutTextNotice: "error" } : previous);
      return false;
    } finally {
      writing.current = false;
      setPending(false);
    }
  };
  return { pending, save };
}
