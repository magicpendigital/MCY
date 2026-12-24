import { useEffect, useMemo, useState } from "react";
import { ArrowRightIcon } from "@radix-ui/react-icons";
import { BottomSheet, MobileScroll, useFlow, useKeyboard } from "../../mobile";
import { useDemo } from "../../app/state";
import { useRoutes, finishAtAuthDestination } from "../../app/navigation";
import { appendGuestEntry } from "../../app/guestJournal";
import { appendSessionFeedback } from "../../app/reflectionSave";
import { makeSnapshot } from "../../app/snapshots";
import { showsGuestJournal } from "../../app/predicates";
import { hasStoredAuthSession } from "../../backend/supabase";
import type { Outcome } from "../../app/model";
import { approxMinutes, CHUT_REGIONS, chutRegion } from "../../chut/sequences";
import { claimChutSessionCount, startChutRun, useChutRun } from "../../chut/chutRun";
import { localDay, recordPractice, suggestNextRegion, type PracticeEntry } from "../../chut/practiceLog";
import { chutAccountEntry, outcomeCode, practiceSyncStatus } from "../../chut/practiceSync";
import { practiceSyncEligible, sendPracticeRows, usePracticeSyncVersion } from "../../chut/usePracticeSync";
import { formatMessage, msg } from "../../i18n";
import { BrandMark } from "../../app/ui/Brand";
import { newId } from "../../compat";
import { answerText, useChutCatalogSummaries } from "./ChutCard";
import { usePracticeWeek, WeekBlock } from "./PracticeWeek";
import { SHARE_CARDS_ENABLED, ShareSheet, type ShareData } from "../../share/ShareSheet";
import { InviteButton, makeInviteLink } from "../../share/InviteButton";
import { recordProgrammeDay } from "../../chut/useProgramme";
import { PROGRAMME_CLIPS_PER_DAY } from "../../chut/programme";
import { ProgrammeEndBlock, type ProgrammeOutcome } from "../programme/ProgrammeParts";
import { chutRunSource, trackMeasure } from "../../measure/measure";
import { inviteEligible, inviteShownInThisRun, loadChutMemory, markInviteShownInThisRun, recordInviteShown, recordSession, updateChutMemory } from "../../chut/chutMemory";

type EndChoice = Exclude<Outcome, null> | "skip";
// X3: the practice row recorded for each run, so the answer given afterwards is saved under the same id.
const recordedRuns = new Map<number, { entry: PracticeEntry; recordedAt: string }>();
// 7-day programme: the day this run finished (both clips watched), kept per run so a re-render of the screen still shows it.
const programmeOutcomes = new Map<number, ProgrammeOutcome>();
const CHOICES: { value: EndChoice; label: string }[] = [
  { value: "Dễ chịu hơn", label: "Dễ chịu hơn" },
  { value: "Như cũ", label: "Như cũ" },
  { value: "Khó chịu hơn", label: "Khó chịu hơn" },
  { value: "Chưa rõ", label: "Chưa rõ" },
];

// Chút slice 1: one honest question about the whole session. A guest's answer goes to the guest journal on this device;
// a signed-in answer follows the reflection path (history only with consent, then the sync screen). "Bỏ qua" writes
// nothing and is never counted as better or worse. Nothing is written while the backend status is still loading.
// X0 (plan 2026-11-29, Owner 29/11): an honest summary, this week's sessions, a rule-based area for next time and a way
// on to Journey. The session goes to the device practice log once, even when the question is skipped.
export function ChutEndScreen() {
  const flow = useFlow();
  const routes = useRoutes();
  const keyboard = useKeyboard();
  const { state, setState, update } = useDemo();
  const run = useChutRun();
  const region = chutRegion(run?.regionId);
  const result = run?.result ?? null;
  const [answered, setAnswered] = useState<EndChoice | null>(null);
  // Thanks only when an answer was really written (a restoring or failed session writes nothing).
  const [saved, setSaved] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [answeredId, setAnsweredId] = useState<string | null>(null);
  const [programmeOutcome, setProgrammeOutcome] = useState<ProgrammeOutcome | null>(() => run ? programmeOutcomes.get(run.id) ?? null : null);
  usePracticeSyncVersion();

  const practice = usePracticeWeek();
  const { full: summaries, lengths } = useChutCatalogSummaries();
  // Count this session once, the first time the end screen is shown for this run. A sequence with at least one clip
  // watched also goes to the device practice log (no area for a signed-in learner without the feedback consent).
  useEffect(() => {
    if (!claimChutSessionCount()) return;
    updateChutMemory(recordSession);
    const finished = run?.result;
    // 7-day programme: a day counts only when both of its clips were watched to the end; a stopped day records nothing.
    if (run?.programmeDay && finished && finished.total >= PROGRAMME_CLIPS_PER_DAY && finished.watched >= finished.total && !finished.endedEarly) {
      const outcome: ProgrammeOutcome = { day: run.programmeDay, first: recordProgrammeDay(run.programmeDay) };
      programmeOutcomes.set(run.id, outcome);
      setProgrammeOutcome(outcome);
      if (outcome.first) trackMeasure("programme_day_done", { day: run.programmeDay });
    }
    if (run && finished && finished.watched >= 1) {
      const areasAllowed = !state.signedIn || state.saveFeedbackConsent;
      // CL1: a short version (rule R2) is marked on this device only; the account row never carries it.
      const entry: PracticeEntry = { id: newId(), day: localDay(), regionId: areasAllowed ? run.regionId : null, watched: finished.watched, total: Math.max(finished.total, finished.watched), seconds: Math.max(0, Math.round(finished.seconds)), ...(run.short ? { short: true as const } : {}) };
      const recordedAt = new Date().toISOString();
      recordPractice(entry);
      trackMeasure("lesson_complete", { source: chutRunSource(run) });
      recordedRuns.set(run.id, { entry, recordedAt });
      // X3: signed in with the wellbeing-data consent, the session goes to the account now; the answer follows.
      if (practiceSyncEligible(state)) sendPracticeRows(state.userId, [chutAccountEntry(entry, null, recordedAt)]);
    }
  }, [run?.id]);

  const loading = state.backendStatus === "loading";
  const guest = showsGuestJournal(state, hasStoredAuthSession());
  const total = result?.total ?? run?.clipCount ?? 0;
  const watched = result?.watched ?? 0;
  const endedEarly = result?.endedEarly ?? false;
  const minutes = result && result.seconds > 0 ? approxMinutes(result.seconds) : "";
  const eyebrow = [run?.programmeDay ? `NGÀY ${run.programmeDay} TRONG 7` : "", region?.label.toUpperCase(), minutes ? `KHOẢNG ${minutes} PHÚT` : ""].filter(Boolean).join(" · ");
  const summary = `Đã xem ${watched}/${total} bài${minutes ? ` · khoảng ${minutes} phút` : ""}`;
  const nextRegion = chutRegion(suggestNextRegion(practice.entries, run?.regionId ?? null, CHUT_REGIONS.map(item => item.id)));
  const worse = answered === "Khó chịu hơn";
  // CL1 screen 7 (Owner 3/12): stopped after at least one clip but before the end. "Xong, về Hôm nay" comes first and the
  // question becomes a quiet link; no "Lần sau" and no account invitation on this screen.
  const stoppedEarly = watched >= 1 && watched < total;
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  // Shown only when Chút really will suggest the short version next time (an ordinary run, the area may be stored).
  const shortNext = stoppedEarly && Boolean(run && !run.short) && practice.areasAllowed && !worse;
  // CL1 screen 7b (Owner 5/12, plan section 14 (b)): after an early stop, share and invite come back only for an answer of
  // "Dễ chịu hơn" or "Như cũ"; never for "Khó chịu hơn", "Chưa rõ" or "Bỏ qua". A full session keeps the X1/X2 rule.
  const goodAnswer = answered === "Dễ chịu hơn" || answered === "Như cũ";
  // X1 (Owner 29/11): S1 only after an answer that is not "Khó chịu hơn" and at least one clip watched.
  const canShare = SHARE_CARDS_ENABLED && Boolean(answered) && !worse && watched >= 1 && (!stoppedEarly || goodAnswer);
  // X2 S4 (Owner 29/11): same gate as S1, but it does not depend on the share-card switch.
  const canInvite = Boolean(answered) && !worse && watched >= 1 && Boolean(region) && (!stoppedEarly || goodAnswer);
  // The invite link opens the full sequence of the area, so its message gives the full length (not a short version's).
  const inviteMinutes = run ? lengths[run.regionId]?.fullMinutes ?? (!run.short && run.totalSeconds > 0 ? approxMinutes(run.totalSeconds) : "") : "";
  // CL1 screen 10: why the next area, only after a full session answered "Dễ chịu hơn" or "Như cũ" (rule R3).
  const keptAnswer = answered === "Dễ chịu hơn" ? "better" : answered === "Như cũ" ? "unchanged" : null;
  const nextReason = keptAnswer && !stoppedEarly && region && practice.areasAllowed ? formatMessage(state.locale, "chut.nextReason", { area: region.label, answer: answerText(state.locale, keptAnswer) }) : null;
  const shareData = useMemo<ShareData | null>(() => canShare ? {
    kind: "s1",
    day: localDay(),
    topic: practice.areasAllowed ? region?.label ?? null : null,
    watched,
    seconds: Math.max(0, Math.round(result?.seconds ?? 0)),
    sessionDays: practice.sessions.map(session => session.day),
    weekCount: practice.week.count,
    inviteUrl: practice.areasAllowed ? makeInviteLink(run?.regionId, "s1") : null,
  } : null, [canShare, practice.areasAllowed, practice.sessions, practice.week.count, region?.label, watched, result?.seconds, run?.regionId]);
  // Same mapping as the sync screen: without the consent (or with the account choice off) the answer is session-only.
  const syncStatus = state.signedIn && saved && answeredId ? practiceSyncStatus(answeredId, practiceSyncEligible(state)) : null;
  const syncShown = state.signedIn && saved ? (syncStatus && syncStatus !== "local" ? syncStatus : "session") : null;
  const openShare = () => { if (inviteOpen) return; keyboard.hide(); setShareOpen(true); };

  const maybeInvite = () => {
    if (!guest) return;
    if (!inviteEligible(loadChutMemory(), inviteShownInThisRun())) return;
    markInviteShownInThisRun();
    updateChutMemory(recordInviteShown);
    keyboard.hide();
    setInviteOpen(true);
  };

  const choose = (choice: EndChoice) => {
    if (loading || answered) return;
    keyboard.hide();
    const outcome: Outcome = choice === "skip" ? null : choice;
    const lessonTitle = `Chuỗi ${region?.label ?? "bài ngắn"}`;
    const recorded = run ? recordedRuns.get(run.id) : undefined;
    if (state.signedIn) {
      // X3: the answer goes to the account under the session's id; never a guess when there is none.
      // "Bỏ qua" says "Không ghi gì": the session row keeps no answer, nothing more is sent.
      if (recorded && choice !== "skip" && practiceSyncEligible(state)) sendPracticeRows(state.userId, [chutAccountEntry(recorded.entry, outcomeCode(choice), recorded.recordedAt)]);
      // R3 HV-03 (Owner 30/11): stay on this screen (week, share, next area) and say here where the answer is kept,
      // with the approved sync-screen wording, instead of replacing the screen with the sync screen.
      if (choice !== "skip") {
        const entry = makeSnapshot("Sau tập", null, [], { lessonTitle, outcome, pace: null, note: "", endedEarly, feedbackSkipped: false, ...(recorded?.entry.id ? { practiceId: recorded.entry.id } : {}) });
        setState(previous => previous.signedIn && previous.backendStatus !== "loading" ? { ...previous, ...appendSessionFeedback(previous, [entry], entry) } : previous);
        setAnsweredId(recorded?.entry.id ?? null);
        setSaved(true);
      }
      setAnswered(choice);
      return;
    }
    if (guest && choice !== "skip") {
      // CL1 (Owner 3/12, question 9): the device journal keeps the session id, so Chút reads the answer of that session.
      const entry = makeSnapshot("Sau tập", null, [], { lessonTitle, outcome, endedEarly, ...(recorded?.entry.id ? { practiceId: recorded.entry.id } : {}) });
      setState(previous => previous.signedIn || previous.backendStatus === "loading" ? previous : { ...previous, guestJournal: appendGuestEntry(previous.guestJournal, entry) });
      setSaved(true);
    }
    setAnswered(choice);
    // D1-3 C2 (Owner 24/12/2026): after "Khó chịu hơn" no account invitation covers the way to the pain screen.
    if (!stoppedEarly && choice !== "Khó chịu hơn") maybeInvite();
  };

  const goHome = () => { keyboard.hide(); finishAtAuthDestination(flow, routes, "home"); };
  const goJourney = () => { keyboard.hide(); finishAtAuthDestination(flow, routes, "journey"); };
  const startNext = () => {
    if (!nextRegion) return;
    keyboard.hide();
    startChutRun(nextRegion.id);
    flow.replace(routes.chutSequence);
  };
  const createAccount = () => {
    keyboard.hide();
    setInviteOpen(false);
    update({ authReturnTo: "home", authMode: "create" });
    flow.push(routes.authEmail);
  };

  return <MobileScroll className="mcy-scroll"><main className="mcy-page mcy-chut-page mcy-chut-end" data-testid="chut-end">
    {eyebrow && <span className="mcy-chut-eyebrow">{eyebrow}</span>}
    <h1>Buổi vừa rồi</h1>
    <div className="mcy-chut-summary" data-testid="chut-summary" data-ended-early={endedEarly ? "true" : undefined}>
      <p className="mcy-chut-summary-main">{summary}</p>
      {!answered && <p className="mcy-chut-summary-week">{`Tuần này: ${practice.week.count} buổi tập`}</p>}
    </div>
    {answered
      ? <>
        <div className="mcy-chut-thanks" role="status">{saved && <p>Cảm ơn bạn đã ghi lại.</p>}{syncShown && <p className="mcy-chut-sync" data-testid="sync-lead" data-status={syncShown}>{msg(state.locale, syncShown === "session" ? "sync.lead" : `sync.${syncShown}Lead`)}</p>}</div>
        {worse && <p className="mcy-chut-rest" data-testid="chut-rest">Nghỉ ngơi cũng là một lựa chọn tốt. Nếu khó chịu kéo dài, hãy hỏi ý kiến người có chuyên môn.</p>}
        {worse && <button type="button" className="mcy-chut-pain-link mcy-chut-worse-pain" data-testid="chut-end-pain" onClick={() => { keyboard.hide(); flow.push(routes.chutPain); }}>Tôi đang đau hoặc khó chịu<ArrowRightIcon aria-hidden="true" /></button>}
        <WeekBlock week={practice.week} light={worse} />
        {canShare && <button type="button" className="mcy-chut-secondary mcy-chut-share" data-testid="chut-share" onClick={openShare}>Chia sẻ buổi này</button>}
        {canInvite && run && <InviteButton regionId={run.regionId} minutes={inviteMinutes} className="mcy-chut-secondary mcy-chut-invite-friend" />}
        {!worse && !stoppedEarly && nextRegion && !run?.programmeDay && <section className="mcy-chut-next" aria-labelledby="chut-next-heading" data-testid="chut-next">
          <small>Gợi ý cho lần sau</small>
          <h2 id="chut-next-heading">{`Lần sau, thử ${nextRegion.label}?`}</h2>
          {nextReason && <p className="mcy-chut-next-reason" data-testid="chut-next-reason">{nextReason}</p>}
          <button type="button" className="mcy-chut-chip mcy-chut-chip-hint" data-region={nextRegion.id} onClick={startNext}><strong>{nextRegion.label}</strong><small>{summaries[nextRegion.id] ?? " "}</small></button>
        </section>}
      </>
      : stoppedEarly && !feedbackOpen
      ? <>
        <section className="mcy-chut-early" aria-labelledby="chut-early-heading" data-testid="chut-early">
          <div className="mcy-chut-head">
            <span className="mcy-chut-avatar"><BrandMark /></span>
            <div><h2 id="chut-early-heading">Chút <span className="mcy-chut-role">trợ lý</span></h2><small>Gợi ý theo quy tắc · chưa dùng AI</small></div>
          </div>
          <p className="mcy-chut-early-message">{msg(state.locale, "chut.early.message")}</p>
          {shortNext && <p className="mcy-chut-early-next" data-testid="chut-early-next">{msg(state.locale, "chut.early.next")}</p>}
        </section>
        <div className="mcy-chut-early-actions">
          <button type="button" className="mcy-chut-primary mcy-chut-done" onClick={goHome}>Xong, về Hôm nay</button>
          <button type="button" className="mcy-chut-pain-link" onClick={() => { keyboard.hide(); flow.push(routes.chutPain); }}>Tôi đang đau hoặc khó chịu<ArrowRightIcon aria-hidden="true" /></button>
          <button type="button" className="mcy-quiet-link" data-testid="chut-early-feedback" onClick={() => setFeedbackOpen(true)}>{msg(state.locale, "chut.early.feedbackLink")}</button>
        </div>
      </>
      : <section className="mcy-chut-question" aria-labelledby="chut-question">
        <h2 id="chut-question">Thấy thế nào sau buổi này? Bạn ghi lại hay bỏ qua đều được.</h2>
        <div className="mcy-chut-choices">
          {CHOICES.map(choice => <button key={choice.value} type="button" className="mcy-chut-choice" disabled={loading} onClick={() => choose(choice.value)}>{choice.label}</button>)}
          <button type="button" className="mcy-chut-choice mcy-chut-choice-skip" disabled={loading} onClick={() => choose("skip")}><span>Bỏ qua</span><small>Không ghi gì. Bỏ qua không bị tính là tốt hơn hay kém hơn.</small></button>
        </div>
        <p className="mcy-chut-note">Đây là cảm nhận của riêng bạn về cả buổi. Chút không tính phần trăm và không so sánh bạn với ai. Nếu bạn chưa có tài khoản, câu trả lời chỉ ở trên máy này.</p>
      </section>}
    {programmeOutcome && <ProgrammeEndBlock outcome={programmeOutcome} onLater={goHome} canContinue={Boolean(answered) && !worse} inviteOpen={inviteOpen} />}
    {answered && <div className="mcy-chut-end-actions">
      <button type="button" className="mcy-chut-primary mcy-chut-done" onClick={goHome}>Xong, về Hôm nay</button>
      <button type="button" className="mcy-quiet-link mcy-chut-journey-link" onClick={goJourney}>Xem Hành trình</button>
    </div>}
    <ShareSheet open={shareOpen} onOpenChange={setShareOpen} data={shareData} />
    <BottomSheet open={inviteOpen} onOpenChange={setInviteOpen} title="Lưu cảm nhận và Hành trình của bạn" description="Tạo tài khoản để lưu cảm nhận và Hành trình của bạn khi đổi điện thoại. Bạn vẫn xem bài mà không cần tài khoản." snap={0.46}>
      <div className="mcy-sheet-actions mcy-chut-invite" data-testid="chut-invite">
        <button type="button" className="mcy-action" onClick={createAccount}>Tạo tài khoản</button>
        <button type="button" className="mcy-quiet-link" onClick={() => setInviteOpen(false)}>Để sau</button>
        <small>Xác minh bằng mã gửi qua email. Bạn xóa được tài khoản trong Cá nhân.</small>
      </div>
    </BottomSheet>
  </main></MobileScroll>;
}
