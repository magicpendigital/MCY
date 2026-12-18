import { useEffect, useRef } from "react";
import { getSupabaseClient } from "../backend/supabase";
import { CHUT_TEXT_CAPABILITY_BODY, CHUT_TEXT_FUNCTION, parseChutTextCapability } from "../chut/chutTextAssist";
import { hasCurrentAiConsent } from "./predicates";
import { useDemo } from "./state";
import { AI_CLIENT_ENABLED } from "./aiClientGate";

/**
 * Slice U3 (boards AI7/AI8): asks the server once per account and ai_processing consent whether the "Viết cho Chút" box may
 * be offered (chut-intent-1 capability, which also reports the learner's ai_free_text consent). Guests, learners without
 * current AI consent and any failure read as "no box": the card stays exactly as before. Sends no learner text.
 */
export function ChutTextCapabilityObserver() {
  const { state, setState } = useDemo();
  const user = useRef(state.userId); user.current = state.userId;
  const consentCurrent = hasCurrentAiConsent(state);
  useEffect(() => {
    const actor = state.userId;
    // B12 (Owner 19/12): with the AI client off no capability call is made and no box is offered.
    if (!AI_CLIENT_ENABLED || !actor || !state.signedIn || !consentCurrent) { setState(p => p.chutText ? { ...p, chutText: null, chutTextNotice: null } : p); return; }
    const controller = new AbortController();
    void (async () => {
      let capability = null;
      try {
        const client = await getSupabaseClient();
        if (controller.signal.aborted || user.current !== actor) return;
        const response = await client?.functions.invoke(CHUT_TEXT_FUNCTION, { signal: controller.signal, body: CHUT_TEXT_CAPABILITY_BODY });
        if (!response?.error) capability = parseChutTextCapability(response?.data);
      } catch { /* fail closed: no box */ }
      if (!controller.signal.aborted && user.current === actor) setState(p => p.userId === actor ? { ...p, chutText: capability } : p);
    })();
    return () => controller.abort();
  }, [state.userId, state.signedIn, consentCurrent, setState]);
  return null;
}
