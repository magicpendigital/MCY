// P1-1 anonymous measurement, the Owner screen "Đo lường" (board P1b-Do-luong-man-Owner, Owner approved 18/12/2026). Pure helpers so
// Node tests load them without React. The server (owner-control-plane, supabase/functions/_shared/measureOwner.ts) already drops every
// rate below MEASURE_MIN_SAMPLE; this file checks again and never computes a rate itself, so a small sample cannot be turned into a
// percentage on this screen. iOS 15: no lookbehind, no .at(), no structuredClone, no toSorted.

/** The same floor as the server; a server answer can raise it, never lower it. */
export const MEASURE_MIN_SAMPLE = 10;
/** What the Owner types to confirm the purge (Vietnamese, as on the board). */
export const PURGE_PHRASE = "XÓA SỐ ĐO";
/** The token the Edge and the database require; sent only after the phrase matched. */
export const PURGE_CONFIRM_TOKEN = "delete-all-measurement-data";
export const RANGE_OPTIONS = [7, 14, 30, 90] as const;
export type MeasureRange = typeof RANGE_OPTIONS[number];
export const DEFAULT_RANGE: MeasureRange = 30;
export const MAX_VERSIONS = 10;
const VERSION = /^[a-z0-9][a-z0-9.-]{2,60}$/;

export const SOURCE_ORDER = ["today", "explore", "chut", "programme", "course", "invite_link"] as const;
export const SOURCE_LABEL: Readonly<Record<string, string>> = {
  today: "Hôm nay", explore: "Khám phá", chut: "Chút gợi ý", programme: "Chương trình 7 ngày", course: "Khóa học", invite_link: "Link mời",
};
export const EVENT_ORDER = ["app_open", "lesson_start", "lesson_complete", "programme_day_done", "checkin_open", "checkin_save", "share_tap"] as const;
export const EVENT_LABEL: Readonly<Record<string, string>> = {
  app_open: "Mở ứng dụng", lesson_start: "Bắt đầu bài", lesson_complete: "Xem xong bài", programme_day_done: "Xong một ngày chương trình",
  checkin_open: "Mở check-in", checkin_save: "Lưu check-in", share_tap: "Bấm chia sẻ",
};
export const PLATFORM_ORDER = ["android", "web", "ios"] as const;
export const PLATFORM_LABEL: Readonly<Record<string, string>> = { android: "Android", web: "Web", ios: "iOS" };

export type MeasureConfig = { enabled: boolean; acceptedVersions: string[]; revision: number; updatedAt: string | null };
export type MeasureCounts = { installs: number; events: number; eventsToday: number; newInstallsToday: number };
export type MeasureLimits = { eventsPerDay: number; newInstallsPerDay: number; eventsPerInstallPerDay: number; retentionDays: number };
export type MeasureState = { config: MeasureConfig; counts: MeasureCounts; limits: MeasureLimits };
export type Cohort = { cohort: number; count: number; rate: number | null };
export type LessonRow = { source: string; started: number; completed: number; startedInstalls: number; rate: number | null };
export type MeasureSummary = {
  minSample: number;
  range: { from: string; to: string; days: number };
  active: { installs: number; perDay: number };
  events: Record<string, number>;
  retention: { d1: Cohort; d7: Cohort; activation: Cohort };
  lessons: LessonRow[];
  programme: { day: number; installs: number; events: number }[];
  checkin: { opens: number; saves: number; openInstalls: number; saveInstalls: number; rate: number | null };
  share: { card: number; invite: number };
  platforms: Record<string, number>;
  totals: { installs: number; events: number; oldestDay: string | null; newestDay: string | null };
};

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const n = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;
const rateOrNull = (v: unknown): v is number | null => v === null || (typeof v === "number" && v >= 0 && v <= 1);

export const configGetBody = () => ({ action: "owner_measure_config_get" });
export const summaryBody = (days: MeasureRange) => ({ action: "owner_measure_summary", days });
export const configSetBody = (config: MeasureConfig, enabled: boolean, acceptedVersions: string[]) =>
  ({ action: "owner_measure_config_set", enabled, acceptedVersions, expectedRevision: config.revision });

/** The typed phrase matches exactly (same letters and marks; spaces around it and Unicode composition do not matter). */
export function phraseMatches(typed: string): boolean {
  return typed.trim().normalize("NFC") === PURGE_PHRASE.normalize("NFC");
}
/** The purge request, or null while the phrase does not match: nothing can be sent without it. */
export function purgeBody(typed: string) {
  return phraseMatches(typed) ? { action: "owner_measure_purge_all", confirm: PURGE_CONFIRM_TOKEN } : null;
}

/** The only way this screen shows a percentage: the server's rate, and only when its own denominator reaches the floor. */
export function shownRate(rate: number | null | undefined, denominator: number, serverMin?: number): number | null {
  const floor = Math.max(MEASURE_MIN_SAMPLE, typeof serverMin === "number" ? serverMin : 0);
  if (typeof rate !== "number" || !isFinite(rate) || rate < 0 || rate > 1 || !(denominator >= floor)) return null;
  return rate;
}
export const percentText = (rate: number) => `${Math.round(rate * 100)} %`;
export const numberText = (value: number) => value.toLocaleString("vi-VN");

export function parseState(data: unknown): MeasureState | null {
  if (!isRec(data) || !isRec(data.config) || !isRec(data.counts) || !isRec(data.limits)) return null;
  const c = data.config, k = data.counts, l = data.limits;
  if (typeof c.enabled !== "boolean" || !Array.isArray(c.acceptedVersions) || !c.acceptedVersions.every(v => typeof v === "string") || !n(c.revision)) return null;
  if (![k.installs, k.events, k.eventsToday, k.newInstallsToday, l.eventsPerDay, l.newInstallsPerDay, l.eventsPerInstallPerDay, l.retentionDays].every(n)) return null;
  return {
    config: { enabled: c.enabled, acceptedVersions: c.acceptedVersions as string[], revision: c.revision as number, updatedAt: typeof c.updatedAt === "string" ? c.updatedAt : null },
    counts: k as unknown as MeasureCounts, limits: l as unknown as MeasureLimits,
  };
}

/** A config_set answer ({config, warning?}) to the new switch and list, keeping the counts already on screen. */
export function parseSetAnswer(data: unknown, previous: MeasureState): MeasureState | null {
  if (!isRec(data) || !isRec(data.config)) return null;
  return parseState({ config: data.config, counts: previous.counts, limits: previous.limits });
}

const cohort = (v: unknown): v is Cohort => isRec(v) && n(v.cohort) && n(v.count) && rateOrNull(v.rate);

export function parseSummary(data: unknown): MeasureSummary | null {
  if (!isRec(data) || !n(data.minSample) || !isRec(data.range) || !isRec(data.active) || !isRec(data.events) || !isRec(data.retention)
    || !Array.isArray(data.lessons) || !Array.isArray(data.programme) || !isRec(data.checkin) || !isRec(data.share) || !isRec(data.platforms) || !isRec(data.totals)) return null;
  const r = data.retention;
  if (!cohort(r.d1) || !cohort(r.d7) || !cohort(r.activation)) return null;
  if (!n(data.active.installs) || typeof data.active.perDay !== "number") return null;
  if (!data.lessons.every(l => isRec(l) && typeof l.source === "string" && n(l.started) && n(l.completed) && n(l.startedInstalls) && rateOrNull(l.rate))) return null;
  if (!data.programme.every(p => isRec(p) && n(p.day) && n(p.installs) && n(p.events))) return null;
  const c = data.checkin;
  if (!n(c.opens) || !n(c.saves) || !n(c.openInstalls) || !n(c.saveInstalls) || !rateOrNull(c.rate)) return null;
  if (!n(data.share.card) || !n(data.share.invite) || !n(data.totals.installs) || !n(data.totals.events)) return null;
  if (!EVENT_ORDER.every(e => n((data.events as Rec)[e])) || !PLATFORM_ORDER.every(p => n((data.platforms as Rec)[p]))) return null;
  return data as unknown as MeasureSummary;
}

/** Lesson rows in the board's order, a row of zeros for a way in nobody used. */
export function lessonRows(summary: MeasureSummary): LessonRow[] {
  return SOURCE_ORDER.map(source => {
    for (const row of summary.lessons) if (row.source === source) return row;
    return { source, started: 0, completed: 0, startedInstalls: 0, rate: null };
  });
}

/** Nothing counted in the chosen range. */
export const summaryEmpty = (s: MeasureSummary) => s.totals.events === 0 || EVENT_ORDER.every(e => (s.events[e] ?? 0) === 0);

/** Today's server cap, when it was reached (the counters are kept two days, so only today can be shown). */
export function capReached(state: MeasureState): "events" | "installs" | null {
  if (state.counts.eventsToday >= state.limits.eventsPerDay) return "events";
  if (state.counts.newInstallsToday >= state.limits.newInstallsPerDay) return "installs";
  return null;
}

/** One version per line (or separated by commas); the same rules as the server. */
export function parseVersions(text: string): { ok: true; versions: string[] } | { ok: false; error: string } {
  const parts = text.split(/[\n,]/).map(p => p.trim()).filter(p => p.length > 0);
  const bad = parts.filter(p => !VERSION.test(p));
  if (bad.length) return { ok: false, error: `Mã bản chữ không hợp lệ: ${bad.join(", ")}. Chỉ dùng chữ thường không dấu, số, dấu chấm và gạch nối (3 đến 61 ký tự).` };
  if (parts.some((p, i) => parts.indexOf(p) !== i)) return { ok: false, error: "Có mã bị lặp. Mỗi mã chỉ ghi một lần." };
  if (parts.length > MAX_VERSIONS) return { ok: false, error: `Tối đa ${MAX_VERSIONS} bản chữ.` };
  return { ok: true, versions: parts };
}

export type MeasureMessage = { tone: "error" | "info"; title: string; body: string };
export function measureMessage(code: string): MeasureMessage {
  switch (code) {
    case "owner_access_required": return { tone: "error", title: "Chỉ Owner xem số đo.", body: "Tài khoản này không có quyền." };
    case "measure_config_changed": return { tone: "error", title: "Cấu hình vừa đổi ở nơi khác.", body: "Đã tải lại. Xem lại rồi làm lại nếu vẫn cần." };
    case "invalid_measure_config": return { tone: "error", title: "Danh sách bản chữ không hợp lệ.", body: "Chưa đổi gì." };
    case "confirmation_required": return { tone: "error", title: "Chưa xác nhận đúng cụm chữ.", body: "Chưa xóa gì." };
    case "network": return { tone: "error", title: "Không kết nối được.", body: "Chưa đổi gì. Thử lại sau ít phút." };
    default: return { tone: "error", title: "Chưa làm được.", body: "Chưa đổi gì. Thử lại sau ít phút." };
  }
}

export const clockText = (at: Date) => at.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Ho_Chi_Minh" });
