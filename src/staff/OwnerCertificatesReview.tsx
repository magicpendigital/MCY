import { useCallback, useEffect, useState } from "react";
import { badgeLine, readPublicItems, type CertificatePublicState, type PublicCertificateItem } from "../../supabase/functions/_shared/teacherCertificateContract";
import { useControlPlane } from "./useControlPlane";
import "./teacher-certificates-public.css";

// Wave B, slice B2 (Owner 29/11): the Owner opens a teacher's certificate file (5-minute link, each view audited), then accepts it
// with one sentence on what was checked (only the Owner sees it), does not accept it with a note the teacher sees, or revokes it.
// The badge line says why the verify badge is on or off. Slice C (Owner 2/12): when the teacher ticked "show on my page" the Owner sees the exact
// line and file learners would get, and can accept without letting it show publicly, or block / unblock it later. Blocking is recorded before accepting.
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
const publicStateLabel: Record<CertificatePublicState, string> = {
  unavailable: "Chưa dùng được", off: "Giảng viên chưa bật hiện", blocked: "Đã chặn hiện công khai", waiting_owner: "Giảng viên đã bật hiện, chờ bạn nhận",
  profile_not_shown: "Sẽ hiện khi trang giảng viên hiện", shown: "Đang hiện cho học viên", copying: "Đang chuẩn bị tệp công khai",
};
const publicErrorText: Record<string, string> = {
  invalid_decision: "Cần một lời nhắn cho giảng viên (1 đến 500 ký tự, không dùng < hoặc >).",
  certificate_limit_reached: "Giảng viên đã hiện đủ số chứng chỉ cho phép hoặc đã thử quá nhiều lần. Thử lại sau.",
  certificate_storage_unavailable: "Kho tệp đang bận. Thử lại sau ít phút.",
  certificate_result_uncertain: "Chưa xác định thay đổi đã được lưu hay chưa. Danh sách đã tải lại để đối chiếu.",
};
const monthNow = () => { const d = new Date(); return `${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`; };
const validModel = (x: unknown): x is Model => !!x && typeof x === "object" && Array.isArray((x as Model).items) && !!(x as Model).badge;
const size = (n: number) => n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
const kind = (m: string) => m === "application/pdf" ? "PDF" : m === "image/png" ? "PNG" : "JPG";

export default function OwnerCertificatesReview({ userId, teacherId, onChanged }: { userId: string; teacherId: string; onChanged: () => void }) {
  const { invoke } = useControlPlane(userId);
  const [model, setModel] = useState<Model | null>(null);
  const [loadError, setLoadError] = useState("");
  const [open, setOpen] = useState<{ id: string; mode: "accepted" | "not_accepted" | "revoked" | "block_public" } | null>(null);
  const [note, setNote] = useState("");
  const [pub, setPub] = useState<Record<string, PublicCertificateItem>>({});
  const [blockPublic, setBlockPublic] = useState(false);
  const [blockNote, setBlockNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const { data, code } = await invoke({ action: "owner_certificates_read", teacherId });
    if (code === "stale") return;
    if (!validModel(data)) { setLoadError(errorText[code] ?? "Chưa đọc được chứng chỉ. Thử lại."); return; }
    setLoadError(""); setModel(data);
    // The public choices come separately; if they cannot be read the review still works and nothing is assumed to be public.
    const shown = await invoke({ action: "owner_certificate_public_read", teacherId });
    if (shown.code === "stale") return;
    const list = shown.data ? readPublicItems(shown.data.items) : null;
    setPub(list ? Object.fromEntries(list.map(i => [i.certificate_id, i])) : {});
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

  // Opens the file learners would get: the covered copy when the teacher chose it, otherwise the file they sent (the same 5-minute link).
  const viewPublic = async (item: Item, source: "original" | "redacted") => {
    if (source === "original") return view(item);
    if (busy) return;
    setBusy(true); setError("");
    try {
      const { data, code } = await invoke({ action: "owner_certificate_redacted_open", certificateId: item.id });
      if (code === "stale") return;
      if (typeof data?.url !== "string") { setError(publicErrorText[code] ?? errorText[code] ?? "Chưa mở được bản công khai. Thử lại."); return; }
      window.open(data.url, "_blank", "noopener,noreferrer");
      setNotice("Đã mở bản công khai trong thẻ mới. Link chỉ dùng được 5 phút.");
    } finally { setBusy(false); }
  };

  const publicDecide = async (item: Item, allow: boolean, why = "") => {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { data, code } = await invoke({ action: "owner_certificate_public_decide", teacherId, certificateId: item.id, allow, ...(allow ? {} : { note: why.trim() }) });
      if (code === "stale") return;
      if (data?.receipt) { setNotice(allow ? "Đã cho phép hiện công khai trở lại." : "Đã chặn hiện công khai. Chứng chỉ rời trang giảng viên ngay."); setOpen(null); setNote(""); onChanged(); await load(); return; }
      setError(publicErrorText[code] ?? errorText[code] ?? "Chưa lưu được. Thử lại."); await load();
    } finally { setBusy(false); }
  };

  const publicRetry = async (item: Item) => {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { data, code } = await invoke({ action: "owner_certificate_public_retry", teacherId, certificateId: item.id });
      if (code === "stale") return;
      if (!data?.copy) { setError(publicErrorText[code] ?? "Chưa chuẩn bị lại được. Thử lại sau."); return; }
      setNotice((data.copy as { published?: boolean }).published ? "Đã chuẩn bị xong tệp công khai." : "Chưa có gì để chuẩn bị lúc này."); onChanged(); await load();
    } finally { setBusy(false); }
  };

  const decide = async () => {
    if (!open || busy) return;
    const target = model?.items.find(i => i.id === open.id);
    if (open.mode === "block_public") { if (target) await publicDecide(target, false, note); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const block = open.mode === "accepted" && blockPublic;
      const { data, code } = await invoke({ action: "owner_certificate_decide", teacherId, certificateId: open.id, decision: open.mode, note: note.trim(), ...(block ? { publicBlock: { note: blockNote.trim() } } : {}) });
      if (code === "stale") return;
      if (data?.receipt) {
        const on = (data.receipt as { badge?: { on?: boolean } }).badge?.on;
        setNotice(`${open.mode === "accepted" ? "Đã nhận chứng chỉ." : open.mode === "not_accepted" ? "Đã báo giảng viên chứng chỉ chưa được nhận." : "Đã thu hồi chứng chỉ."} Nhãn xác minh hiện ${on ? "bật" : "tắt"}.`);
        setOpen(null); setNote(""); setBlockPublic(false); setBlockNote(""); onChanged(); await load(); return;
      }
      setError(publicErrorText[code] ?? errorText[code] ?? "Chưa xác định quyết định đã được lưu hay chưa. Tải lại để đối chiếu trước khi bấm lại.");
      if (code === "certificate_conflict" || code === "certificate_not_found" || !errorText[code]) { setOpen(null); await load(); }
    } finally { setBusy(false); }
  };

  const noteRequired = open?.mode === "accepted" || open?.mode === "not_accepted" || open?.mode === "block_public";
  const blockMissing = open?.mode === "accepted" && blockPublic && !blockNote.trim();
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
          {pub[item.id] && (item.status === "pending" || item.status === "accepted") && (() => {
            const c = pub[item.id];
            return <div className="tcp-owner-line" data-testid="owner-public-line">
              <span className="owner-muted" data-testid="owner-public-state">{publicStateLabel[c.state]}</span>
              {c.show || c.blocked ? <>
                <b>Dòng chữ học viên sẽ thấy</b>
                <strong>{c.line.title}</strong>
                <span>Cấp bởi {c.line.issuer} · {c.line.year}</span>
                <span>MCY đã xem tháng {c.line.month_seen ? `${c.line.month_seen.slice(5, 7)}/${c.line.month_seen.slice(0, 4)}` : monthNow()}</span>
                {c.line.verify_url && <span>Có link kiểm tra ở nơi cấp</span>}
                <span className="owner-muted">Tệp công khai: {c.source === "redacted" ? "bản đã che giảng viên tải lên" : "tệp giảng viên đã gửi"}</span>
                {c.blocked && c.block_note && <small>Bạn đã nhắn giảng viên: “{c.block_note}”</small>}
                <div className="owner-hub-actions"><button type="button" disabled={busy} onClick={() => void viewPublic(item, c.source)}>Xem bản công khai (link 5 phút)</button>
                  {c.state === "copying" && <button type="button" disabled={busy} onClick={() => void publicRetry(item)}>Thử chuẩn bị tệp lại</button>}</div>
                <p className="tcp-owner-warn">Nhắc: tệp công khai có lộ số chứng chỉ, ngày sinh, địa chỉ không? Bạn có thể nhận mà không cho hiện công khai.</p>
                <p className="tcp-owner-warn">Nhắc: tên chứng chỉ có từ dễ thành lời hứa không (ví dụ “trị liệu”, “chữa”, “đảm bảo”)? Đây chỉ là nhắc, bạn vẫn là người đọc.</p>
              </> : <span className="owner-muted">Giảng viên chưa bật hiện chứng chỉ này cho học viên.</span>}
            </div>;
          })()}
          <div className="owner-hub-actions">
            <button type="button" disabled={busy} onClick={() => void view(item)}>Xem tệp (link 5 phút)</button>
            {item.verify_url && <a href={item.verify_url} target="_blank" rel="noopener noreferrer">Mở link kiểm tra</a>}
            {item.status === "pending" && <>
              <button type="button" disabled={busy} onClick={() => { setOpen({ id: item.id, mode: "not_accepted" }); setNote(""); }}>Không nhận</button>
              <button type="button" className="owner-primary" disabled={busy} onClick={() => { setOpen({ id: item.id, mode: "accepted" }); setNote(""); setBlockPublic(false); setBlockNote(""); }}>Nhận chứng chỉ</button></>}
            {item.status === "accepted" && pub[item.id]?.blocked && <button type="button" disabled={busy} onClick={() => void publicDecide(item, true)}>Cho hiện công khai trở lại</button>}
            {item.status === "accepted" && pub[item.id] && !pub[item.id].blocked && <button type="button" disabled={busy} onClick={() => { setOpen({ id: item.id, mode: "block_public" }); setNote(""); }}>Không cho hiện công khai</button>}
            {item.status === "accepted" && <button type="button" disabled={busy} onClick={() => { setOpen({ id: item.id, mode: "revoked" }); setNote(""); }}>Thu hồi</button>}
          </div>
          {open?.id === item.id && <div className="owner-profile-decide">
            <label className="owner-field">{open.mode === "accepted" ? "Bạn đã kiểm điều gì?" : open.mode === "not_accepted" ? "Lời nhắn cho giảng viên" : open.mode === "block_public" ? "Vì sao không cho hiện công khai?" : "Lý do thu hồi (không bắt buộc)"}
              <small>{open.mode === "not_accepted" || open.mode === "block_public" ? "Giảng viên sẽ thấy lời nhắn này." : "Chỉ Owner thấy; không gửi cho giảng viên, không hiện cho học viên."}</small>
              <textarea maxLength={open.mode === "not_accepted" ? 1000 : 500} disabled={busy} value={note} onChange={e => setNote(e.target.value)} /></label>
            {open.mode === "accepted" && <>
              <label className="owner-field owner-check"><input type="checkbox" checked={blockPublic} disabled={busy} onChange={e => setBlockPublic(e.target.checked)} /> Nhận, nhưng không cho hiện công khai</label>
              {blockPublic && <label className="owner-field">Lời nhắn cho giảng viên về việc không hiện công khai
                <small>Giảng viên sẽ thấy lời nhắn này. Nhãn ✓ vẫn bật nếu đủ điều kiện.</small>
                <textarea maxLength={500} disabled={busy} value={blockNote} onChange={e => setBlockNote(e.target.value)} /></label>}
            </>}
            <div className="owner-hub-actions">
              <button type="button" disabled={busy} onClick={() => setOpen(null)}>Hủy</button>
              <button type="button" className="owner-primary" disabled={busy || (noteRequired && !note.trim()) || blockMissing} onClick={() => void decide()}>
                {open.mode === "accepted" ? (blockPublic ? "Xác nhận nhận, không hiện công khai" : "Xác nhận nhận") : open.mode === "not_accepted" ? "Gửi: không nhận" : open.mode === "block_public" ? "Xác nhận chặn hiện công khai" : "Xác nhận thu hồi"}</button>
            </div>
          </div>}
        </li>)}</ul>}
    </>}
    {error && <p className="owner-error" role="alert">{error}</p>}
    {notice && <p className="owner-success" role="status">{notice}</p>}
  </section>;
}
