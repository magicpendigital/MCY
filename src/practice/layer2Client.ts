// U4 (plans/active/2026-12-06-ai-u4-client-layer2.md): the learner client side of practice contract v2 ("reviewed-practice-2",
// supabase/functions/_shared/layer2Catalog.ts). Pure functions, no network, no storage; the Node test loads this file directly.
// Every server answer is untrusted input: an answer that does not match exactly is dropped, and the screen keeps the rule-based
// suggestion silently (board AI11). The client never builds a URL or shows text from an id; it only looks the id up in the
// learner catalogue it already loaded.
import { PRACTICE_CONTRACT_VERSION, type PracticeContext } from "../../supabase/functions/_shared/practiceContract.ts";
import { CHUT_SEQUENCES, PRACTICE_CONTRACT_V2, type Layer2Choice } from "../../supabase/functions/_shared/layer2Catalog.ts";
import { buildChutSequence, chutRegion, type ChutRegionId } from "../chut/sequences.ts";
import type { CourseLesson, FreeCourse } from "../courses/freeCourses";

export { PRACTICE_CONTRACT_V2 };
export const PRACTICE_CONTRACT_V1 = PRACTICE_CONTRACT_VERSION;
export type PracticeContractVersion = typeof PRACTICE_CONTRACT_V1 | typeof PRACTICE_CONTRACT_V2;
export type PracticeCapability = "ready" | "disabled" | "not_ready";

/** The capability question: the client asks for v2 by name. A server without v2 answers v1 (or refuses), never v2. */
export const PRACTICE_CAPABILITY_BODY = { action: "capability", contract: PRACTICE_CONTRACT_V2 } as const;

const object = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);

/** "ready" only for an explicit available answer naming a contract this client speaks; the contract is remembered with it. */
export function readPracticeCapability(data: unknown, failed: boolean): { capability: PracticeCapability; contract: PracticeContractVersion | null } {
  if (failed || !object(data)) return { capability: "disabled", contract: null };
  const contract = data.contractVersion === PRACTICE_CONTRACT_V2 || data.contractVersion === PRACTICE_CONTRACT_V1 ? data.contractVersion : null;
  if (data.available === true && contract) return { capability: "ready", contract };
  return { capability: data.reason === "not_ready" ? "not_ready" : "disabled", contract: null };
}

/** The select_plan body. v2 names the contract and never carries session fields; v1 stays byte-for-byte as before. */
export function selectPlanBody(contract: PracticeContractVersion | null, requestId: string, context: PracticeContext) {
  return contract === PRACTICE_CONTRACT_V2
    ? { action: "select_plan" as const, contract: PRACTICE_CONTRACT_V2, requestId, context }
    : { action: "select_plan" as const, requestId, context };
}

const ID = /^[a-z0-9_-]{1,80}$/;
const HASH = /^[a-f0-9]{64}$/;
export type Layer2Selected = { choice: Layer2Choice; ranker: "ai" | "rule" };

/** A v2 "selected" answer for this request and this context revision, with exactly the contract keys; anything else is null. */
export function parseLayer2Selected(data: unknown, requestId: string, revision: string): Layer2Selected | null {
  if (!object(data) || Object.keys(data).sort().join(",") !== "choice,contextRevision,ranker,requestId,status") return null;
  if (data.status !== "selected" || data.contextRevision !== revision || data.requestId !== requestId || (data.ranker !== "ai" && data.ranker !== "rule")) return null;
  const c = data.choice;
  if (!object(c) || Object.keys(c).sort().join(",") !== "id,kind,version") return null;
  if ((c.kind !== "video_lesson" && c.kind !== "chut_sequence") || typeof c.id !== "string" || !ID.test(c.id) || typeof c.version !== "string" || !HASH.test(c.version)) return null;
  return { choice: { kind: c.kind, id: c.id, version: c.version }, ranker: data.ranker };
}

export type Layer2Target =
  | { kind: "lesson"; courseId: string; lessonId: string; lesson: CourseLesson; title: string; seconds: number; duration: string }
  | { kind: "chut"; regionId: ChutRegionId; title: string; seconds: number; duration: string; moves: number };

const visible = (lesson: CourseLesson) => lesson.visibility === "public" || lesson.visibility === "unlisted";
/** "1:57" from 117; the Chút screens use the same m:ss form. */
export const formatSeconds = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
const lessonSeconds = (duration: string) => /^\d{1,2}:\d{2}$/.test(duration) ? Number(duration.split(":")[0]) * 60 + Number(duration.split(":")[1]) : NaN;

/**
 * What the learner would open for the server's choice, or null (then nothing is shown and the rule suggestion stays).
 * - Chút sequence: only the sequence this app plays at exactly the approved version (CHUT_SEQUENCES, kept equal to the code by
 *   tests/ai-layer2.test.mjs), built in full from the loaded catalogue (no fallback clips, the approved length).
 * - Video lesson: the content id is either the catalogue lesson id or `video-<course>-<lesson>` (contentSnapshot keeps the short
 *   ids the device remembers); only a lesson the learner can see. The server already checked the approved, shown version.
 */
export function resolveLayer2Choice(choice: Layer2Choice, courses: readonly FreeCourse[], maxSeconds = Infinity): Layer2Target | null {
  // The card says "Hợp {minutes} phút bạn chọn."; that claim is checked here on the device, not only trusted from the server.
  const fits = (seconds: number) => Number.isFinite(seconds) && seconds <= maxSeconds;
  if (choice.kind === "chut_sequence") {
    if (!Object.prototype.hasOwnProperty.call(CHUT_SEQUENCES, choice.id) || CHUT_SEQUENCES[choice.id].version !== choice.version) return null;
    const region = chutRegion(choice.id.startsWith("chut-") ? choice.id.slice(5) : "");
    if (!region) return null;
    const sequence = buildChutSequence(courses, region);
    if (sequence.fallback || sequence.totalSeconds !== CHUT_SEQUENCES[choice.id].seconds || !fits(sequence.totalSeconds)) return null;
    // Same name as the Owner's "Cho AI chọn" list (src/staff/aiCatalog.ts): the approved Chút area label.
    return { kind: "chut", regionId: region.id, title: `Chút · ${region.label}`, seconds: sequence.totalSeconds, duration: formatSeconds(sequence.totalSeconds), moves: sequence.clips.length };
  }
  const shown = courses.flatMap(course => course.lessons.filter(visible).map(lesson => ({ course, lesson })));
  // The full content id names the course; a bare id (the snapshot keeps content ids as lesson ids) only when exactly one lesson has it.
  const full = shown.filter(({ course, lesson }) => choice.id === `video-${course.id}-${lesson.id}`);
  const bare = shown.filter(({ lesson }) => choice.id === lesson.id);
  const found = full.length === 1 ? full[0] : full.length === 0 && bare.length === 1 ? bare[0] : null;
  if (!found) return null;
  const seconds = lessonSeconds(found.lesson.duration);
  if (!fits(seconds)) return null;
  return { kind: "lesson", courseId: found.course.id, lessonId: found.lesson.id, lesson: found.lesson, title: found.lesson.title, seconds, duration: found.lesson.duration };
}

export type Layer2Answer =
  | { kind: "pick"; selected: Layer2Selected }
  | { kind: "result"; result: { status: "no_match" | "safety_stop"; contextRevision: string } }
  | { kind: "silent" };

/**
 * How the screen treats a v2 select_plan answer (board AI11): a valid pick, no_match / safety_stop for this revision (handled
 * as in v1), or silence for anything else (a wrong revision, an unknown status, a bad shape).
 * U5 (board AI11 stop 6, "bỏ màn hỏi lại nhịp"): layer 2 never asks pace or guidance again. A v2 "clarification" (an Edge
 * deployed before U5 still sends one when pace or guidance is empty) is silent: the rule suggestion stays, nothing is asked.
 */
export function readLayer2Answer(data: unknown, requestId: string, revision: string): Layer2Answer {
  if (!object(data) || data.contextRevision !== revision) return { kind: "silent" };
  if (data.status === "selected") { const selected = parseLayer2Selected(data, requestId, revision); return selected ? { kind: "pick", selected } : { kind: "silent" }; }
  if (data.status === "no_match" || data.status === "safety_stop") return { kind: "result", result: { status: data.status, contextRevision: revision } };
  return { kind: "silent" };
}

/** v2 errors that mean "layer 2 has nothing now": the screen stays silent and keeps the rule suggestion (board AI11 stop 3). */
export const LAYER2_SILENT_ERRORS: readonly string[] = ["ai_layer2_unavailable", "ai_temporarily_unavailable"];

/**
 * U5 (board AI11 stop 1): layer 2 runs on its own when the result screen opens, never on a guest, without current AI consent,
 * without a ready v2 capability (the AI switch, gates and pilot list are the server's capability answer), off screen, offline,
 * after "Dừng tại đây", or once the screen already holds an answer for this context. The daily limits stay on the server.
 */
export type AutoSelectGate = {
  contract: PracticeContractVersion | null | undefined;
  capabilityReady: boolean;
  signedIn: boolean;
  consentCurrent: boolean;
  active: boolean;
  online: boolean;
  stopped: boolean;
  answered: boolean;
};
export function autoSelectAllowed(g: AutoSelectGate): boolean {
  return g.contract === PRACTICE_CONTRACT_V2 && g.capabilityReady && g.signedIn && g.consentCurrent && g.active && g.online && !g.stopped && !g.answered;
}

/** The short pause before the automatic request: a context that is still changing (StrictMode, a quick "Không nằm sàn") sends nothing. */
export const AUTO_SELECT_DELAY_MS = 600;
/** Every automatic request may spend the Owner's AI budget: at most this many per screen open, whatever the learner toggles. */
export const AUTO_SELECT_MAX_PER_OPEN = 3;
/** One automatic request belongs to one account and one context revision; a change of either is a new key. */
export const autoSelectKey = (userId: string | null | undefined, revision: string) => `${userId ?? ""}:${revision}`;
export type AutoSelectTimers = { set(run: () => void, ms: number): unknown; clear(handle: unknown): void };
const browserTimers: AutoSelectTimers = { set: (run, ms) => setTimeout(run, ms), clear: handle => clearTimeout(handle as ReturnType<typeof setTimeout>) };

/**
 * One automatic request per context revision and per screen open (one controller lives as long as the screen). `sync` is called
 * from an effect on every relevant change; a re-render with the same revision never sends again, a change before the pause ends
 * cancels the scheduled request, and nothing is retried after a failure. The revision counts as tried when the request leaves.
 */
export function createAutoSelect(timers: AutoSelectTimers = browserTimers, delayMs = AUTO_SELECT_DELAY_MS, maxPerOpen = AUTO_SELECT_MAX_PER_OPEN) {
  const tried = new Set<string>();
  let handle: unknown = null;
  const cancel = () => { if (handle !== null) { timers.clear(handle); handle = null; } };
  return {
    sync(revision: string, allowed: boolean, send: () => void) {
      cancel();
      if (!allowed || tried.has(revision) || tried.size >= maxPerOpen) return;
      handle = timers.set(() => {
        handle = null;
        if (tried.has(revision) || tried.size >= maxPerOpen) return;
        tried.add(revision);
        send();
      }, delayMs);
    },
    cancel,
    attempts: () => tried.size,
  };
}
