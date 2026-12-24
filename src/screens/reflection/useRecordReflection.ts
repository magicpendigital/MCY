import { useFlow } from "../../mobile";
import { useRoutes } from "../../app/navigation";
import { useDemo } from "../../app/state";
import { savedGuestReflectionState, savedReflectionState } from "../../app/reflectionSave";
import { showsGuestJournal } from "../../app/predicates";
import { hasStoredAuthSession } from "../../backend/supabase";
import { newId } from "../../compat";
import { localDay } from "../../chut/practiceLog";
import { lessonAccountEntry, outcomeCode } from "../../chut/practiceSync";
import { practiceSyncEligible, sendPracticeRows } from "../../chut/usePracticeSync";

/** The one way a reflection is recorded, for the footer buttons and the pain link (D1-3b). Returns false without writing
 * once the reflection is no longer the current screen: a second tap while it slides away is not a second record. */
export function useRecordReflection(): (skip: boolean) => boolean {
  const flow = useFlow();
  const routes = useRoutes();
  const { state, setState } = useDemo();
  return skip => {
    if (flow.current.id !== routes.reflection.id) return false;
    const recordedAt = new Date();
    // X3: a course lesson marked as practised goes to the account as a date and the answer only (no note, no areas).
    const practiceId = newId();
    if (practiceSyncEligible(state)) sendPracticeRows(state.userId, [lessonAccountEntry(practiceId, localDay(recordedAt), skip ? "skipped" : outcomeCode(state.outcome), recordedAt.toISOString())]);
    setState(previous => showsGuestJournal(previous, hasStoredAuthSession()) ? savedGuestReflectionState(previous, skip, recordedAt) : savedReflectionState(previous, skip, recordedAt, practiceId));
    return true;
  };
}
