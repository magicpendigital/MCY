import { msg } from "../../i18n";
import { useFlow } from "../../mobile";
import { useDemo } from "../../app/state";
import { aiPracticeOffered, hasCheckinBaseline, showsGuestJournal } from "../../app/predicates";
import { Action } from "../../app/ui/controls";
import { useRoutes } from "../../app/navigation";
import { CHECKIN_LESSONS_EVENT, CHECKIN_SAVE_EVENT } from "../../app/events";
import { hasStoredAuthSession } from "../../backend/supabase";
import { checkinSaveFailed } from "../../app/checkinRecord";
import { checkinCanSave } from "./checkinSave";

// X0 (plan 2026-11-29, mock approved by the Owner 29/11): one main button and one secondary. "Lưu bằng tài khoản" left
// the footer (a guest is invited only after saving), and "Bỏ qua ghi nhận cơ thể" is a link in the screen body.
export function CheckinFooter() {
  const flow = useFlow();
  const routes = useRoutes();
  const { state, update } = useDemo();
  const locale = state.locale;
  const browseFreeLessons = () => {
    update({ dialogueChoice: null, dialogueText: "", unrecognizedText: "", aiConversation: [], aiPending: false, aiError: "", checkinBaselineReady: hasCheckinBaseline(state), checkinNotice: null });
    flow.push(routes.discover);
  };
  // D1-1: the screen saves the check-in first when there is something new to save, then opens Khám phá itself.
  const openLessons = () => { if (window.dispatchEvent(new Event(CHECKIN_LESSONS_EVENT, { cancelable: true }))) browseFreeLessons(); };
  // The screen owns the save (its progress, errors and the invite after a device save); the footer only asks for it.
  const restoringAccount = !state.signedIn && !showsGuestJournal(state, hasStoredAuthSession());
  const retry = state.signedIn && Boolean(state.pendingCheckinPayload);
  const failed = checkinSaveFailed(state);
  return <div className={failed ? "mcy-flow-footer single mcy-checkin-footer mcy-checkin-footer-failed" : "mcy-flow-footer single mcy-checkin-footer"}>
    {state.signedIn && aiPracticeOffered(state)
      ? <><Action onClick={() => { update({ checkinBaselineReady: hasCheckinBaseline(state) }); flow.push(routes.dailyPractice); }}>{locale === "en-US" ? "Choose today's practice with AI" : "Chọn buổi hôm nay cùng AI"}</Action><button className="mcy-quiet-link" onClick={openLessons}>{msg(locale, "checkin.guest.find")}</button></>
      : <Action onClick={openLessons}>{msg(locale, "checkin.guest.find")}</Action>}
    <div className="mcy-checkin-footer-options"><button className="mcy-checkin-save" disabled={!checkinCanSave(state) || restoringAccount} onClick={() => window.dispatchEvent(new Event(CHECKIN_SAVE_EVENT))}>{retry ? (locale === "en-US" ? "Retry the previous record" : "Thử lại bản ghi trước") : msg(locale, "checkin.saveOnly")}</button>{failed && <button className="mcy-checkin-unsaved" onClick={browseFreeLessons}>{msg(locale, "checkin.lessonsUnsaved")}</button>}</div>
  </div>;
}
