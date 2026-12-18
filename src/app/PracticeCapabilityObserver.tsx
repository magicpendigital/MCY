import { useEffect, useRef } from "react";
import { getSupabaseClient } from "../backend/supabase";
import { parseFreeTierTestCapability } from "../../supabase/functions/_shared/aiFreeTierConsent";
import { PRACTICE_CAPABILITY_BODY, readPracticeCapability } from "../practice/layer2Client";
import type { DemoState } from "./model";
import { useDemo } from "./state";
import { AI_CLIENT_ENABLED } from "./aiClientGate";

export function PracticeCapabilityObserver() {
  const { state, setState } = useDemo();
  const user = useRef(state.userId); user.current = state.userId;
  useEffect(() => {
    const actor = state.userId;
    // B12 (Owner 19/12): with the AI client off nothing is asked; the state reads as "AI off", exactly as for a guest.
    if (!AI_CLIENT_ENABLED || !actor || !state.signedIn) { setState(p => ({ ...p, aiCapability: "disabled", aiPracticeContract: null, aiFreeTier: null, aiFreeTierNotice: null })); return; }
    const controller = new AbortController();
    // U4: a re-check keeps the last confirmed contract until the new answer arrives, so a request sent meanwhile never
    // falls back to a v1 body against a v2 server. Sign-out (above) and the new answer replace it.
    setState(p => ({ ...p, aiCapability: "checking" }));
    void (async () => {
      let capability: DemoState["aiCapability"] = "disabled";
      let contract: DemoState["aiPracticeContract"] = null;
      // AI6: only a pilot member with the gate open receives freeTierTest; anything malformed reads as "no test mode".
      let freeTier: DemoState["aiFreeTier"] = null;
      try {
        const client = await getSupabaseClient();
        if (controller.signal.aborted || user.current !== actor) return;
        // U4: ask for layer 2; a server that only knows v1 still answers v1 and the client keeps the v1 flow.
        const response = await client?.functions.invoke("mcy-ai-assistant", { signal: controller.signal, body: PRACTICE_CAPABILITY_BODY });
        ({ capability, contract } = readPracticeCapability(response?.data, Boolean(response?.error)));
        if (!response?.error) freeTier = parseFreeTierTestCapability(response?.data?.freeTierTest);
      } catch { /* fail closed, no provider request */ }
      if (!controller.signal.aborted && user.current === actor) setState(p => p.userId === actor ? { ...p, aiCapability: capability, aiPracticeContract: contract, aiFreeTier: freeTier, aiFreeTierNotice: null } : p);
    })();
    return () => controller.abort();
  }, [state.userId, state.signedIn, state.aiConsent, setState]);
  return null;
}
