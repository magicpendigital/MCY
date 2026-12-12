// LC1a notifications run where LC0 live classes run: web only, with a backend configured (same guard as liveClassesOnThisDevice in
// src/classes/liveApi.ts; tests/notifications-client.test.mjs keeps the two identical). Kept apart from notifyApi so Nhắc tập can ask
// without loading the notifications or live-class client (review round 3 nit).
import { Capacitor } from "@capacitor/core";
import { backendConfigured } from "../backend/supabase";

export function notificationsOnThisDevice(): boolean {
  try {
    return backendConfigured && !Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}
