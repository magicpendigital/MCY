import { useEffect, useRef, useState } from "react";
import { useControlPlane } from "./useControlPlane";
import { markAllStaffRead, readStaffNotifications, readStaffUnread, type NotifyItem } from "../backend/notificationsClient";
import { foldedText, staffText, whenLabel } from "../notifications/notifyView";
import "./owner.css";
import "./owner-early-access.css";
import "./owner-live.css";
import "./staff-notifications.css";

// LC1a staff notifications (board "LC1 Giảng viên · Owner" stops 1–2 and the states). Teacher: section "Thông báo"; Owner: the
// list under "Thông báo lớp" in the live tab. Read once when opened; anything new is marked read on the server right away and still
// shown as new until the panel closes. Items carry codes only: no learner email, no practice data, no meeting link.
// Not built (plan differences): the sub-tabs "Lớp học / Duyệt bài" (only class items exist) and a deep link to one session.

type View = { kind: "loading" } | { kind: "off" } | { kind: "error" } | { kind: "ready"; items: NotifyItem[]; folded: { day: string; count: number; unread: number }[] };

export default function StaffNotificationsPanel({ userId, role, onOpenLive }: { userId: string; role: "teacher" | "owner"; onOpenLive?: () => void }) {
  const { invoke } = useControlPlane(userId);
  const [view, setView] = useState<View>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const marked = useRef(false);

  useEffect(() => {
    let active = true;
    void readStaffNotifications(invoke).then(result => {
      if (!active) return;
      if (result.status === "off") { setView({ kind: "off" }); return; }
      if (result.status === "unavailable") { setView({ kind: "error" }); return; }
      setView({ kind: "ready", items: result.list.items, folded: result.list.folded });
      const anyNew = result.list.unread > 0 || result.list.folded.some(row => row.unread > 0);
      if (anyNew && !marked.current) { marked.current = true; void markAllStaffRead(invoke); }
    });
    return () => { active = false; };
  }, [invoke, attempt]);

  if (role === "owner" && view.kind === "off") return null; // The Owner's switch panel already says the feature is off.
  const now = Date.now();
  const items = view.kind === "ready" ? view.items : [];
  const warnings = items.filter(item => staffText(item).tone === "warning");
  const rest = items.filter(item => staffText(item).tone !== "warning");
  const fresh = items.filter(item => !item.read).length;

  return <section className="owner-panel eao lco snf" aria-label="Thông báo" data-testid={`staff-notifications-${role}`}>
    <div className="owner-panel-heading"><div><span className="owner-kicker">{role === "teacher" ? "LỚP TRỰC TUYẾN" : "THÔNG BÁO CỦA BẠN"}</span>{/* NHÁP (Owner kicker) */}
      <h2>{role === "teacher" ? "Thông báo" : "Thông báo lớp"}</h2>
      {view.kind === "ready" && fresh > 0 && <p className="eao-muted">Tất cả ({fresh} mới)</p>}</div>
      <div className="eao-actions"><button type="button" disabled={view.kind === "loading"} onClick={() => { setView({ kind: "loading" }); setAttempt(v => v + 1); }}>Tải lại</button></div></div>

    {view.kind === "loading" && <p role="status" className="eao-muted">Đang tải…</p>}
    {view.kind === "off" && <p className="eao-note is-off" role="status">Owner đang tắt thông báo lớp. Lịch vẫn xem ở Đợt học của tôi.</p>}
    {view.kind === "error" && <div className="owner-error eao-retry" role="alert"><span>Chưa tải được thông báo. Kiểm tra kết nối rồi thử lại.</span><button type="button" onClick={() => { setView({ kind: "loading" }); setAttempt(v => v + 1); }}>Thử lại</button></div>}
    {view.kind === "ready" && !items.length && !view.folded.length && <p className="eao-empty">{role === "teacher" ? "Chưa có thông báo. Lịch buổi và việc cần làm của đợt sẽ hiện ở đây." : "Chưa có thông báo lớp."}</p>}{/* NHÁP (Owner empty) */}

    {warnings.map(item => {
      const text = staffText(item);
      return <div key={item.id} className="snf-warn" role="status" data-testid="staff-notify-warning">
        <strong>{text.title}</strong><p>{text.meta}</p>
        {text.action === "add_link" && onOpenLive && <button type="button" className="owner-primary" onClick={onOpenLive}>Thêm link</button>}
      </div>;
    })}
    {(rest.length > 0 || (view.kind === "ready" && view.folded.length > 0)) && <ul className="snf-list" aria-label="Thông báo lớp">
      {rest.map(item => {
        const text = staffText(item);
        return <li key={item.id} data-fresh={item.read ? "false" : "true"} data-kind={item.kind}>
          <span className="snf-dot" aria-hidden="true" />
          <div className="snf-body">
            {!item.read && <span className="snf-new">MỚI</span>}
            <strong>{text.title}</strong>
            <p>{text.pill && <span className={`eao-pill is-${text.tone === "cancelled" ? "off" : text.tone === "ready" ? "ok" : text.tone === "moved" ? "soon" : "info"}`}>{text.pill}</span>} {text.meta} · {whenLabel(item.createdAt, now)}</p>
          </div>
          {text.action === "open_session" && onOpenLive && <button type="button" onClick={onOpenLive}>Xem buổi</button>}
        </li>;
      })}
      {view.kind === "ready" && view.folded.map(folded => {
        const text = foldedText(folded);
        return <li key={folded.day} data-fresh={folded.unread > 0 ? "true" : "false"}><span className="snf-dot" aria-hidden="true" /><div className="snf-body"><strong>{text.title}</strong><p>Gộp lại để danh sách dễ đọc</p></div></li>;
      })}
    </ul>}
  </section>;
}

/** Sidebar count for the teacher's "Thông báo" item: one unread call when the workspace opens; nothing when off or unreadable. */
export function StaffNotifyCount({ userId }: { userId: string }) {
  const { invoke } = useControlPlane(userId);
  const [count, setCount] = useState(0);
  useEffect(() => {
    let active = true;
    void readStaffUnread(invoke).then(result => { if (active) setCount(result.status === "ok" ? result.unread + result.foldedUnread : 0); });
    return () => { active = false; };
  }, [invoke]);
  if (count <= 0) return null;
  return <span className="snf-badge" aria-label={`${count} mới`}>{count}</span>;
}
