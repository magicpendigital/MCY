import { useCallback, useEffect, useState } from "react";
import { useControlPlane } from "./useControlPlane";

// Wave B, slice B4 (Owner 29/11): the Owner opens a teacher's portrait (5-minute link, each view audited) and approves it like profile
// text, declines it with a note the teacher sees, or removes an approved one. Approving copies the photo, under a random name, to the
// public bucket; the teacher page shows it only after that copy is confirmed.
type Item = { id: string; status: "pending" | "approved" | "not_approved" | "replaced" | "removed"; size_bytes: number; uploaded_at: string | null;
  decided_at: string | null; teacher_note: string; owner_note: string; published: boolean; shown: boolean };

const statusLabel = (i: Item) => i.status === "pending" ? "Chờ duyệt" : i.status === "approved" ? (i.published ? (i.shown ? "Đang hiện" : "Đã duyệt") : "Đã duyệt, chưa đưa lên")
  : i.status === "not_approved" ? "Không duyệt" : i.status === "replaced" ? "Đã thay" : "Đã gỡ";
const errorText: Record<string, string> = {
  portrait_conflict: "Ảnh vừa đổi trạng thái (giảng viên xóa hoặc đã có quyết định). Danh sách đã tải lại.",
  portrait_not_found: "Ảnh không còn. Danh sách đã tải lại.",
  invalid_decision: "Không duyệt hoặc gỡ ảnh cần lời nhắn cho giảng viên (tối đa 1000 ký tự); ghi chú khi duyệt tối đa 500 ký tự. Không dùng dấu < hoặc >.",
  self_review_not_allowed: "Không thể tự duyệt ảnh của chính mình.",
  owner_access_required: "Chỉ Owner mới duyệt được ảnh.",
  portrait_storage_unavailable: "Kho ảnh đang bận. Thử lại sau ít phút.",
};
const validItems = (x: unknown): x is { items: Item[] } => !!x && typeof x === "object" && Array.isArray((x as { items?: unknown }).items);
const size = (n: number) => `${Math.max(1, Math.round(n / 1024))} KB`;

export default function OwnerPortraitReview({ userId, teacherId, onChanged }: { userId: string; teacherId: string; onChanged: () => void }) {
  const { invoke } = useControlPlane(userId);
  const [items, setItems] = useState<Item[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [preview, setPreview] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<{ id: string; mode: "approved" | "not_approved" | "removed" } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const { data, code } = await invoke({ action: "owner_portrait_read", teacherId });
    if (code === "stale") return;
    if (!validItems(data)) { setLoadError(errorText[code] ?? "Chưa đọc được ảnh chân dung. Thử lại."); return; }
    setLoadError(""); setItems(data.items);
  }, [invoke, teacherId]);
  useEffect(() => { setItems(null); setPreview({}); void load(); }, [load]);

  const view = async (item: Item) => {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const { data, code } = await invoke({ action: "portrait_open", portraitId: item.id });
      if (code === "stale") return;
      if (typeof data?.url !== "string") { setError(errorText[code] ?? "Chưa mở được ảnh. Thử lại."); if (code === "portrait_not_found") await load(); return; }
      setPreview(p => ({ ...p, [item.id]: data.url as string }));
      setNotice("Ảnh hiện bên dưới qua link 5 phút; lượt xem đã được ghi lại.");
    } finally { setBusy(false); }
  };

  const done = (receipt: Record<string, unknown>, published: unknown) => {
    if (open?.mode === "approved") return published === true ? "Đã duyệt ảnh. Ảnh đã lên trang giảng viên." : "Đã duyệt ảnh nhưng chưa đưa lên trang được. Bấm “Đưa lên lại”.";
    if (open?.mode === "not_approved") return "Đã báo giảng viên ảnh chưa được duyệt.";
    return receipt.fileRemoved === false ? "Đã gỡ ảnh khỏi trang giảng viên. Tệp công khai sẽ được xóa trong lần dọn tiếp theo." : "Đã gỡ ảnh khỏi trang giảng viên.";
  };
  const decide = async () => {
    if (!open || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { data, code } = await invoke({ action: "owner_portrait_decide", teacherId, portraitId: open.id, decision: open.mode, note: note.trim() });
      if (code === "stale") return;
      if (data?.receipt) { setNotice(done(data.receipt as Record<string, unknown>, data.published)); setOpen(null); setNote(""); onChanged(); await load(); return; }
      setError(errorText[code] ?? "Chưa xác định quyết định đã được lưu hay chưa. Tải lại để đối chiếu trước khi bấm lại.");
      if (code === "portrait_conflict" || code === "portrait_not_found" || !errorText[code]) { setOpen(null); await load(); }
    } finally { setBusy(false); }
  };
  const republish = async (item: Item) => {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { data, code } = await invoke({ action: "owner_portrait_publish", teacherId, portraitId: item.id });
      if (code === "stale") return;
      if (data?.published === true) { setNotice("Ảnh đã lên trang giảng viên."); onChanged(); await load(); return; }
      setError(errorText[code] ?? "Chưa đưa ảnh lên được. Thử lại sau ít phút."); await load();
    } finally { setBusy(false); }
  };

  const noteRequired = open?.mode === "not_approved" || open?.mode === "removed";
  return <section className="owner-profile-certificates owner-portrait-review" aria-label="Ảnh chân dung">
    <h4>Ảnh chân dung</h4>
    {loadError && !items ? <p className="owner-error" role="alert">{loadError}</p> : !items ? <p role="status">Đang đọc ảnh…</p>
      : items.length === 0 ? <p className="owner-muted" data-testid="owner-portrait-none">Không đổi · giảng viên chưa gửi ảnh.</p>
      : <ul className="owner-cert-list">{items.map(item => <li key={item.id} data-testid="owner-portrait-row">
        <div>{preview[item.id] && <img className="owner-portrait-thumb" src={preview[item.id]} alt="Ảnh chân dung giảng viên gửi" referrerPolicy="no-referrer" />}
          <span className="owner-muted">JPG {size(item.size_bytes)}{item.uploaded_at ? ` · gửi ${new Date(item.uploaded_at).toLocaleDateString("vi-VN")}` : ""}</span>
          <span className={`owner-cert-status is-${item.status === "approved" ? "accepted" : item.status === "pending" ? "pending" : "not_accepted"}`}>{statusLabel(item)}</span></div>
        {item.owner_note && <small>Bạn đã ghi: “{item.owner_note}”</small>}
        {(item.status === "not_approved" || item.status === "removed") && item.teacher_note && <small>Đã nhắn giảng viên: “{item.teacher_note}”</small>}
        <div className="owner-hub-actions">
          <button type="button" disabled={busy} onClick={() => void view(item)}>Xem ảnh (link 5 phút)</button>
          {item.status === "pending" && <>
            <button type="button" disabled={busy} onClick={() => { setOpen({ id: item.id, mode: "not_approved" }); setNote(""); }}>Không duyệt</button>
            <button type="button" className="owner-primary" disabled={busy} onClick={() => { setOpen({ id: item.id, mode: "approved" }); setNote(""); }}>Duyệt ảnh</button></>}
          {item.status === "approved" && !item.published && <button type="button" disabled={busy} onClick={() => void republish(item)}>Đưa lên lại</button>}
          {item.status === "approved" && <button type="button" disabled={busy} onClick={() => { setOpen({ id: item.id, mode: "removed" }); setNote(""); }}>Gỡ ảnh</button>}
        </div>
        {open?.id === item.id && <div className="owner-profile-decide">
          <label className="owner-field">{open.mode === "approved" ? "Ghi chú (không bắt buộc)" : open.mode === "not_approved" ? "Lời nhắn cho giảng viên" : "Lý do gỡ (giảng viên sẽ thấy)"}
            <small>{open.mode === "approved" ? "Chỉ Owner thấy." : "Giảng viên sẽ thấy lời nhắn này."}</small>
            <textarea maxLength={open.mode === "approved" ? 500 : 1000} disabled={busy} value={note} onChange={e => setNote(e.target.value)} /></label>
          <div className="owner-hub-actions">
            <button type="button" disabled={busy} onClick={() => setOpen(null)}>Hủy</button>
            <button type="button" className="owner-primary" disabled={busy || (noteRequired && !note.trim())} onClick={() => void decide()}>
              {open.mode === "approved" ? "Xác nhận duyệt" : open.mode === "not_approved" ? "Gửi: không duyệt" : "Xác nhận gỡ"}</button>
          </div>
        </div>}
      </li>)}</ul>}
    {error && <p className="owner-error" role="alert">{error}</p>}
    {notice && <p className="owner-success" role="status">{notice}</p>}
  </section>;
}
