// B10 staff MFA (plan plans/active/2026-12-19-staff-mfa.md, board 2026-12-19-staff-mfa-design.html, Owner approved 19/12/2026).
// Pure helpers for the staff screens: what to show, which message, how to group the manual key. No network, no storage. The TOTP
// secret and otpauth URI only ever pass through `groupSecret` / the screen's memory; nothing here logs or keeps them.
// The server is the gate (supabase/functions/_shared/staffMfaGuard.ts); these helpers only decide what the screen asks for.

export const STAFF_MFA_EVENT = "mcy-staff-mfa-required";
export type StaffMfaCode = "mfa_required" | "mfa_enrollment_required";
export type StaffMfaRole = "owner" | "teacher";
export type StaffMfaStatus = { enrolled: number; aal: "aal1" | "aal2"; role: StaffMfaRole | null; required: boolean; verified: boolean; reset: boolean };
export type GateStep = "clear" | "enroll" | "reset-enroll" | "challenge";
export type VerifyProblem = "wrong" | "expired" | "locked" | "network" | "unavailable";
export type ResetReason = "lost_device" | "changed_device" | "suspected_compromise";

export function isStaffMfaCode(code: unknown): code is StaffMfaCode {
  return code === "mfa_required" || code === "mfa_enrollment_required";
}

/** Tells the open staff screen that the server refused an action until the session is verified (board B6). */
export function announceStaffMfa(code: unknown): void {
  if (!isStaffMfaCode(code) || typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(STAFF_MFA_EVENT, { detail: { code } }));
}

/** The `staff_mfa_status` answer, or null when its shape is not the expected one (then the screen lets the server decide). */
export function readStaffMfaStatus(data: unknown): StaffMfaStatus | null {
  if (!data || typeof data !== "object") return null;
  const mfa = (data as { mfa?: unknown }).mfa;
  if (!mfa || typeof mfa !== "object" || Array.isArray(mfa)) return null;
  const m = mfa as Record<string, unknown>;
  if (!Number.isInteger(m.enrolled) || (m.enrolled as number) < 0) return null;
  if (m.aal !== "aal1" && m.aal !== "aal2") return null;
  if (m.role !== null && m.role !== "owner" && m.role !== "teacher") return null;
  if (typeof m.required !== "boolean" || typeof m.verified !== "boolean") return null;
  return { enrolled: m.enrolled as number, aal: m.aal, role: m.role, required: m.required, verified: m.verified, reset: m.reset === true };
}

/**
 * Which screen a staff session needs. An unknown status (call failed, old server) is "clear": the screen does not invent a step and
 * the server keeps refusing what needs aal2, which then comes back through `announceStaffMfa`.
 */
export function gateStep(status: StaffMfaStatus | null): GateStep {
  if (!status || !status.required || status.verified) return "clear";
  if (status.enrolled > 0) return "challenge";
  return status.reset ? "reset-enroll" : "enroll";
}

/** What a 403 from the server asks for, as a step. */
export function stepForCode(code: StaffMfaCode): GateStep {
  return code === "mfa_required" ? "challenge" : "enroll";
}

/** Digits only, at most 6: what the code box keeps from typing or pasting ("123 456", "123-456"). */
export function normalizeCode(input: string): string {
  return input.replace(/\D/g, "").slice(0, 6);
}

/** The manual key in groups of four for reading aloud or typing ("ABCD EFGH IJKL MNOP"). */
export function groupSecret(secret: string): string {
  const clean = secret.replace(/\s/g, "").toUpperCase();
  const groups: string[] = [];
  for (let index = 0; index < clean.length; index += 4) groups.push(clean.slice(index, index + 4));
  return groups.join(" ");
}

/**
 * The problem behind a failed challenge/verify. `failures` counts consecutive failed attempts INCLUDING this one: the board shows the
 * "expired / clock" hint from the second wrong code in a row. A Supabase rate limit or a rejection by the verification hook is
 * "locked" (pause, never a permanent lock).
 */
export function classifyVerifyError(error: unknown, failures: number): VerifyProblem {
  const e = (error ?? {}) as { name?: unknown; status?: unknown; code?: unknown };
  if (e.name === "AuthRetryableFetchError" || e.name === "TypeError" || e.status === 0) return "network";
  if (e.status === 429 || e.code === "over_request_rate_limit" || e.code === "mfa_verification_rejected") return "locked";
  if (e.code === "mfa_challenge_expired") return "expired";
  if (e.code === "mfa_verification_failed" || e.status === 400 || e.status === 422) return failures >= 2 ? "expired" : "wrong";
  if (e.code === "mfa_totp_enroll_not_enabled" || e.code === "mfa_totp_verify_not_enabled") return "unavailable";
  if (typeof e.status === "number" && e.status >= 500) return "unavailable";
  return error instanceof Error && !("status" in (error as object)) ? "network" : "unavailable";
}

export const verifyMessages: Record<VerifyProblem, string> = {
  wrong: "Mã chưa đúng. Hãy nhập mã mới nhất đang hiện trong ứng dụng xác thực.",
  expired: "Mã đã hết hạn. Đợi mã mới hiện ra rồi nhập lại. Nếu vẫn báo sai, hãy bật \"tự động cập nhật giờ\" trên thiết bị có ứng dụng xác thực.",
  // B11: no fixed duration. The pause comes from Supabase Auth's own limits (value unverified on this project); the Owner's 15-minute
  // design default is an open item in docs/release/STAFF_MFA_OWNER_STEPS.vi.md, not something MCY enforces.
  locked: "Bạn đã nhập sai nhiều lần. Vui lòng thử lại sau ít phút. Thời gian chờ này bảo vệ tài khoản của bạn.",
  network: "Chưa kết nối được. Kiểm tra mạng rồi bấm thử lại. Mã của bạn chưa bị dùng.",
  unavailable: "Xác minh 2 bước chưa sẵn sàng trên máy chủ này. Hãy báo Owner và thử lại sau.",
};

/** Board §6 layer 3: a short pause on the screen after the third wrong code in a row (5 s, 15 s, then 60 s). Comfort, not security. */
export function uiBackoffSeconds(failures: number): number {
  if (failures < 3) return 0;
  if (failures === 3) return 5;
  if (failures === 4) return 15;
  return 60;
}

/** The message a person copies to ask for a reset. It never carries a code or a key. */
export function lostDeviceMessage(role: StaffMfaRole | null): string {
  return role === "owner"
    ? "Tôi mất thiết bị xác minh 2 bước, nhờ Owner dự phòng đặt lại."
    : "Tôi mất thiết bị xác minh 2 bước, nhờ Owner đặt lại.";
}

export const resetReasons: { id: ResetReason; label: string }[] = [
  { id: "lost_device", label: "Mất thiết bị" }, { id: "changed_device", label: "Đổi thiết bị" }, { id: "suspected_compromise", label: "Nghi ngờ bị lộ" },
];
export const RESET_CONFIRM_WORD = "ĐẶT LẠI";

/** The typed confirmation: "ĐẶT LẠI" with any case and extra spaces, Vietnamese letters composed or not. */
export function resetConfirmed(typed: string): boolean {
  return typed.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleUpperCase("vi-VN") === RESET_CONFIRM_WORD;
}

export function resetErrorMessage(code: string): string {
  if (code === "staff_mfa_self_reset") return "Không thể tự đặt lại cho tài khoản của chính bạn. Hãy nhờ Owner dự phòng thực hiện. Quy tắc này bảo đảm luôn có hai người cùng tham gia.";
  if (code === "staff_mfa_target_not_staff") return "Tài khoản này không còn vai giáo viên hay Owner, nên không có xác minh để đặt lại.";
  if (code === "staff_mfa_reset_in_progress") return "Đang có một lần đặt lại khác cho người này. Đợi khoảng 7 phút rồi tải lại.";
  if (code === "staff_mfa_reset_limit") return "Đã đạt giới hạn 10 lần đặt lại trong 24 giờ. Hãy thử lại sau.";
  if (code === "mfa_required" || code === "mfa_enrollment_required") return "Phiên này chưa xác minh bước 2. Hãy nhập mã để tiếp tục.";
  if (code === "owner_access_required") return "Chỉ Owner mới đặt lại được xác minh 2 bước.";
  if (code === "staff_mfa_reset_failed") return "Chưa gỡ được thiết bị của người này. Đã ghi nhật ký là chưa xong; hãy thử lại.";
  if (code === "staff_mfa_reset_unrecorded") return "Đã gỡ thiết bị nhưng chưa ghi xong nhật ký. Hãy tải lại nhật ký để đối chiếu.";
  if (code === "staff_mfa_reset_unchecked") return "Đã gỡ thiết bị nhưng chưa kiểm tra lại được lần cuối. Hãy đặt lại thêm một lần nữa.";
  return "Chưa đặt lại được. Hãy thử lại sau.";
}

/**
 * What a reset does, in the confirm dialog (round-2 finding 4). The workspace refuses the old session at once (revoke_before), but an
 * access token already issued keeps working for other reads until it expires, about one hour, so "signed out everywhere" would overstate.
 */
export function resetConsequence(who: "owner" | "teacher"): string {
  return `${who === "owner" ? "Owner này" : "Giáo viên này"} phải thiết lập lại thiết bị xác thực ở lần đăng nhập sau. Phiên đăng nhập cũ bị chặn trong workspace ngay và hết hẳn trong khoảng 1 giờ.`;
}

/** Shown when the reason is "Nghi ngờ bị lộ" (round-2 finding 1b): the reset removes authenticators, not someone who knows the password. */
export const COMPROMISE_RESET_NOTE = "Đặt lại chỉ gỡ thiết bị xác thực, nên chưa chặn được người đã biết mật khẩu hoặc vào được hộp thư email của tài khoản này: họ vẫn có thể đăng nhập rồi tự thêm thiết bị của họ trước. Hãy cùng người đó đổi mật khẩu hộp thư email và mật khẩu đăng nhập Một chút yoga (nếu có) trước, rồi mới đặt lại.";

/** The success line; `late` is how many authenticators were added while the reset ran and removed after it (round-2 finding 1a). */
export function resetDoneMessage(finishedAt: unknown, late: number): string {
  const done = `Đã đặt lại. Đã ghi nhật ký lúc ${vnStamp(finishedAt)}.`;
  if (!(late > 0)) return done;
  return `${done} Có ${late} thiết bị mới được thêm trong lúc đặt lại và đã được gỡ. Nếu người đó không tự thêm, có thể mật khẩu hoặc email của họ đã bị lộ: hãy đổi mật khẩu trước khi họ đăng nhập lại.`;
}

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const pad2 = (n: number) => String(n).padStart(2, "0");
/** "19/12/2026 14:05" in Vietnam time; "—" when unreadable. */
export function vnStamp(iso: unknown): string {
  if (typeof iso !== "string") return "—";
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return "—";
  const d = new Date(time + VN_OFFSET_MS);
  return `${pad2(d.getUTCDate())}/${pad2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

export type ResetLogItem = { id: string; target_id: string | null; reason: string; status: string; created_at: string; finished_at: string | null; late_factors_removed?: number };
export function readResetLog(data: unknown): ResetLogItem[] | null {
  const items = (data as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return null;
  return items.filter((item): item is ResetLogItem => !!item && typeof item === "object" && typeof (item as ResetLogItem).id === "string"
    && typeof (item as ResetLogItem).reason === "string" && typeof (item as ResetLogItem).status === "string" && typeof (item as ResetLogItem).created_at === "string")
    .map(item => ({ ...item, late_factors_removed: typeof item.late_factors_removed === "number" && item.late_factors_removed > 0 ? Math.floor(item.late_factors_removed) : 0 }));
}

/** One log line: "19/12/2026 14:05 · Owner đặt lại cho Giáo viên Ví dụ A · lý do: mất thiết bị". Names come from the roster only. */
export function resetLogLine(item: ResetLogItem, nameFor: (id: string | null) => string): string {
  const reason = resetReasons.find(r => r.id === item.reason)?.label.toLocaleLowerCase("vi-VN") ?? "không rõ";
  const state = item.status === "completed" ? "" : item.status === "failed" ? " · chưa xong"
    : item.status === "partial" ? " · chưa xong, đã gỡ một phần thiết bị"
    : item.status === "unknown" ? " · chưa rõ kết quả, hãy kiểm tra lại thiết bị của người này" : " · đang xử lý";
  const late = (item.late_factors_removed ?? 0) > 0 ? ` · đã gỡ thêm ${item.late_factors_removed} thiết bị đăng ký muộn` : "";
  return `${vnStamp(item.created_at)} · Owner đặt lại cho ${nameFor(item.target_id)} · lý do: ${reason}${state}${late}`;
}

/** A name for the next authenticator ("Ứng dụng xác thực 2"), unique among the account's factor names. */
export function nextFactorName(existing: (string | null | undefined)[]): string {
  const taken = new Set(existing.filter((name): name is string => typeof name === "string"));
  for (let n = 1; n <= 20; n += 1) {
    const name = `Ứng dụng xác thực ${n}`;
    if (!taken.has(name)) return name;
  }
  return `Ứng dụng xác thực ${taken.size + 1}`;
}

/** Day a factor was added, "19/12/2026". */
export function factorDay(iso: unknown): string {
  return vnStamp(iso).split(" ")[0];
}

export type FactorChoice = { id: string; label: string; day: string };
type ListedFactor = { id?: unknown; friendly_name?: unknown; status?: unknown; factor_type?: unknown; created_at?: unknown };
/**
 * The verified authenticators a person can take a sign-in code from, oldest first (the order of the board's C6 list), each with the
 * name it was given or "Ứng dụng xác thực N". With more than one, the sign-in screen lets the person choose (B11 finding 3): a code
 * from one authenticator never verifies against another.
 */
export function verifiedTotpChoices(factors: readonly ListedFactor[] | null | undefined): FactorChoice[] {
  if (!Array.isArray(factors)) return [];
  return factors
    .filter(f => !!f && typeof f.id === "string" && f.status === "verified" && (f.factor_type === undefined || f.factor_type === "totp"))
    .sort((a, b) => (Date.parse(String(a.created_at)) || 0) - (Date.parse(String(b.created_at)) || 0))
    .map((f, index) => ({
      id: f.id as string,
      label: typeof f.friendly_name === "string" && f.friendly_name.trim() ? f.friendly_name.trim() : `Ứng dụng xác thực ${index + 1}`,
      day: factorDay(f.created_at),
    }));
}

export const WRONG_DEVICE_HINT = "Bạn có nhiều thiết bị: hãy kiểm tra đã chọn đúng thiết bị đang hiện mã.";
export const DEVICE_LIST_FAILED = "Chưa đọc được danh sách thiết bị xác thực, nên chưa biết mã sẽ được kiểm với thiết bị nào. Hãy đọc lại danh sách.";
export const DEVICE_LIST_CHANGED = "Danh sách thiết bị vừa thay đổi. Hãy chọn thiết bị đang hiện mã rồi xác minh lại.";

/**
 * The authenticator a code is checked against (round-2 finding 5): the chosen one when it is still listed, the only one when there is
 * just one, otherwise the person must choose. Never the oldest by default: a code from one authenticator never verifies on another.
 */
export function pickFactor(found: readonly FactorChoice[], chosen: string | null): { id: string } | { problem: "none" | "choose" } {
  if (found.length === 0) return { problem: "none" };
  if (chosen !== null && found.some(choice => choice.id === chosen)) return { id: chosen };
  if (found.length === 1) return { id: found[0].id };
  return { problem: "choose" };
}

/** Whether two device lists hold the same authenticators (ids, not counts; order ignored). */
export function sameFactorIds(a: readonly FactorChoice[], b: readonly FactorChoice[]): boolean {
  if (a.length !== b.length) return false;
  const ids = new Set(a.map(choice => choice.id));
  return b.every(choice => ids.has(choice.id));
}
