import { useEffect, useMemo, useRef, useState } from "react";
import { reviewChecks, type ReviewChecklist } from "../../supabase/functions/_shared/contentReviewContract";
import { BULK_EXEMPT_CHECKS, BULK_MAX, REVIEW_DAILY_LIMIT, bulkCandidates, bulkCountConfirmed, bulkFormReady, bulkReceiptMatches, bulkSummary, type BulkRow } from "./bulkReview";

// Owner bulk review of video lessons and course groups (plan 2026-11-29-owner-bulk-review-lessons-courses.md).
// The Owner types ONE declaration of their own; each item then gets its own audited `review_content` call with the Owner's session, one at a time.
// The first call that is not confirmed stops the batch; nothing is retried, nothing is filled in or approved for the Owner, and approval never publishes.
type Run = (body: Record<string, unknown>, write: boolean) => Promise<Record<string, unknown> | null>;
type Row = BulkRow & { author_kind: "teacher" | "mcy"; author_label: string | null };
const emptyChecks = () => Object.fromEntries(reviewChecks.map(k => [k, false])) as ReviewChecklist;
export const BULK_REVIEW_DAILY_LIMIT = REVIEW_DAILY_LIMIT;

export function BulkReviewPanel({ rows, labels, run, disabled, onOpen, onDone }: {
  rows: Row[]; labels: Record<string, string>; run: Run; disabled: boolean; onOpen: (itemId: string) => void;
  onDone: (message: string, stopped: boolean) => void | Promise<void>;
}) {
  const candidates = useMemo(() => bulkCandidates(rows), [rows]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [qualification, setQualification] = useState("");
  const [basis, setBasis] = useState("");
  const [rights, setRights] = useState("");
  const [checks, setChecks] = useState<ReviewChecklist>(emptyChecks);
  const [typed, setTyped] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [working, setWorking] = useState(false);
  const [progress, setProgress] = useState("");
  const [result, setResult] = useState("");
  const guard = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const chosen = candidates.filter(r => picked.has(r.item_id));
  const ready = bulkFormReady({ qualification, basis, rights, checks }, reviewChecks);
  const countOk = bulkCountConfirmed(typed, chosen.length);
  const hasCourse = chosen.some(r => r.kind === "course_group");
  const reset = () => { setConfirm(false); setTyped(""); };

  const send = async () => {
    if (guard.current || !ready || !countOk || chosen.length === 0) return;
    guard.current = true; setWorking(true); setConfirm(false); setResult("");
    const targets = chosen.slice();
    const written: string[] = [];
    let stopTitle = "", reason = "";
    try {
      for (const r of targets) {
        if (!alive.current) { stopTitle = r.title; reason = "màn hình đã đóng."; break; }
        setProgress(`Đang ghi ${written.length + 1}/${targets.length}: ${r.title}`);
        const data = await run({ action: "review_content", itemId: r.item_id, seq: r.seq, expectedRevision: r.review.revision, decision: "approved", qualification: qualification.trim(), reviewBasis: basis.trim(), rightsBasis: rights.trim(), checklist: checks }, true);
        if (!data) { stopTitle = r.title; reason = "máy chủ chưa xác nhận (xem thông báo ở trên)."; break; }
        if (!bulkReceiptMatches(data.receipt, r)) { stopTitle = r.title; reason = "biên nhận không khớp bài đã gửi."; break; }
        written.push(r.item_id);
      }
    } finally {
      guard.current = false;
      if (alive.current) { setWorking(false); setProgress(""); setTyped(""); }
    }
    const message = bulkSummary(written.length, targets.length, stopTitle, reason);
    if (alive.current) { setResult(message); setPicked(p => { const n = new Set(p); written.forEach(id => n.delete(id)); return n; }); }
    await onDone(message, Boolean(stopTitle));
  };

  const lock = disabled || working;
  return <section className="owner-hub-share owner-hub-bulk owner-bulk-review" aria-label="Duyệt hàng loạt bài video và khóa">
    <h3>Duyệt hàng loạt bài video và khóa</h3>
    <p className="owner-hub-note">Bạn tự gõ <b>một</b> khai báo; hệ thống ghi <b>một bản duyệt riêng cho từng mục</b> bằng tài khoản của bạn, có nhật ký. Chỉ liệt kê phiên bản mới nhất đã gửi và đang chờ duyệt. Duyệt chưa làm nội dung hiện lên app; bật hiển thị là bước riêng. Mỗi 24 giờ tối đa {BULK_REVIEW_DAILY_LIMIT} lượt duyệt cho cả tài khoản; việc ghi dừng ở lần đầu không được xác nhận và không tự thử lại.</p>
    {candidates.length === 0 ? <p className="owner-hub-note">Không có bài video hoặc khóa nào đang chờ duyệt.</p> : <>
      <label className="owner-hub-legacy-all"><input type="checkbox" disabled={lock} checked={chosen.length === candidates.length} onChange={e => { setPicked(e.target.checked ? new Set(candidates.map(r => r.item_id)) : new Set()); reset(); }} /><span>Chọn tất cả đang chờ ({chosen.length}/{candidates.length})</span></label>
      <ul className="owner-bulk-review-list" aria-label="Mục đang chờ duyệt">{candidates.map(r => <li key={r.item_id}>
        <label><input type="checkbox" aria-label={`Duyệt ${r.title}`} disabled={lock} checked={picked.has(r.item_id)} onChange={e => { setPicked(p => { const n = new Set(p); if (e.target.checked) n.add(r.item_id); else n.delete(r.item_id); return n; }); reset(); }} />
          <span><strong>{r.title}</strong> <small>{r.kind === "course_group" ? "Khóa" : "Bài video"} · {r.author_kind === "mcy" ? "MCY biên soạn" : (r.author_label ?? "Giảng viên")} · phiên bản {r.seq}</small></span></label>
        <button type="button" disabled={lock} onClick={() => onOpen(r.item_id)}>Xem</button>
      </li>)}</ul>
      <fieldset disabled={lock}><legend>Khai báo của Owner (tự gõ, áp cho mọi mục đã chọn)</legend>
        <label className="owner-field">Chuyên môn và phạm vi của người duyệt<textarea maxLength={BULK_MAX.qualification} value={qualification} onChange={e => { setQualification(e.target.value); reset(); }} /></label>
        <label className="owner-field">Cơ sở duyệt nội dung<textarea maxLength={BULK_MAX.basis} value={basis} onChange={e => { setBasis(e.target.value); reset(); }} /></label>
        <label className="owner-field">Cơ sở bản quyền<textarea maxLength={BULK_MAX.rights} value={rights} onChange={e => { setRights(e.target.value); reset(); }} /></label>
        <div className="owner-review-checks">{reviewChecks.map(k => <label key={k}><input type="checkbox" checked={checks[k]} onChange={e => { setChecks({ ...checks, [k]: e.target.checked }); reset(); }} /><span>{labels[k] ?? k}{(BULK_EXEMPT_CHECKS as readonly string[]).includes(k) ? " (không bắt buộc)" : ""}</span></label>)}</div>
        <p className="owner-hub-note">Mỗi khai báo phải đúng với từng mục bạn chọn: bạn tự chịu trách nhiệm về chuyên môn, bản quyền và nội dung của từng bài. Mỗi ô văn bản cần ít nhất 10 ký tự.</p>
      </fieldset>
      {chosen.length > BULK_REVIEW_DAILY_LIMIT && <p className="owner-inline-warning" role="note">Bạn chọn {chosen.length} mục, nhiều hơn {BULK_REVIEW_DAILY_LIMIT} lượt duyệt tối đa mỗi 24 giờ. Máy chủ sẽ từ chối khi quá giới hạn và việc ghi dừng lại; phần còn lại làm tiếp sau.</p>}
      {hasCourse && <p className="owner-hub-note" role="note">Có khóa trong lựa chọn. Danh sách ghi bài video trước, khóa sau; hãy chắc các bài trong khóa cũng đã được duyệt.</p>}
      {!confirm && <button type="button" className="owner-primary" disabled={lock || chosen.length === 0 || !ready} onClick={() => setConfirm(true)}>Duyệt {chosen.length} mục đã chọn</button>}
      {confirm && <div role="alertdialog" aria-label="Xác nhận duyệt hàng loạt">
        <p><strong>Ghi bản duyệt "Đã duyệt" cho {chosen.length} mục bằng khai báo bạn vừa gõ?</strong> Mỗi mục có một dòng nhật ký riêng mang tên bạn. Có thể rút lại từng mục sau, nhưng không có nút "hủy cả lô".</p>
        <label className="owner-field">Gõ lại số lượng ({chosen.length}) để xác nhận<input inputMode="numeric" autoComplete="off" value={typed} onChange={e => setTyped(e.target.value)} /></label>
        <button type="button" className="owner-primary" disabled={working || !countOk || !ready} onClick={() => void send()}>Xác nhận duyệt {chosen.length} mục</button> <button type="button" disabled={working} onClick={reset}>Hủy</button>
      </div>}
    </>}
    {progress && <p role="status">{progress}</p>}
    {result && <p className="owner-success" role="status">{result}</p>}
  </section>;
}
