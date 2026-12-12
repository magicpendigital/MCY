// LC1a: what a person reads for each notification (boards "LC1 Học viên · thông báo" and "LC1 Giảng viên · Owner", Owner 5/12).
// The server stores codes and parameters only; the words live here. Calm tone, no exclamation marks, every clock time is Vietnam time
// and says so. Strings that are not on the board are marked NHÁP (awaiting the Owner) next to where they are written.
// Pure functions, no network, iOS 15 safe (INC-001 list; times computed by hand, see liveView).
import { timeMs } from "../backend/liveClassesClient.ts";
import type { NotifyFolded, NotifyItem } from "../backend/notificationsClient.ts";
import { clockVN, dayMonthVN } from "../classes/liveView.ts";

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const WEEKDAYS = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

export type NotifyTone = "moved" | "cancelled" | "ending" | "warning" | "ready" | "info";
export type NotifyText = {
  title: string;
  /** The small line under the title (without the time label). */
  meta: string;
  /** The status pill shown at the start of the meta line, when the board has one. */
  pill: string | null;
  tone: NotifyTone;
  /** Staff only: the action the item offers ("Thêm link", "Xem buổi"). */
  action: "add_link" | "open_session" | null;
};

const str = (v: unknown): string | null => typeof v === "string" && v.length <= 60 && !Number.isNaN(timeMs(v)) ? v : null;
const int = (v: unknown): number | null => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 100000 ? v : null;

/** "Thứ Sáu 22/1" in Vietnam time. */
export function weekdayDayVN(iso: string): string {
  const ms = timeMs(iso);
  if (Number.isNaN(ms)) return "";
  const date = new Date(ms + VN_OFFSET_MS);
  return `${WEEKDAYS[date.getUTCDay()]} ${date.getUTCDate()}/${date.getUTCMonth() + 1}`;
}
/** The Vietnam calendar day of an instant, as a number of days since 1970 (to compare days). */
function vnDayNumber(ms: number): number {
  return Math.floor((ms + VN_OFFSET_MS) / 86400000);
}

/** The time label at the end of the meta line: "10 phút trước", "hôm nay", or "20/1" (board stop 1 and 4). */
export function whenLabel(createdAt: string, nowMs: number): string {
  const ms = timeMs(createdAt);
  if (Number.isNaN(ms)) return "";
  const minutes = Math.floor((nowMs - ms) / 60000);
  if (minutes < 1) return "vừa xong"; // NHÁP
  if (minutes < 60) return `${minutes} phút trước`;
  if (vnDayNumber(ms) === vnDayNumber(nowMs)) return "hôm nay";
  return dayMonthVN(createdAt);
}

/** "Đợt 1" style name of the cohort; the board shows the cohort title. */
const cohortOf = (item: NotifyItem): string => item.cohortTitle ?? "Đợt học"; // NHÁP (fallback when the cohort has no title)

/** Learner items (scope "learner", kinds class.*). Board "LC1 Học viên · thông báo" stops 1, 4 and the PT variants. */
export function learnerText(item: NotifyItem): NotifyText {
  const p = item.payload, cohort = cohortOf(item);
  const seq = int(p.seq);
  const base = { pill: null, tone: "info" as NotifyTone, action: null };
  switch (item.kind) {
    case "class.session_moved": {
      const after = str(p.starts_at_after);
      return { ...base, tone: "moved", pill: "Đã dời", // NHÁP (pill "Đã dời")
        title: after && seq !== null ? `Buổi ${seq} đổi sang ${weekdayDayVN(after)}, ${clockVN(after)}` : `Một buổi của ${cohort} đã đổi giờ`, // NHÁP (fallback)
        meta: `${cohort} · giờ Việt Nam` };
    }
    case "class.session_cancelled": {
      const at = str(p.starts_at);
      return { ...base, tone: "cancelled", pill: "Đã hủy", // NHÁP (pill "Đã hủy")
        title: at && seq !== null ? `Buổi ${seq} (${weekdayDayVN(at)}) đã hủy` : `Một buổi của ${cohort} đã hủy`, // NHÁP (fallback)
        meta: `${cohort} · Lịch buổi bù sẽ hiện ở Lớp của tôi khi có` };
    }
    case "class.cohort_changed":
      if (p.change === "teacher") return { ...base, title: `${cohort} có giảng viên mới`, meta: "Lịch không đổi" };
      return { ...base, tone: "cancelled", pill: "Đợt đã hủy", title: `${cohort} đã hủy`, meta: "Owner sẽ liên hệ qua email về quyền học" }; // NHÁP ("Owner sẽ liên hệ qua email về quyền học")
    case "class.enrolled":
      return { ...base, title: `Bạn đã được ghi danh ${cohort}`, meta: "Xem lịch trong Lớp của tôi" }; // NHÁP ("Bạn đã được ghi danh…")
    case "class.reminder_day": {
      const at = str(p.starts_at);
      return { ...base, title: at && seq !== null ? `Ngày mai ${clockVN(at)} có Buổi ${seq}` : `Ngày mai ${cohort} có buổi học`, // NHÁP (fallback)
        meta: `${cohort} · giờ Việt Nam · Nút vào phòng hiện trong Lớp của tôi` };
    }
    case "class.access_ending": {
      const until = str(p.valid_until);
      const days = p.window === "1d" ? 1 : 7;
      return { ...base, tone: "ending", pill: "Sắp hết hạn", title: `Quyền học ${cohort} còn ${days} ngày`, // NHÁP (pill "Sắp hết hạn")
        meta: until ? `Đến ${dayMonthVN(until)}. Lịch đã qua vẫn xem được` : "Lịch đã qua vẫn xem được" };
    }
    case "class.pt_left": {
      const remaining = int(p.remaining);
      if (remaining === 0) return { ...base, title: `Bạn đã học đủ các buổi PT · ${cohort}`, meta: "Lịch đã qua vẫn xem được" }; // NHÁP (board: "đủ 8 buổi"; the total is not sent)
      return { ...base, tone: "ending", pill: "Còn 1 buổi", title: `${cohort} còn 1 buổi PT`, // NHÁP
        meta: "Liên hệ giảng viên trong buổi gần nhất hoặc email hỗ trợ" };
    }
    default:
      return { ...base, title: "Có thay đổi ở lớp của bạn", meta: "Xem trong Lớp của tôi" }; // NHÁP (unexpected kind)
  }
}

/** Staff items (scope "staff", kinds teach.* and owner.*). Board "LC1 Giảng viên · Owner" stops 1–2 and the states. */
export function staffText(item: NotifyItem): NotifyText {
  const p = item.payload, cohort = cohortOf(item);
  const seq = int(p.seq);
  const base = { pill: null, tone: "info" as NotifyTone, action: null };
  switch (item.kind) {
    case "teach.tomorrow": {
      const at = str(p.starts_at);
      const when = at && seq !== null ? `Ngày mai ${clockVN(at)} có Buổi ${seq}` : `Ngày mai ${cohort} có buổi học`; // NHÁP (fallback)
      if (item.hasLink === false) return { ...base, tone: "warning", action: "add_link", title: `${when} · chưa có link phòng học`,
        meta: `${cohort} · giờ Việt Nam. Học viên chỉ vào được khi có link. Bạn vẫn thêm link được tới lúc học.` };
      return { ...base, tone: "ready", pill: "Sẵn sàng", title: `${when} · đã có link`, meta: `${cohort} · giờ Việt Nam` };
    }
    case "teach.changed_by_owner": {
      const after = str(p.starts_at_after), at = str(p.starts_at);
      if (p.change === "moved") return { ...base, tone: "moved", pill: "Đã dời", action: "open_session", // NHÁP (pill)
        title: after && seq !== null ? `Owner đã dời Buổi ${seq} sang ${weekdayDayVN(after)}, ${clockVN(after)}` : `Owner đã dời một buổi của ${cohort}`, // NHÁP (fallback)
        meta: `${cohort} · Học viên đã được báo trong app` };
      if (p.change === "cancelled") return { ...base, tone: "cancelled", pill: "Đã hủy", action: "open_session", // NHÁP (pill)
        title: at && seq !== null ? `Owner đã hủy Buổi ${seq} (${weekdayDayVN(at)})` : `Owner đã hủy một buổi của ${cohort}`, // NHÁP
        meta: `${cohort} · Học viên đã được báo trong app` };
      if (p.change === "assigned") return { ...base, action: "open_session", title: `Bạn được giao dạy ${cohort}`, meta: "Xem lịch trong Đợt học của tôi" }; // NHÁP
      if (p.change === "unassigned") return { ...base, title: `Bạn không còn dạy ${cohort}`, meta: "Owner đã giao đợt này cho người khác" }; // NHÁP
      return { ...base, tone: "cancelled", pill: "Đợt đã hủy", title: `${cohort} đã hủy`, meta: "Học viên đã được báo trong app" }; // NHÁP (cohort_cancelled)
    }
    case "teach.learner_joined": {
      const who = item.learnerName ?? "1 người chưa cho phép chia sẻ tên"; // NHÁP ("1 người chưa cho phép chia sẻ tên")
      const count = item.enrolledCount !== null ? ` · nay ${item.enrolledCount} người` : "";
      return { ...base, title: `${cohort} có học viên mới`, meta: `${who}${count}` }; // NHÁP (board groups several: "có 2 học viên mới")
    }
    case "owner.link_missing": {
      const at = str(p.starts_at);
      const day = at ? (vnDayNumber(timeMs(at)) === vnDayNumber(Date.now()) ? "hôm nay" : dayMonthVN(at)) : "";
      const head = at && seq !== null ? `Buổi ${seq} · ${cohort} bắt đầu ${clockVN(at)} ${day}` : `Một buổi của ${cohort}`; // NHÁP (fallback)
      if (item.hasLink) return { ...base, tone: "ready", pill: "Sẵn sàng", title: `${head} · đã có link`, meta: "giờ Việt Nam" };
      return { ...base, tone: "warning", title: `${head}, chưa có link`, meta: "Giảng viên đã được báo trong app · giờ Việt Nam" }; // NHÁP (board: "báo lúc 19:30 hôm qua")
    }
    default:
      return { ...base, title: "Có thay đổi ở đợt học", meta: "Xem trong Đợt học của tôi" }; // NHÁP (unexpected kind)
  }
}

/** Board stop 1: "MỚI" (unread when the list was opened) then "TRƯỚC ĐÓ"; newest first inside each group. */
export function groupItems(items: NotifyItem[]): { fresh: NotifyItem[]; earlier: NotifyItem[] } {
  const fresh: NotifyItem[] = [], earlier: NotifyItem[] = [];
  for (const item of items) (item.read ? earlier : fresh).push(item);
  return { fresh, earlier };
}

/** Board stop 5: the folded row ("Và 4 thay đổi khác …"). The server folds per Vietnam day, not per cohort. */
export function foldedText(folded: NotifyFolded): { title: string; meta: string } {
  const [, month, day] = folded.day.split("-");
  return { title: `Và ${folded.count} thay đổi khác · ${Number(day)}/${Number(month)}`, meta: "Gộp lại để danh sách dễ đọc · mở Lớp của tôi" }; // NHÁP ("Gộp lại…")
}

/** Bell label (board R2, plan LC1 accessibility): "Thông báo, 3 mới" or "Thông báo". */
export function bellLabel(unread: number): string {
  return unread > 0 ? `Thông báo, ${unread} mới` : "Thông báo";
}

/** Reminder kinds are the only ones the reminder switches and consent control; the rest always show (board stop 3 footer). */
export const REMINDER_KINDS: readonly string[] = ["class.reminder_day", "class.access_ending", "class.pt_left"];

/** Daily limit field (board: "Mục mới trong app"): a whole number 1..50 (the RPC's range), else null. */
export function parseDailyLimit(text: string): number | null {
  if (!/^\s*\d{1,3}\s*$/.test(text)) return null;
  const value = Number(text.trim());
  return value >= 1 && value <= 50 ? value : null;
}
