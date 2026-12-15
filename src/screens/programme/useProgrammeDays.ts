import { useEffect, useState } from "react";
import { buildProgrammeDay, PROGRAMME_DAYS, type ProgrammeDay } from "../../chut/programme";

/** The seven days resolved against the loaded catalogue (real clips and durations), or null until it has loaded or when it
 * could not be loaded: the screens then show the day names without minutes. Never an error for the learner. */
export function useProgrammeDays(): (ProgrammeDay | null)[] | null {
  const [days, setDays] = useState<(ProgrammeDay | null)[] | null>(null);
  useEffect(() => {
    let active = true;
    void import("../../courses/contentSnapshot").then(async snapshot => {
      const { courses } = await snapshot.loadCatalog();
      if (!active) return;
      setDays(Array.from({ length: PROGRAMME_DAYS }, (_, index) => buildProgrammeDay(courses, index + 1)));
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);
  return days;
}
