import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { getAccountBoundSupabaseClient } from "../backend/supabase";
import {
  emptyProfile, expertiseOptions, flaggedWords, languageOptions, maxSocialLinks, normalizeProfile, textLimits, textProblem, validProfile, validSocialLink,
  type TeacherProfile, type TextField,
} from "../../supabase/functions/_shared/teacherProfileContract";
import { youtubeIdFrom } from "./youtubeInput";
import { readPublicItems } from "../../supabase/functions/_shared/teacherCertificateContract";
import type { PublishedCertificate, PublishedTeacher } from "../../supabase/functions/_shared/contentManifestTypes";
import TeacherPageChecklist, { validPageStatus, type TeacherPageStatus } from "./TeacherPageChecklist";
const TeacherPagePreview = lazy(() => import("./TeacherPagePreview"));
import { ReadOnlyNote, ReadOnlyReason, READ_ONLY_REASON, readOnlyProps } from "./TeacherAgreementNotices";
import { announceAgreementRequired } from "./teacherAgreementApi";
import "./owner.css";
import "./teacher-wave-a.css";

// Wave B, slice B1 (Owner 29/11), fix B5 (Owner 1/12, canvas B5): the teacher writes their own profile. One button "Lưu hồ sơ":
// the draft is saved and, when it holds a display name and a tagline, sent to the Owner in the same server call (the waiting
// version is replaced by the newest). Learners keep seeing the approved version until the Owner approves a new one. The checklist
// at the top says whether the teacher page is shown and what is missing. Every state shown is what the server answered.
type Version = { seq: number; decision: "pending" | "approved" | "changes_requested" | "superseded"; submitted_at: string; decided_at: string | null; owner_note: string | null; payload?: TeacherProfile };
type ReadModel = { public_name: string | null; draft: { payload: TeacherProfile; revision: number } | null; shown: Version | null; pending: Version | null; versions: Version[] };
type Form = Omit<TeacherProfile, "yearsTeaching" | "introVideoId" | "socialLinks"> & { yearsTeaching: string; introVideo: string; socialLinks: string[] };

const fieldMeta: { id: TextField; label: string; hint: string; multiline: boolean }[] = [
  { id: "displayName", label: "Tên hiển thị", hint: "Tên học viên thấy trên bài học và trang giảng viên.", multiline: false },
  { id: "tagline", label: "Một câu giới thiệu", hint: "Một câu ngắn, ví dụ: “Yoga nhẹ cho người bận rộn.”", multiline: false },
  { id: "story", label: "Câu chuyện của bạn", hint: "Bạn đến với yoga thế nào, bạn dạy vì điều gì.", multiline: true },
  { id: "style", label: "Cách bạn dạy", hint: "Nhịp độ, cách hướng dẫn, điều học viên có thể mong đợi.", multiline: true },
  { id: "suitedFor", label: "Phù hợp với ai", hint: "Người mới, người ngồi nhiều, người muốn tập nhẹ…", multiline: true },
  { id: "cautions", label: "Lưu ý an toàn", hint: "Khi nào nên dừng lại hoặc hỏi ý kiến chuyên môn. Không hứa chữa bệnh.", multiline: true },
];
const decisionLabel: Record<Version["decision"], string> = { pending: "Chờ Owner duyệt", approved: "Owner đã duyệt", changes_requested: "Owner yêu cầu sửa", superseded: "Đã thay bằng bản sau" };
const errorText: Record<string, string> = {
  profile_conflict: "Hồ sơ vừa được lưu ở nơi khác. Trang đã tải lại bản mới nhất; hãy kiểm tra rồi lưu lại.",
  invalid_profile: "Có ô chưa hợp lệ. Kiểm tra các ô được đánh dấu.",
  active_teacher_required: "Tài khoản này chưa có quyền giảng viên đang hiệu lực.",
  // TM10: the server's agreement guard refused the save; the form keeps what was typed.
  media_agreement_required: READ_ONLY_REASON,
};
const day = (iso: string | null) => { if (!iso) return ""; const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(d); };
// What the server did after saving (fix B5). Every answer says the draft is saved; only "sent" reaches the Owner as a new version.
const sentText: Record<string, string> = {
  incomplete: "Đã lưu nháp. Thêm tên hiển thị và câu giới thiệu để gửi Owner.",
  sent: "Đã lưu và gửi Owner. Học viên chưa thấy thay đổi.",
  already_waiting: "Đã lưu. Bản này đã đến Owner trước đó và vẫn đang chờ duyệt.",
  withdrawn: "Đã lưu. Hồ sơ giống bản Owner đã duyệt, nên bản đang chờ được rút lại.",
  same_as_shown: "Đã lưu. Hồ sơ giống bản Owner đã duyệt, không cần gửi lại.",
  limit_reached: "Đã lưu nháp. Hôm nay bạn đã gửi đủ 10 bản; mai bấm Lưu hồ sơ để gửi tiếp.",
};
const toForm = (p: TeacherProfile): Form => ({ ...p, yearsTeaching: p.yearsTeaching === null ? "" : String(p.yearsTeaching), introVideo: p.introVideoId ?? "", socialLinks: p.socialLinks.slice() });
const validRead = (x: unknown): x is ReadModel => !!x && typeof x === "object" && Array.isArray((x as ReadModel).versions);

// Turns the form into the contract shape. Returns the problems per field when a value cannot be sent at all.
function fromForm(form: Form): { profile: TeacherProfile; problems: Record<string, string> } {
  const problems: Record<string, string> = {};
  const years = form.yearsTeaching.trim();
  const yearsValue = years === "" ? null : Number(years);
  if (yearsValue !== null && !(Number.isInteger(yearsValue) && yearsValue >= 0 && yearsValue <= 60)) problems.yearsTeaching = "Nhập số năm từ 0 đến 60, hoặc để trống.";
  const video = form.introVideo.trim();
  const videoId = video === "" ? null : youtubeIdFrom(video);
  if (video !== "" && !videoId) problems.introVideo = "Chưa nhận ra liên kết YouTube này.";
  const profile = normalizeProfile({
    displayName: form.displayName, tagline: form.tagline, story: form.story, style: form.style, suitedFor: form.suitedFor, cautions: form.cautions,
    yearsTeaching: problems.yearsTeaching ? null : yearsValue, languages: form.languages, expertise: form.expertise, introVideoId: videoId,
    socialLinks: form.socialLinks.map(l => l.trim()).filter(Boolean),
  });
  for (const f of fieldMeta) {
    const problem = textProblem(f.id, profile[f.id], false);
    if (problem === "too_long") problems[f.id] = `Tối đa ${textLimits[f.id]} ký tự.`;
    else if (problem === "markup") problems[f.id] = "Không dùng dấu < hoặc >.";
    else if (problem) problems[f.id] = "Nội dung chưa hợp lệ.";
  }
  profile.socialLinks.forEach((link, i) => { if (!validSocialLink(link)) problems[`social${i}`] = "Liên kết cần bắt đầu bằng https:// và dài tối đa 200 ký tự."; });
  return { profile, problems };
}

// Slice C4 (mock T4): the draft as the learner page would show it. Names the learner sees come from the form; verified follows the server's
// own answer; certificates are the ones the teacher ticked (text only, the file is not public until the Owner accepts).
function draftTeacher(profile: TeacherProfile, fallbackName: string, verified: boolean, certificates: PublishedCertificate[]): PublishedTeacher {
  return {
    ref: "t-000000000000", name: profile.displayName || fallbackName || "Tên của bạn", tagline: profile.tagline || "Chưa có câu giới thiệu. Thêm ở ô “Một câu giới thiệu”.",
    story: profile.story, style: profile.style, suited_for: profile.suitedFor, cautions: profile.cautions, years_teaching: profile.yearsTeaching,
    languages: profile.languages, expertise: profile.expertise, intro_video_id: profile.introVideoId, verified, verified_month: null, portrait: null,
    ...(certificates.length ? { certificates } : {}),
  };
}
// Slice C4 (plan item "trang đầy đủ"): a soft meter, never a gate. Each missing item says how it helps the learner.
export function completeness(profile: TeacherProfile, portrait: string, shownCertificates: number): { done: number; total: number; rows: { ok: boolean; label: string; why: string }[] } {
  const rows = [
    { ok: portrait === "approved", label: "Ảnh chân dung", why: "Khuôn mặt giúp học viên tin người dạy." },
    { ok: shownCertificates > 0, label: "Chứng chỉ hiện cho học viên", why: "Học viên thấy bạn được đào tạo ở đâu." },
    { ok: profile.introVideoId !== null, label: "Video giới thiệu", why: "Học viên nghe giọng và nhịp dạy của bạn trước khi tập." },
    { ok: profile.suitedFor.trim() !== "", label: "Phù hợp với ai", why: "Học viên biết ngay bài có hợp với mình không." },
    { ok: profile.cautions.trim() !== "", label: "Lưu ý an toàn", why: "Người ngại tập sai thấy bạn quan tâm tới an toàn." },
    { ok: profile.story.trim() !== "", label: "Câu chuyện của bạn", why: "Học viên hiểu vì sao bạn dạy." },
    { ok: profile.style.trim() !== "", label: "Cách bạn dạy", why: "Học viên biết nhịp độ và cách hướng dẫn." },
  ];
  return { done: rows.filter(r => r.ok).length, total: rows.length, rows };
}

// `readOnly` (TM10 N13, Owner 21/12): part A is not held. The fields stay readable and focusable (readOnly, not disabled); saving is off with the reason.
const WHY = "tma-why-profile";
export default function TeacherProfilePanel({ userId, onOpenCourses, readOnly = false }: { userId: string; onOpenCourses?: () => void; readOnly?: boolean }) {
  const [model, setModel] = useState<ReadModel | null>(null);
  const [loadFailed, setLoadFailed] = useState("");
  const [form, setForm] = useState<Form>(() => toForm(emptyProfile()));
  const [revision, setRevision] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [status, setStatus] = useState<TeacherPageStatus | null>(null);
  const [statusFailed, setStatusFailed] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [shownCerts, setShownCerts] = useState<PublishedCertificate[] | null>(null);
  const account = useRef(userId); account.current = userId;

  const invoke = useCallback(async (body: Record<string, unknown>): Promise<{ data: Record<string, unknown> | null; code: string }> => {
    const actor = userId;
    try {
      const client = await getAccountBoundSupabaseClient(actor);
      const { data, error: failure } = await client.functions.invoke("owner-control-plane", { body });
      if (account.current !== actor) return { data: null, code: "stale" };
      if (failure) {
        let code = "";
        const response = (failure as { context?: unknown }).context;
        if (response instanceof Response) { try { code = (await response.clone().json()).error ?? ""; } catch { /* unknown */ } }
        announceAgreementRequired(code);
        return { data: null, code };
      }
      return { data: data && typeof data === "object" ? data as Record<string, unknown> : null, code: "" };
    } catch { return { data: null, code: "network" }; }
  }, [userId]);

  const load = useCallback(async () => {
    const { data, code } = await invoke({ action: "profile_read" });
    if (code === "stale") return;
    if (!validRead(data)) { setLoadFailed(errorText[code] ?? "Chưa tải được hồ sơ. Kiểm tra mạng rồi thử lại."); return; }
    setLoadFailed("");
    setModel(data);
    const start = data.draft?.payload ?? data.shown?.payload ?? emptyProfile();
    setForm(toForm(start)); setRevision(data.draft?.revision ?? 0); setDirty(false); setProblems({});
  }, [invoke]);
  useEffect(() => { setModel(null); void load(); }, [load]);

  const edit = (patch: Partial<Form>) => {
    if (readOnly) return; setForm(f => ({ ...f, ...patch })); setDirty(true); setNotice(""); };
  const toggle = (key: "languages" | "expertise", id: string) => {
    if (readOnly) return;
    setForm(f => ({ ...f, [key]: f[key].includes(id) ? f[key].filter(x => x !== id) : f[key].concat(id) }));
    setDirty(true); setNotice("");
  };

  const loadStatus = useCallback(async () => {
    setStatusFailed(false); setStatus(null);
    const { data, code } = await invoke({ action: "profile_status" });
    if (code === "stale") return;
    if (validPageStatus(data?.status)) setStatus(data!.status as TeacherPageStatus); else setStatusFailed(true);
  }, [invoke]);
  useEffect(() => { void loadStatus(); }, [loadStatus]);

  // The ticked certificates, read only when the learner preview opens or the meter needs them; failure just leaves the preview without them.
  const loadShown = useCallback(async () => {
    const { data, code } = await invoke({ action: "certificate_public_read" });
    if (code === "stale") return;
    const items = data ? readPublicItems(data.items) : null;
    const month = new Date().toISOString().slice(0, 7);
    setShownCerts(items ? items.filter(i => i.show).map(i => ({ title: i.line.title, issuer: i.line.issuer, year: i.line.year, month_seen: i.line.month_seen ?? month,
      ...(i.line.verify_url ? { verify_url: i.line.verify_url } : {}), file: i.certificate_id, kind: i.line.kind })) : []);
  }, [invoke]);
  useEffect(() => { void loadShown(); }, [loadShown]);

  // Saves, and sends when complete, in one call. A failed save keeps the text in the form and says so under the button.
  const onSave = async () => {
    if (busy || readOnly) return;
    const { profile, problems: found } = fromForm(form);
    setProblems(found); setError(""); setNotice("");
    if (Object.keys(found).length > 0 || !validProfile(profile, false)) { setError("Có ô chưa hợp lệ. Kiểm tra các ô được đánh dấu."); return; }
    setBusy(true);
    try {
      const { data, code } = await invoke({ action: "profile_save_send", payload: profile, expectedRevision: revision });
      const receipt = data?.receipt as { revision?: unknown; sent?: unknown } | undefined;
      if (receipt && Number.isInteger(receipt.revision) && typeof receipt.sent === "string" && sentText[receipt.sent]) {
        setNotice(sentText[receipt.sent]);
        await load(); void loadStatus();
        return;
      }
      if (code === "stale") return;
      setError(errorText[code] ?? "Chưa xác định hồ sơ đã được lưu hay chưa. Tải lại trang để đối chiếu trước khi lưu tiếp.");
      if (code === "profile_conflict") await load();
    } finally { setBusy(false); }
  };

  if (loadFailed && !model) return <section className="owner-panel" aria-label="Hồ sơ của tôi"><p className="owner-error" role="alert">{loadFailed}</p>
    <button type="button" className="tw-button" onClick={() => void load()}>Thử lại</button></section>;
  if (!model) return <p role="status">Đang tải hồ sơ…</p>;

  const { profile: current } = fromForm(form);
  const flagged = flaggedWords(current);
  const meter = completeness(current, status?.portrait ?? "none", shownCerts?.length ?? 0);

  return <section className="owner-panel teacher-profile" aria-label="Hồ sơ của tôi">
    <div className="owner-panel-heading"><div><span className="owner-kicker">HỒ SƠ CỦA TÔI</span><h2>Học viên thấy gì về bạn</h2></div></div>
    {readOnly && <ReadOnlyNote page="profile" />}

    <TeacherPageChecklist status={status} failed={statusFailed} onRetry={() => void loadStatus()} onOpenCourses={onOpenCourses} audience="teacher" />
    <div className="tpp-meter" data-testid="profile-completeness">
      <p className="tw-hint"><b>Trang đầy đủ {meter.done}/{meter.total}</b>. Không bắt buộc và không chặn việc gửi; mỗi mục giúp học viên hiểu bạn hơn.</p>
      <ul>{meter.rows.map(r => <li key={r.label}><b aria-hidden="true">{r.ok ? "✓" : "–"}</b><span><span className="tw-sr">{r.ok ? "Xong · " : "Chưa có · "}</span>{r.label}{r.ok ? "" : ` — ${r.why}`}</span></li>)}</ul>
    </div>
    <div className="teacher-profile-actions"><button type="button" className="tw-button" aria-expanded={previewOpen} onClick={() => { setPreviewOpen(v => !v); void loadShown(); }}>{previewOpen ? "Ẩn bản xem thử" : "Xem trang như học viên"}</button></div>
    {previewOpen && <Suspense fallback={<p role="status">Đang mở bản xem thử…</p>}>
      <TeacherPagePreview teacher={draftTeacher(current, model.public_name ?? "", status?.verified ?? false, shownCerts ?? [])} /></Suspense>}
    <p className="tw-note" data-testid="profile-name-note">{model.shown
      ? `Tên trên bài học hiện là “${model.public_name ?? model.shown.payload?.displayName ?? ""}” (theo bản ${model.shown.seq} Owner đã duyệt).`
      : `Tên trên bài học hiện là “${model.public_name ?? "chưa có"}” (tên Owner đặt khi mời). Khi Owner duyệt hồ sơ, tên hiển thị của bạn sẽ thay thế.`}</p>

    {fieldMeta.map(f => {
      const value = form[f.id];
      const id = `profile-${f.id}`;
      return <div className="tw-field teacher-profile-field" key={f.id}>
        <label htmlFor={id}>{f.label}{(f.id === "displayName" || f.id === "tagline") ? " *" : ""}</label>
        <span className="tw-hint" id={`${id}-hint`}>{f.hint}</span>
        {f.multiline
          ? <textarea id={id} aria-describedby={`${id}-hint`} rows={f.id === "story" ? 6 : 3} maxLength={textLimits[f.id]} disabled={busy} readOnly={readOnly} value={value} onChange={e => edit({ [f.id]: e.target.value } as Partial<Form>)} />
          : <input id={id} aria-describedby={`${id}-hint`} maxLength={textLimits[f.id]} disabled={busy} readOnly={readOnly} value={value} onChange={e => edit({ [f.id]: e.target.value } as Partial<Form>)} />}
        <span className="tw-hint tw-small">{value.length}/{textLimits[f.id]}</span>
        {problems[f.id] && <span className="owner-error" role="alert">{problems[f.id]}</span>}
      </div>;
    })}

    <div className="tw-field teacher-profile-field">
      <span className="tw-label-row"><b>Chuyên môn</b></span>
      <span className="tw-hint">Chọn những gì bạn dạy. Danh sách do Owner chốt.</span>
      <div className="tw-chips" role="group" aria-label="Chuyên môn">{expertiseOptions.map(o =>
        <button key={o.id} type="button" aria-pressed={form.expertise.includes(o.id)} disabled={busy} {...readOnlyProps(readOnly, WHY)} onClick={() => toggle("expertise", o.id)}>{o.label}</button>)}</div>
    </div>
    <div className="tw-field teacher-profile-field">
      <span className="tw-label-row"><b>Ngôn ngữ dạy *</b></span>
      <div className="tw-chips" role="group" aria-label="Ngôn ngữ dạy">{languageOptions.map(o =>
        <button key={o.id} type="button" aria-pressed={form.languages.includes(o.id)} disabled={busy} {...readOnlyProps(readOnly, WHY)} onClick={() => toggle("languages", o.id)}>{o.label}</button>)}</div>
    </div>
    <div className="tw-row">
      <div className="tw-field teacher-profile-field"><label htmlFor="profile-years">Số năm dạy</label>
        <input id="profile-years" className="tw-input-short" inputMode="numeric" disabled={busy} readOnly={readOnly} value={form.yearsTeaching} onChange={e => edit({ yearsTeaching: e.target.value })} />
        {problems.yearsTeaching && <span className="owner-error" role="alert">{problems.yearsTeaching}</span>}</div>
      <div className="tw-field teacher-profile-field"><label htmlFor="profile-video">Video giới thiệu (YouTube, không bắt buộc)</label>
        <input id="profile-video" disabled={busy} readOnly={readOnly} value={form.introVideo} placeholder="https://www.youtube.com/watch?v=…" onChange={e => edit({ introVideo: e.target.value })} />
        {problems.introVideo && <span className="owner-error" role="alert">{problems.introVideo}</span>}</div>
    </div>
    <div className="tw-field teacher-profile-field">
      <span className="tw-label-row"><b>Liên kết (tối đa {maxSocialLinks})</b></span>
      <span className="tw-hint">Trang cá nhân, kênh YouTube hoặc studio của bạn. Chỉ liên kết https://.</span>
      {Array.from({ length: maxSocialLinks }, (_, i) => <span key={i} className="tw-field">
        <input aria-label={`Liên kết ${i + 1}`} disabled={busy} readOnly={readOnly} maxLength={200} value={form.socialLinks[i] ?? ""}
          onChange={e => { const links = form.socialLinks.slice(); while (links.length <= i) links.push(""); links[i] = e.target.value; edit({ socialLinks: links }); }} />
        {problems[`social${i}`] && <span className="owner-error" role="alert">{problems[`social${i}`]}</span>}
      </span>)}
    </div>

    {flagged.length > 0 && <p className="tw-note" data-testid="profile-reminder">Hồ sơ có từ dễ hiểu thành lời hứa chữa trị: <b>{flagged.join(", ")}</b>. MCY không hứa chữa bệnh; Owner sẽ được nhắc xem kỹ các từ này.</p>}
    <div className="teacher-profile-actions">
      <span className="tw-hint">Lưu xong, hồ sơ tự đến Owner. Học viên vẫn thấy bản đã duyệt cho tới khi Owner duyệt bản mới. Sửa tiếp thì bản đang chờ được thay bằng bản mới nhất.</span>
      <button type="button" className="owner-primary" disabled={busy} {...readOnlyProps(readOnly, WHY)} onClick={() => void onSave()}>{busy ? "Đang lưu…" : "Lưu hồ sơ"}</button>
      {readOnly && <ReadOnlyReason id={WHY} />}
    </div>
    {error && <p className="owner-error" role="alert">{error}</p>}
    {notice && <p className="owner-success" role="status">{notice}</p>}
    {dirty && <p className="tw-hint">Có thay đổi chưa lưu.</p>}

    {model.versions.length > 0 && <section aria-label="Các bản đã gửi" className="teacher-profile-history"><h3>Các bản đã gửi</h3><ul>{model.versions.map(v =>
      <li key={v.seq}><b>Bản {v.seq}</b> · {decisionLabel[v.decision]} · gửi {day(v.submitted_at)}{v.decided_at ? ` · quyết định ${day(v.decided_at)}` : ""}
        {v.owner_note ? <><br /><small>Owner: {v.owner_note}</small></> : null}</li>)}</ul></section>}
  </section>;
}
