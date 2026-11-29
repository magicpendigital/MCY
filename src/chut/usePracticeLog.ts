import { useSyncExternalStore } from "react";
import { loadPracticeLog, subscribePracticeLog, type PracticeEntry } from "./practiceLog";

/** The device practice log, re-rendering when a session is recorded or the log is cleared. */
export function usePracticeLog(): PracticeEntry[] {
  return useSyncExternalStore(subscribePracticeLog, () => loadPracticeLog(), () => loadPracticeLog());
}
