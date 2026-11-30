// X2b (plan 2026-11-30-x2-invite-open-count, Owner approved 30/11): when the app opens from an invite link that carries
// a kind (s1/s4) and a code, tell the public Edge function `invite-open` once per device and code. Fire and forget:
// the sequence never waits for it and every failure is ignored. Sends only the topic, kind and code; nothing about the
// person opening or the sender. Type-only imports so Node unit tests can load this file.

import type { InviteOpenBody } from "./inviteLink";

/** Kill switch: false stops every call (the link keeps opening the sequence). */
export const INVITE_OPEN_COUNT_ENABLED = true;

const STORAGE_KEY = "mcy.invite.opened.v1";
const MAX_CODES = 50;

type StorageLike = Pick<Storage, "getItem" | "setItem">;
type Fetcher = (input: string, init: RequestInit) => Promise<unknown>;

function readCodes(storage: StorageLike | null): string[] {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string") : [];
  } catch {
    return [];
  }
}

/**
 * Sends one count for this link unless this device already did. Marks the code before sending, so a reload or a second
 * tap never counts twice. Returns true when a request was started (for tests).
 */
export function recordInviteOpen(
  body: InviteOpenBody | null,
  endpoint: string | null,
  storage: StorageLike | null,
  fetcher: Fetcher | null,
): boolean {
  if (!INVITE_OPEN_COUNT_ENABLED || !endpoint || !fetcher) return false;
  if (!body) return false;
  const codes = readCodes(storage);
  if (codes.indexOf(body.code) !== -1) return false;
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify([...codes, body.code].slice(-MAX_CODES)));
  } catch {
    // Private mode: the server's 10-minute window still limits repeats.
  }
  try {
    void fetcher(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      credentials: "omit",
      mode: "cors",
    }).catch(() => undefined);
  } catch {
    return false;
  }
  return true;
}
