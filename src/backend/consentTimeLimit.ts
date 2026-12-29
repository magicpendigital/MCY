import { newId } from "../compat";

/** How long a consent save may stay unanswered before the screen says so and lets the person try again. */
export const CONSENT_SAVE_TIMEOUT_MS = 15_000;

/**
 * Runs a consent save with a time limit (also covers a session refresh that hangs before anything is sent). After the limit
 * the call rejects; work must ask expired() before it sends a write, so a late answer never starts one. A write already sent
 * may still arrive on the server, so the message after a timeout must not claim that nothing was saved for certain.
 * Plain setTimeout: AbortSignal.timeout needs iOS 16.
 */
export async function withConsentTimeLimit<T>(work: (expired: () => boolean) => Promise<T>): Promise<T> {
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { timedOut = true; reject(new Error("consent_save_timeout")); }, CONSENT_SAVE_TIMEOUT_MS);
  });
  try {
    return await Promise.race([work(() => timedOut), limit]);
  } finally {
    clearTimeout(timer);
  }
}

// Switch writes sent and not answered yet, per account and purpose. Module level: leaving the screen does not forget them.
const unanswered = new Map<string, { granted: boolean; key: string }>();

/**
 * Sends one choice made on a consent switch. If an earlier write for the same purpose is still unanswered (the time limit
 * gave up on it), that exact event, under its key, is sent again first: otherwise it could arrive after the new choice, count
 * as a newer event and undo a withdrawal. The server records one event per key. A failed replay sends nothing further.
 */
export async function sendConsentInOrder(userId: string, purpose: string, granted: boolean, mayWrite: () => boolean, send: (granted: boolean, key: string) => Promise<unknown>) {
  if (!mayWrite()) return;
  const slot = `${userId}|${purpose}`;
  const earlier = unanswered.get(slot);
  if (earlier) {
    await send(earlier.granted, earlier.key);
    if (unanswered.get(slot) === earlier) unanswered.delete(slot);
    if (earlier.granted === granted || !mayWrite()) return;
  }
  const entry = { granted, key: newId() };
  unanswered.set(slot, entry);
  try {
    await send(granted, entry.key);
  } finally {
    if (unanswered.get(slot) === entry) unanswered.delete(slot);
  }
}
