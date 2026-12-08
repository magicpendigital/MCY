// Pure helpers for the Owner AI screen (S6, boards AI1-AI5). No React, no network: tested by tests/ai-owner-screen.test.mjs.
// Money is integer micro-USD end to end (no floats in the saved amounts); dates are shown in Vietnam time (UTC+7, no DST).

export type AiProviderId = "openrouter" | "anthropic" | "gemini";
export const AI_PROVIDER_IDS: readonly AiProviderId[] = ["openrouter", "anthropic", "gemini"];
export const PROVIDER_LABEL: Readonly<Record<AiProviderId, string>> = { openrouter: "OpenRouter", anthropic: "Anthropic", gemini: "Gemini" };
export const isProviderId = (value: unknown): value is AiProviderId => value === "openrouter" || value === "anthropic" || value === "gemini";

const MICRO = 1_000_000;
const DAY_MS = 24 * 60 * 60 * 1000;
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
/** Gemini's free-tier test ends 30 days after the Owner recorded it (fixed in code, Owner 4/12). */
export const FREE_TIER_TEST_DAYS = 30;
/** The "sắp hết hạn" reminder shows from 7 days left (AI3). */
export const EXPIRY_SOON_DAYS = 7;

/**
 * "1", "1,00", "0.25", "12,345678" -> micro-USD as a safe integer, or null. Comma or dot as the decimal mark, at most six
 * decimals, no thousands separators, no sign. String arithmetic only, so "0,29" is exactly 290000 (never 289999).
 */
export function parseUsdToMicro(text: string): number | null {
  const parsed = parseUsdInput(text);
  return "micro" in parsed ? parsed.micro : null;
}

/**
 * Like parseUsdToMicro, but says why a value was refused. "ambiguous": "1.000" or "25.500" (one to three digits, a dot and
 * exactly three digits, no comma) reads as a Vietnamese thousands group (1000) and as an English decimal (1), so it is never
 * guessed. A leading zero ("0.250") cannot be a thousands group and stays a decimal.
 */
export function parseUsdInput(text: string): { micro: number } | { error: "ambiguous" | "invalid" } {
  const value = text.trim();
  if (/^[1-9]\d{0,2}\.\d{3}$/.test(value)) return { error: "ambiguous" };
  const match = /^(\d{1,9})(?:[.,](\d{1,6}))?$/.exec(value);
  if (!match) return { error: "invalid" };
  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? "").padEnd(6, "0"));
  const micro = whole * MICRO + fraction;
  return Number.isSafeInteger(micro) ? { micro } : { error: "invalid" };
}

/** The message under a cap or price field for a refused amount. */
export function usdInputError(error: "ambiguous" | "invalid"): string {
  return error === "ambiguous"
    ? "Số có dấu chấm và đúng 3 chữ số sau đó dễ đọc nhầm (1.000 là một nghìn hay một?). Không dùng dấu ngăn hàng nghìn: một nghìn đô viết 1000, một đô viết 1 hoặc 1,00."
    : "Nhập số tiền dạng 1,00 (US$, tối đa 6 chữ số thập phân, không dùng dấu ngăn hàng nghìn).";
}

function groupThousands(digits: string): string {
  let out = "";
  for (let i = 0; i < digits.length; i += 1) {
    const fromEnd = digits.length - i;
    out += digits[i];
    if (fromEnd > 1 && (fromEnd - 1) % 3 === 0) out += ".";
  }
  return out;
}

/** Integer micro-USD -> "1,00" (Vietnamese decimal comma, at least `minDecimals`, at most `maxDecimals`, trailing zeros trimmed). */
export function microToAmount(micro: number, minDecimals = 2, maxDecimals = 6, group = true): string {
  if (!Number.isFinite(micro)) return "—";
  const negative = micro < 0;
  const abs = Math.round(Math.abs(micro));
  let whole = Math.floor(abs / MICRO);
  let fraction = abs % MICRO;
  if (maxDecimals < 6) {
    const step = 10 ** (6 - maxDecimals);
    fraction = Math.round(fraction / step) * step;
    if (fraction >= MICRO) { whole += 1; fraction -= MICRO; }
  }
  let digits = String(fraction).padStart(6, "0").slice(0, maxDecimals);
  while (digits.length > minDecimals && digits.endsWith("0")) digits = digits.slice(0, -1);
  return `${negative ? "-" : ""}${group ? groupThousands(String(whole)) : String(whole)}${digits ? `,${digits}` : ""}`;
}

/** "US$1,00". */
export function formatMicroUsd(micro: number | null | undefined, minDecimals = 2, maxDecimals = 6): string {
  if (typeof micro !== "number" || !Number.isFinite(micro)) return "—";
  return `US$${microToAmount(micro, minDecimals, maxDecimals)}`;
}

/** The value the cap and price inputs start with: "1500,00" (no currency sign, never grouped, so it parses back exactly). */
export const microToInput = (micro: number) => microToAmount(micro, 2, 6, false);

/** The price including the provider's fee. The server's row.fee_factor wins when it is sent; without it OpenRouter's
 * 5.5 % credit fee is assumed and other providers bill the listed price. Integer result. */
export function withProviderFee(micro: number, provider: AiProviderId, feeFactor?: number | null): number {
  const factor = validFeeFactor(feeFactor) ?? (provider === "openrouter" ? 1.055 : 1);
  return Math.round((micro * Math.round(factor * 10000)) / 10000);
}

const validFeeFactor = (value: number | null | undefined) =>
  typeof value === "number" && Number.isFinite(value) && value >= 1 && value <= 2 ? value : null;

/** "5,5%" for a fee factor of 1.055; null when there is no fee (factor 1) or the value is unusable. */
export function feePercentLabel(feeFactor: number | null | undefined): string | null {
  const factor = validFeeFactor(feeFactor);
  if (factor === null || factor === 1) return null;
  const percent = Math.round((factor - 1) * 1000) / 10;
  return `${String(percent).replace(".", ",")}%`;
}

/** A provider's listed USD-per-token string (OpenRouter) -> micro-USD per million tokens, for comparison only. */
export function listedPerTokenToMicroPerMtok(value: string | undefined): number | null {
  if (typeof value !== "string" || !/^(?:0|[1-9]\d{0,8})(?:\.\d{1,20})?(?:[eE]-?\d{1,3})?$/.test(value)) return null;
  const perToken = Number(value);
  if (!Number.isFinite(perToken)) return null;
  const micro = Math.round(perToken * 1e12);
  return Number.isSafeInteger(micro) ? micro : null;
}

/** How many times larger the bigger of two prices is ("gấp 10 lần"); null when either is 0 or missing. */
export function priceChangeFactor(oldMicro: number | null | undefined, newMicro: number | null | undefined): number | null {
  if (!oldMicro || !newMicro || oldMicro <= 0 || newMicro <= 0) return null;
  const factor = Math.max(oldMicro, newMicro) / Math.min(oldMicro, newMicro);
  return Math.round(factor * 10) / 10;
}

const pad2 = (n: number) => String(n).padStart(2, "0");
const parseIso = (iso: string | null | undefined): number | null => {
  if (typeof iso !== "string") return null;
  const time = Date.parse(iso);
  return Number.isFinite(time) ? time : null;
};
function vnParts(time: number) {
  const d = new Date(time + VN_OFFSET_MS);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), min: d.getUTCMinutes() };
}

/** UTC ISO -> "03/01/2027 10:16" in Vietnam time (AI1 banner); "—" when unreadable. */
export function formatVnDateTime(iso: string | null | undefined): string {
  const time = parseIso(iso);
  if (time === null) return "—";
  const p = vnParts(time);
  return `${pad2(p.d)}/${pad2(p.m)}/${p.y} ${pad2(p.h)}:${pad2(p.min)}`;
}

/** UTC ISO -> "3/12 09:14" (audit lines: "đổi lần cuối 3/12 09:14"). */
export function formatVnShort(iso: string | null | undefined): string {
  const time = parseIso(iso);
  if (time === null) return "—";
  const p = vnParts(time);
  return `${p.d}/${p.m} ${pad2(p.h)}:${pad2(p.min)}`;
}

/** Epoch ms -> "14:32" Vietnam time. */
export function formatVnClock(time: number): string {
  const p = vnParts(time);
  return `${pad2(p.h)}:${pad2(p.min)}`;
}

/** "2026-12-04" -> "4/12/2026" (calendar date, no time zone shift). */
export function formatCalendarDate(value: string | null | undefined): string {
  const match = typeof value === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  return match ? `${Number(match[3])}/${Number(match[2])}/${match[1]}` : "—";
}

/** Today's date in Vietnam time as "YYYY-MM-DD" (the default "Ngày bạn xem giá"). */
export function vnToday(now: number): string {
  const p = vnParts(now);
  return `${p.y}-${pad2(p.m)}-${pad2(p.d)}`;
}

/** Vietnam calendar date of `now` plus whole days, as "28/01/2027" (dialog 9: new end counted from the recording). */
export function vnDatePlusDays(now: number, days: number): string {
  const p = vnParts(now + days * DAY_MS);
  return `${pad2(p.d)}/${pad2(p.m)}/${p.y}`;
}

/** The earliest readable instant among the inputs, as ISO; null when none parses. The screen never shows a later end than one enforced. */
export function earlierIso(...values: Array<string | null | undefined>): string | null {
  let best: number | null = null;
  for (const value of values) {
    const time = parseIso(value);
    if (time !== null && (best === null || time < best)) best = time;
  }
  return best === null ? null : new Date(best).toISOString();
}

/** Whole days left, rounded down; negative or zero once passed. */
export function daysLeft(expiresIso: string | null | undefined, now: number): number | null {
  const time = parseIso(expiresIso);
  return time === null ? null : Math.floor((time - now) / DAY_MS);
}

/** "còn 30 ngày" / "còn dưới 1 ngày" / "đã hết hạn" (AI3: rounded down; under one day says so). */
export function daysLeftLabel(expiresIso: string | null | undefined, now: number): string {
  const time = parseIso(expiresIso);
  if (time === null) return "";
  if (time <= now) return "đã hết hạn";
  const days = Math.floor((time - now) / DAY_MS);
  return days < 1 ? "còn dưới 1 ngày" : `còn ${days} ngày`;
}

export type ExpiryState = "none" | "active" | "soon" | "expired";
/** none: no free-tier test for this key; expired: the server says so or the end has passed; soon: 7 days or fewer left. */
export function expiryState(expiresIso: string | null | undefined, expiredFlag: boolean, now: number): ExpiryState {
  const time = parseIso(expiresIso);
  if (expiredFlag) return "expired";
  if (time === null) return "none";
  if (time <= now) return "expired";
  return time - now <= EXPIRY_SOON_DAYS * DAY_MS ? "soon" : "active";
}

export type AckRow = {
  provider?: unknown; ack_kind?: unknown; text_version?: unknown; key_fingerprint?: unknown;
  acknowledged_at?: unknown; expires_at?: unknown; expired?: unknown;
};

/** The Gemini free-tier acknowledgement row for this key fingerprint, if any. */
export function freeTierRow(acks: readonly AckRow[], fingerprint: string | null): AckRow | null {
  if (!fingerprint) return null;
  return acks.find(row => row.provider === "gemini" && row.ack_kind === "free_tier_test" && row.key_fingerprint === fingerprint) ?? null;
}

/**
 * The end shown for Gemini's free-tier test: the earlier of the provider's freeTierExpiresAt (read_ai_budget), the row's
 * expires_at, and acknowledged_at + 30 days. Input is UTC ISO; format it with formatVnDateTime.
 */
export function freeTierExpiry(freeTierExpiresAt: string | null | undefined, row: AckRow | null): string | null {
  const acknowledgedAt = parseIso(typeof row?.acknowledged_at === "string" ? row.acknowledged_at : null);
  const edgeEnd = acknowledgedAt === null ? null : new Date(acknowledgedAt + FREE_TIER_TEST_DAYS * DAY_MS).toISOString();
  const rowEnd = typeof row?.expires_at === "string" ? row.expires_at : null;
  return earlierIso(freeTierExpiresAt, rowEnd, edgeEnd);
}

/** Move one entry by delta (-1 up, +1 down); the list is returned unchanged (same contents, new array) at the ends. */
export function moveItem<T>(list: readonly T[], index: number, delta: number): T[] {
  const next = list.slice();
  const target = index + delta;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length || delta === 0) return next;
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  return next;
}

export type ModelPair = { provider: AiProviderId; model_id: string };

/** The provider's models in priority order. */
export const modelsOf = (models: readonly ModelPair[], provider: AiProviderId) => models.filter(m => m.provider === provider);

/**
 * Move a model within its provider's group (position `index` in that group) by delta, keeping every other provider's
 * entries where they are in the flat list. Unchanged at the group's ends.
 */
export function moveModelWithinProvider(models: readonly ModelPair[], provider: AiProviderId, index: number, delta: number): ModelPair[] {
  const slots: number[] = [];
  models.forEach((m, i) => { if (m.provider === provider) slots.push(i); });
  const target = index + delta;
  const next = models.slice();
  if (index < 0 || index >= slots.length || target < 0 || target >= slots.length || delta === 0) return next;
  const a = slots[index];
  const b = slots[target];
  const swap = next[a];
  next[a] = next[b];
  next[b] = swap;
  return next;
}

/** "OpenRouter, vị trí 2 trên 3" (AI5: what the screen reader hears after a move). */
export const positionAnnouncement = (name: string, index: number, total: number) => `${name}, vị trí ${index + 1} trên ${total}`;

/** The saved provider order with any missing provider appended, so all three cards always show (and are sent on save). */
export function completeProviderOrder(saved: readonly unknown[] | null | undefined): AiProviderId[] {
  const order: AiProviderId[] = [];
  for (const id of saved ?? []) if (isProviderId(id) && !order.includes(id)) order.push(id);
  for (const id of AI_PROVIDER_IDS) if (!order.includes(id)) order.push(id);
  return order;
}

/** Priority models from read_ai_budget ({provider, model_id}), cleaned; unknown entries are dropped. */
export function parsePriorityModels(value: unknown): ModelPair[] {
  if (!Array.isArray(value)) return [];
  const out: ModelPair[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const { provider, model_id: modelId } = entry as { provider?: unknown; model_id?: unknown };
    if (isProviderId(provider) && typeof modelId === "string" && modelId) out.push({ provider, model_id: modelId });
  }
  return out;
}

/** The set_ai_priority body (exact keys the server checks). */
export function priorityPayload(expectedRevision: number, providers: readonly AiProviderId[], models: readonly ModelPair[]) {
  return {
    action: "set_ai_priority",
    expectedRevision,
    providers: providers.slice(),
    models: models.filter(m => providers.includes(m.provider)).map(m => ({ provider: m.provider, modelId: m.model_id })),
  };
}

export const samePriority = (a: { providers: readonly string[]; models: readonly ModelPair[] }, b: { providers: readonly string[]; models: readonly ModelPair[] }) =>
  a.providers.join(" ") === b.providers.join(" ")
  && a.models.map(m => `${m.provider} ${m.model_id}`).join("\n") === b.models.map(m => `${m.provider} ${m.model_id}`).join("\n");

export type LiveModel = { id: string; name: string; inputCostPerToken?: string; outputCostPerToken?: string };

/** Local filter of the loaded list (AI5): id or name contains every word of the query, at most `limit` matches. */
export function filterModels(models: readonly LiveModel[], query: string, limit = 30): { matches: LiveModel[]; total: number } {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const all = models.filter(m => {
    const hay = `${m.id} ${m.name}`.toLowerCase();
    return words.every(w => hay.includes(w));
  });
  return { matches: all.slice(0, limit), total: all.length };
}

/** Percent (0-100, rounded down) of the cap used by spent + held; null without a positive cap. */
export function capUsedPercent(spent: number, held: number, cap: number): number | null {
  if (!(cap > 0)) return null;
  return Math.min(100, Math.floor(((spent + held) * 100) / cap));
}

/** Meter widths (percent) for spent and held against the cap, never over 100 together. */
export function meterWidths(spent: number, held: number, cap: number): { spent: number; held: number } {
  if (!(cap > 0)) return { spent: 0, held: 0 };
  const s = Math.min(100, (spent * 100) / cap);
  const h = Math.min(100 - s, (held * 100) / cap);
  return { spent: Math.round(s * 10) / 10, held: Math.round(h * 10) / 10 };
}

/**
 * Vietnamese message for a control-plane refusal. `extra` carries the error body's provider/modelId when the server sent
 * them. Unknown results never claim success or failure: the Owner reloads to compare (no automatic resend anywhere).
 */
const PROVIDER_KEY_SECRET: Readonly<Record<AiProviderId, string>> = {
  openrouter: "khóa của OpenRouter, tên theo hướng dẫn Supabase", anthropic: "ANTHROPIC_API_KEY", gemini: "GEMINI_API_KEY",
};

/** The server's non-secret gate booleans (409 ai_staging_gate_closed, read_ai_budget). Anything else is ignored. */
export type AiGateStatus = { stagingUrl?: boolean; stagingFlag?: boolean; spendControlFlag?: boolean; providerKey?: boolean };

export function parseGateStatus(value: unknown): AiGateStatus | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const source = value as Record<string, unknown>;
  const gate: AiGateStatus = {};
  for (const key of ["stagingUrl", "stagingFlag", "spendControlFlag", "providerKey"] as const) {
    if (typeof source[key] === "boolean") gate[key] = source[key] as boolean;
  }
  return Object.keys(gate).length ? gate : null;
}

/** Which gate conditions are missing, in plain Vietnamese; empty when none is known to be missing. */
export function gateMissingParts(gate: AiGateStatus | null, provider?: unknown): string[] {
  if (!gate) return [];
  const parts: string[] = [];
  if (gate.stagingUrl === false) parts.push("máy chủ này không phải dự án staging (AI chỉ mở ở staging)");
  if (gate.stagingFlag === false) parts.push("bí mật MCY_AI_ENABLE_STAGING chưa đặt đúng chữ `true`");
  if (gate.spendControlFlag === false) parts.push("MCY_AI_SPEND_CONTROL_APPROVED chưa đặt đúng chữ `true`");
  if (gate.providerKey === false) {
    parts.push(isProviderId(provider)
      ? `chưa có khóa ${PROVIDER_LABEL[provider]} (bí mật: ${PROVIDER_KEY_SECRET[provider]})`
      : "chưa có khóa của nhà cung cấp này");
  }
  return parts;
}

function gateClosedMessage(gate: AiGateStatus | null, provider: unknown): string {
  const parts = gateMissingParts(gate, provider);
  if (!parts.length) return "Máy chủ chưa mở cổng AI staging cho cổng này, nên chưa bật được. Không có gì thay đổi.";
  const flagMissing = gate?.stagingFlag === false || gate?.spendControlFlag === false;
  const steps = flagMissing
    ? " Vào Supabase → Edge Functions → Secrets đặt đúng `true` (chữ thường, không dấu cách), rồi bấm Tải lại."
    : gate?.providerKey === false ? " Đặt khóa ở Supabase → Edge Functions → Secrets (màn này không nhận khóa), rồi bấm Tải lại." : "";
  return `Chưa bật được, không có gì thay đổi. Thiếu: ${parts.join("; ")}.${steps}`;
}

/**
 * Anthropic answers 400 to a key created for the whole organization when no workspace is named (docs: API keys > "Select a
 * workspace"). The fix is in Console or in one optional Edge secret; the value itself never reaches this screen.
 */
const ANTHROPIC_REQUEST_REJECTED = "Anthropic từ chối yêu cầu đọc danh sách model. Thường gặp nhất: khóa được tạo cho cả tổ chức (không gắn với một workspace), nên mỗi yêu cầu phải nói rõ workspace. Sửa một trong hai cách: (1) ở Anthropic Console tạo khóa mới thuộc một workspace rồi thay secret ANTHROPIC_API_KEY (dấu khóa đổi, cần xác nhận lại); hoặc (2) thêm secret ANTHROPIC_WORKSPACE_ID ở Supabase → Edge Functions → Secrets, giá trị là cột ID ở Console → Settings > Workspaces (bắt đầu bằng wrkspc_). Nếu đã đặt rồi, kiểm ID đúng workspace của khóa. Xong bấm Tải lại.";

// Classified Anthropic refusals (9/12): the server matches the documented error type and message prefix and sends only the
// closed reason, never the provider's text.
const ANTHROPIC_WORKSPACE_REQUIRED = "Anthropic báo khóa này thuộc cả tổ chức (không gắn với một workspace), nên mỗi yêu cầu phải nêu workspace. Sửa một trong hai cách: (1) thêm secret ANTHROPIC_WORKSPACE_ID ở Supabase → Edge Functions → Secrets, giá trị là cột ID ở Console → Settings > Workspaces (bắt đầu bằng wrkspc_); hoặc (2) ở Anthropic Console tạo khóa mới thuộc một workspace rồi thay secret ANTHROPIC_API_KEY (dấu khóa đổi, cần xác nhận lại). Nếu đã đặt ANTHROPIC_WORKSPACE_ID mà vẫn thấy lời này, bản Edge đang chạy chưa gửi workspace: báo kỹ thuật deploy lại. Xong bấm Tải lại.";
const ANTHROPIC_WORKSPACE_HEADER_INVALID = "Anthropic báo giá trị ANTHROPIC_WORKSPACE_ID không phải ID workspace hợp lệ. Chép lại đúng cột ID ở Console → Settings > Workspaces (bắt đầu bằng wrkspc_, không thêm dấu cách, dấu ngoặc hay tên workspace), đặt lại ở Supabase → Edge Functions → Secrets rồi bấm Tải lại. Nếu khóa đã thuộc một workspace, có thể xóa secret này.";
const ANTHROPIC_WORKSPACE_NOT_FOUND = "Anthropic không tìm thấy workspace trong ANTHROPIC_WORKSPACE_ID bằng khóa này: ID không đúng, hoặc khóa thuộc một workspace khác. Ở Console → Settings > Workspaces chép lại ID của đúng workspace đã tạo khóa và đặt lại ở Supabase → Edge Functions → Secrets; nếu khóa đã thuộc một workspace, xóa secret ANTHROPIC_WORKSPACE_ID là đủ. Xong bấm Tải lại.";
const ANTHROPIC_PERMISSION_DENIED = "Anthropic báo khóa không có quyền đọc danh sách model (permission_error). Ở Console kiểm khóa còn hoạt động và thuộc workspace bạn có quyền (Settings > Workspaces), hoặc tạo khóa mới trong workspace đó rồi thay secret ANTHROPIC_API_KEY (dấu khóa đổi, cần xác nhận lại). Xong bấm Tải lại.";

/** Error types a generic refusal may name (same closed list as the server); anything else is shown as "other". */
const PROVIDER_ERROR_TYPES = new Set([
  "invalid_request_error", "not_found_error", "permission_error", "authentication_error", "rate_limit_error", "api_error",
  "billing_error", "overloaded_error", "other",
]);

/** "HTTP 400 (invalid_request_error)" when the server sent a valid status (400-499); null for an older server or odd values. */
function rejectedCode(httpStatus: unknown, errorType: unknown): string | null {
  if (!Number.isInteger(httpStatus) || (httpStatus as number) < 400 || (httpStatus as number) > 499) return null;
  const type = typeof errorType === "string" && PROVIDER_ERROR_TYPES.has(errorType) ? errorType : "other";
  return `HTTP ${httpStatus as number} (${type})`;
}

function modelListMessage(reason: unknown, providerName: string, known: boolean, provider?: unknown, detail: { httpStatus?: unknown; providerErrorType?: unknown } = {}): string {
  const of = known ? ` của ${providerName}` : "";
  if (reason === "request_rejected") {
    const code = rejectedCode(detail.httpStatus, detail.providerErrorType);
    if (code) return `${known ? providerName : "Nhà cung cấp"} trả ${code}. Ghi lại mã này và báo kỹ thuật.`;
    // An older server sends no code: keep the earlier advice.
    if (provider === "anthropic") return ANTHROPIC_REQUEST_REJECTED;
  }
  switch (reason) {
    case "workspace_required":
      return ANTHROPIC_WORKSPACE_REQUIRED;
    case "workspace_header_invalid":
      return ANTHROPIC_WORKSPACE_HEADER_INVALID;
    case "workspace_not_found":
      return ANTHROPIC_WORKSPACE_NOT_FOUND;
    case "permission_denied":
      return provider === "anthropic" ? ANTHROPIC_PERMISSION_DENIED
        : `${known ? providerName : "Nhà cung cấp"} báo khóa không có quyền đọc danh sách model. Kiểm quyền của khóa ở trang nhà cung cấp rồi bấm Tải lại.`;
    case "key_rejected":
      return `${known ? providerName : "Nhà cung cấp"} từ chối khóa: kiểm tra khóa còn hiệu lực, là khóa API thường (không phải khóa Admin), dán không thừa dấu cách/xuống dòng. Sửa ở Supabase → Edge Functions → Secrets rồi bấm Tải lại.`;
    case "request_rejected":
      return `${known ? providerName : "Nhà cung cấp"} từ chối yêu cầu đọc danh sách model (khóa có thể thuộc workspace/dự án không được phép đọc danh sách). Kiểm quyền của khóa ở trang nhà cung cấp rồi bấm Tải lại.`;
    case "rate_limited":
      return `${known ? providerName : "Nhà cung cấp"} đang giới hạn số lần gọi. Đợi một lúc rồi bấm Tải lại.`;
    case "provider_error":
      return `${known ? providerName : "Nhà cung cấp"} đang lỗi phía họ. Thử lại sau ít phút.`;
    case "timeout":
      return `Danh sách model${of} trả lời quá chậm. Thử lại.`;
    case "network":
      return `Không kết nối được tới ${known ? providerName : "nhà cung cấp"} để đọc danh sách model. Thử lại.`;
    case "bad_response":
      return `Danh sách model${of} trả về không đúng dạng mong đợi. Thử lại; nếu lặp lại, báo kỹ thuật.`;
    case "no_usable_models":
      return "Khóa hợp lệ nhưng không có model nào đáp ứng yêu cầu của cổng (đầu ra có cấu trúc, tắt suy nghĩ, effort thấp).";
    case "key_missing":
      return `${known ? providerName : "Cổng này"} chưa có khóa nên chưa tải được danh sách. Khóa được đặt ở Supabase (bí mật Edge); màn này không nhận khóa.`;
    default:
      return `Không đọc được danh sách model${of} — thử lại.`;
  }
}

export function aiErrorMessage(code: string, extra: {
  provider?: unknown; modelId?: unknown; context?: "price"; reason?: unknown; gate?: unknown; httpStatus?: unknown; providerErrorType?: unknown;
} = {}): string {
  const providerName = isProviderId(extra.provider) ? PROVIDER_LABEL[extra.provider] : "nhà cung cấp";
  // The server maps its 22023 (value out of range, e.g. a viewing date after today in Vietnam) to request_rejected.
  if (extra.context === "price" && (code === "request_rejected" || code === "invalid_request")) {
    return "Máy chủ từ chối giá này. Kiểm lại giá (lớn hơn 0), link https và ngày xem giá (không sau hôm nay, giờ Việt Nam); không có gì được lưu.";
  }
  switch (code) {
    case "revision_conflict":
    case "configuration_conflict":
      return "Cấu hình đã đổi ở nơi khác (ví dụ một cửa sổ khác). Tải lại để xem bản mới rồi làm lại thay đổi của bạn.";
    case "model_not_listed":
    case "unsupported_model":
      return `${typeof extra.modelId === "string" ? `Model ${extra.modelId}` : "Model này"} không còn trong danh sách của ${providerName} — chọn model khác.`;
    case "ai_key_missing":
      return `${isProviderId(extra.provider) ? providerName : "Cổng này"} chưa có khóa nên chưa tải được danh sách. Khóa được đặt ở Supabase (bí mật Edge); màn này không nhận khóa.`;
    case "models_unavailable":
    case "model_catalog_unavailable":
      return modelListMessage(extra.reason, providerName, isProviderId(extra.provider), extra.provider, extra);
    case "ack_text_outdated":
      return "Bản chữ xác nhận vừa đổi ở máy chủ. Tải lại để đọc bản mới rồi xác nhận lại; xác nhận này chưa được ghi.";
    case "owner_access_required":
      return "Tài khoản này chưa được cấp quyền Owner.";
    case "ai_staging_gate_closed":
      return gateClosedMessage(parseGateStatus(extra.gate), extra.provider);
    case "request_rejected":
    case "invalid_request":
    case "invalid_configuration":
    case "configuration_rejected":
      return "Máy chủ từ chối giá trị này. Kiểm lại số đã nhập; không có gì được lưu.";
    case "stale":
      return "";
    default:
      return "Chưa rõ thao tác đã được lưu hay chưa. Bấm “Tải lại” để đối chiếu; màn không tự gửi lại.";
  }
}

/** Whether a code means the stored version moved (the screen then keeps the Owner's unsaved values and offers "Tải lại"). */
export const isConflictCode = (code: string) => code === "revision_conflict" || code === "configuration_conflict";
