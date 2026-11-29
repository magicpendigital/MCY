import { useCallback, useEffect, useState } from "react";
import { badgeLine } from "../../supabase/functions/_shared/teacherCertificateContract";
import { useControlPlane } from "./useControlPlane";

// Wave B, slice B2 (Owner 29/11): the Owner opens a teacher's certificate file (5-minute link, each view audited), then accepts it
// with one sentence on what was checked (only the Owner sees it), does not accept it with a note the teacher sees, or revokes it.
// The badge line says why the verify badge is on or off; learners see the badge only from slice B3.
type Item = { id: string; title: string; issuer: string; issued_year: number; verify_url: string; mime: string; size_bytes: number;
  status: "pending" | "accepted" | "not_accepted" | "revoked"; uploaded_at: string | null; decided_at: string | null; teacher_note: string; owner_note: string };
type Model = { items: Item[]; badge: { on: boolean; accepted: number; profile_approved: boolean } };

const statusLabel: Record<Item["status"], string> = { pending: "Chờ xem", accepted: "Đã nhận", not_accepted: "Không nhận", revoked: "Đã thu hồi" };
const errorText: Record<string, string> = {
  certificate_conflict: "Chứng chỉ vừa đổi trạng thái (giảng viên xóa hoặc đã có quyết định). Danh sách đã tải lại.",
  certificate_not_found: "Chứng chỉ không còn. Danh sách đã tải lại.",
  invalid_decision: "Nhận chứng chỉ cần một câu ghi điều bạn đã kiểm (tối đa 500 ký tự); không nhận cần lời nhắn cho giảng viên (tối đa 1000 ký tự). Không dùng dấu < hoặc >.",
  self_review_not_allowed: "Không thể tự duyệt chứng chỉ của chính mình.",
  owner_access_required: "Chỉ Owner mới xem được chứng chỉ.",
  certificate_storage_unavailable: "Kho tệp đang bận. Thử lại sau ít phút.",
};
const validModel = (x: unknown): x is Model => !!x && typeof x === "object" && Array.isArray((x as Model).items) && !!(x as Model).badge;
const size = (n: number) => n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
const kind = (m: string) => m === "application/pdf" ? "PDF" : m === "image/png" ? "PNG" : "JPG";

export default function OwnerCertificatesReview({ userId, teacherId, onChanged }: { userId: string; teacherId: string; onChanged: () => void }) {
  const { invoke } = useControlPlane(userId);
  const [model, setModel] = useState<Model | null>(null);
  const [loadError, setLoadError] = useState("");
  const [open, setOpen] = useState<{ id: string; mode: "accepted" | "not_accepted" | "revoked" } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const { data, code } = await invoke({ action: "owner_certificates_read", teacherId });
    if (code === "stale") return;
    if (!validModel(data)) { setLoadError(errorText[code] ?? "Chưa đọc được chứng chỉ. Thử lại."); return; }
    setLoadError(""); setModel(data);
  }, [invoke, teacherId]);
  useEffect(() => { setModel(null); void load(); }, [load]);

  const view = async (item: Item) => {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const { data, code } = await invoke({ action: "certificate_open", certificateId: item.id });
      if (code === "stale") return;
      if (typeof data?.url !== "string") { setError(errorText[code] ?? "Chưa mở được tệp. Thử lại."); if (code === "certificate_not_found") await load(); return; }
      window.open(data.url, "_blank", "noopener,noreferrer");
      setNotice("Đã mở tệp trong thẻ mới. Link chỉ dùng được 5 phút; lượt xem đã được ghi lại.");
    } finally { setBusy(false); }
  };

  const decide = async () => {
    if (!open || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { data, code } = await invoke({ action: "owner_certificate_decide", teacherId, certificateId: open.id, decision: open.mode, note: note.trim() });
      if (code === "stale") return;
      if (data?.receipt) {
        const on = (data.receipt as { badge?: { on?: boolean } }).badge?.on;
        setNotice(`${open.mode === "accepted" ? "Đã nhận chứng chỉ." : open.mode === "not_accepted" ? "Đã báo giảng viên chứng chỉ chưa được nhận." : "Đã thu hồi chứng chỉ."} Nhãn xác minh hiện ${on ? "bật" : "tắt"}.`);
        setOpen(null); setNote(""); onChanged(); await load(); return;
      }
      setError(errorText[code] ?? "Chưa xác định quyết định đã được lưu hay chưa. Tải lại để đối chiếu trước khi bấm lại.");
      if (code === "certificate_conflict" || code === "certificate_not_found" || !errorText[code]) { setOpen(null); await load(); }
    } finally { setBusy(false); }
  };

  const noteRequired = open?.mode === "accepted" || open?.mode === "not_accepted";
  return <section className="owner-profile-certificates" aria-label="Chứng chỉ">
    <h4>Chứng chỉ</h4>
    {loadError && !model ? <p className="owner-error" role="alert">{loadError}</p> : !model ? <p role="status">Đang đọc chứng chỉ…</p> : <>
      <p className="owner-attention-note" data-testid="owner-badge-line">{badgeLine(model.badge)}</p>
      {model.items.length === 0 ? <p className="owner-muted">Giảng viên chưa gửi chứng chỉ nào.</p> : <ul className="owner-cert-list">{model.items.map(item =>
        <li key={item.id} data-testid="owner-cert-row">
          <div><b>{item.title}</b> · {item.issued_year} · {item.issuer} <span className="owner-muted">({kind(item.mime)}, {size(item.size_bytes)})</span>
            <span className={`owner-cert-status is-${item.status}`}>{statusLabel[item.status]}</span></div>
          {item.owner_note && <small>Bạn đã ghi: “{item.owner_note}”</small>}
          {item.status === "not_accepted" && item.teacher_note && <small>Đã nhắn giảng viên: “{item.teacher_note}”</small>}
          <div className="owner-hub-actions">
            <button type="button" disabled={busy} onClick={() => void view(item)}>Xem tệp (link 5 phút)</button>
            {item.verify_url && <a href={item.verify_url} target="_blank" rel="noopener noreferrer">Mở link kiểm tra</a>}
            {item.status === "pending" && <>
              <button type="button" disabled={busy} onClick={() => { setOpen({ id: item.id, mode: "not_accepted" }); setNote(""); }}>Không nhận</button>
              <button type="button" className="owner-primary" disabled={busy} onClick={() => { setOpen({ id: item.id, mode: "accepted" }); setNote(""); }}>Nhận chứng chỉ</button></>}
            {item.status === "accepted" && <button type="button" disabled={busy} onClick={() => { setOpen({ id: item.id, mode: "revoked" }); setNote(""); }}>Thu hồi</button>}
          </div>
          {open?.id === item.id && <div className="owner-profile-decide">
            <label className="owner-field">{open.mode === "accepted" ? "Bạn đã kiểm điều gì?" : open.mode === "not_accepted" ? "Lời nhắn cho giảng viên" : "Lý do thu hồi (không bắt buộc)"}
              <small>{open.mode === "not_accepted" ? "Giảng viên sẽ thấy lời nhắn này." : "Chỉ Owner thấy; không gửi cho giảng viên, không hiện cho học viên."}</small>
              <textarea maxLength={open.mode === "not_accepted" ? 1000 : 500} disabled={busy} value={note} onChange={e => setNote(e.target.value)} /></label>
            <div className="owner-hub-actions">
              <button type="button" disabled={busy} onClick={() => setOpen(null)}>Hủy</button>
              <button type="button" className="owner-primary" disabled={busy || (noteRequired && !note.trim())} onClick={() => void decide()}>
                {open.mode === "accepted" ? "Xác nhận nhận" : open.mode === "not_accepted" ? "Gửi: không nhận" : "Xác nhận thu hồi"}</button>
            </div>
          </div>}
        </li>)}</ul>}
    </>}
    {error && <p className="owner-error" role="alert">{error}</p>}
    {notice && <p className="owner-success" role="status">{notice}</p>}
  </section>;
}
