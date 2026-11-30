import { useEffect, useState, useSyncExternalStore } from "react";
import { BottomSheet, useFlow, useKeyboard } from "../mobile";
import { useDemo } from "../app/state";
import { useRoutes } from "../app/navigation";
import type { DemoState } from "../app/model";
import { newId } from "../compat";
import { sendLearnerPractice } from "../backend/learnerPractice";
import { CONSENT_POLICY_VERSIONS, saveConsentEvent } from "../backend/learnerData";
import { clientChannel, getAccountBoundSupabaseClient } from "../backend/supabase";
import { getLessonMemory, MAX_SAVED_LESSONS, setSavedLessons } from "../courses/lessonMemory";
import { assignPracticeIds } from "../chut/practiceLog";
import { accountPracticeEntries, flushPracticeOutbox, markPracticeOfferAsked, queuePractice, readOutbox, readSentIds, unsentDeviceEntries } from "../chut/practiceSync";
import { practiceStorage } from "../chut/usePracticeSync";
import { deviceRowsWithAnswers } from "../screens/chut/PracticeOfferSheet";
import {
  ACCOUNT_SYNC_ENABLED, accountCardSnoozed, accountSyncVersion, clearAccountSyncRun, clearUploadProgress, dropSavedOutbox, flushSavedOutbox,
  getAccountSyncChoice, getUploadProgress, journalSyncBlocked, loadAccountSyncChoice, pullSavedLessons, queueSavedChanges, runAccountUpload,
  savedUploadAllowed, setAccountSync, snoozeAccountCard, subscribeAccountSync, type SavedChange, type SavedStore,
} from "./accountSync";

// R3 "Lưu vào tài khoản" screens, boards R2 and R2b (Owner approved 30/11). Copy is the approved board copy; nothing here
// is shown to a guest except the "Tạo tài khoản để lưu" line.

const savedStore: SavedStore = { get: () => getLessonMemory().saved, set: setSavedLessons, max: MAX_SAVED_LESSONS };
/** The signed-in account the effects run for in this app run; the course screen has no account state of its own. */
let activeUserId: string | null = null;
const pulledFor = new Set<string>();

export function useAccountSyncVersion(): number {
  return useSyncExternalStore(subscribeAccountSync, accountSyncVersion, accountSyncVersion);
}

function syncUserId(state: Pick<DemoState, "signedIn" | "userId" | "backendStatus">): string | null {
  return ACCOUNT_SYNC_ENABLED && state.signedIn && state.userId && state.backendStatus === "ready" ? state.userId : null;
}

/** Reads the choice once per run, sends waiting saved-lesson changes and merges the account copy (only while on), again
 * whenever the network comes back. Sign-out forgets what this run read. */
export function useAccountSyncEffects(state: Pick<DemoState, "signedIn" | "userId" | "backendStatus">) {
  useAccountSyncVersion();
  const userId = syncUserId(state);
  const signedOut = !state.signedIn && state.backendStatus === "ready";
  useEffect(() => {
    if (signedOut) { activeUserId = null; pulledFor.clear(); clearAccountSyncRun(); }
    if (!userId) return;
    activeUserId = userId;
    let alive = true;
    const sync = async (again: boolean) => {
      await loadAccountSyncChoice(userId, sendLearnerPractice);
      // Explicitly off: what was queued while the choice was still unknown stays on this device only (Q5).
      if (journalSyncBlocked(userId)) dropSavedOutbox(userId, practiceStorage());
      if (!alive || !savedUploadAllowed(userId)) return;
      await flushSavedOutbox(userId, sendLearnerPractice, practiceStorage());
      if (!alive || (pulledFor.has(userId) && !again)) return;
      // Claimed before the call so two screens mounting together pull once; a failed pull may run again.
      pulledFor.add(userId);
      if (!await pullSavedLessons(userId, sendLearnerPractice, practiceStorage(), savedStore)) pulledFor.delete(userId);
    };
    void sync(false);
    const online = () => { void sync(true); };
    window.addEventListener("online", online);
    return () => { alive = false; window.removeEventListener("online", online); };
  }, [userId, signedOut]);
}

/** Q5: while the choice is on, saving or unsaving a lesson also changes it in the account; while off, only on this device. */
export function recordSavedLessonChange(change: SavedChange) {
  const userId = activeUserId;
  // Explicitly off: this device only. While the choice is still unknown (slow or no network) the change waits here,
  // so a later pull cannot bring back a lesson the learner just unsaved; it is dropped if the choice turns out off.
  if (!userId || journalSyncBlocked(userId)) return;
  queueSavedChanges(userId, [change], practiceStorage());
  if (savedUploadAllowed(userId)) void flushSavedOutbox(userId, sendLearnerPractice, practiceStorage());
}

/** The X3 journal rows of this device not yet in the account, queued now; the X3 flush sends them. */
function journalDeps(userId: string, guestJournal: DemoState["guestJournal"]) {
  return {
    queue() {
      const storage = practiceStorage();
      const withIds = assignPracticeIds(newId, storage);
      const unsent = unsentDeviceEntries(withIds, accountPracticeEntries(userId), readOutbox(userId, storage), readSentIds(storage));
      const rows = deviceRowsWithAnswers(unsent, guestJournal);
      if (rows.length) queuePractice(userId, rows, storage);
      markPracticeOfferAsked(userId, storage);
      return readOutbox(userId, storage).length;
    },
    flush: () => flushPracticeOutbox(userId, sendLearnerPractice, practiceStorage()),
  };
}

/** The "Lưu vào tài khoản" sheet and, when the wellbeing consent is missing, the consent sheet. Opened from the card and
 * from Cá nhân › Riêng tư. */
export function useAccountSyncSheets() {
  const keyboard = useKeyboard();
  const { state, setState } = useDemo();
  const [sheet, setSheet] = useState<"explain" | "consent" | null>(null);
  const [consentError, setConsentError] = useState("");
  const [consentSaving, setConsentSaving] = useState(false);
  const userId = syncUserId(state);

  const upload = (withJournal: boolean) => {
    if (!userId) return;
    void runAccountUpload(userId, {
      send: sendLearnerPractice,
      storage: practiceStorage(),
      store: savedStore,
      journal: withJournal ? journalDeps(userId, state.guestJournal) : undefined,
    });
  };
  const open = () => { keyboard.hide(); setConsentError(""); setSheet("explain"); };
  const close = () => { if (!consentSaving) setSheet(null); };
  const turnOn = () => {
    if (!userId) return;
    if (state.saveFeedbackConsent) { setSheet(null); upload(true); return; }
    setSheet("consent");
  };
  const savedOnly = () => { setSheet(null); upload(false); };
  // Same consent event as Cá nhân › Riêng tư ("Lưu phản hồi để dùng về sau"): wellbeing_data at its current version.
  const agree = async () => {
    if (!userId || consentSaving) return;
    setConsentSaving(true);
    setConsentError("");
    try {
      const client = await getAccountBoundSupabaseClient(userId);
      const policyVersion = CONSENT_POLICY_VERSIONS.wellbeing_data;
      await saveConsentEvent(client, "wellbeing_data", true, policyVersion, "settings", newId(), clientChannel());
      setState(previous => previous.signedIn && previous.userId === userId ? {
        ...previous,
        saveFeedbackConsent: true,
        consentBaseline: { ...previous.consentBaseline, wellbeing_data: true },
        consentPolicyVersions: { ...previous.consentPolicyVersions, wellbeing_data: policyVersion },
      } : previous);
      setSheet(null);
      upload(true);
    } catch {
      setConsentError("Chưa lưu được lựa chọn. Hãy kiểm tra kết nối rồi thử lại.");
    } finally {
      setConsentSaving(false);
    }
  };
  const snooze = () => { if (userId) snoozeAccountCard(userId, practiceStorage()); setSheet(null); };

  const sheets = <>
    <BottomSheet open={sheet === "explain"} onOpenChange={value => { if (!value) close(); }} title="Lưu vào tài khoản" snap={0.62}>
      <div className="mcy-sheet-actions mcy-sync-sheet" data-testid="account-sync-sheet">
        <ul className="mcy-sync-what">
          <li><i className="yes">lưu</i><span>Bài đã lưu (tên bài, thời điểm lưu)</span></li>
          <li><i className="yes">lưu</i><span>Nhật ký buổi: ngày, vùng, thời lượng, cảm nhận của bạn</span></li>
          <li><i className="no">không</i><span>Check-in khi còn là khách (vẫn chỉ ở máy này)</span></li>
          <li><i className="no">không</i><span>Không dùng cho AI, không chia sẻ với giảng viên</span></li>
        </ul>
        <p className="mcy-sync-note">Tắt bất cứ lúc nào ở Cá nhân › Quyền riêng tư và đồng ý. Tắt thì ngừng tải lên, bản trên máy còn nguyên; muốn xóa bản trên máy chủ thì chọn "Xóa dữ liệu đã lưu".</p>
        <button type="button" className="mcy-action" onClick={turnOn}>Bật lưu vào tài khoản</button>
        <button type="button" className="mcy-quiet-link" onClick={snooze}>Để sau</button>
      </div>
    </BottomSheet>
    <BottomSheet open={sheet === "consent"} onOpenChange={value => { if (!value) close(); }} title="Lưu cả cảm nhận sau buổi?" description="Vùng tập và cảm nhận là điều bạn tự kể về cơ thể mình, nên cần bạn đồng ý riêng." snap={0.56}>
      <div className="mcy-sheet-actions mcy-sync-sheet" data-testid="account-sync-consent">
        <ul className="mcy-sync-what">
          <li><i className="yes">có</i><span>Đồng ý: lưu bài đã lưu và nhật ký buổi</span></li>
          <li><i className="no">không</i><span>Không đồng ý: chỉ lưu bài đã lưu; nhật ký buổi ở lại máy này</span></li>
        </ul>
        <div className="mcy-sync-pair">
          <button type="button" className="mcy-toggle" disabled={consentSaving} onClick={() => { void agree(); }}>{consentSaving ? "Đang lưu…" : "Đồng ý"}</button>
          <button type="button" className="mcy-toggle" disabled={consentSaving} onClick={savedOnly}>Chỉ lưu bài đã lưu</button>
        </div>
        {consentError && <div className="mcy-form-error" role="alert">{consentError}</div>}
      </div>
    </BottomSheet>
  </>;
  /** "Thử lại": what was not sent is still queued here; send again, with the journal when the consent is there. */
  const retry = () => { keyboard.hide(); upload(state.saveFeedbackConsent); };
  return { open, retry, sheets };
}

/** Hành trình › Tuần này: the guest line, or the card for a signed-in learner who has not chosen yet, then its progress. */
export function AccountSyncCard() {
  const flow = useFlow();
  const routes = useRoutes();
  const keyboard = useKeyboard();
  const { state, update } = useDemo();
  useAccountSyncVersion();
  const { open, retry, sheets } = useAccountSyncSheets();
  const userId = syncUserId(state);
  const choice = getAccountSyncChoice(userId);
  const progress = getUploadProgress(userId);
  // "Đã lưu vào tài khoản." shows once; the next open of the app starts idle and the card is gone.
  useEffect(() => () => { if (userId && getUploadProgress(userId).phase === "done") clearUploadProgress(userId); }, [userId]);
  if (!ACCOUNT_SYNC_ENABLED || state.backendStatus === "loading") return null;
  if (!state.signedIn) {
    const create = () => { keyboard.hide(); update({ authReturnTo: "journey", authMode: "create" }); flow.push(routes.authEmail); };
    return <button type="button" className="mcy-quiet-link mcy-sync-guest" data-testid="account-sync-guest" onClick={create}>Tạo tài khoản để lưu</button>;
  }
  if (!userId) return null;
  if (progress.phase !== "idle") {
    return <section className="mcy-acsync-card" data-testid="account-sync-card" data-phase={progress.phase} aria-label="Lưu vào tài khoản">
      <strong>Lưu vào tài khoản</strong>
      {progress.phase === "saving" && <>
        <p role="status" aria-live="polite">{`Đang lưu ${progress.done}/${progress.total}…`}</p>
        <div className="mcy-sync-bar" aria-hidden="true"><b style={{ width: `${progress.total ? Math.round(progress.done / progress.total * 100) : 0}%` }} /></div>
      </>}
      {progress.phase === "done" && <p className="mcy-sync-ok" role="status"><span aria-hidden="true">✓</span>Đã lưu vào tài khoản.</p>}
      {progress.phase === "error" && <>
        <p className="mcy-sync-err" role="alert"><span aria-hidden="true">!</span>Chưa lưu được vì mất mạng. Bản trên máy vẫn còn.</p>
        <button type="button" className="mcy-toggle" onClick={retry}>Thử lại</button>
      </>}
      {sheets}
    </section>;
  }
  // Q2 (board R2b): someone whose journal already syncs through X3 counts as on and does not see the card.
  if (!choice || choice.enabled || choice.explicit || accountCardSnoozed(userId, practiceStorage())) return sheets;
  return <section className="mcy-acsync-card" data-testid="account-sync-card" data-phase="offer" aria-label="Lưu vào tài khoản">
    <strong>Lưu vào tài khoản</strong>
    <p>Bài đã lưu và nhật ký buổi đang chỉ ở máy này. Bật để không mất khi đổi máy.</p>
    <button type="button" className="mcy-toggle" onClick={open}>Xem cái gì được lưu</button>
    {sheets}
  </section>;
}

/** Cá nhân › Quyền riêng tư và đồng ý: "Lưu vào tài khoản · Đang bật / Đang tắt". Turning on goes through the sheet; turning
 * off stops uploads at once and keeps the copy on this device. Hidden while the choice is unknown. */
export function AccountSyncRow({ disabled = false }: { disabled?: boolean }) {
  const { state } = useDemo();
  // Opened straight after a reload, this screen reads the choice itself (deduped with Home and Journey).
  useAccountSyncEffects(state);
  const { open, sheets } = useAccountSyncSheets();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const userId = syncUserId(state);
  const choice = getAccountSyncChoice(userId);
  if (!userId || !choice) return null;
  const toggle = async (value: boolean) => {
    if (value) { open(); return; }
    setSaving(true);
    setError("");
    const ok = await setAccountSync(userId, false, sendLearnerPractice, practiceStorage());
    setSaving(false);
    if (!ok) setError("Chưa lưu được lựa chọn. Hãy kiểm tra kết nối rồi thử lại.");
  };
  return <div data-testid="account-sync-row">
    <div className="mcy-account-panel mcy-toggle-row"><span><strong>Lưu vào tài khoản</strong><small>{choice.enabled ? "Đang bật" : "Đang tắt"}</small></span><button disabled={disabled || saving} aria-pressed={choice.enabled} aria-label={choice.enabled ? "Tắt lưu vào tài khoản" : "Bật lưu vào tài khoản"} className={choice.enabled ? "on" : ""} onClick={() => { void toggle(!choice.enabled); }}><i>{choice.enabled ? "✓" : ""}</i><span>{choice.enabled ? "Bật" : "Tắt"}</span></button></div>
    {error && <div className="mcy-form-error" role="alert">{error}</div>}
    {sheets}
  </div>;
}
