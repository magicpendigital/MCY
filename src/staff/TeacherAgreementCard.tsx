import { useEffect, useRef, useState, type ReactNode } from "react";
import { newId } from "../compat";
import { TEACHER_MEDIA_AGREEMENT_TEXT as TEXT, TEACHER_MEDIA_AGREEMENT_VERSION } from "../../supabase/functions/_shared/teacherMediaAgreementContract";
import { agreementDate, getAgreementStatus, recordAgreement, withdrawAgreement, type TeacherAgreementState } from "./teacherAgreementApi";
import { agreementTextMatches } from "./TeacherAgreementScreen";
import { AgreementFullText, agreementLimitText } from "./TeacherAgreementText";
import { withdrawnALine } from "./TeacherAgreementNotices";
import "./teacher-agreement.css";

// TM4 (Owner approved 21/12/2026): "Cá nhân" in the teacher sidebar. The agreement card shows what the teacher agreed to and lets
// them withdraw part B, withdraw part A (which also withdraws B, Owner decision Q4) or agree to part B later (Q5). Every change is a
// server write; the card shows only what the server answered. The support address is the public contact address of the public pages (Owner 23/12/2026).

const SUPPORT = "magicpendigital@gmail.com";
const OFFLINE = "Chưa gửi được vì mạng đang gián đoạn nên chưa xác nhận được lựa chọn của bạn đã ghi hay chưa. Kiểm tra mạng rồi bấm \"Thử lại\"; bấm lại không ghi trùng.";
const STALE = "Thỏa thuận vừa được cập nhật nên lựa chọn của bạn chưa được ghi. Hãy đọc lại bản mới nhất rồi chọn lại.";
const FAILED = "Chưa ghi được lựa chọn của bạn. Hãy thử lại sau ít phút.";

const FOCUSABLE = "button:not([disabled]), input:not([disabled]), a[href], [tabindex=\"0\"]";

/** A modal without the native dialog element or the inert-attribute trick (iOS 15.0-15.3): focus starts on the safe control, Tab stays inside, Escape cancels. */
function Dialog({ titleId, title, onCancel, locked, children }: { titleId: string; title: string; onCancel: () => void; locked: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const cancel = useRef(onCancel); cancel.current = onCancel;
  const lock = useRef(locked); lock.current = locked;
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const node = box.current;
    const safe = node?.querySelector<HTMLElement>("[data-safe]") ?? node;
    safe?.focus();
    const onKey = (event: KeyboardEvent) => {
      const root = box.current;
      if (!root) return;
      if (event.key === "Escape") { event.preventDefault(); if (!lock.current) cancel.current(); return; }
      if (event.key !== "Tab") return;
      const items = Array.prototype.slice.call(root.querySelectorAll<HTMLElement>(FOCUSABLE)) as HTMLElement[];
      if (!items.length) { event.preventDefault(); root.focus(); return; }
      const first = items[0]; const last = items[items.length - 1]; const now = document.activeElement;
      const inside = now instanceof Node && root.contains(now) && now !== root;
      if (!inside) { event.preventDefault(); (event.shiftKey ? last : first).focus(); }
      else if (event.shiftKey && now === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && now === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); if (opener && document.contains(opener)) opener.focus(); };
  }, []);
  return <div className="tma-back"><div ref={box} tabIndex={-1} className="tma-dlg" role="dialog" aria-modal="true" aria-labelledby={titleId}>
    <h2 id={titleId}>{title}</h2>{children}
  </div></div>;
}

type Which = "withdraw-a" | "withdraw-b" | "agree-b";
type Problem = "" | "offline" | "stale" | "failed";

export default function TeacherAgreementCard({ state, onState, onReview, holder = false, onLine }: {
  state: TeacherAgreementState;
  /** The server answered with this state (after a change, or after a stale answer). */
  onState: (next: TeacherAgreementState) => void;
  /** "Xem lại thỏa thuận": open the full-page agreement (when part A is not held). Never shown to a holder. */
  onReview: () => void;
  /** TM10 holder page: a former teacher may read and withdraw, never agree (no "Xem lại thỏa thuận", no "Đồng ý phần B"); chips carry the date. */
  holder?: boolean;
  /** When given, the status line after a change goes to the page (the holder page shows it above the card) instead of inside the card. */
  onLine?: (line: string) => void;
}) {
  const [open, setOpen] = useState<Which | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<Problem>("");
  const [agreeB, setAgreeB] = useState(false);
  const [line, setLine] = useState("");
  const [full, setFull] = useState(false);
  const pending = useRef<{ id: string; which: Which } | null>(null);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

  const holdsA = state.status === "agreed_a" || state.status === "agreed_a_b";
  const stale = state.status === "needs_reagree";
  // What the server holds, even when it was agreed on an older text (needs_reagree keeps part_a / part_b of that text).
  const heldA = state.part_a && state.status !== "withdrawn_a" && state.status !== "none";
  const heldB = heldA && state.part_b;
  const textOk = agreementTextMatches(state);
  const withdrawn = state.status === "withdrawn_a";
  // N12 (holder page): the chip carries the date the server last wrote. The contract has one date per teacher, not one per part.
  const dated = holder && state.last_event_at ? " · " + agreementDate(state.last_event_at) : "";
  const close = () => { if (saving) return; setOpen(null); setProblem(""); setAgreeB(false); pending.current = null; };

  const confirm = async (which: Which) => {
    if (saving) return;
    if (!pending.current || pending.current.which !== which) pending.current = { id: newId(), which };
    const requestId = pending.current.id;
    setSaving(true);
    const result = which === "agree-b"
      ? await recordAgreement({ versionId: TEACHER_MEDIA_AGREEMENT_VERSION, partB: true, source: "personal", requestId })
      : await withdrawAgreement({ versionId: TEACHER_MEDIA_AGREEMENT_VERSION, part: which === "withdraw-a" ? "a" : "b", source: "personal", requestId });
    if (!live.current) return;
    setSaving(false);
    if (result.ok) {
      const next = result.value.agreement;
      pending.current = null; setOpen(null); setProblem(""); setAgreeB(false);
      const when = agreementDate(next.last_event_at);
      const said = which === "withdraw-b" ? "Đã ghi việc rút phần B ngày " + when + (holdsA ? ". Phần A vẫn còn hiệu lực." : ".")
        : which === "withdraw-a" ? withdrawnALine(when)
        : "Đã ghi việc đồng ý phần B ngày " + when + ".";
      if (onLine) onLine(said); else setLine(said);
      onState(next);
      return;
    }
    const { code, network } = result.failure;
    if (code === "agreement_version_stale" || code === "agreement_text_changed" || code === "agreement_withdraw_required") {
      pending.current = null; setProblem("stale"); setAgreeB(false);
      const fresh = await getAgreementStatus();
      if (live.current && fresh.ok) onState(fresh.value);
      return;
    }
    setProblem(network || code === "teacher_service_unavailable" ? "offline" : "failed");
  };

  const message = problem === "offline" ? OFFLINE : problem === "stale" ? STALE : problem === "failed" ? FAILED : "";
  const alert = message && <p className="tma-alert" role="alert">{message}</p>;
  const limitBox = <p className="tma-limit">{agreementLimitText()}</p>;
  const hint = <p className="tma-hint">Bạn cũng có thể gửi email cho đầu mối hỗ trợ: {SUPPORT}.</p>;
  const retry = problem === "offline";

  return <section className="tma-ag" role="region" aria-label="Thỏa thuận hình ảnh">
    <h2>Thỏa thuận hình ảnh</h2>
    <p className="tma-meta">Phiên bản {TEACHER_MEDIA_AGREEMENT_VERSION} · bạn xem lại toàn văn bất cứ lúc nào{state.last_event_at ? " · lần ghi gần nhất " + agreementDate(state.last_event_at) : ""}</p>
    {line && <p className="tma-status" role="status">{line}</p>}

    <div className="tma-prow">
      <div className="tma-prow-main">
        <h3>Phần A · hiện bài học trong ứng dụng</h3>
        <span className={"tma-state " + (holdsA ? "is-yes" : stale ? "is-old" : "is-no")}>{holdsA ? "Đã đồng ý" + dated : stale ? (heldA ? "Đã đồng ý bản cũ " + (state.agreed_version ?? "") + ": cần đồng ý lại" : "Cần đồng ý lại: văn bản đã đổi") : withdrawn ? "Đã rút" + dated : "Chưa đồng ý"}</span>
        <p>Tên hiển thị, lời giới thiệu, ảnh chân dung, hình ảnh và giọng nói của bạn trong bài học, và tên bạn ghi là người dạy.</p>
      </div>
      <div className="tma-prow-act">
        {heldA && <button type="button" className="tma-btn is-sm is-danger" onClick={() => setOpen("withdraw-a")}>Rút phần A</button>}
        {!holdsA && !holder && <button type="button" className="tma-btn is-sm" onClick={onReview}>Xem lại thỏa thuận</button>}
      </div>
    </div>

    <div className="tma-prow">
      <div className="tma-prow-main">
        <h3>Phần B · giới thiệu và truyền thông (không bắt buộc)</h3>
        <span className={"tma-state " + (heldB && holdsA ? "is-yes" : heldB ? "is-old" : "is-no")}>{heldB && holdsA ? "Đã đồng ý" + dated : heldB ? "Đã đồng ý bản cũ " + (state.agreed_version ?? "") + ": cần đồng ý lại" : holder && withdrawn ? "Đã rút" + dated : "Chưa đồng ý"}</span>
        <p>Dùng tên, ảnh chân dung và hình ảnh trích từ video để giới thiệu ứng dụng và khoá học trên cửa hàng ứng dụng, trang web, mạng xã hội.</p>
      </div>
      <div className="tma-prow-act">
        {heldB && <button type="button" className="tma-btn is-sm is-danger" onClick={() => setOpen("withdraw-b")}>Rút phần B</button>}
        {holdsA && !heldB && textOk && !holder && <button type="button" className="tma-btn is-sm" onClick={() => setOpen("agree-b")}>Đồng ý phần B</button>}
      </div>
    </div>

    <p className="tma-ag-foot">
      <button type="button" className="tma-link tma-linkbtn" aria-expanded={full} onClick={() => setFull(v => !v)}>Đọc lại toàn văn thỏa thuận</button>
      {" · Cần giúp: gửi email cho đầu mối hỗ trợ " + SUPPORT + "."}
    </p>
    {full && <AgreementFullText />}

    {open === "withdraw-b" && <Dialog titleId="tma-wb" title="Rút phần B?" onCancel={close} locked={saving}>
      <p>Chúng tôi sẽ ngừng dùng tên, ảnh chân dung và hình ảnh trích từ video bài học của bạn để giới thiệu ứng dụng và khoá học. Bài học của bạn vẫn hiện trong ứng dụng như phần A.</p>
      {limitBox}{hint}{alert}
      <div className="tma-actions">
        <button type="button" className="tma-btn" data-safe disabled={saving} onClick={close}>Giữ nguyên</button>
        <button type="button" className="tma-btn is-pri" aria-busy={saving ? "true" : undefined} disabled={saving} onClick={() => { void confirm("withdraw-b"); }}>{saving ? "Đang ghi…" : retry ? "Thử lại" : "Rút phần B"}</button>
      </div>
    </Dialog>}

    {open === "withdraw-a" && <Dialog titleId="tma-wa" title="Rút phần A?" onCancel={close} locked={saving}>
      <p>Owner sẽ xem và quyết định việc gỡ từng bài học đã hiện cho học viên. Bài nào chưa được gỡ thì vẫn hiện cho đến khi Owner quyết.</p>
      <p>Bạn chưa soạn hoặc xuất bản được cho đến khi đồng ý lại. Rút phần A cũng là rút phần B.</p>
      {limitBox}{hint}{alert}
      <div className="tma-actions">
        <button type="button" className="tma-btn" data-safe disabled={saving} onClick={close}>Giữ nguyên</button>
        <button type="button" className="tma-btn is-danger" aria-busy={saving ? "true" : undefined} disabled={saving} onClick={() => { void confirm("withdraw-a"); }}>{saving ? "Đang ghi…" : retry ? "Thử lại" : "Rút phần A"}</button>
      </div>
    </Dialog>}

    {open === "agree-b" && <Dialog titleId="tma-ab" title="Đồng ý phần B?" onCancel={close} locked={saving}>
      <h3 className="tma-h2">{TEXT.partB.heading}</h3>
      <label className="tma-check">
        <input className="tma-in" type="checkbox" checked={agreeB} disabled={saving} aria-labelledby="tma-ab-t" onChange={event => setAgreeB(event.target.checked)} />
        <span className="tma-box" aria-hidden="true" />
        <span className="tma-check-body" id="tma-ab-t">{TEXT.partB.paragraphs.map((p, i) => <span className="tma-p" key={i}>{p}</span>)}</span>
      </label>
      <p className="tma-hint tma-hint-top" id="tma-ab-hint">Chọn ô trên để bật nút "Đồng ý phần B". Không chọn cũng không sao; phần A vẫn như cũ.</p>
      {alert}
      <div className="tma-actions">
        <button type="button" className="tma-btn" data-safe disabled={saving} onClick={close}>Hủy</button>
        <button type="button" className={"tma-btn is-pri" + (!agreeB || saving ? " is-dis" : "")} aria-disabled={!agreeB || saving ? "true" : undefined} aria-busy={saving ? "true" : undefined} aria-describedby="tma-ab-hint"
          onClick={() => { if (agreeB && !saving) void confirm("agree-b"); }}>{saving ? "Đang ghi…" : retry ? "Thử lại" : "Đồng ý phần B"}</button>
      </div>
    </Dialog>}
  </section>;
}
