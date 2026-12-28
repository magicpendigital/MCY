import { useCallback, useEffect, useRef, useState } from "react";
import { getAccountBoundSupabaseClient } from "../backend/supabase";
import { uploadsEditable, validPayload } from "../../supabase/functions/_shared/contentWorkspaceContract";
import { lessonAreas } from "../courses/lessonFinder";
import { youtubeIdFrom } from "./youtubeInput";
import { LessonWizard, blankLesson, validLocalLesson, upgradeLocalLesson, type LessonForm, type LessonStep, type SendChoice } from "./LessonWizard";
import { labelsFromPayload, labelsToPayload, listLabelTag } from "./lessonLabels";
import { LessonLabelsSummary } from "./LessonLabelsSummary";
import { HelpToggle } from "./TeacherGuide";
import { CourseWizard, blankCourse, guidanceOf, guidanceProblem, guidanceToText, validLocalCourse, type CourseChoice, type CourseForm, type CourseStep } from "./CourseWizard";
import { TeacherHome, type HomeRow } from "./TeacherHome";
import { ReadingEditor, blankReading, hasTypedText, type ReadingChoice, type ReadingDraft } from "./ReadingEditor";
import { AiDialog } from "./AiDialog";
import { newId } from "../compat";
import { ReadingUnitPreview } from "./ReadingUnitPreview";
import { useReadingImages, useReadingImageUrls } from "./useReadingImages";
import type { ReadingUnitContent } from "../../supabase/functions/_shared/readingUnitCandidates";
import { readLocal, removeLocal } from "./localDraft";
import { READ_ONLY_REASON, ReadOnlyReason, readOnlyProps } from "./TeacherAgreementNotices";
import { announceAgreementRequired } from "./teacherAgreementApi";
import "./owner.css";
import "./owner-ai.css";
import "./teacher-wave-a.css";

// A teacher's own video lessons (phase 3): write, save a new version, send it to the Owner, read the Owner's notes. The teacher
// sees and edits only their own lessons; the Owner decides whether and where anything shows in the app. The name shown with a
// lesson comes from the activated teacher profile, never from what is typed here.
type Row = { item_id: string; kind: string; origin?: string; approved_seq?: number | null; author_kind?: string; author_label: string | null; seq: number; title: string; status: "draft" | "submitted"; labels_missing?: unknown; review: { decision: "pending" | "approved" | "changes_requested" | "withdrawn"; revision: number } };
type Version = { item_id: string; kind?: string; seq: number; latest_seq: number; title: string; payload: Record<string, unknown>; status: "draft" | "submitted"; review: { decision: string } };
type Note = { seq: number; note: string; at: string };
// Wave A (Owner 29/11): a lesson is written in the four-step LessonWizard and a course in the four-step CourseWizard; both keep
// unsent work on this device. The first page, "Việc của tôi", says what waits for the teacher and for the Owner.
type Work<F, S> = { initial: F; step: S; nonce: number };
// A free course (S1): the teacher's own video lessons in order, plus optional benefits/cautions in the teacher's own words (E1,
// Owner 30/11). The server accepts only the teacher's own lessons and guidance flagged reviewed:false; the Owner reviews and
// switches the course on like a lesson, and the learner screen keeps its "waiting for review" note on that guidance.
const readLocalLesson = (userId: string) => { const d = readLocal(userId, "lesson", validLocalLesson); return d ? upgradeLocalLesson(d) : null; };
const ids = (v: unknown): string[] => Array.isArray(v) ? v.filter((s): s is string => typeof s === "string") : [];
const errorText: Record<string, string> = {
  content_conflict: "Nội dung vừa thay đổi ở nơi khác. Tải lại trước khi lưu tiếp.",
  content_limit_reached: "Đã đạt giới hạn thao tác trong 24 giờ. Thử lại sau.",
  content_access_required: "Tài khoản này chưa có quyền với nội dung này. Cần hồ sơ giảng viên đã được kích hoạt.",
  content_kind_not_allowed: "Máy chủ chưa nhận loại nội dung này từ giảng viên (khóa học cần bản cập nhật máy chủ). Nội dung chưa được lưu.",
  invalid_content: "Nội dung chưa hợp lệ. Hãy kiểm lại các trường.",
  course_input: "Khóa cần tên, mô tả và ít nhất một bài video của bạn.",
  content_item_not_found: "Không tìm thấy bài này.",
  youtube_input: "Chưa nhận ra video YouTube. Dán link của video (ví dụ youtube.com/watch?v=… hoặc youtu.be/…) hoặc mã 11 ký tự.",
  // Board BD-5: new reading lessons and dropping drafts that were never sent.
  reading_unit_limit_reached: "Bạn đã đạt giới hạn số bài. Liên hệ Owner nếu cần thêm.",
  reading_create_disabled: "Chưa tạo được bài đọc mới lúc này. Liên hệ Owner.",
  reading_image_missing: "Có hình không còn trên máy chủ (hình tải lên mà chưa lưu bị xóa sau 24 giờ). Bấm “Bỏ hình” ở hình mới thêm, rồi thêm lại.",
  reading_image_incomplete: "Có hình còn thiếu mô tả, loại hình hoặc xác nhận quyền dùng. Bấm “Sửa” để bổ sung rồi gửi lại.",
  draft_already_sent: "Bản này đã gửi Owner nên không xóa được. Bạn có thể nhờ Owner tắt bài.",
  content_was_shown: "Bài này đã từng hiện cho học viên nên không xóa được. Bạn có thể nhờ Owner tắt bài.",
  // TM10: the server's agreement guard refused the write; nothing was saved and what was typed stays in the editor.
  media_agreement_required: READ_ONLY_REASON,
};
// A save that can safely be pressed again (the server keeps one lesson per request) says so instead of locking the screen.
const unsentText = "Kiểm tra mạng rồi thử lại. Chữ bạn đã gõ vẫn còn trên màn.";
const unremovedText = "Chưa xóa được. Chưa mất gì cả. Kiểm tra mạng rồi thử lại.";
type ReadingState = { allowed: boolean; images: boolean; authorName: string | null; count: number; limit: number; sent: Record<string, number>; shown: Record<string, number> };
// W1 / T1 (Owner 28/11): the server's tracking answer for the teacher's own items. Never names the reviewer.
type Track = { item_id: string; kind: string; shown_seq: number | null; on_app: boolean; history: { event: "submit" | "review"; seq: number | null; at: string; decision?: string }[]; courses: { item_id: string; title: string | null; own: boolean; shown: boolean }[] };
const validTrack = (t: unknown): t is Track => !!t && typeof t === "object" && typeof (t as Track).item_id === "string" && typeof (t as Track).on_app === "boolean"
  && Array.isArray((t as Track).history) && Array.isArray((t as Track).courses);
type Filter = "all" | "draft" | "submitted" | "changes" | "approved";
const filterLabel: Record<Filter, string> = { all: "Tất cả", draft: "Nháp", submitted: "Chờ duyệt", changes: "Cần sửa", approved: "Đã duyệt" };
const decisionText: Record<string, string> = { approved: "đã duyệt", changes_requested: "yêu cầu sửa", withdrawn: "rút kết quả duyệt", pending: "chờ duyệt" };
export type TeacherView = "home" | "lessons" | "courses" | "readings" | "tracking";
const statusLabel = (r: { status: Row["status"]; review: { decision: string } }) => r.status === "draft" ? "Nháp, chưa gửi" : r.review.decision === "approved" ? "Đã được Owner duyệt" : r.review.decision === "changes_requested" ? "Cần chỉnh sửa" : r.review.decision === "withdrawn" ? "Kết quả duyệt đã rút" : "Đã gửi, chờ Owner duyệt";

// `readOnly` (board TM3, Owner 21/12): the teacher has not agreed to part A of the image agreement. Creating, editing, sending and resuming
// are switched off here with the reason shown; the server guard refuses the same writes (409 media_agreement_required, mapped to the reason).
export default function TeacherContentPanel({ userId, view = "lessons", active = true, onView = () => undefined, readOnly = false }: { userId: string; view?: TeacherView; active?: boolean; onView?: (view: TeacherView | "guide") => void; readOnly?: boolean }) {
  const [tracking, setTracking] = useState<Map<string, Track> | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [tab, setTab] = useState<"content" | "tracking">("content");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [version, setVersion] = useState<Version | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [lessonWork, setLessonWork] = useState<Work<LessonForm, LessonStep> | null>(null);
  const [localLesson, setLocalLesson] = useState(() => readLocalLesson(userId));
  const [localCourse, setLocalCourse] = useState(() => readLocal(userId, "course", validLocalCourse));
  const [ownerNotes, setOwnerNotes] = useState<Map<string, string>>(new Map());
  const nonce = useRef(0);
  // Text typed in the reading editor, and the new lesson it belongs to. Both live only until the page is reloaded.
  const drafts = useRef(new Map<string, ReadingDraft>());
  const newLesson = useRef<{ requestId: string; created: string | null } | null>(null);
  const forgetNewLesson = () => { if (newLesson.current) drafts.current.delete(newLesson.current.requestId); newLesson.current = null; };
  useEffect(() => () => { drafts.current.clear(); newLesson.current = null; }, [userId]);
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [courseWork, setCourseWork] = useState<Work<CourseForm, CourseStep> | null>(null);
  // E2 (Owner 30/11): the editor holds the version being edited. A new lesson (board BD-5) has a requestId and no id yet.
  const [readingWork, setReadingWork] = useState<{ unit: ReadingUnitContent; title: string; id: string; seq: number; approved: boolean; nonce: number; requestId?: string } | null>(null);
  // Null until a server that knows these actions answers: then nothing new shows.
  const [readingState, setReadingState] = useState<ReadingState | null>(null);
  const [discarding, setDiscarding] = useState<Row | null>(null);
  const [role, setRole] = useState("");
  const failedCode = useRef("");
  const refreshLocal = () => { setLocalLesson(readLocalLesson(userId)); setLocalCourse(readLocal(userId, "course", validLocalCourse)); };
  const pending = useRef(false);
  const generation = useRef(0);
  const account = useRef(userId); account.current = userId;
  const kindOf = (v: Version) => v.kind ?? rows?.find(r => r.item_id === v.item_id)?.kind ?? "video_lesson";

  const call = useCallback(async (body: Record<string, unknown>, write: boolean, retrySafe?: string) => {
    if (pending.current) return null;
    pending.current = true; setBusy(true); setError(""); failedCode.current = "";
    const tick = ++generation.current, actor = userId;
    const valid = () => tick === generation.current && account.current === actor;
    try {
      const client = await getAccountBoundSupabaseClient(actor);
      if (!valid()) return null;
      const { data, error: failure } = await client.functions.invoke("owner-control-plane", { body });
      if (!valid()) return null;
      if (failure) {
        let code = "";
        const response = (failure as { context?: unknown }).context;
        if (response instanceof Response) { try { code = (await response.clone().json()).error ?? ""; } catch { /* unknown */ } }
        if (!valid()) return null;
        announceAgreementRequired(code);
        failedCode.current = errorText[code] ? code : "unknown";
        if (errorText[code]) { setError(errorText[code]); if (code === "content_conflict") setStale(true); return null; }
        if (retrySafe) { setError(retrySafe); return null; }
        if (write) setStale(true);
        setError(write ? "Chưa xác định thao tác đã được lưu hay chưa. Tải lại để đối chiếu; không tự gửi lại." : "Chưa đọc được dữ liệu từ máy chủ. Thử tải lại.");
        return null;
      }
      return (data ?? {}) as Record<string, unknown>;
    } catch {
      failedCode.current = "unknown";
      if (valid()) { if (write && !retrySafe) setStale(true); setError(retrySafe ?? "Chưa kết nối được máy chủ."); }
      return null;
    } finally { if (valid()) { pending.current = false; setBusy(false); } }
  }, [userId]);

  // Read silently, outside the pending lock: an older server without read_tracking leaves tracking empty ("Chưa rõ"), never an error.
  const loadTracking = useCallback(async () => {
    const actor = userId;
    try {
      const client = await getAccountBoundSupabaseClient(actor);
      const { data, error: failure } = await client.functions.invoke("owner-control-plane", { body: { action: "read_tracking" } });
      if (account.current !== actor) return;
      const items = !failure && data && typeof data === "object" && Array.isArray((data as { items?: unknown }).items) ? (data as { items: unknown[] }).items : null;
      setTracking(items && items.every(validTrack) ? new Map((items as Track[]).map(t => [t.item_id, t])) : null);
    } catch { if (account.current === actor) setTracking(null); }
  }, [userId]);
  // "Việc của tôi" quotes the Owner's latest note for up to five items waiting for changes; read silently, a failure shows no note.
  const loadOwnerNotes = useCallback(async (items: Row[]) => {
    const actor = userId;
    const wanted = items.filter(r => r.status === "submitted" && r.review.decision === "changes_requested").slice(0, 5);
    const found = new Map<string, string>();
    try {
      const client = await getAccountBoundSupabaseClient(actor);
      for (const r of wanted) {
        const { data, error: failure } = await client.functions.invoke("owner-control-plane", { body: { action: "read_author_notes", itemId: r.item_id } });
        if (account.current !== actor) return;
        const list = !failure && data && Array.isArray((data as { notes?: unknown }).notes) ? (data as { notes: Note[] }).notes : [];
        const latest = list.filter(n => n && typeof n.note === "string").sort((a, b) => b.seq - a.seq)[0];
        if (latest) found.set(r.item_id, latest.note);
      }
    } catch { /* notes stay unknown */ }
    if (account.current === actor) setOwnerNotes(found);
  }, [userId]);
  // Read silently: an older server refuses the action, and the screen stays as it was.
  const loadReadingState = useCallback(async () => {
    const actor = userId;
    try {
      const client = await getAccountBoundSupabaseClient(actor);
      const { data, error: failure } = await client.functions.invoke("owner-control-plane", { body: { action: "reading_new_state" } });
      if (account.current !== actor) return;
      const d = !failure && data && typeof data === "object" ? data as { allowed?: unknown; images?: unknown; author_name?: unknown; count?: unknown; limit?: unknown; sent?: unknown; shown?: unknown } : null;
      const seqs = (value: unknown) => Object.fromEntries(Object.entries(value && typeof value === "object" ? value : {}).filter(([, seq]) => Number.isInteger(seq))) as Record<string, number>;
      setReadingState(d && typeof d.allowed === "boolean" ? { allowed: d.allowed, images: d.images === true, authorName: typeof d.author_name === "string" ? d.author_name : null, count: Number(d.count) || 0, limit: Number(d.limit) || 0, sent: seqs(d.sent), shown: seqs(d.shown) } : null);
    } catch { if (account.current === actor) setReadingState(null); }
  }, [userId]);
  const loadList = useCallback(async () => {
    const data = await call({ action: "list_content" }, false);
    if (data && Array.isArray(data.items)) {
      // Owner 1/12: "Bài video của tôi" / "Khóa học của tôi" list the signed-in account's OWN work. The server list is Owner-wide
      // (review and bulk review need it, and live in the Content Hub), so for the Owner role teacher-authored items are dropped here.
      const ownerView = data.role === "owner";
      const items = (data.items as Row[]).filter(r => (r.kind === "video_lesson" || r.kind === "course_group" || r.kind === "reading_unit") && !(ownerView && r.author_kind === "teacher"));
      setRows(items); setRole(String(data.role)); setStale(false); void loadTracking(); void loadOwnerNotes(items);
    }
  }, [call, loadTracking, loadOwnerNotes]);
  useEffect(() => { void loadList(); return () => { generation.current++; pending.current = false; }; }, [userId, loadList]);
  // Asked only on the two pages that offer a new reading lesson, and again after each list so the count stays right.
  const needsReadingState = role === "teacher" && active && (view === "lessons" || view === "readings");
  useEffect(() => { if (needsReadingState) void loadReadingState(); }, [needsReadingState, rows, loadReadingState]);

  const open = async (itemId: string, keepNotice = false, showTab: "content" | "tracking" = "content") => {
    if (!keepNotice) setNotice("");
    // Looking at a video or a course keeps the reading editor; opening a reading lesson replaces it (a new one stays kept).
    const kind = rows?.find(r => r.item_id === itemId)?.kind;
    setLessonWork(null); setCourseWork(null); if (kind !== "video_lesson" && kind !== "course_group") setReadingWork(null); setTab(showTab);
    const data = await call({ action: "read_content", itemId }, false);
    const read = data && data.version ? data.version as Version : null;
    if (read) setVersion(read);
    const n = await call({ action: "read_author_notes", itemId }, false);
    setNotes(n && Array.isArray(n.notes) ? n.notes as Note[] : []);
    return read;
  };
  const edit = (v: Version) => {
    if (readOnly) return;
    const p = v.payload;
    setNotice(""); setError("");
    if (kindOf(v) === "reading_unit") { setLessonWork(null); setCourseWork(null); setReadingWork({ unit: p as unknown as ReadingUnitContent, title: v.title, id: v.item_id, seq: v.latest_seq, approved: v.review.decision === "approved", nonce: ++nonce.current }); return; }
    if (kindOf(v) === "course_group") { setCourseWork({ initial: { id: v.item_id, seq: v.latest_seq, title: v.title, summary: String(p.summary ?? ""), lessonIds: ids(p.lessonIds), benefits: guidanceToText((p.guidance as { benefits?: unknown } | undefined)?.benefits), cautions: guidanceToText((p.guidance as { cautions?: unknown } | undefined)?.cautions) }, step: 1, nonce: ++nonce.current }); return; }
    setLessonWork({ initial: { id: v.item_id, seq: v.latest_seq, title: v.title, youtubeId: String(p.youtubeId ?? ""), summary: String(p.summary ?? ""), duration: String(p.durationLabel ?? ""), orientation: p.orientation === "landscape" ? "landscape" : "portrait", tags: Array.isArray(p.tags) ? (p.tags as string[]).join(", ") : "", areas: Array.isArray(p.areas) ? (p.areas as string[]) : lessonAreas({ title: v.title }, "gentle"), labels: labelsFromPayload(p.labels) }, step: 2, nonce: ++nonce.current });
  };
  const sendLesson = async (f: LessonForm, choice: SendChoice) => {
    if (stale || readOnly) return;
    const videoId = youtubeIdFrom(f.youtubeId);
    if (!videoId) { setError(errorText.youtube_input); return; }
    const tags = f.tags.split(",").map(t => t.trim()).filter(Boolean);
    const labels = labelsToPayload(f.labels);
    const payload = { youtubeId: videoId, summary: f.summary.trim(), durationLabel: f.duration.trim(), orientation: f.orientation, areas: f.areas, ...(tags.length ? { tags } : {}), ...(labels ? { labels } : {}) };
    if (!f.title.trim() || !validPayload("video_lesson", payload)) { setError(errorText.invalid_content); return; }
    const id = await commit("video_lesson", "lesson", f.id, f.seq, f.title.trim(), payload, choice !== "draft",
      (itemId, seq) => setLessonWork({ initial: { ...f, id: itemId, seq }, step: 5, nonce: ++nonce.current }), () => setLessonWork(null));
    if (id && choice === "course") { startCourse([id]); onView("courses"); }
  };
  const sendCourse = async (c: CourseForm, choice: CourseChoice) => {
    if (stale || readOnly) return;
    const guidance = guidanceOf(c);
    const payload = { summary: c.summary.trim(), lessonIds: c.lessonIds, ...(guidance ? { guidance } : {}) };
    if (guidanceProblem(c)) { setError(guidanceProblem(c)); return; }
    if (!c.title.trim() || !c.lessonIds.length || !validPayload("course_group", payload)) { setError(errorText.course_input); return; }
    await commit("course_group", "course", c.id, c.seq, c.title.trim(), payload, choice === "submit",
      (itemId, seq) => setCourseWork({ initial: { ...c, id: itemId, seq }, step: 4, nonce: ++nonce.current }), () => setCourseWork(null));
  };
  // Saves a new version, optionally sends it to the Owner, then shows it. Once the server holds the version, the copy kept on this
  // device is dropped. If sending fails the wizard stays open on the saved version. Returns the item id when everything succeeded.
  const commit = async (kind: "video_lesson" | "course_group" | "reading_unit", local: "lesson" | "course" | null, itemId: string | null, seq: number, title: string, payload: Record<string, unknown>, andSubmit: boolean,
    keepOpen: (id: string, seq: number) => void, close: () => void): Promise<string | null> => {
    const saved = await call({ action: "save_content", itemId, kind, title, payload, expectedSeq: seq }, true);
    const receipt = saved?.receipt as { item_id?: string; seq?: number } | undefined;
    if (!saved || !receipt || typeof receipt.item_id !== "string" || !Number.isInteger(receipt.seq)) return null;
    if (local) { removeLocal(userId, local); refreshLocal(); }
    let message = "Đã lưu phiên bản mới (nháp). Owner chưa thấy cho tới khi bạn gửi.";
    if (andSubmit) {
      const sent = await call({ action: "submit_content", itemId: receipt.item_id, expectedSeq: receipt.seq }, true);
      if (!sent?.receipt) { keepOpen(receipt.item_id, receipt.seq as number); setNotice(message); await loadList(); return null; }
      message = "Đã lưu và gửi cho Owner duyệt.";
    }
    close(); setNotice(message); await loadList(); await open(receipt.item_id, true);
    return receipt.item_id;
  };
  // Board BD-5: the lesson is created by the server. Pressing again after a lost answer writes to the same lesson.
  const sendNewReading = async (unit: ReadingUnitContent, title: string, choice: ReadingChoice, requestId: string) => {
    const saved = await call({ action: "create_reading_unit", title, payload: unit as unknown as Record<string, unknown>, requestId }, true, unsentText);
    const receipt = saved?.receipt as { item_id?: string; seq?: number; status?: string } | undefined;
    if (!receipt || typeof receipt.item_id !== "string" || !Number.isInteger(receipt.seq)) return;
    if (newLesson.current) newLesson.current.created = receipt.item_id;
    // An earlier "Lưu và gửi" whose answer was lost: the server already has this text in the Owner's queue.
    const sentAlready = receipt.status === "submitted";
    const sentMessage = "Đã gửi Owner duyệt. Bài chưa hiện cho học viên. Khi Owner duyệt hoặc ghi chú, bạn thấy ở đây.";
    let message = sentAlready ? sentMessage : "Đã lưu phiên bản mới (nháp). Owner chưa thấy cho tới khi bạn gửi.";
    if (choice === "submit" && !sentAlready) {
      const sent = await call({ action: "submit_content", itemId: receipt.item_id, expectedSeq: receipt.seq }, true, unsentText);
      if (!sent?.receipt) return;
      message = sentMessage;
    }
    forgetNewLesson(); setReadingWork(null); setNotice(message); await loadList(); await open(receipt.item_id, true);
  };
  const sendReading = async (unit: ReadingUnitContent, title: string, choice: ReadingChoice) => {
    if (stale || readOnly || !readingWork) return;
    if (readingWork.requestId) { await sendNewReading(unit, title, choice, readingWork.requestId); return; }
    const { id, seq } = readingWork;
    await commit("reading_unit", null, id, seq, title, unit as unknown as Record<string, unknown>, choice === "submit",
      (itemId, saved) => setReadingWork(w => w ? { ...w, unit, title, id: itemId, seq: saved, nonce: ++nonce.current } : w), () => setReadingWork(null));
  };
  const submitOnly = async () => {
    if (!version || readOnly) return;
    const sent = await call({ action: "submit_content", itemId: version.item_id, expectedSeq: version.latest_seq }, true);
    if (sent?.receipt) { setNotice("Đã gửi cho Owner duyệt."); await loadList(); await open(version.item_id, true); }
  };
  const label = rows?.find(r => r.author_label)?.author_label ?? null;
  const lessons = (rows ?? []).filter(r => r.kind === "video_lesson");
  const courses = (rows ?? []).filter(r => r.kind === "course_group");
  const readings = (rows ?? []).filter(r => r.kind === "reading_unit");
  const lessonRow = (lessonId: string) => lessons.find(l => l.item_id === lessonId);
  const approvedCount = (list: string[]) => list.filter(id => lessonRow(id)?.review.decision === "approved").length;
  const courseLine = (list: string[]) => `${approvedCount(list)}/${list.length} bài đã được Owner duyệt. Học viên chỉ thấy những bài đã duyệt, sau khi Owner duyệt và bật hiển thị khóa.`;
  const startCourse = (lessonIds: string[]) => { if (readOnly) return; setVersion(null); setLessonWork(null); setCourseWork({ initial: { ...blankCourse, lessonIds }, step: 1, nonce: ++nonce.current }); setNotice(""); setError(""); };
  const startLesson = () => { if (readOnly) return; setVersion(null); setCourseWork(null); setLessonWork({ initial: { ...blankLesson }, step: 1, nonce: ++nonce.current }); setNotice(""); setError(""); };
  const resumeLesson = () => { if (readOnly) return; const d = readLocalLesson(userId); if (!d) { refreshLocal(); return; } setVersion(null); setCourseWork(null); setLessonWork({ initial: d.form, step: d.step, nonce: ++nonce.current }); setNotice(""); setError(""); onView("lessons"); };
  const resumeCourse = () => { if (readOnly) return; const d = readLocal(userId, "course", validLocalCourse); if (!d) { refreshLocal(); return; } setVersion(null); setLessonWork(null); setCourseWork({ initial: d.form, step: d.step, nonce: ++nonce.current }); setNotice(""); setError(""); onView("courses"); };
  const dropLocal = (name: "lesson" | "course") => { removeLocal(userId, name); refreshLocal(); };
  const canWriteReading = readingState?.allowed === true;
  const startReading = () => {
    if (readOnly || !readingState?.allowed) return;
    setNotice(""); setError("");
    if (readingWork?.requestId) { onView("readings"); return; } // a new lesson being typed is never replaced
    if (!newLesson.current && readingState.count >= readingState.limit) { setError(errorText.reading_unit_limit_reached); onView("readings"); return; }
    setVersion(null); setLessonWork(null); setCourseWork(null);
    newLesson.current ??= { requestId: newId(), created: null }; // closed with text in it: the same lesson comes back
    setReadingWork({ unit: blankReading, title: "", id: "", seq: 0, approved: false, requestId: newLesson.current.requestId, nonce: ++nonce.current }); onView("readings");
  };
  // The last version the teacher sent, so the screen can say what dropping the draft removes. Null when it cannot be known.
  const sentSeqOf = (r: Row): number | null => r.seq === 1 ? 0 : readingState ? readingState.sent[r.item_id] ?? 0 : null;
  const canDiscard = (r: Row) => readingState !== null && r.kind === "reading_unit" && r.status === "draft" && r.origin !== "imported";
  const discard = async () => {
    const row = discarding;
    if (!row) return;
    const done = await call({ action: "discard_draft", itemId: row.item_id, expectedSeq: row.seq }, true, unremovedText);
    const code = failedCode.current;
    setDiscarding(null);
    const receipt = done?.receipt as { item_removed?: boolean; removed_versions?: number; latest_seq?: number } | undefined;
    let message = receipt ? (receipt.item_removed ? "Đã bỏ nháp. Đã xóa 1 bài." : `Đã bỏ nháp. Đã xóa ${receipt.removed_versions} bản nháp; bản ${receipt.latest_seq} giữ nguyên.`) : "";
    if (!receipt) {
      if (code !== "unknown") return;
      // The answer was lost: read the list before saying whether anything went.
      const list = await call({ action: "list_content" }, false);
      if (!list || !Array.isArray(list.items)) { setStale(true); setError("Chưa biết bản nháp đã được bỏ chưa. Tải lại để đối chiếu."); return; }
      const now = (list.items as Row[]).find(x => x.item_id === row.item_id);
      if (now && now.seq >= row.seq) { setError(unremovedText); return; }
      message = "Đã bỏ nháp.";
    }
    const droppedNew = newLesson.current?.created === row.item_id;
    if (droppedNew) forgetNewLesson();
    setVersion(null); setReadingWork(w => w && (w.id === row.item_id || (droppedNew && w.requestId)) ? null : w); setNotice(message); await loadList();
  };
  const viewOf = (kind: string): TeacherView => kind === "course_group" ? "courses" : kind === "reading_unit" ? "readings" : "lessons";
  const fixItem = async (r: HomeRow) => { if (readOnly) return; onView(viewOf(r.kind)); const v = await open(r.item_id); if (v) edit(v); };
  const titleOf = (lessonId: string) => lessons.find(l => l.item_id === lessonId)?.title ?? lessonId;
  const isCourse = version ? kindOf(version) === "course_group" : false;
  const isReading = version ? kindOf(version) === "reading_unit" : false;

  const bucketOf = (r: Pick<Row, "status" | "review">): Filter => r.status === "draft" ? "draft" : r.review.decision === "approved" ? "approved" : r.review.decision === "changes_requested" ? "changes" : "submitted";
  const reviewText = (r: Pick<Row, "status" | "review">) => r.status === "draft" ? "Nháp" : r.review.decision === "withdrawn" ? "Chờ duyệt lại" : filterLabel[bucketOf(r)];
  // "Trên app" never guesses: without the server's tracking answer it says "Chưa rõ".
  const appText = (r: Pick<Row, "item_id" | "kind">) => {
    const t = tracking?.get(r.item_id);
    if (!t) return "Chưa rõ";
    if (t.on_app) return `Đang hiện · bản ${t.shown_seq}`;
    if (t.shown_seq) return r.kind === "course_group" ? "Đã bật, chưa có bài đang hiện" : "Đã bật, chưa nằm trong khóa đang hiện";
    return "Chưa hiện";
  };
  const filtered = (list: Row[]) => filter === "all" ? list : list.filter(r => bucketOf(r) === filter);
  const showDetail = !!version && !lessonWork && !courseWork && !(readingWork && view === "readings") && (view === "courses" ? isCourse : view === "readings" ? isReading : view === "lessons" ? !isCourse && !isReading : false);
  const workOpen = view === "lessons" ? !!lessonWork || showDetail : view === "courses" ? !!courseWork || showDetail : view === "readings" ? !!readingWork || showDetail : false;
  const workRef = useRef<HTMLDivElement>(null);
  const workKey = `${view}|${lessonWork ? lessonWork.nonce : ""}|${courseWork ? courseWork.nonce : ""}|${readingWork ? readingWork.nonce : ""}|${version?.item_id ?? ""}`;
  // The open item is shown at the top of the working area (beside the list on wide screens, above it on narrow ones), never
  // below the list (Owner 28/11: a form appearing far below looked like the app had failed).
  useEffect(() => { if (workOpen && workRef.current && typeof workRef.current.scrollIntoView === "function") workRef.current.scrollIntoView({ block: "nearest" }); }, [workKey, workOpen]);
  const track = version ? tracking?.get(version.item_id) ?? null : null;
  const when = (at: string) => { const d = new Date(at); return Number.isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(d); };
  const lastSent = (itemId: string) => tracking?.get(itemId)?.history.find(h => h.event === "submit")?.at ?? null;

  const tagOf = (r: Row) => listLabelTag(r.labels_missing);
  const listOf = (list: Row[], name: string) => <>
    {list.some(r => r.kind === "video_lesson" && tagOf(r)) && <p className="owner-hub-note tw-tag-help" data-testid="row-tag-help">Thẻ dưới tên bài là thẻ nhãn cho Chút <HelpToggle topic="labelTag" /></p>}
    <div className="owner-row-head" aria-hidden="true"><span>Tên</span><span>Duyệt</span><span>Trên app</span></div>
    <ul className="owner-hub-list owner-hub-columns" aria-label={name}>{filtered(list).map(r => <li key={r.item_id}>
      <button type="button" aria-pressed={version?.item_id === r.item_id} disabled={busy} onClick={() => void open(r.item_id)}>
        <strong>{r.title}{r.kind === "video_lesson" && tagOf(r) && <small className={`tw-row-tag${tagOf(r)?.complete ? "" : " is-waiting"}`} data-testid="row-labels-tag">{tagOf(r)?.text}</small>}</strong><span data-col="review">{reviewText(r)} · bản {r.seq}</span><span data-col="app">{appText(r)}</span></button>
      {canDiscard(r) && <button type="button" className="tw-row-discard" disabled={busy || stale} aria-label={`${(sentSeqOf(r) ?? 0) > 0 ? `Bỏ bản nháp ${r.seq}` : "Bỏ nháp"} · ${r.title}`} onClick={() => setDiscarding(r)}>{(sentSeqOf(r) ?? 0) > 0 ? `Bỏ bản nháp ${r.seq}` : "Bỏ nháp"}</button>}</li>)}</ul>
    {list.length > 0 && filtered(list).length === 0 && <p className="owner-hub-note">Không có mục nào ở trạng thái “{filterLabel[filter]}”.</p>}
  </>;
  const filterBox = <label className="owner-field owner-filter">Lọc theo trạng thái<select value={filter} onChange={e => setFilter(e.target.value as Filter)}>
    {(Object.keys(filterLabel) as Filter[]).map(f => <option key={f} value={f}>{filterLabel[f]}</option>)}</select></label>;

  // E3 (Owner 30/11): while editing, the teacher sees what an edit does to an approved item and the Owner's latest request.
  const ownerNoteOf = (itemId: string | null) => version && itemId && version.item_id === itemId ? [...notes].sort((a, b) => b.seq - a.seq)[0]?.note ?? null : null;
  const editBanner = (itemId: string | null, approved: boolean) => <>
    {approved && <p className="owner-inline-warning" role="note" data-testid="edit-approved-note">Mục này đã được Owner duyệt. Lưu sẽ tạo phiên bản mới cần Owner duyệt và bật hiển thị lại; trong lúc chờ, bản đã duyệt đang hiện vẫn giữ nguyên với học viên.</p>}
    {ownerNoteOf(itemId) && <p className="owner-hub-note" role="note" data-testid="owner-note-in-editor"><strong>Owner nhờ bạn sửa:</strong> {ownerNoteOf(itemId)}</p>}</>;
  const lessonForm = lessonWork && <>{editBanner(lessonWork.initial.id, version?.item_id === lessonWork.initial.id && version.review.decision === "approved")}<LessonWizard key={lessonWork.nonce} userId={userId} initial={lessonWork.initial} initialStep={lessonWork.step} busy={busy} stale={stale} authorLabel={label}
    onError={setError} onSend={(f, choice) => void sendLesson(f, choice)} onClose={() => { setLessonWork(null); setError(""); refreshLocal(); }} /></>;
  const courseForm = courseWork && <>{editBanner(courseWork.initial.id, version?.item_id === courseWork.initial.id && version.review.decision === "approved")}<CourseWizard key={courseWork.nonce} userId={userId} initial={courseWork.initial} initialStep={courseWork.step} lessons={lessons} statusLabel={statusLabel}
    busy={busy} stale={stale} authorLabel={label} onError={setError} onSend={(c, choice) => void sendCourse(c, choice)} onClose={() => { setCourseWork(null); setError(""); refreshLocal(); }} /></>;

  const draftKey = readingWork?.requestId ?? `edit-${readingWork?.nonce}`;
  // Board BD-6: uploads live here so leaving the page does not lose one. Saved images are shown through 5-minute links.
  const uploads = useReadingImages(userId);
  const savedImageUrls = useReadingImageUrls(userId, readingWork && !readingWork.requestId ? readingWork.id : null, readingWork?.seq ?? 0, readingWork?.unit);
  const detailImageUrls = useReadingImageUrls(userId, version && isReading ? version.item_id : null, version?.seq ?? 0, version?.payload);
  const closeReading = () => {
    const held = readingWork?.requestId ? newLesson.current : null;
    setReadingWork(null); setError("");
    if (!held) return;
    const typed = drafts.current.get(held.requestId);
    // Once the server holds the lesson it is in the list; before that, "Đóng" must not lose what was typed.
    if (!held.created && typed && hasTypedText(typed)) setNotice("Đã đóng. Chữ bạn đã gõ được giữ tới khi tải lại trang: bấm “Bài đọc mới” để viết tiếp.");
    else forgetNewLesson();
    void loadList();
  };
  const readingForm = readingWork && <ReadingEditor key={readingWork.nonce} kept={drafts.current.get(draftKey)} onDraft={d => drafts.current.set(draftKey, d)} initial={readingWork.unit} title={readingWork.title} seq={readingWork.seq} approved={readingWork.approved}
    ownerNote={ownerNoteOf(readingWork.id)} busy={busy} stale={stale} create={readingWork.requestId ? { authorName: readingState?.authorName ?? label, failure: error } : undefined}
    onError={setError} onSend={(u, t, choice) => void sendReading(u, t, choice)} onClose={closeReading}
    images={{ canAdd: readingState?.images === true && !readOnly, jobs: uploads.jobs.filter(j => j.draft === draftKey), urls: { ...savedImageUrls.urls, ...uploads.previews },
      onAdd: (stepId, file) => uploads.add(draftKey, stepId, file), onRetry: key => void uploads.retry(key), onDrop: uploads.drop }} />;
  const writingNew = view === "readings" && !!readingWork?.requestId;

  // Board BD-5, "Bỏ nháp": the safe choice is first and has the focus.
  const discardFloor = discarding ? sentSeqOf(discarding) : null;
  const discardDialog = discarding && <AiDialog titleId="tw-discard-title" lock={busy} onCancel={() => setDiscarding(null)}
    title={discardFloor ? `Bỏ bản nháp ${discarding.seq}?` : `Bỏ bản nháp “${discarding.title}”?`}>
    <p>{discardFloor === 0 ? "Bài sẽ bị xóa khỏi hệ thống. Không khôi phục được."
      : discardFloor === null ? "Chỉ những bản chưa gửi Owner bị xóa; nếu bài chưa gửi lần nào thì cả bài bị xóa. Không khôi phục được."
      : `${discardFloor === discarding.seq - 1 ? `Chỉ bản ${discarding.seq} bị xóa.` : `Chỉ các bản nháp sau bản ${discardFloor} bị xóa.`} ${readingState?.shown[discarding.item_id] === discardFloor ? `Bản ${discardFloor} đang dùng giữ nguyên, người đọc không thấy thay đổi.` : `Bản ${discardFloor} đã gửi Owner giữ nguyên.`}`}</p>
    <div className="ai-dialog-actions">
      <button type="button" className="owner-primary tw-dialog-button" data-safe disabled={busy} onClick={() => setDiscarding(null)}>Giữ lại</button>
      <button type="button" className="ai-btn-danger tw-dialog-button" disabled={busy} onClick={() => void discard()}>{discardFloor ? `Bỏ bản nháp ${discarding.seq}` : "Bỏ nháp"}</button></div>
  </AiDialog>;

  const trackingDetail = <section aria-label="Theo dõi bài sau khi gửi">
    {!tracking ? <p className="owner-hub-note" data-testid="tracking-unavailable">Máy chủ chưa trả dữ liệu theo dõi (cần bản cập nhật máy chủ). Không đoán bài có đang hiện hay không.</p>
      : !track ? <p className="owner-hub-note">Chưa có dữ liệu theo dõi cho mục này.</p> : <>
        <p data-testid="tracking-shown">{track.shown_seq ? `Học viên được phép thấy phiên bản ${track.shown_seq}.` : "Chưa có phiên bản nào được Owner duyệt và bật hiển thị."}{" "}
          {track.on_app ? "Đang hiện trong ứng dụng." : isCourse ? "Chưa hiện trong ứng dụng: khóa cần được bật và có ít nhất một bài đang hiện." : "Chưa hiện trong ứng dụng: bài chỉ tới học viên qua một khóa đang hiện."}</p>
        {!isCourse && <><h4>Khóa chứa bài này</h4>
          {track.courses.length === 0 ? <p className="owner-hub-note">Bài chưa nằm trong khóa nào.</p>
            : <ul aria-label="Khóa chứa bài này">{track.courses.map(c => <li key={c.item_id}>{c.title ?? "Khóa"}{" · "}{c.own ? "khóa của bạn" : "khóa của MCY"}{" · "}{c.shown ? "đang hiện" : "chưa hiện"}</li>)}</ul>}</>}
        <h4>Lịch sử gửi và duyệt</h4>
        {track.history.length === 0 ? <p className="owner-hub-note">Chưa gửi lần nào.</p>
          : <ol aria-label="Lịch sử gửi và duyệt">{track.history.map((h, i) => <li key={i}>{h.event === "submit" ? "Gửi duyệt" : `Owner: ${decisionText[h.decision ?? ""] ?? "đã ghi kết quả"}`}{h.seq ? ` · phiên bản ${h.seq}` : ""} · {when(h.at)}</li>)}</ol>}
        <p className="owner-hub-note">Không hiển thị người duyệt và lời khai duyệt. Số lượt xem chưa có.</p>
      </>}
  </section>;

  const detail = version && <article className="owner-hub-detail" aria-label={`${isCourse ? "Khóa" : isReading ? "Bài đọc" : "Bài"} · ${version.title}`}>
    <div className="owner-hub-detail-head"><div><h3>{version.title}</h3><p>Phiên bản {version.seq}/{version.latest_seq} · {statusLabel({ status: version.status, review: version.review as Row["review"] })}</p></div>
      {version.seq === version.latest_seq && <button type="button" disabled={busy} {...readOnlyProps(readOnly, "tma-why-detail")} onClick={() => edit(version)}>Sửa (phiên bản mới)</button>}
      {version.status === "draft" && version.seq === version.latest_seq && <button type="button" className="owner-primary" disabled={busy || stale} {...readOnlyProps(readOnly, "tma-why-detail")} onClick={() => void submitOnly()}>Gửi duyệt</button>}</div>
    {readOnly && <ReadOnlyReason id="tma-why-detail" />}
    <div className="owner-detail-tabs" role="group" aria-label="Xem">
      <button type="button" aria-pressed={tab === "content"} onClick={() => setTab("content")}>Nội dung</button>
      <button type="button" aria-pressed={tab === "tracking"} onClick={() => setTab("tracking")}>Theo dõi</button></div>
    {tab === "tracking" ? trackingDetail : <>
      {!isReading && <p>{String(version.payload.summary ?? "")}</p>}
      {isReading ? <><ReadingUnitPreview unit={version.payload as unknown as ReadingUnitContent} images={detailImageUrls.urls} onReload={detailImageUrls.reload} />
          <p className="owner-hub-note">{readingState?.images && uploadsEditable(version.payload) ? "Bạn sửa được chữ, thứ tự các bước và hình bạn tải lên." : "Bạn chỉ sửa được chữ và thứ tự các bước. Ảnh do Owner quản lý."} Mỗi lần lưu là một phiên bản mới cần Owner duyệt.</p></>
        : isCourse ? <><ol aria-label="Bài trong khóa">{ids(version.payload.lessonIds).map(lessonId => { const r = lessonRow(lessonId);
          return <li key={lessonId}>{titleOf(lessonId)} <span className="owner-hub-note">({r ? statusLabel(r) : "không còn trong danh sách bài của bạn"})</span></li>; })}</ol>
          <p className="owner-hub-note" data-testid="course-approved-count">{courseLine(ids(version.payload.lessonIds))}</p>
          {(ids((version.payload.guidance as { benefits?: unknown } | undefined)?.benefits).length > 0 || ids((version.payload.guidance as { cautions?: unknown } | undefined)?.cautions).length > 0) && <section aria-label="Lợi ích và lưu ý của khóa" data-testid="course-guidance-detail"><h4>Lợi ích và lưu ý</h4>
            <ul aria-label="Lợi ích">{ids((version.payload.guidance as { benefits?: unknown }).benefits).map((t, i) => <li key={i}>{t}</li>)}</ul>
            <ul aria-label="Lưu ý">{ids((version.payload.guidance as { cautions?: unknown }).cautions).map((t, i) => <li key={i}>{t}</li>)}</ul>
            <p className="owner-hub-note">Chữ của bạn, chưa được Owner duyệt là chưa hiện với học viên; nhãn "Chuyên gia đã thẩm định" chưa bật cho phiên bản này; chỉ Owner bật được khi đã có chuyên gia xem lại.</p></section>}</>
        : <><p className="owner-hub-note">{String(version.payload.durationLabel ?? "")} · YouTube {String(version.payload.youtubeId ?? "")}</p>
          <LessonLabelsSummary payload={version.payload} audience="teacher" />
          <p className="owner-hub-note">Bài chỉ tới học viên khi nằm trong một khóa đã được Owner duyệt và bật hiển thị.{" "}
            <button type="button" disabled={busy || stale} {...readOnlyProps(readOnly, "tma-why-detail")} onClick={() => { if (readOnly) return; startCourse([version.item_id]); onView("courses"); }}>Tạo khóa với bài này</button></p></>}
      {isReading && readingState && version.status !== "draft" && <p className="owner-hub-note" data-testid="reading-sent-note">{version.review.decision === "approved" ? "Owner đã duyệt. Owner quyết có hiện trong ứng dụng hay không. Muốn lên web: bạn đồng ý phần B, Owner bật “Trên web công khai”. " : ""}Bản này đã gửi Owner nên không xóa được. Bạn có thể nhờ Owner tắt bài.</p>}
      <section aria-label="Ghi chú của Owner"><h4>Ghi chú của Owner</h4>
        {notes.length === 0 ? <p className="owner-hub-note">Owner chưa có ghi chú cho bài này.</p> : <ul>{notes.map((n, i) => <li key={i}><strong>Phiên bản {n.seq}:</strong> {n.note}</li>)}</ul>}</section>
    </>}
  </article>;

  const work = <div className="owner-split-work" ref={workRef}>
    {view === "lessons" && (lessonForm || (showDetail && detail))}
    {view === "courses" && (courseForm || (showDetail && detail))}
    {view === "readings" && (readingForm || (showDetail && detail))}
    {!workOpen && <p className="owner-hub-note owner-split-empty">{view === "courses" ? "Chọn một khóa để xem chi tiết, hoặc bấm “Tạo khóa mới”." : view === "readings" ? "Chọn một bài đọc để xem và sửa." : "Chọn một bài để xem chi tiết, hoặc bấm “Soạn bài mới”."}</p>}
  </div>;

  const heading = view === "home" ? "Việc của tôi" : view === "courses" ? "Khóa học của tôi" : view === "readings" ? "Bài đọc của tôi" : view === "tracking" ? "Theo dõi" : "Bài video của tôi";
  const localCard = (name: "lesson" | "course") => {
    const d = name === "lesson" ? localLesson : localCourse;
    if (!d || (name === "lesson" ? lessonWork : courseWork)) return null;
    return <div className="tw-todo-item tw-local-card" data-testid={`local-${name}`}><span className="tw-state is-local">Làm dở</span>
      <span><b>{name === "lesson" ? "Bạn đang làm dở một bài video" : "Bạn đang làm dở một khóa"}{d.form.title.trim() ? `: “${d.form.title.trim()}”` : ""}</b><span>Lưu trên máy này, chưa gửi máy chủ. Bắt đầu cái mới sẽ thay phần dở này.</span></span>
      <span className="tw-todo-actions"><button type="button" className="tw-button" {...readOnlyProps(readOnly, "tma-why-heading")} onClick={name === "lesson" ? resumeLesson : resumeCourse}>Làm tiếp</button>
        <button type="button" className="tw-button tw-quiet" onClick={() => dropLocal(name)}>{name === "lesson" ? "Bỏ bài dở" : "Bỏ khóa dở"}</button></span></div>;
  };
  return <section className="owner-panel owner-teacher-content" aria-label={heading}>
    {view === "home" && <TeacherHome userId={userId} label={label} rows={rows} notes={ownerNotes}
      localLesson={localLesson ? { title: localLesson.form.title, at: localLesson.at } : null} localCourse={localCourse ? { title: localCourse.form.title, at: localCourse.at } : null}
      onNewLesson={() => { startLesson(); onView("lessons"); }} onNewCourse={() => { startCourse([]); onView("courses"); }} onGuide={() => onView("guide")}
      onFix={r => void fixItem(r)} onOpen={r => { onView(viewOf(r.kind)); void open(r.item_id); }}
      onResumeLesson={resumeLesson} onResumeCourse={resumeCourse} onDropLocal={dropLocal} readOnly={readOnly} />}
    {view === "lessons" && <div className="owner-panel-heading"><div><h2>Bài video của tôi</h2>
      <p>Bạn soạn và gửi bài cho Owner duyệt. Owner quyết định bài có hiện trong ứng dụng hay không. Bạn chỉ thấy bài của chính mình.</p></div>
      <span className="tw-todo-actions">{canWriteReading && <button type="button" className="tw-button" disabled={busy} {...readOnlyProps(readOnly, "tma-why-heading")} onClick={startReading}>Bài đọc mới</button>}
      <button type="button" className="owner-primary" disabled={busy} {...readOnlyProps(readOnly, "tma-why-heading")} onClick={startLesson}>Soạn bài mới</button></span>{readOnly && <ReadOnlyReason id="tma-why-heading" />}</div>}
    {view === "courses" && <div className="owner-panel-heading"><div><h2>Khóa học của tôi</h2>
      <p>Gom các bài video của bạn thành một khóa miễn phí, theo thứ tự học. Khóa và từng bài trong khóa đều cần Owner duyệt và bật hiển thị; học viên chỉ thấy những bài đã duyệt.</p></div>
      <button type="button" className="owner-primary" disabled={busy || (!readOnly && lessons.length === 0)} {...readOnlyProps(readOnly, "tma-why-heading")} onClick={() => startCourse([])}>Tạo khóa mới</button>{readOnly && <ReadOnlyReason id="tma-why-heading" />}</div>}
    {view === "readings" && <div className="owner-panel-heading"><div><h2>Bài đọc của tôi</h2>
      <p>Các bài đọc do bạn phụ trách. {canWriteReading ? `Bạn viết bài mới hoặc sửa chữ${readingState?.images ? ", hình" : ""} và thứ tự các bước` : "Bạn sửa chữ và thứ tự các bước"}, rồi gửi Owner duyệt. Bản đã duyệt đang hiện vẫn giữ nguyên cho tới khi Owner duyệt và bật bản mới.{canWriteReading ? "" : " Bạn không tạo bài đọc mới ở đây."}</p></div>
      {canWriteReading && !readingWork && <><button type="button" className="owner-primary" disabled={busy} {...readOnlyProps(readOnly, "tma-why-heading")} onClick={startReading}>Bài đọc mới</button>{readOnly && <ReadOnlyReason id="tma-why-heading" />}</>}</div>}
    {view === "tracking" && <div className="owner-panel-heading"><div><h2>Theo dõi</h2>
      <p>Bài và khóa của bạn sau khi gửi: kết quả duyệt, có đang hiện trong ứng dụng không, lần gửi gần nhất. Bấm tên để xem lịch sử.</p></div></div>}
    {view === "lessons" && <details className="owner-howto" open={rows !== null && lessons.length === 0}><summary>Cách đưa một bài video lên</summary>
      <ol className="owner-hub-note" aria-label="Cách đưa một bài video lên">
        <li>Tải video lên kênh YouTube của chính bạn (công khai hoặc không công khai), rồi bấm “Soạn bài mới” và dán link video. MCY tự lấy thời lượng và khung hình.</li>
        <li>Gõ tên bài, tóm tắt và chọn vùng cơ thể, rồi xem thẻ bài như học viên sẽ thấy.</li>
        <li>Chọn “Gửi Owner xem”. Owner xem và quyết định; bài chỉ hiện với học viên sau khi Owner duyệt và bật hiển thị.</li>
        <li>Gom các bài thành một khóa ở mục “Khóa học của tôi” và gửi duyệt: học viên thấy bài qua khóa đã được Owner duyệt và bật hiển thị.</li>
      </ol><button type="button" className="tw-button tw-quiet" onClick={() => onView("guide")}>Đọc hướng dẫn đầy đủ</button></details>}
    {view === "lessons" && localCard("lesson")}
    {view === "courses" && localCard("course")}
    {view === "lessons" && <p className="owner-hub-note" data-testid="author-label">{label ? `Tên hiển thị với học viên: ${label} (lấy từ hồ sơ giảng viên đã kích hoạt của bạn). Học viên chỉ thấy tên khi bạn có ít nhất một chứng chỉ được Owner nhận.` : "Chưa có tên hiển thị: tên chỉ hiện khi hồ sơ giảng viên của bạn đã được kích hoạt và có ít nhất một chứng chỉ được Owner nhận."}</p>}
    {busy && <p role="status">Đang đối chiếu với máy chủ…</p>}
    {error && !writingNew && <p className="owner-error" role="alert">{error}</p>}
    {notice && <p className="owner-success" role="status">{notice}</p>}
    {stale && <p className="owner-inline-warning" role="alert">Cần tải lại trước khi lưu tiếp. <button type="button" onClick={() => { setError(""); void (async () => { await loadList(); if (version) await open(version.item_id); })(); }}>Tải lại</button></p>}

    {view === "lessons" && <div className={`owner-split${workOpen ? " is-open" : ""}${lessonWork ? " is-wizard" : ""}`}>
      <div className="owner-split-list">
        {rows && lessons.length === 0 && !lessonWork && <p className="owner-hub-note">Bạn chưa có bài nào. Bấm “Soạn bài mới” để bắt đầu.</p>}
        {lessons.length > 0 && <>{filterBox}{listOf(lessons, "Bài của tôi")}</>}
      </div>
      {work}
    </div>}

    {view === "courses" && <div className={`owner-split${workOpen ? " is-open" : ""}${courseWork ? " is-wizard" : ""}`}>
      <div className="owner-split-list">
        {rows && (lessons.length === 0 ? <p className="owner-hub-note">Cần có ít nhất một bài video trước khi tạo khóa.</p>
          : courses.length === 0 && !courseWork ? <p className="owner-hub-note">Bạn chưa có khóa nào.</p> : null)}
        {courses.length > 0 && <>{filterBox}{listOf(courses, "Khóa của tôi")}</>}
      </div>
      {work}
    </div>}

    {view === "readings" && <div className={`owner-split${workOpen ? " is-open" : ""}${readingWork ? " is-wizard" : ""}`}>
      <div className="owner-split-list">
        {rows && readings.length === 0 && !readingWork && <p className="owner-hub-note">{canWriteReading ? "Bạn chưa có bài đọc nào. Bấm “Bài đọc mới” để bắt đầu." : "Chưa có bài đọc nào được giao cho bạn."}</p>}
        {readings.length > 0 && <>{filterBox}{listOf(readings, "Bài đọc của tôi")}</>}
      </div>
      {work}
    </div>}

    {view === "tracking" && rows && <>
      {!tracking && <p className="owner-inline-warning" data-testid="tracking-unavailable">Máy chủ chưa trả dữ liệu theo dõi (cần bản cập nhật máy chủ). Cột “Trên app” ghi “Chưa rõ” thay vì đoán.</p>}
      {rows.length === 0 ? <p className="owner-hub-note">Bạn chưa có bài hay khóa nào.</p>
        : <table className="owner-track-table" aria-label="Theo dõi bài và khóa"><thead><tr><th scope="col">Tên</th><th scope="col">Loại</th><th scope="col">Duyệt</th><th scope="col">Trên app</th><th scope="col">Gửi gần nhất</th></tr></thead>
          <tbody>{rows.map(r => { const sent = lastSent(r.item_id); return <tr key={r.item_id}>
            <th scope="row"><button type="button" disabled={busy} onClick={() => { onView(viewOf(r.kind)); void open(r.item_id, false, "tracking"); }}>{r.title}</button></th>
            <td>{r.kind === "course_group" ? "Khóa" : r.kind === "reading_unit" ? "Bài đọc" : "Bài"}</td><td>{reviewText(r)} · bản {r.seq}</td><td>{appText(r)}</td><td>{sent ? when(sent) : tracking ? "Chưa gửi" : "Chưa rõ"}</td></tr>; })}</tbody></table>}
    </>}
    {discardDialog}
  </section>;
}
