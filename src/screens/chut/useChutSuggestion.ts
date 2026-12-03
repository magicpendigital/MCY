import { useMemo } from "react";
import { useDemo } from "../../app/state";
import { showsGuestJournal } from "../../app/predicates";
import { hasStoredAuthSession } from "../../backend/supabase";
import { CHUT_REGIONS } from "../../chut/sequences";
import { localDay } from "../../chut/practiceLog";
import { usePracticeLog } from "../../chut/usePracticeLog";
import { outcomeCode, type OutcomeCode } from "../../chut/practiceSync";
import { useAccountPractice } from "../../chut/usePracticeSync";
import { chutSuggestion, type ChutSuggestion, type RuleSession } from "../../chut/chutRules";

const REGION_ORDER = CHUT_REGIONS.map(region => region.id);

// CL1 (mock approved by the Owner 3/12): the inputs of the rule-based suggestion, read only where they may be read.
// Sessions: the device practice log, plus Chút sessions saved in the account that this device does not hold (oldest
// first, before the device ones). Answers: a guest's "Sau tập" answers in the device journal, or for a signed-in learner
// with the feedback-saving consent the answers in their history and account. Body check-ins are never read.
export type ChutSuggestionView = ChutSuggestion & { fromAccount: boolean };
export function useChutSuggestion(): ChutSuggestionView {
  const { state } = useDemo();
  const entries = usePracticeLog();
  const account = useAccountPractice(state);
  const guest = showsGuestJournal(state, hasStoredAuthSession());
  const enabled = !state.signedIn || state.saveFeedbackConsent;
  const today = localDay();
  return useMemo(() => {
    const known = new Set(entries.map(entry => entry.id).filter((id): id is string => Boolean(id)));
    const accountRows = (account ?? []).filter(row => row.kind === "chut" && !known.has(row.id))
      .sort((a, b) => a.recordedAt < b.recordedAt ? -1 : a.recordedAt > b.recordedAt ? 1 : 0);
    const sessions: RuleSession[] = [
      ...accountRows.map(row => ({ id: row.id, day: row.day, regionId: row.regionId, watched: row.watched, total: row.total })),
      ...entries.map(entry => ({ id: entry.id, day: entry.day, regionId: entry.regionId, watched: entry.watched, total: entry.total, short: entry.short === true })),
    ];
    const answers = new Map<string, OutcomeCode>();
    for (const row of account ?? []) if (row.outcome) answers.set(row.id, row.outcome);
    for (const item of [...state.history, ...(guest ? state.guestJournal : [])]) {
      if (item.kind !== "Sau tập" || !item.practiceId) continue;
      const code = outcomeCode(item.outcome);
      if (code) answers.set(item.practiceId, code);
    }
    const suggestion = chutSuggestion({ sessions, answers, today, enabled, regionOrder: REGION_ORDER });
    return { ...suggestion, fromAccount: state.signedIn };
  }, [entries, account, state.history, state.guestJournal, state.signedIn, guest, enabled, today]);
}
