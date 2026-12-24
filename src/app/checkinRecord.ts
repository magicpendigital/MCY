import type { CheckinPayload } from "../backend/learnerData";
import type { DemoState } from "./model";

// D1-1 (board approved by the Owner 24/12/2026): "Xem bài học" saves the check-in before it opens Khám phá, and the same
// choices are never written twice. Pure decisions only (tests/checkin-record.test.mjs); CheckinScreen does the writing.

/** What was already written from the draft on screen. `key` identifies the owner and the choices, not the time. */
export type SavedCheckin = { key: string; entryId: string };
/** The short confirmation on Khám phá; `at` lets it expire by itself wherever the learner went meanwhile. */
export type CheckinNotice = { kind: "device" | "account"; at: number };

export const CHECKIN_NOTICE_MS = 6000;

/** Null when there is nothing to record: no area and no overall state, or the feeling part was skipped. */
export function checkinKey(userId: string | null, payload: Pick<CheckinPayload, "bodyStatus" | "energyLevel" | "observations">): string | null {
  if (!payload.observations.length && (!payload.bodyStatus || payload.bodyStatus === "skipped")) return null;
  return JSON.stringify([userId ?? "guest", payload.bodyStatus, payload.energyLevel, payload.observations.map(item => [item.regionCode, item.state, item.level, item.note])]);
}

/**
 * "go": open Khám phá without writing. "save": write first. "wait": this very save is already running.
 * An account is written to only with the saving consent; a device only in settled guest mode, never while a stored
 * sign-in is being restored. A running "Chỉ ghi lại" (or an unanswered one for these choices) already covers them.
 */
export function lessonsStep(input: {
  key: string | null;
  savedKey: string | null;
  running: "record" | "lessons" | null;
  inFlightKey: string | null;
  signedIn: boolean;
  consent: boolean;
  guestJournal: boolean;
}): "go" | "save" | "wait" {
  if (input.running === "lessons") return "wait";
  if (input.running === "record" || !input.key || input.key === input.savedKey || input.key === input.inFlightKey) return "go";
  return (input.signedIn ? input.consent : input.guestJournal) ? "save" : "go";
}

/** "Chỉ ghi lại" after "Xem bài học" with the same choices: the record must still be there, and be today's, to count. */
export function alreadyRecordedToday(state: Pick<DemoState, "savedCheckin" | "signedIn" | "guestJournal" | "remoteCheckins">, key: string | null, today: string): boolean {
  const saved = state.savedCheckin;
  if (!key || !saved || saved.key !== key) return false;
  return (state.signedIn ? state.remoteCheckins : state.guestJournal).some(item => item.id === saved.entryId && item.date === today);
}

/** An account save that failed: the exact record is kept to retry, and the learner may go on without it. */
export function checkinSaveFailed(state: Pick<DemoState, "signedIn" | "pendingCheckinPayload" | "backendStatus">): boolean {
  return state.signedIn && Boolean(state.pendingCheckinPayload) && state.backendStatus !== "loading";
}

/** The request never got an answer (offline, dropped, timed out), as opposed to a refusal that has its own reason. */
export function isNetworkFailure(cause: unknown): boolean {
  return cause instanceof Error && /failed to fetch|load failed|networkerror|fetch failed|aborterror|timeouterror|timed out/i.test(`${cause.name}: ${cause.message}`);
}
