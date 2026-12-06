/** The Edge turn deadline is 120 s (3 attempts, 40 s per call); the client waits a little longer, then silently keeps
 * the rule-based suggestion (board AI11). setTimeout, not AbortSignal.timeout (iOS 15, INC-001). */
export const CLIENT_TURN_TIMEOUT_MS = 125_000;

/** Starts the client-side guard for one assistant turn. `onExpire` runs once after `ms` unless the returned stop
 * function is called first (the turn ended). */
export function startTurnGuard(onExpire: () => void, ms: number = CLIENT_TURN_TIMEOUT_MS): () => void {
  const id = setTimeout(onExpire, ms);
  return () => clearTimeout(id);
}
