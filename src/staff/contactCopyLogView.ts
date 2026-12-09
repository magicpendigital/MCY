// "Nhật ký email" (board E0f, Owner 10/12): pure helpers of the Owner tab (copy, filters, row views, error copy). No React, no
// network. Learner names are plain text; nothing here builds HTML. iOS 15 safe (INC-001): plain ES2019 only.

import {
  CONTACT_LOG_DEFAULT_RANGE, type ContactLogCursor, type ContactLogItem, type ContactLogRange, type ContactLogRequest, type ContactLogSource,
} from "../../supabase/functions/_shared/ownerContactCopyLogContract.ts";
import { KIND_LABEL, feedbackCode } from "./feedbackOwnerView.ts";

// Board E0f copy, verbatim.
export const LOG_COPY = {
  tab: "Nhật ký email",
  title: "Nhật ký chép email",
  intro: "Mỗi lần bấm “Chép email” được ghi ở đây. Nhật ký không chứa email. Giữ 12 tháng rồi tự xóa.",
  reload: "Tải lại",
  meterHint: "Tính trong 24 giờ gần nhất. Tới 200 thì nút “Chép email” tạm khóa.",
  newestFirst: "Mới nhất ở trên · 50 dòng mỗi lần tải",
  more: "Xem thêm",
  loadingMore: "Đang tải…",
  note: "Một dòng nghĩa là máy chủ đã trả email ra cho lần bấm đó, không chứng minh email đã tới bộ nhớ tạm. Chép tay email đang hiện dạng chữ thì không được ghi. Tên hiển thị chỉ hiện khi học viên vẫn bật “Cho phép liên hệ”; còn lại chỉ có mã rút gọn. Góp ý chỉ hiện mã và loại, không trích nội dung; bấm “Mở góp ý” để đọc ở tab Góp ý. Giảng viên không thấy tab này.",
  empty: "Chưa có lần chép email nào.",
  emptyHint: "Khi bạn bấm “Chép email” ở tab Dùng thử sớm hoặc Góp ý, lần chép sẽ hiện ở đây.",
  emptyFilter: "Không có lần chép nào khớp bộ lọc.",
  clearFilters: "Bỏ lọc",
  close: "Đóng",
  loadFailed: "Chưa tải được. Thử lại.",
  retry: "Thử lại",
  offline: "Đang ngoại tuyến. Kết nối lại rồi thử lại.",
  forbidden: "Chỉ Owner xem nhật ký chép email. Tài khoản này không có quyền.",
  openProgram: "Mở chương trình",
  openFeedback: "Mở góp ý",
  nothingToOpen: "Không còn để mở",
  programGone: "Chương trình đã xóa",
  feedbackGone: "Góp ý đã xóa",
  accountDeleted: "Tài khoản đã xóa",
  codeOnly: "mã rút gọn, không tên",
  contactOff: "đã tắt “Cho phép liên hệ” sau lần chép",
  me: "Bạn",
  otherOwner: "Owner khác",
  ownerDeleted: "Owner (tài khoản đã xóa)",
} as const;

export const LOG_COLUMNS = ["Lúc", "Người chép", "Nguồn", "Chương trình / góp ý", "Học viên", "Việc"] as const;

export const SOURCE_LABEL: Record<ContactLogSource, string> = { program_member: "Dùng thử sớm", feedback: "Góp ý" };
export const SOURCE_FILTERS: { id: ContactLogSource | null; label: string }[] = [
  { id: null, label: "Tất cả" }, { id: "program_member", label: "Dùng thử sớm" }, { id: "feedback", label: "Góp ý" },
];
export const RANGE_FILTERS: { id: ContactLogRange; label: string }[] = [
  { id: "7d", label: "7 ngày" }, { id: "30d", label: "30 ngày" }, { id: "12m", label: "12 tháng" },
];
export const OWNER_FILTERS: { id: boolean; label: string }[] = [{ id: false, label: "Mọi Owner" }, { id: true, label: "Chỉ bạn" }];

export type LogFilters = { source: ContactLogSource | null; range: ContactLogRange; mine: boolean };
export const DEFAULT_LOG_FILTERS: LogFilters = { source: null, range: CONTACT_LOG_DEFAULT_RANGE, mine: false };

/** The number in "Lọc (n)": filters that differ from the default. */
export function activeFilterCount(f: LogFilters): number {
  return (f.source !== null ? 1 : 0) + (f.range !== DEFAULT_LOG_FILTERS.range ? 1 : 0) + (f.mine ? 1 : 0);
}

/** The request body: only the keys the contract allows; the cursor goes back exactly as the server wrote it. */
export function contactLogBody(f: LogFilters, before: ContactLogCursor | null = null): ContactLogRequest {
  const body: ContactLogRequest = { action: "owner_contact_copy_log", range: f.range };
  if (f.source) body.source = f.source;
  if (f.mine) body.mine = true;
  if (before) body.before = { before_at: before.before_at, before_id: before.before_id };
  return body;
}

/** "Trong 30 ngày" follows the time filter. */
export function totalsLabel(range: ContactLogRange): string {
  return `Trong ${range === "7d" ? "7 ngày" : range === "30d" ? "30 ngày" : "12 tháng"}`;
}

/** "HV · 03b9…f4" from the first 8 hex of an account id (the server never sends more). */
export function shortCode(prefix: "HV" | "OW", code: string): string {
  return `${prefix} · ${code.slice(0, 4)}…${code.slice(code.length - 2)}`;
}

export type CopierView = { label: string; code: string | null };
export function copierView(item: ContactLogItem): CopierView {
  if (item.by_me) return { label: LOG_COPY.me, code: null };
  if (item.owner_deleted || !item.owner_code) return { label: LOG_COPY.ownerDeleted, code: null };
  return { label: LOG_COPY.otherOwner, code: shortCode("OW", item.owner_code) };
}

export type TargetView = { title: string; sub: string | null; open: "program" | "feedback" | null };
export function targetView(item: ContactLogItem): TargetView {
  if (item.source === "program_member") {
    if (item.target_gone || !item.program_title) return { title: LOG_COPY.programGone, sub: null, open: null };
    return { title: item.program_title, sub: null, open: "program" };
  }
  const code = item.feedback_id ? feedbackCode(item.feedback_id) : "";
  if (item.target_gone || !item.feedback_kind) return { title: LOG_COPY.feedbackGone, sub: code, open: null };
  return { title: `${code} · ${KIND_LABEL[item.feedback_kind]}`, sub: null, open: "feedback" };
}

export type LearnerView = { name: string | null; code: string | null; note: string | null; deleted: boolean };
export function learnerView(item: ContactLogItem): LearnerView {
  if (!item.subject_code) return { name: null, code: null, note: null, deleted: true };
  const code = shortCode("HV", item.subject_code);
  if (item.subject_name) return { name: item.subject_name, code, note: null, deleted: false };
  if (item.source === "feedback") return { name: null, code, note: LOG_COPY.codeOnly, deleted: false };
  return { name: null, code, note: item.subject_contact_off ? LOG_COPY.contactOff : null, deleted: false };
}

export type Meter = { used: number; cap: number; percent: number; capped: boolean; label: string; aria: string; capNotice: string };
export function meterView(used: number, cap: number): Meter {
  const shown = Math.min(used, cap);
  return {
    used: shown, cap, percent: cap > 0 ? Math.round((shown / cap) * 100) : 0, capped: used >= cap,
    label: `Hôm nay bạn đã chép ${shown} / ${cap}`,
    aria: `Đã chép ${shown} trên ${cap} lần trong 24 giờ qua`,
    capNotice: `Bạn đã chép ${cap} / ${cap} trong 24 giờ qua. Nút “Chép email” mở lại khi lần chép cũ nhất quá 24 giờ.`,
  };
}

/** Error code to what the tab shows: forbidden replaces the tab; everything else is "Chưa tải được" or the offline line. */
export function contactLogErrorView(code: string, isOnline: boolean): { forbidden: boolean; message: string } {
  if (code === "owner_access_required") return { forbidden: true, message: LOG_COPY.forbidden };
  if (code === "network" && !isOnline) return { forbidden: false, message: LOG_COPY.offline };
  return { forbidden: false, message: LOG_COPY.loadFailed };
}

/** Append a further page without duplicates. */
export function mergeLogItems(current: ContactLogItem[], next: ContactLogItem[]): ContactLogItem[] {
  const seen: Record<string, true> = {};
  const out: ContactLogItem[] = [];
  for (const item of current.concat(next)) {
    if (seen[item.id]) continue;
    seen[item.id] = true;
    out.push(item);
  }
  return out;
}
