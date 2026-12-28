import { useEffect } from "react";
import { watchSavedLessons } from "../library/readingLibraryApi";
import { rearmReminder } from "../reminder/reminderDevice";
import { startNativeText } from "./nativeText";

/**
 * Once per start: the installed app's text settings and, if the learner switched it on, the practice reminder; on every
 * platform, keeping the reading lessons saved on this device in step with what is still switched on.
 */
export function AppStartTasks() {
  useEffect(() => {
    const stopText = startNativeText();
    const stopReading = watchSavedLessons();
    void rearmReminder();
    return () => { stopText(); stopReading(); };
  }, []);
  return null;
}
