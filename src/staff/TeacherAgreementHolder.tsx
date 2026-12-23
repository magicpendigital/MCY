import { useEffect, useRef, useState } from "react";
import TeacherAgreementCard from "./TeacherAgreementCard";
import { withdrawnALine } from "./TeacherAgreementNotices";
import { agreementDate, type TeacherAgreementState } from "./teacherAgreementApi";
import "./teacher-agreement.css";

// TM10 (Owner approved 21/12/2026): a former teacher who still holds an agreement record (the server's "holder") may read it and withdraw,
// nothing else. No teaching menu, no "Đồng ý" anywhere (the server refuses agree to a holder). The status read carries no role, so the page
// cannot tell an ended account (N8) from a locked workspace (N10); it uses N8.

export default function TeacherAgreementHolder({ state, onState, onSignOut }: {
  state: TeacherAgreementState;
  onState: (next: TeacherAgreementState) => void;
  onSignOut: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [line, setLine] = useState("");
  useEffect(() => { heading.current?.focus(); }, []);
  const withdrawn = state.status === "withdrawn_a";
  const when = agreementDate(state.last_event_at);
  // After part A is withdrawn the page keeps one line above the card (N11); other changes (withdrawing B) show the card's own line.
  const shown = withdrawn ? (when ? withdrawnALine(when) : "") : line;

  return <main className="tma-page"><section className="tma-holder" role="region" aria-labelledby="tma-holder-h">
    <h1 className="tma-h1" id="tma-holder-h" ref={heading} tabIndex={-1}>Thỏa thuận hình ảnh của bạn</h1>
    {!withdrawn && <p className="tma-holder-intro">Tài khoản giảng viên của bạn đã ngừng hoạt động. Bạn vẫn xem và rút đồng ý thỏa thuận hình ảnh ở trang này.</p>}
    {shown && <p className="tma-status" role="status" data-testid="tma-holder-line">{shown}</p>}
    <TeacherAgreementCard state={state} onState={onState} onReview={() => undefined} holder onLine={setLine} />
    {!withdrawn && <p className="tma-holder-note">Trang này chỉ có thỏa thuận hình ảnh. Các chức năng giảng dạy không mở cho tài khoản này.</p>}
    <div className="tma-actions">
      <button type="button" className="tma-btn" onClick={onSignOut}>Đăng xuất</button>
    </div>
  </section></main>;
}
