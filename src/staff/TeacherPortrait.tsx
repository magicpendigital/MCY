import { useCallback, useEffect, useState } from "react";
import { portraitConsentVersion, portraitMaxBytes, portraitPickMaxBytes, portraitPickMimes, portraitSide } from "../../supabase/functions/_shared/teacherPortraitContract";
import { useControlPlane } from "./useControlPlane";
import { READ_ONLY_REASON, ReadOnlyReason, readOnlyProps } from "./TeacherAgreementNotices";

// Wave B, slice B4 (Owner 29/11, mock on the B4 canvas): the teacher's portrait. The picked photo is cropped to a centre square and
// re-encoded here as a small JPEG, which also drops its metadata (place, device). It goes to the private bucket; the Owner approves it
// like profile text, and only then does it appear on the teacher page. Every state shown is what the server answered.
type Item = { id: string; status: "pending" | "approved" | "not_approved" | "replaced" | "removed"; size_bytes: number; uploaded_at: string | null;
  decided_at: string | null; teacher_note: string; published: boolean; shown: boolean };

const statusLabel = (i: Item) => i.status === "pending" ? "Chờ Owner duyệt" : i.status === "approved" ? (i.shown ? "Đang hiện trên trang giảng viên" : "Owner đã duyệt, đang đưa lên trang")
  : i.status === "not_approved" ? "Owner chưa duyệt" : i.status === "replaced" ? "Đã thay bằng ảnh mới" : "Owner đã gỡ";
const errorText: Record<string, string> = {
  portrait_limit_reached: "Bạn đã gửi ảnh nhiều lần trong 24 giờ. Thử lại sau.",
  consent_required: "Cần đồng ý cho Một chút yoga hiển thị ảnh trước khi gửi.",
  invalid_portrait: "Ảnh sau khi thu nhỏ vẫn lớn hơn 1 MB. Chọn ảnh khác.",
  upload_mismatch: "Tệp tải lên không đúng loại hoặc quá lớn nên đã bị bỏ. Chọn ảnh khác.",
  upload_missing: "Ảnh chưa tải lên xong. Thử gửi lại.",
  portrait_not_found: "Không tìm thấy ảnh này. Trang đã tải lại.",
  portrait_conflict: "Ảnh vừa đổi trạng thái. Trang đã tải lại.",
  active_teacher_required: "Tài khoản này chưa có quyền giảng viên đang hiệu lực.",
  portrait_storage_unavailable: "Kho ảnh đang bận. Thử lại sau ít phút.",
  // TM10: the server's agreement guard refused sending a portrait.
  media_agreement_required: READ_ONLY_REASON,
};
const consentText = "Tôi đồng ý cho Một chút yoga hiển thị ảnh này trên trang giảng viên sau khi Owner duyệt. Tôi có thể xóa ảnh bất cứ lúc nào.";
const validItems = (x: unknown): x is { items: Item[] } => !!x && typeof x === "object" && Array.isArray((x as { items?: unknown }).items);

/** Centre square, portraitSide pixels, JPEG. Drawing to a canvas keeps only the pixels, so the photo's metadata is not sent. */
export async function squarePortrait(file: File): Promise<Blob | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url; });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (side < 1) return null;
    const canvas = document.createElement("canvas");
    canvas.width = portraitSide; canvas.height = portraitSide;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, portraitSide, portraitSide);
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, portraitSide, portraitSide);
    for (const quality of [0.86, 0.72, 0.6]) {
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size <= portraitMaxBytes) return blob;
    }
    return null;
  } catch { return null; } finally { URL.revokeObjectURL(url); }
}

// `readOnly` (TM10, Owner 21/12): part A is not held, so no new portrait is picked or sent; viewing and deleting stay open.
export default function TeacherPortrait({ userId, readOnly = false }: { userId: string; readOnly?: boolean }) {
  const { invoke, upload } = useControlPlane(userId);
  const [items, setItems] = useState<Item[] | null>(null);
  const [loadFailed, setLoadFailed] = useState("");
  const [picked, setPicked] = useState<{ blob: Blob; url: string } | null>(null);
  const [consent, setConsent] = useState(false);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const { data, code } = await invoke({ action: "portrait_read" });
    if (code === "stale") return;
    if (!validItems(data)) { setLoadFailed(errorText[code] ?? "Chưa tải được ảnh chân dung. Thử lại."); return; }
    setLoadFailed(""); setItems(data.items);
  }, [invoke]);
  useEffect(() => { setItems(null); void load(); }, [load]);
  useEffect(() => () => { if (picked) URL.revokeObjectURL(picked.url); }, [picked]);

  const clear = () => { setPicked(null); setConsent(false); setProblem(""); };
  const pick = async (file: File | null) => {
    setProblem(""); setNotice(""); setError("");
    if (!file) return;
    if (!portraitPickMimes.includes(file.type) || file.size < 1 || file.size > portraitPickMaxBytes) { setProblem("Chọn ảnh JPG hoặc PNG, tối đa 5 MB."); return; }
    const blob = await squarePortrait(file);
    if (!blob) { setProblem("Không đọc được ảnh này. Chọn ảnh khác."); return; }
    setPicked({ blob, url: URL.createObjectURL(blob) });
  };

  const send = async () => {
    if (busy || !picked || readOnly) return;
    if (!consent) { setProblem(errorText.consent_required); return; }
    setProblem(""); setError(""); setNotice(""); setBusy(true);
    try {
      const begun = await invoke({ action: "portrait_begin", size: picked.blob.size, consentVersion: portraitConsentVersion });
      if (begun.code === "stale") return;
      const b = begun.data as { id?: string; path?: string; token?: string; bucket?: string } | null;
      if (!b?.id || !b.path || !b.token || !b.bucket) { setError(errorText[begun.code] ?? "Chưa gửi được. Thử lại sau."); return; }
      const sent = await upload(b.bucket, b.path, b.token, new File([picked.blob], "portrait.jpg", { type: "image/jpeg" }));
      if (sent === "stale") return;
      if (!sent) { setError("Tải ảnh lên chưa xong. Kiểm tra mạng rồi gửi lại; lần gửi dở sẽ tự hết hạn."); return; }
      const done = await invoke({ action: "portrait_finish", portraitId: b.id });
      if (done.code === "stale") return;
      if (!done.data?.receipt) { setError(errorText[done.code] ?? "Chưa xác định ảnh đã được gửi hay chưa. Tải lại trang để đối chiếu."); await load(); return; }
      setNotice("Đã gửi ảnh cho Owner duyệt. Học viên chỉ thấy ảnh sau khi Owner duyệt."); clear(); await load();
    } finally { setBusy(false); }
  };

  const view = async (item: Item) => {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const { data, code } = await invoke({ action: "portrait_open", portraitId: item.id });
      if (code === "stale") return;
      if (typeof data?.url !== "string") { setError(errorText[code] ?? "Chưa mở được ảnh. Thử lại."); return; }
      window.open(data.url, "_blank", "noopener,noreferrer");
    } finally { setBusy(false); }
  };

  const remove = async (item: Item) => {
    if (busy || !window.confirm(item.shown ? "Xóa ảnh đang hiện? Trang giảng viên sẽ hiện chữ cái đầu tên bạn cho đến khi Owner duyệt ảnh mới." : "Xóa ảnh này khỏi MCY?")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { data, code } = await invoke({ action: "portrait_delete", portraitId: item.id });
      if (code === "stale") return;
      if (!data?.receipt) { setError(errorText[code] ?? "Chưa xác định đã xóa hay chưa. Tải lại trang để đối chiếu."); await load(); return; }
      setNotice((data.receipt as { fileRemoved?: boolean }).fileRemoved ? "Đã xóa ảnh." : "Đã xóa ảnh. Tệp sẽ được xóa khỏi kho trong lần dọn tiếp theo.");
      await load();
    } finally { setBusy(false); }
  };

  const shown = items?.find(i => i.shown) ?? null;
  return <section className="owner-panel teacher-portrait" aria-label="Ảnh chân dung">
    <div className="owner-panel-heading"><div><span className="owner-kicker">ẢNH</span><h2>Ảnh chân dung</h2>
      <p>Không bắt buộc. JPG hoặc PNG, tối đa 5 MB. Owner duyệt ảnh như chữ; khi chưa có ảnh được duyệt, trang giảng viên hiện chữ cái đầu tên bạn.</p></div></div>
    {loadFailed && !items ? <><p className="owner-error" role="alert">{loadFailed}</p><button type="button" className="tw-button" onClick={() => void load()}>Thử lại</button></>
      : !items ? <p role="status">Đang tải ảnh chân dung…</p> : <div className="teacher-portrait-body">
      <div className="teacher-portrait-circle" data-testid="portrait-preview">{picked ? <img src={picked.url} alt="Ảnh bạn vừa chọn (đã cắt vuông)" /> : <span aria-hidden="true">{shown ? "✓" : "?"}</span>}</div>
      <div className="teacher-portrait-side">
        <p className="tw-note" data-testid="portrait-line">{picked ? "Ảnh đã được cắt vuông và thu nhỏ. Kiểm tra rồi gửi Owner duyệt." : shown ? "Ảnh của bạn đang hiện trên trang giảng viên." : "Trang giảng viên đang hiện chữ cái đầu tên bạn."}</p>
        {readOnly ? <><button type="button" className="tw-button" {...readOnlyProps(true, "tma-why-portrait")} onClick={() => undefined}>{shown || items.length ? "Đổi ảnh" : "Chọn ảnh"}</button><ReadOnlyReason id="tma-why-portrait" /></>
          : <label className="tw-button teacher-portrait-pick">{shown || items.length ? "Đổi ảnh" : "Chọn ảnh"}
          <input type="file" accept="image/jpeg,image/png" disabled={busy} data-testid="portrait-file" onChange={e => { void pick(e.target.files?.[0] ?? null); e.target.value = ""; }} /></label>}
        {picked && !readOnly && <>
          <label className="teacher-cert-consent"><input type="checkbox" checked={consent} disabled={busy} onChange={e => setConsent(e.target.checked)} /> {consentText}</label>
          <div className="teacher-profile-actions">
            <button type="button" className="tw-button" disabled={busy} onClick={clear}>Hủy</button>
            <button type="button" className="owner-primary" disabled={busy} onClick={() => void send()}>{busy ? "Đang gửi…" : "Gửi Owner duyệt"}</button>
          </div></>}
        {problem && <p className="owner-error" role="alert">{problem}</p>}
      </div>
      {items.length > 0 && <ul className="teacher-portrait-list">{items.map(item => <li key={item.id} data-testid="portrait-row">
        <span className={`tw-auto${item.status === "approved" ? "" : " is-waiting"}`}>{statusLabel(item)}</span>
        {item.uploaded_at && <small> · gửi {new Date(item.uploaded_at).toLocaleDateString("vi-VN")}</small>}
        {(item.status === "not_approved" || item.status === "removed") && item.teacher_note && <><br /><small data-testid="portrait-teacher-note">Owner: {item.teacher_note}</small></>}
        <span className="teacher-cert-actions"><button type="button" className="tw-button" disabled={busy} onClick={() => void view(item)}>Xem ảnh</button>
          <button type="button" className="tw-button" disabled={busy} onClick={() => void remove(item)}>Xóa</button></span>
      </li>)}</ul>}
    </div>}
    {error && <p className="owner-error" role="alert">{error}</p>}
    {notice && <p className="owner-success" role="status">{notice}</p>}
  </section>;
}
