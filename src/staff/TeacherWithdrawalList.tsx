import { useEffect, useState } from "react";
import { agreementDate, listMyWithdrawalItems, type TeacherAgreementState, type WithdrawalItem } from "./teacherAgreementApi";
import { ReadOnlyReason, readOnlyProps, withdrawnALine } from "./TeacherAgreementNotices";
import "./teacher-agreement.css";

// TM10 (Owner approved 21/12/2026) and TM11: after part A is withdrawn, "Việc của tôi" shows what the Owner decided for each item the
// learners could see. Results only, never the Owner's reason. A failed or empty read stays quiet: the page then shows only the line that
// the withdrawal was recorded (N11), which is true whatever the list says.

const CHIP: Record<WithdrawalItem["state"], { label: string; tone: string }> = {
  waiting: { label: "Chờ Owner xem", tone: "review" },
  removed: { label: "Đã gỡ khỏi học viên", tone: "off" },
  kept: { label: "Vẫn hiện cho học viên", tone: "live" },
};
// "Bài video · phiên bản đã xuất bản" is the board's line for a lesson. The board has no line for a live class or a proposal, so these two use
// the names the teacher sidebar already gives those pages.
const KIND: Record<WithdrawalItem["kind"], string> = {
  lesson: "Bài video · phiên bản đã xuất bản",
  live_class: "Lớp trực tuyến",
  proposal: "Đề xuất lớp",
};

export type WithdrawalTarget = "lessons" | "live" | "proposals";
const TARGET: Record<WithdrawalItem["kind"], WithdrawalTarget> = { lesson: "lessons", live_class: "live", proposal: "proposals" };

export default function TeacherWithdrawalList({ state, onOpen }: { state: TeacherAgreementState; onOpen: (target: WithdrawalTarget) => void }) {
  const [items, setItems] = useState<WithdrawalItem[] | null>(null);
  useEffect(() => {
    let live = true;
    void listMyWithdrawalItems().then(result => { if (live) setItems(result.ok ? result.value : []); });
    return () => { live = false; };
  }, [state.last_event_at]);

  const when = agreementDate(state.last_event_at);
  if (items === null) return null;
  const waiting = items.filter(item => item.state === "waiting").length;
  const removed = items.filter(item => item.state === "removed").length;
  const kept = items.filter(item => item.state === "kept").length;
  const line = items.length === 0 ? (when ? withdrawnALine(when) : "")
    : waiting > 0 ? "Đã ghi việc rút phần A ngày " + when + ". Owner đang xem " + items.length + " bài đã hiện cho học viên."
    : "Owner đã xem xong " + items.length + " bài đã hiện cho học viên: " + removed + " bài đã gỡ, " + kept + " bài vẫn hiện.";
  if (!line) return null;

  return <section className="tma-wl" aria-label="Bài đã hiện cho học viên sau khi rút phần A">
    <p className="tma-status" role="status" data-testid="tma-wl-line">{line}</p>
    {items.length > 0 && <ul className="tma-wl-list">{items.map((item, index) => {
      const why = "tma-wl-why-" + index;
      return <li key={item.item_id} className="tma-wl-row" data-testid="tma-wl-row">
        <div className="tma-wl-main">
          <b className="tma-wl-title">{item.title}</b>
          <small className="tma-wl-kind">{KIND[item.kind]}</small>
          <span className={"tma-chip is-" + CHIP[item.state].tone}>{CHIP[item.state].label}</span>
        </div>
        <div className="tma-wl-act">
          <button type="button" className="tma-btn is-sm" onClick={() => onOpen(TARGET[item.kind])}>Xem</button>
          <button type="button" className="tma-btn is-sm is-dis" {...readOnlyProps(true, why)} onClick={() => undefined}>Sửa</button>
          <ReadOnlyReason id={why} />
        </div>
      </li>;
    })}</ul>}
  </section>;
}
