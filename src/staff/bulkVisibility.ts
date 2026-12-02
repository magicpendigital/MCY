// Owner bulk "bật hiển thị" of approved video lessons and course groups (plan 2026-12-02-bulk-visibility.md).
// Pure helpers only, no imports, so Node can test them directly. Nothing here talks to the server or decides anything for the Owner.
export type VisRow = {
  item_id: string; kind: string; title: string; seq: number; approved_seq: number | null;
};
export type VisCourseRef = { item_id: string; title: string; own?: boolean; shown: boolean };
export type VisTrack = { shown_seq: number | null; on_app: boolean; courses: VisCourseRef[] };
export type VisMode = "show" | "hide";
export type VisTarget = { item_id: string; kind: string; title: string; seq: number };
export type VisForecast = { item_id: string; onApp: boolean; reason: string };

// Visibility changes one account may write in 24 hours (server: PT429 -> content_limit_reached). The server does not report what is left,
// so screens only compare the size of the batch with this number and never claim a remaining count.
export const VIS_DAILY_LIMIT = 200;

const handled = (kind: string) => kind === "video_lesson" || kind === "course_group";
const rank = (kind: string) => (kind === "video_lesson" ? 0 : 1);
const byTitle = <T extends { title: string; item_id: string }>(a: T, b: T) => a.title.localeCompare(b.title, "vi") || a.item_id.localeCompare(b.item_id);

// Which lessons each course holds, read from the lessons' own `courses` lists (same source the server uses for "lên app").
export function courseMembers(track: ReadonlyMap<string, VisTrack>, rows: readonly VisRow[]): Map<string, string[]> {
  const kinds = new Map(rows.map(r => [r.item_id, r.kind]));
  const out = new Map<string, string[]>();
  for (const [lessonId, t] of track) {
    if (kinds.get(lessonId) !== "video_lesson") continue;
    for (const c of t.courses) {
      const list = out.get(c.item_id) ?? [];
      if (!list.includes(lessonId)) list.push(lessonId);
      out.set(c.item_id, list);
    }
  }
  return out;
}

// Approved but not shown (or a different version is shown): the latest approved version, lessons first, courses after, then by title.
export function showCandidates<T extends VisRow>(rows: readonly T[], track: ReadonlyMap<string, VisTrack> | null): T[] {
  if (!track) return [];
  return rows
    .filter(r => handled(r.kind) && r.approved_seq !== null && track.has(r.item_id) && track.get(r.item_id)!.shown_seq !== r.approved_seq)
    .slice().sort((a, b) => rank(a.kind) - rank(b.kind) || byTitle(a, b));
}

// Shown now; the version to switch off is the one the server says is shown.
export function hideCandidates<T extends VisRow>(rows: readonly T[], track: ReadonlyMap<string, VisTrack> | null): (T & { shown_seq: number })[] {
  if (!track) return [];
  const out: (T & { shown_seq: number })[] = [];
  for (const r of rows) {
    const s = handled(r.kind) ? track.get(r.item_id)?.shown_seq : null;
    if (typeof s === "number") out.push({ ...r, shown_seq: s });
  }
  return out.sort((a, b) => rank(a.kind) - rank(b.kind) || byTitle(a, b));
}

export function toTargets(mode: VisMode, chosen: readonly (VisRow & { shown_seq?: number })[]): VisTarget[] {
  const list = chosen.map(r => ({ item_id: r.item_id, kind: r.kind, title: r.title, seq: mode === "show" ? (r.approved_seq as number) : (r.shown_seq as number) }));
  // Showing: lessons first, then courses. Hiding: courses first, then lessons.
  return list.sort((a, b) => (mode === "show" ? rank(a.kind) - rank(b.kind) : rank(b.kind) - rank(a.kind)) || byTitle(a, b));
}

// Picking a course also picks the approved, not-yet-shown lessons it holds; the Owner can untick any of them afterwards.
export function lessonsOfCourse(courseId: string, candidates: readonly VisRow[], members: ReadonlyMap<string, string[]>): string[] {
  const held = new Set(members.get(courseId) ?? []);
  return candidates.filter(r => r.kind === "video_lesson" && held.has(r.item_id)).map(r => r.item_id);
}

type Sets = { lessons: Set<string>; courses: Set<string> };
function shownNow(rows: readonly VisRow[], track: ReadonlyMap<string, VisTrack>): Sets {
  const lessons = new Set<string>(), courses = new Set<string>();
  for (const r of rows) {
    if (track.get(r.item_id)?.shown_seq == null) continue;
    if (r.kind === "video_lesson") lessons.add(r.item_id); else if (r.kind === "course_group") courses.add(r.item_id);
  }
  return { lessons, courses };
}
const lessonOnApp = (id: string, s: Sets, members: ReadonlyMap<string, string[]>) => s.lessons.has(id) && [...s.courses].some(c => members.get(c)?.includes(id));
const courseOnApp = (id: string, s: Sets, members: ReadonlyMap<string, string[]>) => s.courses.has(id) && (members.get(id) ?? []).some(l => s.lessons.has(l));

// Forecast only (the server decides): what each target does for learners once the whole batch is written.
export function forecastShow(targets: readonly VisTarget[], rows: readonly VisRow[], track: ReadonlyMap<string, VisTrack>, members: ReadonlyMap<string, string[]>): VisForecast[] {
  const s = shownNow(rows, track);
  for (const t of targets) (t.kind === "video_lesson" ? s.lessons : s.courses).add(t.item_id);
  return targets.map(t => {
    if (t.kind === "video_lesson") {
      if (lessonOnApp(t.item_id, s, members)) return { item_id: t.item_id, onApp: true, reason: "Sẽ lên app." };
      const anyCourse = [...members.values()].some(l => l.includes(t.item_id));
      return { item_id: t.item_id, onApp: false, reason: anyCourse ? "Chưa lên app vì khóa chứa bài này chưa được bật." : "Chưa lên app vì bài chưa nằm trong khóa nào." };
    }
    if (courseOnApp(t.item_id, s, members)) return { item_id: t.item_id, onApp: true, reason: "Sẽ lên app." };
    return { item_id: t.item_id, onApp: false, reason: "Chưa lên app vì khóa chưa có bài nào đang bật." };
  });
}

// After switching off, other items that are on the app today can drop off with them (a lesson loses its last shown course, a course its last lesson).
export function fallOffAfterHide(targets: readonly VisTarget[], rows: readonly VisRow[], track: ReadonlyMap<string, VisTrack>, members: ReadonlyMap<string, string[]>): string[] {
  const before = shownNow(rows, track);
  const after: Sets = { lessons: new Set(before.lessons), courses: new Set(before.courses) };
  const hidden = new Set(targets.map(t => t.item_id));
  for (const id of hidden) { after.lessons.delete(id); after.courses.delete(id); }
  const lost: string[] = [];
  for (const r of rows) {
    if (hidden.has(r.item_id) || !handled(r.kind)) continue;
    const was = r.kind === "video_lesson" ? lessonOnApp(r.item_id, before, members) : courseOnApp(r.item_id, before, members);
    const will = r.kind === "video_lesson" ? lessonOnApp(r.item_id, after, members) : courseOnApp(r.item_id, after, members);
    if (was && !will) lost.push(r.item_id);
  }
  return lost;
}

export function overLimit(count: number): boolean { return count > VIS_DAILY_LIMIT; }

// The Owner types the number again before anything is sent.
export function visCountConfirmed(typed: string, count: number): boolean {
  return count > 0 && /^\d{1,4}$/.test(typed.trim()) && Number(typed.trim()) === count;
}

// A receipt only counts when it names the item, the version and the direction that were sent.
export function visReceiptMatches(receipt: unknown, target: Pick<VisTarget, "item_id" | "seq">, visible: boolean): boolean {
  if (!receipt || typeof receipt !== "object") return false;
  const r = receipt as { item_id?: unknown; seq?: unknown; visible?: unknown };
  return r.item_id === target.item_id && r.seq === target.seq && r.visible === visible;
}

export type VisOutcome = { mode: VisMode; done: number; total: number; stopTitle: string; reason: string; onApp: number; notOnApp: number; snapshot: boolean | null };
const snapshotText = (s: boolean | null) => s === true ? "Bản công khai cho học viên đã cập nhật; app thấy thay đổi ở lần mở sau."
  : s === false ? "Chưa dựng được bản công khai nên học viên chưa thấy thay đổi. Bấm \"Thử dựng lại bản công khai\"."
  : "Máy chủ này chưa bật bản công khai; app học viên dùng nội dung đi kèm.";
export function visSummary(o: VisOutcome): string {
  const verb = o.mode === "show" ? "bật" : "tắt";
  const head = o.stopTitle ? `Đã ${verb} ${o.done}/${o.total} mục. Dừng ở "${o.stopTitle}": ${o.reason} Không tự thử lại; tải lại danh sách để đối chiếu, còn ${o.total - o.done} mục chưa ghi.`
    : `Đã ${verb} hiển thị ${o.done}/${o.total} mục, mỗi mục có nhật ký riêng.`;
  const app = o.mode === "show" && o.done > 0 ? ` Dự báo: ${o.onApp} mục lên app, ${o.notOnApp} mục chưa lên app (xem từng dòng).` : "";
  const snap = o.done > 0 ? ` ${snapshotText(o.snapshot)}` : "";
  return head + app + snap;
}
