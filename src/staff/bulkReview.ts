// Owner bulk review of video lessons and course groups (plan 2026-11-29-owner-bulk-review-lessons-courses.md).
// Pure helpers only, no imports, so Node can test them directly. The Owner types their own declaration; nothing here fills or sends it.
export type BulkRow = {
  item_id: string; kind: string; title: string; seq: number; status: string; content_hash: string;
  review: { decision: string; revision: number };
};
export type BulkForm = { qualification: string; basis: string; rights: string; checks: Record<string, boolean> };

// Same length limits as the server (`review_content`): qualification up to 1000, basis and rights up to 2000; at least 10 characters each.
export const BULK_MIN = 10;
export const BULK_MAX = { qualification: 1000, basis: 2000, rights: 2000 } as const;
// Reviews one account may write in 24 hours (Owner 30/11, decision 9: 20 -> 50). The server enforces it; this only words the screens.
export const REVIEW_DAILY_LIMIT = 50;
// The two checks that apply only to practice sessions (same exemption as the single review).
export const BULK_EXEMPT_CHECKS = ["vietnameseAudioReady", "actualDurationChecked"] as const;

// Only the latest version that was submitted and still waits for a decision; videos first, courses after, then by title.
export function bulkCandidates<T extends BulkRow>(rows: readonly T[]): T[] {
  const rank = (r: T) => (r.kind === "video_lesson" ? 0 : 1);
  return rows
    .filter(r => (r.kind === "video_lesson" || r.kind === "course_group") && r.status === "submitted" && r.review.decision === "pending")
    .slice()
    .sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title, "vi") || a.item_id.localeCompare(b.item_id));
}

const within = (s: string, max: number) => { const n = s.trim().length; return n >= BULK_MIN && n <= max; };

export function bulkFormReady(form: BulkForm, requiredChecks: readonly string[]): boolean {
  return within(form.qualification, BULK_MAX.qualification) && within(form.basis, BULK_MAX.basis) && within(form.rights, BULK_MAX.rights)
    && requiredChecks.every(k => form.checks[k] === true || (BULK_EXEMPT_CHECKS as readonly string[]).includes(k));
}

// The Owner must type the number of items again before anything is sent, so one stray "select all" cannot become a declaration for all.
export function bulkCountConfirmed(typed: string, count: number): boolean {
  return count > 0 && /^\d{1,4}$/.test(typed.trim()) && Number(typed.trim()) === count;
}

// A receipt only counts when it names the item (and, when it names a version, the version) that was sent.
export function bulkReceiptMatches(receipt: unknown, row: Pick<BulkRow, "item_id" | "content_hash">): boolean {
  if (!receipt || typeof receipt !== "object") return false;
  const r = receipt as { candidate_id?: unknown; content_version?: unknown };
  if (r.candidate_id !== row.item_id) return false;
  return r.content_version === undefined || r.content_version === row.content_hash;
}

export function bulkSummary(done: number, total: number, stopTitle: string, reason: string): string {
  if (!stopTitle) return `Đã ghi kết quả duyệt cho ${done} mục bằng tài khoản của bạn. Duyệt chưa làm nội dung hiện lên app.`;
  return `Đã ghi ${done}/${total} mục. Dừng ở "${stopTitle}": ${reason} Không tự thử lại; tải lại danh sách để đối chiếu, còn ${total - done} mục chưa ghi.`;
}
