// G3 reminder, pure part (board docs/design/2026-12-25-g2-g3-de-xuat.html, Owner 28/12/2026): one reminder that the learner
// sets, off by default, no streak and no "you missed it". The choice stays on this device and is never sent anywhere.

/** days: 1 = Monday (T2) … 7 = Sunday (CN), in the order the screen shows them. */
export type Reminder = { hour: number; minute: number; days: number[] };

export const REMINDER_KEY = "mcy.reminder.v1";
export const DEFAULT_REMINDER: Reminder = { hour: 7, minute: 0, days: [1, 3, 5] };
export const DAYS = [
  { day: 1, short: "T2", long: "Thứ Hai" }, { day: 2, short: "T3", long: "Thứ Ba" }, { day: 3, short: "T4", long: "Thứ Tư" },
  { day: 4, short: "T5", long: "Thứ Năm" }, { day: 5, short: "T6", long: "Thứ Sáu" }, { day: 6, short: "T7", long: "Thứ Bảy" },
  { day: 7, short: "CN", long: "Chủ nhật" },
] as const;
export const REMINDER_TITLE = "Một chút yoga";
export const REMINDER_BODY = "Đến giờ bạn đã hẹn. Một chút là đủ.";

const ID_BASE = 7100;
export const reminderId = (day: number) => ID_BASE + day;
export const REMINDER_IDS = DAYS.map(item => reminderId(item.day));

/** Capacitor and both phones count weekdays from Sunday = 1. */
export const platformWeekday = (day: number) => (day % 7) + 1;

const whole = (value: unknown, min: number, max: number): value is number => Number.isInteger(value) && Number(value) >= min && Number(value) <= max;

export function parseReminder(raw: string | null): Reminder | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<Reminder> | null;
    if (!data || !whole(data.hour, 0, 23) || !whole(data.minute, 0, 59) || !Array.isArray(data.days)) return null;
    const days = DAYS.map(item => item.day as number).filter(day => data.days!.indexOf(day) >= 0);
    return days.length ? { hour: data.hour, minute: data.minute, days } : null;
  } catch {
    return null;
  }
}

const two = (value: number) => String(value).padStart(2, "0");
export const formatTime = (reminder: Pick<Reminder, "hour" | "minute">) => `${two(reminder.hour)}:${two(reminder.minute)}`;
export function parseTime(value: string): { hour: number; minute: number } | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)(:\d\d(\.\d+)?)?$/.exec(value);
  return match ? { hour: Number(match[1]), minute: Number(match[2]) } : null;
}
export const formatDays = (days: number[]) => DAYS.filter(item => days.indexOf(item.day) >= 0).map(item => item.short).join(", ");

/**
 * One repeating notification per chosen day. isExactNotification stays false on purpose: the plugin's default opens
 * Android's "Alarms & reminders" settings, and a few minutes either way does not matter for a practice reminder.
 */
export function reminderNotifications(reminder: Reminder, channelId?: string) {
  return reminder.days.map(day => ({
    id: reminderId(day),
    title: REMINDER_TITLE,
    body: REMINDER_BODY,
    schedule: { on: { weekday: platformWeekday(day), hour: reminder.hour, minute: reminder.minute }, allowWhileIdle: true },
    isExactNotification: false,
    smallIcon: "ic_stat_mcy",
    iconColor: "#425d48",
    // Android takes its sound from the channel. iOS is silent unless a sound is named; an unknown name is the system's.
    ...(channelId ? { channelId } : { sound: "default" }),
  }));
}
