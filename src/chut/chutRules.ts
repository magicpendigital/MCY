import type { OutcomeCode } from "./practiceSync";

// CL1 (plan 2026-12-04-chut-l1-upgrade, mock approved by the Owner 3/12): which area Chút highlights on Hôm nay, and why.
// Fixed rules, no model, no score: the same data always gives the same suggestion. Inputs are the learner's own Chút
// sessions (area, day, clips watched / total, short version or not) and their own answer after a session, read only where
// it may be read (guest: the device journal; account: only with the feedback-saving consent). Check-ins are never used.
//   R0 the pain button (handled by the card, not here)
//   R1 the latest session (within 7 days) was answered "Khó chịu hơn" → no area highlighted, the rest line instead
//   R2 the latest session was a full sequence stopped early (≥1 clip, not all) → same area, short version (first 2 clips)
//   R5 every one of the four areas already has a session today → no area highlighted
//   R3 the latest session was watched to the end and answered "Dễ chịu hơn" / "Như cũ" → full sequence, next area by rotation
//   R4 anything else ("Chưa rõ", skipped, no answer, a short version stopped early again) → rotation, the answer is not used
//   R6 no session, the latest is older than 7 days, or reading is not allowed → the card as before, no reason, no link
// R5 sits after R2 because R4 matches everything else: in a strict top-down reading R5 could never be reached.
// This file only imports types so the Node unit test can load it directly.

export const CHUT_RULE_DAYS = 7;
export type ChutRule = "R1" | "R2" | "R3" | "R4" | "R5" | "R6";
/** One counted Chút session, oldest first. `id` links it to the learner's answer. */
export type RuleSession = { id?: string; day: string; regionId: string | null; watched: number; total: number; short?: boolean };
export type ChutRuleInput = {
  sessions: readonly RuleSession[];
  /** Session id → the learner's own answer. A session without an entry has no answer. */
  answers: ReadonlyMap<string, OutcomeCode>;
  today: string;
  /** False for a signed-in learner without the feedback-saving consent (no area is stored for them). */
  enabled: boolean;
  regionOrder: readonly string[];
};
export type ChutSuggestion = {
  rule: ChutRule;
  /** The highlighted area (R2–R4), else null. */
  regionId: string | null;
  /** R2: the 2-clip short version of `regionId`. */
  short: boolean;
  /** The latest session the rule read (null for R6 without data). */
  last: RuleSession | null;
  /** The answer to `last`, when there is one. */
  answer: OutcomeCode | null;
};

const DAY_MS = 86_400_000;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
function ordinal(day: string): number { return DAY_PATTERN.test(day) ? Math.floor(Date.parse(`${day}T00:00:00Z`) / DAY_MS) : Number.NaN; }

/** Rule-based next area: never the one just practised; an area not practised yet first, then the one practised longest
 * ago, keeping the Owner's area order for ties (the same rotation as suggestNextRegion in practiceLog). */
export function rotateRegion(sessions: readonly Pick<RuleSession, "regionId">[], currentRegionId: string | null, regionOrder: readonly string[]): string | null {
  const lastSeen = new Map<string, number>();
  sessions.forEach((session, index) => { if (session.regionId) lastSeen.set(session.regionId, index); });
  let best: string | null = null;
  let bestSeen = Number.POSITIVE_INFINITY;
  for (const id of regionOrder) {
    if (id === currentRegionId) continue;
    const seen = lastSeen.has(id) ? lastSeen.get(id) as number : -1;
    if (best === null || seen < bestSeen) { best = id; bestSeen = seen; }
  }
  return best;
}

const none = (rule: ChutRule, last: RuleSession | null = null, answer: OutcomeCode | null = null): ChutSuggestion => ({ rule, regionId: null, short: false, last, answer });

export function chutSuggestion(input: ChutRuleInput): ChutSuggestion {
  if (!input.enabled) return none("R6");
  const today = ordinal(input.today);
  // Only sessions in one of the four areas, with at least one clip watched, can be read.
  const sessions = input.sessions.filter(session => session.regionId !== null && input.regionOrder.includes(session.regionId)
    && Number.isFinite(ordinal(session.day)) && session.watched >= 1 && session.total >= session.watched);
  let last: RuleSession | null = null;
  for (const session of sessions) if (!last || session.day >= last.day) last = session;
  if (!last || !Number.isFinite(today)) return none("R6");
  const age = today - ordinal(last.day);
  if (age < 0 || age > CHUT_RULE_DAYS) return none("R6");
  const answer = last.id ? input.answers.get(last.id) ?? null : null;
  if (answer === "worse") return none("R1", last, answer);
  const stoppedEarly = last.watched < last.total;
  if (stoppedEarly && !last.short) return { rule: "R2", regionId: last.regionId, short: true, last, answer };
  const practisedToday = new Set(sessions.filter(session => session.day === input.today).map(session => session.regionId));
  if (input.regionOrder.every(id => practisedToday.has(id))) return none("R5", last, answer);
  const regionId = rotateRegion(sessions, last.regionId, input.regionOrder);
  if (!regionId) return none("R6");
  const keepsPace = !stoppedEarly && (answer === "better" || answer === "unchanged");
  return { rule: keepsPace ? "R3" : "R4", regionId, short: false, last, answer: keepsPace ? answer : null };
}

/** The answer label the learner chose, for "Bạn ghi “{câu trả lời}”". Only the two answers R3 uses are ever shown. */
export function answerLabel(answer: OutcomeCode | null): string | null {
  if (answer === "better") return "Dễ chịu hơn";
  if (answer === "unchanged") return "Như cũ";
  return null;
}
