// LC1a learner notifications on this device: web only (same rule as LC0 live classes; the Android/iOS apps make no call), signed-in
// accounts only, through the account-bound Supabase client (the session's JWT). Nothing is cached on the device; every read asks again.
import { getAccountBoundSupabaseClient } from "../backend/supabase";
import { supabaseLiveInvoke } from "../backend/liveClassesClient";
import {
  markMineRead, readMyNotifications, readMyPrefs, readMyUnread, saveMyPrefs,
  type NotifyListRead, type NotifyPrefChoice, type NotifyPrefs, type NotifyPrefsRead, type NotifyUnreadRead, type NotifyWrite,
} from "../backend/notificationsClient";
import { liveClassesOnThisDevice } from "../classes/liveApi";
import { announceNotificationsRead } from "./readSignal";

export function notificationsOnThisDevice(): boolean {
  return liveClassesOnThisDevice();
}

async function invokeFor(userId: string) {
  return supabaseLiveInvoke(await getAccountBoundSupabaseClient(userId));
}

export async function readUnread(userId: string): Promise<NotifyUnreadRead> {
  if (!notificationsOnThisDevice()) return { status: "off" };
  try { return await readMyUnread(await invokeFor(userId)); } catch { return { status: "unavailable" }; }
}

export async function readList(userId: string, before?: { at: string; id: string }): Promise<NotifyListRead> {
  if (!notificationsOnThisDevice()) return { status: "off" };
  try { return await readMyNotifications(await invokeFor(userId), before); } catch { return { status: "unavailable" }; }
}

/** Marks the shown unread items read (see `markReadPlan`), then lets the bell ask again. */
export async function markRead(userId: string, plan: { ids: string[]; all: boolean }): Promise<boolean> {
  if (!notificationsOnThisDevice()) return false;
  let ok = false;
  try { ok = await markMineRead(await invokeFor(userId), plan); } catch { ok = false; }
  announceNotificationsRead();
  return ok;
}

export async function readPrefs(userId: string): Promise<NotifyPrefsRead> {
  if (!notificationsOnThisDevice()) return { status: "off" };
  try { return await readMyPrefs(await invokeFor(userId)); } catch { return { status: "unavailable" }; }
}

export async function savePrefs(userId: string, choice: NotifyPrefChoice, revision: number, consentCurrent: boolean): Promise<NotifyWrite<NotifyPrefs>> {
  if (!notificationsOnThisDevice() || !consentCurrent) return { status: "off" };
  try { return await saveMyPrefs(await invokeFor(userId), choice, revision, consentCurrent); } catch { return { status: "unavailable" }; }
}
