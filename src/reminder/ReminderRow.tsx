// The "Nhắc tập" row on Cá nhân: installed app only (board frame A). Off opens the sheet, on opens the reminder screen.
import { useState } from "react";
import { AccountRow } from "../app/ui/AccountRow";
import { remindersOnThisDevice, useReminderBlocked, useSavedReminder } from "./reminderDevice";
import { formatDays, formatTime } from "./reminderModel";
import { ReminderSheet } from "./ReminderSheet";

export function ReminderRow({ onOpen }: { onOpen: () => void }) {
  const reminder = useSavedReminder();
  const [sheetOpen, setSheetOpen] = useState(false);
  // The row does not say "Đang bật" while the phone would hide the notification.
  const blocked = useReminderBlocked(reminder !== null && !sheetOpen);
  if (!remindersOnThisDevice()) return null;
  return <>
    <AccountRow title="Nhắc tập" detail={reminder ? `${blocked ? "Máy đang chặn" : "Đang bật"} · ${formatTime(reminder)}, ${formatDays(reminder.days)}` : "Đang tắt"}
      onClick={() => { if (reminder) onOpen(); else setSheetOpen(true); }} />
    <ReminderSheet open={sheetOpen} onOpenChange={setSheetOpen} />
  </>;
}
