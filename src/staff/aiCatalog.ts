// Board AI10 "Cho AI chọn" (layer 2, plan plans/active/2026-12-06-ai-ui-build.md slice U1): pure helpers, no React, so Node can
// test them directly. The server (read_ai_catalog / set_ai_catalog on owner-control-plane) checks everything again; nothing here
// decides anything for the Owner or enables AI.
import { CHUT_SEQUENCES, isLayer2Meta, type Layer2Meta } from "../../supabase/functions/_shared/layer2Catalog.ts";

export type CatalogKind = "video_lesson" | "chut_sequence";
export type CatalogRow = {
  kind: CatalogKind; item_id: string; content_version: string; seq: number | null; ai_eligible: boolean;
  meta: Layer2Meta | null; updated_at: string; effective: boolean;
};
export type CatalogEvent = { kind: CatalogKind; item_id: string; content_version: string; ai_eligible: boolean; meta: Layer2Meta | null; at: string };
export type ChutSequenceInfo = { id: string; version: string; durationSeconds: number };
export type CatalogRead = { rows: CatalogRow[]; truncated: boolean; events: CatalogEvent[]; chutSequences: ChutSequenceInfo[] };
/** A video lesson as list_content reports it (latest version's title; approved_seq = the newest approved version). */
export type LessonRow = { item_id: string; kind: string; title: string; seq: number; approved_seq: number | null; status?: string; review?: { decision?: string } };

/** Entries the Edge hands to the model at most (server: the catalog read stops at 50). The set RPC does not count, so the screen does. */
export const AI_CATALOG_MAX_ENTRIES = 50;
/** Owner-facing policy facts for the "i" card (migration 20261205111538 and layer2Catalog.ts). Read-only here. */
export const AI_CATALOG_LIMITS = { optionsPerTurn: 12, changesPerDay: 100, logLines: 50, listRows: 500, maxRegions: 20, minSeconds: 10, maxSeconds: 3600 } as const;

export const CHUT_NAMES: Readonly<Record<string, string>> = {
  "chut-neck-shoulders": "Chút · Cổ và vai",
  "chut-back": "Chút · Lưng",
  "chut-hips-legs": "Chút · Hông và chân",
  "chut-whole-body": "Chút · Toàn thân",
};
export const CHUT_ORDER = ["chut-neck-shoulders", "chut-back", "chut-hips-legs", "chut-whole-body"] as const;

export const KIND_LABEL: Readonly<Record<CatalogKind, string>> = { chut_sequence: "Chuỗi Chút", video_lesson: "Bài video" };
export const LOCALE_LABEL = { "vi-VN": "Tiếng Việt", "en-US": "English" } as const;
export const PACE_LABEL = { slow: "Nhịp chậm", steady: "Nhịp vừa" } as const;
export const GUIDANCE_LABEL = { more: "Hướng dẫn nhiều", less: "Hướng dẫn ít" } as const;
export const floorLabel = (floor: boolean) => floor ? "Có nằm sàn" : "Không nằm sàn";
export const ENERGY_LEVELS = ["Rất thấp", "Thấp", "Bình thường", "Khá ổn", "Tràn đầy"] as const;
export const INTENTS = ["Thả lỏng", "Bắt nhịp", "Tập trung"] as const;

/** Detail regions in the board's order. `hand` is valid on the server but not on the board, so it is shown only if already saved. */
export type DetailRegion = "neck" | "upper_back" | "lower_back" | "shoulder" | "upper_arm" | "elbow" | "forearm_wrist" | "glute" | "knee" | "foot" | "hand";
export const PICKER_REGIONS: readonly DetailRegion[] = ["neck", "upper_back", "lower_back", "shoulder", "upper_arm", "elbow", "forearm_wrist", "glute", "knee", "foot"];
export const REGION_LABEL: Readonly<Record<DetailRegion, string>> = {
  neck: "Cổ", upper_back: "Lưng trên", lower_back: "Lưng dưới", shoulder: "Vai", upper_arm: "Cánh tay", elbow: "Khuỷu tay",
  forearm_wrist: "Cổ tay", glute: "Hông", knee: "Đầu gối", foot: "Bàn chân", hand: "Bàn tay",
};
/** The code family shown beside each region in the dialog (board: wrist_*, hip_*; the server codes are forearm_wrist_*, glute_*). */
export const REGION_CODE_HINT: Readonly<Record<DetailRegion, string>> = {
  neck: "neck", upper_back: "upper_back", lower_back: "lower_back", shoulder: "shoulder_*", upper_arm: "upper_arm_*", elbow: "elbow_*",
  forearm_wrist: "wrist_*", glute: "hip_*", knee: "knee_*", foot: "foot_*", hand: "hand_*",
};
const UNPAIRED = new Set<DetailRegion>(["neck", "upper_back", "lower_back"]);
export const isPaired = (region: DetailRegion) => !UNPAIRED.has(region);
export type Side = "unspecified" | "left" | "right" | "both";
export const SIDE_LABEL: Readonly<Record<Side, string>> = { unspecified: "Không rõ bên", left: "Bên trái", right: "Bên phải", both: "Hai bên" };

/** Region picks -> server codes, in picker order (paired regions carry a side; "both" = left and right). */
export function regionCodesOf(picks: ReadonlyMap<DetailRegion, Side>): string[] {
  const out: string[] = [];
  for (const region of [...PICKER_REGIONS, "hand" as DetailRegion]) {
    const side = picks.get(region);
    if (!side) continue;
    if (!isPaired(region)) out.push(region);
    else if (side === "both") out.push(`${region}_left`, `${region}_right`);
    else out.push(`${region}_${side}`);
  }
  return out;
}

/** Server codes -> region picks (left + right become "both"; unknown codes are dropped). */
export function picksOf(codes: readonly string[]): Map<DetailRegion, Side> {
  const sides = new Map<DetailRegion, Set<string>>();
  for (const code of codes) {
    const decoded = decodeRegion(code);
    if (!decoded) continue;
    const set = sides.get(decoded.region) ?? new Set<string>();
    set.add(decoded.side);
    sides.set(decoded.region, set);
  }
  const out = new Map<DetailRegion, Side>();
  for (const [region, set] of sides) {
    if (!isPaired(region)) out.set(region, "unspecified");
    else if (set.has("left") && set.has("right")) out.set(region, "both");
    else if (set.has("left")) out.set(region, "left");
    else if (set.has("right")) out.set(region, "right");
    else out.set(region, "unspecified");
  }
  return out;
}

function decodeRegion(code: string): { region: DetailRegion; side: "left" | "right" | "unspecified" } | null {
  if (code === "neck" || code === "upper_back" || code === "lower_back") return { region: code, side: "unspecified" };
  const match = /^(shoulder|upper_arm|elbow|forearm_wrist|hand|knee|foot|glute)_(left|right|unspecified)$/.exec(code);
  return match ? { region: match[1] as DetailRegion, side: match[2] as "left" | "right" | "unspecified" } : null;
}

/** One chip per region: "Cổ", "Vai · không rõ bên", "Đầu gối · hai bên". */
export function regionChips(codes: readonly string[]): string[] {
  return [...picksOf(codes)].sort((a, b) => regionRank(a[0]) - regionRank(b[0])).map(([region, side]) =>
    !isPaired(region) ? REGION_LABEL[region] : `${REGION_LABEL[region]} · ${side === "unspecified" ? "không rõ bên" : side === "both" ? "hai bên" : side === "left" ? "bên trái" : "bên phải"}`);
}
const regionRank = (region: DetailRegion) => { const i = PICKER_REGIONS.indexOf(region); return i < 0 ? PICKER_REGIONS.length : i; };

/**
 * The learner's four areas (fixed mapping, same as src/courses/lessonFinder.ts areaForRegion): neck/shoulder -> Cổ và vai,
 * back -> Lưng, glute/knee/foot -> Hông và chân. No region, an arm region or regions in more than one area -> Toàn thân.
 */
export function learnerArea(codes: readonly string[]): string {
  const areas = new Set<string>();
  for (const region of picksOf(codes).keys()) {
    if (region === "neck" || region === "shoulder") areas.add("Cổ và vai");
    else if (region === "upper_back" || region === "lower_back") areas.add("Lưng");
    else if (region === "glute" || region === "knee" || region === "foot") areas.add("Hông và chân");
    else areas.add("Toàn thân");
  }
  return areas.size === 1 ? [...areas][0] : "Toàn thân";
}

/** Label chips for the list, in the board's order: language, pace, guidance, floor, energy, feel, regions. */
export function metaChips(meta: Layer2Meta): string[] {
  const regions = regionChips(meta.regionCodes);
  return [LOCALE_LABEL[meta.locale], PACE_LABEL[meta.pace], GUIDANCE_LABEL[meta.guidance], floorLabel(meta.floorContact),
    ...ENERGY_LEVELS.filter(e => meta.energy.includes(e)), ...INTENTS.filter(i => meta.intents.includes(i)),
    ...(regions.length ? regions : ["Toàn thân"])];
}

/** The log's "Nhãn đã lưu" line: "Nhịp chậm · Hướng dẫn ít · Không nằm sàn · Thấp, Bình thường · Thả lỏng · Cổ". */
export function metaLine(meta: Layer2Meta | null): string {
  if (!meta) return "—";
  const energy = ENERGY_LEVELS.filter(e => meta.energy.includes(e)).join(", ");
  const intents = INTENTS.filter(i => meta.intents.includes(i)).join(", ");
  const regions = [...picksOf(meta.regionCodes).keys()].sort((a, b) => regionRank(a) - regionRank(b)).map(r => REGION_LABEL[r]).join(", ");
  return [PACE_LABEL[meta.pace], GUIDANCE_LABEL[meta.guidance], floorLabel(meta.floorContact), energy, intents, regions || "Toàn thân"].filter(Boolean).join(" · ");
}

/** 117 -> "1:57"; 750 -> "12:30". */
export function formatSeconds(seconds: number | null | undefined): string {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) return "—";
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * A reviewed lesson's durationLabel -> seconds, in the server's format only (contentWorkspaceContract: "m:ss" / "mm:ss",
 * read here as ^[0-9]{1,2}:[0-5][0-9]$). null when it is missing or unreadable (duration_unknown). A readable length outside
 * 10 s – 60 min is returned as is so the dialog can say why it cannot be switched on (durationInRange).
 */
export function durationLabelSeconds(label: unknown): number | null {
  if (typeof label !== "string" || !/^[0-9]{1,2}:[0-5][0-9]$/.test(label)) return null;
  const [minutes, seconds] = label.split(":").map(Number);
  return minutes * 60 + seconds;
}
/** The length set_ai_catalog accepts (isLayer2Meta: 10 s – 3600 s, whole seconds). */
export const durationInRange = (seconds: number) => Number.isInteger(seconds) && seconds >= AI_CATALOG_LIMITS.minSeconds && seconds <= AI_CATALOG_LIMITS.maxSeconds;

export const shortVersion = (hash: string) => hash.length > 8 ? `${hash.slice(0, 4)}…${hash.slice(-4)}` : hash;

/** The label form's state; a new version starts from these defaults (old labels are never copied, board AI10 state 5). */
export type LabelDraft = {
  locale: Layer2Meta["locale"]; pace: Layer2Meta["pace"]; guidance: Layer2Meta["guidance"]; floorContact: boolean;
  energy: string[]; intents: string[]; regions: Map<DetailRegion, Side>;
};
export const blankDraft = (): LabelDraft => ({ locale: "vi-VN", pace: "slow", guidance: "more", floorContact: false, energy: [], intents: [], regions: new Map() });
export const draftFromMeta = (meta: Layer2Meta): LabelDraft => ({
  locale: meta.locale, pace: meta.pace, guidance: meta.guidance, floorContact: meta.floorContact,
  energy: [...meta.energy], intents: [...meta.intents], regions: picksOf(meta.regionCodes),
});
/** The exact meta set_ai_catalog accepts (isLayer2Meta), or null when the form cannot produce one. */
export function metaFromDraft(draft: LabelDraft, durationSeconds: number): Layer2Meta | null {
  const meta = {
    locale: draft.locale, durationSeconds, pace: draft.pace, guidance: draft.guidance, floorContact: draft.floorContact,
    energy: ENERGY_LEVELS.filter(e => draft.energy.includes(e)), intents: INTENTS.filter(i => draft.intents.includes(i)),
    regionCodes: regionCodesOf(draft.regions),
  };
  return isLayer2Meta(meta) ? meta as Layer2Meta : null;
}

// ---- the list ----

export type Tone = "ok" | "soon" | "wait" | "off";
export type Entry = {
  key: string; kind: CatalogKind; itemId: string; name: string; note: string;
  versionText: string; versionCode: string | null; seq: number | null; durationSeconds: number | null;
  meta: Layer2Meta | null; labelNote: string | null;
  status: string; tone: Tone; on: boolean;
  /** The switch can be used (an old Chút version cannot be addressed by set_ai_catalog: the server always writes the current one). */
  switchable: boolean; editable: boolean; dim: boolean; needsReenable: boolean;
  /** Counts toward the 50 when switched on. */
  live: boolean;
};

const isChutCurrent = (row: CatalogRow, chut: readonly ChutSequenceInfo[]) => chut.some(c => c.id === row.item_id && c.version === row.content_version);

/** "Đang bật N / tối đa 50 mục · M đang dùng": items switched on (one per item) and items the Edge would use now. */
export function catalogCounts(rows: readonly CatalogRow[], chut: readonly ChutSequenceInfo[]): { on: number; used: number } {
  const on = new Set<string>(), used = new Set<string>();
  for (const row of rows) {
    if (!row.ai_eligible) continue;
    if (row.kind === "chut_sequence" && !isChutCurrent(row, chut)) continue;
    on.add(`${row.kind}:${row.item_id}`);
    if (row.effective) used.add(`${row.kind}:${row.item_id}`);
  }
  return { on: on.size, used: used.size };
}

/** Whether switching this entry on would add an item beyond the 50 (an item already on elsewhere does not add one). */
export function wouldExceedLimit(rows: readonly CatalogRow[], chut: readonly ChutSequenceInfo[], entry: Pick<Entry, "kind" | "itemId">): boolean {
  const { on } = catalogCounts(rows, chut);
  const already = rows.some(r => r.ai_eligible && r.kind === entry.kind && r.item_id === entry.itemId && (r.kind !== "chut_sequence" || isChutCurrent(r, chut)));
  return !already && on >= AI_CATALOG_MAX_ENTRIES;
}

/**
 * The rows the board shows: the four Chút sequences first, then video lessons by title. An older version that is still switched
 * on gets its own dimmed row ("Thôi dùng"), so the Owner sees what the new version replaces. `shown` = the version learners see
 * (read_tracking); without it, a lesson that is on but not used reads "Bật, chưa dùng".
 */
export function buildEntries(read: CatalogRead, lessons: readonly LessonRow[], shown: ReadonlyMap<string, number | null> | null): Entry[] {
  const out: Entry[] = [];
  const chutInfo = new Map(read.chutSequences.map(c => [c.id, c]));
  for (const id of CHUT_ORDER) {
    const info = chutInfo.get(id) ?? (CHUT_SEQUENCES[id] ? { id, version: CHUT_SEQUENCES[id].version, durationSeconds: CHUT_SEQUENCES[id].seconds } : null);
    if (!info) continue;
    const name = CHUT_NAMES[id];
    const row = read.rows.find(r => r.kind === "chut_sequence" && r.item_id === id && r.content_version === info.version);
    const older = read.rows.filter(r => r.kind === "chut_sequence" && r.item_id === id && r.content_version !== info.version && r.ai_eligible);
    const on = Boolean(row?.ai_eligible);
    const reenable = !on && older.length > 0;
    out.push({
      key: `chut:${id}:${info.version}`, kind: "chut_sequence", itemId: id, name, note: reenable ? "Chuỗi vừa đổi clip" : "",
      versionText: reenable ? "mới" : "hiện tại", versionCode: shortVersion(info.version), seq: null, durationSeconds: info.durationSeconds,
      meta: on && row?.meta ? row.meta : null, labelNote: on ? null : reenable ? "Chưa có nhãn: bấm Sửa nhãn" : "Chưa có nhãn",
      status: on ? (row?.effective ? "Đang dùng" : "Bật, chưa dùng") : reenable ? "Cần bật lại: chuỗi đã đổi" : "Tắt",
      tone: on ? (row?.effective ? "ok" : "wait") : reenable ? "soon" : "off",
      on, switchable: true, editable: true, dim: false, needsReenable: reenable, live: true,
    });
    for (const old of older) {
      out.push({
        key: `chut:${id}:${old.content_version}`, kind: "chut_sequence", itemId: id, name, note: "phiên bản cũ",
        versionText: "cũ", versionCode: shortVersion(old.content_version), seq: null, durationSeconds: old.meta?.durationSeconds ?? null,
        meta: old.meta, labelNote: old.meta ? null : "Chưa có nhãn", status: "Thôi dùng", tone: "off", on: true,
        switchable: false, editable: false, dim: true, needsReenable: false, live: false,
      });
    }
  }
  const videos = lessons.filter(l => l.kind === "video_lesson").slice().sort((a, b) => a.title.localeCompare(b.title, "vi") || a.item_id.localeCompare(b.item_id));
  for (const lesson of videos) {
    const approved = lesson.approved_seq;
    const rowsOf = read.rows.filter(r => r.kind === "video_lesson" && r.item_id === lesson.item_id);
    if (!approved) {
      const waiting = lesson.status === "submitted" && (lesson.review?.decision ?? "pending") === "pending";
      out.push({
        key: `lesson:${lesson.item_id}:${lesson.seq}`, kind: "video_lesson", itemId: lesson.item_id, name: lesson.title, note: "",
        versionText: `bản ${lesson.seq} · ${waiting ? "chờ duyệt" : "chưa duyệt"}`, versionCode: null, seq: lesson.seq, durationSeconds: null,
        meta: null, labelNote: "Duyệt bài trước", status: "Chưa bật được", tone: "off", on: false,
        switchable: false, editable: false, dim: true, needsReenable: false, live: true,
      });
      continue;
    }
    const row = rowsOf.find(r => r.seq === approved);
    const older = rowsOf.filter(r => r.ai_eligible && r.seq !== approved);
    const on = Boolean(row?.ai_eligible);
    const reenable = !on && older.length > 0;
    const shownSeq = shown ? shown.get(lesson.item_id) ?? null : undefined;
    const hidden = shownSeq !== undefined && shownSeq !== approved;
    let status: string, tone: Tone;
    if (on && row?.effective) { status = "Đang dùng"; tone = "ok"; }
    else if (on) { status = hidden ? "Bật, chưa dùng: bài đang ẩn" : "Bật, chưa dùng"; tone = "wait"; }
    else if (reenable) { status = `Cần bật lại: có bản ${approved}`; tone = "soon"; }
    else { status = "Tắt"; tone = "off"; }
    const newestOld = older.slice().sort((a, b) => (b.seq ?? 0) - (a.seq ?? 0))[0];
    out.push({
      key: `lesson:${lesson.item_id}:${approved}`, kind: "video_lesson", itemId: lesson.item_id, name: lesson.title,
      note: hidden ? "đang ẩn với học viên" : reenable ? "bản mới" : "",
      versionText: `bản ${approved} · đã duyệt`, versionCode: null, seq: approved, durationSeconds: row?.meta?.durationSeconds ?? null,
      meta: on && row?.meta ? row.meta : null,
      labelNote: on ? null : reenable && newestOld?.seq ? `Nhãn của bản ${newestOld.seq}` : "Chưa có nhãn",
      status, tone, on, switchable: true, editable: true, dim: false, needsReenable: reenable, live: true,
    });
    for (const old of older.slice().sort((a, b) => (b.seq ?? 0) - (a.seq ?? 0))) {
      out.push({
        key: `lesson:${lesson.item_id}:${old.seq ?? old.content_version}`, kind: "video_lesson", itemId: lesson.item_id, name: lesson.title, note: "bản cũ",
        versionText: old.seq ? `bản ${old.seq} · thay bởi bản ${approved}` : "bản cũ", versionCode: old.seq ? null : shortVersion(old.content_version),
        seq: old.seq, durationSeconds: old.meta?.durationSeconds ?? null, meta: old.meta, labelNote: old.meta ? null : "Chưa có nhãn",
        status: (old.seq ?? 0) < approved ? `Thôi dùng: đã có bản ${approved}` : "Thôi dùng", tone: "off", on: true,
        // An old lesson version can still be switched off (the server addresses it by seq); its labels are not edited any more.
        switchable: old.seq !== null, editable: false, dim: true, needsReenable: false, live: false,
      });
    }
  }
  return out;
}

export type CatalogFilter = "all" | "chut" | "video" | "on" | "reenable";
export const FILTER_LABEL: Readonly<Record<CatalogFilter, string>> = { all: "Tất cả", chut: "Chuỗi Chút", video: "Bài video", on: "Đang bật", reenable: "Cần bật lại" };
export function matchesFilter(entry: Entry, filter: CatalogFilter): boolean {
  if (filter === "chut") return entry.kind === "chut_sequence";
  if (filter === "video") return entry.kind === "video_lesson";
  if (filter === "on") return entry.on;
  if (filter === "reenable") return entry.needsReenable;
  return true;
}

/** The warning above the list for the first lesson or sequence whose new version waits (board AI10 state 5). */
export function versionWarning(entries: readonly Entry[]): string | null {
  const entry = entries.find(e => e.needsReenable);
  if (!entry) return null;
  if (entry.kind === "chut_sequence") return `${entry.name} có phiên bản mới. Bản cũ đang bật thôi được AI chọn. Nhãn của bản cũ không tự chép sang: kiểm lại độ dài và nhãn rồi bật bản mới.`;
  const old = entries.find(e => e.dim && e.kind === "video_lesson" && e.itemId === entry.itemId && e.seq !== null);
  const oldText = old?.seq ? `Bản ${old.seq}` : "Bản cũ";
  const oldShort = old?.seq ? `bản ${old.seq}` : "bản cũ";
  return `${entry.name} có bản ${entry.seq} vừa được duyệt. ${oldText} đang bật sẽ thôi được AI chọn ngay khi bản ${entry.seq} hiện cho học viên. Nhãn của ${oldShort} không tự chép sang: kiểm lại độ dài và nhãn rồi bật bản ${entry.seq}.`;
}

// ---- messages (board AI10 state 6) ----

export type CatalogMessage = { code: string; title: string; body: string; tone: "error" | "info" };
/** What to tell the Owner after set_ai_catalog refused or failed; every failure keeps the old state (the list is read again). */
export function catalogMessage(code: string, durationSeconds?: number | null): CatalogMessage {
  switch (code) {
    case "content_not_approved": return { code, tone: "error", title: "Bài chưa được duyệt", body: "Chỉ bật được phiên bản đã duyệt ở “Duyệt nội dung”. Duyệt bài trước rồi quay lại." };
    case "duration_mismatch": return { code, tone: "error", title: "Độ dài không khớp", body: `Độ dài khai báo phải bằng độ dài thật của bài${durationSeconds ? ` (${formatSeconds(durationSeconds)})` : ""}. Trang tự điền độ dài nên lỗi này chỉ gặp khi bài vừa đổi: tải lại.` };
    case "duration_unknown": return { code, tone: "error", title: "Bài chưa có độ dài", body: "Bản duyệt của bài này không ghi độ dài nên chưa bật được. Sửa bài để có độ dài, rồi duyệt lại." };
    case "content_limit_reached": return { code, tone: "error", title: "Đã đổi 100 lần trong 24 giờ", body: "Thử lại sau. Các mục đang bật vẫn chạy như cũ." };
    case "unchanged": return { code, tone: "info", title: "Không có gì thay đổi", body: "Nhãn và công tắc giống hệt lần trước, nên không tính lượt đổi." };
    case "content_conflict": return { code, tone: "error", title: "Trang này đã cũ", body: "Có thay đổi từ một thẻ hoặc máy khác. Tải lại danh sách rồi làm lại; không ghi đè." };
    case "owner_access_required": return { code, tone: "error", title: "Chỉ Owner mở được trang này", body: "Giảng viên và tài khoản khác thấy câu này, không thấy danh sách, không thấy nút." };
    case "limit_50": return { code, tone: "error", title: "Đã đủ 50 mục", body: "Tắt một mục đang bật rồi mới bật được mục khác." };
    case "duration_read_error": return { code, tone: "error", title: "Chưa đọc được độ dài", body: "Chưa gửi gì. Đóng hộp này rồi mở lại để đọc lại độ dài của bài." };
    case "duration_out_of_range": return { code, tone: "error", title: "Độ dài ngoài khoảng cho phép", body: `AI chỉ chọn mục dài từ 10 giây đến 60 phút${durationSeconds ? `; bài này dài ${formatSeconds(durationSeconds)}` : ""}, nên chưa bật được.` };
    default:
      // No answer or an unclear one: the change may or may not have been saved, so never claim nothing changed.
      if (UNCERTAIN_CODES.has(code)) return { code, tone: "error", title: "Chưa chắc đã lưu", body: "Chưa chắc đã lưu. Xem công tắc bên dưới: danh sách đã được đọc lại." };
      return { code, tone: "error", title: "Chưa lưu được", body: "Công tắc quay về như cũ. Không có gì đổi cho học viên." };
  }
}
/** Codes after which the server's result is unknown: content_result_uncertain (503), no reply ("network") or a reply without a code. */
export const UNCERTAIN_CODES: ReadonlySet<string> = new Set(["content_result_uncertain", "network", ""]);
export const TRUNCATED_MESSAGE = { title: "Danh sách bị cắt ở 500 dòng", body: "Lọc “Đang bật” hoặc “Cần bật lại” để thấy mục cần xem." } as const;

/**
 * One set_ai_catalog at a time: a second tap while the first is in flight is refused ("busy") and never queued or resent.
 * The guard lives in a ref, so a re-render between the two taps does not reset it.
 */
export type PendingGuard = { busy: boolean };
export async function runOnce<R>(guard: PendingGuard, task: () => Promise<R>): Promise<R | "busy"> {
  if (guard.busy) return "busy";
  guard.busy = true;
  try { return await task(); } finally { guard.busy = false; }
}

/** The exact set_ai_catalog body: seq only for a lesson, meta only when switching on. */
export function setBody(entry: Pick<Entry, "kind" | "itemId" | "seq">, eligible: boolean, meta: Layer2Meta | null): Record<string, unknown> {
  const body: Record<string, unknown> = { action: "set_ai_catalog", kind: entry.kind, itemId: entry.itemId, eligible };
  if (entry.kind === "video_lesson") body.seq = entry.seq;
  if (eligible) body.meta = meta;
  return body;
}

/** read_ai_catalog's answer checked loosely (the server already checked it strictly); null = unreadable. */
export function parseCatalogRead(data: unknown): CatalogRead | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  if (!Array.isArray(d.rows) || !Array.isArray(d.events) || typeof d.truncated !== "boolean" || !Array.isArray(d.chutSequences)) return null;
  const meta = (v: unknown) => isLayer2Meta(v) ? v : null;
  const kind = (v: unknown): v is CatalogKind => v === "video_lesson" || v === "chut_sequence";
  const rows = d.rows.filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === "object" && kind((r as Record<string, unknown>).kind)).map(r => ({
    kind: r.kind as CatalogKind, item_id: String(r.item_id), content_version: String(r.content_version), seq: typeof r.seq === "number" ? r.seq : null,
    ai_eligible: r.ai_eligible === true, meta: meta(r.meta), updated_at: String(r.updated_at ?? ""), effective: r.effective === true,
  }));
  const events = d.events.filter((e): e is Record<string, unknown> => Boolean(e) && typeof e === "object" && kind((e as Record<string, unknown>).kind)).map(e => ({
    kind: e.kind as CatalogKind, item_id: String(e.item_id), content_version: String(e.content_version), ai_eligible: e.ai_eligible === true, meta: meta(e.meta), at: String(e.at ?? ""),
  }));
  const chutSequences = d.chutSequences.filter((c): c is Record<string, unknown> => Boolean(c) && typeof c === "object").map(c => ({
    id: String(c.id), version: String(c.version), durationSeconds: Number(c.durationSeconds),
  }));
  return { rows, truncated: d.truncated, events, chutSequences };
}
