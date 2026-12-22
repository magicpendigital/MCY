import { useCallback, useEffect, useState } from "react";
import { badgeLine, certificateConsentVersion, certificateMaxBytes, certificateMimes, validCertificate, type CertificateBadge } from "../../supabase/functions/_shared/teacherCertificateContract";
import { useControlPlane } from "./useControlPlane";
import { READ_ONLY_REASON, ReadOnlyReason, readOnlyProps } from "./TeacherAgreementNotices";
import { prepareCertificateFile } from "./certificateImage";
import TeacherCertificatePublic from "./TeacherCertificatePublic";

// Wave B, slice B2 (Owner 29/11): the teacher's yoga certificates. The file goes to a private bucket only the Owner reads. Learners see the
// verify badge while at least one certificate is accepted and the public profile is approved; since slice C (Owner 2/12) they also see a
// certificate, with its file, only when the teacher ticks it in TeacherCertificatePublic and the Owner accepted and did not block it.
// No expiry field (Owner 29/11). Every state shown is what the server answered.
type Item = { id: string; title: string; issuer: string; issued_year: number; verify_url: string; mime: string; size_bytes: number;
  status: "pending" | "accepted" | "not_accepted" | "revoked"; uploaded_at: string | null; decided_at: string | null; teacher_note: string };
type Badge = CertificateBadge;
type Model = { items: Item[]; badge: Badge };

const statusLabel: Record<Item["status"], string> = { pending: "Chờ Owner xem", accepted: "Owner đã nhận", not_accepted: "Owner chưa nhận", revoked: "Owner đã thu hồi" };
const errorText: Record<string, string> = {
  certificate_limit_reached: "Bạn đã có 5 chứng chỉ đang dùng hoặc đã thử tải 10 lần trong 24 giờ. Xóa bớt hoặc thử lại sau.",
  consent_required: "Cần đồng ý cho Một chút yoga lưu tệp trước khi gửi.",
  invalid_certificate: "Có ô chưa hợp lệ. Kiểm tra lại tên, nơi cấp, năm cấp và link.",
  upload_mismatch: "Tệp không đúng loại hoặc lớn hơn 10 MB nên đã bị bỏ. Chọn tệp JPG, PNG hoặc PDF khác.",
  upload_missing: "Tệp chưa tải lên xong. Thử gửi lại.",
  certificate_not_found: "Không tìm thấy chứng chỉ này. Trang đã tải lại.",
  certificate_conflict: "Chứng chỉ vừa đổi trạng thái. Trang đã tải lại.",
  active_teacher_required: "Tài khoản này chưa có quyền giảng viên đang hiệu lực.",
  certificate_storage_unavailable: "Kho tệp đang bận. Thử lại sau ít phút.",
  // TM10: the server's agreement guard refused the upload; the form keeps what was typed.
  media_agreement_required: READ_ONLY_REASON,
};
const consentText = "Tôi đồng ý cho Một chút yoga lưu tệp này để kiểm tra hồ sơ. Tôi có thể xóa tệp bất cứ lúc nào; khi xóa, nhãn xác minh có thể tắt.";
const thisYear = new Date().getFullYear();
const validModel = (x: unknown): x is Model => !!x && typeof x === "object" && Array.isArray((x as Model).items) && !!(x as Model).badge;
const blank = { title: "", issuer: "", year: "", verifyUrl: "" };


// `readOnly` (TM10, Owner 21/12): part A is not held, so no certificate is added; viewing and deleting stay open.
export default function TeacherCertificates({ userId, readOnly = false }: { userId: string; readOnly?: boolean }) {
  const { invoke, upload } = useControlPlane(userId);
  const [model, setModel] = useState<Model | null>(null);
  const [loadFailed, setLoadFailed] = useState("");
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(blank);
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const { data, code } = await invoke({ action: "certificates_read" });
    if (code === "stale") return;
    if (!validModel(data)) { setLoadFailed(errorText[code] ?? "Chưa tải được danh sách chứng chỉ. Thử lại."); return; }
    setLoadFailed(""); setModel(data);
  }, [invoke]);
  useEffect(() => { setModel(null); void load(); }, [load]);

  const reset = () => { setForm(blank); setFile(null); setConsent(false); setProblem(""); setAdding(false); };

  const send = async () => {
    if (busy || readOnly) return;
    setError(""); setNotice("");
    const fields = { title: form.title.trim().replace(/\s+/g, " "), issuer: form.issuer.trim().replace(/\s+/g, " "), issuedYear: Number(form.year.trim()), verifyUrl: form.verifyUrl.trim() };
    if (!validCertificate(fields)) { setProblem(`Cần tên chứng chỉ, nơi cấp (tối đa 120 ký tự, không dùng < hoặc >), năm cấp từ 1950 đến ${thisYear}; link kiểm tra nếu có phải bắt đầu bằng https://.`); return; }
    if (!file) { setProblem("Chọn tệp ảnh hoặc PDF của chứng chỉ."); return; }
    if (!(certificateMimes as readonly string[]).includes(file.type) || file.size < 1 || file.size > certificateMaxBytes) { setProblem("Tệp cần là JPG, PNG hoặc PDF và không lớn hơn 10 MB."); return; }
    if (!consent) { setProblem(errorText.consent_required); return; }
    setProblem(""); setBusy(true);
    try {
      // A picture is shrunk and encoded again in this browser (drops location and device data); a PDF goes as it is.
      const prepared = await prepareCertificateFile(file);
      if ("problem" in prepared) { setProblem("Không đọc được ảnh này. Chọn tệp JPG, PNG hoặc PDF khác."); return; }
      const upload_ = prepared.file;
      if (!(certificateMimes as readonly string[]).includes(upload_.type) || upload_.size < 1 || upload_.size > certificateMaxBytes) { setProblem("Tệp cần là JPG, PNG hoặc PDF và không lớn hơn 10 MB."); return; }
      const begun = await invoke({ action: "certificate_begin", fields, mime: upload_.type, size: upload_.size, consentVersion: certificateConsentVersion });
      if (begun.code === "stale") return;
      const b = begun.data as { id?: string; path?: string; token?: string; bucket?: string } | null;
      if (!b?.id || !b.path || !b.token || !b.bucket) { setError(errorText[begun.code] ?? "Chưa gửi được. Thử lại sau."); return; }
      const sent = await upload(b.bucket, b.path, b.token, upload_);
      if (sent === "stale") return;
      if (!sent) { setError("Tải tệp lên chưa xong. Kiểm tra mạng rồi gửi lại; lần gửi dở sẽ tự hết hạn."); return; }
      const done = await invoke({ action: "certificate_finish", certificateId: b.id });
      if (done.code === "stale") return;
      if (!done.data?.receipt) { setError(errorText[done.code] ?? "Chưa xác định chứng chỉ đã được gửi hay chưa. Tải lại trang để đối chiếu."); await load(); return; }
      setNotice("Đã gửi chứng chỉ cho Owner xem. Học viên chưa thấy gì: họ chỉ thấy khi Owner đã nhận và bạn bật “Hiện trên trang giảng viên”."); reset(); await load();
    } finally { setBusy(false); }
  };

  const view = async (item: Item) => {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const { data, code } = await invoke({ action: "certificate_open", certificateId: item.id });
      if (code === "stale") return;
      if (typeof data?.url !== "string") { setError(errorText[code] ?? "Chưa mở được tệp. Thử lại."); return; }
      window.open(data.url, "_blank", "noopener,noreferrer");
    } finally { setBusy(false); }
  };

  const remove = async (item: Item) => {
    if (busy || !window.confirm(`Xóa chứng chỉ “${item.title}”? Tệp sẽ bị xóa khỏi MCY${item.status === "accepted" ? ", nhãn xác minh có thể tắt, và nếu đang hiện cho học viên thì chứng chỉ rời trang ngay" : ""}.`)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { data, code } = await invoke({ action: "certificate_delete", certificateId: item.id });
      if (code === "stale") return;
      if (!data?.receipt) { setError(errorText[code] ?? "Chưa xác định đã xóa hay chưa. Tải lại trang để đối chiếu."); await load(); return; }
      setNotice((data.receipt as { fileRemoved?: boolean }).fileRemoved ? "Đã xóa chứng chỉ và tệp." : "Đã xóa chứng chỉ. Tệp sẽ được xóa khỏi kho trong lần dọn tiếp theo.");
      await load();
    } finally { setBusy(false); }
  };

  return <section className="owner-panel teacher-certificates" aria-label="Chứng chỉ yoga">
    <div className="owner-panel-heading"><div><span className="owner-kicker">CHỨNG CHỈ</span><h2>Chứng chỉ yoga</h2>
      <p>Không bắt buộc. Chỉ Owner xem được tệp bạn tải lên. Học viên thấy nhãn xác minh khi Owner đã nhận ít nhất một chứng chỉ và đã duyệt hồ sơ công khai của bạn. Họ chỉ thấy chính chứng chỉ (kèm ảnh hoặc PDF) khi bạn bật “Hiện trên trang giảng viên” cho từng chứng chỉ ở phần dưới.</p></div></div>
    {loadFailed && !model ? <><p className="owner-error" role="alert">{loadFailed}</p><button type="button" className="tw-button" onClick={() => void load()}>Thử lại</button></>
      : !model ? <p role="status">Đang tải chứng chỉ…</p> : <>
      <p className="tw-note" data-testid="badge-line">{badgeLine(model.badge)}</p>
      {model.items.length === 0 ? <p className="tw-hint">Chưa có chứng chỉ nào.</p>
        : <table className="teacher-cert-table"><thead><tr><th scope="col">Chứng chỉ</th><th scope="col">Nơi cấp</th><th scope="col">Năm</th><th scope="col">Trạng thái</th><th scope="col">Thao tác</th></tr></thead>
          <tbody>{model.items.map(item => <tr key={item.id}>
            <td>{item.title}</td><td>{item.issuer}</td><td>{item.issued_year}</td>
            <td><span className={`tw-auto${item.status === "accepted" ? "" : " is-waiting"}`}>{statusLabel[item.status]}</span>
              {item.status === "not_accepted" && item.teacher_note && <><br /><small data-testid="cert-teacher-note">Owner: {item.teacher_note}</small></>}</td>
            <td className="teacher-cert-actions"><button type="button" className="tw-button" disabled={busy} onClick={() => void view(item)}>Xem tệp</button>
              <button type="button" className="tw-button" disabled={busy} onClick={() => void remove(item)}>Xóa</button></td>
          </tr>)}</tbody></table>}
      {!adding || readOnly ? <div className="teacher-profile-actions"><button type="button" className="tw-button" disabled={busy} {...readOnlyProps(readOnly, "tma-why-cert")} onClick={() => { if (readOnly) return; setAdding(true); setNotice(""); }}>Thêm chứng chỉ</button>{readOnly && <ReadOnlyReason id="tma-why-cert" />}</div>
        : <div className="teacher-cert-form" role="group" aria-label="Thêm chứng chỉ">
          <div className="tw-field teacher-profile-field"><label htmlFor="cert-title">Tên chứng chỉ *</label>
            <input id="cert-title" maxLength={120} disabled={busy} placeholder="Ví dụ: RYT 200 giờ" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></div>
          <div className="tw-row">
            <div className="tw-field teacher-profile-field"><label htmlFor="cert-issuer">Nơi cấp *</label>
              <input id="cert-issuer" maxLength={120} disabled={busy} value={form.issuer} onChange={e => setForm({ ...form, issuer: e.target.value })} /></div>
            <div className="tw-field teacher-profile-field"><label htmlFor="cert-year">Năm cấp *</label>
              <input id="cert-year" className="tw-input-short" inputMode="numeric" maxLength={4} disabled={busy} value={form.year} onChange={e => setForm({ ...form, year: e.target.value })} /></div>
          </div>
          <div className="tw-field teacher-profile-field"><label htmlFor="cert-url">Link kiểm tra (không bắt buộc)</label>
            <input id="cert-url" maxLength={300} disabled={busy} placeholder="https://…" value={form.verifyUrl} onChange={e => setForm({ ...form, verifyUrl: e.target.value })} /></div>
          <div className="tw-field teacher-profile-field"><label htmlFor="cert-file">Tệp chứng chỉ *</label>
            <span className="tw-hint" id="cert-file-hint">JPG, PNG hoặc PDF, tối đa 10 MB. Chụp rõ cả tờ.</span>
            <input id="cert-file" type="file" aria-describedby="cert-file-hint" accept="image/jpeg,image/png,application/pdf" disabled={busy} onChange={e => setFile(e.target.files?.[0] ?? null)} /></div>
          <label className="teacher-cert-consent"><input type="checkbox" checked={consent} disabled={busy} onChange={e => setConsent(e.target.checked)} /> {consentText}</label>
          {problem && <p className="owner-error" role="alert">{problem}</p>}
          <div className="teacher-profile-actions">
            <button type="button" className="tw-button" disabled={busy} onClick={reset}>Hủy</button>
            <button type="button" className="owner-primary" disabled={busy} onClick={() => void send()}>{busy ? "Đang gửi…" : "Gửi Owner xem"}</button>
          </div>
        </div>}
    </>}
    {error && <p className="owner-error" role="alert">{error}</p>}
    {notice && <p className="owner-success" role="status">{notice}</p>}
    {model && model.items.length > 0 && <TeacherCertificatePublic userId={userId} statusOf={Object.fromEntries(model.items.map(i => [i.id, i.status]))}
      refreshKey={model.items.map(i => `${i.id}:${i.status}`).join("|")} />}
  </section>;
}
