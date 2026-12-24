// Early access, learner side: which programmes the learner sees and in which state (board E0b, plan 2026-12-08-early-access-ui-e3).
// Pure and Node-testable (tests/early-access-ui.test.mjs): no React, no network, no storage. Dates are shown in Vietnam time.
import type {
  EarlyAccessContactResult, EarlyAccessJoinRequest, EarlyAccessJoinResult, EarlyAccessLeaveResult, EarlyAccessProgramView, EarlyAccessStatus,
} from "../backend/earlyAccessClient.ts";

/** A programme that closed or ended stays visible this long after its closing date (board E0b, empty state). */
export const RECENT_CLOSED_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

export type ProgramPhase =
  | "active" // has a seat (screen 4)
  | "waitlist" // waiting, with a position (screen 6)
  | "open_seats" // can join, seats left (screen 3)
  | "open_full" // can join the waitlist (screen 7)
  | "withdrawn" // left on their own (screen 9)
  | "removed" // taken out by the Owner (screen 9, removed variant)
  | "blocked" // never a member, a new join is refused (neutral sentence, no reason)
  | "closed" // closed, was not a member (screen 8)
  | "closed_member"; // closed after taking part (screen 8, thank-you variant)

/** The state one programme is shown in, or null when the learner should not see it (upcoming, never joined). */
export function programPhase(program: EarlyAccessProgramView): ProgramPhase | null {
  const member = program.membership;
  if (program.state === "ended" || program.state === "closed") {
    // Board E0b screen 8: "Đã tham gia hoặc đang chờ" both get the thank-you line; only never-joined gets the plain closed line.
    return member ? "closed_member" : "closed";
  }
  if (member?.status === "active") return "active";
  if (member?.status === "waitlist") return "waitlist";
  if (program.state === "upcoming") return null;
  if (member?.status === "withdrawn") return "withdrawn";
  if (member?.status === "removed") return "removed";
  if (program.blocked) return "blocked";
  return program.seatsLeft > 0 ? "open_seats" : "open_full";
}

export type ProgramEntry = { program: EarlyAccessProgramView; phase: ProgramPhase };

/** The programmes the screen lists: live memberships first, then open ones, then recently closed ones. */
export function visiblePrograms(status: EarlyAccessStatus, now: number = Date.now()): ProgramEntry[] {
  const rank: Record<ProgramPhase, number> = {
    active: 0, waitlist: 0, open_seats: 1, open_full: 1, withdrawn: 1, removed: 1, blocked: 1, closed_member: 2, closed: 2,
  };
  const entries: ProgramEntry[] = [];
  for (const program of status.programs) {
    const phase = programPhase(program);
    if (!phase) continue;
    if ((phase === "closed" || phase === "closed_member") && now - Date.parse(program.closesAt) > RECENT_CLOSED_DAYS * DAY_MS) continue;
    entries.push({ program, phase });
  }
  return entries.sort((a, b) => rank[a.phase] - rank[b.phase]);
}

/**
 * Board D1-7 (B): while the AI client is off, a programme about the AI assistant is not offered anywhere. A learner who already
 * holds a seat or a place in the queue keeps it in the list, so they can still see it, change the contact choice and withdraw.
 */
export function offeredStatus(status: EarlyAccessStatus, aiEnabled: boolean): EarlyAccessStatus {
  if (aiEnabled) return status;
  return { ...status, programs: status.programs.filter(program => program.featureKey !== "chut_assistant"
    || program.membership?.status === "active" || program.membership?.status === "waitlist") };
}

/** The open programme the Hôm nay card invites to: email confirmed, not blocked, never joined. Null hides the card. */
export function homeCardProgram(status: EarlyAccessStatus): EarlyAccessProgramView | null {
  if (!status.emailConfirmed) return null;
  for (const program of status.programs) {
    if (program.state === "open" && !program.blocked && !program.membership) return program;
  }
  return null;
}

/**
 * Admissions from the waitlist the learner has not been told about on this device: an active seat whose admittedAt is
 * clearly later than joinedAt. The key (programme id and admission time) goes into `seen` once shown, so it shows once.
 */
export function admissionNotices(status: EarlyAccessStatus, seen: readonly string[]): { key: string; program: EarlyAccessProgramView }[] {
  const notices: { key: string; program: EarlyAccessProgramView }[] = [];
  for (const program of status.programs) {
    const member = program.membership;
    if (!member || member.status !== "active" || !member.admittedAt) continue;
    if (program.state !== "open" && program.state !== "upcoming") continue;
    if (Date.parse(member.admittedAt) - Date.parse(member.joinedAt) <= 1000) continue;
    const key = `${program.id}:${member.admittedAt}`;
    if (seen.indexOf(key) === -1) notices.push({ key, program });
  }
  return notices;
}

/** Fills {name} placeholders of a message. */
export function fillText(text: string, values: Record<string, string | number> = {}): string {
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : whole);
}

/** "8/12": day and month in Vietnam time. */
export function dayMonth(iso: string | null): string {
  if (!iso) return "";
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "";
  const local = new Date(time + VIETNAM_OFFSET_MS);
  return `${local.getUTCDate()}/${local.getUTCMonth() + 1}`;
}

/** A join kept for a retry is sent again only when it asks exactly the same thing; otherwise a fresh request id is needed. */
export function sameJoin(pending: EarlyAccessJoinRequest | null, programId: string, consentVersion: string, allowContact: boolean): boolean {
  return !!pending && pending.programId === programId && pending.consentVersion === consentVersion && pending.allowContact === allowContact;
}

function replaceProgram(status: EarlyAccessStatus, programId: string, change: (program: EarlyAccessProgramView) => EarlyAccessProgramView): EarlyAccessStatus {
  return { ...status, programs: status.programs.map(program => program.id === programId ? change(program) : program) };
}

/**
 * The status after a join answer. A membership is never built from the request: the join answer carries no allowContact,
 * consent version or dates, and a repeat answer keeps what the FIRST request stored (a learner who changed the contact switch
 * between an unclear answer and the retry would otherwise see a value the server does not hold). So the answer is applied
 * locally only when this device already shows the same live membership and the answer is not a repeat (only the seat count
 * and waitlist position change); otherwise null, and the caller reads the status again from the server.
 */
export function applyJoin(status: EarlyAccessStatus, request: EarlyAccessJoinRequest, result: EarlyAccessJoinResult): EarlyAccessStatus | null {
  if (result.programId !== request.programId) return null;
  if (result.result === "blocked") return replaceProgram(status, request.programId, program => ({ ...program, blocked: true }));
  if (result.repeat) return null;
  const current = status.programs.filter(program => program.id === request.programId)[0];
  const member = current?.membership;
  if (!current || !member) return null;
  if (result.result === "active" && member.status === "active") {
    return replaceProgram(status, request.programId, program => ({ ...program, seatsLeft: result.seatsLeft ?? program.seatsLeft }));
  }
  if (result.result === "waitlist" && member.status === "waitlist" && result.waitlistPosition !== null) {
    const position = result.waitlistPosition;
    return replaceProgram(status, request.programId, program => ({
      ...program,
      seatsLeft: result.seatsLeft ?? program.seatsLeft,
      membership: program.membership ? { ...program.membership, waitlistPosition: position } : program.membership,
    }));
  }
  return null;
}

/** The status after withdrawing or leaving the waitlist; null means "read again". */
export function applyLeave(status: EarlyAccessStatus, programId: string, result: EarlyAccessLeaveResult, nowIso: string): EarlyAccessStatus | null {
  if (result.programId !== programId || result.result === "none") return null;
  const ended = result.result;
  // Seats left are not guessed: a freed seat may already have gone to the next person waiting.
  return replaceProgram(status, programId, program => program.membership
    ? { ...program, membership: { ...program.membership, status: ended, endedAt: program.membership.endedAt ?? nowIso, waitlistPosition: null } }
    : program);
}

export function applyContact(status: EarlyAccessStatus, result: EarlyAccessContactResult): EarlyAccessStatus {
  return replaceProgram(status, result.programId, program => program.membership
    ? { ...program, membership: { ...program.membership, allowContact: result.allowContact } }
    : program);
}
