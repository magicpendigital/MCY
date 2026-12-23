import { useCallback, useEffect, useState } from "react";
import {
  certificatePublicConsentVersion, certificatePublicMax, readPublicItems, validUpload, type CertificatePublicSource, type CertificatePublicState, type PublicCertificateItem,
} from "../../supabase/functions/_shared/teacherCertificateContract";
import { prepareCertificateFile } from "./certificateImage";
import { useControlPlane } from "./useControlPlane";
import { READ_ONLY_REASON } from "./TeacherAgreementNotices";
import "./teacher-certificates-public.css";

// Slice C2/C3 (Owner 2/12, mock T4): the teacher decides per certificate whether learners see it on the teacher page, which file they see
// (the one already sent, or a separate copy with personal details covered) and gives a versioned consent. Untick, delete, an Owner block
// or revoke all take it off the page at once. Every state shown is what the server answered; nothing here decides what learners see.
type Props = { userId: string; statusOf: Record<string, string>; refreshKey: string; onChanged?: () => void };

const stateLabel: Record<CertificatePublicState, string> = {
  unavailable: "Chưa dùng được", off: "Chưa hiện cho học viên", blocked: "Owner không cho hiện công khai", waiting_owner: "Chờ Owner nhận chứng chỉ",
  profile_not_shown: "Đã bật, chờ trang giảng viên hiện", shown: "Đang hiện cho học viên", copying: "Đang chuẩn bị tệp công khai",
};
const stateHint: Partial<Record<CertificatePublicState, string>> = {
  profile_not_shown: "Trang giảng viên hiện cho học viên khi hồ sơ đã được Owner duyệt và có một khóa đang hiện. Khi đó chứng chỉ này hiện theo.",
  copying: "Tệp công khai chưa sẵn sàng. Nếu bạn chọn bản đã che, hãy tải bản đó lên; nếu đã tải mà vẫn chưa hiện, bấm “Thử chuẩn bị lại”.",
};
const errorText: Record<string, string> = {
  consent_required: "Cần đồng ý công khai trước khi bật hiện.",
  redacted_file_required: "Chưa có bản đã che. Tải bản đã che lên trước, hoặc chọn dùng tệp đã gửi.",
  certificate_limit_reached: `Chỉ hiện tối đa ${certificatePublicMax} chứng chỉ cùng lúc, hoặc bạn đã thử quá nhiều lần hôm nay. Tắt bớt một chứng chỉ rồi thử lại sau.`,
  certificate_conflict: "Chứng chỉ vừa đổi trạng thái. Trang đã tải lại.",
  certificate_not_found: "Không tìm thấy chứng chỉ này. Trang đã tải lại.",
  invalid_certificate: "Lựa chọn chưa hợp lệ. Thử lại.",
  invalid_request: "Yêu cầu chưa hợp lệ. Thử lại.",
  upload_mismatch: "Tệp không đúng loại hoặc lớn hơn 10 MB nên đã bị bỏ. Chọn tệp JPG, PNG hoặc PDF khác.",
  upload_missing: "Tệp chưa tải lên xong. Thử lại.",
  active_teacher_required: "Tài khoản này chưa có quyền giảng viên đang hiệu lực.",
  certificate_storage_unavailable: "Kho tệp đang bận. Thử lại sau ít phút.",
  certificate_result_uncertain: "Chưa xác định thay đổi đã được lưu hay chưa. Trang đã tải lại để đối chiếu.",
  // TM10: the server's agreement guard refused showing the certificate; hiding it stays possible.
  media_agreement_required: READ_ONLY_REASON,
};
const copyReasonText: Record<string, string> = {
  certificate_file_invalid: "Tệp không đúng loại như đã khai nên chưa được đưa lên trang. Tải tệp khác.",
  copy_failed: "Chưa chuẩn bị xong tệp công khai. Bấm “Thử chuẩn bị lại” sau ít phút.",
  record_failed: "Chưa ghi nhận xong tệp công khai. Bấm “Thử chuẩn bị lại” sau ít phút.",
  withdrawn: "Lựa chọn đã đổi trong lúc chuẩn bị nên tệp không được đưa lên trang.",
};
const consentText = "Tôi đồng ý cho Một chút yoga công khai tệp này và các thông tin trên ở trang giảng viên. Tôi có thể bỏ tick bất cứ lúc nào; bỏ tick hoặc xóa chứng chỉ thì tệp rời trang ngay (bản đã tải về máy học viên hoặc nằm trong bộ nhớ đệm có thể còn một thời gian).";
const size = (n: number) => n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
const kindLabel = (m: string | null) => m === "application/pdf" ? "PDF" : m === "image/png" ? "PNG" : "JPG";

export default function TeacherCertificatePublic({ userId, statusOf, refreshKey, onChanged }: Props) {
  const { invoke, upload } = useControlPlane(userId);
  const [items, setItems] = useState<PublicCertificateItem[] | null>(null);
  const [loadFailed, setLoadFailed] = useState("");
  const [editing, setEditing] = useState<{ id: string; source: CertificatePublicSource; consent: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const { data, code } = await invoke({ action: "certificate_public_read" });
    if (code === "stale") return;
    const read = data ? readPublicItems(data.items) : null;
    if (!read) { setLoadFailed(errorText[code] ?? "Chưa tải được lựa chọn hiện công khai. Thử lại."); return; }
    setLoadFailed(""); setItems(read);
  }, [invoke]);
  useEffect(() => { void load(); }, [load, refreshKey]);

  const fail = async (code: string) => {
    setError(errorText[code] ?? "Chưa lưu được. Thử lại.");
    if (["certificate_conflict", "certificate_not_found", "certificate_result_uncertain", "network", ""].includes(code)) await load();
  };
  const copyNote = (copy: unknown) => {
    const c = copy as { published?: boolean; reason?: string } | undefined;
    return c && c.published === false && c.reason && copyReasonText[c.reason] ? ` ${copyReasonText[c.reason]}` : "";
  };

  const save = async (item: PublicCertificateItem, show: boolean) => {
    if (busy || (show && !editing?.consent)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const body = show ? { action: "certificate_public_set", certificateId: item.certificate_id, show: true, source: editing!.source, consentVersion: certificatePublicConsentVersion }
        : { action: "certificate_public_set", certificateId: item.certificate_id, show: false };
      const { data, code } = await invoke(body);
      if (code === "stale") return;
      const receipt = data?.receipt as { state?: string } | undefined;
      if (!receipt) { await fail(code); return; }
      setNotice((show ? "Đã lưu lựa chọn hiện." : "Đã tắt hiện. Chứng chỉ rời trang giảng viên ngay.") + copyNote(data?.copy));
      setEditing(null); onChanged?.(); await load();
    } finally { setBusy(false); }
  };

  const retry = async (item: PublicCertificateItem) => {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { data, code } = await invoke({ action: "certificate_public_retry", certificateId: item.certificate_id });
      if (code === "stale") return;
      if (!data?.copy) { await fail(code); return; }
      setNotice((data.copy as { published?: boolean }).published ? "Đã chuẩn bị xong tệp công khai." : `Chưa có gì để chuẩn bị lúc này.${copyNote(data.copy)}`);
      onChanged?.(); await load();
    } finally { setBusy(false); }
  };

  const sendRedacted = async (item: PublicCertificateItem, picked: File | null) => {
    if (!picked || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const prepared = await prepareCertificateFile(picked);
      if ("problem" in prepared) { setError("Không đọc được ảnh này. Chọn tệp JPG, PNG hoặc PDF khác."); return; }
      const file = prepared.file;
      if (!validUpload(file.type, file.size)) { setError(errorText.upload_mismatch); return; }
      const begun = await invoke({ action: "certificate_redacted_begin", certificateId: item.certificate_id, mime: file.type, size: file.size });
      if (begun.code === "stale") return;
      const b = begun.data as { path?: string; token?: string; bucket?: string; snapshotChanged?: boolean } | null;
      if (!b?.path || !b.token || !b.bucket) { await fail(begun.code); return; }
      const sent = await upload(b.bucket, b.path, b.token, file);
      if (sent === "stale") return;
      if (!sent) { setError("Tải tệp lên chưa xong. Kiểm tra mạng rồi gửi lại."); await load(); return; }
      const done = await invoke({ action: "certificate_redacted_finish", certificateId: item.certificate_id, path: b.path });
      if (done.code === "stale") return;
      if (!done.data?.receipt) { await fail(done.code); return; }
      setNotice(`Đã tải bản đã che lên.${b.snapshotChanged ? " Bản công khai cũ đã rời trang; bản mới hiện sau khi bạn lưu lại lựa chọn." : ""}`);
      onChanged?.(); await load();
    } finally { setBusy(false); }
  };

  const openRedacted = async (item: PublicCertificateItem) => {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const { data, code } = await invoke({ action: "certificate_redacted_open", certificateId: item.certificate_id });
      if (code === "stale") return;
      if (typeof data?.url !== "string") { await fail(code); return; }
      window.open(data.url, "_blank", "noopener,noreferrer");
    } finally { setBusy(false); }
  };

  const shownCount = items?.filter(i => i.show).length ?? 0;
  return <section className="owner-panel tcp" aria-label="Hiện chứng chỉ trên trang giảng viên">
    <div className="owner-panel-heading"><div><span className="owner-kicker">TRANG GIẢNG VIÊN</span><h2>Hiện chứng chỉ cho học viên</h2>
      <p>Bạn quyết định từng chứng chỉ. Chỉ chứng chỉ Owner đã nhận mới bật hiện được. Học viên chỉ thấy khi bạn bật <b>và</b> trang giảng viên của bạn đang hiện.</p></div></div>
    {loadFailed && !items ? <><p className="owner-error" role="alert">{loadFailed}</p><button type="button" className="tw-button" onClick={() => void load()}>Thử lại</button></>
      : !items ? <p role="status">Đang tải…</p> : items.length === 0 ? <p className="tw-hint">Chưa có chứng chỉ nào để hiện.</p>
      : <ul className="tcp-list">{items.map(item => {
        const accepted = statusOf[item.certificate_id] === "accepted";
        const open = editing?.id === item.certificate_id;
        const id = `tcp-${item.certificate_id}`;
        return <li key={item.certificate_id} className="tcp-item" data-testid="public-cert">
          <div className="tcp-head"><strong>{item.line.title}</strong>
            <span className={`tw-auto${item.state === "shown" ? "" : " is-waiting"}`} data-testid="public-state">{stateLabel[item.state]}</span></div>
          <p className="tw-hint">{item.line.issuer} · {item.line.year}{item.line.verify_url ? " · có link kiểm tra" : ""}</p>
          {item.blocked && <p className="tw-note" data-testid="public-blocked">Owner không cho chứng chỉ này hiện công khai{item.block_note ? `: “${item.block_note}”` : "."} Bạn không bật hiện được tới khi Owner mở lại.</p>}
          {stateHint[item.state] && !item.blocked && <p className="tw-hint">{stateHint[item.state]}</p>}
          {!item.blocked && !accepted && !item.show && <p className="tw-hint">Bật được sau khi Owner nhận chứng chỉ.</p>}
          {item.show && !open && <p className="tw-hint">Học viên thấy: {item.source === "redacted" ? "bản đã che thông tin bạn tải lên" : "tệp bạn đã gửi"}. Đồng ý ghi nhận lúc {item.consented_at ? new Date(item.consented_at).toLocaleString("vi-VN") : "—"}.</p>}
          <div className="tcp-actions">
            {!item.blocked && !item.show && accepted && !open && <button type="button" className="tw-button" disabled={busy} onClick={() => { setEditing({ id: item.certificate_id, source: "original", consent: false }); setNotice(""); setError(""); }}>Hiện trên trang giảng viên</button>}
            {item.show && !open && <>
              <button type="button" className="tw-button" disabled={busy} onClick={() => { setEditing({ id: item.certificate_id, source: item.source, consent: false }); setNotice(""); setError(""); }}>Đổi tệp công khai</button>
              <button type="button" className="tw-button" disabled={busy} onClick={() => void save(item, false)}>Tắt hiện</button></>}
            {item.state === "copying" && !open && <button type="button" className="tw-button" disabled={busy} onClick={() => void retry(item)}>Thử chuẩn bị lại</button>}
          </div>
          {open && <div className="tcp-form" role="group" aria-label={`Hiện chứng chỉ ${item.line.title}`}>
            <p className="tw-hint">Học viên sẽ thấy: tên chứng chỉ, nơi cấp, năm cấp, tháng Owner duyệt, link kiểm tra (nếu có) và <b>ảnh/PDF bản công khai</b> bạn chọn bên dưới.</p>
            <fieldset className="tcp-source"><legend>Tệp công khai</legend>
              <label><input type="radio" name={id} checked={editing!.source === "original"} disabled={busy} onChange={() => setEditing({ ...editing!, source: "original" })} /> Dùng tệp đã gửi</label>
              <label><input type="radio" name={id} checked={editing!.source === "redacted"} disabled={busy} onChange={() => setEditing({ ...editing!, source: "redacted" })} /> Tải bản đã che thông tin</label>
            </fieldset>
            {editing!.source === "redacted" && <div className="tcp-redacted">
              {item.redacted.ready && <p className="tw-hint" data-testid="redacted-ready">Đã có bản đã che ({kindLabel(item.redacted.mime)}{item.redacted.size_bytes ? `, ${size(item.redacted.size_bytes)}` : ""}). Tải bản khác sẽ thay bản này.
                {" "}<button type="button" className="tw-link" disabled={busy} onClick={() => void openRedacted(item)}>Xem bản đã che</button></p>}
              <label className="tw-field" htmlFor={`${id}-file`}><span>{item.redacted.ready ? "Thay bản đã che" : "Chọn bản đã che *"}</span>
                <span className="tw-hint">JPG, PNG hoặc PDF, tối đa 10 MB. Che họ tên, ngày sinh, số chứng chỉ, địa chỉ nếu bạn không muốn công khai.</span>
                <input id={`${id}-file`} type="file" accept="image/jpeg,image/png,application/pdf" disabled={busy} onChange={e => { void sendRedacted(item, e.target.files?.[0] ?? null); e.target.value = ""; }} /></label>
            </div>}
            <div className="tw-note" data-testid="public-warning">Chứng chỉ thường có họ tên, ngày sinh, số chứng chỉ, địa chỉ. Hãy che những gì bạn không muốn người lạ thấy. MCY không tự che và không đọc nội dung ảnh. Ảnh gửi từ nay được thu nhỏ và bỏ thông tin vị trí/máy (chứng chỉ gửi trước đây thì chưa; muốn chắc, hãy chọn bản đã che); PDF giữ nguyên nên có thể còn siêu dữ liệu.</div>
            <label className="teacher-cert-consent"><input type="checkbox" checked={editing!.consent} disabled={busy} onChange={e => setEditing({ ...editing!, consent: e.target.checked })} /> {consentText}</label>
            <div className="tcp-actions">
              <button type="button" className="tw-button" disabled={busy} onClick={() => setEditing(null)}>Hủy</button>
              <button type="button" className="owner-primary" disabled={busy || !editing!.consent || (editing!.source === "redacted" && !item.redacted.ready)} onClick={() => void save(item, true)}>{busy ? "Đang lưu…" : "Lưu lựa chọn hiện"}</button>
            </div>
          </div>}
        </li>;
      })}</ul>}
    {items && items.length > 0 && <p className="tw-hint">Đang hiện {shownCount}/{certificatePublicMax} chứng chỉ.</p>}
    {error && <p className="owner-error" role="alert">{error}</p>}
    {notice && <p className="owner-success" role="status">{notice}</p>}
  </section>;
}
