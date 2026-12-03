// CL2 N1 (plan 2026-12-05-chut-invite-friends, Owner answers 5/12): the light "Rủ một người bạn tập một chút?" card on
// Hôm nay, at most once a week (Monday to Sunday, device time). This file holds the rule and the device-only memory
// (`mcy.invite.prompt.v1`): only Monday dates and a hide flag, never a name, an answer, an area or a count. Nothing here
// is synced or sent. A value that cannot be read counts as empty (no error, and never a card shown twice in a week).
// No type-or-value imports from app modules, so the Node unit test can load it directly.

/** Undo switch for CL2 (N1 card on Hôm nay and N2 link on "Chia sẻ nhịp tuần"). Places (a)–(d) of X2 keep running. */
export const INVITE_MORE_ENABLED = true;

export const INVITE_PROMPT_KEY = "mcy.invite.prompt.v1";
const VERSION = 1;
const DAY_MS = 86_400_000;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** shownWeek: Monday of the week the card was last shown. snoozedUntil: the Monday it may come back after "Để tuần sau".
 * invitedWeek: Monday of the week "Rủ bạn tập cùng" was last tapped anywhere. dismissed: "Không hiện thẻ này nữa". */
export type InvitePromptMemory = { shownWeek: string | null; snoozedUntil: string | null; invitedWeek: string | null; dismissed: boolean };
type StorageLike = Pick<Storage, "getItem" | "setItem">;

export const EMPTY_INVITE_PROMPT: InvitePromptMemory = { shownWeek: null, snoozedUntil: null, invitedWeek: null, dismissed: false };

function ordinal(day: string): number { return Math.floor(Date.parse(`${day}T00:00:00Z`) / DAY_MS); }
function fromOrdinal(value: number): string { return new Date(value * DAY_MS).toISOString().slice(0, 10); }

/** A real calendar date "YYYY-MM-DD" that is a Monday. */
export function isMonday(value: unknown): value is string {
  if (typeof value !== "string" || !DAY_PATTERN.test(value)) return false;
  const day = ordinal(value);
  return Number.isFinite(day) && fromOrdinal(day) === value && new Date(day * DAY_MS).getUTCDay() === 1;
}

export function nextMonday(monday: string): string { return fromOrdinal(ordinal(monday) + 7); }

const mondayOrNull = (value: unknown): string | null => isMonday(value) ? value : null;

/** Reads the stored memory. Anything malformed or of another version gives the empty memory; never throws. */
export function parseInvitePrompt(raw: string | null): InvitePromptMemory {
  if (!raw) return { ...EMPTY_INVITE_PROMPT };
  try {
    const data = JSON.parse(raw) as Record<string, unknown> | null;
    if (!data || typeof data !== "object" || data.version !== VERSION) return { ...EMPTY_INVITE_PROMPT };
    return { shownWeek: mondayOrNull(data.shownWeek), snoozedUntil: mondayOrNull(data.snoozedUntil), invitedWeek: mondayOrNull(data.invitedWeek), dismissed: data.dismissed === true };
  } catch {
    return { ...EMPTY_INVITE_PROMPT };
  }
}

export function serializeInvitePrompt(memory: InvitePromptMemory): string {
  return JSON.stringify({ version: VERSION, shownWeek: mondayOrNull(memory.shownWeek), snoozedUntil: mondayOrNull(memory.snoozedUntil), invitedWeek: mondayOrNull(memory.invitedWeek), dismissed: memory.dismissed === true });
}

export type InvitePromptInput = {
  /** INVITE_MORE_ENABLED and INVITE_LINKS_ENABLED (no link, nothing to send). */
  enabled: boolean;
  memory: InvitePromptMemory;
  /** Monday of this week, device time. */
  monday: string;
  /** Sessions this week (Monday to Sunday). */
  weekCount: number;
  /** The learner's latest answer after a session was "Khó chịu hơn". */
  latestWorse: boolean;
  /** Another notice is on Hôm nay (stop at 0 clips, the sync offer sheet): one prompt at a time. */
  otherNotice: boolean;
};

/** Whether the card may appear now (plan section 2, board CL2 cell 6). */
export function shouldOfferInvite(input: InvitePromptInput): boolean {
  const { memory, monday } = input;
  if (!input.enabled || !isMonday(monday)) return false;
  if (input.weekCount < 1 || input.latestWorse || input.otherNotice) return false;
  if (memory.dismissed) return false;
  if (memory.shownWeek === monday || memory.invitedWeek === monday) return false;
  if (memory.snoozedUntil && monday < memory.snoozedUntil) return false;
  return true;
}

export const markInviteShown = (memory: InvitePromptMemory, monday: string): InvitePromptMemory => ({ ...memory, shownWeek: monday });
/** "Để tuần sau": hidden until next Monday. */
export const snoozeInvite = (memory: InvitePromptMemory, monday: string): InvitePromptMemory => ({ ...memory, shownWeek: monday, snoozedUntil: nextMonday(monday) });
/** "Không hiện thẻ này nữa": hidden for good on this device. */
export const dismissInvite = (memory: InvitePromptMemory): InvitePromptMemory => ({ ...memory, dismissed: true });
/** "Rủ bạn tập cùng" was tapped somewhere this week. */
export const markInvited = (memory: InvitePromptMemory, monday: string): InvitePromptMemory => ({ ...memory, invitedWeek: monday });

/** True when the newest "Sau tập" answer (latest date; within a day, the later one in the list) is "Khó chịu hơn". */
export function latestAnswerWorse(snapshots: readonly { kind: string; date: string; outcome?: string | null }[]): boolean {
  let latest: { date: string; outcome?: string | null } | null = null;
  for (const item of snapshots) if (item.kind === "Sau tập" && (!latest || item.date >= latest.date)) latest = item;
  return latest?.outcome === "Khó chịu hơn";
}

/** CL2 N2: the topic of the "Chia sẻ nhịp tuần" link, from this week's session count per area. `top` is the one area with
 * the most sessions; on a tie (or no area) it is null and the link opens whole body. */
export function weekInviteTopic(counts: ReadonlyMap<string, number>): { regionId: string; top: string | null } {
  let top: string | null = null;
  let best = 0;
  let tie = false;
  for (const [regionId, count] of counts) {
    if (count > best) { top = regionId; best = count; tie = false; }
    else if (count === best && count > 0) tie = true;
  }
  const unique = tie ? null : top;
  return { regionId: unique ?? "whole-body", top: unique };
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function readInvitePrompt(storage: StorageLike | null = defaultStorage()): InvitePromptMemory {
  if (!storage) return { ...EMPTY_INVITE_PROMPT };
  try {
    return parseInvitePrompt(storage.getItem(INVITE_PROMPT_KEY));
  } catch {
    return { ...EMPTY_INVITE_PROMPT };
  }
}

/** Saves the memory; blocked storage is ignored (the card then follows this app run only). */
export function writeInvitePrompt(memory: InvitePromptMemory, storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(INVITE_PROMPT_KEY, serializeInvitePrompt(memory));
    return true;
  } catch {
    return false;
  }
}

/** Read, change, save in one step. */
export function updateInvitePrompt(change: (memory: InvitePromptMemory) => InvitePromptMemory, storage: StorageLike | null = defaultStorage()): InvitePromptMemory {
  const next = change(readInvitePrompt(storage));
  writeInvitePrompt(next, storage);
  return next;
}
