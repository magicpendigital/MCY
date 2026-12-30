import { useEffect, useRef, useState } from "react";
import { useFlow } from "../../mobile";
import { useDemo } from "../../app/state";
import { isCheckinAuthReturn, normalizeAuthDestination } from "../../app/predicates";
import { checkinCanSave } from "../checkin/checkinSave";
import { useLearnerContinuation } from "../../app/useLearnerContinuation";
import { persistConsentChanges, persistCurrentCheckin } from "../../app/persistence";
import { CHECKIN_SAVE_TIMEOUT_MS } from "../../app/checkinRecord";
import { finishAtAuthDestination, useRoutes } from "../../app/navigation";
import { Action } from "../../app/ui/controls";
import { consentSwitchesFromSaved } from "../../backend/learnerData";
import { CONSENT_READBACK_ERROR } from "../../backend/consentPersistence";
import { msg } from "../../i18n";

const CHECKIN_NOT_SAVED = "Lựa chọn của bạn đã lưu, nhưng check-in thì chưa. Bạn bấm “Xác nhận chuyển nháp” để thử lại nhé.";

export function ConsentFooter() {
  const flow = useFlow();
  const routes = useRoutes();
  const { state, setState } = useDemo();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const actor = useRef({ id: state.userId, signedIn: state.signedIn, generation: 0 });
  const retryKeys = useRef(new Map<string, string>());
  const captureContinuation = useLearnerContinuation();
  if (actor.current.id !== state.userId || actor.current.signedIn !== state.signedIn) actor.current = { id: state.userId, signedIn: state.signedIn, generation: actor.current.generation + 1 };
  useEffect(() => () => { actor.current.generation++; }, []);
  const hasTransferDraft = state.onboardingComplete && isCheckinAuthReturn(state.authReturnTo) && checkinCanSave(state);
  const continueNext = async (discardDraft = false) => {
    if (!state.termsAccepted || !state.privacyAccepted || saving) return;
    setSaving(true);
    setError("");
    const expectedUserId = state.userId, expectedSignedIn = state.signedIn, generation = actor.current.generation;
    const continuation = captureContinuation();
    const current = () => continuation() && actor.current.id === expectedUserId && actor.current.signedIn === expectedSignedIn && actor.current.generation === generation;
    try {
      const saved = await persistConsentChanges(state, "onboarding", retryKeys.current);
      if (!current()) return;
      if (saved.hasUnsettledWrites) {
        setState(previous => continuation(previous) ? { ...previous, consentBaseline: saved.consents, consentPolicyVersions: saved.policyVersions } : previous);
        setError("Một lần ghi quyền chưa được xác nhận. Lựa chọn trên màn hình vẫn là nháp; chọn Tiếp tục để đối chiếu lại trước khi đổi quyền hoặc đi tiếp.");
        return;
      }
      setState(previous => !continuation(previous) || previous.userId !== expectedUserId || previous.signedIn !== expectedSignedIn ? previous : ({
        ...previous,
        consentBaseline: saved.consents,
        consentPolicyVersions: saved.policyVersions,
        ...consentSwitchesFromSaved(saved.consents, saved.policyVersions),
        ...(discardDraft ? { preObservations: [], regions: [], bodyStatus: null, energy: null, pendingCheckinIdempotencyKey: null, pendingCheckinPayload: null, savedCheckin: null } : {}),
      }));
      if (!saved.matchesRequested) { setError("Quyền dữ liệu đã thay đổi. Kiểm tra và chọn lại trước khi tiếp tục."); return; }
      if (state.onboardingComplete) {
        if (!discardDraft && isCheckinAuthReturn(state.authReturnTo) && state.saveFeedbackConsent && checkinCanSave(state)) {
          try {
            await persistCurrentCheckin({ ...state, consentBaseline: saved.consents, consentPolicyVersions: saved.policyVersions, privacyAccepted: true }, setState, "practice_preparation", current, CHECKIN_SAVE_TIMEOUT_MS);
          } catch {
            // The choices are stored by now; only the check-in that goes with them is not.
            if (current()) setError(CHECKIN_NOT_SAVED);
            return;
          }
        }
        if (!current()) return;
        const destination = discardDraft ? (isCheckinAuthReturn(state.authReturnTo) ? "discover" : "home") : normalizeAuthDestination(state.authReturnTo);
        finishAtAuthDestination(flow, routes, destination);
      } else flow.replace(routes.onboarding);
    } catch (cause) {
      if (!current()) return;
      // Codes such as "account_changed" and server messages are not for the learner: the sentence the app already uses.
      setError(cause instanceof Error && cause.message === CONSENT_READBACK_ERROR ? cause.message : msg(state.locale, "chut.consent.error"));
    } finally {
      setSaving(false);
    }
  };
  // With check-in saving switched off the button is no longer the one that sentence names.
  const shown = error === CHECKIN_NOT_SAVED && !state.saveFeedbackConsent ? "" : error;
  return <div className="mcy-flow-footer mcy-consent-footer">
    {shown && <div className="mcy-consent-footer-error" role="alert">{shown === CHECKIN_NOT_SAVED || shown === msg(state.locale, "chut.consent.error") ? shown : `Chưa lưu được lựa chọn: ${shown}`}</div>}
    <Action disabled={!state.termsAccepted || !state.privacyAccepted || saving} onClick={() => { void continueNext(); }}>{saving ? "Đang lưu lựa chọn…" : hasTransferDraft ? state.saveFeedbackConsent ? "Xác nhận chuyển nháp" : "Tiếp tục với nháp trong phiên" : "Tiếp tục"}</Action>
    {hasTransferDraft && <button className="mcy-quiet-link" disabled={!state.termsAccepted || !state.privacyAccepted || saving} onClick={() => { void continueNext(true); }}>Bỏ nháp</button>}
  </div>;
}
