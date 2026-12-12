import { useEffect, useRef, useState } from "react";
import { useFlow, useKeyboard } from "../mobile";
import { useRoutes } from "../app/navigation";
import { readUnread } from "./notifyApi";
import { onNotificationsRead } from "./readSignal";
import { bellLabel } from "./notifyView";
import "./notifications.css";

// LC1a bell on Cá nhân (board "LC1 Học viên · thông báo" R2): one unread call each time Cá nhân opens, and again after the list marked
// items read (Cá nhân stays mounted under the list, review M1); no polling, nothing on Hôm nay.
// Renders nothing for guests (never mounted), on Android/iOS, when the Owner switch is off or when the count cannot be read.
export default function NotificationBell({ userId }: { userId: string }) {
  const flow = useFlow();
  const routes = useRoutes();
  const keyboard = useKeyboard();
  const [unread, setUnread] = useState<number | null>(null);
  const account = useRef(userId);
  account.current = userId;
  const [round, setRound] = useState(0);
  const shownFor = useRef<string | null>(null);
  useEffect(() => onNotificationsRead(() => setRound(value => value + 1)), []);

  useEffect(() => {
    let current = true;
    if (shownFor.current !== userId) { shownFor.current = userId; setUnread(null); }
    void readUnread(userId).then(result => {
      if (!current || account.current !== userId) return;
      setUnread(result.status === "ok" ? result.unread + result.foldedUnread : null);
    });
    return () => { current = false; };
  }, [userId, round]);

  if (unread === null) return null;
  return <div className="mcy-nf-bell-slot">
    <button type="button" className="mcy-nf-bell" aria-label={bellLabel(unread)} data-testid="notification-bell" onClick={() => { keyboard.hide(); flow.push(routes.notificationCenter); }}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15L6 16.5Z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></svg>
      {unread > 0 && <span className="mcy-nf-bell-dot" aria-hidden="true" />}
    </button>
  </div>;
}
