import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { getAccountBoundSupabaseClient } from "../backend/supabase";
import TeacherPageChecklist, { validPageStatus, type TeacherPageStatus } from "./TeacherPageChecklist";
import { expertiseLabel, flaggedWords, languageLabel, type TeacherProfile } from "../../supabase/functions/_shared/teacherProfileContract";

// Wave B, slice B1 (Owner 29/11): the Owner reads a teacher's profile version, compares it with the version in use and decides.
// Approving changes only the teacher's name on lessons for now; the learner profile page comes in slice B3. The reminder words
// are a prompt to read carefully, never an automatic block. Internal notes are the Owner's own and never reach the teacher.
const OwnerCertificatesReview = lazy(() => import("./OwnerCertificatesReview"));
const OwnerPortraitReview = lazy(() => import("./OwnerPortraitReview"));

type Version = { seq: number; decision: string; submitted_at: string; decided_at: string | null; owner_note: string | null; payload?: TeacherProfile };
type Model = { public_name: string | null; shown: Version | null; pending: Version | null; versions: Version[];
  internal: { owner_note: string; invite_reason: string; revision: number; updated_at: string | null } };

const rows: { label: string; value: (p: TeacherProfile) => string }[] = [
  { label: "Tên hiển thị", value: p => p.displayName },
  { label: "Một câu giới thiệu", value: p => p.tagline },
  { label: "Câu chuyện", value: p => p.story },
  { label: "Cách dạy", value: p => p.style },
  { label: "Phù hợp với ai", value: p => p.suitedFor },
  { label: "Lưu ý an toàn", value: p => p.cautions },
  { label: "Số năm dạy", value: p => p.yearsTeaching === null ? "" : String(p.yearsTeaching) },
  { label: "Ngôn ngữ", value: p => p.languages.map(languageLabel).join(", ") },
  { label: "Chuyên môn", value: p => p.expertise.map(expertiseLabel).join(", ") },
  { label: "Video giới thiệu", value: p => p.introVideoId ? `https://www.youtube.com/watch?v=${p.introVideoId}` : "" },
  { label: "Liên kết", value: p => p.socialLinks.join("\n") },
];
const decisionLabel: Record<string, string> = { pending: "Chờ duyệt", approved: "Đã duyệt", changes_requested: "Yêu cầu sửa", superseded: "Đã thay bằng bản sau" };
const errorText: Record<string, string> = {
  profile_conflict: "Giảng viên vừa gửi bản mới hoặc bản này đã được quyết định. Trang đã tải lại.",
  self_review_not_allowed: "Không thể tự duyệt hồ sơ của chính mình.",
  owner_access_required: "Chỉ Owner mới duyệt được hồ sơ giảng viên.",
  teacher_not_found: "Không tìm thấy giảng viên này.",
  invalid_decision: "Yêu cầu sửa cần một ghi chú (1–1000 ký tự).",
  invalid_note: "Ghi chú nội bộ tối đa 2000 ký tự; lý do mời tối đa 500 ký tự và không dùng dấu < hoặc >.",
};
const day = (iso: string | null) => { if (!iso) return ""; const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(d); };
const validModel = (x: unknown): x is Model => !!x && typeof x === "object" && Array.isArray((x as Model).versions) && !!(x as Model).internal;

export default function TeacherProfileReview({ userId, teacherId, label, onChanged, onClose }: { userId: string; teacherId: string; label: string; onChanged: () => void; onClose: () => void }) {
  const [model, setModel] = useState<Model | null>(null);
  const [loadError, setLoadError] = useState("");
  const [note, setNote] = useState("");
  const [ownerNote, setOwnerNote] = useState("");
  const [inviteReason, setInviteReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [status, setStatus] = useState<TeacherPageStatus | null>(null);
  const [statusFailed, setStatusFailed] = useState(false);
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
        return { data: null, code };
      }
      return { data: data && typeof data === "object" ? data as Record<string, unknown> : null, code: "" };
    } catch { return { data: null, code: "network" }; }
  }, [userId]);

  const load = useCallback(async () => {
    const { data, code } = await invoke({ action: "owner_profile_read", teacherId });
    if (code === "stale") return;
    if (!validModel(data)) { setLoadError(errorText[code] ?? "Chưa đọc được hồ sơ. Thử lại."); return; }
    setLoadError(""); setModel(data); setNote("");
    setOwnerNote(data.internal.owner_note); setInviteReason(data.internal.invite_reason);
  }, [invoke, teacherId]);
  useEffect(() => { setModel(null); void load(); }, [load]);
  // Fix B5 (canvas B5): the same four rows the teacher sees, so the Owner knows why a teacher page is not shown yet.
  const loadStatus = useCallback(async () => {
    setStatusFailed(false); setStatus(null);
    const { data, code } = await invoke({ action: "owner_profile_status", teacherId });
    if (code === "stale") return;
    if (validPageStatus(data?.status)) setStatus(data!.status as TeacherPageStatus); else setStatusFailed(true);
  }, [invoke, teacherId]);
  useEffect(() => { void loadStatus(); }, [loadStatus]);

  const decide = async (decision: "approved" | "changes_requested") => {
    if (!model?.pending || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const seq = model.pending.seq;
      const { data, code } = await invoke({ action: "owner_profile_decide", teacherId, seq, decision, note: note.trim() || null });
      if (data?.receipt) {
        setNotice(decision === "approved" ? `Đã duyệt bản ${seq}. Tên trên bài học đã đổi.` : `Đã gửi yêu cầu sửa bản ${seq} cho giảng viên.`);
        onChanged(); await load(); void loadStatus(); return;
      }
      if (code === "stale") return;
      setError(errorText[code] ?? "Chưa xác định quyết định đã được lưu hay chưa. Tải lại để đối chiếu trước khi bấm lại.");
      if (code === "profile_conflict" || !errorText[code]) await load();
    } finally { setBusy(false); }
  };

  const saveInternal = async () => {
    if (!model || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { data, code } = await invoke({ action: "owner_internal_save", teacherId, ownerNote, inviteReason: inviteReason.trim(), expectedRevision: model.internal.revision });
      if (data?.receipt) { setNotice("Đã lưu ghi chú nội bộ."); await load(); return; }
      if (code === "stale") return;
      setError(code === "profile_conflict" ? "Ghi chú vừa được lưu ở nơi khác. Trang đã tải lại bản mới nhất; hãy nhập lại thay đổi của bạn."
        : errorText[code] ?? "Chưa xác định ghi chú đã được lưu hay chưa. Tải lại để đối chiếu.");
      if (code === "profile_conflict") await load();
    } finally { setBusy(false); }
  };

  const heading = <div className="owner-panel-heading"><div><span className="owner-kicker">HỒ SƠ GIẢNG VIÊN</span><h3>{label}</h3></div>
    <div className="owner-hub-actions"><button type="button" onClick={onClose}>Đóng</button></div></div>;
  if (loadError && !model) return <section className="owner-panel owner-profile-review" aria-label={`Hồ sơ ${label}`}>{heading}<p className="owner-error" role="alert">{loadError}</p></section>;
  if (!model) return <p role="status">Đang mở hồ sơ…</p>;

  const pending = model.pending?.payload ?? null, shown = model.shown?.payload ?? null;
  const viewing = pending ?? shown;
  const flagged = pending ? flaggedWords(pending) : [];
  const changes = pending ? rows.filter(r => r.value(pending) !== (shown ? r.value(shown) : "")).length : 0;

  return <section className="owner-panel owner-profile-review" aria-label={`Hồ sơ ${label}`}>
    {heading}
    <p>{model.pending ? `Bản ${model.pending.seq} chờ duyệt · gửi ${day(model.pending.submitted_at)}` : "Không có bản nào chờ duyệt."}
      {model.shown ? ` Đang dùng bản ${model.shown.seq}.` : " Chưa có bản nào được duyệt."} Tên trên bài học: “{model.public_name ?? "chưa có"}”.</p>
    <TeacherPageChecklist status={status} failed={statusFailed} onRetry={() => void loadStatus()} audience="owner" />
    {flagged.length > 0 && <p className="owner-attention-note" data-testid="review-reminder">Nhắc đọc kỹ: bản này có từ <b>{flagged.join(", ")}</b>. MCY không hứa chữa bệnh; nếu câu chữ thành lời hứa, hãy yêu cầu sửa.</p>}

    {viewing ? <table className="owner-profile-diff"><thead><tr><th scope="col">Mục</th>{pending && <th scope="col">Bản đang dùng</th>}<th scope="col">{pending ? `Bản ${model.pending!.seq} (mới)` : `Bản ${model.shown!.seq}`}</th></tr></thead>
      <tbody>{rows.map(r => {
        const next = r.value(viewing), before = shown ? r.value(shown) : "";
        const changed = !!pending && next !== before;
        return <tr key={r.label} className={changed ? "is-changed" : undefined}><th scope="row">{r.label}{changed && <small> · đã đổi</small>}</th>
          {pending && <td>{before || <span className="owner-muted">—</span>}</td>}<td>{next || <span className="owner-muted">—</span>}</td></tr>;
      })}</tbody></table> : <p>Giảng viên chưa gửi hồ sơ.</p>}
    {pending && <p><small>{changes === 0 ? "Không có mục nào khác bản đang dùng." : `${changes} mục khác bản đang dùng.`}</small></p>}

    {model.pending && <div className="owner-profile-decide">
      <label className="owner-field">Ghi chú cho giảng viên <small>Bắt buộc khi yêu cầu sửa; giảng viên sẽ thấy ghi chú này.</small>
        <textarea maxLength={1000} disabled={busy} value={note} onChange={e => setNote(e.target.value)} /></label>
      <div className="owner-hub-actions">
        <button type="button" disabled={busy || !note.trim()} onClick={() => void decide("changes_requested")}>Yêu cầu sửa</button>
        <button type="button" className="owner-primary" disabled={busy} onClick={() => void decide("approved")}>Duyệt bản {model.pending.seq}</button>
      </div>
    </div>}

    <section className="owner-profile-internal" aria-label="Ghi chú nội bộ"><h4>Chỉ Owner thấy</h4>
      <label className="owner-field">Ghi chú Owner <small>Không gửi cho giảng viên, không hiện cho học viên.</small>
        <textarea maxLength={2000} disabled={busy} value={ownerNote} onChange={e => setOwnerNote(e.target.value)} /></label>
      <label className="owner-field">Vì sao MCY mời giảng viên này <small>Lưu nội bộ lúc này; dự kiến hiện trên trang giảng viên ở bước sau (B3) sau khi Owner xem lại.</small>
        <textarea maxLength={500} disabled={busy} value={inviteReason} onChange={e => setInviteReason(e.target.value)} /></label>
      <div className="owner-hub-actions"><button type="button" disabled={busy || (ownerNote === model.internal.owner_note && inviteReason === model.internal.invite_reason)} onClick={() => void saveInternal()}>Lưu ghi chú nội bộ</button></div>
      {model.internal.updated_at && <p><small>Lưu lần cuối {day(model.internal.updated_at)}</small></p>}
    </section>

    <Suspense fallback={<p role="status">Đang đọc ảnh…</p>}><OwnerPortraitReview userId={userId} teacherId={teacherId} onChanged={onChanged} /></Suspense>
    <Suspense fallback={<p role="status">Đang đọc chứng chỉ…</p>}><OwnerCertificatesReview userId={userId} teacherId={teacherId} onChanged={onChanged} /></Suspense>

    {error && <p className="owner-error" role="alert">{error}</p>}
    {notice && <p className="owner-success" role="status">{notice}</p>}
    {model.versions.length > 0 && <details><summary>Lịch sử ({model.versions.length} bản)</summary><ul>{model.versions.map(v =>
      <li key={v.seq}>Bản {v.seq} · {decisionLabel[v.decision] ?? v.decision} · gửi {day(v.submitted_at)}{v.owner_note ? ` · “${v.owner_note}”` : ""}</li>)}</ul></details>}
  </section>;
}
