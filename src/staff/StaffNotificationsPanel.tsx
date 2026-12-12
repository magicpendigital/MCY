import { useEffect, useRef, useState } from "react";
import { useControlPlane } from "./useControlPlane";
import { markReadPlan, markStaffRead, readStaffNotifications, readStaffUnread, type NotifyFolded, type NotifyItem } from "../backend/notificationsClient";
import { announceNotificationsRead, onNotificationsRead } from "../notifications/readSignal";
import { foldedText, staffText, whenLabel } from "../notifications/notifyView";
import "./owner.css";
import "./owner-early-access.css";
import "./owner-live.css";
import "./staff-notifications.css";

// LC1a staff notifications (board "LC1 Giảng viên · Owner" stops 1–2 and the states). Teacher: section "Thông báo"; Owner: the
// list under "Thông báo lớp" in the live tab. Read once when opened; the unread items on screen (by id, review L4) are marked read on
// the server right away and still shown as new until the panel closes; the sidebar count then asks again (review M1). Items carry codes only: no learner email, no practice data, no meeting link.
// Not built (plan differences): the sub-tabs "Lớp học / Duyệt bài" (only class items exist) and a deep link to one session.

type View = { kind: "loading" } | { kind: "off" } | { kind: "forbidden" } | { kind: "error" } | { kind: "ready"; items: NotifyItem[]; folded: NotifyFolded[]; hasMore: boolean };

export default function StaffNotificationsPanel({ userId, role, onOpenLive }: { userId: string; role: "teacher" | "owner"; onOpenLive?: () => void }) {
  const { invoke } = useControlPlane(userId);
  const [view, setView] = useState<View>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const marked = useRef<Set<string>>(new Set());
  const foldedMarked = useRef(false);
  const mounted = useRef(true);
  /** Bumped by every (re)load: an older page that answers after "Tải lại" belongs to a list no longer on screen, so it is neither
   * shown nor marked (review round 3, L-R3-1). */
  const generation = useRef(0);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  /** Same rule as the learner screen (review L4, round 2 A): ids on screen; `all` only from a first answer holding every unread item. */
  const markShown = (items: NotifyItem[], folded: NotifyFolded[], firstPageUnread: number | null) => {
    const plan = markReadPlan(items, foldedMarked.current ? [] : folded, firstPageUnread, marked.current);
    if (!plan.ids.length && !plan.all) return;
    plan.ids.forEach(id => marked.current.add(id));
    if (plan.all) { foldedMarked.current = true; items.forEach(item => marked.current.add(item.id)); }
    void markStaffRead(invoke, plan).then(() => { announceNotificationsRead(); });
  };

  useEffect(() => {
    let active = true;
    generation.current += 1;
    setMoreError(false);
    setLoadingMore(false);
    void readStaffNotifications(invoke).then(result => {
      if (!active) return;
      if (result.status === "forbidden") { setView({ kind: "forbidden" }); return; }
      if (result.status === "off") { setView({ kind: "off" }); return; }
      if (result.status === "unavailable") { setView({ kind: "error" }); return; }
      setView({ kind: "ready", items: result.list.items, folded: result.list.folded, hasMore: result.list.hasMore });
      markShown(result.list.items, result.list.folded, result.list.unread);
    });
    return () => { active = false; };
  }, [invoke, attempt]);

  // Older pages (review round 2 Medium): without them an unread item past the first 30 could never be seen nor marked.
  const loadMore = async () => {
    if (view.kind !== "ready" || !view.hasMore || loadingMore) return;
    const last = view.items[view.items.length - 1];
    if (!last) return;
    const asked = generation.current;
    setLoadingMore(true);
    setMoreError(false);
    const result = await readStaffNotifications(invoke, { at: last.createdAt, id: last.id });
    if (!mounted.current || asked !== generation.current) return;
    setLoadingMore(false);
    if (result.status !== "ok") { setMoreError(true); return; }
    setView(previous => previous.kind === "ready" ? { ...previous, items: previous.items.concat(result.list.items), hasMore: result.list.hasMore } : previous);
    markShown(result.list.items, [], null);
  };

  if (role === "owner" && (view.kind === "off" || view.kind === "forbidden")) return null; // The Owner's switch panel already says the feature is off.
  const now = Date.now();
  const items = view.kind === "ready" ? view.items : [];
  const warnings = items.filter(item => staffText(item).tone === "warning");
  const rest = items.filter(item => staffText(item).tone !== "warning");
  const fresh = items.filter(item => !item.read).length;

  return <section className="owner-panel eao lco snf" aria-label="Thông báo" data-testid={`staff-notifications-${role}`}>
    <div className="owner-panel-heading"><div><span className="owner-kicker">{role === "teacher" ? "LỚP TRỰC TUYẾN" : "THÔNG BÁO CỦA BẠN"}</span>{/* NHÁP (both kickers) */}
      <h2>{role === "teacher" ? "Thông báo" : "Thông báo lớp"}</h2>
      {view.kind === "ready" && fresh > 0 && <p className="eao-muted">Tất cả ({fresh} mới)</p>}{/* NHÁP */}</div>
      <div className="eao-actions"><button type="button" disabled={view.kind === "loading" || loadingMore} onClick={() => { setView({ kind: "loading" }); setAttempt(v => v + 1); }}>Tải lại</button>{/* NHÁP */}</div></div>
    {/* One polite live region (review L9); errors keep role="alert". */}
    <p className="snf-live" role="status">{view.kind === "loading" ? "Đang tải thông báo" : view.kind === "off" ? "Thông báo lớp đang tắt" : view.kind === "forbidden" ? "Chưa có quyền xem thông báo lớp" : view.kind === "ready" ? (items.length || view.folded.length ? `Đã tải ${items.length} thông báo` : "Chưa có thông báo") : ""}</p>{/* NHÁP (screen-reader text) */}

    {view.kind === "loading" && <p className="eao-muted">Đang tải…</p>}
    {view.kind === "forbidden" && <p className="eao-note is-off">Tài khoản này chưa có quyền xem thông báo lớp.</p>}{/* NHÁP */}
    {view.kind === "off" && <p className="eao-note is-off">Owner đang tắt thông báo lớp. Lịch vẫn xem ở Đợt học của tôi.</p>}
    {view.kind === "error" && <div className="owner-error eao-retry" role="alert"><span>Chưa tải được thông báo. Kiểm tra kết nối rồi thử lại.</span><button type="button" onClick={() => { setView({ kind: "loading" }); setAttempt(v => v + 1); }}>Thử lại</button></div>}
    {view.kind === "ready" && !items.length && !view.folded.length && <p className="eao-empty">{role === "teacher" ? "Chưa có thông báo. Lịch buổi và việc cần làm của đợt sẽ hiện ở đây." : "Chưa có thông báo lớp."}</p>}{/* NHÁP (Owner empty) */}

    {warnings.map(item => {
      const text = staffText(item);
      return <div key={item.id} className="snf-warn" data-testid="staff-notify-warning">
        <strong>{text.title}</strong><p>{text.meta}</p>
        {text.action === "add_link" && onOpenLive && <button type="button" className="owner-primary" onClick={onOpenLive}>Thêm link</button>}{/* NHÁP */}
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
          {text.action === "open_session" && onOpenLive && <button type="button" onClick={onOpenLive}>Xem buổi</button>}{/* NHÁP */}
        </li>;
      })}
      {view.kind === "ready" && view.folded.map(folded => {
        const text = foldedText(folded);
        return <li key={folded.day} data-fresh={folded.unread > 0 ? "true" : "false"}><span className="snf-dot" aria-hidden="true" /><div className="snf-body"><strong>{text.title}</strong><p>Gộp lại để danh sách dễ đọc</p>{/* NHÁP */}</div></li>;
      })}
    </ul>}
    {view.kind === "ready" && view.hasMore && <div className="eao-actions"><button type="button" data-testid="staff-notify-more" disabled={loadingMore} onClick={() => { void loadMore(); }}>{loadingMore ? "Đang tải…" : "Xem thông báo cũ hơn"}</button></div>}{/* NHÁP */}
    {moreError && <p className="owner-error" role="alert">Chưa tải thêm được. Thử lại sau.</p>}{/* NHÁP */}
  </section>;
}

/** Sidebar count for the teacher's "Thông báo" item: one unread call when the workspace opens and again after a list marked items read
 * (review M1); nothing when off or unreadable. Text, not a live region: the item's name carries the count (review L9). */
export function StaffNotifyCount({ userId }: { userId: string }) {
  const { invoke } = useControlPlane(userId);
  const [count, setCount] = useState(0);
  const [round, setRound] = useState(0);
  useEffect(() => onNotificationsRead(() => setRound(value => value + 1)), []);
  useEffect(() => {
    let active = true;
    void readStaffUnread(invoke).then(result => { if (active) setCount(result.status === "ok" ? result.unread + result.foldedUnread : 0); });
    return () => { active = false; };
  }, [invoke, round]);
  if (count <= 0) return null;
  return <span className="snf-badge" data-testid="staff-notify-count"><span aria-hidden="true">{count}</span><span className="snf-live">{count} mới</span></span>;
}
