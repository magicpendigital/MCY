import { useEffect, useRef, useState } from "react";
import { newId } from "../compat";
import {
  TEACHER_MEDIA_AGREEMENT_TEXT as TEXT, TEACHER_MEDIA_AGREEMENT_TEXT_HASH, TEACHER_MEDIA_AGREEMENT_VERSION,
} from "../../supabase/functions/_shared/teacherMediaAgreementContract";
import { getAgreementStatus, recordAgreement, type TeacherAgreementSource, type TeacherAgreementState } from "./teacherAgreementApi";
import { AgreementCommonTerms, AgreementVersionLine } from "./TeacherAgreementText";
import "./teacher-agreement.css";

// TM1/TM2 (Owner approved 21/12/2026): the full-page agreement shown after sign-in and the second step, before the invitation is
// accepted. Part A is needed for the lessons to appear in the app; part B is optional. Neither box is ticked for the teacher.
// "Đồng ý và tiếp tục" is only a click away once A is ticked; "Để sau" is always there. Text comes from the shared contract, word for word.

export type AgreementScreenProps = {
  state: TeacherAgreementState;
  source: TeacherAgreementSource;
  /** The server accepted the choice; `next` is the state it answered with. */
  onAgreed: (next: TeacherAgreementState) => void;
  /** "Để sau". */
  onLater: () => void;
  /** A fresher state was read (after a stale answer). */
  onState: (next: TeacherAgreementState) => void;
};

type Phase = "idle" | "saving" | "stale" | "offline" | "failed";

/** The text this page ships is the version the server holds; otherwise nothing is offered to agree to (board TM2, 503 case). */
export const agreementTextMatches = (state: TeacherAgreementState): boolean =>
  state.current_version === TEACHER_MEDIA_AGREEMENT_VERSION && state.current_text_hash === TEACHER_MEDIA_AGREEMENT_TEXT_HASH;

export default function TeacherAgreementScreen({ state, source, onAgreed, onLater, onState }: AgreementScreenProps) {
  const [a, setA] = useState(false);
  const [b, setB] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [unavailable, setUnavailable] = useState(false);
  // One id per intended write; a retry of the same choice reuses it so the server never records it twice.
  const pending = useRef<{ id: string; partB: boolean } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const live = useRef(true);
  useEffect(() => { live.current = true; heading.current?.focus(); return () => { live.current = false; }; }, []);

  const textOk = agreementTextMatches(state) && !unavailable;
  const saving = phase === "saving";

  const submit = async () => {
    if (!a || saving || !textOk) return;
    if (!pending.current || pending.current.partB !== b) pending.current = { id: newId(), partB: b };
    const attempt = pending.current;
    setPhase("saving");
    const result = await recordAgreement({ versionId: TEACHER_MEDIA_AGREEMENT_VERSION, partB: b, source, requestId: attempt.id });
    if (!live.current) return;
    if (result.ok) { pending.current = null; onAgreed(result.value.agreement); return; }
    const { code, network } = result.failure;
    if (code === "agreement_version_stale" || code === "agreement_text_changed" || code === "agreement_withdraw_required") {
      pending.current = null;
      setA(false); setB(false);
      setPhase("stale");
      const fresh = await getAgreementStatus();
      if (live.current && fresh.ok) onState(fresh.value);
      return;
    }
    if (code === "agreement_text_unavailable") { pending.current = null; setUnavailable(true); setPhase("idle"); return; }
    if (network || code === "teacher_service_unavailable") { setPhase("offline"); return; }
    pending.current = null;
    setPhase("failed");
  };

  const agreeLabel = saving ? "Đang ghi…" : phase === "offline" ? "Thử lại" : TEXT.buttons.agree;
  const blocked = !a || saving;
  const hintText = !a ? "Chọn phần A để bật nút \"" + TEXT.buttons.agree + "\"." : "Phần B không bắt buộc. Bạn vẫn tiếp tục được khi không chọn phần B.";

  return <main className="tma-page" aria-labelledby="tma-title">
    <section className="tma-card">
      <h1 className="tma-h1" id="tma-title" tabIndex={-1} ref={heading}>{TEXT.title}</h1>
      <p className="tma-intro">{TEXT.intro}</p>

      <div className="tma-part">
        <label className={"tma-check" + (saving ? " is-locked" : "")}>
          <input className="tma-in" type="checkbox" checked={a} disabled={saving || !textOk} aria-required="true" aria-labelledby="tma-a-h" aria-describedby="tma-a-p"
            onChange={event => { setA(event.target.checked); if (!event.target.checked) setB(false); }} />
          <span className="tma-box" aria-hidden="true" />
          <span className="tma-check-body">
            <span className="tma-h2" id="tma-a-h">{TEXT.partA.heading}</span>
            <span id="tma-a-p">{TEXT.partA.paragraphs.map((p, i) => <span className="tma-p" key={i}>{p}</span>)}</span>
          </span>
        </label>
      </div>

      <div className="tma-part">
        <label className={"tma-check" + (saving ? " is-locked" : "")}>
          <input className="tma-in" type="checkbox" checked={b} disabled={saving || !textOk} aria-labelledby="tma-b-h" aria-describedby="tma-b-p"
            onChange={event => setB(event.target.checked)} />
          <span className="tma-box" aria-hidden="true" />
          <span className="tma-check-body">
            <span className="tma-h2" id="tma-b-h">{TEXT.partB.heading}</span>
            <span id="tma-b-p">{TEXT.partB.paragraphs.map((p, i) => <span className="tma-p" key={i}>{p}</span>)}</span>
          </span>
        </label>
      </div>

      <AgreementCommonTerms />
      <AgreementVersionLine />

      <div className="tma-foot">
        {phase === "stale" && <p className="tma-alert" role="alert">Thỏa thuận vừa được cập nhật nên lựa chọn của bạn chưa được ghi. Trang đã hiện bản mới nhất; xin bạn đọc lại và chọn lại.</p>}
        {phase === "offline" && <p className="tma-alert" role="alert">Chưa gửi được vì mạng đang gián đoạn nên chưa xác nhận được lựa chọn của bạn đã ghi hay chưa. Kiểm tra mạng rồi bấm "Thử lại"; bấm lại không ghi trùng.</p>}
        {phase === "failed" && <p className="tma-alert" role="alert">Chưa ghi được lựa chọn của bạn. Hãy thử lại sau ít phút.</p>}
        {!textOk && <p className="tma-alert" role="alert">Chưa hiện được văn bản thỏa thuận mới nhất nên chưa thể ghi lựa chọn của bạn. Hãy tải lại trang hoặc thử lại sau.</p>}
        {saving
          ? <p className="tma-hint" id="tma-hint" role="status">Đang ghi lựa chọn của bạn. Xin đợi một chút.</p>
          : <p className="tma-hint" id="tma-hint">{hintText}</p>}
        <div className="tma-actions">
          {textOk && <button type="button" className={"tma-btn is-pri" + (blocked ? " is-dis" : "")} aria-disabled={blocked ? "true" : undefined} aria-busy={saving ? "true" : undefined}
            aria-describedby="tma-hint" onClick={() => { void submit(); }}>{agreeLabel}</button>}
          <button type="button" className="tma-btn" disabled={saving} onClick={onLater}>{TEXT.buttons.later}</button>
        </div>
      </div>
    </section>
  </main>;
}
