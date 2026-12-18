// P1-1 anonymous consented measurement, the client (plan plans/active/2026-12-18-anonymous-measurement-p1-1.md, boards P1/P1b/P2/P1c
// approved by the Owner 18/12). Pure and injected: storage, endpoint, fetch, clock and id maker come from the caller, so the Node
// unit test (tests/measure-client.test.mjs) loads this file directly. The wire contract is imported from the Edge's shared file,
// never re-declared here. iOS 15 (INC-001): ids and timeouts come from src/compat only.
//
// Rules this file enforces (each has a test):
// - Nothing is queued, stored or sent before the learner taps "Đồng ý": no id, no event, no request. Answering "Không, cảm ơn"
//   stores only that the question was answered, so the app never asks again (P1c decision 2).
// - Seven closed event names; each event carries at most its one listed attribute (entry point, programme day or share kind).
//   No lesson id, no body region, no check-in content, no time stamp (the server assigns the day), no account link.
// - At most 40 events per local day (MEASURE_LIMITS.perInstallPerDay), a local queue of at most 100 (oldest dropped), at most 20
//   events and 4096 bytes per request, at most 3 requests per send. A 429 stops sending for the rest of the local day; a 503 or
//   no network keeps the queue for the next app open or move to background; nothing retries in a loop.
// - The server's "collecting:false" stops sending at once and empties the queue; the learner's switch stays as it was. The app
//   asks again at most once per local day, at app open, with that day's single app_open (the server stores nothing while off).
// - "Off" (opt-out): stop at once, empty the queue, ask the server to delete everything sent under this device's id ("forget",
//   always allowed, even when collection is off), then destroy the id. Without network the id is kept only as one "waiting to
//   delete" entry, retried once per app open; nothing else is sent meanwhile.

import { timeoutSignal } from "../compat/index.ts";
import { MEASURE_COPY_VERSION } from "../i18n/measure.ts";
import {
  isMeasureEvent, MEASURE_APP_VERSION, MEASURE_CONSENT_VERSION, MEASURE_LIMITS, MEASURE_UUID, MEASURE_VERSION,
  type MeasureEvent, type MeasureEventName, type MeasureEventsRequest, type MeasureForgetRequest,
} from "../../supabase/functions/_shared/measureContract.ts";

export type { MeasureEvent, MeasureEventName };

/** Master switch of the feature in this build. Even when true, nothing happens without consent and the server's own switch. */
export const MEASURE_ENABLED = true;

// REVIEW TEXT — draft, NOT legally approved. The consent words in src/i18n/measure.ts are the draft "measurement-review-0.1" the
// Owner approved for the design (P1c decision 4, 18/12); privacy.html 0.8 and Play Data safety still have to match before any
// collection opens. To swap the text, change the words and this version together; the server only accepts versions the Owner
// lists, and a learner who agreed to an older version is paused until they read the new one (board P1 state 8).
export const MEASURE_CONSENT_VERSION_CURRENT: string = MEASURE_COPY_VERSION;

export const MEASURE_STORAGE_KEY = "mcy.measure.v1";
export const MEASURE_TIMEOUT_MS = 10000;
/** Requests per send at most (20 events each), so a long offline queue never turns into a burst. */
export const MEASURE_MAX_REQUESTS_PER_SEND = 3;

export type MeasurePlatform = "web" | "android" | "ios";
/** unasked: never answered · declined: "Không, cảm ơn" or dismissed · granted: "Đồng ý" · off: turned off after agreeing. */
export type MeasureConsent = "unasked" | "declined" | "granted" | "off";
/** The result of the last "forget": done, no network, or the server was busy / refused. */
export type MeasureForget = "none" | "done" | "offline" | "busy";
/** What the switch row shows (board P1 states 2–9). */
export type MeasureStatus = "off" | "on" | "paused" | "serverOff" | "forgetPending" | "forgetBusy" | "forgotten";

export type MeasureView = {
  /** False hides every measurement surface (rule R0): the build or the Owner has not opened collection. */
  offered: boolean;
  consent: MeasureConsent;
  consentVersion: string | null;
  status: MeasureStatus;
  lastSentDay: string | null;
  today: string;
  busy: boolean;
};

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type MeasureFetcher = (input: string, init: RequestInit) => Promise<{ status: number; json(): Promise<unknown> }>;

export type MeasureDeps = {
  storage: StorageLike | null;
  endpoint: string | null;
  fetcher: MeasureFetcher | null;
  /** Build gate R0: collection was opened for this build. */
  offerOpen: boolean;
  platform: MeasurePlatform;
  /** "x.y.z"; anything else is sent as "0.0.0". */
  appVersion: () => Promise<string>;
  /** Local day "YYYY-MM-DD". */
  today: () => string;
  newId: () => string;
  timeoutMs?: number;
};

type Stored = {
  consent: MeasureConsent;
  consentVersion: string | null;
  installId: string | null;
  installDay: string | null;
  queue: MeasureEvent[];
  countDay: string | null;
  count: number;
  lastAppOpenDay: string | null;
  blockedDay: string | null;
  serverOffDay: string | null;
  paused: boolean;
  pendingForget: string | null;
  forget: MeasureForget;
  lastSentDay: string | null;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const CONSENTS: MeasureConsent[] = ["unasked", "declined", "granted", "off"];
const FORGETS: MeasureForget[] = ["none", "done", "offline", "busy"];

function empty(): Stored {
  return {
    consent: "unasked", consentVersion: null, installId: null, installDay: null, queue: [], countDay: null, count: 0,
    lastAppOpenDay: null, blockedDay: null, serverOffDay: null, paused: false, pendingForget: null, forget: "none", lastSentDay: null,
  };
}

const dayOrNull = (value: unknown): string | null => typeof value === "string" && DAY.test(value) ? value : null;
const uuidOrNull = (value: unknown): string | null => typeof value === "string" && MEASURE_UUID.test(value) ? value : null;

/** Reads the stored state; anything unreadable or out of shape falls back to "never asked" with nothing kept. */
export function readMeasureState(storage: StorageLike | null): Stored {
  let raw: unknown;
  try {
    raw = JSON.parse(storage?.getItem(MEASURE_STORAGE_KEY) ?? "null");
  } catch {
    return empty();
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return empty();
  const value = raw as Record<string, unknown>;
  const base = empty();
  const consent = CONSENTS.indexOf(value.consent as MeasureConsent) !== -1 ? value.consent as MeasureConsent : "unasked";
  const granted = consent === "granted";
  const installId = granted ? uuidOrNull(value.installId) : null;
  const queue = granted && installId && Array.isArray(value.queue) ? value.queue.filter(isMeasureEvent).slice(-MEASURE_LIMITS.clientQueueMax) : [];
  const consentVersion = granted && typeof value.consentVersion === "string" && MEASURE_CONSENT_VERSION.test(value.consentVersion) ? value.consentVersion : null;
  return {
    ...base,
    consent: granted && (!installId || !consentVersion) ? "off" : consent,
    consentVersion: installId ? consentVersion : null,
    installId,
    installDay: installId ? dayOrNull(value.installDay) : null,
    queue,
    countDay: dayOrNull(value.countDay),
    count: typeof value.count === "number" && Number.isInteger(value.count) && value.count >= 0 ? Math.min(value.count, MEASURE_LIMITS.perInstallPerDay) : 0,
    lastAppOpenDay: dayOrNull(value.lastAppOpenDay),
    blockedDay: dayOrNull(value.blockedDay),
    serverOffDay: dayOrNull(value.serverOffDay),
    paused: granted && value.paused === true,
    pendingForget: uuidOrNull(value.pendingForget),
    forget: FORGETS.indexOf(value.forget as MeasureForget) !== -1 ? value.forget as MeasureForget : "none",
    lastSentDay: dayOrNull(value.lastSentDay),
  };
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

export type MeasureClient = ReturnType<typeof createMeasureClient>;

export function createMeasureClient(deps: MeasureDeps) {
  let state = readMeasureState(deps.storage);
  let sending: Promise<void> | null = null;
  let forgetting: Promise<MeasureForget> | null = null;
  let busy = false;
  const listeners = new Set<() => void>();
  let snapshot: MeasureView | null = null;

  const offered = () => MEASURE_ENABLED && deps.offerOpen && Boolean(deps.endpoint) && Boolean(deps.fetcher);

  function save() {
    snapshot = null;
    try {
      const nothing = state.consent === "unasked" && !state.pendingForget && state.forget === "none";
      if (nothing) deps.storage?.removeItem(MEASURE_STORAGE_KEY);
      else deps.storage?.setItem(MEASURE_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Blocked storage: the choice lives in memory for this app run only.
    }
    listeners.forEach(listener => listener());
  }

  function set(next: Partial<Stored>) {
    state = { ...state, ...next };
    save();
  }

  function setBusy(value: boolean) {
    busy = value;
    snapshot = null;
    listeners.forEach(listener => listener());
  }

  /** Paused: the learner agreed to an older text than this build shows, or the server stopped accepting their version. */
  const isPaused = () => state.consent === "granted" && (state.paused || state.consentVersion !== MEASURE_CONSENT_VERSION_CURRENT);
  const isServerOff = (today: string) => state.serverOffDay === today;

  function canQueue(today: string): boolean {
    return offered() && state.consent === "granted" && Boolean(state.installId) && !isPaused() && !state.pendingForget
      && !isServerOff(today) && state.blockedDay !== today;
  }

  function status(): MeasureStatus {
    if (state.pendingForget) return state.forget === "busy" ? "forgetBusy" : "forgetPending";
    if (state.consent === "granted") {
      if (isPaused()) return "paused";
      if (state.serverOffDay) return "serverOff";
      return "on";
    }
    if (state.consent === "off" && state.forget === "done") return "forgotten";
    return "off";
  }

  function view(): MeasureView {
    if (!snapshot) {
      snapshot = {
        offered: offered(), consent: state.consent, consentVersion: state.consentVersion, status: status(),
        lastSentDay: state.lastSentDay, today: deps.today(), busy,
      };
    }
    return snapshot;
  }

  /**
   * Queues one event. A no-op (false) unless every gate is open: build, server switch, consent to the current text, not paused,
   * no pending forget, not refused today, under 40 today. Only the closed event set with its one allowed attribute passes.
   */
  function track(name: MeasureEventName, extra?: { source?: string; day?: number; kind?: string }): boolean {
    const today = deps.today();
    if (!canQueue(today)) return false;
    const event = { id: deps.newId(), name, ...(extra ?? {}) } as MeasureEvent;
    if (!isMeasureEvent(event)) return false;
    const count = state.countDay === today ? state.count : 0;
    if (count >= MEASURE_LIMITS.perInstallPerDay) return false;
    const queue = state.queue.concat(event);
    set({
      queue: queue.length > MEASURE_LIMITS.clientQueueMax ? queue.slice(queue.length - MEASURE_LIMITS.clientQueueMax) : queue,
      countDay: today, count: count + 1,
      lastAppOpenDay: name === "app_open" ? today : state.lastAppOpenDay,
    });
    return true;
  }

  async function post(body: MeasureEventsRequest | MeasureForgetRequest): Promise<{ status: number; data: unknown }> {
    if (!deps.endpoint || !deps.fetcher) return { status: 0, data: null };
    const timer = timeoutSignal(deps.timeoutMs ?? MEASURE_TIMEOUT_MS);
    try {
      const response = await deps.fetcher(deps.endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
        credentials: "omit", mode: "cors", keepalive: true, signal: timer.signal,
      });
      let data: unknown = null;
      try { data = await response.json(); } catch { data = null; }
      return { status: typeof response.status === "number" ? response.status : 0, data };
    } catch {
      return { status: 0, data: null };
    } finally {
      timer.clear();
    }
  }

  async function appVersion(): Promise<string> {
    try {
      const value = await deps.appVersion();
      return typeof value === "string" && MEASURE_APP_VERSION.test(value) ? value : "0.0.0";
    } catch {
      return "0.0.0";
    }
  }

  async function sendQueue(): Promise<void> {
    const version = await appVersion();
    for (let request = 0; request < MEASURE_MAX_REQUESTS_PER_SEND; request++) {
      const today = deps.today();
      if (!state.queue.length || !state.installId || !offered() || state.consent !== "granted" || isPaused()
        || state.pendingForget || isServerOff(today) || state.blockedDay === today) return;
      const installId = state.installId;
      let events = state.queue.slice(0, MEASURE_LIMITS.maxEventsPerRequest);
      const make = (list: MeasureEvent[]): MeasureEventsRequest => ({
        v: MEASURE_VERSION, action: "events", install_id: installId, consent_version: state.consentVersion ?? MEASURE_CONSENT_VERSION_CURRENT,
        platform: deps.platform, app_version: version, events: list,
      });
      while (events.length > 1 && JSON.stringify(make(events)).length > MEASURE_LIMITS.maxRequestBytes) events = events.slice(0, events.length - 1);
      const sentIds = events.map(event => event.id);
      const without = () => state.queue.filter(event => sentIds.indexOf(event.id) === -1);
      const result = await post(make(events));
      // The learner may have turned measurement off while the request was out: forget owns the id now, so keep nothing.
      if (state.consent !== "granted" || state.installId !== installId) return;
      const data = result.data as { ok?: unknown; collecting?: unknown } | null;
      if (result.status === 200 && data && data.ok === true && data.collecting === false) {
        set({ queue: [], serverOffDay: deps.today() });
        return;
      }
      if (result.status === 200 && data && data.ok === true && data.collecting === true) {
        set({ queue: without(), lastSentDay: deps.today(), serverOffDay: null });
        continue;
      }
      if (result.status === 409) {
        set({ queue: [], paused: true });
        return;
      }
      if (result.status === 429) {
        set({ queue: without(), blockedDay: deps.today() });
        return;
      }
      if (result.status === 0 || result.status === 408 || result.status === 503 || result.status >= 500) return;
      // Any other answer (400, 403, 413, 415, an unexpected 200) can never be accepted as sent: drop this batch, try nothing more now.
      set({ queue: without() });
      return;
    }
  }

  /** Sends what is queued (app open, move to background). One send at a time; never retries in a loop. */
  function flush(): Promise<void> {
    if (sending) return sending;
    if (!state.queue.length || !canQueue(deps.today())) return Promise.resolve();
    sending = sendQueue().catch(() => undefined).then(() => { sending = null; });
    return sending;
  }

  async function sendForget(): Promise<MeasureForget> {
    const id = state.pendingForget;
    if (!id) return state.forget;
    if (!deps.endpoint || !deps.fetcher) {
      set({ forget: "offline" });
      return "offline";
    }
    const result = await post({ v: MEASURE_VERSION, action: "forget", install_id: id });
    const data = result.data as { ok?: unknown } | null;
    if (state.pendingForget !== id) return state.forget;
    if (result.status === 200 && data && data.ok === true) {
      set({ pendingForget: null, forget: "done" });
      return "done";
    }
    const outcome: MeasureForget = result.status === 0 || result.status === 408 ? "offline" : "busy";
    set({ forget: outcome });
    return outcome;
  }

  /** Sends the pending delete once (the "Thử lại" buttons and each app open). Concurrent calls share one request. */
  function retryForget(): Promise<MeasureForget> {
    if (forgetting) return forgetting;
    if (!state.pendingForget) return Promise.resolve(state.forget);
    setBusy(true);
    forgetting = sendForget().catch((): MeasureForget => "busy").then(outcome => {
      forgetting = null;
      setBusy(false);
      return outcome;
    });
    return forgetting;
  }

  return {
    view,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    /** True when the one-time question may be shown: offered and never answered on this device. */
    canAsk(): boolean {
      return offered() && state.consent === "unasked" && !state.pendingForget;
    },
    /** "Đồng ý": a new random id (or the same id when re-agreeing from the paused state), today's app_open, then a send. */
    async grant(): Promise<void> {
      if (!offered() || state.pendingForget) return;
      const today = deps.today();
      const keep = state.consent === "granted" && state.installId;
      set({
        consent: "granted", consentVersion: MEASURE_CONSENT_VERSION_CURRENT, paused: false, forget: "none",
        installId: keep ? state.installId : deps.newId(), installDay: keep ? state.installDay : today,
        queue: keep ? state.queue : [], countDay: keep ? state.countDay : null, count: keep ? state.count : 0,
        lastAppOpenDay: keep ? state.lastAppOpenDay : null, blockedDay: keep ? state.blockedDay : null, serverOffDay: null,
      });
      if (state.lastAppOpenDay !== today) track("app_open");
      await flush();
    },
    /** "Không, cảm ơn", swipe down or tap outside on the one-time question: remember the answer only. */
    decline(): void {
      if (state.consent === "unasked") set({ consent: "declined" });
    },
    /** "Tắt và xóa": stop now, empty the queue, delete on the server, then destroy the id (kept only while the delete waits). */
    async optOut(): Promise<MeasureForget> {
      const id = state.installId ?? state.pendingForget;
      if (state.consent !== "granted" && !state.pendingForget) return state.forget;
      set({
        consent: "off", consentVersion: null, installId: null, installDay: null, queue: [], countDay: null, count: 0,
        lastAppOpenDay: null, blockedDay: null, serverOffDay: null, paused: false, pendingForget: id, forget: id ? "offline" : "done",
      });
      if (!id) return "done";
      return retryForget();
    },
    retryForget,
    /**
     * At each app open: retry a pending delete once; rotate an id older than 90 days; a new day lifts yesterday's 429 and asks
     * a server that was off once more; then today's app_open (once per local day) and a send.
     */
    async appOpen(): Promise<void> {
      if (state.pendingForget) await retryForget();
      if (!offered() || state.consent !== "granted" || !state.installId) return;
      const today = deps.today();
      if (state.installDay && daysBetween(state.installDay, today) >= MEASURE_LIMITS.installRotationDays) {
        set({ installId: deps.newId(), installDay: today, queue: [] });
      }
      if (state.serverOffDay && state.serverOffDay !== today) set({ serverOffDay: null });
      if (state.lastAppOpenDay !== today) track("app_open");
      await flush();
    },
    track,
    flush,
    /** For tests: the raw stored state. */
    debugState(): Readonly<Stored> {
      return state;
    },
  };
}

/** "1.0.3-mcydebug" → "1.0.3"; anything without a leading x.y.z → "0.0.0" (the web build has no version number). */
export function measureAppVersion(raw: string | null | undefined): string {
  const match = typeof raw === "string" ? /^([0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,4})(?![0-9])/.exec(raw) : null;
  return match ? match[1] : "0.0.0";
}
