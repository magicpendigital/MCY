import { useEffect, useState } from "react";
import { BottomSheet } from "../../mobile";
import { useDemo } from "../../app/state";
import type { Snapshot } from "../../app/model";
import { newId } from "../../compat";
import { chutRegion } from "../../chut/sequences";
import { assignPracticeIds, type PracticeEntry } from "../../chut/practiceLog";
import { chutAccountEntry, markPracticeOfferAsked, outcomeCode, practiceOfferAsked, readOutbox, readSentIds, unsentDeviceEntries, type AccountPracticeEntry } from "../../chut/practiceSync";
import { practiceStorage, practiceSyncEligible, sendPracticeRows } from "../../chut/usePracticeSync";

/** Local noon of a device day, as the recorded time of a session logged before X3 (the log kept no time). */
function noonOf(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date, 12).toISOString();
}

/** The answer the learner gave on this device for a Chút session: same day and area, each answer used once. */
export function deviceRowsWithAnswers(entries: readonly PracticeEntry[], journal: readonly Snapshot[]): AccountPracticeEntry[] {
  const used = new Set<string>();
  return entries.map(entry => {
    const label = chutRegion(entry.regionId)?.label;
    const answer = label ? journal.find(item => !used.has(item.id) && item.kind === "Sau tập" && item.date === entry.day && item.lessonTitle === `Chuỗi ${label}`) : undefined;
    if (answer) used.add(answer.id);
    return chutAccountEntry(entry, outcomeCode(answer?.outcome ?? null), noonOf(entry.day));
  }).filter((row): row is AccountPracticeEntry => Boolean(row));
}

// X3 Q3 (Owner 30/11): sessions already on this phone are never moved to the account on their own. Once per account on
// this device, after sign-in with the wellbeing-data consent and once the account copy is known, the learner is asked.
export function PracticeOfferSheet({ entries, account, onOpenChange }: { entries: readonly PracticeEntry[]; account: readonly AccountPracticeEntry[] | null; onOpenChange?: (open: boolean) => void }) {
  const { state } = useDemo();
  const [count, setCount] = useState(0);
  // CL2: Hôm nay shows one prompt at a time, so it needs to know while this sheet is open.
  useEffect(() => { onOpenChange?.(count > 0); }, [count, onOpenChange]);
  const eligible = practiceSyncEligible(state);
  const userId = eligible ? state.userId : null;
  useEffect(() => {
    if (!userId || !account || count) return;
    const storage = practiceStorage();
    if (practiceOfferAsked(userId, storage)) return;
    const unsent = unsentDeviceEntries(entries, account, readOutbox(userId, storage), readSentIds(storage));
    if (!unsent.length) return;
    markPracticeOfferAsked(userId, storage);
    setCount(unsent.length);
  }, [userId, account, entries, count]);

  const close = () => setCount(0);
  const move = () => {
    if (userId) {
      const storage = practiceStorage();
      const withIds = assignPracticeIds(newId, storage);
      const unsent = unsentDeviceEntries(withIds, account, readOutbox(userId, storage), readSentIds(storage));
      sendPracticeRows(userId, deviceRowsWithAnswers(unsent, state.guestJournal));
    }
    close();
  };
  return <BottomSheet open={count > 0} onOpenChange={open => { if (!open) close(); }} title={`Đưa ${count} buổi trên máy này vào tài khoản?`} description="Gồm ngày, vùng, số bài đã xem và câu trả lời sau buổi. Không gồm ghi chú." snap={0.42}>
    <div className="mcy-sheet-actions" data-testid="practice-offer">
      <button type="button" className="mcy-action" onClick={move}>Đưa vào</button>
      <button type="button" className="mcy-quiet-link" onClick={close}>Để trên máy</button>
    </div>
  </BottomSheet>;
}
