// Screen "Nhắc tập" while the reminder is on (board frame E; frame F for a failed switch-off; frame D's sentence when the
// phone has since blocked notifications, so the screen never claims a reminder that will not show).
import { useRef, useState } from "react";
import { MobileScroll, useFlow } from "../mobile";
import { turnReminderOff, useReminderBlocked, useSavedReminder } from "./reminderDevice";
import { formatDays, formatTime, REMINDER_BODY, REMINDER_TITLE, type Reminder } from "./reminderModel";
import { ReminderSheet } from "./ReminderSheet";
import "./reminder.css";

export default function ReminderScreen() {
  const flow = useFlow();
  const saved = useSavedReminder();
  // The screen keeps its last values while it slides away after "Tắt nhắc".
  const last = useRef<Reminder | null>(saved);
  if (saved) last.current = saved;
  const reminder = last.current;
  const [sheetOpen, setSheetOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [working, setWorking] = useState(false);

  const blocked = useReminderBlocked(!sheetOpen);

  const turnOff = async () => {
    setWorking(true);
    setFailed(false);
    const done = await turnReminderOff();
    setWorking(false);
    if (done) flow.pop();
    else setFailed(true);
  };

  return <MobileScroll className="mcy-scroll"><main className="mcy-page mcy-reminder-page" data-testid="reminder-screen">
    {failed && <><p className="mcy-reminder-info" role="alert">Chưa đặt được nhắc. Bạn thử lại.</p>
      <button type="button" className="mcy-action" disabled={working} onClick={() => { void turnOff(); }}>Thử lại</button></>}
    {blocked && <p className="mcy-reminder-info" role="status">Máy đang chặn thông báo của Một chút yoga. Bạn có thể mở lại trong phần Cài đặt của máy.</p>}
    <div className="mcy-reminder-sample" aria-label="Mẫu thông báo"><strong>{REMINDER_TITLE}</strong><span>{REMINDER_BODY}</span></div>
    {reminder && <div className="mcy-reminder-summary">
      <span><strong>{formatTime(reminder)}</strong><small>{formatDays(reminder.days)}</small></span>
      <span>{blocked ? "Máy đang chặn" : "Đang bật"}</span>
    </div>}
    <button type="button" className="mcy-action" disabled={working} onClick={() => setSheetOpen(true)}>Đổi ngày giờ</button>
    <button type="button" className="mcy-quiet-link" disabled={working} onClick={() => { void turnOff(); }}>Tắt nhắc</button>
    <p className="mcy-reminder-note">Khung tối ở trên là mẫu thông báo sẽ hiện ngoài app.</p>
    <ReminderSheet open={sheetOpen} onOpenChange={setSheetOpen} />
  </main></MobileScroll>;
}
