import { useEffect, useRef, useState } from "react";
import { MobileScroll, useFlow, useKeyboard } from "../mobile";
import { useRoutes } from "../app/navigation";
import type { NotifyFolded, NotifyItem } from "../backend/notificationsClient";
import { markAllRead, readList, readPrefs } from "./notifyApi";
import { foldedText, groupItems, learnerText, whenLabel } from "./notifyView";
import "./notifications.css";

// LC1a learner "Thông báo" (board "LC1 Học viên · thông báo" stops 1, 2, 4, 5 and the states). The list is read once when the screen
// opens; if anything is new it is marked read on the server right away and still shown under "MỚI" until the screen closes
// ("Mục đã đọc khi mở danh sách"). A tap opens Lớp của tôi (the board's "đúng buổi đó" deep link is not built: plan difference).
type View =
  | { kind: "loading" }
  | { kind: "off" }
  | { kind: "error" }
  | { kind: "ready"; items: NotifyItem[]; folded: NotifyFolded[]; hasMore: boolean };

export default function NotificationsScreen({ userId }: { userId: string }) {
  const flow = useFlow();
  const routes = useRoutes();
  const keyboard = useKeyboard();
  const [view, setView] = useState<View>({ kind: "loading" });
  const [remindersOff, setRemindersOff] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const account = useRef(userId);
  account.current = userId;
  const marked = useRef(false);

  useEffect(() => {
    let current = true;
    void Promise.all([readList(userId), readPrefs(userId)]).then(([list, prefs]) => {
      if (!current || account.current !== userId) return;
      setRemindersOff(prefs.status === "ok" && prefs.prefs.enabled && !prefs.prefs.consentCurrent);
      if (list.status === "off") { setView({ kind: "off" }); return; }
      if (list.status === "unavailable") { setView({ kind: "error" }); return; }
      setView({ kind: "ready", items: list.list.items, folded: list.list.folded, hasMore: list.list.hasMore });
      const anyNew = list.list.unread > 0 || list.list.folded.some(row => row.unread > 0);
      if (anyNew && !marked.current) { marked.current = true; void markAllRead(userId); }
    });
    return () => { current = false; };
  }, [userId, attempt]);

  const openClasses = () => { keyboard.hide(); flow.push(routes.myClasses); };
  const openReminders = () => { keyboard.hide(); flow.push(routes.notifications); };
  const loadMore = async () => {
    if (view.kind !== "ready" || !view.hasMore || loadingMore) return;
    const last = view.items[view.items.length - 1];
    if (!last) return;
    setLoadingMore(true);
    setMoreError(false);
    const result = await readList(userId, { at: last.createdAt, id: last.id });
    if (account.current !== userId) return;
    setLoadingMore(false);
    if (result.status !== "ok") { setMoreError(true); return; }
    setView(previous => previous.kind === "ready" ? { ...previous, items: previous.items.concat(result.list.items), hasMore: result.list.hasMore } : previous);
  };

  const now = Date.now();
  const row = (item: NotifyItem) => {
    const text = learnerText(item);
    const fresh = !item.read;
    return <li key={item.id}><button type="button" className="mcy-nf-item" data-fresh={fresh ? "true" : "false"} data-kind={item.kind} onClick={openClasses}>
      <span className="mcy-nf-dot" aria-hidden="true" />
      <span className="mcy-nf-body">
        {fresh && <span className="mcy-nf-new">MỚI</span>}
        <span className="mcy-nf-title">{text.title}</span>
        <span className="mcy-nf-meta">{text.pill && <span className="mcy-nf-pill" data-tone={text.tone}>{text.pill}</span>}{text.meta} · {whenLabel(item.createdAt, now)}</span>
      </span>
    </button></li>;
  };

  let body: React.ReactNode;
  if (view.kind === "loading") body = <p className="mcy-nf-state" role="status">Đang tải…</p>;
  else if (view.kind === "off") body = <p className="mcy-nf-state" role="status">Thông báo lớp chưa mở. Lịch vẫn xem ở Lớp của tôi.</p>; // NHÁP (learner "off" copy is not on the board)
  else if (view.kind === "error") body = <div className="mcy-nf-state" role="alert">Chưa tải được thông báo. Kiểm tra kết nối rồi thử lại.<br /><button type="button" className="mcy-nf-retry" onClick={() => { setView({ kind: "loading" }); setAttempt(value => value + 1); }}>Thử lại</button></div>;
  else if (!view.items.length && !view.folded.length) body = <p className="mcy-nf-state" role="status">Chưa có thông báo. Đổi giờ, hủy buổi và lịch lớp của bạn sẽ hiện ở đây.</p>;
  else {
    const { fresh, earlier } = groupItems(view.items);
    body = <>
      {fresh.length > 0 && <><span className="mcy-section-label">MỚI</span><ul className="mcy-nf-list" aria-label="Thông báo mới">{fresh.map(row)}</ul></>}
      {view.folded.length > 0 && <ul className="mcy-nf-list" aria-label="Thay đổi đã gộp">{view.folded.map(folded => {
        const text = foldedText(folded);
        return <li key={folded.day}><button type="button" className="mcy-nf-item" data-fresh={folded.unread > 0 ? "true" : "false"} data-testid="notification-folded" onClick={openClasses}>
          <span className="mcy-nf-dot" aria-hidden="true" /><span className="mcy-nf-body"><span className="mcy-nf-title">{text.title}</span><span className="mcy-nf-meta">{text.meta}</span></span>
        </button></li>;
      })}</ul>}
      {earlier.length > 0 && <><span className="mcy-section-label">TRƯỚC ĐÓ</span><ul className="mcy-nf-list" aria-label="Thông báo trước đó">{earlier.map(row)}</ul></>}
      {view.hasMore && <button type="button" className="mcy-nf-more" disabled={loadingMore} onClick={() => { void loadMore(); }}>{loadingMore ? "Đang tải…" : "Xem thông báo cũ hơn"}</button>}{/* NHÁP */}
      {moreError && <p className="mcy-nf-state" role="alert">Chưa tải thêm được. Thử lại sau.</p>}{/* NHÁP */}
      <p className="mcy-nf-footnote">Chạm một mục để mở Lớp của tôi. Mục đã đọc khi mở danh sách.</p>
    </>;
  }

  return <MobileScroll className="mcy-scroll"><main className="mcy-page" data-testid="notification-center">
    {remindersOff && <div className="mcy-nf-off-note" role="status" data-testid="reminders-off-note">Nhắc lịch lớp đang tắt. Bạn vẫn nhận tin đổi giờ, hủy buổi và ghi danh.<br /><button type="button" onClick={openReminders}>Đổi trong Nhắc tập</button></div>}
    {body}
    {/* NHÁP: the only way into Nhắc tập while the K0 HV-09 row stays hidden on Cá nhân (Owner to decide). */}
    {!remindersOff && view.kind !== "off" && <button type="button" className="mcy-nf-more" data-testid="open-reminder-settings" onClick={openReminders}>Chỉnh nhắc lịch lớp trong Nhắc tập</button>}
  </main></MobileScroll>;
}
