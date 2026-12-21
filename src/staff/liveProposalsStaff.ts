// LC2 part 2 staff screens (plan plans/done/2026-12-12-lc2-ui.md, board LC2-Tao-lop approved 5/12): pure helpers of the teacher
// section "Đề xuất lớp" and the Owner's proposal section in "Lớp trực tuyến". No React, no network: readers of the owner-control-plane
// live_proposal* answers (checked with the same contract the Edge uses), the teacher form check (same text cleaning and limits as the
// server), request bodies, labels and the error-code → calm Vietnamese map. Tested by tests/live-proposals-ui.test.mjs.
// Copy: board text is kept word for word; every string that is NOT on the board is marked NHÁP (awaiting the Owner).
// iOS 15 (INC-001): no .at(), structuredClone, findLast, toSorted, lookbehind; ids come from src/compat.

import { newId } from "../compat/index.ts";
import {
  cleanProposalText, codePoints, hasLetterOrDigit, isLiveProposalAnswer, isLiveProposalSettings, isLiveProposalsRead, LIVE_PROPOSAL_DECLINE_CODES,
  LIVE_PROPOSAL_LIMITS, type LiveProposal, type LiveProposalDeclineCode, type LiveProposalKind, type LiveProposalStatus,
} from "../../supabase/functions/_shared/liveProposalsContract.ts";
import { COPY as LIVE_COPY } from "./liveClassesStaff.ts";
import { READ_ONLY_REASON } from "./teacherAgreementCopy.ts";
import { fromVnInput, toVnInput, vnDay, vnDayTime } from "./earlyAccessOwner.ts";

export { LIVE_PROPOSAL_DECLINE_CODES, LIVE_PROPOSAL_LIMITS, toVnInput, vnDay, vnDayTime };
export type { LiveProposal, LiveProposalDeclineCode, LiveProposalKind, LiveProposalStatus };

const DAY = 86400000;

// ---- Read answers ------------------------------------------------------------------------------------------------------------
export type ProposalLimits = { pending_max: number; daily_writes_max: number; pending: number; writes_24h: number };
export type ProposalCourse = { item_id: string; title: string | null };
export type TeacherProposalsRead =
  | { enabled: false; role: "teacher" }
  | { enabled: true; role: "teacher"; limits: ProposalLimits; courses: ProposalCourse[]; proposals: LiveProposal[] };
export type ProposalSettings = { live_enabled: boolean; teacher_proposals_enabled: boolean; revision: number };
export type OwnerProposalsRead = { enabled: boolean; role: "owner"; settings: ProposalSettings; proposals: LiveProposal[] };

/** live_proposals_read as a teacher sees it; null when the answer is not the contract shape (or is the Owner's). */
export function readTeacherProposals(v: unknown): TeacherProposalsRead | null {
  if (!isLiveProposalsRead(v)) return null;
  const r = v as Record<string, unknown>;
  return r.role === "teacher" ? r as unknown as TeacherProposalsRead : null;
}
/** live_proposals_read as the Owner sees it (switches included). */
export function readOwnerProposals(v: unknown): OwnerProposalsRead | null {
  if (!isLiveProposalsRead(v)) return null;
  const r = v as Record<string, unknown>;
  return r.role === "owner" ? r as unknown as OwnerProposalsRead : null;
}
/** The answer of save / withdraw (teacher view) or decide (owner view). */
export function readProposalAnswer(v: unknown, view: "teacher" | "owner"): (LiveProposal & { replayed: boolean }) | null {
  return isLiveProposalAnswer(v, view) ? v as LiveProposal & { replayed: boolean } : null;
}
export function readProposalSettings(v: unknown): (ProposalSettings & { replayed: boolean }) | null {
  return isLiveProposalSettings(v) ? v as ProposalSettings & { replayed: boolean } : null;
}

// ---- Labels ------------------------------------------------------------------------------------------------------------------
export const PROPOSAL_KIND_LABEL: Record<LiveProposalKind, string> = { group: "Lớp nhóm", pt_1_1: "PT 1 kèm 1" };
/** Board 2 status names. */
export const PROPOSAL_STATUS_LABEL: Record<LiveProposalStatus, string> = {
  pending: "Chờ Owner mở", opened: "Đã mở", declined: "Owner chưa mở", withdrawn: "Đã rút",
};
export const PROPOSAL_STATUS_TONE: Record<LiveProposalStatus, "info" | "ok" | "soon" | "off"> = {
  pending: "info", opened: "ok", declined: "soon", withdrawn: "off",
};
/** Board 5 "Chưa mở đề xuất này" options, in the board's order (= LIVE_PROPOSAL_DECLINE_CODES). */
export const DECLINE_LABEL: Record<LiveProposalDeclineCode, string> = {
  schedule_conflict: "Trùng lịch", course_not_ready: "Khóa chưa sẵn sàng", capacity: "Chưa đủ chỗ hoặc học viên",
  pricing_pending: "Chưa chốt gói, giá", other: "Lý do khác",
};
/** The teacher's line under "Owner chưa mở" (board: "Lý do: trùng lịch"; the other four are the board's option names in lower case). */
export function declineLine(code: LiveProposalDeclineCode | null): string {
  if (!code) return "";
  return `Lý do: ${code === "other" ? "khác" : DECLINE_LABEL[code].toLowerCase()}`;
}

/** "8 buổi · từ 16/1 07:00 · 60 phút" from what the teacher gave; "—" when nothing was given. */
export function scheduleLine(p: Pick<LiveProposal, "desired_sessions" | "planned_first_session_at" | "duration_minutes">): string {
  const parts: string[] = [];
  if (p.desired_sessions !== null) parts.push(`${p.desired_sessions} buổi`);
  if (p.planned_first_session_at) parts.push(`từ ${vnDayTime(p.planned_first_session_at)}`);
  if (p.duration_minutes !== null) parts.push(`${p.duration_minutes} phút`);
  return parts.length ? parts.join(" · ") : "—";
}
/** The small line under a teacher row: "Lớp nhóm · 8 buổi". */
export function teacherRowLine(p: LiveProposal): string {
  return p.desired_sessions !== null ? `${PROPOSAL_KIND_LABEL[p.kind]} · ${p.desired_sessions} buổi` : PROPOSAL_KIND_LABEL[p.kind];
}
/** Owner card second line: "{kind} · {teacher} · gửi d/m hh:mm". */
export function ownerCardLine(p: LiveProposal): string {
  return `${PROPOSAL_KIND_LABEL[p.kind]} · ${p.teacher_name || COPY.teacherFallback} · gửi ${vnDayTime(p.created_at)}`;
}
/** Owner card third line: "{n} buổi dự kiến · có ghi chú" (+ "cần đặt số buổi trả phí" for a pending PT). */
export function ownerCardDetail(p: LiveProposal): string {
  const parts: string[] = [];
  if (p.desired_sessions !== null) parts.push(`${p.desired_sessions} buổi dự kiến`);
  if (p.status === "pending" && p.kind === "pt_1_1") parts.push("cần đặt số buổi trả phí");
  if (p.has_note) parts.push("có ghi chú");
  if (p.status === "declined") parts.push(declineLine(p.decline_reason_code));
  return parts.join(" · ");
}

// ---- Quota -------------------------------------------------------------------------------------------------------------------
export type QuotaState = "pending_full" | "daily_full" | null;
/** Board 2: at 10 pending the teacher cannot send more; at 20 writes in 24 hours neither send nor edit. Withdraw is never limited. */
export function quotaState(l: ProposalLimits): QuotaState {
  if (l.writes_24h >= l.daily_writes_max) return "daily_full";
  if (l.pending >= l.pending_max) return "pending_full";
  return null;
}
export const canCreate = (q: QuotaState) => q === null;
export const canEdit = (q: QuotaState) => q !== "daily_full";

// ---- Copy (board text word for word; NHÁP = not on the board) -------------------------------------------------------------------
export const COPY = {
  // Board LC2-Tao-lop (approved 5/12).
  teacherOff: "Đề xuất lớp chưa mở cho giảng viên. Liên hệ Owner nếu bạn cần mở lớp.",
  pendingFullWarn: "Bạn đang có 10 đề xuất chờ Owner mở, là mức tối đa. Rút bớt một đề xuất hoặc chờ Owner xem rồi gửi tiếp.",
  pendingFull: "Bạn đã có 10 đề xuất đang chờ. Rút bớt hoặc chờ Owner xem.",
  dailyFull: "Bạn đã gửi nhiều lần trong 24 giờ. Thử lại sau.",
  closed: "Đề xuất này vừa được Owner mở, chưa mở hoặc bạn đã rút. Tải lại để xem trạng thái mới.",
  courseInvalid: "Chỉ đề xuất được cho khóa trực tuyến của bạn đã được duyệt và đang hiện.",
  teacherNotActive: "Giảng viên này không còn hoạt động. Chọn người khác.",
  courseHint: "Chỉ hiện khóa trực tuyến của bạn đã được Owner duyệt và đang hiện.",
  teacherLockedHint: "Lớp bạn đề xuất luôn do bạn dạy. Muốn người khác dạy, nhờ Owner.",
  capacityHint: "Owner chốt sĩ số tối đa khi mở lớp.",
  notePlaceholder: "Không ghi tên hay thông tin của học viên. Ví dụ: muốn mở trước Tết.",
  ownerSets: "sĩ số tối đa, số buổi trả phí (PT), hạn dùng tự động, ghi danh học viên. Bạn không cần nhập những mục này.",
  formFoot: "Đề xuất chưa hiện với học viên. Owner xem rồi mở lớp hoặc báo lý do chưa mở.",
  editRule: "Sửa đề xuất chỉ được khi đang chờ. Đề xuất đã mở, bị chưa mở hay đã rút thì không sửa nữa; muốn thử lại thì “Đề xuất lại” tạo một bản mới.",
  ownerListNote: "Đề xuất chưa hiện với học viên và chưa chiếm lịch. Owner mở lớp thì đợt học mới mới có lịch, có thể ghi danh.",
  // NHÁP (not on the board; awaiting the Owner).
  // Board lines with the designer's notes (question numbers, audit names) taken out (R2 M3); meaning kept, wording changed, so NHÁP.
  afterOpen: "Sau khi Owner mở lớp, bạn quản lý buổi học ở “Đợt học của tôi”: thêm, dời, hủy buổi (luật báo trước 24 giờ vẫn áp dụng), đánh dấu đã học. Tên lớp, hình thức, sĩ số, số buổi trả phí và hạn dùng do Owner sửa.", // NHÁP
  serverRechecks: "Máy chủ kiểm lại mọi điều trên khi bấm.", // NHÁP
  openAudit: "Bấm hai lần không tạo hai đợt.", // NHÁP
  declineAudit: "Chỉ chọn một lý do có sẵn, không có ô chữ tự do.", // NHÁP
  courseUntitled: "Khóa chưa có tên", // NHÁP
  editUnchanged: "Không có gì thay đổi; đề xuất giữ nguyên.", // NHÁP
  sentAgain: "Đề xuất này đã được gửi trước đó; không tạo bản thứ hai.", // NHÁP
  saved: "Đã lưu đề xuất.", // NHÁP
  sent: "Đã gửi đề xuất cho Owner.", // NHÁP
  withdrawn: "Đã rút đề xuất.", // NHÁP
  dailyFullEdit: "Bạn đã gửi hoặc sửa nhiều lần trong 24 giờ. Thử lại sau.", // NHÁP
  teacherFallback: "Giảng viên", // NHÁP
  ownerUnavailable: "Đề xuất lớp chưa mở trên máy chủ này. Khi bật trên máy chủ, phần này sẽ dùng được.", // NHÁP
  teacherForbidden: "Tài khoản giảng viên chưa kích hoạt hoặc chưa có quyền đề xuất lớp.", // NHÁP
  ownerClosed: "Đề xuất này đã được xử lý hoặc giảng viên đã rút. Đã tải lại để xem trạng thái mới.", // NHÁP
  ownerCourseInvalid: "Khóa của đề xuất này không còn được duyệt hoặc đã ẩn, nên chưa mở được lớp.", // NHÁP
  keyReused: "Lần gửi này trùng một yêu cầu trước. Đã tải lại danh sách; xem đề xuất đã có trong danh sách chưa trước khi gửi lại.", // NHÁP
  emptyTeacher: "Bạn chưa gửi đề xuất lớp nào.", // NHÁP
  emptyOwnerPending: "Chưa có đề xuất nào đang chờ mở.", // NHÁP
  emptyOwnerDone: "Chưa có đề xuất nào đã xử lý.", // NHÁP
  noCourses: "Bạn chưa có khóa trực tuyến nào đã được duyệt và đang hiện, nên chưa đề xuất lớp được.", // NHÁP
  noteKept: "Đề xuất này đã có ghi chú cho Owner. Để trống ô này thì giữ ghi chú cũ; nhập chữ mới thì thay ghi chú cũ.", // NHÁP
  noteRemove: "Xóa ghi chú đã gửi", // NHÁP
  withdrawBody: "Owner sẽ không thấy đề xuất này trong danh sách chờ nữa. Rút rồi không sửa được; muốn thử lại thì “Đề xuất lại”.", // NHÁP
  switchOn: "Giảng viên đang hoạt động gửi được đề xuất lớp cho khóa trực tuyến đã duyệt của mình. Đề xuất chưa hiện với học viên.", // NHÁP
  switchOff: "Khi tắt: giảng viên không gửi, sửa hay rút được đề xuất. Owner vẫn xem, mở hoặc chưa mở các đề xuất đã có.", // NHÁP
  switchNeedsLive: "Lớp trực tuyến đang tắt nên giảng viên chưa thấy phần đề xuất, kể cả khi công tắc này bật.", // NHÁP
  switchConfirmOn: "Giảng viên đang hoạt động sẽ thấy mục “Đề xuất lớp” và gửi được đề xuất. Mỗi giảng viên có tối đa 10 đề xuất đang chờ và 20 lần gửi hoặc sửa mỗi 24 giờ.", // NHÁP
  switchConfirmOff: "Giảng viên không gửi, sửa hay rút được đề xuất nữa. Các đề xuất đã có giữ nguyên; Owner vẫn mở hoặc chưa mở được.", // NHÁP
  // Field errors (NHÁP).
  errCourse: "Hãy chọn một khóa trực tuyến.", // NHÁP
  errTitle: "Hãy đặt tên lớp, có ít nhất một chữ hoặc số.", // NHÁP
  errTitleLong: "Tên lớp tối đa 120 ký tự.", // NHÁP
  errCapacity: "Sĩ số mong muốn từ 1 đến 500, hoặc để trống.", // NHÁP
  errSessions: "Số buổi dự kiến từ 1 đến 200, hoặc để trống.", // NHÁP
  errDuration: "Thời lượng từ 15 đến 240 phút, hoặc để trống.", // NHÁP
  errFirst: "Buổi đầu dự kiến phải ở tương lai và không quá 366 ngày nữa.", // NHÁP
  errNote: "Ghi chú tối đa 300 ký tự.", // NHÁP
  errReason: "Hãy chọn một lý do.", // NHÁP
  errMaxLearners: "Sĩ số tối đa từ 1 đến 500, hoặc để trống.", // NHÁP
  errPaidSessions: "Số buổi trả phí từ 1 đến 200.", // NHÁP
  errAutoMaxDays: "Hạn dùng tối đa từ 7 đến 400 ngày.", // NHÁP
} as const;

// ---- Teacher form ----------------------------------------------------------------------------------------------------------
export type ProposalFormInput = {
  courseItemId: string; kind: LiveProposalKind; title: string; desiredCapacity: string; firstSessionAt: string; durationMinutes: string;
  desiredSessions: string; note: string; removeNote: boolean;
};
export type ProposalFormErrors = Partial<Record<"courseItemId" | "title" | "desiredCapacity" | "firstSessionAt" | "durationMinutes" | "desiredSessions" | "note", string>>;
export type ProposalValue = {
  courseItemId: string; kind: LiveProposalKind; title: string; desiredCapacity: number | null; plannedFirstSessionAt: string | null;
  durationMinutes: number | null; desiredSessions: number | null; note: string; removeNote: boolean;
};

const intIn = (raw: string, min: number, max: number): number | null => {
  const t = raw.trim();
  if (!/^\d{1,4}$/.test(t)) return null;
  const n = Number(t);
  return n >= min && n <= max ? n : null;
};

/** An empty form, or one filled from a proposal (edit, or "Đề xuất lại" = a new copy). The note is never returned to a teacher. */
export function proposalFormFrom(p: LiveProposal | null, courses: ProposalCourse[]): ProposalFormInput {
  if (!p) return { courseItemId: courses.length === 1 ? courses[0].item_id : "", kind: "group", title: "", desiredCapacity: "", firstSessionAt: "",
    durationMinutes: "", desiredSessions: "", note: "", removeNote: false };
  return { courseItemId: p.course_item_id, kind: p.kind, title: p.title, desiredCapacity: p.kind === "group" && p.desired_capacity !== null ? String(p.desired_capacity) : "",
    firstSessionAt: toVnInput(p.planned_first_session_at), durationMinutes: p.duration_minutes !== null ? String(p.duration_minutes) : "",
    desiredSessions: p.desired_sessions !== null ? String(p.desired_sessions) : "", note: "", removeNote: false };
}

/**
 * Mirrors the server checks (the server checks again). `keepPlanned`: on an edit, the stored planned time may stay as it is after it
 * passed; a new or changed one must be in the future and under 366 days ahead.
 */
export function validateProposalForm(input: ProposalFormInput, opts: { now: number; keepPlanned?: string | null }): { errors: ProposalFormErrors; value: ProposalValue | null } {
  const errors: ProposalFormErrors = {};
  if (!/^[a-z0-9_-]{1,80}$/.test(input.courseItemId)) errors.courseItemId = COPY.errCourse;
  const title = cleanProposalText(input.title, false);
  if (!title || !hasLetterOrDigit(title)) errors.title = COPY.errTitle;
  else if (codePoints(title) > LIVE_PROPOSAL_LIMITS.titleMax) errors.title = COPY.errTitleLong;
  let desiredCapacity: number | null = null;
  if (input.kind === "group" && input.desiredCapacity.trim()) {
    desiredCapacity = intIn(input.desiredCapacity, LIVE_PROPOSAL_LIMITS.capacity[0], LIVE_PROPOSAL_LIMITS.capacity[1]);
    if (desiredCapacity === null) errors.desiredCapacity = COPY.errCapacity;
  }
  let desiredSessions: number | null = null;
  if (input.desiredSessions.trim()) {
    desiredSessions = intIn(input.desiredSessions, LIVE_PROPOSAL_LIMITS.sessions[0], LIVE_PROPOSAL_LIMITS.sessions[1]);
    if (desiredSessions === null) errors.desiredSessions = COPY.errSessions;
  }
  let durationMinutes: number | null = null;
  if (input.durationMinutes.trim()) {
    durationMinutes = intIn(input.durationMinutes, LIVE_PROPOSAL_LIMITS.durationMinutes[0], LIVE_PROPOSAL_LIMITS.durationMinutes[1]);
    if (durationMinutes === null) errors.durationMinutes = COPY.errDuration;
  }
  let plannedFirstSessionAt: string | null = null;
  if (input.firstSessionAt.trim()) {
    const kept = opts.keepPlanned && toVnInput(opts.keepPlanned) === input.firstSessionAt.trim() ? opts.keepPlanned : null;
    if (kept) plannedFirstSessionAt = kept;
    else {
      const iso = fromVnInput(input.firstSessionAt);
      const at = iso ? Date.parse(iso) : NaN;
      if (!iso || Number.isNaN(at) || at <= opts.now || at >= opts.now + LIVE_PROPOSAL_LIMITS.planAheadDays * DAY) errors.firstSessionAt = COPY.errFirst;
      else plannedFirstSessionAt = iso;
    }
  }
  const note = input.removeNote ? "" : cleanProposalText(input.note, true);
  if (codePoints(note) > LIVE_PROPOSAL_LIMITS.noteMax) errors.note = COPY.errNote;
  if (Object.keys(errors).length) return { errors, value: null };
  return { errors, value: { courseItemId: input.courseItemId, kind: input.kind, title, desiredCapacity, plannedFirstSessionAt, durationMinutes,
    desiredSessions, note, removeNote: input.removeNote } };
}

/** A fresh idempotency key for one "Gửi đề xuất" dialog (kept across retries of that dialog, renewed only after idempotency_key_reused). */
export function proposalKey(random: string = newId()): string {
  return `lc2-proposal-${random.replace(/[^A-Za-z0-9_-]/g, "")}`.slice(0, 100);
}

/**
 * live_proposal_save body. New: idempotencyKey + expectedRevision 0, the note only when written. Edit: proposalId + its revision;
 * the note is left out to keep the stored one, '' removes it (the remove box wins over typed text), a new text replaces it.
 */
export function proposalSaveBody(v: ProposalValue, edit: { id: string; revision: number } | null, key: string): Record<string, unknown> {
  const body: Record<string, unknown> = { action: "live_proposal_save", kind: v.kind, title: v.title, courseItemId: v.courseItemId,
    desiredSessions: v.desiredSessions, desiredCapacity: v.kind === "group" ? v.desiredCapacity : null, plannedFirstSessionAt: v.plannedFirstSessionAt,
    durationMinutes: v.durationMinutes, expectedRevision: edit ? edit.revision : 0 };
  if (edit) {
    body.proposalId = edit.id;
    // "Xóa ghi chú đã gửi" wins over any text still in the box (R2 M2).
    if (v.removeNote) body.note = "";
    else if (v.note) body.note = v.note;
  } else {
    body.idempotencyKey = key;
    if (v.note) body.note = v.note;
  }
  return body;
}
export const withdrawBody = (p: { id: string; revision: number }) => ({ action: "live_proposal_withdraw", proposalId: p.id, expectedRevision: p.revision });

/** The error code of a write answer. supabase-js reports a lost connection as an error without a Response, which useControlPlane
 * returns as no code and no data: that is not a success, it is "network" (the dialog stays open with the same key). */
export function writeAnswerCode(res: { data: Record<string, unknown> | null; code: string }): string {
  return res.code || (res.data ? "" : "network");
}

/** The teacher's success line: the kind of write first, then `replayed` (an unchanged edit is not "sent before", R2 L4). */
export function proposalOkText(action: "create" | "edit" | "withdraw", replayed: boolean): string {
  if (action === "withdraw") return COPY.withdrawn;
  if (action === "edit") return replayed ? COPY.editUnchanged : COPY.saved;
  return replayed ? COPY.sentAgain : COPY.sent;
}

// ---- Owner decide ----------------------------------------------------------------------------------------------------------
export type OpenFormInput = { maxLearners: string; paidSessions: string; autoMaxDays: string };
export type OpenFormErrors = Partial<Record<keyof OpenFormInput, string>>;
/** Same rules and wording as the LC0 "Tạo đợt học" form (validateCohortForm): the cohort is made by the same RPC. */
export function validateOpenForm(kind: LiveProposalKind, input: OpenFormInput): { errors: OpenFormErrors; body: Record<string, unknown> | null } {
  const errors: OpenFormErrors = {};
  let maxLearners: number | null = null;
  if (kind === "group" && input.maxLearners.trim()) {
    maxLearners = intIn(input.maxLearners, 1, 500);
    if (maxLearners === null) errors.maxLearners = COPY.errMaxLearners;
  }
  let paidSessions: number | null = null;
  if (kind === "pt_1_1") {
    paidSessions = intIn(input.paidSessions, 1, 200);
    if (paidSessions === null) errors.paidSessions = COPY.errPaidSessions;
  }
  const autoMaxDays = intIn(input.autoMaxDays, 7, 400);
  if (autoMaxDays === null) errors.autoMaxDays = COPY.errAutoMaxDays;
  else if (paidSessions !== null && paidSessions * 7 > autoMaxDays) errors.autoMaxDays = LIVE_COPY.autoTooShort;
  if (Object.keys(errors).length || autoMaxDays === null) return { errors, body: null };
  return { errors, body: { maxLearners, paidSessions, autoMaxDays } };
}
export function openFormFrom(p: LiveProposal): OpenFormInput {
  return { maxLearners: p.kind === "group" && p.desired_capacity !== null ? String(p.desired_capacity) : "",
    paidSessions: p.kind === "pt_1_1" && p.desired_sessions !== null ? String(p.desired_sessions) : "", autoMaxDays: "120" };
}
export function openBody(p: { id: string; revision: number }, fields: Record<string, unknown>): Record<string, unknown> {
  return { action: "live_proposal_decide", proposalId: p.id, decision: "open", maxLearners: fields.maxLearners ?? null,
    paidSessions: fields.paidSessions ?? null, autoMaxDays: fields.autoMaxDays, expectedRevision: p.revision };
}
export function declineBody(p: { id: string; revision: number }, reasonCode: LiveProposalDeclineCode): Record<string, unknown> {
  return { action: "live_proposal_decide", proposalId: p.id, decision: "decline", reasonCode, expectedRevision: p.revision };
}
export const settingsBody = (s: ProposalSettings) => ({ action: "live_proposals_settings_set", enabled: !s.teacher_proposals_enabled, expectedRevision: s.revision });

// ---- Errors → calm Vietnamese copy ---------------------------------------------------------------------------------------------
/** `known` is false only for the generic fallback line (a code the map does not name). */
export type ProposalErrorView = { message: string; reload: boolean; forbidden: boolean; off: boolean; known: boolean; regenerateKey?: boolean };
const FORBIDDEN = ["teacher_required", "owner_required", "staff_required", "account_blocked", "actor_required", "live_access_denied",
  "owner_access_required", "authentication_required", "email_not_confirmed"];
const RELOAD = ["stale_revision", "proposal_closed", "live_conflict", "proposal_not_found", "idempotency_key_reused"];

/**
 * Never echoes server text; an unknown code is the plain "not saved" line. A 429 names its real cause: on an edit only the 24-hour
 * limit applies (`edit`); on a new proposal `pendingFull` picks the board's 10-pending wording.
 */
export function proposalErrorView(code: string, ctx: { online: boolean; role: "owner" | "teacher"; read?: boolean; pendingFull?: boolean; edit?: boolean }): ProposalErrorView {
  const base = { reload: false, forbidden: false, off: false, known: true };
  const teacher = ctx.role === "teacher";
  // live_unavailable (503: the database did not answer) is NOT "off": the panels show the load error with "Thử lại".
  if (code === "live_proposals_unavailable" || code === "live_classes_unavailable" || code === "teacher_proposals_disabled" || code === "feature_disabled") {
    return { ...base, message: teacher ? COPY.teacherOff : COPY.ownerUnavailable, off: true };
  }
  if (FORBIDDEN.indexOf(code) !== -1) return { ...base, message: teacher ? COPY.teacherForbidden : LIVE_COPY.ownerTabForbidden, forbidden: true };
  if (RELOAD.indexOf(code) !== -1) {
    const message = code === "idempotency_key_reused" ? COPY.keyReused : code === "proposal_not_found" ? LIVE_COPY.notFound
      : code === "proposal_closed" ? (teacher ? COPY.closed : COPY.ownerClosed) : teacher ? COPY.closed : LIVE_COPY.conflict;
    return { ...base, message, reload: true, regenerateKey: code === "idempotency_key_reused" };
  }
  const map: Record<string, string> = {
    proposal_limit_reached: ctx.edit ? COPY.dailyFullEdit : ctx.pendingFull ? COPY.pendingFull : COPY.dailyFull,
    live_limit_reached: LIVE_COPY.limitReached,
    course_not_owned: teacher ? COPY.courseInvalid : COPY.ownerCourseInvalid,
    course_not_reviewed: teacher ? COPY.courseInvalid : COPY.ownerCourseInvalid,
    course_not_found: teacher ? COPY.courseInvalid : COPY.ownerCourseInvalid,
    teacher_not_active: COPY.teacherNotActive,
    paid_sessions_required: LIVE_COPY.paidRequired,
    auto_max_days_too_short: LIVE_COPY.autoTooShort,
    pt_1_1_max_is_one: LIVE_COPY.ptMaxOne,
    invalid_request: LIVE_COPY.invalid,
    // 503: the database did not answer a write (a read shows the load error with "Thử lại" instead).
    live_unavailable: LIVE_COPY.saveFailed,
    // TM10: the server's agreement guard refused the save; the dialog keeps what was typed.
    media_agreement_required: READ_ONLY_REASON,
  };
  if (map[code]) return { ...base, message: map[code] };
  if (code === "network") return { ...base, message: ctx.online ? LIVE_COPY.saveFailedNetwork : LIVE_COPY.offline };
  return { ...base, message: LIVE_COPY.saveFailed, known: false };
}

/** Owner list filter (board 3 chips "Đề xuất chờ mở", "Đã xử lý"). The server already sorts pending first, newest first. */
export const proposalIn = (p: LiveProposal, filter: "pending" | "done") => (filter === "pending") === (p.status === "pending");
