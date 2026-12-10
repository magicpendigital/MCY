// E3 wave 2b: pure helpers of the Owner "Dùng thử sớm" and "Góp ý" tabs (plan plans/active/2026-12-08-early-access-ui-e3.md).
// No React, no network: readers of the owner-control-plane answers (only the fields the contract returns), Vietnam-time date
// helpers for the programme form and its validation, and the Vietnamese labels. Tested by tests/owner-early-access-ui.test.mjs.
// iOS 15 (INC-001): no .at(), structuredClone, findLast, toSorted, lookbehind; ids come from src/compat.

import { newId } from "../compat/index.ts";
import {
  EARLY_ACCESS_LIMITS, EARLY_ACCESS_REMOVE_REASONS, EARLY_ACCESS_UUID, type EarlyAccessRemoveReason,
} from "../../supabase/functions/_shared/earlyAccessContract.ts";

export { EARLY_ACCESS_LIMITS, EARLY_ACCESS_REMOVE_REASONS };
export type { EarlyAccessRemoveReason };

/** The only consent text a new programme can use today (draft terms dts-1). Shown read-only. */
export const DTS_VERSION = "dts-1";
export const FEATURE_KEY = "chut_assistant";
export const FEATURE_LABEL = "Trợ lý Chút";

export type ProgramStatus = "draft" | "open" | "closed";
export type ProgramState = "draft" | "upcoming" | "open" | "ended" | "closed";
export type OwnerProgram = {
  id: string; key: string; title: string; feature_key: string; capacity: number; opens_at: string; closes_at: string;
  status: ProgramStatus; state: ProgramState; closed_at: string | null; consent_text_version: string; revision: number;
  created_at: string; updated_at: string; counts: { active: number; waitlist: number; left: number };
};
export type MemberStatus = "active" | "waitlist" | "withdrawn" | "removed";
export type AdmitSource = "auto_available" | "auto_waitlist_withdraw" | "auto_waitlist_capacity" | "owner";
export type OwnerMember = {
  member_id: string; status: MemberStatus; display_name: string | null; email: string | null; allow_contact: boolean;
  consent_version: string | null; consented_at: string | null; joined_at: string | null; admitted_at: string | null;
  admit_source: AdmitSource | null; ended_at: string | null; removed_reason: string | null; blocked_reenroll: boolean;
  waitlist_position: number | null;
};
export type OwnerAudit = {
  id: string; action: string; actor_kind: "owner" | "learner" | "system"; member_id: string | null;
  before: Record<string, unknown> | null; after: Record<string, unknown> | null; created_at: string;
};
export type OwnerProgramDetail = {
  program: OwnerProgram; active: OwnerMember[]; waitlist: OwnerMember[]; left: OwnerMember[]; audit: OwnerAudit[];
};

const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === "string";
const optStr = (v: unknown): v is string | null => v === null || typeof v === "string";
const count = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;
const oneOf = <T extends string>(v: unknown, list: readonly T[]): v is T => typeof v === "string" && (list as readonly string[]).indexOf(v) !== -1;

const PROGRAM_STATUSES = ["draft", "open", "closed"] as const;
const PROGRAM_STATES = ["draft", "upcoming", "open", "ended", "closed"] as const;
const MEMBER_STATUSES = ["active", "waitlist", "withdrawn", "removed"] as const;
const ADMIT_SOURCES = ["auto_available", "auto_waitlist_withdraw", "auto_waitlist_capacity", "owner"] as const;
const ACTOR_KINDS = ["owner", "learner", "system"] as const;

/** One programme of the Owner answers (mcy_program_json), or null when the shape is not the contract's. */
export function readOwnerProgram(v: unknown): OwnerProgram | null {
  if (!plain(v) || !str(v.id) || !EARLY_ACCESS_UUID.test(v.id) || !str(v.key) || !str(v.title) || !str(v.feature_key)
    || !count(v.capacity) || !str(v.opens_at) || !str(v.closes_at) || !oneOf(v.status, PROGRAM_STATUSES)
    || !oneOf(v.state, PROGRAM_STATES) || !optStr(v.closed_at) || !str(v.consent_text_version) || !count(v.revision)
    || !str(v.created_at) || !str(v.updated_at) || !plain(v.counts)) return null;
  const c = v.counts;
  if (!count(c.active) || !count(c.waitlist) || !count(c.left)) return null;
  return {
    id: v.id, key: v.key, title: v.title, feature_key: v.feature_key, capacity: v.capacity, opens_at: v.opens_at, closes_at: v.closes_at,
    status: v.status, state: v.state, closed_at: v.closed_at, consent_text_version: v.consent_text_version, revision: v.revision,
    created_at: v.created_at, updated_at: v.updated_at, counts: { active: c.active, waitlist: c.waitlist, left: c.left },
  };
}

/** One member (mcy_program_member_json). No user id exists in the contract; name and email only while contact is allowed and the
 * member is active or waiting (migration 20261210014754: a member who left or was removed carries neither). */
export function readOwnerMember(v: unknown): OwnerMember | null {
  if (!plain(v) || !str(v.member_id) || !EARLY_ACCESS_UUID.test(v.member_id) || !oneOf(v.status, MEMBER_STATUSES)
    || !optStr(v.display_name) || !optStr(v.email) || typeof v.allow_contact !== "boolean" || !optStr(v.consent_version)
    || !optStr(v.consented_at) || !optStr(v.joined_at) || !optStr(v.admitted_at) || !(v.admit_source === null || oneOf(v.admit_source, ADMIT_SOURCES))
    || !optStr(v.ended_at) || !optStr(v.removed_reason) || typeof v.blocked_reenroll !== "boolean"
    || !(v.waitlist_position === null || count(v.waitlist_position))) return null;
  // Defence in depth: never keep a name or an email the contract says is hidden.
  const contactShown = v.allow_contact && (v.status === "active" || v.status === "waitlist");
  return {
    member_id: v.member_id, status: v.status,
    display_name: contactShown ? v.display_name : null, email: contactShown ? v.email : null,
    allow_contact: v.allow_contact, consent_version: v.consent_version, consented_at: v.consented_at, joined_at: v.joined_at,
    admitted_at: v.admitted_at, admit_source: v.admit_source, ended_at: v.ended_at, removed_reason: v.removed_reason,
    blocked_reenroll: v.blocked_reenroll, waitlist_position: v.waitlist_position,
  };
}

function readAudit(v: unknown): OwnerAudit | null {
  if (!plain(v) || !(str(v.id) || count(v.id)) || !str(v.action) || !oneOf(v.actor_kind, ACTOR_KINDS) || !optStr(v.member_id)
    || !(v.before === null || plain(v.before)) || !(v.after === null || plain(v.after)) || !str(v.created_at)) return null;
  return { id: String(v.id), action: v.action, actor_kind: v.actor_kind, member_id: v.member_id,
    before: v.before as Record<string, unknown> | null, after: v.after as Record<string, unknown> | null, created_at: v.created_at };
}

function readList<T>(v: unknown, reader: (x: unknown) => T | null): T[] | null {
  if (!Array.isArray(v)) return null;
  const out: T[] = [];
  for (const raw of v) {
    const item = reader(raw);
    if (!item) return null;
    out.push(item);
  }
  return out;
}

/** early_access_list: {purged_members, programs}. */
export function readOwnerProgramList(v: unknown): { purged: number; programs: OwnerProgram[] } | null {
  if (!plain(v) || !count(v.purged_members)) return null;
  const programs = readList(v.programs, readOwnerProgram);
  return programs ? { purged: v.purged_members, programs } : null;
}

/** early_access_get: {program, active, waitlist, left, audit}. */
export function readOwnerProgramDetail(v: unknown): OwnerProgramDetail | null {
  if (!plain(v)) return null;
  const program = readOwnerProgram(v.program);
  const active = readList(v.active, readOwnerMember);
  const waitlist = readList(v.waitlist, readOwnerMember);
  const left = readList(v.left, readOwnerMember);
  const audit = readList(v.audit, readAudit);
  if (!program || !active || !waitlist || !left || !audit) return null;
  return { program, active, waitlist, left, audit };
}

/** remove / drop / admit: {program, member}. */
export function readOwnerMemberChange(v: unknown): { program: OwnerProgram; member: OwnerMember } | null {
  if (!plain(v)) return null;
  const program = readOwnerProgram(v.program);
  const member = readOwnerMember(v.member);
  return program && member ? { program, member } : null;
}

// ---- Vietnam time. The Owner types dates in Vietnam time (UTC+7, no daylight saving); the server stores timestamptz. ----
const VN_OFFSET_MS = 7 * 3600 * 1000;
const LOCAL_INPUT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const pad = (n: number) => (n < 10 ? "0" : "") + String(n);
const DAY_MS = 24 * 3600 * 1000;

function vnParts(iso: string): { y: number; mo: number; d: number; h: number; mi: number } | null {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  const v = new Date(t + VN_OFFSET_MS);
  return { y: v.getUTCFullYear(), mo: v.getUTCMonth() + 1, d: v.getUTCDate(), h: v.getUTCHours(), mi: v.getUTCMinutes() };
}

/** An ISO time as the value of a datetime-local field in Vietnam time ("" when unreadable). */
export function toVnInput(iso: string | null | undefined): string {
  const p = iso ? vnParts(iso) : null;
  return p ? `${p.y}-${pad(p.mo)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}` : "";
}

/** A datetime-local value read as Vietnam time, as an ISO string with +07:00 (null for an empty or impossible value). */
export function fromVnInput(local: string): string | null {
  const m = LOCAL_INPUT.exec(local.trim());
  if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00+07:00`;
  // 31/02 or 25:00 would roll over silently in Date: refuse any value that does not read back the same.
  return toVnInput(iso) === local.trim() ? iso : null;
}

/** dd/mm in Vietnam time. */
export function vnDay(iso: string | null | undefined): string {
  const p = iso ? vnParts(iso) : null;
  return p ? `${pad(p.d)}/${pad(p.mo)}` : "—";
}
/** dd/mm HH:mm in Vietnam time. */
export function vnDayTime(iso: string | null | undefined): string {
  const p = iso ? vnParts(iso) : null;
  return p ? `${pad(p.d)}/${pad(p.mo)} ${pad(p.h)}:${pad(p.mi)}` : "—";
}
/** dd/mm/yyyy HH:mm in Vietnam time. */
export function vnFull(iso: string | null | undefined): string {
  const p = iso ? vnParts(iso) : null;
  return p ? `${pad(p.d)}/${pad(p.mo)}/${p.y} ${pad(p.h)}:${pad(p.mi)}` : "—";
}

// ---- Programme form ----
export type ProgramFormInput = { title: string; capacity: string; opensAt: string; closesAt: string };
export type ProgramFormErrors = Partial<Record<"title" | "capacity" | "opensAt" | "closesAt", string>>;
export type ProgramFormValue = { title: string; capacity: number; opensAt: string; closesAt: string };

// Board E0a copy where it exists; the others are drafts (listed in the wave 2b report).
export const FORM_COPY = {
  titleRequired: "Hãy đặt tên chương trình.",
  titleTooLong: "Tên chương trình tối đa 120 ký tự.",
  titleControl: "Tên chương trình không được có ký tự ẩn như xuống dòng hay tab. Hãy gõ lại tên trên một dòng.",
  capacity: "Số chỗ từ 1 đến 500.",
  opensRequired: "Hãy chọn ngày mở đăng ký.",
  closesRequired: "Ngày đóng là bắt buộc.",
  closesBeforeOpens: "Ngày đóng phải sau ngày mở.",
  closesTooLate: "Ngày đóng không quá 90 ngày sau ngày mở.",
  closesPast: "Ngày đóng phải ở tương lai.",
} as const;

/**
 * Checks the programme form the way the server will (mcy_program_check_window, check_text, capacity 1..500):
 * a closing date is required, after the opening date, at most 90 days after it and in the future.
 * `capacity` is skipped when editing (seats have their own action).
 */
export function validateProgramForm(input: ProgramFormInput, now: number, options: { checkCapacity: boolean }):
  { ok: true; value: ProgramFormValue } | { ok: false; errors: ProgramFormErrors } {
  const errors: ProgramFormErrors = {};
  const title = input.title.trim();
  if (!title) errors.title = FORM_COPY.titleRequired;
  else if (title.length > EARLY_ACCESS_LIMITS.titleMax) errors.title = FORM_COPY.titleTooLong;
  // The Edge refuses any control character (U+0000..U+001F, U+007F) with a bare invalid_request; say why before sending.
  else if (/[\u0000-\u001f\u007f]/.test(title)) errors.title = FORM_COPY.titleControl;
  let capacity = 0;
  if (options.checkCapacity) {
    const raw = input.capacity.trim();
    capacity = /^\d{1,3}$/.test(raw) ? Number(raw) : NaN;
    if (!Number.isInteger(capacity) || capacity < EARLY_ACCESS_LIMITS.capacityMin || capacity > EARLY_ACCESS_LIMITS.capacityMax) errors.capacity = FORM_COPY.capacity;
  }
  const opensAt = fromVnInput(input.opensAt);
  const closesAt = fromVnInput(input.closesAt);
  if (!opensAt) errors.opensAt = FORM_COPY.opensRequired;
  if (!closesAt) errors.closesAt = FORM_COPY.closesRequired;
  if (opensAt && closesAt) {
    const open = Date.parse(opensAt), close = Date.parse(closesAt);
    if (close <= open) errors.closesAt = FORM_COPY.closesBeforeOpens;
    else if (close > open + EARLY_ACCESS_LIMITS.windowMaxDays * DAY_MS) errors.closesAt = FORM_COPY.closesTooLate;
    else if (close <= now) errors.closesAt = FORM_COPY.closesPast;
  } else if (closesAt && Date.parse(closesAt) <= now) errors.closesAt = FORM_COPY.closesPast;
  if (Object.keys(errors).length || !opensAt || !closesAt) return { ok: false, errors };
  return { ok: true, value: { title, capacity, opensAt, closesAt } };
}

/** Seats to add: a whole number from 1 up to what keeps the programme at or below 500. */
export function validateSeatDelta(raw: string, capacity: number): number | null {
  const n = /^\d{1,3}$/.test(raw.trim()) ? Number(raw.trim()) : NaN;
  return Number.isInteger(n) && n >= 1 && capacity + n <= EARLY_ACCESS_LIMITS.capacityMax ? n : null;
}

/** How many people at the head of the waitlist get a seat right away when `delta` seats are added. */
export function seatsAdmitted(program: OwnerProgram, delta: number): number {
  const free = program.capacity + delta - program.counts.active;
  return Math.max(0, Math.min(program.counts.waitlist, free));
}

/**
 * A key the server accepts (^[a-z0-9][a-z0-9-]{2,47}$): the title without diacritics, then a short random part, so two waves
 * with the same title never collide. The Owner never types or sees it.
 */
export function programKeyFor(title: string, random: string = newId()): string {
  const base = title.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[đĐ]/g, "d").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32).replace(/-+$/g, "");
  const tail = random.replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 8) || "0000";
  const key = `${base || "dot"}-${tail}`;
  return EARLY_ACCESS_LIMITS.keyPattern.test(key) ? key : `dot-${tail}`;
}

// ---- What the Owner may do with a programme (same rules as the RPCs) ----
/** Reopen only a wave the Owner closed by hand whose closing date is still ahead; otherwise a new wave is the only path. */
export function canReopen(p: OwnerProgram, now: number): boolean {
  return p.status === "closed" && Date.parse(p.closes_at) > now;
}
export function needsNewWave(p: OwnerProgram, now: number): boolean {
  return p.state === "ended" || (p.status === "closed" && !canReopen(p, now));
}
export function canEdit(p: OwnerProgram): boolean { return p.status !== "closed" && p.state !== "ended"; }
export function canAddSeats(p: OwnerProgram): boolean { return canEdit(p) && p.capacity < EARLY_ACCESS_LIMITS.capacityMax; }
export function canClose(p: OwnerProgram): boolean { return p.status === "open"; }
/** Once a wave has opened its opening date is fixed and it cannot go back to draft. */
export function opensAtLocked(p: OwnerProgram): boolean { return p.state === "open"; }

// ---- Labels (Vietnamese) ----
export const MEMBER_STATUS_LABEL: Record<MemberStatus, string> = {
  active: "Đang tham gia", waitlist: "Đang chờ", withdrawn: "Đã rút lui", removed: "Owner đã rút ra",
};
export const ADMIT_SOURCE_LABEL: Record<AdmitSource, string> = {
  auto_available: "Tự nhận (còn chỗ)",
  auto_waitlist_withdraw: "Từ hàng chờ, sau khi có người rút lui",
  auto_waitlist_capacity: "Từ hàng chờ, Owner thêm chỗ",
  owner: "Owner nhận từ hàng chờ",
};
export const REMOVE_REASON_LABEL: Record<string, string> = {
  learner_request: "học viên yêu cầu", duplicate_account: "trùng tài khoản", conduct: "dùng sai mục đích", other: "khác",
  not_participating: "không tham gia", waitlist_dropped: "bỏ khỏi hàng chờ",
};
/** Board order: học viên yêu cầu · trùng tài khoản · dùng sai mục đích · khác, then the contract's fifth reason. */
export const REMOVE_REASON_ORDER: EarlyAccessRemoveReason[] = ["learner_request", "duplicate_account", "conduct", "not_participating", "other"];
export const BLOCKED_LABEL = "Đã bị chặn đăng ký lại";

/** Short code of a member row (board "TK · 7c1e…a2"): no name, no account id. */
export function memberCode(memberId: string): string {
  return `TK · ${memberId.slice(0, 4)}…${memberId.slice(-2)}`;
}

/** The status line of a programme card. */
export function programStateLine(p: OwnerProgram): string {
  if (p.state === "draft") return "Nháp · chưa ai thấy";
  if (p.state === "upcoming") return `Sắp mở · mở ${vnDay(p.opens_at)}`;
  if (p.state === "open") return p.counts.active >= p.capacity ? "Đang mở · đã đủ chỗ" : "Đang mở";
  if (p.state === "ended") return `Đã hết hạn ${vnDay(p.closes_at)} · ${p.counts.active} người đã tham gia`;
  return `Đã đóng ${vnDay(p.closed_at ?? p.closes_at)} · ${p.counts.active} người đã tham gia`;
}
export type ProgramTone = "ok" | "soon" | "off" | "info";
export function programTone(p: OwnerProgram): ProgramTone {
  if (p.state === "open") return "ok";
  if (p.state === "upcoming") return "soon";
  if (p.state === "draft") return "info";
  return "off";
}
/** Card filter groups of board E0a: Đang mở (open + upcoming), Nháp, Đã đóng (closed + ended). */
export type ProgramGroup = "open" | "draft" | "closed";
export function programGroup(p: OwnerProgram): ProgramGroup {
  if (p.state === "draft") return "draft";
  if (p.state === "open" || p.state === "upcoming") return "open";
  return "closed";
}

const ACTOR_LABEL: Record<OwnerAudit["actor_kind"], string> = { owner: "Owner", learner: "Học viên", system: "Hệ thống" };
const FIELD_LABEL: Record<string, string> = { title: "tên", opens_at: "ngày mở", closes_at: "ngày đóng", status: "trạng thái", consent_text_version: "phiên bản điều khoản" };
const STATUS_WORD: Record<string, string> = {
  draft: "nháp", open: "mở", closed: "đóng", active: "đang tham gia", waitlist: "đang chờ", withdrawn: "đã rút lui", removed: "đã rút ra",
};
const num = (v: unknown) => (typeof v === "number" ? String(v) : "?");

/** One audit line, read-only: "11/12 10:30 · Owner · thêm chỗ 19 → 20". Member rows show only the short code. */
export function auditLine(a: OwnerAudit): string {
  const b = a.before ?? {}, f = a.after ?? {};
  const who = a.member_id ? ` · ${memberCode(a.member_id)}` : "";
  let what: string;
  switch (a.action) {
    case "program.create": what = "tạo chương trình"; break;
    case "program.update": {
      const changed = Object.keys(FIELD_LABEL).filter(k => JSON.stringify(b[k]) !== JSON.stringify(f[k])).map(k => FIELD_LABEL[k]);
      what = changed.length ? `sửa ${changed.join(", ")}` : "lưu, không đổi gì";
      break;
    }
    case "program.capacity": {
      const from = typeof b.capacity === "number" ? b.capacity : NaN, to = typeof f.capacity === "number" ? f.capacity : NaN;
      what = `${to < from ? "bớt chỗ" : "thêm chỗ"} ${num(b.capacity)} → ${num(f.capacity)}`;
      break;
    }
    case "program.close": what = "đóng chương trình"; break;
    case "program.reopen": what = "mở lại chương trình"; break;
    case "program.purge": what = `xóa ${num(f.members_deleted)} dòng thành viên quá hạn lưu`; break;
    case "member.join": what = `đăng ký · ${STATUS_WORD[String(f.status)] ?? "?"}`; break;
    case "member.withdraw": what = "rút lui"; break;
    case "member.leave_waitlist": what = "rời hàng chờ"; break;
    case "member.promote": what = "tự nhận chỗ từ hàng chờ"; break;
    case "member.remove": what = `rút ra · lý do: ${REMOVE_REASON_LABEL[String(f.removed_reason)] ?? "?"}${f.blocked_reenroll === true ? " · không cho đăng ký lại" : ""}`; break;
    case "member.drop_waitlist": what = "bỏ khỏi hàng chờ"; break;
    case "member.owner_admit": what = "nhận vào từ hàng chờ"; break;
    case "member.account_deleted": what = "tài khoản bị xóa, dòng đã xóa theo"; break;
    case "member.contact": what = f.allow_contact === true ? "cho phép liên hệ" : "không cho liên hệ"; break;
    default: what = a.action;
  }
  return `${vnDayTime(a.created_at)} · ${ACTOR_LABEL[a.actor_kind]}${who} · ${what}`;
}

// ---- Errors → calm Vietnamese copy ----
/** Conflicts that mean "someone changed this elsewhere": show the board PT409 line and reload. */
const RELOAD_CONFLICTS = ["stale_revision", "early_access_conflict", "membership_changed", "program_not_open", "program_not_closed",
  "member_not_live", "member_not_waitlisted", "waitlist_empty", "program_already_opened", "program_closed"];
export const FORBIDDEN_CODES = ["owner_access_required", "owner_required", "actor_required", "account_blocked", "email_not_confirmed"];

export const EA_COPY = {
  conflict: "Chương trình vừa được sửa ở nơi khác. Đã tải lại bản mới; hãy kiểm lại rồi lưu.",
  forbidden: "Chỉ Owner quản lý chương trình dùng thử. Tài khoản này không có quyền.",
  loadFailed: "Chưa tải được. Thử lại.",
  offline: "Đang ngoại tuyến. Kết nối lại rồi thử lại.",
  saveFailed: "Chưa lưu được. Thử lại sau.",
  signedOut: "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.",
  notFound: "Không còn thấy mục này. Đã tải lại danh sách.",
  keyTaken: "Mã chương trình bị trùng. Bấm lưu lại để tạo mã mới.",
  hasMembers: "Đã có người đăng ký nên không chuyển về nháp hay đổi điều khoản được.",
  endedNewWave: "Chương trình đã hết hạn. Hãy tạo đợt mới từ chương trình này.",
  capacityMax: "Đã tới 500 chỗ, không thêm được nữa.",
  reason: "Hãy chọn lý do.",
  /** Owner 8/12 (dts-1 item 8, plan item 13 style): member rows are purged 12 months after the wave's closing date. */
  retention: "Dòng thành viên được giữ tối đa 12 tháng sau ngày đóng chương trình rồi tự xóa, cùng nhật ký về thành viên đó.",
} as const;

export type EaErrorView = { message: string; reload: boolean; forbidden: boolean };

/** Maps a refusal of an early_access_* action to what the Owner reads. `active` is used by capacity_below_active. */
export function earlyAccessErrorView(code: string, online: boolean, active = 0): EaErrorView {
  if (FORBIDDEN_CODES.indexOf(code) !== -1) return { message: EA_COPY.forbidden, reload: false, forbidden: true };
  if (RELOAD_CONFLICTS.indexOf(code) !== -1) return { message: EA_COPY.conflict, reload: true, forbidden: false };
  const map: Record<string, string> = {
    capacity_out_of_range: FORM_COPY.capacity,
    program_window_invalid: FORM_COPY.closesBeforeOpens,
    program_window_too_long: FORM_COPY.closesTooLate,
    closes_at_past: FORM_COPY.closesPast,
    reason_invalid: EA_COPY.reason,
    program_key_taken: EA_COPY.keyTaken,
    program_has_members: EA_COPY.hasMembers,
    program_ended_create_new_wave: EA_COPY.endedNewWave,
    capacity_max: EA_COPY.capacityMax,
    authentication_required: EA_COPY.signedOut,
    capacity_below_active: `Đang có ${active} người tham gia. Số chỗ không thể nhỏ hơn ${active}; hãy rút người ra trước nếu cần.`,
  };
  if (code === "program_not_found" || code === "member_not_found") return { message: EA_COPY.notFound, reload: true, forbidden: false };
  if (map[code]) return { message: map[code], reload: false, forbidden: false };
  if (code === "network" && !online) return { message: EA_COPY.offline, reload: false, forbidden: false };
  return { message: EA_COPY.saveFailed, reload: false, forbidden: false };
}
