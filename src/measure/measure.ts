import { useSyncExternalStore } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { newSecureId } from "../compat";
import { clientChannel, publicFunctionUrl } from "../backend/supabase";
import { localDay } from "../chut/practiceLog";
import { createMeasureClient, measureAppVersion, type MeasureClient, type MeasureEventName, type MeasureView } from "./measureClient";

// The app's one measurement client (P1-1). Call sites only use trackMeasure / trackMeasureOnce: one line each, no other logic.
// Everything is inert until the build opens collection (rule R0), the learner agrees, and the server's own switch is on.

/**
 * Rule R0 (board P1, P1c): every measurement surface stays hidden until the Owner opens collection. Flip to true in the release
 * that opens it, together with privacy.html 0.8 and Play Data safety (Owner step). Until then nothing is shown, asked or sent.
 */
export const MEASURE_OFFER_OPEN = false;
/** Dev-only override for the Playwright spec and local review; production builds drop it (import.meta.env.DEV is false). */
const DEV_OFFER_KEY = "mcy.measure.devOffer";

function browserStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

function offerOpen(): boolean {
  if (MEASURE_OFFER_OPEN) return true;
  if (!import.meta.env.DEV) return false;
  try {
    return browserStorage()?.getItem(DEV_OFFER_KEY) === "1";
  } catch {
    return false;
  }
}

let version: Promise<string> | null = null;
function appVersion(): Promise<string> {
  if (!Capacitor.isNativePlatform()) return Promise.resolve("0.0.0");
  if (!version) version = CapacitorApp.getInfo().then(info => measureAppVersion(info.version)).catch(() => "0.0.0");
  return version;
}

let client: MeasureClient | null = null;
/** Made on first use, so the module costs nothing at import time and tests of other screens are unaffected. */
export function measureClient(): MeasureClient {
  if (!client) {
    client = createMeasureClient({
      storage: browserStorage(),
      endpoint: publicFunctionUrl("mcy-measure"),
      fetcher: typeof fetch === "function" ? (input, init) => fetch(input, init) : null,
      offerOpen: offerOpen(),
      platform: clientChannel(),
      appVersion,
      today: () => localDay(),
      newId: newSecureId,
    });
  }
  return client;
}

/** Queues one event; a silent no-op without consent. Never throws. */
export function trackMeasure(name: MeasureEventName, extra?: { source?: string; day?: number; kind?: string }): void {
  try {
    measureClient().track(name, extra);
  } catch {
    // Measurement never breaks the app.
  }
}

const once = new Set<string>();
/** Same as trackMeasure, at most once per key in this app run (React StrictMode runs effects twice in development). */
export function trackMeasureOnce(key: string, name: MeasureEventName, extra?: { source?: string; day?: number; kind?: string }): void {
  if (once.has(key)) return;
  once.add(key);
  trackMeasure(name, extra);
}

export function useMeasure(): MeasureView {
  const current = measureClient();
  return useSyncExternalStore(current.subscribe, current.view, current.view);
}

/** Entry point of a course lesson: the screen the course was opened from (Khám phá, a Chút suggestion, Hôm nay), else "course". */
export function courseLessonSource(stack: readonly { id: string }[]): "explore" | "chut" | "today" | "course" {
  let index = -1;
  for (let position = stack.length - 1; position >= 0; position--) if (stack[position].id === "course-detail") { index = position; break; }
  const previous = index > 0 ? stack[index - 1].id : "";
  if (previous === "discover") return "explore";
  if (previous === "chut-pain" || previous === "chut-sequence" || previous === "chut-end") return "chut";
  if (previous === "home" || previous === "daily-practice") return "today";
  return "course";
}

/** Entry point of a Chút sequence: the 7-day programme, an invite link, else a Chút suggestion. */
export function chutRunSource(run: { invited: boolean; programmeDay: number | null } | null | undefined): "programme" | "invite_link" | "chut" {
  if (run?.programmeDay) return "programme";
  if (run?.invited) return "invite_link";
  return "chut";
}
