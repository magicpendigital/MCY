// G3 reminder, device part: the only file that talks to @capacitor/local-notifications, loaded when it is first needed.
// Installed app only. The permission is asked for in turnReminderOn alone, which runs after the learner presses "Bật nhắc".
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { useEffect, useState, useSyncExternalStore } from "react";
import { parseReminder, REMINDER_IDS, REMINDER_KEY, reminderNotifications, type Reminder } from "./reminderModel";

export type TurnOnResult = "on" | "blocked" | "failed";

const CHANNEL_ID = "mcy-reminder";
export const remindersOnThisDevice = () => Capacitor.isNativePlatform();

// ---- the saved choice (null = off) ----
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
let cache: { raw: string | null; value: Reminder | null } = { raw: null, value: null };
export function savedReminder(): Reminder | null {
  let raw: string | null = null;
  try { raw = window.localStorage.getItem(REMINDER_KEY); } catch { raw = null; }
  if (raw !== cache.raw) cache = { raw, value: parseReminder(raw) };
  return cache.value;
}
function save(reminder: Reminder | null): boolean {
  try {
    if (reminder) window.localStorage.setItem(REMINDER_KEY, JSON.stringify(reminder));
    else window.localStorage.removeItem(REMINDER_KEY);
  } catch {
    return false;
  }
  listeners.forEach(listener => listener());
  return true;
}
export const useSavedReminder = () => useSyncExternalStore(subscribe, savedReminder, savedReminder);

// ---- the phone ----
// The plugin object answers any property, `then` included, so it must never be returned from an async function on its own.
const load = () => import("@capacitor/local-notifications");
type Notifications = Awaited<ReturnType<typeof load>>["LocalNotifications"];

const ids = (list: number[]) => ({ notifications: list.map(id => ({ id })) });

// One operation at a time, so "Tắt nhắc" cannot be overtaken by the set-again that runs on start.
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work, work);
  queue = next.catch(() => undefined);
  return next;
}

async function schedule(notifications: Notifications, reminder: Reminder) {
  const android = Capacitor.getPlatform() === "android";
  if (android) await notifications.createChannel({ id: CHANNEL_ID, name: "Nhắc tập", importance: 3 });
  const next = reminderNotifications(reminder, android ? CHANNEL_ID : undefined);
  // New times first (same ids replace the old ones), then the days that are no longer chosen.
  await notifications.schedule({ notifications: next });
  const unused = REMINDER_IDS.filter(id => !next.some(item => item.id === id));
  if (unused.length) await notifications.cancel(ids(unused));
}

/** True when the phone will not show the reminder: permission taken back, or its Android channel switched off. */
async function blocked(notifications: Notifications): Promise<boolean> {
  if ((await notifications.checkPermissions()).display !== "granted") return true;
  if (Capacitor.getPlatform() !== "android") return false;
  try {
    const { channels } = await notifications.listChannels();
    return channels.some(channel => channel.id === CHANNEL_ID && channel.importance === 0);
  } catch {
    return false; // Android 7 has no channels
  }
}

/** A set that did not finish may have armed some days: clear them all, then put back what the app still shows. */
async function restore(notifications: Notifications, previous: Reminder | null) {
  try {
    await notifications.cancel(ids(REMINDER_IDS));
    if (previous) await schedule(notifications, previous);
  } catch { /* the learner is told it failed and can try again or switch it off */ }
}

export function turnReminderOn(reminder: Reminder): Promise<TurnOnResult> {
  return inTurn(async () => {
    try {
      const { LocalNotifications } = await load();
      if ((await LocalNotifications.checkPermissions()).display !== "granted") {
        if ((await LocalNotifications.requestPermissions()).display !== "granted") return "blocked";
      }
      if (await blocked(LocalNotifications)) return "blocked";
      const previous = savedReminder();
      try {
        await schedule(LocalNotifications, reminder);
        // Without a saved choice the app could not show or switch off what it just set.
        if (save(reminder)) return "on";
      } catch { /* put back below */ }
      await restore(LocalNotifications, previous);
      return "failed";
    } catch {
      return "failed";
    }
  });
}

export function turnReminderOff(): Promise<boolean> {
  return inTurn(async () => {
    try {
      const { LocalNotifications } = await load();
      await LocalNotifications.cancel(ids(REMINDER_IDS));
      return save(null);
    } catch {
      return false;
    }
  });
}

async function reminderBlocked(): Promise<boolean> {
  try {
    const { LocalNotifications } = await load();
    return await blocked(LocalNotifications);
  } catch {
    return false;
  }
}

/** Whether the phone would hide the reminder, looked at while `active` and again on coming back from Settings. */
export function useReminderBlocked(active: boolean): boolean {
  const [value, setValue] = useState(false);
  useEffect(() => {
    if (!active) return;
    let alive = true;
    const check = () => { void reminderBlocked().then(next => { if (alive) setValue(next); }); };
    check();
    const listener = CapacitorApp.addListener("resume", check);
    listener.catch(() => undefined);
    return () => { alive = false; void listener.then(handle => handle.remove()).catch(() => undefined); };
  }, [active]);
  return value;
}

/** On start: Android forgets alarms after a force stop, so a saved reminder is set again. Never asks for anything. */
export function rearmReminder(): Promise<void> {
  if (!remindersOnThisDevice()) return Promise.resolve();
  return inTurn(async () => {
    const reminder = savedReminder();
    if (!reminder) return;
    try {
      const { LocalNotifications } = await load();
      if (!await blocked(LocalNotifications)) await schedule(LocalNotifications, reminder);
    } catch { /* the reminder screen says so if it cannot be set */ }
  });
}
