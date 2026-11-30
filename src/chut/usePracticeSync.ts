import { useEffect, useSyncExternalStore } from "react";
import type { DemoState } from "../app/model";
import { sendLearnerPractice } from "../backend/learnerPractice";
import { accountSyncVersion, journalSyncBlocked, subscribeAccountSync } from "../sync/accountSync";
import {
  accountPracticeEntries, clearAccountPractice, clearPracticeOutbox, flushPracticeOutbox, loadAccountPractice, practiceSyncVersion,
  PRACTICE_SYNC_ENABLED, queuePractice, subscribePracticeSync, type AccountPracticeEntry,
} from "./practiceSync";

// X3 wiring: who may send (signed in, wellbeing-data consent, backend ready) and the effects that read the account copy
// and send the outbox, again whenever the network comes back. R3: an explicit "Lưu vào tài khoản · Đang tắt" stops it too.
export function practiceSyncEligible(state: Pick<DemoState, "signedIn" | "saveFeedbackConsent" | "userId" | "backendStatus">): state is { signedIn: true; saveFeedbackConsent: true; userId: string; backendStatus: "ready" } {
  return PRACTICE_SYNC_ENABLED && state.signedIn && state.saveFeedbackConsent && Boolean(state.userId) && state.backendStatus === "ready" && !journalSyncBlocked(state.userId);
}

export function practiceStorage(): Storage | null {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}

/** Queues rows for this account and tries to send them now. */
export function sendPracticeRows(userId: string, rows: readonly (AccountPracticeEntry | null)[]) {
  const valid = rows.filter((row): row is AccountPracticeEntry => Boolean(row));
  if (!valid.length) return;
  queuePractice(userId, valid, practiceStorage());
  void flushPracticeOutbox(userId, sendLearnerPractice, practiceStorage());
}

/** Re-renders when a status or the account copy changes. */
export function usePracticeSyncVersion(): number {
  return useSyncExternalStore(subscribePracticeSync, practiceSyncVersion, practiceSyncVersion);
}

/** The account copy for the signed-in learner with consent (null while unknown), keeping it fresh for this run. */
export function useAccountPractice(state: Pick<DemoState, "signedIn" | "saveFeedbackConsent" | "userId" | "backendStatus">): AccountPracticeEntry[] | null {
  usePracticeSyncVersion();
  useSyncExternalStore(subscribeAccountSync, accountSyncVersion, accountSyncVersion);
  const eligible = practiceSyncEligible(state);
  const userId = eligible ? state.userId : null;
  const waitingForBackend = state.backendStatus === "loading";
  const withdrawnFor = state.signedIn && state.userId && !state.saveFeedbackConsent && state.backendStatus === "ready" ? state.userId : null;
  useEffect(() => {
    if (waitingForBackend) return;
    if (withdrawnFor) clearPracticeOutbox(withdrawnFor, practiceStorage());
    if (!userId) { clearAccountPractice(); return; }
    const sync = () => {
      void flushPracticeOutbox(userId, sendLearnerPractice, practiceStorage());
      void loadAccountPractice(userId, sendLearnerPractice);
    };
    sync();
    window.addEventListener("online", sync);
    return () => window.removeEventListener("online", sync);
  }, [userId, waitingForBackend, withdrawnFor]);
  return userId ? accountPracticeEntries(userId) : null;
}
