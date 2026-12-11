// LC3 screens (plans/active/2026-12-11-lc3-teacher-screens-code.md): copy and small pure helpers for the teacher's "Tài khoản" page and
// the Owner's deletion queue. Boards: canvas Uxw44YQsBvUdCFffPfPcHg (LC3b-Giang-vien-xoa-tai-khoan, LC3b-Owner-hang-doi-xoa), approved by
// the Owner on 11/12/2026 (Q1-Q9 as recommended). Strings marked CHỐT are the Owner's signed-off copy of 10/12
// (docs/status/LC3_Q10_TEACHER_DELETION_COPY_DRAFT.vi.md): never change their meaning. Strings marked NHÁP are the boards' draft copy,
// approved with the boards but still draft. ⚑ = a legal point still waiting for a lawyer; the screens never claim legal approval.
import type { DeletionFailure, TeacherDeletionRefuseCode, TeacherDeletionStatus } from "../backend/teacherDeletionClient";

/** CHỐT: the five refuse reasons, in the board's order, as the teacher reads them after "Lý do:". */
export const REFUSE_REASONS: readonly { code: TeacherDeletionRefuseCode; label: string }[] = [
  { code: "identity_unclear", label: "chưa xác định được danh tính" },
  { code: "not_requested_by_teacher", label: "yêu cầu không phải do giảng viên gửi" },
  { code: "open_dispute", label: "đang có tranh chấp" },
  { code: "duplicate", label: "trùng yêu cầu" },
  { code: "other", label: "lý do khác" },
];
export function refuseLabel(code: TeacherDeletionRefuseCode | null): string {
  for (const r of REFUSE_REASONS) if (r.code === code) return r.label;
  return "lý do khác";
}

export const TEACHER_COPY = {
  // CHỐT (copy doc section 3)
  title: "Xóa tài khoản giảng viên",
  description: "Gửi yêu cầu xóa tài khoản. Owner sẽ xử lý trong vòng 7 ngày. Trong lúc chờ bạn vẫn đăng nhập được.",
  confirm: "Bạn sắp gửi yêu cầu xóa tài khoản. Hồ sơ, chứng chỉ, ảnh chân dung và lịch sử đồng ý của bạn sẽ bị xóa khi Owner duyệt và không khôi phục được. Gõ XÓA để xác nhận.",
  sentBefore: "Đã gửi yêu cầu. Mã yêu cầu của bạn là ",
  sentAfter: ". Bạn có thể rút yêu cầu trước khi Owner duyệt.",
  withdraw: "Rút yêu cầu xóa",
  withdrawn: "Đã rút yêu cầu. Tài khoản của bạn giữ nguyên.",
  refused: (reason: string) => `Yêu cầu chưa được duyệt. Lý do: ${reason}. Bạn có thể gửi lại.`,
  done: "Tài khoản của bạn đã được xóa.",
  openCohorts: "Bạn còn lớp đang chờ hoặc đang diễn ra. Hãy hoàn thành lớp trước, sau đó tài khoản mới xóa được.",
  pendingProposals: "Bạn còn đề xuất lớp đang chờ Owner xem. Hãy rút đề xuất hoặc chờ Owner quyết định.",
  hide: "Ẩn bài giảng của tôi ngay",
  stopIntake: "Ngừng nhận học viên mới cho lớp này",
  oneWay: "Một lần bấm, không tự hiện lại; muốn hiện lại phải nhờ Owner.",
  // CHỐT lists of what is deleted and kept (copy doc section 2); ⚑ marks stay.
  deletedList: ["Hồ sơ giảng viên", "Chứng chỉ", "Ảnh chân dung", "Bản nháp", "Lịch sử đồng ý"],
  keptCodes: "Mã yêu cầu, mốc thời gian, số đếm",
  keptContent: "Nội dung đã duyệt có thể giữ dưới tên Magicpen Digital hoặc giảng viên khác theo thỏa thuận, nếu không thì ẩn",
  // NHÁP (board)
  sectionAccount: "Tài khoản",
  signInLine: "Đăng nhập bằng liên kết email",
  signOutLine: "Đăng xuất khỏi workspace",
  signOut: "Đăng xuất",
  whenApproved: "Khi Owner duyệt sẽ xóa",
  noUndo: "Không khôi phục được.",
  kept: "Được giữ lại",
  mustFinish: "Cần xong trước khi xóa",
  mustFinishCohorts: "Lớp đang chờ hoặc đang diễn ra: hoàn thành lớp",
  mustFinishProposals: "Đề xuất lớp đang chờ: rút hoặc chờ Owner quyết định",
  mustFinishNote: "Bạn vẫn gửi yêu cầu được; Owner chỉ xóa khi các việc này xong.",
  submit: "Gửi yêu cầu xóa tài khoản",
  submitNext: "Bước sau: gõ XÓA để xác nhận.",
  resubmit: "Gửi lại yêu cầu",
  field: "Gõ XÓA",
  cancel: "Hủy",
  send: "Gửi yêu cầu",
  waiting: (day: string) => `Chờ Owner xử lý · gửi ${day}`,
  approvedBefore: "Owner đã duyệt yêu cầu ",
  approvedAfter: ". Tài khoản đang được xóa; bạn sẽ bị đăng xuất khi xong.",
  approvedChip: (day: string) => `Đã duyệt ${day}`,
  blockersLeft: (n: number) => `Còn ${n} việc trước khi xóa được`,
  cohortsCount: (n: number) => `${n} lớp`,
  proposalsCount: (n: number) => `${n} đề xuất`,
  otherBlockers: "Còn mục khác Owner cần xử lý. Bạn không cần làm gì.",
  openProposals: "Mở Đợt học của tôi để rút đề xuất",
  colClass: "Lớp", colStatus: "Trạng thái", colLearners: "Học viên", colIntake: "Nhận học viên mới",
  intakeStopped: "Đã ngừng nhận · muốn mở lại phải nhờ Owner",
  intakeClosed: "Không nhận",
  yourContent: "Bài giảng của bạn",
  visible: (n: number) => `${n} bài đang hiện với học viên.`,
  noneVisible: "Không còn bài nào đang hiện với học viên.",
  hidden: (n: number) => `Đã ẩn ${n} bài.`,
  stopped: "Đã ngừng nhận học viên mới cho lớp này.",
  backHome: "Về trang Một chút yoga",
  loading: "Đang tải yêu cầu xóa…",
  loadFailed: "Chưa tải được thông tin xóa tài khoản. Hãy kiểm tra kết nối rồi thử lại.",
  retry: "Thử lại",
  limit: "Bạn đã thao tác nhiều lần trong 24 giờ qua. Hãy thử lại sau.",
  busy: "Tài khoản đang có thay đổi khác cùng lúc. Trang đã được tải lại, hãy xem rồi bấm lại.",
  off: "Tạm thời chưa gửi yêu cầu xóa trong workspace được. Bạn vẫn có thể yêu cầu xóa qua trang Xóa tài khoản của Một chút yoga.",
  offLink: "Mở trang Xóa tài khoản",
  // NHÁP, not drawn on the board: a failed action that is neither quota nor conflict (kept short, no code shown).
  actionFailed: "Chưa thực hiện được. Hãy kiểm tra kết nối rồi thử lại.",
  noItems: "Chưa đọc được danh sách bài giảng của bạn. Hãy thử lại.",
} as const;

export const OWNER_COPY = {
  // NHÁP (board), except the refuse reasons and the teacher's sentence (CHỐT, above)
  title: "Yêu cầu xóa tài khoản giảng viên",
  kicker: "GIẢNG VIÊN · XÓA TÀI KHOẢN",
  open: (n: number) => `Đang mở (${n})`,
  closed: "Đã đóng",
  reload: "Tải lại",
  colCode: "Mã", colTeacher: "Giảng viên", colStatus: "Trạng thái", colSent: "Gửi", colWaited: "Đã chờ", colBlockers: "Việc chặn", colDecided: "Quyết lúc",
  openRow: "Mở",
  overdue: "Quá 7 ngày",
  days: (n: number) => `${n} ngày`,
  waitedNote: "\"Đã chờ\" tính từ ngày gửi tới hôm nay theo giờ Việt Nam. 7 ngày là mục tiêu xử lý, không phải hạn cứng.",
  closedNote: "Đã xóa, đã rút, đã từ chối. Sau khi xóa chỉ còn mã, mốc thời gian, số đếm",
  back: "Quay lại hàng đợi",
  sentLine: (day: string, waited: string) => `Gửi ${day} · ${waited}`,
  step1: (n: number) => n > 0 ? `Việc chặn · còn ${n}` : "Việc chặn · không còn",
  openCohorts: (n: number, learners: number) => `lớp đang chờ hoặc đang diễn ra · ${learners} học viên`,
  proposals: "đề xuất lớp đang chờ",
  legacy: (kinds: number) => `bản ghi biên tập cũ (${kinds} loại)`,
  cancelled: (learners: number) => `lớp đã hủy còn ${learners} học viên có quyền`,
  blockersNote: "Lớp phải kết thúc, đề xuất phải được rút hoặc quyết. LC3 không tự hủy hay chuyển lớp. Mở nhận học viên lại cho một lớp: nút ở \"Lớp trực tuyến\".",
  noBlockers: (finished: number) => `0 lớp mở · 0 đề xuất · 0 bản ghi cũ.${finished > 0 ? ` ${finished} lớp đã kết thúc (chỉ để biết).` : ""}`,
  openLive: "Mở Lớp trực tuyến",
  reloadCounts: "Tải lại số đếm",
  step2: (items: number, visible: number) => `Nội dung · ${items} bài, ${visible} đang hiện`,
  step2AllHidden: (items: number) => `Nội dung · ${items} bài: ${items} đã ẩn`,
  step2None: "Nội dung · không có bài",
  contentHiddenOnDelete: "Bài không được chuyển sẽ bị ẩn khi xóa. Chuyển nội dung đã duyệt sang tên khác cần thỏa thuận trước",
  contentNoList: "Màn này chưa có danh sách từng bài của giảng viên để chọn chuyển (cần Owner quyết, xem báo cáo LC3c). Nếu không chuyển, bài đang hiện sẽ được ẩn khi xóa.",
  step3: "Duyệt",
  typeCode: "Gõ mã yêu cầu để duyệt",
  notified: (n: number) => `Tôi đã báo cho ${n} học viên của lớp đã hủy (bắt buộc cho tới khi LC1b gửi email tự động)`,
  approve: "Duyệt và xóa",
  approveConfirm: (name: string) => `Duyệt và xóa ngay tài khoản của ${name}? Không hoàn tác được.`,
  approveConfirmTitle: "Duyệt và xóa tài khoản",
  whyOffBlocked: (n: number) => `Chưa duyệt được: còn ${n} việc chặn ở bước 1.`,
  whyOffCode: "Chưa duyệt được: mã chưa khớp với mã yêu cầu.",
  whyOffNotified: "Chưa duyệt được: hãy đánh dấu ô đã báo học viên.",
  whyOffCounts: "Chưa duyệt được: chưa đọc được số đếm. Bấm \"Tải lại số đếm\".",
  step4: "Xóa",
  step4Note: "Duyệt xong thì xóa chạy ngay. Nếu máy chủ báo bận: yêu cầu ở trạng thái \"đã duyệt\", có nút \"Thử xóa lại\".",
  refuseOpen: "Từ chối yêu cầu…",
  refuseTitle: (code: string) => `Từ chối yêu cầu ${code}`,
  refuseReason: "Lý do (giảng viên thấy lý do này)",
  refuseNote: "Ghi chú riêng của Owner (không gửi giảng viên)",
  refuseNoteHint: "Ví dụ: chờ giảng viên xác nhận qua email đăng ký",
  refuseNoteBad: "Ghi chú tối đa 300 ký tự, không dùng dấu < > hay ký tự điều khiển.",
  refusePreview: (sentence: string) => `Giảng viên sẽ thấy: "${sentence}"`,
  refuse: "Từ chối",
  cancel: "Hủy",
  statusSubmitted: "Chờ duyệt",
  statusExecuting: "Đã duyệt · chưa xóa xong",
  statusDone: "Đã xóa",
  statusWithdrawn: "Đã rút",
  statusRefused: "Đã từ chối",
  busy: "Chưa xóa xong: tài khoản giảng viên đang có thao tác khác cùng lúc. Yêu cầu vẫn ở trạng thái đã duyệt.",
  heldBlockers: "Chưa xóa xong: vẫn còn việc chặn (lớp hoặc đề xuất mới xuất hiện). Yêu cầu vẫn ở trạng thái đã duyệt.",
  heldGuard: "Chưa xóa xong: bị chặn bởi bảo vệ dữ liệu. Yêu cầu vẫn ở trạng thái đã duyệt.",
  retryDelete: "Thử xóa lại",
  executeConfirmTitle: "Thử xóa lại tài khoản",
  executeConfirm: (name: string) => `Chạy lại việc xóa tài khoản của ${name}? Không hoàn tác được.`,
  doneNow: "Đã xóa tài khoản. Chỉ còn mã, mốc thời gian và số đếm.",
  replayed: "Tài khoản đã được xóa trước đó. Không có thay đổi mới.",
  doneKept: "Còn lại: mã, mốc thời gian, số đếm lúc duyệt.",
  refusedNow: "Đã từ chối yêu cầu. Giảng viên thấy lý do đã chọn.",
  empty: "Không có yêu cầu nào đang mở.",
  emptyClosed: "Chưa có yêu cầu nào đã đóng.",
  seeClosed: "Xem đã đóng",
  loading: "Đang tải yêu cầu…",
  loadFailed: "Chưa tải được hàng đợi. Hãy kiểm tra kết nối.",
  retry: "Thử lại",
  limit: "Đã đạt giới hạn 100 thao tác trong 24 giờ. Hãy thử lại sau.",
  stale: "Yêu cầu vừa thay đổi (giảng viên rút hoặc Owner khác thao tác). Đã tải lại.",
  off: "Chức năng xóa tài khoản giảng viên đang tắt.",
  missing: "Hàng đợi xóa tài khoản giảng viên chưa có trên máy chủ này. Ô mời và danh sách giảng viên vẫn dùng được.",
  forbidden: "Tài khoản này không có quyền Owner cho việc này.",
  notFound: "Không tìm thấy yêu cầu này nữa. Đã tải lại.",
  notNotified: "Chưa duyệt được: hãy xác nhận đã báo học viên của lớp đã hủy.",
  blocked: "Chưa duyệt được: vẫn còn việc chặn. Đã tải lại số đếm.",
  codeMismatch: "Mã chưa khớp với mã yêu cầu.",
  actionFailed: "Chưa thực hiện được. Hãy kiểm tra kết nối rồi thử lại.",
  noName: "giảng viên này",
  badge: (n: number) => `${n} yêu cầu xóa đang mở`,
} as const;

export function ownerStatusLabel(status: TeacherDeletionStatus): string {
  switch (status) {
    case "submitted": return OWNER_COPY.statusSubmitted;
    case "executing": return OWNER_COPY.statusExecuting;
    case "done": return OWNER_COPY.statusDone;
    case "withdrawn": return OWNER_COPY.statusWithdrawn;
    default: return OWNER_COPY.statusRefused;
  }
}

/** Fixed copy for an Owner action that did not go through (no server code is ever shown). */
export function ownerFailureText(reason: DeletionFailure): string {
  switch (reason) {
    case "off": return OWNER_COPY.off;
    case "limit": return OWNER_COPY.limit;
    case "stale": return OWNER_COPY.stale;
    case "busy": return OWNER_COPY.busy;
    case "blocked": return OWNER_COPY.blocked;
    case "not_notified": return OWNER_COPY.notNotified;
    case "code_mismatch": return OWNER_COPY.codeMismatch;
    case "forbidden": case "signed_out": return OWNER_COPY.forbidden;
    case "not_found": return OWNER_COPY.notFound;
    default: return OWNER_COPY.actionFailed;
  }
}

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Whole calendar days in Vietnam time from the day of `iso` to the day of `nowMs` (0 on the same day; null when unreadable). */
export function vnDaysBetween(iso: string, nowMs: number): number | null {
  const t = Date.parse(iso);
  if (Number.isNaN(t) || !Number.isFinite(nowMs)) return null;
  const day = (ms: number) => Math.floor((ms + VN_OFFSET_MS) / DAY_MS);
  return Math.max(0, day(nowMs) - day(t));
}
/** The 7-day mark is a target only (Q5): it labels a row, it never blocks or hides anything. */
export const TARGET_DAYS = 7;
export function overTarget(days: number | null): boolean {
  return days !== null && days > TARGET_DAYS;
}

/** A request code read one character at a time by screen readers: "XOA-3F9A2C" -> "X O A gạch 3 F 9 A 2 C". */
export function spellCode(code: string): string {
  return code.split("").map(ch => (ch === "-" ? "gạch" : ch)).join(" ");
}
