import type { DemoState } from "../../app/model";
import { claimChutSessionCount, type ChutRun } from "../../chut/chutRun";
import { recordSession, updateChutMemory } from "../../chut/chutMemory";
import { localDay, recordPractice, type PracticeEntry } from "../../chut/practiceLog";
import { chutAccountEntry } from "../../chut/practiceSync";
import { practiceSyncEligible, sendPracticeRows } from "../../chut/usePracticeSync";
import { chutRunSource, trackMeasure } from "../../measure/measure";
import { newId } from "../../compat";

// X3: the practice row recorded for each run, so the answer given afterwards is saved under the same id.
export const recordedRuns = new Map<number, { entry: PracticeEntry; recordedAt: string }>();

// Counts a finished run once, whichever way the learner leaves it: the end screen, or "Đổi vùng" after at least one clip.
// A run with at least one clip watched goes to the device practice log (no area for a signed-in learner without the
// feedback consent). Returns false when this run was already counted or has no result.
export function countChutRun(run: ChutRun | null, state: DemoState): boolean {
  if (!claimChutSessionCount()) return false;
  updateChutMemory(recordSession);
  const finished = run?.result;
  if (run && finished && finished.watched >= 1) {
    const areasAllowed = !state.signedIn || state.saveFeedbackConsent;
    // CL1: a short version (rule R2) is marked on this device only; the account row never carries it.
    const entry: PracticeEntry = { id: newId(), day: localDay(), regionId: areasAllowed ? run.regionId : null, watched: finished.watched, total: Math.max(finished.total, finished.watched), seconds: Math.max(0, Math.round(finished.seconds)), ...(run.short ? { short: true as const } : {}) };
    const recordedAt = new Date().toISOString();
    recordPractice(entry);
    trackMeasure("lesson_complete", { source: chutRunSource(run) });
    recordedRuns.set(run.id, { entry, recordedAt });
    // X3: signed in with the wellbeing-data consent, the session goes to the account now; the answer follows.
    if (practiceSyncEligible(state)) sendPracticeRows(state.userId, [chutAccountEntry(entry, null, recordedAt)]);
  }
  return true;
}
