// TM8 and TM9 (Owner approved 21/12/2026, plan plans/active/2026-12-20-teacher-media-agreement.md sections 13 and 16): the Owner's queue of
// lessons still shown after a teacher withdrew part A, and the per-lesson decision. Pure logic only (no React, no network), so the offline test
// tests/owner-withdrawal-model.test.mjs can check the shapes, the order, the counts and every sentence the screens build from data.
// The words are copied from the design canvas boards TM8 and TM9; "NHÁP" marks the few lines the boards do not have.

export type WithdrawalFilter = "pending" | "handled";
export type WithdrawalItemKind = "lesson" | "live_class" | "proposal";
export type WithdrawalItemState = "waiting" | "removed" | "kept";
export type WithdrawalDecision = "remove" | "keep";
export type WithdrawalItem = { item_id: string; kind: WithdrawalItemKind; title: string; state: WithdrawalItemState; decided_at: string | null; reason: string | null };
export type WithdrawalCase = { case_id: string; teacher_user_id: string; withdrawn_at: string; status: WithdrawalFilter; reagreed_at: string | null; items: WithdrawalItem[] };
export type WithdrawalSummary = { pending_cases: number; pending_items: number };
export type WithdrawalList = WithdrawalSummary & { cases: WithdrawalCase[] };

export const REASON_MAX = 500;
export const QUEUE_PAGE_SIZE = 20;

const KINDS: readonly string[] = ["lesson", "live_class", "proposal"];
const STATES: readonly string[] = ["waiting", "removed", "kept"];
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isCount = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;
const isText = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const isTime = (v: unknown): v is string => typeof v === "string" && Number.isFinite(Date.parse(v));
const isTimeOrNull = (v: unknown) => v === null || isTime(v);

export function isWithdrawalSummary(v: unknown): v is WithdrawalSummary {
  return isObject(v) && isCount(v.pending_cases) && isCount(v.pending_items);
}

export function isWithdrawalItem(v: unknown): v is WithdrawalItem {
  if (!isObject(v) || !isText(v.item_id) || typeof v.title !== "string") return false;
  if (KINDS.indexOf(v.kind as string) < 0 || STATES.indexOf(v.state as string) < 0) return false;
  if (!isTimeOrNull(v.decided_at) || !(v.reason === null || typeof v.reason === "string")) return false;
  // A decided item carries its time; a waiting one carries neither time nor reason.
  return v.state === "waiting" ? v.decided_at === null : v.decided_at !== null;
}

export function isWithdrawalCase(v: unknown): v is WithdrawalCase {
  return isObject(v) && isText(v.case_id) && isText(v.teacher_user_id) && isTime(v.withdrawn_at)
    && (v.status === "pending" || v.status === "handled") && isTimeOrNull(v.reagreed_at)
    && Array.isArray(v.items) && v.items.every(isWithdrawalItem);
}

export function isWithdrawalList(v: unknown): v is WithdrawalList {
  if (!isWithdrawalSummary(v)) return false;
  const cases = (v as unknown as Record<string, unknown>).cases;
  return Array.isArray(cases) && cases.every(isWithdrawalCase);
}

/** dd/mm/yyyy in the Owner's own time zone ("" for a missing or unreadable time). */
export function dayText(iso: string | null): string {
  if (!iso) return "";
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return "";
  const d = new Date(time);
  const two = (n: number) => (n < 10 ? "0" : "") + n;
  return two(d.getDate()) + "/" + two(d.getMonth() + 1) + "/" + d.getFullYear();
}

/** Whole days since the withdrawal (Q3: the app only says "chờ N ngày"; it never acts by itself). Never negative. */
export function daysWaiting(withdrawnAt: string, now: number): number {
  const time = Date.parse(withdrawnAt);
  if (!Number.isFinite(time) || now <= time) return 0;
  return Math.floor((now - time) / 86400000);
}

export const caseCounts = (c: WithdrawalCase) => {
  let waiting = 0, removed = 0, kept = 0;
  for (const item of c.items) {
    if (item.state === "waiting") waiting += 1;
    else if (item.state === "removed") removed += 1;
    else kept += 1;
  }
  return { total: c.items.length, waiting, removed, kept, decided: removed + kept };
};

/** Board TM8 frame 2: "Chờ xem" first, then the oldest withdrawal first; ties by case id so the order never jumps. */
export function sortCases(cases: readonly WithdrawalCase[]): WithdrawalCase[] {
  return cases.slice().sort((a, b) => {
    if (a.status !== b.status) return a.status === "pending" ? -1 : 1;
    const t = Date.parse(a.withdrawn_at) - Date.parse(b.withdrawn_at);
    if (t !== 0) return t;
    return a.case_id < b.case_id ? -1 : a.case_id > b.case_id ? 1 : 0;
  });
}

/** Both reads of the queue joined: a case found in both answers (it moved between the reads) keeps the newer status, "handled". */
export function mergeCases(pending: readonly WithdrawalCase[], handled: readonly WithdrawalCase[]): WithdrawalCase[] {
  const byId = new Map<string, WithdrawalCase>();
  for (const c of pending) byId.set(c.case_id, c);
  for (const c of handled) byId.set(c.case_id, c);
  return sortCases(Array.from(byId.values()));
}

/** Board TM9 frame 1: lessons not decided yet on top, decided ones below; the server's order is kept inside each group. */
export function sortItems(items: readonly WithdrawalItem[]): WithdrawalItem[] {
  const waiting = items.filter(i => i.state === "waiting");
  return waiting.concat(items.filter(i => i.state !== "waiting"));
}

/** The latest case of one teacher (a teacher can withdraw, agree again and withdraw again). */
export function latestCaseFor(cases: readonly WithdrawalCase[], teacherId: string): WithdrawalCase | null {
  let best: WithdrawalCase | null = null;
  for (const c of cases) if (c.teacher_user_id === teacherId && (!best || Date.parse(c.withdrawn_at) > Date.parse(best.withdrawn_at))) best = c;
  return best;
}

/** The reason as it will be sent: trimmed; valid from 1 to 500 characters (counted as the person sees them). */
// Counted the way the server counts (JavaScript length of the trimmed text), so the counter never lets through what the Edge refuses.
export const reasonLength = (text: string): number => text.trim().length;
export const reasonValid = (text: string): boolean => { const n = reasonLength(text); return n >= 1 && n <= REASON_MAX; };

/** Live classes and class proposals only take "keep" (plan section 16; closing or approving them stays with the old buttons). */
export const canRemove = (item: WithdrawalItem): boolean => item.kind === "lesson";

/**
 * What a button on a lesson card would decide. "Đổi quyết định" on a kept lesson opens the remove box; on a removed one, the keep box
 * (question Q4: from removed to kept reuses the ⚑ box). A kept live class or proposal has nothing to change to.
 */
export function changeTo(item: WithdrawalItem): WithdrawalDecision | null {
  if (item.state === "removed") return "keep";
  if (item.state === "kept") return canRemove(item) ? "remove" : null;
  return null;
}

/** The decision applied to a case on the screen after the server accepted it (the case turns "handled" when nothing waits). */
export function applyDecision(c: WithdrawalCase, item: WithdrawalItem): WithdrawalCase {
  const items = c.items.map(i => (i.item_id === item.item_id ? item : i));
  const status = c.reagreed_at !== null || items.every(i => i.state !== "waiting") ? "handled" : "pending";
  return { ...c, items, status };
}

export type RosterCell =
  | { kind: "none" }
  | { kind: "pending"; caseId: string; waiting: number }
  | { kind: "handled"; caseId: string; removed: number; kept: number }
  | { kind: "nothing_shown" };

/**
 * Board TM8 frame 1, column "Việc xem bài": a waiting case ("Chờ xem · N bài", N = lessons not decided), a handled one ("Đã xử lý · R gỡ, K giữ"),
 * a teacher who withdrew part A with nothing shown at the time ("Không có bài đang hiện"), otherwise a dash ("Không có việc").
 */
export function rosterCell(cases: readonly WithdrawalCase[], teacherId: string, withdrewA: boolean): RosterCell {
  const c = latestCaseFor(cases, teacherId);
  if (c && c.items.length > 0) {
    const n = caseCounts(c);
    return c.status === "pending" ? { kind: "pending", caseId: c.case_id, waiting: n.waiting } : { kind: "handled", caseId: c.case_id, removed: n.removed, kept: n.kept };
  }
  return withdrewA || c ? { kind: "nothing_shown" } : { kind: "none" };
}

// ---------- words (boards TM8 and TM9, character for character) ----------
export const OWX = {
  // TM8 frame 1
  tabCount: (n: number) => `${n} việc cần xem`,
  stripRegion: "Việc cần Owner xem",
  strip: (teachers: number, lessons: number) => `${teachers} giảng viên đã rút phần A. ${lessons} bài đang hiện chờ bạn quyết.`,
  stillShown: "Bài chưa quyết vẫn hiện cho học viên.",
  openQueue: "Mở hàng đợi xem bài",
  column: "Việc xem bài",
  cellPending: (n: number) => `Chờ xem · ${n} bài`,
  cellHandled: (removed: number, kept: number) => `Đã xử lý · ${removed} gỡ, ${kept} giữ`,
  cellNothing: "Không có bài đang hiện",
  cellNone: "—",
  cellNoneLabel: "Không có việc",
  view: "Xem",
  viewAgain: "Xem lại",
  // TM8 frame 2
  queueKicker: "Giảng viên",
  queueTitle: "Xem bài sau khi giảng viên rút phần A",
  queueLead: "Giảng viên rút phần A không làm bài tự bị gỡ. Bạn xem và quyết từng bài.",
  filterGroup: "Lọc hàng đợi",
  filterPending: (n: number) => `Chờ xem (${n})`,
  filterHandled: (n: number) => `Đã xử lý (${n})`,
  filterAll: (n: number) => `Tất cả (${n})`,
  table: "Hàng đợi xem bài",
  colTeacher: "Giảng viên", colDate: "Ngày rút", colItems: "Bài cần xem", colDecided: "Đã quyết", colStatus: "Trạng thái", colOpen: "Mở",
  decidedOf: (decided: number, total: number) => `${decided} trên ${total}`,
  statusPending: "Chờ xem",
  statusHandled: "Đã xử lý",
  accountStopped: "Tài khoản đã ngừng",
  accountActive: "Tài khoản đang hoạt động",
  /** Q3 (Owner 21/12): the only reminder the app gives. */
  waitingDays: (n: number) => `chờ ${n} ngày`,
  cardPending: (day: string, total: number, decided: number) => `Rút ngày ${day} · ${total} bài cần xem · đã quyết ${decided} trên ${total}`,
  cardHandled: (day: string, total: number, decided: number) => `Rút ngày ${day} · ${total} bài · đã quyết ${decided} trên ${total}`,
  cardStopped: " · tài khoản đã ngừng",
  queueFooter: "Chỉ hiện giảng viên đã rút phần A và còn bài đang hiện lúc rút. Không hiện email hay mã tài khoản.",
  // TM8 frame 3
  bellRegion: "Chuông thông báo của Owner",
  bellHeading: "Thông báo",
  bellTitle: (name: string) => `${name} đã rút phần A`,
  bellLine: (n: number, day: string) => `${n} bài đang hiện chờ bạn xem · ${day} · trong app`,
  homeRegion: "Trang đầu của Owner: việc cần làm",
  homeTitle: "Xem bài sau khi giảng viên rút phần A",
  homeLine: (teachers: number, lessons: number) => `${teachers} giảng viên · ${lessons} bài chờ bạn quyết`,
  homeOpen: "Mở",
  // TM9 frame 1
  back: "Quay lại hàng đợi",
  reviewKicker: "Xem bài sau khi rút phần A",
  withdrawnBadge: (day: string) => `Đã rút phần A · ${day}`,
  progressBadge: (decided: number, total: number) => `Chờ xem · đã quyết ${decided} trên ${total}`,
  note: "Bài chỉ bị gỡ khi bạn bấm \"Gỡ khỏi học viên\". Bài chưa quyết vẫn hiện cho học viên. Bản nháp của giảng viên luôn còn.",
  shownAt: "Hiện ở",
  used: "Dùng của giảng viên",
  usedUnknown: "Chưa rõ, bấm \"Xem trước\" để kiểm",
  removedWhere: "Không còn hiện cho học viên. Bản nháp của giảng viên vẫn còn.",
  ownerReason: "Lý do của Owner",
  preview: "Xem trước",
  remove: "Gỡ khỏi học viên",
  keep: "Giữ lại",
  change: "Đổi quyết định",
  chipWaiting: "Chờ xem",
  chipKept: (day: string) => `Giữ lại · ${day}`,
  chipRemoved: (day: string) => `Đã gỡ · ${day}`,
  reasonRemove: "Lý do gỡ bài này",
  reasonKeep: "Lý do giữ bài này",
  reasonHint: "Viết bằng lời của bạn. Lý do được ghi lại để Owner xem lại sau; giảng viên chỉ được báo kết quả, không kèm lý do.",
  reasonMissing: "Hãy viết lý do trước khi tiếp tục.",
  counter: (n: number) => `${n} trên ${REASON_MAX} ký tự`,
  next: "Tiếp tục",
  cancel: "Hủy",
  // TM9 frame 2
  removeTitle: "Gỡ bài này khỏi học viên?",
  removeText: (title: string) => `Bài "${title}" sẽ không còn hiện cho học viên trong ứng dụng, kể cả ở danh mục và khóa. Bản nháp của giảng viên vẫn còn. Lý do của bạn được ghi lại.`,
  yourReason: "Lý do của bạn",
  keepTitle: "Giữ bài này lại?",
  keepText: (title: string) => `Bài "${title}" tiếp tục hiện cho học viên, kể cả hình ảnh hoặc giọng nói của giảng viên đã rút phần A. Lý do của bạn được ghi lại. Giảng viên chỉ được báo kết quả, không kèm lý do.`,
  legalFlag: "⚑ pháp lý",
  goBack: "Quay lại",
  // TM9 frame 3
  nothingTitle: "Không cần làm gì",
  nothingText: "Giảng viên này không có bài nào đang hiện cho học viên.",
  loadingItems: "Đang tải các bài của giảng viên…",
  doneTitle: (total: number, removed: number, kept: number) => `Đã xem xong ${total} bài: ${removed} bài đã gỡ, ${kept} bài giữ lại.`,
  doneText: "Hàng trong hàng đợi chuyển sang \"Đã xử lý\". Bạn vẫn xem lại lý do và đổi quyết định được.",
  reagreedTitle: (day: string) => `Giảng viên đã đồng ý lại phần A ngày ${day}.`,
  reagreedText: "Các bài chưa quyết không cần xem nữa. Bài bạn đã gỡ vẫn giữ trạng thái \"Đã gỡ\" cho đến khi bạn đổi.",
  saveFailed: "Chưa lưu được quyết định. Chưa có bài nào bị đổi. Lý do của bạn vẫn còn ở khung, hãy thử lại.",
  retry: "Thử lại",
  offline: "Chưa có mạng. Bạn xem được trang này, nhưng chưa quyết được. Khi có mạng lại, hãy bấm \"Thử lại\".",
  changed: "Bài này vừa có người xử lý hoặc vừa đổi. Hãy tải lại trang để xem tình trạng mới nhất.",
  reloadPage: "Tải lại trang",
  // NHÁP: not on the boards. Reused from the Owner's deletion queue (LC3b) and the content hub, or plain labels for the two non-lesson kinds.
  queueLoading: "Đang tải…",
  queueFailed: "Chưa tải được hàng đợi. Hãy kiểm tra kết nối.",
  more: (n: number) => `Xem thêm ${n}`,
  unnamed: "Chưa đặt tên hiển thị",
  kindLiveClass: "Lớp trực tiếp",
  kindProposal: "Đề xuất lớp",
} as const;

/** Board TM8 frame 2 (phone): the one line under a teacher's name on a queue card. */
export function queueCardLine(c: WithdrawalCase, active: boolean | null): string {
  const n = caseCounts(c);
  const day = dayText(c.withdrawn_at);
  const line = c.status === "pending" ? OWX.cardPending(day, n.total, n.decided) : OWX.cardHandled(day, n.total, n.decided);
  return active === false ? line + OWX.cardStopped : line;
}

/** Board TM9 frame 3, state C or D for a handled case (null while lessons still wait). */
export function finishedNotice(c: WithdrawalCase): { title: string; text: string } | null {
  if (c.reagreed_at !== null) return { title: OWX.reagreedTitle(dayText(c.reagreed_at)), text: OWX.reagreedText };
  if (c.status !== "handled" || c.items.length === 0) return null;
  const n = caseCounts(c);
  return { title: OWX.doneTitle(n.total, n.removed, n.kept), text: OWX.doneText };
}
