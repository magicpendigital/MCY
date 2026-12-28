// Sheet "Nhắc tôi tập" (board docs/design/2026-12-25-g2-g3-de-xuat.html, frames B, D, F; Owner 28/12/2026).
// The phone's own permission box (frame C) appears only after "Bật nhắc"; nothing here draws or imitates it.
import { useEffect, useState } from "react";
import { MotionConfig } from "motion/react";
import { BottomSheet } from "../mobile";
import { savedReminder, turnReminderOn, type TurnOnResult } from "./reminderDevice";
import { DAYS, DEFAULT_REMINDER, formatTime, parseTime } from "./reminderModel";
import "./reminder.css";

type Step = "pick" | "working" | Exclude<TurnOnResult, "on">;

export function ReminderSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [step, setStep] = useState<Step>("pick");
  const [time, setTime] = useState(formatTime(DEFAULT_REMINDER));
  const [days, setDays] = useState<number[]>(DEFAULT_REMINDER.days);
  useEffect(() => {
    if (!open) return;
    const current = savedReminder() ?? DEFAULT_REMINDER;
    setStep("pick");
    setTime(formatTime(current));
    setDays(current.days);
  }, [open]);

  const chosen = parseTime(time);
  const submit = async () => {
    if (!chosen || !days.length) return;
    setStep("working");
    const result = await turnReminderOn({ ...chosen, days });
    if (result === "on") onOpenChange(false);
    else setStep(result);
  };
  const toggle = (day: number) => setDays(current => current.indexOf(day) >= 0 ? current.filter(item => item !== day) : [...current, day].sort((a, b) => a - b));
  const working = step === "working";
  const title = step === "blocked" ? "Chưa bật được nhắc" : step === "failed" ? "Nhắc tập" : "Nhắc tôi tập";

  // "Giảm chuyển động" on the board: the sheet appears at once instead of sliding.
  return <MotionConfig reducedMotion="user"><BottomSheet open={open} onOpenChange={next => { if (next || !working) onOpenChange(next); }} title={title}
    description={step === "pick" || working ? "Bạn chọn ngày và giờ. Đổi hoặc tắt bất cứ lúc nào." : undefined} snap={0.76}>
    <div className="mcy-sheet-actions mcy-reminder-sheet" data-testid="reminder-sheet" aria-busy={working}>
      {step === "blocked" ? <>
        <p className="mcy-reminder-text" role="alert">Máy đang chặn thông báo của Một chút yoga. Bạn có thể mở lại trong phần Cài đặt của máy.</p>
        <button type="button" className="mcy-action" onClick={() => onOpenChange(false)}>Đã hiểu</button>
      </> : step === "failed" ? <>
        <p className="mcy-reminder-info" role="alert">Chưa đặt được nhắc. Bạn thử lại.</p>
        <button type="button" className="mcy-action" onClick={() => { void submit(); }}>Thử lại</button>
      </> : <>
        <input type="time" className="mcy-reminder-time" aria-label="Giờ nhắc" value={time} disabled={working} onChange={event => setTime(event.target.value)} />
        <div className="mcy-reminder-days" role="group" aria-label="Ngày nhắc">
          {DAYS.map(item => <button key={item.day} type="button" aria-label={item.long} aria-pressed={days.indexOf(item.day) >= 0} disabled={working} onClick={() => toggle(item.day)}><span>{item.short}</span></button>)}
        </div>
        <button type="button" className="mcy-action" disabled={working || !chosen || !days.length} onClick={() => { void submit(); }}>{working ? "Đang đặt…" : "Bật nhắc"}</button>
        <button type="button" className="mcy-quiet-link" disabled={working} onClick={() => onOpenChange(false)}>Để sau</button>
      </>}
    </div>
  </BottomSheet></MotionConfig>;
}
