import type { SyncStatus } from "../chut/practiceSync";

// D1-3b (board approved by the Owner 24/12/2026): the one line on the pain screen after "Khó chịu hơn" on a video lesson.
// It says where the answer really is, and nothing when it was not saved. Pure (tests/reflection-notice.test.mjs).
export type ReflectionNotice = "account" | "queued" | "device" | "session";

/** `queued`: the row is really in this device's outbox. A status alone does not prove that when storage is blocked. */
export function reflectionNotice(input: { guest: boolean; devicePersistent: boolean; eligible: boolean; status: SyncStatus; queued: boolean }): ReflectionNotice | null {
  if (input.guest) return input.devicePersistent ? "device" : "session";
  if (!input.eligible || input.status === "local") return null;
  if (input.status === "saved") return "account";
  return input.queued ? "queued" : "session";
}
