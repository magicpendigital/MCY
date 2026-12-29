import { useRef, useState } from "react";
import { clientChannel, getAccountBoundSupabaseClient } from "../../backend/supabase";
import { saveAiFreeTextConsentEvent } from "../../backend/learnerData";
import { sendConsentInOrder, withConsentTimeLimit } from "../../backend/consentTimeLimit";
import { useDemo } from "../../app/state";
import type { DemoState } from "../../app/model";
import { useLearnerContinuation } from "../../app/useLearnerContinuation";
import { chutTextPrivacyConsent } from "../../chut/chutTextAssist";
import { AI_FREE_TEXT_CONSENT_PURPOSE, AI_FREE_TEXT_CONSENT_VERSION } from "../../../supabase/functions/_shared/aiFreeTextConsent";

/** The learner's ai_free_text consent as far as this device knows: the capability answer, else the consent ledger. */
export function currentChutTextConsent(state: DemoState) {
  const ledger = state.consentBaseline as unknown as Record<string, unknown>;
  const versions = state.consentPolicyVersions as unknown as Record<string, unknown>;
  return chutTextPrivacyConsent({ signedIn: state.signedIn, capability: state.chutText, ledgerGranted: ledger[AI_FREE_TEXT_CONSENT_PURPOSE], ledgerVersion: versions[AI_FREE_TEXT_CONSENT_PURPOSE] });
}

/**
 * Slice U3 (board AI7): records the learner's answer on the separate ai_free_text consent through record_my_consent
 * (grant, a "Không" that is a decline, or a withdrawal from Quyền riêng tư), then updates the local copies: the capability
 * state when the box is offered, and the consent ledger copy (so the Privacy row stays right with AI off). Nothing about
 * age is sent: the 16+ line is part of the consent text only. Resolves true when saved.
 */
export function useChutTextConsent() {
  const { state, setState } = useDemo();
  const captureContinuation = useLearnerContinuation();
  const writing = useRef(false);
  const [pending, setPending] = useState(false);
  const save = async (granted: boolean): Promise<boolean> => {
    const userId = state.userId;
    const consent = currentChutTextConsent(state) ?? state.chutText?.consent ?? null;
    if (writing.current || !state.signedIn || !userId || (!consent && !state.chutText?.available)) return false;
    const before = consent?.state ?? "none";
    const next = granted ? "granted" : before === "granted" || before === "stale" || before === "withdrawn" ? "withdrawn" : "declined";
    writing.current = true;
    setPending(true);
    const current = captureContinuation();
    try {
      await withConsentTimeLimit(async expired => {
        const client = await getAccountBoundSupabaseClient(userId);
        await sendConsentInOrder(userId, AI_FREE_TEXT_CONSENT_PURPOSE, granted, () => !expired() && current(), (choice, key) => saveAiFreeTextConsentEvent(client, choice, key, clientChannel()));
      });
      if (!current()) return false;
      const at = new Date().toISOString();
      setState(previous => current(previous)
        ? {
            ...previous,
            chutText: previous.chutText ? { ...previous.chutText, consent: { state: next, at, policyVersion: AI_FREE_TEXT_CONSENT_VERSION } } : previous.chutText,
            consentBaseline: { ...previous.consentBaseline, [AI_FREE_TEXT_CONSENT_PURPOSE]: granted } as DemoState["consentBaseline"],
            consentPolicyVersions: granted ? { ...previous.consentPolicyVersions, [AI_FREE_TEXT_CONSENT_PURPOSE]: AI_FREE_TEXT_CONSENT_VERSION } as DemoState["consentPolicyVersions"] : previous.consentPolicyVersions,
            chutTextNotice: granted ? "granted" : "withdrawn",
          }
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
