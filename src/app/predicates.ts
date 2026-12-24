import { CONSENT_POLICY_VERSIONS } from "../backend/learnerData";
import { rememberedPace } from "../practice/feedbackMemory";
import type { DemoState } from "./model";
import { AI_CLIENT_ENABLED } from "./aiClientGate";

export function latestFeedback(state: DemoState) {
  return rememberedPace(state.history, state.saveFeedbackConsent && state.rememberPace && state.usePreviousFeedback);
}

export function hasCurrentAiConsent(state: DemoState) {
  return state.aiConsent
    && state.consentPolicyVersions.ai_processing === CONSENT_POLICY_VERSIONS.ai_processing;
}
// D1-6 (Owner 24/12, board D1-6, E3): the AI and news choices are not offered while AI is off in this release and until the
// privacy policy describes the news emails. Hiding a choice must never take away the way to withdraw it, so a person whose
// account holds the grant (or whose draft still has it on) keeps seeing it.
export const NEWS_CONSENT_OFFERED: boolean = false;
export function showsOptionalConsent(purpose: "ai_processing" | "marketing", state: Pick<DemoState, "consentBaseline" | "aiConsent" | "marketingConsent">) {
  if (purpose === "ai_processing") return AI_CLIENT_ENABLED || state.consentBaseline.ai_processing || state.aiConsent;
  return NEWS_CONSENT_OFFERED || state.consentBaseline.marketing || state.marketingConsent;
}
export function isCheckinAuthReturn(destination: string) {
  return destination === "discover" || destination === "dialogue";
}
export function normalizeAuthDestination(destination: string) {
  return destination === "dialogue" ? "discover" : destination;
}
// The pilot server refuses to rank practice for reported discomfort, tiredness or an unclear body state (practiceContract.eligibleSessions), so the
// AI path is not offered then: the learner would only get a refusal. Browsing the free lessons stays available.
export function aiPracticeOffered(state: Pick<DemoState, "aiCapability" | "bodyStatus">) {
  return AI_CLIENT_ENABLED && state.aiCapability === "ready" && state.bodyStatus !== "reported" && state.bodyStatus !== "uncertain" && state.bodyStatus !== "tired" && state.bodyStatus !== "uncomfortable";
}
export function hasCheckinBaseline(state: Pick<DemoState, "bodyStatus">) {
  return state.bodyStatus !== null && state.bodyStatus !== "skipped";
}
// The device's guest journal belongs to settled guest mode only. It is hidden, and a check-in is never saved to it,
// while a session is being restored, and also when a stored sign-in could not be restored ("error"): that person is
// an account holder, so their entry must not land silently in the device journal and then vanish once they sign in.
// `storedAuthSession` is hasStoredAuthSession() from the caller (kept as a parameter so this stays pure).
export function showsGuestJournal(state: Pick<DemoState, "signedIn" | "backendStatus">, storedAuthSession: boolean) {
  if (state.signedIn || state.backendStatus === "loading") return false;
  return !storedAuthSession || state.backendStatus === "ready";
}
// PL-01 (Owner-approved board 20/12/2026): the check-in shows the approved stop sentence when the learner picked "Đau nhức"
// (stored level "Nhiều") on any area, or the overall state "Khó chịu". "Vừa" (an older record's "Mỏi khá nhiều"), "Nhẹ",
// "Mệt" and the rest do not. It reads only what is on screen: nothing is stored, sent or counted. The result says where
// the notice belongs: under the area list, or under the overall states.
export function checkinPainNotice(state: Pick<DemoState, "bodyStatus" | "preObservations">): "region" | "status" | null {
  if (state.preObservations.some(item => item.level === "Nhiều")) return "region";
  return state.bodyStatus === "uncomfortable" ? "status" : null;
}
