// E3 wave 2b: pure helpers of the Owner "Góp ý" tab (labels, filters, counts, error copy). No React, no network.
// Learner text is always rendered as plain text by the panel; nothing here builds HTML.

import type { FeedbackItem, FeedbackKind, FeedbackPage, FeedbackStatus } from "../backend/feedbackClient.ts";

// Board E0d labels.
export const KIND_LABEL: Record<FeedbackKind, string> = { bug: "Lỗi", dislike: "Chưa hài lòng", idea: "Ý tưởng" };
export const STATUS_LABEL: Record<FeedbackStatus, string> = { new: "Mới", triaged: "Đã xem", done: "Đã xử lý" };
export const KIND_ORDER: FeedbackKind[] = ["bug", "dislike", "idea"];
export const STATUS_ORDER: FeedbackStatus[] = ["new", "triaged", "done"];

/** Sender filter. The contract has no such filter, so it applies only to the items already loaded on screen (said on screen). */
export type SenderFilter = "all" | "account" | "guest";

export function senderLine(item: FeedbackItem): string {
  if (!item.from_account) return "Khách · không có tài khoản";
  return item.contact_email ? "Cho phép liên hệ" : "Không để lại liên hệ";
}

export function matchesSender(item: FeedbackItem, filter: SenderFilter): boolean {
  return filter === "all" || (filter === "guest" ? !item.from_account : item.from_account);
}

/** A short reference for the Owner ("G-1a2b3c4d"); the contract has only the uuid. */
export function feedbackCode(id: string): string {
  return `G-${id.slice(0, 8)}`;
}

/** A one-line excerpt for the list; the full text is in the detail. */
export function excerpt(body: string, max = 140): string {
  const flat = body.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

/** Merge a further page into the loaded items without duplicates (an item can move between pages while the Owner reads). */
export function mergeItems(current: FeedbackItem[], next: FeedbackItem[]): FeedbackItem[] {
  const seen: Record<string, true> = {};
  const out: FeedbackItem[] = [];
  for (const item of current.concat(next)) {
    if (seen[item.id]) continue;
    seen[item.id] = true;
    out.push(item);
  }
  return out;
}

/** Status counts after one item moved from `from` to `to` (the item stays visible until the next reload). */
export function shiftCounts(counts: FeedbackPage["status_counts"], from: FeedbackStatus, to: FeedbackStatus): FeedbackPage["status_counts"] {
  if (from === to) return counts;
  const next = { new: counts.new, triaged: counts.triaged, done: counts.done };
  next[from] = Math.max(0, next[from] - 1);
  next[to] += 1;
  return next;
}

export const FB_COPY = {
  conflict: "Góp ý này vừa được đổi ở nơi khác. Đã tải lại; hãy kiểm lại rồi lưu.",
  forbidden: "Chỉ Owner xem hộp góp ý. Tài khoản này không có quyền.",
  loadFailed: "Chưa tải được. Thử lại.",
  offline: "Đang ngoại tuyến. Kết nối lại rồi thử lại.",
  saveFailed: "Chưa lưu được. Thử lại sau.",
  notFound: "Góp ý này không còn (có thể đã bị xóa). Đã tải lại danh sách.",
  noteTooLong: "Ghi chú dài quá 2000 ký tự.",
} as const;

export type FbErrorView = { message: string; reload: boolean; forbidden: boolean };

export function feedbackErrorView(code: string, online: boolean): FbErrorView {
  if (code === "owner_access_required") return { message: FB_COPY.forbidden, reload: false, forbidden: true };
  if (code === "feedback_changed") return { message: FB_COPY.conflict, reload: true, forbidden: false };
  if (code === "feedback_not_found") return { message: FB_COPY.notFound, reload: true, forbidden: false };
  if (code === "owner_note_too_long") return { message: FB_COPY.noteTooLong, reload: false, forbidden: false };
  if (code === "network" && !online) return { message: FB_COPY.offline, reload: false, forbidden: false };
  return { message: FB_COPY.saveFailed, reload: false, forbidden: false };
}
