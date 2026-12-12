import type { ContentRowKind, DeletionContentRow } from "../backend/teacherDeletionClient.ts";

// LC3d L4 (plans/active/2026-12-12-lc3d-owner-content-ui.md, board LC3d-Owner-noi-dung-giang-vien approved 12/12/2026): the pure part of
// step 2 "Nội dung của giảng viên" of one deletion request. No React, no network: filtering, the course -> lesson selection (Q2), the
// counts shown in the action bar and what a move or a hide sends. Ids never reach the screen; titles and counts only.

export type ContentFilter = "all" | "visible" | "hidden" | "moved";
/** Rows on the first read and per "Xem thêm" (board: 20 per page). */
export const CONTENT_PAGE = 20;
/** Upper bound of top-level rows the screen holds; past it the list says it is incomplete instead of filtering silently. */
export const CONTENT_MAX_ROWS = 1000;
/** One move sends at most 100 distinct ids (board frame 3, G: "hãy chuyển 100 trước"). */
export const MOVE_MAX = 100;
/** A course shows this many of its lessons before "+ N bài nữa trong khóa". */
export const COURSE_PREVIEW_LESSONS = 3;

export type Selection = ReadonlySet<string>;
export type ViewRow = { row: DeletionContentRow; lessons: DeletionContentRow[] };

const matches = (row: DeletionContentRow, filter: ContentFilter) =>
  filter === "all" ? true : filter === "visible" ? row.visible : filter === "hidden" ? !row.visible : false;

/**
 * The rows a filter shows, over every loaded row (never one page alone: R3 review M2a). A course stays when it or one of its lessons
 * matches; under "Đang hiện"/"Đã ẩn" only its matching lessons are listed. "Đã chuyển đi" lists none of these (moved items are separate).
 */
export function filterRows(rows: readonly DeletionContentRow[], filter: ContentFilter): ViewRow[] {
  if (filter === "moved") return [];
  const out: ViewRow[] = [];
  for (const row of rows) {
    const lessons = row.lessons ?? [];
    const shown = filter === "all" ? lessons.slice() : lessons.filter(l => matches(l, filter));
    if (matches(row, filter) || shown.length > 0) out.push({ row, lessons: shown });
  }
  return out;
}

/** Every item of the loaded list once (courses, their lessons, loose lessons, reading units), by id. */
export function itemsById(rows: readonly DeletionContentRow[]): Map<string, DeletionContentRow> {
  const out = new Map<string, DeletionContentRow>();
  for (const row of rows) {
    if (!out.has(row.itemId)) out.set(row.itemId, row);
    for (const l of row.lessons ?? []) if (!out.has(l.itemId)) out.set(l.itemId, l);
  }
  return out;
}

/** Q2: selecting a course selects its own lessons; deselecting it clears them (each lesson can be cleared on its own). */
export function toggleCourse(sel: Selection, course: DeletionContentRow): Set<string> {
  const next = new Set(sel);
  const ids = [course.itemId].concat((course.lessons ?? []).map(l => l.itemId));
  if (sel.has(course.itemId)) ids.forEach(id => next.delete(id)); else ids.forEach(id => next.add(id));
  return next;
}
export function toggleItem(sel: Selection, itemId: string): Set<string> {
  const next = new Set(sel);
  if (next.has(itemId)) next.delete(itemId); else next.add(itemId);
  return next;
}
/** The course box: checked with all its lessons, "mixed" when only part of it is chosen. */
export function courseCheck(sel: Selection, course: DeletionContentRow): "true" | "false" | "mixed" {
  const lessons = course.lessons ?? [];
  const some = lessons.some(l => sel.has(l.itemId));
  if (sel.has(course.itemId)) return lessons.every(l => sel.has(l.itemId)) ? "true" : "mixed";
  return some ? "mixed" : "false";
}
/** After a reload, keeps only ids that are still in the list. */
export function pruneSelection(sel: Selection, rows: readonly DeletionContentRow[]): Set<string> {
  const known = itemsById(rows);
  const next = new Set<string>();
  sel.forEach(id => { if (known.has(id)) next.add(id); });
  return next;
}

export type ConfirmLine = { kind: ContentRowKind; title: string; lessons: string[] };
export type HideTarget = { itemId: string; title: string; seq: number };
export type SelectionSummary = {
  /** Distinct ids in list order: what a move sends (a lesson in two courses counts once). */
  ids: string[];
  courses: number; inCourse: number; lessons: number; reading: number; total: number;
  readingTitles: string[];
  /** For "Ẩn": items with a visibility switch on and a version to switch off; the others are already hidden. */
  hide: HideTarget[]; alreadyHidden: number;
  /** For the confirm dialog: a chosen course with the titles of its chosen lessons, then the other items. */
  lines: ConfirmLine[];
};

/** The version a hide switches off: the one learners see now, else the approved one, else the latest. */
export function hideSeq(row: DeletionContentRow): number | null {
  return row.shownSeq ?? row.approvedSeq ?? row.latestSeq;
}

export function summarize(sel: Selection, rows: readonly DeletionContentRow[]): SelectionSummary {
  const s: SelectionSummary = { ids: [], courses: 0, inCourse: 0, lessons: 0, reading: 0, total: 0, readingTitles: [], hide: [], alreadyHidden: 0, lines: [] };
  const seen: Record<string, true> = {};
  const add = (row: DeletionContentRow): boolean => {
    if (!sel.has(row.itemId) || seen[row.itemId]) return false;
    seen[row.itemId] = true;
    s.ids.push(row.itemId);
    const seq = hideSeq(row);
    if (row.visible && seq !== null) s.hide.push({ itemId: row.itemId, title: row.title, seq }); else s.alreadyHidden += 1;
    return true;
  };
  // Lessons of chosen courses first, so a lesson that sits in a chosen course and in another one counts as "trong khóa".
  for (const row of rows) {
    if (row.kind !== "course_group" || !add(row)) continue;
    s.courses += 1;
    const line: ConfirmLine = { kind: row.kind, title: row.title, lessons: [] };
    for (const l of row.lessons ?? []) if (add(l)) { s.inCourse += 1; line.lessons.push(l.title); }
    s.lines.push(line);
  }
  for (const row of rows) {
    const items = row.kind === "course_group" ? row.lessons ?? [] : [row];
    for (const item of items) {
      if (!add(item)) continue;
      if (item.kind === "reading_unit") { s.reading += 1; s.readingTitles.push(item.title); } else s.lessons += 1;
      s.lines.push({ kind: item.kind, title: item.title, lessons: [] });
    }
  }
  s.total = s.ids.length;
  return s;
}

/** A teacher who can receive a move (board: "Giảng viên D · đang hoạt động · 6 bài"); never an email or an id on screen. */
export type Recipient = { userId: string; label: string; active: boolean; lessons: number };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/**
 * The teacher_roster answer as the move dialog needs it: active teachers first (role, profile and verified email, the same three the
 * server checks before teacher_not_active), then the ones that stopped, shown but not choosable.
 * The leaving teacher: the content list answers its account id while the request is open (migration 20261212120000, `leavingId`);
 * then exactly that roster entry is left out and a namesake always stays. Without the id (closed request, or the server before that
 * migration) only the public name is known: so that a namesake is never hidden by mistake (R3 review L6), the leaving teacher is then
 * left out only when exactly one roster entry has that exact name; with no name, or two teachers of that name, nobody is left out
 * (a move to the leaving teacher would be a no-op "đã ở đó" on the server).
 * Teachers without a public name become "Giảng viên 1", "Giảng viên 2"… in roster order; a repeated name gets " (2)", " (3)"…
 * so every choice reads differently. The id stays in memory for the move call only, never in the DOM.
 */
export function readRecipients(v: unknown, leavingName: string | null, leavingId: string | null = null): Recipient[] | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const list = (v as { teachers?: unknown }).teachers;
  if (!Array.isArray(list)) return null;
  const raw: { userId: string; name: string; active: boolean; lessons: number }[] = [];
  const ids: Record<string, true> = {};
  for (const t of list) {
    if (!t || typeof t !== "object") continue;
    const x = t as Record<string, unknown>;
    if (typeof x.user_id !== "string" || !UUID.test(x.user_id) || ids[x.user_id]) continue;
    ids[x.user_id] = true;
    const name = typeof x.label === "string" ? x.label.trim() : "";
    const lessons = typeof x.lessons === "number" && Number.isInteger(x.lessons) && x.lessons >= 0 ? x.lessons : 0;
    raw.push({ userId: x.user_id, name, active: x.verified === true && x.role_active === true && x.profile_active === true, lessons });
  }
  const leaving = (leavingName || "").trim();
  const byId = typeof leavingId === "string" && UUID.test(leavingId);
  const namesakes = !byId && leaving ? raw.filter(r => r.name === leaving).length : 0;
  const kept = byId ? raw.filter(r => r.userId !== leavingId) : namesakes === 1 ? raw.filter(r => r.name !== leaving) : raw;
  const out: Recipient[] = [];
  const used: Record<string, number> = {};
  let unnamed = 0;
  for (const r of kept) {
    let label = r.name || `Giảng viên ${++unnamed}`;
    const n = (used[label] || 0) + 1;
    used[label] = n;
    if (n > 1) label = `${label} (${n})`;
    out.push({ userId: r.userId, label, active: r.active, lessons: r.lessons });
  }
  return out.sort((a, b) => (a.active === b.active ? a.label.localeCompare(b.label, "vi") : a.active ? -1 : 1));
}

export type HideInvoke = (body: Record<string, unknown>) => Promise<{ data: Record<string, unknown> | null; code: string }>;
export type HideOutcome = {
  hidden: number; total: number;
  /** The first item the server did not confirm (nothing after it was sent), and why. */
  stopTitle: string; reason: "" | "limit" | "stale" | "network" | "unavailable" | "not_found";
  /** null when nothing was hidden, so no rebuild was needed. */
  snapshot: boolean | null;
};
/**
 * "Ẩn": switches each chosen item off for learners, one audited set_visibility call at a time with the learner view rebuilt once at
 * the end (the bulk-visibility pattern). Stops at the first call the server does not confirm; nothing is retried.
 */
export async function hideItems(invoke: HideInvoke, targets: readonly HideTarget[]): Promise<HideOutcome> {
  const out: HideOutcome = { hidden: 0, total: targets.length, stopTitle: "", reason: "", snapshot: null };
  for (const t of targets) {
    let answer: { data: Record<string, unknown> | null; code: string };
    try { answer = await invoke({ action: "set_visibility", itemId: t.itemId, seq: t.seq, visible: false, deferSnapshot: true }); }
    catch { answer = { data: null, code: "network" }; }
    const receipt = answer.data && typeof answer.data.receipt === "object" && answer.data.receipt ? answer.data.receipt as Record<string, unknown> : null;
    if (answer.code || !receipt || receipt.item_id !== t.itemId || receipt.seq !== t.seq || receipt.visible !== false) {
      out.stopTitle = t.title;
      out.reason = answer.code === "content_limit_reached" ? "limit" : answer.code === "stale" ? "stale" : answer.code === "network" ? "network"
        : answer.code === "content_item_not_found" ? "not_found" : "unavailable";
      break;
    }
    out.hidden += 1;
  }
  if (out.hidden > 0) {
    try { const s = await invoke({ action: "sync_content_snapshot" }); out.snapshot = !s.code && s.data !== null && s.data.synced === true; }
    catch { out.snapshot = false; }
  }
  return out;
}
