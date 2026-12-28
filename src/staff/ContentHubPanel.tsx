import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { getAccountBoundSupabaseClient } from "../backend/supabase";
import { reviewChecks, type ReviewChecklist } from "../../supabase/functions/_shared/contentReviewContract";
import { validPayload, screenTextKeys } from "../../supabase/functions/_shared/contentWorkspaceContract";
import { msg, type MessageKey } from "../i18n";
import { LearnerPreviewCard } from "./LearnerPreviewCard";
import { useReadingImageUrls } from "./useReadingImages";
import { LessonLabelsSummary } from "./LessonLabelsSummary";
import { AreaPicker } from "./AreaPicker";
import { lessonAreas } from "../courses/lessonFinder";
import { BulkShareSection, LegacyLessonsPanel, OwnerShareSection, type ShareState } from "./ContentSharing";
import { BulkReviewPanel } from "./BulkReviewPanel";
import { ReviewLimitNotice, VisibilityLimitNotice } from "./ReviewLimitNotice";
import { BulkVisibilityPanel } from "./BulkVisibilityPanel";
import { OwnerDeleteReading, type DeleteFailure } from "./OwnerDeleteReading";
import type { VisTrack } from "./bulkVisibility";
import "./owner.css";

// Owner content hub (phase 2): every item in the versioned content store in one list, a "see it as a learner" view,
// the Owner's own typed review declaration, and authoring of MCY content. Nothing here publishes or enables anything:
// a decision only records the review; visibility switches arrive with the display configuration.
type Kind = "video_lesson" | "course_group" | "reading_unit" | "screen_text";
type Decision = "pending" | "approved" | "changes_requested" | "withdrawn";
type Row = {
  item_id: string; kind: Kind; author_kind: "teacher" | "mcy"; author_label: string | null; seq: number; content_hash: string; title: string;
  status: "draft" | "submitted"; origin: "authored" | "imported"; updated_at: string; versions: number; approved_seq: number | null;
  review: { decision: Decision; revision: number };
};
type Version = {
  item_id: string; kind: Kind; author_kind: "teacher" | "mcy"; author_label: string | null; seq: number; latest_seq: number; title: string; payload: Record<string, unknown>;
  status: "draft" | "submitted"; origin: "authored" | "imported";
  review: { decision: Decision; revision: number; qualification?: string | null; review_basis?: string | null; rights_basis?: string | null; checklist?: ReviewChecklist | null };
};
const kindLabel: Record<Kind, string> = { video_lesson: "Bài video", course_group: "Nhóm khóa", reading_unit: "Bài đọc", screen_text: "Văn bản màn hình" };
const decisionLabel: Record<Decision, string> = { pending: "Chờ duyệt", approved: "Đã duyệt", changes_requested: "Cần sửa", withdrawn: "Đã rút" };
const checkLabels: Record<typeof reviewChecks[number], string> = {
  contentAccuracy: "Đã kiểm nội dung chính xác",
  audienceScope: "Đối tượng và phạm vi rõ ràng",
  stopGuidance: "Có hướng dẫn dừng",
  accessibility: "Dễ tiếp cận (đọc, nghe, ngôn ngữ)",
  rightsConfirmed: "Bản quyền đã xác nhận",
  expertiseConfirmed: "Tôi có chuyên môn phù hợp với phạm vi đang duyệt",
  vietnameseAudioReady: "Âm thanh tiếng Việt (chỉ buổi tập)",
  actualDurationChecked: "Thời lượng thực đã đo (chỉ buổi tập)",
};
const exemptChecks = ["vietnameseAudioReady", "actualDurationChecked"];
const emptyChecks = () => Object.fromEntries(reviewChecks.map(k => [k, false])) as ReviewChecklist;
const editorChoice = "Lựa chọn của biên tập · MCY biên soạn";
const errorText: Record<string, string> = {
  content_conflict: "Nội dung vừa thay đổi ở nơi khác. Tải lại trước khi lưu tiếp.",
  content_limit_reached: "Đã đạt giới hạn thao tác trong 24 giờ. Thử lại sau.",
  content_publication_not_ready: "Máy chủ chưa dựng được bản công khai cho học viên.",
  content_access_required: "Tài khoản này chưa có quyền với nội dung này.",
  owner_access_required: "Chỉ Owner làm được thao tác này.",
  content_kind_not_allowed: "Loại nội dung này không được phép.",
  teacher_content_is_reviewed_not_edited: "Nội dung của giảng viên chỉ được duyệt, không sửa. Hãy yêu cầu tác giả sửa.",
  invalid_content: "Nội dung chưa hợp lệ. Hãy kiểm lại các trường.",
  invalid_review: "Phiếu duyệt chưa đủ thông tin hoặc tiêu chí.",
  review_checks_incomplete: "Cần chọn đủ các tiêu chí trước khi duyệt.",
  content_not_submitted: "Tác giả chưa gửi duyệt phiên bản này.",
  content_item_not_found: "Không tìm thấy nội dung.",
  invalid_expert_review: "Tên chuyên gia chưa hợp lệ: cần 2–80 ký tự, không có đường dẫn hay ký hiệu < >.",
  expert_review_not_applicable: "Công tắc này chỉ dành cho khóa có phần lợi ích và lưu ý.",
};
// Owner 30/11: per course version "expert reviewed" switch; the expert's name is read by the Owner only.
type ExpertRow = { seq: number; content_hash: string; reviewed: boolean; expert_name: string | null; updated_at: string };
// W2 (Owner 28/11, Q5): what still waits for the Owner. "Shown" comes from read_tracking; without it only the review queue is known.
type Track = VisTrack;
type StatusFilter = "all" | "attention" | "waiting" | "fix" | "approved" | "draft";
type Attention = "waiting" | "approved_not_shown" | "shown_not_on_app";
const statusFilterLabel: Record<StatusFilter, string> = { all: "Tất cả", attention: "Cần Owner xử lý", waiting: "Chờ duyệt", fix: "Cần tác giả sửa", approved: "Đã duyệt", draft: "Nháp chưa gửi" };
const attentionLabel: Record<Attention, string> = { waiting: "Chờ duyệt", approved_not_shown: "Đã duyệt nhưng chưa bật hiển thị", shown_not_on_app: "Đang bật nhưng chưa tới app" };
function attentionOf(r: Row, track: Map<string, Track> | null): Attention | null {
  if (r.status === "submitted" && r.review.decision === "pending") return "waiting";
  if (!track || (r.kind !== "video_lesson" && r.kind !== "course_group")) return null;
  const t = track.get(r.item_id);
  if (!t) return null;
  if (r.approved_seq && t.shown_seq !== r.approved_seq) return "approved_not_shown";
  if (t.shown_seq && !t.on_app) return "shown_not_on_app";
  return null;
}
function matchesStatus(r: Row, f: StatusFilter, track: Map<string, Track> | null) {
  if (f === "all") return true;
  if (f === "attention") return attentionOf(r, track) !== null;
  if (f === "draft") return r.status === "draft";
  return r.status === "submitted" && r.review.decision === (f === "waiting" ? "pending" : f === "fix" ? "changes_requested" : "approved");
}
const statusOf = (r: Pick<Row, "status" | "review">) => r.status === "draft" ? "Nháp chưa gửi" : decisionLabel[r.review.decision];

function byline(v: { author_kind: string; author_label: string | null }) {
  if (v.author_kind === "mcy") return editorChoice;
  return v.author_label ?? "Giảng viên (chưa có tên hiển thị: hồ sơ chưa kích hoạt)";
}
const deletedText = (title: string) => `Đã xóa hẳn “${title}”. Bài không còn trong danh sách của Owner và của giảng viên.`;
// Answers that certainly mean nothing was removed; any other failure is settled by reading the list again.
const deleteRefusals = ["content_was_shown", "content_conflict", "content_limit_reached", "owner_access_required", "content_access_required", "invalid_request", "invalid_content"];
// Only well-formed rows: a malformed answer must never break the counts or the "Cần Owner xử lý" section.
const wellFormedRows = (items: unknown[]) => (items as Row[]).filter(r => !!r && typeof r === "object" && typeof r.item_id === "string" && !!r.review && typeof r.review.decision === "string");
const asStrings = (v: unknown): string[] => Array.isArray(v) ? v.filter((s): s is string => typeof s === "string") : [];
// Screen text entries are kept as `key=text` lines in the draft; the form edits only the unlocked keys, one field each.
const entryMap = (s: string): Record<string, string> => { const out: Record<string, string> = {}; for (const line of s.split(/\r?\n/)) { const i = line.indexOf("="); if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim(); } return out; };
const entryLines = (m: Record<string, string>) => screenTextKeys.filter(k => (m[k] ?? "").trim() !== "").map(k => `${k}=${m[k].trim()}`).join("\n");
const lines = (s: string) => s.split(/\r?\n/).map(x => x.trim()).filter(Boolean);

type Draft = { id: string | null; seq: number; kind: Exclude<Kind, "reading_unit">; title: string; youtubeId: string; summary: string; duration: string; orientation: "portrait" | "landscape"; tags: string; areas: string[]; labels?: unknown;
  lessonIds: string[]; benefits: string; cautions: string; locale: "vi-VN" | "en-US"; entries: string };
const blankDraft = (kind: Draft["kind"] = "video_lesson"): Draft => ({ id: null, seq: 0, kind, title: "", youtubeId: "", summary: "", duration: "", orientation: "portrait", tags: "", areas: [], lessonIds: [], benefits: "", cautions: "", locale: "vi-VN", entries: "" });
function draftFrom(v: Version): Draft | null {
  if (v.kind === "reading_unit") return null;
  const p = v.payload, g = (p.guidance ?? {}) as Record<string, unknown>;
  const entries = (p.entries ?? {}) as Record<string, string>;
  return { id: v.item_id, seq: v.latest_seq, kind: v.kind, title: v.title, youtubeId: String(p.youtubeId ?? ""), summary: String(p.summary ?? ""), duration: String(p.durationLabel ?? ""),
    orientation: p.orientation === "landscape" ? "landscape" : "portrait", tags: asStrings(p.tags).join(", "), areas: Array.isArray(p.areas) ? asStrings(p.areas) : lessonAreas({ title: v.title }, "gentle"), labels: p.labels, lessonIds: asStrings(p.lessonIds), benefits: asStrings(g.benefits).join("\n"), cautions: asStrings(g.cautions).join("\n"),
    locale: p.locale === "en-US" ? "en-US" : "vi-VN", entries: Object.entries(entries).map(([k, t]) => `${k}=${t}`).join("\n") };
}
function payloadOf(d: Draft): Record<string, unknown> {
  if (d.kind === "video_lesson") {
    const tags = d.tags.split(",").map(t => t.trim()).filter(Boolean);
    return { youtubeId: d.youtubeId.trim(), summary: d.summary.trim(), durationLabel: d.duration.trim(), orientation: d.orientation, areas: d.areas, ...(tags.length ? { tags } : {}), ...(d.labels !== undefined ? { labels: d.labels } : {}) };
  }
  if (d.kind === "course_group") {
    const benefits = lines(d.benefits), cautions = lines(d.cautions);
    return { summary: d.summary.trim(), lessonIds: d.lessonIds, ...(benefits.length || cautions.length ? { guidance: { reviewed: false, benefits, cautions } } : {}) };
  }
  const entries: Record<string, string> = {};
  for (const line of lines(d.entries)) { const i = line.indexOf("="); if (i > 0) entries[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
  return { locale: d.locale, entries };
}

export default function ContentHubPanel({ userId }: { userId: string }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [kindFilter, setKindFilter] = useState<"all" | Kind>("all");
  const [authorFilter, setAuthorFilter] = useState<"all" | "teacher" | "mcy">("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [track, setTrack] = useState<Map<string, Track> | null>(null);
  const [version, setVersion] = useState<Version | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [qualification, setQualification] = useState("");
  const [basis, setBasis] = useState("");
  const [rights, setRights] = useState("");
  const [checks, setChecks] = useState<ReviewChecklist>(emptyChecks);
  const [decision, setDecision] = useState<"approved" | "changes_requested" | "withdrawn">("changes_requested");
  const [importConfirm, setImportConfirm] = useState(false);
  const [visibilityRows, setVisibilityRows] = useState<{ item_id: string; seq: number; effective: boolean }[]>([]);
  const [visConfirm, setVisConfirm] = useState(false);
  const [expertRows, setExpertRows] = useState<ExpertRow[] | null>(null);
  const [expertName, setExpertName] = useState("");
  const [expertAsk, setExpertAsk] = useState(false);
  const [authorNote, setAuthorNote] = useState("");
  const [notes, setNotes] = useState<{ seq: number; note: string; at: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setErrorState] = useState("");
  // The ref holds the newest message synchronously, so a batch can keep its reason across the list reload that clears it.
  const errorShown = useRef("");
  const setError = useCallback((m: string) => { errorShown.current = m; setErrorState(m); }, []);
  const [notice, setNotice] = useState("");
  const [share, setShare] = useState<ShareState | null>(null);
  // Owner 29/11: pick many MCY lessons / course groups and invite one teacher to comment on all of them.
  const [selectMode, setSelectMode] = useState(false);
  const [bulkReview, setBulkReview] = useState(false);
  const [bulkVis, setBulkVis] = useState(false);
  const [visLimitHit, setVisLimitHit] = useState(false);   // Owner 2/12: the 200 visibility changes per 24 hours get the same kind of notice
  const [limitHit, setLimitHit] = useState(false);   // Owner 30/11: the review limit gets its own prominent notice, not a one-line error
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [legacy, setLegacy] = useState<{ key: number; items: { item_id: string; seq: number; title: string; payload: Record<string, unknown> }[] } | null>(null);
  const pending = useRef(false);
  const generation = useRef(0);
  const account = useRef(userId); account.current = userId;
  const readingImages = useReadingImageUrls(userId, version?.kind === "reading_unit" ? version.item_id : null, version?.seq ?? 0, version?.payload);

  // One guarded call: a stale answer (another account, a newer request) is dropped; an unknown outcome of a write is never retried.
  const call = useCallback(async (body: Record<string, unknown>, write: boolean): Promise<Record<string, unknown> | null> => {
    const tick = ++generation.current, actor = userId;
    const valid = () => tick === generation.current && account.current === actor;
    let invoked = false;
    if (body.action === "review_content") setLimitHit(false);
    if (body.action === "set_visibility") setVisLimitHit(false);
    try {
      const client = await getAccountBoundSupabaseClient(actor);
      if (!valid()) return null;
      invoked = true;
      const { data, error: failure } = await client.functions.invoke("owner-control-plane", { body });
      if (!valid()) return null;
      if (failure) {
        let code = "";
        const response = (failure as { context?: unknown }).context;
        if (response instanceof Response) { try { code = (await response.clone().json()).error ?? ""; } catch { /* unknown */ } }
        if (!valid()) return null;
        if (code === "content_limit_reached" && body.action === "review_content") { setError(""); setLimitHit(true); return null; }
        if (code === "content_limit_reached" && body.action === "set_visibility") { setError(""); setVisLimitHit(true); return null; }
        if (errorText[code]) { setError(errorText[code]); if (code === "content_conflict") setUncertain(true); return null; }
        if (write) setUncertain(true);
        setError(write ? "Chưa xác định thao tác đã được lưu hay chưa. Tải lại để đối chiếu; không tự gửi lại." : "Chưa đọc được nội dung từ máy chủ. Thử tải lại.");
        return null;
      }
      return (data ?? {}) as Record<string, unknown>;
    } catch {
      if (valid()) { if (write && invoked) setUncertain(true); setError(write && invoked ? "Chưa xác định thao tác đã được lưu hay chưa. Tải lại để đối chiếu; không tự gửi lại." : "Chưa kết nối được máy chủ."); }
      return null;
    }
  }, [userId]);

  const run = useCallback(async (body: Record<string, unknown>, write: boolean) => {
    if (pending.current) return null;
    pending.current = true; setBusy(true); setError("");
    try { return await call(body, write); } finally { pending.current = false; setBusy(false); }
  }, [call]);

  // Silent read outside the pending lock and the generation counter: an older server without sharing simply shows no share section.
  const quietRead = useCallback(async (body: Record<string, unknown>): Promise<Record<string, unknown> | null> => {
    const actor = userId;
    try {
      const client = await getAccountBoundSupabaseClient(actor);
      const { data, error: failure } = await client.functions.invoke("owner-control-plane", { body });
      return failure || account.current !== actor || !data || typeof data !== "object" ? null : data as Record<string, unknown>;
    } catch { return null; }
  }, [userId]);
  const loadShare = useCallback(async (v: Version) => {
    setShare(null);
    if (v.author_kind !== "mcy" || (v.kind !== "video_lesson" && v.kind !== "course_group")) return;
    const data = await quietRead({ action: "share_read", itemId: v.item_id });
    if (data && data.shareable === true && Array.isArray(data.shares) && Array.isArray(data.eligible) && Array.isArray(data.notes)) setShare({ ...(data as unknown as ShareState), item_id: v.item_id });
  }, [quietRead]);
  const loadLegacy = useCallback(async () => {
    const data = await quietRead({ action: "legacy_lessons" });
    if (data && Array.isArray(data.items)) setLegacy(l => ({ key: (l?.key ?? 0) + 1, items: data.items as NonNullable<typeof legacy>["items"] }));
    else { setLegacy(null); setError("Máy chủ chưa có chức năng chuẩn hoá bài cũ."); }
  }, [quietRead]);

  const loadList = useCallback(async () => {
    const data = await run({ action: "list_content" }, false);
    if (!data || !Array.isArray(data.items)) return null;
    const list = wellFormedRows(data.items);
    setRows(list); setUncertain(false);
    const t = await quietRead({ action: "read_tracking" });
    setTrack(t && Array.isArray(t.items) ? new Map((t.items as unknown[]).filter((x): x is Track & { item_id: string } => !!x && typeof x === "object" && typeof (x as { item_id?: unknown }).item_id === "string" && typeof (x as Track).on_app === "boolean")
      .map(x => [x.item_id, { shown_seq: typeof x.shown_seq === "number" ? x.shown_seq : null, on_app: x.on_app,
        courses: (Array.isArray(x.courses) ? x.courses : []).filter(c => !!c && typeof c === "object" && typeof c.item_id === "string" && typeof c.shown === "boolean").map(c => ({ item_id: c.item_id, title: typeof c.title === "string" ? c.title : c.item_id, own: c.own === true, shown: c.shown })) }])) : null);
    return list;
  }, [run, quietRead]);
  useEffect(() => { void loadList(); return () => { generation.current++; pending.current = false; }; }, [userId, loadList]);

  const open = async (itemId: string, seq?: number, keepNotice = false) => {
    if (!keepNotice) setNotice("");
    setDraft(null); setLegacy(null);
    const data = await run({ action: "read_content", itemId, ...(seq ? { seq } : {}) }, false);
    if (data && data.version) setVersion(data.version as Version);
    if (data && data.version) void loadShare(data.version as Version);
    setVisConfirm(false); setAuthorNote(""); setNotes([]);
    if (data && data.version && (data.version as Version).author_kind === "teacher") {
      const n = await run({ action: "read_author_notes", itemId }, false);
      if (n && Array.isArray(n.notes)) setNotes(n.notes as typeof notes);
    }
    // The switch state lives in the display tables; an older backend without them simply shows no switch state.
    const display = await run({ action: "read_display" }, false);
    if (display && Array.isArray(display.visibility)) setVisibilityRows(display.visibility as typeof visibilityRows);
    // The "expert reviewed" switch exists only for a course version that has benefits and cautions; an older backend shows no switch.
    setExpertRows(null); setExpertName(""); setExpertAsk(false);
    const opened = data?.version as Version | undefined;
    if (opened && opened.kind === "course_group" && opened.payload.guidance && typeof opened.payload.guidance === "object") {
      const e = await quietRead({ action: "read_expert_review", itemId: opened.item_id });
      if (e && Array.isArray(e.rows)) { const list = e.rows as ExpertRow[]; setExpertRows(list); setExpertName(list.find(r => r.seq === opened.seq)?.expert_name ?? ""); }
    }
  };
  useEffect(() => {
    const r = version?.review;
    setQualification(r?.qualification ?? ""); setBasis(r?.review_basis ?? ""); setRights(r?.rights_basis ?? ""); setChecks(r?.checklist ?? emptyChecks()); setDecision("changes_requested");
  }, [version]);

  const shown = useMemo(() => (rows ?? []).filter(r => (kindFilter === "all" || r.kind === kindFilter) && (authorFilter === "all" || r.author_kind === authorFilter) && matchesStatus(r, statusFilter, track)), [rows, kindFilter, authorFilter, statusFilter, track]);
  // Only MCY-authored lessons and course groups can be shared; only what the current filters show counts as chosen.
  const pickable = useMemo(() => shown.filter(r => r.author_kind === "mcy" && (r.kind === "video_lesson" || r.kind === "course_group")), [shown]);
  const selectedItems = useMemo(() => pickable.filter(r => selected.has(r.item_id)).map(r => ({ item_id: r.item_id, title: r.title })), [pickable, selected]);
  useEffect(() => { setSelectMode(false); setSelected(new Set()); }, [userId]);
  const attention = useMemo(() => {
    const groups: Record<Attention, Row[]> = { waiting: [], approved_not_shown: [], shown_not_on_app: [] };
    for (const r of rows ?? []) { const a = attentionOf(r, track); if (a) groups[a].push(r); }
    return groups;
  }, [rows, track]);
  const stats = useMemo(() => {
    const all = rows ?? [];
    return {
      waiting: all.filter(r => r.status === "submitted" && r.review.decision === "pending").length,
      fix: all.filter(r => r.status === "submitted" && r.review.decision === "changes_requested").length,
      approved: all.filter(r => r.status === "submitted" && r.review.decision === "approved").length,
      drafts: all.filter(r => r.status === "draft").length,
    };
  }, [rows]);
  const titleOf = (id: string) => rows?.find(r => r.item_id === id)?.title ?? id;

  const doImport = async () => {
    setImportConfirm(false); setNotice("");
    const data = await run({ action: "import_catalog" }, true);
    if (data && typeof data.total === "number") { setNotice(`Đã nhập ${data.created} mục mới, ${data.unchanged} mục không đổi (tổng ${data.total}). Nhập chỉ ghi lại nội dung hiện có ở trạng thái chưa duyệt; không công bố gì.`); await loadList(); }
  };

  const saveReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!version || uncertain) return;
    // For a teacher's lesson that needs changes, the author is told why; the note is required.
    const forTeacher = version.author_kind === "teacher";
    if (forTeacher && decision === "changes_requested" && authorNote.trim().length < 1) { setError("Ghi chú gửi tác giả là bắt buộc khi yêu cầu sửa."); return; }
    const data = await run({ action: "review_content", itemId: version.item_id, seq: version.seq, expectedRevision: version.review.revision, decision, qualification, reviewBasis: basis, rightsBasis: rights, checklist: checks }, true);
    const receipt = data?.receipt as { revision?: number } | undefined;
    if (data && receipt && Number.isInteger(receipt.revision)) {
      if (forTeacher && authorNote.trim()) await run({ action: "save_author_note", itemId: version.item_id, seq: version.seq, note: authorNote.trim() }, true);
      setNotice("Đã ghi kết quả duyệt và lịch sử. Duyệt chưa làm nội dung hiện lên app: bước tiếp theo là bật công tắc hiển thị khi có cấu hình hiển thị.");
      await loadList(); await open(version.item_id, undefined, true);
    }
  };

  const saveDraft = async (andSubmit: boolean) => {
    if (!draft || uncertain) return;
    const payload = payloadOf(draft);
    if (!draft.title.trim() || !validPayload(draft.kind, payload)) { setError(errorText.invalid_content); return; }
    const saved = await run({ action: "save_content", itemId: draft.id, kind: draft.kind, title: draft.title.trim(), payload, expectedSeq: draft.seq }, true);
    const receipt = saved?.receipt as { item_id?: string; seq?: number } | undefined;
    if (!saved || !receipt || typeof receipt.item_id !== "string" || !Number.isInteger(receipt.seq)) return;
    let message = "Đã lưu phiên bản mới (nháp).";
    if (andSubmit) {
      const sent = await run({ action: "submit_content", itemId: receipt.item_id, expectedSeq: receipt.seq }, true);
      if (!sent?.receipt) { setDraft({ ...draft, id: receipt.item_id, seq: receipt.seq as number }); setNotice(message); await loadList(); return; }
      message = "Đã lưu và gửi duyệt. Nội dung vào hàng chờ của Owner.";
    }
    setDraft(null); setNotice(message); await loadList(); await open(receipt.item_id, undefined, true);
  };

  const setVisible = async (visible: boolean) => {
    if (!version || uncertain) return;
    setVisConfirm(false);
    const data = await run({ action: "set_visibility", itemId: version.item_id, seq: version.seq, visible }, true);
    if (data?.receipt) { setNotice(`${visible ? "Đã bật hiển thị cho phiên bản này và ghi nhật ký." : "Đã tắt hiển thị và ghi nhật ký."} ${data.snapshotSynced === true ? "Bản công khai cho học viên đã cập nhật; app thấy thay đổi ở lần mở sau." : data.snapshotSynced === false ? "Chưa cập nhật được bản công khai nên học viên chưa thấy thay đổi này." : "Máy chủ này chưa bật bản công khai; app học viên dùng nội dung đi kèm."}`); await open(version.item_id, version.seq, true); }
  };
  const setExpert = async (reviewed: boolean) => {
    if (!version || uncertain) return;
    const name = expertName.trim();
    const data = await run({ action: "set_expert_review", itemId: version.item_id, seq: version.seq, reviewed, ...(name ? { expertName: name } : {}) }, true);
    if (data?.receipt) {
      setNotice(`${reviewed ? "Đã bật \"chuyên gia đã thẩm định\" cho phiên bản này." : "Đã tắt \"chuyên gia đã thẩm định\" cho phiên bản này."} ${data.snapshotSynced === true ? "Bản công khai cho học viên đã cập nhật; app thấy thay đổi ở lần mở sau." : data.snapshotSynced === false ? "Chưa cập nhật được bản công khai nên học viên chưa thấy thay đổi này." : "Máy chủ này chưa bật bản công khai; app học viên dùng nội dung đi kèm."}`);
      await open(version.item_id, version.seq, true);
    }
  };
  // A delete whose answer was lost and whose list could not be read either; the "Tải lại" button finishes telling the story.
  const lostDelete = useRef<string | null>(null);
  const [reloads, setReloads] = useState(0);
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const [showDeleted, setShowDeleted] = useState(0);
  useEffect(() => { if (showDeleted) noticeRef.current?.scrollIntoView?.({ block: "nearest" }); }, [showDeleted]);
  const afterDelete = (itemId: string, title: string) => {
    lostDelete.current = null;
    setRows(list => list?.filter(r => r.item_id !== itemId) ?? list); setVersion(null); setNotice(deletedText(title)); setShowDeleted(n => n + 1);
  };
  const deleteUnshown = async (itemId: string, title: string): Promise<DeleteFailure | null> => {
    if (pending.current) return null;
    pending.current = true; setBusy(true); setError(""); setNotice("");
    const actor = userId, tick = ++generation.current;
    const stale = () => tick !== generation.current || account.current !== actor;
    try {
      let code = "";
      try {
        const client = await getAccountBoundSupabaseClient(actor);
        if (stale()) return null;
        const { data, error: failure } = await client.functions.invoke("owner-control-plane", { body: { action: "delete_unshown_content", itemId } });
        if (stale()) return null;
        if (!failure && data && typeof data === "object" && (data as { receipt?: unknown }).receipt) { afterDelete(itemId, title); return null; }
        const response = (failure as { context?: unknown } | null)?.context;
        if (response instanceof Response) code = (await response.clone().json()).error ?? "";
      } catch { /* the outcome is unknown */ }
      if (stale()) return null;
      if (deleteRefusals.includes(code)) {
        if (code === "content_was_shown") return { title: "Không xóa được", text: "Bài này đã từng hiện cho học viên. Bạn có thể tắt hiển thị." };
        if (code === "content_conflict") setUncertain(true);
        return { title: "Chưa xóa được", text: errorText[code] ?? "Bài vẫn còn." };
      }
      // Never send the delete again: the list says whether the lesson is still there.
      const data = await quietRead({ action: "list_content" });
      if (stale()) return null;
      if (!data || !Array.isArray(data.items)) { lostDelete.current = itemId; setUncertain(true); return { title: "Chưa rõ đã xóa hay chưa", text: "Tải lại danh sách để xem." }; }
      const list = wellFormedRows(data.items);
      setRows(list);
      if (!list.some(r => r.item_id === itemId)) { afterDelete(itemId, title); return null; }
      return { title: "Chưa xóa được", text: "Bài vẫn còn. Kiểm tra mạng rồi thử lại." };
    } finally { pending.current = false; setBusy(false); }
  };
  const reload = async () => {
    setUncertain(false); setError("");
    const list = await loadList();
    if (list) setReloads(n => n + 1);   // a fresh list settles any "not known" message
    if (!version) return;
    if (list && lostDelete.current === version.item_id && !list.some(r => r.item_id === version.item_id)) afterDelete(version.item_id, version.title);
    else await open(version.item_id);
  };
  const needsAll = reviewChecks.every(k => checks[k] || exemptChecks.includes(k) || decision !== "approved");
  const canReview = Boolean(version && version.status === "submitted" && version.seq === version.latest_seq);
  const set = (patch: Partial<Draft>) => setDraft(d => d ? { ...d, ...patch } : d);

  const workRef = useRef<HTMLDivElement>(null);
  const workKey = `${draft ? "draft" : ""}|${version?.item_id ?? ""}|${legacy ? "legacy" : ""}`;
  useEffect(() => { if ((draft || version || legacy) && workRef.current && typeof workRef.current.scrollIntoView === "function") workRef.current.scrollIntoView({ block: "nearest" }); }, [workKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return <section className="owner-panel owner-hub" aria-label="Nội dung của toàn ứng dụng">
    <div className="owner-panel-heading"><div><span className="owner-kicker">NỘI DUNG</span><h2>Nội dung của toàn ứng dụng</h2>
      <p>Mọi bài video, nhóm khóa, bài đọc và văn bản màn hình ở một chỗ. Mỗi lần lưu là một phiên bản bất biến. Duyệt chưa làm nội dung hiện lên app.</p></div>
      <div className="owner-hub-actions"><button type="button" disabled={busy} onClick={() => { setVersion(null); setDraft(null); setNotice(""); setError(""); void loadLegacy(); }}>Chuẩn hoá bài cũ</button>
        <button type="button" className="owner-primary" disabled={busy} onClick={() => { setVersion(null); setLegacy(null); setDraft(blankDraft()); setNotice(""); }}>Soạn nội dung MCY</button></div></div>
    {busy && <p role="status">Đang đối chiếu với máy chủ…</p>}
    {error && <p className="owner-error" role="alert">{error}</p>}
    {limitHit && <ReviewLimitNotice onClose={() => setLimitHit(false)} />}
    {visLimitHit && <VisibilityLimitNotice onClose={() => setVisLimitHit(false)} />}
    {notice && <p className="owner-success" role="status" ref={noticeRef}>{notice}</p>}
    {uncertain && <p className="owner-inline-warning" role="alert">Cần tải lại trước khi lưu tiếp. <button type="button" onClick={() => void reload()}>Tải lại</button></p>}

    {rows && <>
      <div className="owner-hub-stats" aria-label="Tổng quan">
        <div><b>{stats.waiting}</b><span>Chờ Owner duyệt</span></div><div><b>{stats.fix}</b><span>Cần tác giả sửa</span></div>
        <div><b>{stats.approved}</b><span>Đã duyệt</span></div><div><b>{stats.drafts}</b><span>Nháp chưa gửi</span></div>
      </div>
      <div className="owner-hub-filters">
        <label className="owner-field">Loại<select aria-label="Lọc theo loại" value={kindFilter} onChange={e => setKindFilter(e.target.value as typeof kindFilter)}><option value="all">Tất cả</option>{(Object.keys(kindLabel) as Kind[]).map(k => <option key={k} value={k}>{kindLabel[k]}</option>)}</select></label>
        <label className="owner-field">Tác giả<select aria-label="Lọc theo tác giả" value={authorFilter} onChange={e => setAuthorFilter(e.target.value as typeof authorFilter)}><option value="all">Tất cả</option><option value="teacher">Do giảng viên soạn</option><option value="mcy">MCY biên soạn</option></select></label>
        <label className="owner-field">Trạng thái<select aria-label="Lọc theo trạng thái" value={statusFilter} onChange={e => setStatusFilter(e.target.value as StatusFilter)}>{(Object.keys(statusFilterLabel) as StatusFilter[]).map(k => <option key={k} value={k}>{statusFilterLabel[k]}</option>)}</select></label>
      </div>
      {rows.length > 0 && <section className="owner-attention" aria-label="Cần Owner xử lý">
        <h3>Cần Owner xử lý</h3>
        {!track && <p className="owner-attention-note">Máy chủ này chưa cho biết bài nào đang hiển thị, nên chỉ đếm bài chờ duyệt.</p>}
        {(Object.keys(attentionLabel) as Attention[]).filter(a => a === "waiting" || track).map(a => <div key={a} className="owner-attention-group">
          <p><b>{attention[a].length}</b> {attentionLabel[a]}</p>
          {attention[a].length > 0 && <ul aria-label={attentionLabel[a]}>{attention[a].slice(0, 5).map(r => <li key={r.item_id}><button type="button" disabled={busy} onClick={() => void open(r.item_id)}>{r.title}</button></li>)}
            {attention[a].length > 5 && <li><button type="button" onClick={() => setStatusFilter("attention")}>Xem tất cả {attention[a].length}</button></li>}</ul>}
        </div>)}
      </section>}
      {rows.length === 0 && <div className="owner-hub-empty"><p><strong>Chưa có nội dung trong kho.</strong> Nhập nội dung hiện có của app (14 bài đọc, 38 video, 3 nhóm khóa) để rà soát một chỗ. Nhập không duyệt và không công bố gì.</p>
        {!importConfirm ? <button type="button" className="owner-primary" disabled={busy} onClick={() => setImportConfirm(true)}>Nhập nội dung hiện có</button>
          : <div role="alertdialog" aria-label="Xác nhận nhập nội dung"><p><strong>Ghi 55 mục vào kho ở trạng thái đã gửi, chưa duyệt?</strong> Bài đọc giữ nguyên các lần duyệt đã có. Video và nhóm khóa cần bạn duyệt sau.</p>
            <button type="button" className="owner-primary" disabled={busy} onClick={() => void doImport()}>Xác nhận nhập</button> <button type="button" onClick={() => setImportConfirm(false)}>Hủy</button></div>}</div>}
    </>}

    {/* W1 (Owner 28/11): the open item sits beside the list on wide screens and above it on narrow ones, never below the list. */}
    <div className={`owner-split${draft || version || legacy ? " is-open" : ""}${legacy && !draft && !version ? " is-long" : ""}`}><div className="owner-split-list">
      {rows && rows.length > 0 && <div className="owner-hub-select-bar">
        <button type="button" aria-pressed={selectMode} disabled={busy} onClick={() => { setSelectMode(m => !m); setSelected(new Set()); setBulkReview(false); setBulkVis(false); }}>{selectMode ? "Thoát chọn nhiều" : "Chọn nhiều bài"}</button>
        <button type="button" aria-pressed={bulkReview} disabled={busy} onClick={() => { setBulkReview(m => !m); setSelectMode(false); setSelected(new Set()); setBulkVis(false); }}>{bulkReview ? "Thoát duyệt hàng loạt" : "Duyệt hàng loạt"}</button>
        <button type="button" aria-pressed={bulkVis} disabled={busy} onClick={() => { setBulkVis(m => !m); setSelectMode(false); setSelected(new Set()); setBulkReview(false); }}>{bulkVis ? "Thoát bật hiển thị hàng loạt" : "Bật hiển thị hàng loạt"}</button>
        {selectMode && <label className="owner-hub-legacy-all"><input type="checkbox" disabled={busy || pickable.length === 0} checked={pickable.length > 0 && selectedItems.length === pickable.length} onChange={e => setSelected(e.target.checked ? new Set(pickable.map(r => r.item_id)) : new Set())} /> Chọn tất cả đang lọc ({selectedItems.length}/{pickable.length})</label>}
      </div>}
      {bulkReview && rows && <BulkReviewPanel rows={rows} labels={checkLabels} run={run} disabled={busy || uncertain} onOpen={id => void open(id)}
        onDone={async () => { const kept = errorShown.current; await loadList(); if (kept) setError(kept); }} />}
      {bulkVis && rows && <BulkVisibilityPanel rows={rows} track={track} run={run} lastError={() => errorShown.current} disabled={busy || uncertain} onOpen={id => void open(id)}
        onDone={async () => { const kept = errorShown.current; await loadList(); if (kept) setError(kept); }} />}
      {selectMode && rows && <>
        {pickable.length === 0 && <p className="owner-hub-note">Không có bài video hoặc nhóm khóa MCY nào trong bộ lọc hiện tại để mời góp ý.</p>}
        <BulkShareSection items={selectedItems} run={run} read={quietRead} disabled={busy || uncertain} onDone={(_message, stopped) => { if (!stopped) setSelected(new Set()); }} />
      </>}
      {rows && shown.length > 0 && <ul className="owner-hub-list" aria-label="Danh sách nội dung">{shown.map(r => <li key={r.item_id} className={selectMode && pickable.includes(r) ? "has-pick" : undefined}>
        {selectMode && pickable.includes(r) && <input type="checkbox" aria-label={`Chọn ${r.title}`} disabled={busy} checked={selected.has(r.item_id)} onChange={e => setSelected(s => { const n = new Set(s); if (e.target.checked) n.add(r.item_id); else n.delete(r.item_id); return n; })} />}
        <button type="button" aria-pressed={version?.item_id === r.item_id} disabled={busy} onClick={() => void open(r.item_id)}>
          <strong>{r.title}</strong>
          <span>{kindLabel[r.kind]} · {r.author_kind === "mcy" ? "MCY biên soạn" : (r.author_label ?? "Giảng viên")} · {statusOf(r)}{r.approved_seq && r.approved_seq !== r.seq ? ` · bản ${r.approved_seq} đã duyệt` : ""} · phiên bản {r.seq}</span>
        </button></li>)}</ul>}
      {rows && rows.length > 0 && shown.length === 0 && <p>Không có nội dung khớp bộ lọc.</p>}
    </div><div className="owner-split-work" ref={workRef}>
    {draft && <form className="owner-hub-compose" aria-label="Soạn nội dung MCY" onSubmit={e => { e.preventDefault(); void saveDraft(false); }}>
      <fieldset disabled={busy || uncertain}><legend>{draft.id ? "Sửa nội dung MCY (tạo phiên bản mới)" : "Soạn nội dung MCY"}</legend>
        <label className="owner-field">Loại<select aria-label="Loại nội dung" value={draft.kind} disabled={Boolean(draft.id)} onChange={e => setDraft({ ...blankDraft(e.target.value as Draft["kind"]), title: draft.title })}>
          <option value="video_lesson">Bài video</option><option value="course_group">Nhóm khóa</option><option value="screen_text">Văn bản màn hình</option></select></label>
        <label className="owner-field">Tiêu đề<input required maxLength={200} value={draft.title} onChange={e => set({ title: e.target.value })} /></label>
        {draft.kind === "video_lesson" && <>
          <label className="owner-field">Mã video YouTube (11 ký tự)<input required value={draft.youtubeId} onChange={e => set({ youtubeId: e.target.value })} /></label>
          <label className="owner-field">Mô tả<textarea required maxLength={1000} value={draft.summary} onChange={e => set({ summary: e.target.value })} /></label>
          <label className="owner-field">Thời lượng (m:ss)<input required value={draft.duration} placeholder="0:43" onChange={e => set({ duration: e.target.value })} /></label>
          <label className="owner-field">Khung hình<select value={draft.orientation} onChange={e => set({ orientation: e.target.value as Draft["orientation"] })}><option value="portrait">Dọc</option><option value="landscape">Ngang</option></select></label>
          <label className="owner-field">Thẻ (cách nhau bằng dấu phẩy)<input value={draft.tags} onChange={e => set({ tags: e.target.value })} /></label>
          <AreaPicker value={draft.areas} onChange={areas => set({ areas })} /></>}
        {draft.kind === "course_group" && <>
          <label className="owner-field">Mô tả nhóm<textarea required maxLength={1000} value={draft.summary} onChange={e => set({ summary: e.target.value })} /></label>
          <fieldset className="owner-hub-lessons"><legend>Bài video trong nhóm</legend>{(rows ?? []).filter(r => r.kind === "video_lesson").map(r => <label key={r.item_id}>
            <input type="checkbox" checked={draft.lessonIds.includes(r.item_id)} onChange={e => set({ lessonIds: e.target.checked ? [...draft.lessonIds, r.item_id] : draft.lessonIds.filter(id => id !== r.item_id) })} /> {r.title}</label>)}</fieldset>
          <label className="owner-field">Lợi ích (mỗi dòng một ý, bản nháp chờ chuyên gia duyệt)<textarea value={draft.benefits} onChange={e => set({ benefits: e.target.value })} /></label>
          <label className="owner-field">Lưu ý an toàn (mỗi dòng một ý)<textarea value={draft.cautions} onChange={e => set({ cautions: e.target.value })} /></label></>}
        {draft.kind === "screen_text" && <>
          <label className="owner-field">Ngôn ngữ<select value={draft.locale} onChange={e => set({ locale: e.target.value as Draft["locale"] })}><option value="vi-VN">Tiếng Việt</option><option value="en-US">English</option></select></label>
          <fieldset className="owner-field owner-screen-keys"><legend>Chữ được phép thay (để trống thì app giữ chữ hiện có)</legend>
            {screenTextKeys.map(key => <label key={key}><span>{key}</span><small>Hiện tại: {msg(draft.locale, key as MessageKey)}</small>
              <input aria-label={`Chữ thay cho ${key}`} maxLength={500} value={entryMap(draft.entries)[key] ?? ""} onChange={e => set({ entries: entryLines({ ...entryMap(draft.entries), [key]: e.target.value }) })} /></label>)}
            <small>Mọi chữ khác (đồng ý, quyền riêng tư, an toàn, thương hiệu, check-in…) đã chốt trong app và không đổi được ở đây. Chữ mới hiện cho học viên khi được duyệt và bật hiển thị.</small></fieldset></>}
        <div className="owner-form-footer"><span>Mỗi lần lưu tạo một phiên bản mới; phiên bản cũ giữ nguyên.</span>
          <button type="submit" className="owner-primary">Lưu nháp</button> <button type="button" className="owner-primary" onClick={() => void saveDraft(true)}>Lưu và gửi duyệt</button> <button type="button" onClick={() => setDraft(null)}>Đóng</button></div>
      </fieldset></form>}

    {version && !draft && <article className="owner-hub-detail" aria-label={`Đánh giá · ${version.title}`}>
      <div className="owner-hub-detail-head"><div><span className="owner-kicker">{kindLabel[version.kind].toUpperCase()}</span><h3>{version.title}</h3>
        <p>{byline(version)} · phiên bản {version.seq}/{version.latest_seq} · {version.status === "draft" ? "Nháp chưa gửi" : decisionLabel[version.review.decision]}{version.origin === "imported" ? " · nhập từ nội dung hiện có" : ""}</p></div>
        {version.latest_seq > 1 && <label className="owner-field">Lịch sử<select aria-label="Phiên bản" value={version.seq} disabled={busy} onChange={e => void open(version.item_id, Number(e.target.value))}>{Array.from({ length: version.latest_seq }, (_, i) => i + 1).map(n => <option key={n} value={n}>Phiên bản {n}{n === version.latest_seq ? " (mới nhất)" : ""}</option>)}</select></label>}
        {version.author_kind === "mcy" && version.kind !== "reading_unit" && version.seq === version.latest_seq && <button type="button" disabled={busy} onClick={() => setDraft(draftFrom(version))}>Sửa (phiên bản mới)</button>}
      </div>
      {version.author_kind === "teacher" && <p className="owner-hub-note">Nội dung của giảng viên: Owner chỉ duyệt hoặc yêu cầu sửa, không sửa trực tiếp.</p>}
      {version.author_kind === "teacher" && version.kind === "video_lesson" && <LessonLabelsSummary payload={version.payload} audience="owner" />}

      <section className="owner-hub-learner" aria-label="Xem như học viên thấy"><h4>Xem như học viên thấy</h4>
        <LearnerPreviewCard version={version} byline={byline(version)} lesson={titleOf} readingImages={readingImages.urls} onReloadImages={readingImages.reload}
          guidanceNote={expertRows?.find(r => r.seq === version.seq)?.reviewed ? "Học viên thấy nhãn \"Chuyên gia đã thẩm định\" ở phần lợi ích và lưu ý." : "Học viên thấy phần lợi ích và lưu ý không có nhãn chuyên gia."} />
      </section>

      {version.author_kind === "teacher" && notes.length > 0 && <section aria-label="Ghi chú đã gửi tác giả"><h4>Ghi chú đã gửi tác giả</h4><ul>{notes.map((n, i) => <li key={i}>Phiên bản {n.seq}: {n.note}</li>)}</ul></section>}
      <section className="owner-hub-visibility" aria-label="Hiển thị cho học viên"><h4>Hiển thị cho học viên</h4>
        {(() => {
          const row = visibilityRows.find(r => r.item_id === version.item_id && r.seq === version.seq);
          const canShow = version.status === "submitted" && version.review.decision === "approved" && version.seq === version.latest_seq;
          return <>
            <p>{row?.effective ? "Đang bật hiển thị cho phiên bản này." : row ? "Đã bật nhưng chưa có hiệu lực vì có lần duyệt mới hơn. Bật lại để áp dụng." : canShow ? "Phiên bản này đã duyệt và đang tắt." : "Cần duyệt phiên bản mới nhất trước khi bật hiển thị."}</p>
            {row && <button type="button" disabled={busy || uncertain} onClick={() => void setVisible(false)}>Tắt hiển thị</button>}
            {(canShow && (!row || !row.effective)) && (!visConfirm ? <button type="button" className="owner-primary" disabled={busy || uncertain} onClick={() => setVisConfirm(true)}>{row ? "Bật lại hiển thị" : "Bật hiển thị"}</button>
              : <span role="alertdialog" aria-label="Xác nhận bật hiển thị"><strong>Bật hiển thị phiên bản {version.seq}?</strong> <button type="button" className="owner-primary" disabled={busy} onClick={() => void setVisible(true)}>Xác nhận bật</button> <button type="button" onClick={() => setVisConfirm(false)}>Hủy</button></span>)}
            <p className="owner-hub-note">Công tắc chỉ có hiệu lực khi bật sau lần duyệt gần nhất. Mỗi nội dung chỉ có một phiên bản đang bật. App học viên đọc bản công khai mới nhất của kho nội dung; khi chưa có bản công khai, app dùng nội dung đi kèm.</p></>;
        })()}
      </section>

      {version.kind === "course_group" && expertRows && (() => {
        const cur = expertRows.find(r => r.seq === version.seq);
        const on = cur?.reviewed === true;
        const nameOk = expertName.trim().length >= 2 && expertName.trim().length <= 80;
        return <section className="owner-hub-expert" aria-label="Chuyên gia đã thẩm định"><h4>Chuyên gia đã thẩm định</h4>
          <p>{on ? `Đang bật cho phiên bản ${version.seq}: học viên thấy nhãn "Chuyên gia đã thẩm định" ở phần lợi ích và lưu ý.` : `Đang tắt cho phiên bản ${version.seq}: học viên vẫn thấy khóa khi đã bật hiển thị, nhưng không có nhãn và không có ghi chú về chuyên gia.`}</p>
          <button type="button" role="switch" aria-checked={on} aria-label="Chuyên gia đã thẩm định phần lợi ích và lưu ý" disabled={busy || uncertain}
            onClick={() => { if (on) void setExpert(false); else setExpertAsk(true); }}>{on ? "Bật · bấm để tắt" : "Tắt · bấm để bật"}</button>
          {(expertAsk || on) && <>
            <label className="owner-field">Tên chuyên gia đã thẩm định (chỉ Owner thấy)<input aria-label="Tên chuyên gia đã thẩm định" maxLength={80} value={expertName} onChange={e => setExpertName(e.target.value)} /></label>
            <p className="owner-hub-note">Tên này chỉ lưu để kiểm lại, học viên không thấy. Bật nghĩa là bạn xác nhận đã có người đủ chuyên môn xem phần này.</p>
            <button type="button" className="owner-primary" disabled={busy || uncertain || !nameOk} onClick={() => void setExpert(true)}>{on ? "Lưu tên" : "Bật và lưu"}</button>
            {!on && <button type="button" onClick={() => setExpertAsk(false)}>Hủy</button>}</>}
          <p className="owner-hub-note">Công tắc gắn với đúng phiên bản này. Khi giảng viên hoặc Owner sửa chữ, phiên bản mới bắt đầu ở trạng thái tắt; phiên bản cũ giữ trạng thái của nó cho tới khi phiên bản mới được bật hiển thị. Công tắc không quyết định khóa có hiện hay không.</p></section>;
      })()}

      {share && share.item_id === version.item_id && <OwnerShareSection key={version.item_id} share={share} run={run} disabled={busy || uncertain} onChanged={async message => { setNotice(message); await loadShare(version); }} />}

      <form onSubmit={saveReview} aria-label="Phiếu duyệt">
        <fieldset disabled={busy || uncertain || !canReview}><legend>Khai báo của Owner (tự gõ, bắt buộc)</legend>
          {!canReview && <p className="owner-hub-note">{version.status !== "submitted" ? "Tác giả chưa gửi duyệt phiên bản này." : "Chỉ duyệt phiên bản mới nhất."}</p>}
          <label className="owner-field">Chuyên môn và phạm vi của người duyệt<textarea required minLength={10} maxLength={1000} value={qualification} onChange={e => setQualification(e.target.value)} /></label>
          <label className="owner-field">Cơ sở duyệt nội dung<textarea required minLength={10} maxLength={2000} value={basis} onChange={e => setBasis(e.target.value)} /></label>
          <label className="owner-field">Cơ sở bản quyền<textarea required minLength={10} maxLength={2000} value={rights} onChange={e => setRights(e.target.value)} /></label>
          <div className="owner-review-checks">{reviewChecks.map(k => <label key={k}><input type="checkbox" checked={checks[k]} onChange={e => setChecks({ ...checks, [k]: e.target.checked })} /><span>{checkLabels[k]}</span></label>)}</div>
          {version.author_kind === "teacher" && <label className="owner-field">Ghi chú gửi tác giả (bắt buộc khi yêu cầu sửa)<textarea aria-label="Ghi chú gửi tác giả" maxLength={1000} value={authorNote} onChange={e => setAuthorNote(e.target.value)} /></label>}
          <label className="owner-field">Quyết định<select aria-label="Quyết định" value={decision} onChange={e => setDecision(e.target.value as typeof decision)}>
            <option value="changes_requested">Yêu cầu tác giả sửa</option><option value="approved">Duyệt phiên bản này</option><option value="withdrawn">Rút kết quả duyệt</option></select></label>
          {decision === "approved" && readingImages.missing > 0 && <p className="owner-inline-warning" role="note">Chưa xem được hết hình nên chưa duyệt được. Bấm “Tải lại hình” ở phần xem trước.</p>}
          <button type="submit" className="owner-primary" disabled={!needsAll || (decision === "approved" && readingImages.missing > 0)}>Ghi kết quả duyệt</button>
          <p className="owner-hub-note">Duyệt chưa làm nội dung hiện lên app. Bạn tự gõ khai báo cho từng phiên bản, kể cả nội dung bạn soạn.</p>
        </fieldset>
      </form>

      {version.kind === "reading_unit" && version.origin !== "imported" && !visibilityRows.some(r => r.item_id === version.item_id) &&
        <OwnerDeleteReading key={`${version.item_id}:${reloads}`} title={version.title} disabled={busy || uncertain} onDelete={() => deleteUnshown(version.item_id, version.title)} />}
    </article>}
    {legacy && !draft && !version && <LegacyLessonsPanel key={legacy.key} items={legacy.items} run={run} read={quietRead} disabled={busy || uncertain} onClose={() => setLegacy(null)}
      onDone={async (message, stopped) => { if (!stopped) await loadList(); setNotice(message); await loadLegacy(); }} />}
    {!draft && !version && !legacy && rows && rows.length > 0 && <p className="owner-hub-note owner-split-empty">Chọn một mục để xem và duyệt.</p>}
    </div></div>
  </section>;
}
