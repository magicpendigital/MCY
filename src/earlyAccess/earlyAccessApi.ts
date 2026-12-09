// Early access, learner network and session cache. One status read per app session feeds Cá nhân and Hôm nay; the screen reads
// once more when it opens (board E0e: one read on open, one write per tap, no polling). Never throws.
import { useEffect, useState } from "react";
import { getSupabaseClient } from "../backend/supabase";
import {
  createEarlyAccessClient, supabaseEarlyAccessInvoke, type EarlyAccessAnswer, type EarlyAccessStatus,
} from "../backend/earlyAccessClient";
import type { EarlyAccessError } from "../../supabase/functions/_shared/earlyAccessContract";

export type EarlyAccessClient = ReturnType<typeof createEarlyAccessClient>;

/**
 * A client bound to the signed-in learner's current token. Unlike getAccountBoundSupabaseClient it does not require a confirmed
 * email: the server itself answers `email_confirmed: false`, and the screen shows the "xác nhận email" state from that.
 */
export async function boundEarlyAccessClient(userId: string): Promise<EarlyAccessClient | null> {
  try {
    const shared = await getSupabaseClient();
    if (!shared) return null;
    const { data, error } = await shared.auth.getSession();
    const session = data.session;
    if (error || !session || session.user.id !== userId || !session.access_token || !session.expires_at || session.expires_at <= Date.now() / 1000) return null;
    const token = session.access_token;
    return createEarlyAccessClient(supabaseEarlyAccessInvoke({
      functions: {
        invoke: (name, options) => shared.functions.invoke(name, { body: options.body, headers: { Authorization: `Bearer ${token}` } }) as Promise<{ data: unknown; error: unknown }>,
      },
    }));
  } catch {
    return null;
  }
}

export type StatusSnapshot =
  | { userId: string; phase: "loading"; status: EarlyAccessStatus | null }
  | { userId: string; phase: "ready"; status: EarlyAccessStatus }
  | { userId: string; phase: "error"; status: EarlyAccessStatus | null; error: EarlyAccessError; httpStatus: number };

let snapshot: StatusSnapshot | null = null;
let inflight: Promise<void> | null = null;
let readTicket = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());

function set(next: StatusSnapshot | null) {
  snapshot = next;
  emit();
}

/** Reads the status for this learner. Without `force` a cached or running read is reused. */
export function loadEarlyAccessStatus(userId: string, force = false): Promise<void> {
  if (snapshot && snapshot.userId !== userId) { snapshot = null; inflight = null; }
  if (!force && snapshot && snapshot.phase !== "error") return inflight ?? Promise.resolve();
  if (inflight && !force) return inflight;
  const previous = snapshot?.status ?? null;
  set({ userId, phase: "loading", status: previous });
  const ticket = ++readTicket;
  const run: Promise<void> = (async () => {
    const client = await boundEarlyAccessClient(userId);
    const answer: EarlyAccessAnswer<EarlyAccessStatus> = client ? await client.status() : { ok: false, error: "authentication_required", status: 401 };
    // A newer read (or another account) replaced this one: drop the late answer.
    if (snapshot?.userId !== userId || ticket !== readTicket) return;
    set(answer.ok ? { userId, phase: "ready", status: answer.value } : { userId, phase: "error", status: previous, error: answer.error, httpStatus: answer.status });
  })().finally(() => { if (inflight === run) inflight = null; });
  inflight = run;
  return run;
}

/** Replaces the cached status after a write answered (no extra read). */
export function setEarlyAccessStatus(userId: string, status: EarlyAccessStatus) {
  set({ userId, phase: "ready", status });
}

/** The cached snapshot for this learner; `autoLoad` starts the one read of the session when nothing is cached yet. */
export function useEarlyAccessStatus(userId: string | null, autoLoad: boolean): StatusSnapshot | null {
  const [, setTick] = useState(0);
  useEffect(() => {
    const listener = () => setTick(tick => tick + 1);
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, []);
  useEffect(() => {
    if (!userId || !autoLoad) return;
    if (typeof navigator === "undefined" || navigator.onLine !== false) {
      if (!snapshot || snapshot.userId !== userId) void loadEarlyAccessStatus(userId);
    }
    // Back online: read once if nothing is cached yet or the last read failed (a cached good status is kept; no polling).
    const online = () => { void loadEarlyAccessStatus(userId); };
    window.addEventListener("online", online);
    return () => { window.removeEventListener("online", online); };
  }, [userId, autoLoad]);
  return userId && snapshot?.userId === userId ? snapshot : null;
}

const SEEN_KEY = "mcy.earlyAccess.admissionSeen.v1";

/** Admission notices already shown on this device, per account (keys from admissionNotices). */
export function readSeenAdmissions(userId: string): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(`${SEEN_KEY}:${userId}`) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string").slice(-50) : [];
  } catch {
    return [];
  }
}

export function markAdmissionsSeen(userId: string, keys: readonly string[]) {
  if (!keys.length) return;
  try {
    const seen = readSeenAdmissions(userId);
    for (const key of keys) if (seen.indexOf(key) === -1) seen.push(key);
    window.localStorage.setItem(`${SEEN_KEY}:${userId}`, JSON.stringify(seen.slice(-50)));
  } catch {
    // Storage full or blocked: the notice may show again next time, which is harmless.
  }
}

/** Account deletion on this device: forget the cached status and the "already told" admission keys of that account. */
export function forgetEarlyAccessLocal(userId: string) {
  try { window.localStorage.removeItem(`${SEEN_KEY}:${userId}`); } catch { /* storage unavailable */ }
  if (snapshot?.userId === userId) { readTicket += 1; inflight = null; set(null); }
}

/** navigator.onLine with the online/offline events. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine !== false);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", down); };
  }, []);
  return online;
}
