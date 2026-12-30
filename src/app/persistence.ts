import type { Dispatch, SetStateAction } from "react";
import { Capacitor } from "@capacitor/core";
import { newId, timeoutSignal } from "../compat";
import type { AppLocale } from "../i18n";
import { clientChannel, getAccountBoundSupabaseClient, getSupabaseClient, syncAuthEmailLocale } from "../backend/supabase";
import { learnerEmailLocaleToStore, normalizeEmailLocale, rememberEmailLocale } from "../backend/emailLocale";
import { learnerSessionGeneration } from "../backend/learnerSession";
import { persistConsentChoices } from "../backend/consentPersistence";
import { withConsentTimeLimit } from "../backend/consentTimeLimit";
import { PROFILE_SAVE_TIMEOUT_MS } from "../backend/profileTimeLimit";
import { bodyRegionCodes } from "../bodyRegions";
import {
  isCurrentLearnerSession,
  saveLearnerCheckin,
  type CheckinPayload,
  type ConsentState,
  type LearnerCheckin,
} from "../backend/learnerData";
import { BODY_LEVELS, type BodyStyle, type DemoState, type Energy } from "./model";
import { snapshotFromDatabase, todayLocalDate } from "./snapshots";
import { checkinKey } from "./checkinRecord";

export function consentStateForDemo(state: DemoState): ConsentState {
  return {
    terms: state.termsAccepted,
    privacy: state.privacyAccepted,
    wellbeing_data: state.saveFeedbackConsent,
    ai_processing: state.aiConsent,
    teacher_sharing: state.teacherShareConsent,
    notifications: state.notificationEnabled,
    marketing: state.marketingConsent,
  };
}
export async function persistConsentChanges(state: DemoState, source: "onboarding" | "settings", retryKeys: Map<string,string>) {
  // The development-only layout preview has no Auth identity or database writes.
  if (import.meta.env.DEV && !state.userId && new URLSearchParams(window.location.search).get("review-screen") === "consent") {
    return { consents: consentStateForDemo(state), policyVersions: state.consentPolicyVersions, matchesRequested: true, hasUnsettledWrites: false };
  }
  const userId = state.userId;
  if (!userId) throw new Error("account_changed");
  const generation = learnerSessionGeneration();
  return withConsentTimeLimit(async expired => {
    const client = await getAccountBoundSupabaseClient(userId);
    return persistConsentChoices(client, userId, consentStateForDemo(state), source, retryKeys, clientChannel(), () => !expired() && generation === learnerSessionGeneration());
  });
}
/** A save that never answers ends like any failed one: the request is cancelled and none is started afterwards. */
export async function persistProfile(state: DemoState, displayName: string, bodyStyle: BodyStyle, locale: AppLocale = state.locale) {
  const userId = state.userId;
  if (!userId) return;
  const generation = learnerSessionGeneration();
  const deadline = new AbortController();
  // The session to carry on with, false when the learner changed meanwhile, undefined without a backend.
  const write = async () => {
    const shared = await getSupabaseClient();
    if (!shared) return;
    const { data: auth } = await shared.auth.getSession();
    if (auth.session?.user.id !== userId) throw new Error("account_changed");
    const client = await getAccountBoundSupabaseClient(userId);
    if (deadline.signal.aborted || generation !== learnerSessionGeneration()) return false;
    const { error } = await client.from("profiles").upsert({
      user_id: userId,
      display_name: displayName.trim() || null,
      locale,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Ho_Chi_Minh",
      body_display_preference: bodyStyle,
    }, { onConflict: "user_id" }).abortSignal(deadline.signal);
    if (error) throw new Error(error.message);
    return generation === learnerSessionGeneration() ? auth.session : false;
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { deadline.abort(); reject(new Error("profile_save_timeout")); }, PROFILE_SAVE_TIMEOUT_MS);
  });
  let session: Awaited<ReturnType<typeof write>>;
  try {
    // The race also covers a session refresh that hangs before anything can be sent.
    session = await Promise.race([write(), expired]);
  } finally {
    clearTimeout(timer);
  }
  if (!session) return session;
  // On the web a language picked in this form, or the English preview, is a visible choice. Everywhere else the
  // choice already stored (account and device) stays, and only an account without one is filled in.
  const native = Capacitor.isNativePlatform(), accountLocale = session.user.user_metadata?.locale;
  const emailLocale = native ? (normalizeEmailLocale(accountLocale) ? null : locale)
    : locale !== state.locale ? locale : learnerEmailLocaleToStore(locale, accountLocale);
  if (!emailLocale) return true;
  if (!native && (locale !== state.locale || locale === "en-US")) rememberEmailLocale(emailLocale);
  return syncAuthEmailLocale(session, emailLocale);
}
export function toLearnerCheckinPayload(state: DemoState, captureType: CheckinPayload["captureType"], idempotencyKey: string): CheckinPayload {
  const observations: CheckinPayload["observations"] = [];
  for (const item of state.preObservations) {
    for (const regionCode of bodyRegionCodes(item.region, item.side)) {
      const clear = item.level === "Không khó chịu";
      const state = item.status === "uncertain" || (!clear && !item.level) ? "uncertain" : clear ? "no_discomfort" : "discomfort";
      observations.push({
        regionCode,
        state,
        level: state === "discomfort" ? Math.max(1, BODY_LEVELS.indexOf(item.level!)) : null,
        note: item.note.trim() || null,
      });
    }
  }
  const energyValues: Energy[] = ["Rất thấp", "Thấp", "Bình thường", "Khá ổn", "Tràn đầy"];
  return {
    localDate: todayLocalDate(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Ho_Chi_Minh",
    energyLevel: state.energy ? energyValues.indexOf(state.energy) : null,
    bodyStatus: state.bodyStatus,
    captureType,
    observations,
    idempotencyKey,
  };
}
export async function persistCurrentCheckin(
  state: DemoState,
  setState: Dispatch<SetStateAction<DemoState>>,
  captureType: CheckinPayload["captureType"],
  canDispatch: () => boolean,
  timeoutMs?: number,
) {
  if (!canDispatch() || !state.signedIn || !state.userId || !state.saveFeedbackConsent) return null;
  const expectedUserId = state.userId;
  const generation = learnerSessionGeneration();
  const payload = state.pendingCheckinPayload ?? toLearnerCheckinPayload(state, captureType, state.pendingCheckinIdempotencyKey ?? newId());
  const idempotencyKey = payload.idempotencyKey;
  const current = (previous: DemoState) => generation === learnerSessionGeneration() && isCurrentLearnerSession(previous.signedIn, previous.userId, expectedUserId);
  // With a limit, a request that never answers ends like any failed save: the record stays pending, under the same key.
  const deadline = timeoutMs ? timeoutSignal(timeoutMs) : null;
  const send = async () => {
    const client = await getAccountBoundSupabaseClient(expectedUserId);
    if (deadline?.signal.aborted || generation !== learnerSessionGeneration() || !canDispatch()) return null;
    setState(previous => current(previous)
      ? { ...previous, pendingCheckinIdempotencyKey: idempotencyKey, pendingCheckinPayload: payload, backendStatus: "loading", backendError: "" }
      : previous);
    return saveLearnerCheckin(client, payload, expectedUserId, deadline?.signal);
  };
  let saved: Awaited<ReturnType<typeof send>>;
  try {
    // The race also covers a session refresh that hangs before anything can be sent.
    saved = await (deadline ? Promise.race([send(), new Promise<never>((_, reject) => deadline.signal.addEventListener("abort", () => reject(new Error("checkin_save_timeout"))))]) : send());
  } catch (cause) {
    const stillHere = canDispatch();
    setState(previous => {
      if (!current(previous)) return previous;
      // The record stays pending for a retry, but the rest of the app must not keep waiting for an answer that will not come.
      if (previous.pendingCheckinIdempotencyKey === idempotencyKey) return previous.backendStatus === "loading" ? { ...previous, backendStatus: "ready" } : previous;
      // Nothing could be sent (the session ran out while offline): keep the record all the same, so the way on is offered.
      return stillHere && !previous.pendingCheckinPayload ? { ...previous, pendingCheckinIdempotencyKey: idempotencyKey, pendingCheckinPayload: payload } : previous;
    });
    throw cause;
  } finally {
    deadline?.clear();
  }
  if (!saved || generation !== learnerSessionGeneration()) return null;
  const row: LearnerCheckin = {
    id: saved.checkin_id,
    user_id: state.userId,
    local_date: payload.localDate,
    local_timezone: payload.timezone,
    energy_level: payload.energyLevel,
    overall_note: null,
    body_status: payload.bodyStatus,
    capture_type: payload.captureType,
    idempotency_key: idempotencyKey,
    created_at: saved.created_at,
    updated_at: saved.created_at,
  };
  const snapshot = snapshotFromDatabase(row, payload.observations.map((item, index) => ({
    id: `${saved.checkin_id}-${index}`,
    checkin_id: saved.checkin_id,
    user_id: state.userId!,
    region_code: item.regionCode,
    state: item.state,
    level: item.level,
    note: item.note,
    created_at: saved.created_at,
    updated_at: saved.created_at,
  })));
  const savedKey = checkinKey(expectedUserId, payload);
  setState(previous => current(previous)
    ? {
        ...previous,
        savedCheckin: savedKey ? { key: savedKey, entryId: snapshot.id } : null,
        remoteCheckins: [...previous.remoteCheckins.filter(item => item.remoteId !== saved.checkin_id), snapshot],
        ...(previous.pendingCheckinIdempotencyKey === idempotencyKey ? {
          currentRemoteCheckinId: saved.checkin_id, pendingCheckinIdempotencyKey: null, pendingCheckinPayload: null, backendStatus: "ready" as const,
        } : {}),
        backendError: "",
      }
    : previous);
  return snapshot;
}
