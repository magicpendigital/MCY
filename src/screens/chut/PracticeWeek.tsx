import { useMemo, type ReactNode } from "react";
import { useDemo } from "../../app/state";
import { showsGuestJournal } from "../../app/predicates";
import { hasStoredAuthSession } from "../../backend/supabase";
import { approxMinutes, chutRegion } from "../../chut/sequences";
import { lastSession, localDay, practiceSessions, WEEKDAY_SHORT_VI, weekdayLabel, weekSummary, type WeekSummary } from "../../chut/practiceLog";
import { usePracticeLog } from "../../chut/usePracticeLog";
import { accountSessions } from "../../chut/practiceSync";
import { useAccountPractice } from "../../chut/usePracticeSync";
import { useAccountSyncEffects } from "../../sync/AccountSyncCard";

// X0 (plan 2026-11-29, copy approved by the Owner 29/11): what the learner did this week, read from the device practice
// log plus course lessons marked "Tôi đã thực hành". Counts only, Monday to Sunday: no streaks, no percentages, no red.
export function usePracticeWeek() {
  const { state } = useDemo();
  const entries = usePracticeLog();
  const guest = showsGuestJournal(state, hasStoredAuthSession());
  const snapshots = useMemo(() => [...state.history, ...(guest ? state.guestJournal : [])], [state.history, state.guestJournal, guest]);
  // X3: sessions saved in the account (another phone, or before this device's data was cleared) that this device does not
  // already count by id.
  // R3: the "Lưu vào tài khoản" choice is read here too (Home, Journey and the end screen all show this week).
  useAccountSyncEffects(state);
  const account = useAccountPractice(state);
  const sessions = useMemo(() => [
    ...practiceSessions(entries, snapshots),
    ...accountSessions(account, entries, snapshots.map(item => item.practiceId).filter((id): id is string => Boolean(id))),
  ], [entries, snapshots, account]);
  const today = localDay();
  const week = useMemo(() => weekSummary(sessions, today), [sessions, today]);
  // A signed-in learner without the feedback-saving consent has no area stored (Owner Q2); nothing names one.
  const areasAllowed = !state.signedIn || state.saveFeedbackConsent;
  return { entries, sessions, week, last: lastSession(sessions), areasAllowed, account };
}

/** "Tuần này: {k} buổi tập · khoảng {n} phút", or the zero-week line. K0 HV-12: says "buổi tập" so it never reads against Journey's "lần ghi cảm nhận". */
export function weekLine(week: WeekSummary): string {
  if (!week.count) return "Tuần này chưa có buổi tập nào. Một chút là đủ.";
  return week.seconds > 0 ? `Tuần này: ${week.count} buổi tập · khoảng ${approxMinutes(week.seconds)} phút` : `Tuần này: ${week.count} buổi tập`;
}

export function WeekBlock({ week, light = false, showTopArea = false, action }: { week: WeekSummary; light?: boolean; showTopArea?: boolean; action?: ReactNode }) {
  const top = showTopArea ? chutRegion(week.topRegionId) : null;
  return <section className={`mcy-week${light ? " mcy-week-light" : ""}`} data-testid="practice-week" aria-label="Tuần này">
    <p className={`mcy-week-line${week.count ? "" : " mcy-week-line-empty"}`}>{weekLine(week)}</p>
    {top && <p className="mcy-week-top">Hay tập: {top.label}</p>}
    <ul className="mcy-week-dots" aria-label="Các ngày trong tuần, từ thứ Hai">
      {week.days.map((done, index) => <li key={index} className={index === week.todayIndex ? "mcy-week-today" : undefined} aria-label={`${weekdayLabel(index)}${index === week.todayIndex ? " (hôm nay)" : ""}: ${done ? "có buổi" : "không có buổi"}`}>
        <i aria-hidden="true" className={done ? "mcy-week-done" : undefined} /><span aria-hidden="true">{WEEKDAY_SHORT_VI[index]}</span>
      </li>)}
    </ul>
    {action}
  </section>;
}
