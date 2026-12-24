import { msg } from "../../i18n";
import { useFlow, useKeyboard } from "../../mobile";
import { useDemo } from "../../app/state";
import { savedGuestReflectionState, savedReflectionState } from "../../app/reflectionSave";
import { showsGuestJournal } from "../../app/predicates";
import { hasStoredAuthSession } from "../../backend/supabase";
import { Action } from "../../app/ui/controls";
import { useRoutes } from "../../app/navigation";
import { newId } from "../../compat";
import { localDay } from "../../chut/practiceLog";
import { lessonAccountEntry, outcomeCode } from "../../chut/practiceSync";
import { practiceSyncEligible, sendPracticeRows } from "../../chut/usePracticeSync";

export function ReflectionFooter() {
  const flow = useFlow();
  const routes = useRoutes();
  const keyboard = useKeyboard();
  const { state, setState } = useDemo();
  const locale = state.locale;
  const save = (skip: boolean) => {
    keyboard.hide();
    const recordedAt = new Date();
    // X3: a course lesson marked as practised goes to the account as a date and the answer only (no note, no areas).
    const practiceId = newId();
    if (practiceSyncEligible(state)) sendPracticeRows(state.userId, [lessonAccountEntry(practiceId, localDay(recordedAt), skip ? "skipped" : outcomeCode(state.outcome), recordedAt.toISOString())]);
    setState(previous => showsGuestJournal(previous, hasStoredAuthSession()) ? savedGuestReflectionState(previous, skip, recordedAt) : savedReflectionState(previous, skip, recordedAt, practiceId));
    flow.replace(routes.sync);
  };
  return <div className="mcy-flow-footer"><button className="mcy-quiet-link" onClick={() => save(true)}>{msg(locale, "reflection.skip")}</button><Action onClick={() => save(false)}>{msg(locale, "reflection.save")}</Action></div>;
}
