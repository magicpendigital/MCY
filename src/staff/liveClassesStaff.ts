// LC0 staff screens (plan plans/done/2026-12-11-lc0-ui-staff.md): pure helpers of the Owner tab "Lớp trực tuyến" and the teacher
// section "Đợt học của tôi". No React, no network: readers of the owner-control-plane live_* answers (only the fields the contract
// returns), the meeting-link check mirrored from private.mcy_live_meeting_url_ok, the 24-hour notice rule, form checks, Vietnamese
// labels and the error-code → calm Vietnamese map. Tested by tests/owner-live-classes-ui.test.mjs.
// iOS 15 (INC-001): no .at(), structuredClone, findLast, toSorted, lookbehind; ids come from src/compat.

import { newId } from "../compat/index.ts";
import { fromVnInput, toVnInput, vnDay, vnDayTime, vnFull } from "./earlyAccessOwner.ts";
import { READ_ONLY_REASON } from "./teacherAgreementCopy.ts";

export { fromVnInput, toVnInput, vnDay, vnDayTime, vnFull };

/** Same list as liveReasonCodes in supabase/functions/_shared/liveClasses.ts (the unit test keeps them equal). */
export const LIVE_REASON_CODES = ["bank_transfer", "pilot_free", "gift", "extension", "schedule_change", "refund", "learner_request",
  "no_show", "correction", "other"] as const;
export type LiveReasonCode = typeof LIVE_REASON_CODES[number];

export const NOTICE_HOURS = 24;
const HOUR = 3600000;
const DAY = 24 * HOUR;
export const EXPIRING_DAYS = 7;

// ---- Shapes ------------------------------------------------------------------------------------------------------------------
export type StaffRole = "owner" | "teacher";
export type CohortKind = "pt_1_1" | "group";
export type CohortStatus = "open" | "active" | "finished" | "cancelled";
export type SessionStatus = "scheduled" | "rescheduled" | "held" | "cancelled";
export type EntitlementState = "revoked" | "expired" | "scheduled" | "active";

export type LiveSettings = {
  enabled: boolean; teacher_sharing_version: string | null; owner_grant_daily_limit: number; link_read_daily_limit: number;
  link_open_before_minutes: number; link_close_after_minutes: number; revision: number;
};
export type LiveSession = {
  id: string; cohort_id: string; seq: number; starts_at: string; duration_minutes: number; status: SessionStatus; has_link: boolean;
  status_reason: string | null; revision: number;
};
export type RosterRow = {
  entitlement_id: string; user_id: string | null; display_name: string | null; valid_from: string | null; valid_until: string | null;
  valid_until_mode: "auto" | "owner" | null; state: EntitlementState; revision: number | null; teacher_sharing: boolean | null;
};
export type LiveCohort = {
  id: string; kind: CohortKind; title: string; teacher_id: string; teacher_name: string | null; max_learners: number | null;
  course_item_id: string | null; paid_sessions: number | null; auto_max_days: number; status: CohortStatus; revision: number;
  created_at: string; sessions: LiveSession[]; enrolled_count: number; hidden_count: number; roster: RosterRow[];
};
export type StaffRead = { enabled: boolean; role: StaffRole; settings: LiveSettings | null; cohorts: LiveCohort[] };
export type Entitlement = {
  id: string; user_id: string; cohort_id: string | null; source: string; valid_from: string; valid_until: string | null;
  valid_until_mode: "auto" | "owner"; status: "active" | "revoked"; state: EntitlementState; granted_by: string | null; granted_at: string;
  reason_code: string | null; note: string | null; revoked_at: string | null; revoke_reason_code: string | null; revision: number;
};
export type AuditEvent = {
  occurred_at: string; actor_id: string | null; action: string; object_table: string | null; object_id: string | null; reason: string | null;
  metadata: Record<string, unknown>;
};
export type TeacherOption = { user_id: string; label: string };
export type CourseOption = { item_id: string; title: string };

// ---- Readers (a malformed answer is null, never a crash) ------------------------------------------------------------------------
type Obj = Record<string, unknown>;
const obj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === "string";
const num = (v: unknown): v is number => typeof v === "number" && isFinite(v);
const strOrNull = (v: unknown): string | null => (str(v) ? v : null);
const numOrNull = (v: unknown): number | null => (num(v) ? v : null);
const pick = <T extends string>(v: unknown, list: readonly T[]): T | null => (str(v) && (list as readonly string[]).indexOf(v) !== -1 ? v as T : null);

export function readSettings(v: unknown): LiveSettings | null {
  if (!obj(v) || typeof v.enabled !== "boolean" || !num(v.revision)) return null;
  return {
    enabled: v.enabled, teacher_sharing_version: strOrNull(v.teacher_sharing_version), owner_grant_daily_limit: num(v.owner_grant_daily_limit) ? v.owner_grant_daily_limit : 0,
    link_read_daily_limit: num(v.link_read_daily_limit) ? v.link_read_daily_limit : 0, link_open_before_minutes: num(v.link_open_before_minutes) ? v.link_open_before_minutes : 0,
    link_close_after_minutes: num(v.link_close_after_minutes) ? v.link_close_after_minutes : 0, revision: v.revision,
  };
}

export function readSession(v: unknown): LiveSession | null {
  if (!obj(v) || !str(v.id) || !str(v.cohort_id) || !num(v.seq) || !str(v.starts_at) || Number.isNaN(Date.parse(v.starts_at)) || !num(v.duration_minutes)) return null;
  const status = pick(v.status, ["scheduled", "rescheduled", "held", "cancelled"] as const);
  if (!status) return null;
  return { id: v.id, cohort_id: v.cohort_id, seq: v.seq, starts_at: v.starts_at, duration_minutes: v.duration_minutes, status, has_link: v.has_link === true,
    status_reason: strOrNull(v.status_reason), revision: num(v.revision) ? v.revision : 0 };
}

function readRoster(v: unknown): RosterRow | null {
  if (!obj(v) || !str(v.entitlement_id)) return null;
  const state = pick(v.state, ["revoked", "expired", "scheduled", "active"] as const);
  if (!state) return null;
  return { entitlement_id: v.entitlement_id, user_id: strOrNull(v.user_id), display_name: strOrNull(v.display_name), valid_from: strOrNull(v.valid_from),
    valid_until: strOrNull(v.valid_until), valid_until_mode: pick(v.valid_until_mode, ["auto", "owner"] as const), state, revision: numOrNull(v.revision),
    teacher_sharing: typeof v.teacher_sharing === "boolean" ? v.teacher_sharing : null };
}

function list<T>(v: unknown, read: (x: unknown) => T | null): T[] {
  if (!Array.isArray(v)) return [];
  const out: T[] = [];
  for (const x of v) { const r = read(x); if (r) out.push(r); }
  return out;
}

export function readCohort(v: unknown): LiveCohort | null {
  if (!obj(v) || !str(v.id) || !str(v.title) || !str(v.teacher_id) || !num(v.revision)) return null;
  const kind = pick(v.kind, ["pt_1_1", "group"] as const);
  const status = pick(v.status, ["open", "active", "finished", "cancelled"] as const);
  if (!kind || !status) return null;
  const sessions = list(v.sessions, readSession).sort((a, b) => a.seq - b.seq);
  return { id: v.id, kind, title: v.title, teacher_id: v.teacher_id, teacher_name: strOrNull(v.teacher_name), max_learners: numOrNull(v.max_learners),
    course_item_id: strOrNull(v.course_item_id), paid_sessions: numOrNull(v.paid_sessions), auto_max_days: num(v.auto_max_days) ? v.auto_max_days : 120,
    status, revision: v.revision, created_at: str(v.created_at) ? v.created_at : "", sessions,
    enrolled_count: num(v.enrolled_count) ? v.enrolled_count : 0, hidden_count: num(v.hidden_count) ? v.hidden_count : 0, roster: list(v.roster, readRoster) };
}

export function readStaffRead(v: unknown): StaffRead | null {
  if (!obj(v) || typeof v.enabled !== "boolean") return null;
  const role = pick(v.role, ["owner", "teacher"] as const);
  if (!role) return null;
  return { enabled: v.enabled, role, settings: readSettings(v.settings), cohorts: list(v.cohorts, readCohort) };
}

export function readEntitlement(v: unknown): Entitlement | null {
  if (!obj(v) || !str(v.id) || !str(v.user_id) || !str(v.valid_from) || !str(v.granted_at) || !num(v.revision)) return null;
  const state = pick(v.state, ["revoked", "expired", "scheduled", "active"] as const);
  const status = pick(v.status, ["active", "revoked"] as const);
  const mode = pick(v.valid_until_mode, ["auto", "owner"] as const);
  if (!state || !status || !mode) return null;
  return { id: v.id, user_id: v.user_id, cohort_id: strOrNull(v.cohort_id), source: str(v.source) ? v.source : "", valid_from: v.valid_from,
    valid_until: strOrNull(v.valid_until), valid_until_mode: mode, status, state, granted_by: strOrNull(v.granted_by), granted_at: v.granted_at,
    reason_code: strOrNull(v.reason_code), note: strOrNull(v.note), revoked_at: strOrNull(v.revoked_at), revoke_reason_code: strOrNull(v.revoke_reason_code),
    revision: v.revision };
}
export function readEntitlements(v: unknown): Entitlement[] | null {
  return obj(v) && Array.isArray(v.entitlements) ? list(v.entitlements, readEntitlement) : null;
}

function readAuditEvent(v: unknown): AuditEvent | null {
  if (!obj(v) || !str(v.occurred_at) || !str(v.action)) return null;
  return { occurred_at: v.occurred_at, actor_id: strOrNull(v.actor_id), action: v.action, object_table: strOrNull(v.object_table),
    object_id: strOrNull(v.object_id), reason: strOrNull(v.reason), metadata: obj(v.metadata) ? v.metadata : {} };
}
export function readAudit(v: unknown): AuditEvent[] | null {
  return obj(v) && Array.isArray(v.events) ? list(v.events, readAuditEvent) : null;
}

/**
 * LC2 part 1: the "Giảng viên giảng dạy" choices, from the existing teacher_roster answer. Active = email confirmed, global teacher
 * role active and teacher profile active (the same three the SQL checks before teacher_not_active). Only the label leaves: no email.
 */
export function readActiveTeachers(v: unknown): TeacherOption[] | null {
  if (!obj(v) || !Array.isArray(v.teachers)) return null;
  const out: TeacherOption[] = [];
  for (const t of v.teachers) {
    if (!obj(t) || !str(t.user_id) || t.verified !== true || t.role_active !== true || t.profile_active !== true) continue;
    const label = str(t.label) && t.label.trim() ? t.label.trim() : "Giảng viên";
    out.push({ user_id: t.user_id, label });
  }
  return out.sort((a, b) => a.label.localeCompare(b.label, "vi"));
}

/** Course groups from list_content, for the optional "Khóa trực tuyến" link of a cohort. */
export function readCourseOptions(v: unknown): CourseOption[] {
  if (!obj(v) || !Array.isArray(v.items)) return [];
  const seen: Record<string, boolean> = {};
  const out: CourseOption[] = [];
  for (const r of v.items) {
    if (!obj(r) || r.kind !== "course_group" || !str(r.item_id) || seen[r.item_id]) continue;
    seen[r.item_id] = true;
    out.push({ item_id: r.item_id, title: str(r.title) && r.title.trim() ? r.title : r.item_id });
  }
  return out;
}

// ---- Meeting link: mirror of private.mcy_live_meeting_url_ok (the server checks again) -------------------------------------------
export function meetingUrlOk(url: string): boolean {
  if (url.length < 11 || url.length > 500 || !/^https:\/\/[!-~]+$/.test(url)) return false;
  const m = /^https:\/\/([^/?#]*)/.exec(url);
  const auth = m ? m[1] : "";
  if (!auth || auth.indexOf("@") !== -1 || !/^[^:]+(:[0-9]{1,5})?$/.test(auth)) return false;
  const colon = auth.indexOf(":");
  if (colon !== -1) {
    const port = Number(auth.slice(colon + 1));
    if (!(port >= 1 && port <= 65535)) return false;
  }
  const host = (colon === -1 ? auth : auth.slice(0, colon)).toLowerCase();
  if (!/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])?$/.test(host)) return false;
  return host !== "localhost" && !/\.localhost$/.test(host);
}

// ---- Sessions and the 24-hour rule (Owner decision 3/12 rule a, QC B-3) ------------------------------------------------------------
export const sessionOpen = (s: LiveSession) => s.status === "scheduled" || s.status === "rescheduled";
/** True when the session starts less than 24 hours from now (a teacher may no longer move or cancel it; the Owner's change is "late"). */
export function within24h(startsAt: string, now: number): boolean {
  const t = Date.parse(startsAt);
  return !Number.isNaN(t) && t < now + NOTICE_HOURS * HOUR;
}
export function teacherCanChange(s: LiveSession, now: number): boolean { return sessionOpen(s) && !within24h(s.starts_at, now); }
export function canMarkHeld(s: LiveSession, now: number): boolean { return sessionOpen(s) && Date.parse(s.starts_at) <= now; }
export const cohortClosed = (c: LiveCohort) => c.status === "finished" || c.status === "cancelled";

export type CohortFilter = "open" | "expiring" | "ended";
/** "Sắp hết hạn": an open cohort with at least one learner whose access ends within 7 days (board LC0 Owner). */
export function rowExpiring(validUntil: string | null, state: EntitlementState, now: number): boolean {
  if (state !== "active" || !validUntil) return false;
  const t = Date.parse(validUntil);
  return !Number.isNaN(t) && t > now && t - now < EXPIRING_DAYS * DAY;
}
export function cohortIn(c: LiveCohort, filter: CohortFilter, now: number): boolean {
  if (filter === "ended") return cohortClosed(c);
  if (cohortClosed(c)) return false;
  return filter === "open" || c.roster.some(r => rowExpiring(r.valid_until, r.state, now));
}

// ---- Labels ----------------------------------------------------------------------------------------------------------------------
export const KIND_LABEL: Record<CohortKind, string> = { group: "Lớp nhóm", pt_1_1: "PT 1 kèm 1" };
export const COHORT_STATUS_LABEL: Record<CohortStatus, string> = { open: "Mở, chưa bắt đầu", active: "Đang học", finished: "Đã kết thúc", cancelled: "Đã hủy" };
export const SESSION_STATUS_LABEL: Record<SessionStatus, string> = { scheduled: "Đã lên lịch", rescheduled: "Đã dời", held: "Đã học", cancelled: "Đã hủy" };
export const REASON_LABEL: Record<LiveReasonCode, string> = {
  bank_transfer: "Đã nhận chuyển khoản ngoài app", pilot_free: "Thử miễn phí", gift: "Owner tặng", extension: "Gia hạn", schedule_change: "Đổi lịch",
  refund: "Hoàn tiền theo chính sách", learner_request: "Học viên yêu cầu", no_show: "Học viên không tham gia", correction: "Trùng tài khoản hoặc ghi nhầm",
  other: "Khác",
};
export const REVOKE_REASONS: LiveReasonCode[] = ["learner_request", "refund", "correction", "no_show", "other"];
export const UPDATE_REASONS: LiveReasonCode[] = ["extension", "schedule_change", "learner_request", "correction", "other"];

/** Board LC0 Owner "Nguồn ghi danh": each choice sets the source and the reason code the server records. */
export type GrantSourceId = "transfer" | "pilot" | "gift";
export const GRANT_SOURCES: { id: GrantSourceId; label: string; hint?: string; source: "manual_transfer" | "owner_grant"; reason: LiveReasonCode }[] = [
  { id: "transfer", label: "Đã nhận chuyển khoản ngoài app", hint: "Không nhập số tiền hay số tài khoản ở đây", source: "manual_transfer", reason: "bank_transfer" },
  { id: "pilot", label: "Thử miễn phí (đợt thử)", source: "owner_grant", reason: "pilot_free" },
  { id: "gift", label: "Owner tặng", source: "owner_grant", reason: "gift" },
];
export function sourceLabel(e: { source: string; reason_code: string | null }): string {
  if (e.source === "manual_transfer") return "Chuyển khoản ngoài app";
  if (e.source === "owner_grant") return e.reason_code === "pilot_free" ? "Thử miễn phí" : e.reason_code === "gift" ? "Owner tặng" : "Owner ghi danh";
  return "Khác";
}

export type Tone = "ok" | "soon" | "off" | "info";
/** Board LC0 Owner: "Còn hạn" / "Sắp hết hạn" (under 7 days) / "Đã thu hồi d/m"; the other two are drafts. */
export function entitlementStatus(e: { state: EntitlementState; valid_until: string | null; revoked_at?: string | null }, now: number): { label: string; tone: Tone } {
  if (e.state === "revoked") return { label: `Đã thu hồi ${e.revoked_at ? vnDay(e.revoked_at) : ""}`.trim(), tone: "off" };
  if (e.state === "expired") return { label: "Đã hết hạn", tone: "off" };
  if (e.state === "scheduled") return { label: "Chưa tới ngày bắt đầu", tone: "info" };
  return rowExpiring(e.valid_until, e.state, now) ? { label: "Sắp hết hạn", tone: "soon" } : { label: "Còn hạn", tone: "ok" };
}
export function periodLine(from: string | null, until: string | null, mode: "auto" | "owner" | null): string {
  const end = until ? vnDay(until) : "không hạn";
  return `${from ? vnDay(from) : "—"} – ${end}${mode === "auto" ? " (theo lịch đợt)" : ""}`;
}

/** A short handle for an account the Owner sees without a name (never the email; the contract has none). */
export function accountCode(userId: string): string { return `Tài khoản …${userId.replace(/-/g, "").slice(-6)}`; }

const WEEKDAY = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
/** "Thứ Năm 21/01 · 19:30" in Vietnam time (board LC0 teacher). */
export function sessionTime(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "—";
  const day = WEEKDAY[new Date(t + 7 * HOUR).getUTCDay()];
  const [d, hm] = vnDayTime(iso).split(" ");
  return `${day} ${d} · ${hm}`;
}

// ---- Audit lines ---------------------------------------------------------------------------------------------------------------
const ACTION_LABEL: Record<string, string> = {
  "entitlement.grant": "Ghi danh", "entitlement.update": "Đổi hiệu lực", "entitlement.revoke": "Thu hồi ghi danh",
  "entitlement.auto_recompute": "Tự tính lại hiệu lực theo lịch", "live.settings_update": "Đổi công tắc lớp trực tuyến",
  "live.cohort_create": "Tạo đợt học", "live.cohort_update": "Sửa đợt học", "live.session_create": "Thêm buổi",
  "live.session_reschedule": "Dời buổi", "live.session_link_set": "Đổi link phòng học", "live.session_held": "Đánh dấu đã học",
  "live.session_cancel": "Hủy buổi",
};
/** Who did it: "Bạn" for the signed-in Owner, "Giảng viên" when the audit says so, never an id. */
export function auditLine(e: AuditEvent, me: string): string {
  const who = e.actor_id && e.actor_id === me ? "Bạn" : e.metadata.by_role === "teacher" ? "Giảng viên" : e.metadata.by_role === "owner" ? "Owner" : "Hệ thống";
  const parts = [ACTION_LABEL[e.action] ?? "Thao tác khác"];
  if (num(e.metadata.seq)) parts[0] += ` ${e.metadata.seq}`;
  const reason = pick(e.reason, LIVE_REASON_CODES);
  if (reason) parts.push(`lý do: ${REASON_LABEL[reason].toLowerCase()}`);
  if (e.metadata.late_notice === true) parts.push("báo muộn (dưới 24 giờ)");
  if (num(e.metadata.rows) && e.metadata.rows > 0) parts.push(`${e.metadata.rows} dòng`);
  return `${vnDayTime(e.occurred_at)} · ${who} · ${parts.join(" · ")}`;
}
/** Events of one cohort: the cohort itself, its sessions and its entitlements. */
export function auditFor(events: AuditEvent[], cohort: LiveCohort, entitlementIds: string[]): AuditEvent[] {
  const ids: Record<string, boolean> = { [cohort.id]: true };
  for (const s of cohort.sessions) ids[s.id] = true;
  for (const id of entitlementIds) ids[id] = true;
  return events.filter(e => (e.object_id !== null && ids[e.object_id]) || e.metadata.cohort_id === cohort.id);
}

// ---- Forms -----------------------------------------------------------------------------------------------------------------------
export const COPY = {
  // Boards LC0 Owner / teacher and LC2 (approved copy is kept word for word).
  loading: "Đang tải…",
  loadFailed: "Chưa tải được. Thử lại.",
  emptyOwner: "Chưa có đợt học nào.",
  emptyTeacher: "Chưa có đợt học nào.",
  saveFailedNetwork: "Chưa lưu được. Kiểm tra kết nối rồi thử lại. Dữ liệu bạn nhập vẫn còn.",
  sessionStale: "Buổi này đã có người khác sửa. Tải lại để xem bản mới nhất.",
  ownerForbidden: "Chỉ Owner ghi danh được. Tài khoản này không có quyền.",
  teacherForbidden: "Tài khoản giảng viên chưa kích hoạt, hoặc đợt này không thuộc khóa của bạn.",
  entitlementExists: "Học viên này đã có ghi danh còn hạn trong đợt này. Dùng “Gia hạn” nếu muốn đổi ngày.",
  teacherNotActive: "Giảng viên này không còn hoạt động. Chọn người khác.",
  teacherEnrolled: "Không đổi được: người này đang là học viên của đợt.",
  teacherOverlap: "Người dạy mới trùng giờ một buổi khác của họ.",
  noMoney: "Không có ô ghi số tiền hay mã giao dịch: Owner đối soát chuyển khoản ở sổ riêng ngoài app.",
  grantConfirm: "Tôi đã xác nhận với học viên ngoài app và muốn ghi danh tài khoản này.",
  grantAudit: "Lưu lại: người ghi danh (tài khoản Owner), thời điểm, nguồn, hiệu lực. Bấm hai lần không tạo dòng thứ hai.",
  grantDefaultHint: "Mặc định: ngày cuối đợt + 3 tuần (lớp nhóm); số buổi × 1 tuần (PT). Owner sửa được.",
  revokeWarn: "Từ lúc thu hồi, học viên không còn thấy lịch buổi mới của đợt này. Giảng viên chỉ thấy sĩ số giảm, không thấy lý do.",
  revokeAudit: "Không xóa dòng ghi danh: đổi trạng thái sang “đã thu hồi”, giữ nhật ký.",
  teacherSelectHint: "Chỉ hiện giảng viên đang hoạt động. Người đã ngừng hoạt động hoặc chưa kích hoạt không có trong danh sách. Không hiện email.",
  rosterPrivacy: "Bạn không thấy email, nguồn ghi danh hay dữ liệu tập.",
  // Drafts (chữ nháp, chờ Owner): listed in the hand-off report.
  ownerTabForbidden: "Chỉ Owner quản lý lớp trực tuyến. Tài khoản này không có quyền.",
  unavailable: "Lớp trực tuyến chưa mở trên máy chủ này. Khi Owner bật, màn này sẽ dùng được.",
  teacherOff: "Lớp trực tuyến đang tắt. Khi Owner bật, các đợt học của bạn sẽ hiện ở đây.",
  offline: "Đang ngoại tuyến. Kết nối lại rồi thử lại.",
  saveFailed: "Chưa lưu được. Thử lại sau.",
  conflict: "Dữ liệu vừa được sửa ở nơi khác. Đã tải lại bản mới nhất; hãy kiểm lại rồi lưu.",
  notFound: "Không còn thấy mục này. Đã tải lại danh sách.",
  cohortClosed: "Đợt này đã kết thúc hoặc đã hủy nên không sửa được nữa.",
  cohortFull: "Đợt này đã đủ chỗ theo sĩ số tối đa. Tăng sĩ số ở “Sửa đợt học”, hoặc ghi danh vào đợt khác.",
  sessionOverlap: "Giờ này trùng một buổi khác của đợt hoặc của giảng viên. Chọn giờ khác.",
  notice24: "Theo quy tắc báo trước 24 giờ, buổi bắt đầu trong vòng 24 giờ tới không thêm, dời hay hủy được ở đây. Cần gấp, liên hệ quản trị viên.",
  notice24Row: "Còn dưới 24 giờ: liên hệ quản trị viên để dời hay hủy.",
  ownerLate: "Buổi này bắt đầu trong vòng 24 giờ tới. Bạn vẫn làm được; nhật ký sẽ ghi là báo muộn.",
  invalidTime: "Giờ bắt đầu phải ở tương lai và không quá 400 ngày nữa.",
  reasonRequired: "Hãy ghi lý do cho học viên.",
  noNames: "Không ghi tên hay thông tin học viên vào ô này.",
  noteNoNames: "Ghi chú riêng của Owner, không vào nhật ký. Không ghi tên, email hay thông tin học viên; không ghi số tiền hay số tài khoản.",
  sessionClosed: "Buổi này đã học hoặc đã hủy nên không đổi được nữa.",
  sessionNotStarted: "Buổi chưa bắt đầu nên chưa đánh dấu đã học được.",
  tooManySessions: "Đợt này đã có tối đa 200 buổi.",
  learnerNotFound: "Không tìm thấy tài khoản đã xác nhận email với mã này. Nhờ học viên tạo tài khoản và xác nhận email trước.",
  ownCohort: "Giảng viên của đợt không ghi danh vào chính đợt của mình được.",
  scheduleRequired: "Đợt chưa có buổi nào nên chưa tự tính được ngày hết hạn. Chọn ngày cụ thể hoặc thêm buổi trước.",
  invalidPeriod: "Ngày hết hạn phải sau ngày bắt đầu và ở tương lai; ngày bắt đầu không quá 366 ngày nữa.",
  grantLimit: "Đã tới hạn mức ghi danh trong 24 giờ. Thử lại sau.",
  keyReused: "Lần ghi danh này trùng với một yêu cầu khác. Đã tải lại; hãy mở hộp thoại và thử lại.",
  entitlementRevoked: "Ghi danh này đã bị thu hồi nên không đổi được nữa.",
  paidRequired: "PT 1 kèm 1 cần số buổi trả phí.",
  autoTooShort: "Hạn dùng tối đa phải dài ít nhất bằng số buổi × 7 ngày.",
  ptMaxOne: "PT 1 kèm 1 chỉ có 1 học viên.",
  kindFixed: "Không đổi hình thức của đợt đã tạo được.",
  courseNotFound: "Không còn thấy khóa trực tuyến này. Chọn khóa khác hoặc để trống.",
  sourceNotOpen: "Nguồn ghi danh này chưa mở trong bản thử. Chọn nguồn khác.",
  limitReached: "Đã tới hạn mức trong 24 giờ. Thử lại sau.",
  invalid: "Có ô chưa hợp lệ. Kiểm lại rồi lưu.",
  meetingUrl: "Link phòng học phải bắt đầu bằng https://, không có khoảng trắng, không có tên đăng nhập hay mật khẩu trong link, không dùng localhost.",
} as const;

export type CohortFormInput = {
  kind: CohortKind; title: string; teacherId: string; maxLearners: string; courseItemId: string; paidSessions: string; autoMaxDays: string; status: CohortStatus;
};
export type CohortFormErrors = Partial<Record<"title" | "teacherId" | "maxLearners" | "paidSessions" | "autoMaxDays", string>>;
export type CohortPayload = {
  kind: CohortKind; title: string; teacherId: string; maxLearners: number | null; courseItemId: string | null; paidSessions: number | null;
  autoMaxDays: number; status: CohortStatus;
};
const intIn = (raw: string, min: number, max: number): number | null => {
  const t = raw.trim();
  if (!/^\d{1,4}$/.test(t)) return null;
  const n = Number(t);
  return n >= min && n <= max ? n : null;
};
export function validateCohortForm(input: CohortFormInput, enrolled: number): { errors: CohortFormErrors; value: CohortPayload | null } {
  const errors: CohortFormErrors = {};
  const title = input.title.trim();
  if (!title) errors.title = "Hãy đặt tên đợt.";
  else if (title.length > 120) errors.title = "Tên đợt tối đa 120 ký tự.";
  if (!input.teacherId) errors.teacherId = "Hãy chọn giảng viên giảng dạy.";
  let maxLearners: number | null = null;
  if (input.kind === "pt_1_1") maxLearners = 1;
  else if (input.maxLearners.trim()) {
    maxLearners = intIn(input.maxLearners, 1, 500);
    if (maxLearners === null) errors.maxLearners = "Sĩ số tối đa từ 1 đến 500, hoặc để trống.";
    else if (maxLearners < enrolled) errors.maxLearners = `Sĩ số tối đa không thể thấp hơn số học viên đã ghi danh (${enrolled}).`;
  }
  let paidSessions: number | null = null;
  if (input.kind === "pt_1_1") {
    paidSessions = intIn(input.paidSessions, 1, 200);
    if (paidSessions === null) errors.paidSessions = "Số buổi trả phí từ 1 đến 200.";
  }
  const autoMaxDays = intIn(input.autoMaxDays, 7, 400);
  if (autoMaxDays === null) errors.autoMaxDays = "Hạn dùng tối đa từ 7 đến 400 ngày.";
  else if (paidSessions !== null && paidSessions * 7 > autoMaxDays) errors.autoMaxDays = COPY.autoTooShort;
  if (Object.keys(errors).length || autoMaxDays === null) return { errors, value: null };
  return { errors, value: { kind: input.kind, title, teacherId: input.teacherId, maxLearners, courseItemId: input.courseItemId || null, paidSessions,
    autoMaxDays, status: input.status } };
}
/** live_cohort_save body: keys the server reads as "keep" or "none" are left out (an absent maxLearners means no limit). */
export function cohortSaveBody(v: CohortPayload, cohort: { id: string; revision: number } | null): Record<string, unknown> {
  const body: Record<string, unknown> = { action: "live_cohort_save", kind: v.kind, title: v.title, teacherId: v.teacherId, autoMaxDays: v.autoMaxDays,
    status: v.status, expectedRevision: cohort ? cohort.revision : 0 };
  if (cohort) body.cohortId = cohort.id;
  if (v.kind === "group" && v.maxLearners !== null) body.maxLearners = v.maxLearners;
  if (v.courseItemId) body.courseItemId = v.courseItemId;
  if (v.kind === "pt_1_1" && v.paidSessions !== null) body.paidSessions = v.paidSessions;
  return body;
}

export type GrantInput = { account: string; source: GrantSourceId; from: string; mode: "auto" | "date"; until: string; note: string; confirmed: boolean };
export type GrantErrors = Partial<Record<"account" | "from" | "until" | "confirm" | "note", string>>;
/** live_entitlement_grant body for one cohort (board LC0 Owner). The note is the Owner's own and never reaches the audit. */
export function validateGrant(input: GrantInput, ctx: { cohortId: string; key: string; now: number }): { errors: GrantErrors; body: Record<string, unknown> | null } {
  const errors: GrantErrors = {};
  if (!isAccountId(input.account)) errors.account = "Mã tài khoản có dạng 8-4-4-4-12 ký tự (chữ a–f và số).";
  const validFrom = input.from ? fromVnInput(input.from) : null;
  if (input.from && !validFrom) errors.from = "Ngày bắt đầu chưa hợp lệ.";
  else if (validFrom && Date.parse(validFrom) > ctx.now + 366 * DAY) errors.from = COPY.invalidPeriod;
  const validUntil = input.mode === "date" ? fromVnInput(input.until) : null;
  if (input.mode === "date" && !validUntil) errors.until = "Hãy chọn ngày hết hạn.";
  else if (validUntil && (Date.parse(validUntil) <= ctx.now || (validFrom !== null && Date.parse(validUntil) <= Date.parse(validFrom)))) errors.until = COPY.invalidPeriod;
  const note = input.note.trim();
  if (note.length > 300) errors.note = "Ghi chú tối đa 300 ký tự.";
  if (!input.confirmed) errors.confirm = "Hãy đánh dấu ô xác nhận trước khi ghi danh.";
  if (Object.keys(errors).length) return { errors, body: null };
  const choice = GRANT_SOURCES.find(s => s.id === input.source) ?? GRANT_SOURCES[0];
  const body: Record<string, unknown> = { action: "live_entitlement_grant", userId: input.account.trim().toLowerCase(), subjectKind: "cohort",
    subjectRef: ctx.cohortId, source: choice.source, validUntilMode: input.mode, reasonCode: choice.reason, idempotencyKey: ctx.key };
  if (validFrom) body.validFrom = validFrom;
  if (validUntil) body.validUntil = validUntil;
  if (note) body.note = note;
  return { errors, body };
}

export type UpdateInput = { mode: "auto" | "date"; until: string; reason: LiveReasonCode; note: string };
/** live_entitlement_update body ("Gia hạn"); an empty note is left out so the stored one stays. */
export function validateUpdate(input: UpdateInput, e: { id: string; valid_from: string; revision: number }, now: number):
  { errors: Partial<Record<"until" | "note", string>>; body: Record<string, unknown> | null } {
  const errors: Partial<Record<"until" | "note", string>> = {};
  const validUntil = input.mode === "date" ? fromVnInput(input.until) : null;
  if (input.mode === "date" && !validUntil) errors.until = "Hãy chọn ngày hết hạn.";
  else if (validUntil && (Date.parse(validUntil) <= now || Date.parse(validUntil) <= Date.parse(e.valid_from))) errors.until = COPY.invalidPeriod;
  const note = input.note.trim();
  if (note.length > 300) errors.note = "Ghi chú tối đa 300 ký tự.";
  if (Object.keys(errors).length) return { errors, body: null };
  const body: Record<string, unknown> = { action: "live_entitlement_update", entitlementId: e.id, validUntilMode: input.mode, reasonCode: input.reason,
    expectedRevision: e.revision };
  if (validUntil) body.validUntil = validUntil;
  if (note) body.note = note;
  return { errors, body };
}

/** live_entitlement_revoke body; the reason code is required, the note optional. */
export function revokeBody(e: { id: string; revision: number }, reasonCode: LiveReasonCode, note: string): Record<string, unknown> {
  const body: Record<string, unknown> = { action: "live_entitlement_revoke", entitlementId: e.id, reasonCode, expectedRevision: e.revision };
  if (note.trim()) body.note = note.trim();
  return body;
}

/** QC N4: lowering the cap ends automatic rows at once; how many learners that would hit (shown before saving). */
export function expiringNowIfCap(roster: RosterRow[], days: number, now: number): number {
  return roster.filter(r => r.valid_until_mode === "auto" && r.state === "active" && r.valid_from !== null
    && Date.parse(r.valid_from) + days * DAY <= now).length;
}

export type SessionFormInput = { startsAt: string; duration: string; meetingUrl: string; removeLink: boolean; reason: string };
export type SessionFormErrors = Partial<Record<"startsAt" | "duration" | "meetingUrl" | "reason", string>>;
export type SessionMode = "add" | "move" | "link";
/**
 * Builds the live_session_save payload. "add": a new session; "move": new time or length (reason required; the teacher only while
 * the OLD time is >= 24 hours away); "link": only the meeting link. Keys the server reads as "unchanged" are left out.
 */
export function validateSessionForm(input: SessionFormInput, ctx: { mode: SessionMode; role: StaffRole; now: number; session: LiveSession | null }):
  { errors: SessionFormErrors; payload: Record<string, unknown> | null; moved: boolean } {
  const errors: SessionFormErrors = {};
  const s = ctx.session;
  if (ctx.mode !== "add" && !s) return { errors: { startsAt: COPY.invalid }, payload: null, moved: false };
  // "link" keeps the session's own time and length; the fields are not shown.
  const startsAt = ctx.mode === "link" ? s!.starts_at : fromVnInput(input.startsAt);
  const duration = ctx.mode === "link" ? s!.duration_minutes : intIn(input.duration, 15, 240);
  if (!startsAt) errors.startsAt = "Hãy chọn ngày giờ bắt đầu (giờ Việt Nam).";
  if (duration === null) errors.duration = "Thời lượng từ 15 đến 240 phút.";
  // The field keeps minutes only, so an unchanged time compares at minute precision.
  const minute = (iso: string) => Math.floor(Date.parse(iso) / 60000);
  const moved = ctx.mode === "move" && !!s && !!startsAt && (minute(startsAt) !== minute(s.starts_at) || duration !== s.duration_minutes);
  const timeMatters = ctx.mode === "add" || moved;
  if (startsAt && timeMatters) {
    const t = Date.parse(startsAt);
    if (t <= ctx.now || t > ctx.now + 400 * DAY) errors.startsAt = COPY.invalidTime;
    else if (ctx.role === "teacher" && ctx.mode === "add" && t < ctx.now + NOTICE_HOURS * HOUR) errors.startsAt = COPY.notice24;
  }
  if (ctx.mode === "move" && !moved && startsAt && duration !== null) errors.startsAt = "Hãy chọn giờ mới hoặc thời lượng mới.";
  if (ctx.role === "teacher" && moved && s && within24h(s.starts_at, ctx.now)) errors.startsAt = COPY.notice24;
  const url = input.meetingUrl.trim();
  if (!input.removeLink && url && !meetingUrlOk(url)) errors.meetingUrl = COPY.meetingUrl;
  const reason = input.reason.trim();
  if (moved && !reason) errors.reason = COPY.reasonRequired;
  if (reason.length > 500) errors.reason = "Lý do tối đa 500 ký tự.";
  if (ctx.mode === "link" && !url && !input.removeLink) errors.meetingUrl = "Hãy dán link phòng học, hoặc chọn xóa link.";
  if (Object.keys(errors).length || !startsAt || duration === null) return { errors, payload: null, moved };
  const payload: Record<string, unknown> = { action: "live_session_save", startsAt: ctx.mode === "add" || moved ? startsAt : s!.starts_at,
    durationMinutes: ctx.mode === "add" || moved ? duration : s!.duration_minutes };
  if (ctx.mode === "add") { payload.expectedRevision = 0; }
  else { payload.sessionId = s!.id; payload.expectedRevision = s!.revision; }
  if (input.removeLink) payload.meetingUrl = "";
  else if (url) payload.meetingUrl = url;
  if (moved && reason) payload.reason = reason;
  return { errors, payload, moved };
}

/** Teacher move/cancel reasons (board LC0 teacher "giảng viên bận · sự cố kỹ thuật · khác"); "Khác" opens a short text. */
export const SESSION_REASONS = [{ id: "busy", label: "Giảng viên bận" }, { id: "tech", label: "Sự cố kỹ thuật" }, { id: "other", label: "Khác" }] as const;
export type SessionReasonId = typeof SESSION_REASONS[number]["id"];
export function sessionReasonText(id: SessionReasonId | "", other: string): string {
  if (id === "busy") return "Giảng viên bận";
  if (id === "tech") return "Sự cố kỹ thuật";
  return id === "other" ? other.trim() : "";
}

/** Idempotency key of one grant dialog: kept across retries of the same dialog, new for each dialog. */
export function grantKey(random: string = newId()): string {
  const key = `lc0-grant-${random.replace(/[^A-Za-z0-9_-]/g, "")}`;
  return key.slice(0, 100);
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isAccountId = (v: string) => UUID.test(v.trim());

// ---- Errors → calm Vietnamese copy ---------------------------------------------------------------------------------------------------
export type LiveErrorView = { message: string; reload: boolean; forbidden: boolean; unavailable: boolean; regenerateKey?: boolean };
const FORBIDDEN = ["owner_required", "staff_required", "account_blocked", "actor_required", "live_access_denied", "owner_access_required",
  "authentication_required", "email_not_confirmed"];
const RELOAD = ["stale_revision", "live_conflict", "cohort_closed", "session_closed", "entitlement_revoked", "cohort_not_found", "session_not_found",
  "entitlement_not_found", "idempotency_key_reused"];

/**
 * Maps a refusal of a live_* action to what the staff member reads. Never echoes the server text: an unknown code is the plain
 * "not saved" line. `scope` picks the board wording (a session conflict is "Buổi này đã có người khác sửa…").
 */
export function liveErrorView(code: string, ctx: { online: boolean; role: StaffRole; scope?: "session" | "cohort" | "entitlement" | "settings" | "read";
  enrolled?: number }): LiveErrorView {
  const base = { reload: false, forbidden: false, unavailable: false };
  if (code === "live_classes_unavailable" || code === "live_unavailable" && ctx.scope === "read") return { ...base, message: COPY.unavailable, unavailable: true };
  if (code === "feature_disabled") return { ...base, message: ctx.role === "teacher" ? COPY.teacherOff : COPY.unavailable, unavailable: true };
  if (FORBIDDEN.indexOf(code) !== -1) return { ...base, message: ctx.role === "teacher" ? COPY.teacherForbidden : (ctx.scope === "entitlement" ? COPY.ownerForbidden : COPY.ownerTabForbidden), forbidden: true };
  if (RELOAD.indexOf(code) !== -1) {
    const message = code === "cohort_closed" ? COPY.cohortClosed : code === "session_closed" ? COPY.sessionClosed : code === "entitlement_revoked" ? COPY.entitlementRevoked
      : code === "idempotency_key_reused" ? COPY.keyReused : /_not_found$/.test(code) ? COPY.notFound : ctx.scope === "session" ? COPY.sessionStale : COPY.conflict;
    return { ...base, message, reload: true, regenerateKey: code === "idempotency_key_reused" };
  }
  const map: Record<string, string> = {
    cohort_over_capacity: `Sĩ số tối đa không thể thấp hơn số học viên đã ghi danh (${ctx.enrolled ?? 0}).`,
    session_overlap: ctx.scope === "cohort" ? COPY.teacherOverlap : COPY.sessionOverlap,
    entitlement_exists: COPY.entitlementExists,
    cohort_full: COPY.cohortFull,
    too_many_sessions: COPY.tooManySessions,
    teacher_notice_24h: COPY.notice24,
    session_not_started: COPY.sessionNotStarted,
    entitlement_limit_reached: COPY.grantLimit,
    live_limit_reached: COPY.limitReached,
    source_not_open: COPY.sourceNotOpen,
    learner_not_found: COPY.learnerNotFound,
    course_not_found: COPY.courseNotFound,
    teacher_not_active: COPY.teacherNotActive,
    teacher_enrolled_in_cohort: COPY.teacherEnrolled,
    teacher_cannot_enroll_own_cohort: COPY.ownCohort,
    pt_1_1_max_is_one: COPY.ptMaxOne,
    cohort_kind_fixed: COPY.kindFixed,
    schedule_required: COPY.scheduleRequired,
    invalid_period: COPY.invalidPeriod,
    invalid_time: COPY.invalidTime,
    reason_required: COPY.reasonRequired,
    paid_sessions_required: COPY.paidRequired,
    auto_max_days_too_short: COPY.autoTooShort,
    invalid_request: COPY.invalid,
    // TM10: the server's agreement guard refused the save; the dialog keeps what was typed.
    media_agreement_required: READ_ONLY_REASON,
  };
  if (map[code]) return { ...base, message: map[code] };
  if (code === "network") return { ...base, message: ctx.online ? COPY.saveFailedNetwork : COPY.offline };
  return { ...base, message: COPY.saveFailed };
}
