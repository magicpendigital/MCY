import { useRef, useState } from "react";
import { clientChannel, getAccountBoundSupabaseClient } from "../../backend/supabase";
import { saveAiFreeTierConsentEvent } from "../../backend/learnerData";
import { AI_FREE_TIER_CONSENT_PURPOSE } from "../../../supabase/functions/_shared/aiFreeTierConsent";
import { sendConsentInOrder, withConsentTimeLimit } from "../../backend/consentTimeLimit";
import { useDemo } from "../../app/state";
import { useLearnerContinuation } from "../../app/useLearnerContinuation";
import { withFreeTierChoice } from "./aiFreeTier";

/**
 * AI6: records the learner's answer on the Gemini free-tier test consent (grant, first decline or withdrawal)
 * through record_my_consent, then updates the local state and the one-shot result line. Resolves true when saved.
 */
export function useFreeTierConsent() {
  const { state, setState } = useDemo();
  const captureContinuation = useLearnerContinuation();
  const writing = useRef(false);
  const [pending, setPending] = useState(false);
  const save = async (granted: boolean): Promise<boolean> => {
    const userId = state.userId;
    const freeTier = state.aiFreeTier;
    if (writing.current || !state.signedIn || !userId || !freeTier) return false;
    const withdrawing = !granted && freeTier.consent.state === "granted";
    writing.current = true;
    setPending(true);
    const current = captureContinuation();
    try {
      await withConsentTimeLimit(async expired => {
        const client = await getAccountBoundSupabaseClient(userId);
        await sendConsentInOrder(userId, AI_FREE_TIER_CONSENT_PURPOSE, granted, () => !expired() && current(), (choice, key) => saveAiFreeTierConsentEvent(client, choice, key, clientChannel()));
      });
      if (!current()) return false;
      const now = new Date().toISOString();
      setState(previous => current(previous) && previous.aiFreeTier
        ? { ...previous, aiFreeTier: withFreeTierChoice(previous.aiFreeTier, granted, now), aiFreeTierNotice: granted ? "granted" : withdrawing ? "withdrawn" : "declined" }
        : previous);
      return true;
    } catch {
      if (current()) setState(previous => current(previous) ? { ...previous, aiFreeTierNotice: "error" } : previous);
      return false;
    } finally {
      writing.current = false;
      setPending(false);
    }
  };
  return { pending, save };
}
