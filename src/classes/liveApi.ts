// LC0 live classes on this device: web only (the Android/iOS apps keep only teacher feedback, board "Lớp của tôi" note), signed-in
// accounts only, through the account-bound Supabase client (the session's JWT). The overview is read once per account per app session;
// a failed read is not cached so a later visit can retry. The meeting link is never cached or stored.
import { Capacitor } from "@capacitor/core";
import { backendConfigured, getAccountBoundSupabaseClient } from "../backend/supabase";
import { readLiveOverview, requestMeetingLink, supabaseLiveInvoke, type JoinResult, type LiveOverviewRead } from "../backend/liveClassesClient";

export function liveClassesOnThisDevice(): boolean {
  try {
    return backendConfigured && !Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

async function invokeFor(userId: string) {
  return supabaseLiveInvoke(await getAccountBoundSupabaseClient(userId));
}

const overviews = new Map<string, Promise<LiveOverviewRead>>();
export function readLiveClasses(userId: string, refresh = false): Promise<LiveOverviewRead> {
  if (!liveClassesOnThisDevice()) return Promise.resolve({ status: "off" });
  const cached = overviews.get(userId);
  if (cached && !refresh) return cached;
  const request = invokeFor(userId).then(readLiveOverview).catch((): LiveOverviewRead => ({ status: "unavailable" }));
  overviews.set(userId, request);
  void request.then(result => { if (result.status === "unavailable" && overviews.get(userId) === request) overviews.delete(userId); });
  return request;
}

/** Only on the learner's tap: every read, refused ones included, counts toward the server's daily quota. */
export async function readMeetingLink(userId: string, sessionId: string): Promise<JoinResult> {
  if (!liveClassesOnThisDevice()) return { kind: "off" };
  try {
    return await requestMeetingLink(await invokeFor(userId), sessionId);
  } catch {
    return { kind: "network" };
  }
}
