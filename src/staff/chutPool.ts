import { CHUT_REGIONS } from "../chut/sequences.ts";
import { POOL_MIN_PER_REGION } from "../chut/lessonPool.ts";

// CL4 board "CL4-Kho-bai-cho-Chut" (Owner approved 14/12/2026): the Owner's "Cho Chút dùng bài này" switch per lesson version and the
// global "Chút dùng kho bài" switch. Pure helpers (no React, no network) so Node tests can load them; the server (read_chut_pool,
// set_chut_pool, set_chut_pool_global on owner-control-plane) checks everything again. Wording is the board's text.

export type PoolRow = { item_id: string; seq: number | null; enabled: boolean; effective: boolean; areas: string[] };
export type PoolRead = { global: boolean; rows: PoolRow[]; truncated: boolean };
/** One entry of list_content (only what this screen reads). labels_missing: names of the required labels still missing; null/absent = unknown. */
export type LessonRow = { item_id: string; kind: string; title: string; seq: number; approved_seq: number | null; labels_missing?: unknown };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** read_chut_pool's answer checked loosely (the server already checked it strictly); null = unreadable. */
export function parsePoolRead(data: unknown): PoolRead | null {
  if (!isRecord(data) || typeof data.global !== "boolean" || typeof data.truncated !== "boolean" || !Array.isArray(data.rows)) return null;
  const rows: PoolRow[] = [];
  for (const raw of data.rows) {
    if (!isRecord(raw) || typeof raw.item_id !== "string" || typeof raw.enabled !== "boolean" || typeof raw.effective !== "boolean") return null;
    rows.push({
      item_id: raw.item_id, enabled: raw.enabled, effective: raw.effective,
      seq: typeof raw.seq === "number" && Number.isInteger(raw.seq) ? raw.seq : null,
      areas: Array.isArray(raw.areas) ? raw.areas.filter((a): a is string => typeof a === "string") : [],
    });
  }
  return { global: data.global, rows, truncated: data.truncated };
}

export type LessonState = "not_approved" | "missing" | "on" | "new_version" | "ready" | "off";

const missingNames = (lesson: LessonRow): string[] | null => Array.isArray(lesson.labels_missing) ? lesson.labels_missing.filter((m): m is string => typeof m === "string") : null;

/** Where one lesson stands. `on` = the switch is on for its approved version; `new_version` = it was on for an older version only. */
export function lessonState(lesson: LessonRow, read: PoolRead): LessonState {
  if (lesson.approved_seq === null) return "not_approved";
  const missing = missingNames(lesson);
  const mine = read.rows.filter(row => row.item_id === lesson.item_id);
  if (mine.some(row => row.seq === lesson.approved_seq && row.enabled)) return "on";
  // The labels shown by the list belong to the latest version; a lesson with something missing cannot be switched on for it.
  if (missing && missing.length > 0) return "missing";
  if (mine.some(row => row.enabled && row.seq !== lesson.approved_seq)) return "new_version";
  return "ready";
}

export type PoolFilter = "all" | "ready" | "on" | "missing";
export const FILTER_LABEL: Readonly<Record<PoolFilter, string>> = { all: "Tất cả", ready: "Đủ nhãn, chưa bật", on: "Đã bật cho Chút", missing: "Thiếu nhãn" };
export const matchesFilter = (state: LessonState, filter: PoolFilter): boolean =>
  filter === "all" ? true : filter === "ready" ? state === "ready" || state === "new_version" : filter === "on" ? state === "on" : state === "missing";

export const MISSING_NAME: Readonly<Record<string, string>> = { areas: "vùng", pace: "nhịp", floorContact: "nằm sàn", guidance: "mức hướng dẫn" };
export const missingText = (lesson: LessonRow): string => (missingNames(lesson) ?? []).map(m => MISSING_NAME[m] ?? m).join(", ");

export type RegionCount = { id: string; label: string; count: number; enough: boolean };
/** Lessons that count for each area: switched on, shown and complete (effective), each lesson once per area it declares. */
export function regionCounts(read: PoolRead): RegionCount[] {
  return CHUT_REGIONS.map(region => {
    const ids = new Set(read.rows.filter(row => row.enabled && row.effective && row.areas.includes(region.id)).map(row => row.item_id));
    return { id: region.id, label: region.label, count: ids.size, enough: ids.size >= POOL_MIN_PER_REGION };
  });
}
export const regionLine = (c: RegionCount): string => `${c.count} bài đang bật · ${c.enough ? "dùng kho khi công tắc trên bật" : `cần ít nhất ${POOL_MIN_PER_REGION}`}`;
export const regionBadge = (c: RegionCount): string => c.enough ? "Đủ để dùng" : "Chưa đủ: dùng danh sách cố định";
export const EMPTY_LINE = "Chưa có bài nào được bật. Chút đang dùng 15 bài cố định.";

export type Nudges = { ready: number; newVersion: number; thin: string[] };
export function nudges(lessons: readonly LessonRow[], read: PoolRead): Nudges {
  const states = lessons.map(lesson => lessonState(lesson, read));
  return {
    ready: states.filter(s => s === "ready").length,
    newVersion: states.filter(s => s === "new_version").length,
    thin: regionCounts(read).filter(c => !c.enough).map(c => c.label),
  };
}

export type PoolMessage = { tone: "error" | "info"; title: string; body: string };
/** What to tell the Owner after a switch was refused or failed; every failure keeps the old state (the list is read again). */
export function poolMessage(code: string): PoolMessage {
  switch (code) {
    case "owner_access_required": case "content_access_required": return { tone: "error", title: "Không có quyền.", body: "Chỉ Owner đổi được công tắc này." };
    case "content_not_approved": return { tone: "error", title: "Chưa bật được.", body: "Phiên bản này chưa được duyệt." };
    case "labels_incomplete": return { tone: "error", title: "Chưa bật được.", body: "Bài còn thiếu nhãn bắt buộc. Giảng viên cần khai thêm ở bước Nhãn." };
    case "content_limit_reached": return { tone: "error", title: "Đã đổi quá nhiều lần.", body: "Tối đa 200 lần đổi công tắc trong 24 giờ. Thử lại sau." };
    case "content_item_not_found": return { tone: "error", title: "Không thấy bài này.", body: "Danh sách đã được đọc lại." };
    case "network": return { tone: "error", title: "Chưa có mạng.", body: "Công tắc chưa đổi. Thử lại khi có mạng." };
    default: return { tone: "error", title: "Chưa rõ kết quả.", body: "Danh sách đã được đọc lại để bạn thấy trạng thái thật." };
  }
}
/** A switch was saved but the public file was not rewritten (false) or this runtime has no storage (undefined): the learner app may still show the old state. */
export const SNAPSHOT_NOT_SYNCED: PoolMessage = { tone: "info", title: "Đã lưu công tắc.", body: "Bản công khai chưa được cập nhật, nên học viên có thể còn thấy trạng thái cũ. Bấm “Cập nhật bản công khai”." };
export const snapshotSynced = (value: unknown): boolean => value === true;

export const setBody = (itemId: string, seq: number, enabled: boolean): Record<string, unknown> => ({ action: "set_chut_pool", itemId, seq, enabled });
export const globalBody = (enabled: boolean): Record<string, unknown> => ({ action: "set_chut_pool_global", enabled });

/** One action at a time, never queued or resent: a second tap while the first is in flight is refused ("busy"). */
export type PendingGuard = { busy: boolean };
export async function runOnce<R>(guard: PendingGuard, task: () => Promise<R>): Promise<R | "busy"> {
  if (guard.busy) return "busy";
  guard.busy = true;
  try { return await task(); } finally { guard.busy = false; }
}
