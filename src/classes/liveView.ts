// Pure helpers for the learner's live classes (LC0 boards "Lớp của tôi", stops 6–10). Times are always shown in Vietnam time
// (UTC+7, no daylight saving) and labelled "giờ Việt Nam", whatever the device's time zone; computed by hand so old Safari's
// Intl time-zone support does not matter. The join window mirrors the server rule (mcy_live_meeting_link); the server still decides.
import { timeMs, type LiveEntitlement, type LiveSession, type LiveWindow } from "../backend/liveClassesClient.ts";

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const WEEKDAYS = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
const pad = (value: number) => (value < 10 ? "0" : "") + String(value);

function vn(iso: string): Date | null {
  const ms = timeMs(iso);
  return Number.isNaN(ms) ? null : new Date(ms + VN_OFFSET_MS);
}

/** "19:30" in Vietnam time. */
export function clockVN(iso: string): string {
  const date = vn(iso);
  return date ? `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}` : "";
}
/** "28/2" in Vietnam time. */
export function dayMonthVN(iso: string): string {
  const date = vn(iso);
  return date ? `${date.getUTCDate()}/${date.getUTCMonth() + 1}` : "";
}
/** "Thứ Ba 12/1 · 19:30" in Vietnam time (board stop 7). */
export function sessionTimeVN(iso: string): string {
  const date = vn(iso);
  return date ? `${WEEKDAYS[date.getUTCDay()]} ${date.getUTCDate()}/${date.getUTCMonth() + 1} · ${clockVN(iso)}` : "";
}
/** "thứ Năm 21/1 · 19:30", for the middle of a sentence (board stop 6). */
export function sessionTimeInline(iso: string): string {
  const text = sessionTimeVN(iso);
  return text ? text.charAt(0).toLowerCase() + text.slice(1) : "";
}

export type JoinPhase = "before" | "open" | "after";
export function joinWindow(session: Pick<LiveSession, "startsAt" | "durationMinutes">, window: LiveWindow): { opensMs: number; closesMs: number } {
  const start = timeMs(session.startsAt);
  return { opensMs: start - window.openBeforeMinutes * 60_000, closesMs: start + (session.durationMinutes + window.closeAfterMinutes) * 60_000 };
}
export function joinPhase(session: LiveSession, window: LiveWindow, nowMs: number): JoinPhase {
  if (session.status === "held" || session.status === "cancelled") return "after";
  const { opensMs, closesMs } = joinWindow(session, window);
  if (nowMs < opensMs) return "before";
  return nowMs <= closesMs ? "open" : "after";
}
/** ISO time the join button opens (start minus the window), for "mở lúc 19:15". */
export function opensAtIso(session: LiveSession, window: LiveWindow): string {
  return new Date(joinWindow(session, window).opensMs).toISOString();
}

const upcoming = (session: LiveSession) => session.status === "scheduled" || session.status === "rescheduled";
/** The next session a learner could still join: not held or cancelled, and its window not yet closed. */
export function nextSession(sessions: LiveSession[], window: LiveWindow, nowMs: number): LiveSession | null {
  let best: LiveSession | null = null;
  for (const session of sessions) {
    if (!upcoming(session) || joinPhase(session, window, nowMs) === "after") continue;
    if (!best || timeMs(session.startsAt) < timeMs(best.startsAt)) best = session;
  }
  return best;
}

/** Sessions the learner has had ("held") out of the sessions that still count (not cancelled). */
export function sessionCounts(sessions: LiveSession[]): { held: number; total: number } {
  let held = 0, total = 0;
  for (const session of sessions) {
    if (session.status === "cancelled") continue;
    total += 1;
    if (session.status === "held") held += 1;
  }
  return { held, total };
}

/**
 * Live class entitlements the learner sees: cohort rights that are in force or scheduled (with their cohort), and expired ones
 * (the server sends no cohort for those). Revoked rights and recorded-course rights (no board yet) are not shown.
 */
export function visibleLiveEntitlements(entitlements: LiveEntitlement[]): LiveEntitlement[] {
  return entitlements.filter(item => item.subjectKind === "cohort" && (
    ((item.state === "active" || item.state === "scheduled") && item.cohort !== null) || (item.state === "expired" && item.validUntil !== null)));
}
