import { useEffect, useState, useSyncExternalStore } from "react";
import { ArrowRightIcon } from "@radix-ui/react-icons";
import { useFlow } from "../mobile";
import { useDemo } from "../app/state";
import { useRoutes } from "../app/navigation";
import type { DemoState } from "../app/model";
import { sendLearnerPractice } from "../backend/learnerPractice";
import { practiceStorage } from "../chut/usePracticeSync";
import {
  getGuestSaved, getLessonMemory, getSavedScope, MAX_SAVED_LESSONS, setGuestSaved, setSavedLessons, setSavedScope, useLessonMemory,
  type SavedLessonChange,
} from "../courses/lessonMemory";
import {
  ACCOUNT_SYNC_ENABLED, accountSyncVersion, addMergeToast, flushSavedOutbox, markSavedHere, mergeGuestSaved, pullSavedLessons, queueSavedChanges,
  subscribeAccountSync, takeMergeToast, whenFree,
} from "./accountSync";

// Bài đã lưu theo tài khoản, wiring at the app root (board R2c, Owner 1/12). Runs whatever screen is open (G5):
// sign-in switches the saved list to the account, sends waiting changes, reads the account list, merges the guest list
// once (Q1) and shows "Đã thêm n bài lưu trên máy này vào tài khoản" after those lessons reached the account; sign-out
// switches back to the guest list and removes the account list from this device (Q2).

/** The account the effects run for in this app run. */
let activeUserId: string | null = null;

export function useAccountSyncVersion(): number {
  return useSyncExternalStore(subscribeAccountSync, accountSyncVersion, accountSyncVersion);
}

export function savedAccountUserId(state: Pick<DemoState, "signedIn" | "userId" | "backendStatus">): string | null {
  return ACCOUNT_SYNC_ENABLED && state.signedIn && state.userId && state.backendStatus === "ready" ? state.userId : null;
}

/** "h***@gmail.com": enough to notice a wrong account, from the current session only, never stored. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return "";
  return `${email.slice(0, 1)}***${email.slice(at)}`;
}

/** Saving or unsaving while signed in also changes the account (the change waits here while offline). */
export function recordSavedLessonChange(change: SavedLessonChange | null) {
  if (!change || !ACCOUNT_SYNC_ENABLED) return;
  const owner = getSavedScope();
  if (!owner) return;
  queueSavedChanges(owner, [change], practiceStorage());
  if (activeUserId === owner) void flushSavedOutbox(owner, sendLearnerPractice, practiceStorage());
}

async function syncSaved(userId: string, alive: () => boolean): Promise<number> {
  const storage = practiceStorage();
  await whenFree(() => flushSavedOutbox(userId, sendLearnerPractice, storage));
  if (!alive()) return 0;
  const list = await pullSavedLessons(userId, sendLearnerPractice, storage, MAX_SAVED_LESSONS);
  if (!alive() || getSavedScope() !== userId) return 0;
  if (list) setSavedLessons(list);
  // Q1: the guest list joins the account once; offline it joins the cached list and goes when the network is back.
  const guest = getGuestSaved();
  if (guest.length) {
    const inAccount = new Set(getLessonMemory().saved.map(item => `${item.courseId}:${item.lessonId}`));
    markSavedHere(userId, guest.filter(item => inAccount.has(`${item.courseId}:${item.lessonId}`)), storage);
    const merged = mergeGuestSaved(guest, getLessonMemory().saved, MAX_SAVED_LESSONS);
    if (merged.added.length) {
      queueSavedChanges(userId, merged.added, storage);
      addMergeToast(userId, merged.added.length, storage);
      setSavedLessons(merged.list);
    }
    setGuestSaved(merged.left);
  }
  await whenFree(() => flushSavedOutbox(userId, sendLearnerPractice, storage));
  return alive() ? takeMergeToast(userId, storage) : 0;
}

export function SavedLessonsSync() {
  const { state } = useDemo();
  const [toast, setToast] = useState(0);
  const userId = savedAccountUserId(state);
  const signedOut = state.backendStatus === "ready" && (!state.signedIn || !ACCOUNT_SYNC_ENABLED);
  useEffect(() => {
    if (signedOut) { activeUserId = null; setSavedScope(null); return; }
    if (!userId) return;
    activeUserId = userId;
    setSavedScope(userId);
    let alive = true;
    const run = () => { void syncSaved(userId, () => alive && activeUserId === userId).then(count => { if (count) setToast(count); }); };
    run();
    window.addEventListener("online", run);
    return () => { alive = false; window.removeEventListener("online", run); };
  }, [userId, signedOut]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(0), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  if (!toast) return null;
  return <div className="mcy-saved-toast" role="status" data-testid="saved-merge-toast"><span aria-hidden="true">✓</span>{`Đã thêm ${toast} bài lưu trên máy này vào tài khoản`}</div>;
}

/** Hành trình: "Bài đã lưu (n)" opens the full list (Q5). Hidden while the list is empty. */
export function SavedLessonsJourneyRow() {
  const flow = useFlow();
  const routes = useRoutes();
  const memory = useLessonMemory();
  if (!memory.saved.length) return null;
  return <button type="button" className="mcy-saved-journey" data-testid="journey-saved-lessons" onClick={() => flow.push(routes.savedLessons)}>
    <strong>{`Bài đã lưu (${memory.saved.length})`}</strong><ArrowRightIcon aria-hidden="true" />
  </button>;
}
