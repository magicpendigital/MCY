import { useEffect, useRef, useState } from "react";
import { ArrowRightIcon, ExclamationTriangleIcon, InfoCircledIcon, ReloadIcon } from "@radix-ui/react-icons";
import { bodyLevelLabel, msg, regionLabel, sideLabel } from "../../i18n";
import { BottomSheet, MobileScroll, useFlow, useKeyboard } from "../../mobile";
import { BODY_REGION_GROUPS, isPairedBodyRegion, removeBodyObservation, replaceBodyObservation, type BodyRegion, type BodyRegionGroup, type BodySide } from "../../bodyRegions";
import type { Observation } from "../../app/model";
import { useDemo } from "../../app/state";
import { useLearnerContinuation } from "../../app/useLearnerContinuation";
import { makeSnapshot, todayLocalDate } from "../../app/snapshots";
import { appendGuestEntry } from "../../app/guestJournal";
import { persistCurrentCheckin, toLearnerCheckinPayload } from "../../app/persistence";
import { Choice } from "../../app/ui/controls";
import { BodyMap } from "../../app/body/BodyMap";
import { BodyStylePicker } from "../../app/body/BodyStylePicker";
import { RegionEditor } from "../../app/body/RegionEditor";
import { useRoutes } from "../../app/navigation";
import { checkinPainNotice, hasCheckinBaseline, showsGuestJournal } from "../../app/predicates";
import { CHECKIN_LESSONS_EVENT, CHECKIN_SAVE_EVENT, SESSION_RESTORE_RETRY_EVENT } from "../../app/events";
import { CHECKIN_SAVE_TIMEOUT_MS, alreadyRecordedToday, checkinKey, checkinSaveFailed, lessonsStep, type CheckinNotice } from "../../app/checkinRecord";
import { hasStoredAuthSession } from "../../backend/supabase";
import { checkinInviteEligible, inviteShownInThisRun, loadChutMemory, markInviteShownInThisRun, recordInviteShown, updateChutMemory } from "../../chut/chutMemory";
import { checkinCanSave } from "./checkinSave";
import { CheckinPainNotice } from "./CheckinPainNotice";
import { trackMeasure } from "../../measure/measure";
import { hapticSelect } from "../../app/haptics";

// One screen for everyone: body areas or one overall state, then find lessons or save the check-in.
// Energy and minutes stay in the model (older records keep them) but are no longer asked; a saved check-in sends energy as null.
export function CheckinScreen() {
  const flow = useFlow();
  const routes = useRoutes();
  const keyboard = useKeyboard();
  const { state, update, setState } = useDemo();
  const locale = state.locale;
  const [confirmSkip, setConfirmSkip] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [regionGroup, setRegionGroup] = useState<BodyRegionGroup>("trunk");
  const [editing, setEditing] = useState<BodyRegion | null>(null);
  const [editingStoredSide, setEditingStoredSide] = useState<BodySide | undefined>();
  const [suggestedSide, setSuggestedSide] = useState<BodySide | undefined>();
  const [pendingStatus, setPendingStatus] = useState<"none_now" | "uncertain" | "skipped" | "tired" | "uncomfortable" | null>(null);
  const [saving, setSaving] = useState<"record" | "lessons" | null>(null);
  const [saveError, setSaveError] = useState("");
  const [saveNotice, setSaveNotice] = useState("");
  useEffect(() => { setSaving(null); setSaveError(""); setSaveNotice(""); }, [flow.current.key]);
  const measureOpened = useRef(false);
  useEffect(() => { if (!measureOpened.current) { measureOpened.current = true; trackMeasure("checkin_open"); } }, []);
  const captureContinuation = useLearnerContinuation();
  const latestCheckinState = useRef(state); latestCheckinState.current = state;
  const selected = editing ? state.preObservations.find(item => item.region === editing && item.side === editingStoredSide) ?? state.preObservations.find(item => item.region === editing) : undefined;
  const openRegion = (region: BodyRegion, preferredSide?: BodySide) => {
    const entries = state.preObservations.filter(item => item.region === region);
    const current = preferredSide
      ? entries.find(item => item.side === preferredSide) ?? entries.find(item => item.side === "both" || item.side === "unspecified")
      : entries[0];
    const storedSide = current?.side ?? preferredSide ?? "unspecified";
    setEditingStoredSide(storedSide);
    setSuggestedSide(preferredSide ?? current?.side ?? "unspecified");
    setEditing(region);
    hapticSelect();
  };
  const closeRegion = () => { setEditing(null); setEditingStoredSide(undefined); setSuggestedSide(undefined); };
  const saveObservation = (observation: Observation) => setState(previous => {
    const preObservations = replaceBodyObservation(previous.preObservations, observation, editingStoredSide ?? observation.side);
    return { ...previous, bodyStatus: "reported", preObservations, regions: [...new Set(preObservations.map(item => item.region))] };
  });
  const deleteObservation = () => { if (!editing || !editingStoredSide) return; setState(previous => { const preObservations = removeBodyObservation(previous.preObservations, editing, editingStoredSide); return { ...previous, preObservations, regions: [...new Set(preObservations.map(item => item.region))], bodyStatus: preObservations.length ? "reported" : null }; }); };
  const chooseStatus = (value: "none_now" | "uncertain" | "skipped" | "tired" | "uncomfortable") => {
    if (state.preObservations.length) setPendingStatus(value);
    else update({ bodyStatus: value, preObservations: [], regions: [] });
  };
  const draftKey = (value: typeof state) => checkinKey(value.userId, toLearnerCheckinPayload(value, "standalone", "comparison"));
  // True while the draft on screen is still the one a save was started from (a retry sends the earlier, pending record).
  const sameDraftAs = (started: typeof state) => draftKey(latestCheckinState.current) === checkinKey(started.userId, started.pendingCheckinPayload ?? toLearnerCheckinPayload(started, "standalone", "comparison"));
  const previousConfirmed = locale === "en-US" ? "The previous record is confirmed. Your edits remain in the draft; save again to create a new record." : "Đã xác nhận bản ghi trước. Nháp vừa sửa vẫn được giữ; chọn lưu lần nữa để tạo bản ghi mới.";
  // A guest's check-in is kept only on this device (src/app/guestJournal.ts) and never sent anywhere.
  const saveOnDevice = () => {
    if (!showsGuestJournal(latestCheckinState.current, hasStoredAuthSession())) return;
    const entry = makeSnapshot("Ghi riêng", state.bodyStatus, state.preObservations);
    const key = draftKey(state);
    setState(previous => previous.signedIn || previous.backendStatus === "loading" ? previous : ({
      ...previous,
      // "Xem bài học" may already have saved these very choices today: then there is nothing more to write.
      guestJournal: alreadyRecordedToday(previous, key, entry.date) ? previous.guestJournal : appendGuestEntry(previous.guestJournal, entry),
      preObservations: [], postObservations: [], regions: [], bodyStatus: null, energy: null, savedCheckin: null,
    }));
    // X0: the account invitation comes only after the save, under the same caps as the Chút one. While the account is
    // still loading nothing is written above, so no invitation ("Đã lưu trên máy này") is shown or counted.
    const written = !latestCheckinState.current.signedIn && latestCheckinState.current.backendStatus !== "loading";
    if (written && !alreadyRecordedToday(state, key, entry.date)) trackMeasure("checkin_save");
    if (written && checkinInviteEligible(loadChutMemory(), inviteShownInThisRun())) {
      markInviteShownInThisRun();
      updateChutMemory(recordInviteShown);
      keyboard.hide();
      setInviteOpen(true);
      return;
    }
    flow.push(routes.journey);
  };
  const laterAfterInvite = () => {
    if (!inviteOpen) return;
    setInviteOpen(false);
    flow.push(routes.journey);
  };
  const createAccountAfterSave = () => {
    keyboard.hide();
    setInviteOpen(false);
    update({ authReturnTo: "journey", authMode: "create" });
    flow.push(routes.authEmail);
  };
  // Skipping clears the body entries and goes straight to the lesson finder.
  const applySkip = () => {
    update({ bodyStatus: "skipped", preObservations: [], regions: [], checkinBaselineReady: false, savedCheckin: null, checkinNotice: null });
    flow.push(routes.discover);
  };
  const skipBody = () => {
    if (state.preObservations.length) { setConfirmSkip(true); return; }
    applySkip();
  };
  const standalone = async () => {
    if (saving) return;
    if (!state.signedIn) { saveOnDevice(); return; }
    if (!state.pendingCheckinPayload && alreadyRecordedToday(state, draftKey(state), todayLocalDate())) {
      update({ preObservations: [], postObservations: [], regions: [], bodyStatus: null, energy: null, savedCheckin: null });
      flow.push(routes.journey);
      return;
    }
    setSaving("record");
    setSaveError("");
    setSaveNotice("");
    const current = captureContinuation();
    try {
      const remote = await persistCurrentCheckin(state, setState, "standalone", current, CHECKIN_SAVE_TIMEOUT_MS);
      trackMeasure("checkin_save");
      if (!current()) return;
      if (!sameDraftAs(state)) { setSaveNotice(previousConfirmed); setSaving(null); return; }
      setState(previous => !current(previous) ? previous : ({
        ...previous,
        history: !remote && previous.saveFeedbackConsent ? [...previous.history, makeSnapshot("Ghi riêng", previous.bodyStatus, previous.preObservations)] : previous.history,
        preObservations: [], postObservations: [], regions: [], bodyStatus: null, energy: null, savedCheckin: null,
        pendingCheckinIdempotencyKey: null,
        pendingCheckinPayload: null,
      }));
    } catch {
      if (!current()) return;
      setSaveError(msg(locale, "checkin.saveFailedNetwork"));
      setSaving(null);
      return;
    }
    setSaving(null);
    if (!current()) return;
    flow.push(routes.journey);
  };
  // D1-1 (Owner 24/12/2026): "Xem bài học" saves first, then opens Khám phá with a short confirmation. The choices stay on
  // screen for the finder and for before/after; no account invitation on this way. Returns false when the footer should just
  // open Khám phá: nothing chosen, already saved, or no permission to save.
  const openLessons = (notice: CheckinNotice["kind"]) => {
    update({ dialogueChoice: null, dialogueText: "", unrecognizedText: "", aiConversation: [], aiPending: false, aiError: "", checkinBaselineReady: hasCheckinBaseline(state), checkinNotice: { kind: notice, at: Date.now() } });
    flow.push(routes.discover);
  };
  const saveForLessons = async () => {
    setSaving("lessons");
    setSaveError("");
    setSaveNotice("");
    const current = captureContinuation();
    try {
      const remote = await persistCurrentCheckin(state, setState, "standalone", current, CHECKIN_SAVE_TIMEOUT_MS);
      if (remote) trackMeasure("checkin_save");
      if (!current()) return;
      setSaving(null);
      if (!remote) return;
      if (!sameDraftAs(state)) { setSaveNotice(previousConfirmed); return; }
      openLessons("account");
    } catch {
      // Never the thrown text: it is an internal code or the server's own English wording.
      if (!current()) return;
      setSaving(null);
      setSaveError(msg(locale, "checkin.saveFailedNetwork"));
    }
  };
  const lessons = (): boolean => {
    const key = draftKey(state);
    const guestJournal = showsGuestJournal(state, hasStoredAuthSession());
    const step = lessonsStep({
      // An earlier save counts only while its record exists and is today's (not after a delete in Journey, not the next day).
      key, savedKey: alreadyRecordedToday(state, key, todayLocalDate()) ? key : null, running: saving,
      inFlightKey: state.pendingCheckinPayload && state.backendStatus === "loading" ? checkinKey(state.userId, state.pendingCheckinPayload) : null,
      signedIn: state.signedIn, consent: state.saveFeedbackConsent, guestJournal,
    });
    if (step === "wait") return true;
    if (step === "go") return false;
    if (state.signedIn) { void saveForLessons(); return true; }
    const entry = makeSnapshot("Ghi riêng", state.bodyStatus, state.preObservations);
    setState(previous => previous.signedIn || previous.backendStatus === "loading" || !key || alreadyRecordedToday(previous, key, entry.date) ? previous : ({
      ...previous, guestJournal: appendGuestEntry(previous.guestJournal, entry), savedCheckin: { key, entryId: entry.id },
    }));
    trackMeasure("checkin_save");
    openLessons("device");
    return true;
  };
  const statusDescription = state.bodyStatus === "none_now" ? msg(locale, "checkin.selectedNone") : state.bodyStatus === "uncertain" ? msg(locale, "checkin.selectedUnsure") : state.bodyStatus === "skipped" ? msg(locale, "checkin.selectedSkipped") : state.bodyStatus === "tired" ? msg(locale, "checkin.selectedTired") : state.bodyStatus === "uncomfortable" ? msg(locale, "checkin.selectedUncomfortable") : "";
  // Not signed in yet a stored sign-in is still being restored (or failed to restore): this is an account holder, so the
  // device save is not offered; the restore status and its retry are shown instead (same copy as the welcome screen).
  const restoringAccount = !state.signedIn && !showsGuestJournal(state, hasStoredAuthSession());
  const canSave = checkinCanSave(state);
  const painNotice = checkinPainNotice(state);
  // "Chỉ ghi lại" sits in the footer; it asks this screen to save, so progress, errors and the invite stay here.
  const standaloneRef = useRef(standalone); standaloneRef.current = standalone;
  const pageRef = useRef<HTMLElement>(null);
  const canSaveNow = canSave && !restoringAccount;
  useEffect(() => {
    if (!canSaveNow) return;
    // Lower screens stay mounted in the flow stack (a second check-in can sit above this one); only the visible one saves.
    const save = () => { if (pageRef.current?.closest("[data-flow-current='true']")) void standaloneRef.current(); };
    window.addEventListener(CHECKIN_SAVE_EVENT, save);
    return () => window.removeEventListener(CHECKIN_SAVE_EVENT, save);
  }, [canSaveNow]);
  const lessonsRef = useRef(lessons); lessonsRef.current = lessons;
  useEffect(() => {
    const open = (event: Event) => { if (pageRef.current?.closest("[data-flow-current='true']") && lessonsRef.current()) event.preventDefault(); };
    window.addEventListener(CHECKIN_LESSONS_EVENT, open);
    return () => window.removeEventListener(CHECKIN_LESSONS_EVENT, open);
  }, []);
  // The buttons are in the footer, so an error further up the page must come to the learner.
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const error = errorRef.current, scroll = error?.closest<HTMLElement>(".mobile-scroll");
    if (saveError && error && scroll) scroll.scrollTop += error.getBoundingClientRect().top - scroll.getBoundingClientRect().top - scroll.clientHeight / 3;
  }, [saveError]);
  return <MobileScroll className="mcy-scroll"><main ref={pageRef} className={checkinSaveFailed(state) ? "mcy-page mcy-checkin-page mcy-checkin-page-failed" : "mcy-page mcy-checkin-page"}>
    <div className="mcy-step-count"><span>{msg(locale, "checkin.step1.label")}</span></div>
    <h1>{msg(locale, "checkin.step1.title")}</h1>
    <p className="mcy-lead">{msg(locale, "checkin.step1.lead")}</p>
    <div className="mcy-checkin-content checkin-step-body">
      <div className="mcy-checkin-illustration">
        <div className="mcy-scroll-hint mcy-star-hint"><span className="mcy-star" aria-hidden="true">*</span><em>{msg(locale, "checkin.scrollHint")}</em></div>
        <div className="mcy-body-groups" aria-label={locale === "en-US" ? "Body areas" : "Nhóm vùng cơ thể"}>{(["trunk", "arms", "legs"] as BodyRegionGroup[]).map(group => <button key={group} aria-pressed={regionGroup === group} onClick={() => setRegionGroup(group)}>{msg(locale, `checkin.group.${group}` as "checkin.group.trunk" | "checkin.group.arms" | "checkin.group.legs")}<small>{state.preObservations.filter(item => BODY_REGION_GROUPS[group].includes(item.region)).length}</small></button>)}</div>
        <BodyMap observations={state.preObservations} bodyStyle={state.bodyStyle} locale={locale} group={regionGroup} onSelect={openRegion} />
        <BodyStylePicker value={state.bodyStyle} onChange={bodyStyle => update({ bodyStyle })} />
      </div>
      <div className="mcy-checkin-fields">
        <h2 className="mcy-inline-section-title">{msg(locale, "checkin.regions")}</h2>
        <div className="mcy-region-list" aria-label={locale === "en-US" ? "Choose a body area" : "Chọn vùng cơ thể"}>{BODY_REGION_GROUPS[regionGroup].map(region => { const items = state.preObservations.filter(entry => entry.region === region); const detail = items.length ? items.map(item => `${isPairedBodyRegion(region) && item.side !== "unspecified" ? `${sideLabel(locale, item.side)} · ` : ""}${item.status === "uncertain" ? msg(locale, "checkin.unsure") : bodyLevelLabel(locale, item.level ?? msg(locale, "checkin.notRecorded"))}`).join(" / ") : msg(locale, "checkin.tapToRecord"); return <button key={region} className={items.length ? "selected" : ""} onClick={() => openRegion(region)}><span>{regionLabel(locale, region)}</span><small>{detail}</small><ArrowRightIcon /></button>; })}</div>
        {painNotice === "region" && <CheckinPainNotice />}
        <div className="mcy-body-status-actions"><p>{locale === "en-US" ? "Or choose one overall state describing the whole body:" : "Hoặc chọn trạng thái chung mô tả cả cơ thể:"}</p><div><Choice selected={state.bodyStatus === "none_now"} onClick={() => chooseStatus("none_now")}>{msg(locale, "checkin.noDiscomfort")}</Choice><Choice selected={state.bodyStatus === "tired"} onClick={() => chooseStatus("tired")}>{msg(locale, "checkin.tired")}</Choice><Choice selected={state.bodyStatus === "uncomfortable"} onClick={() => chooseStatus("uncomfortable")}>{msg(locale, "checkin.uncomfortable")}</Choice><Choice selected={state.bodyStatus === "skipped"} onClick={() => chooseStatus("skipped")}>{msg(locale, "checkin.skipBody")}</Choice></div></div>
        {statusDescription && <p className="mcy-status-caption">{statusDescription}</p>}
        {painNotice === "status" && <CheckinPainNotice />}
        {canSave && <>
          {state.signedIn && state.pendingCheckinPayload && <p role="status">{locale === "en-US" ? "The previous save is unconfirmed. Retry that exact record first; edits remain in your draft." : "Lần lưu trước chưa được xác nhận. Hãy thử lại đúng bản ghi đó trước; phần sửa được giữ trong nháp."}</p>}
          {restoringAccount ? (state.backendStatus === "error"
            ? <section className="mcy-restore-card failed" role="alert" data-testid="checkin-restore"><span className="mcy-restore-icon" aria-hidden="true"><ExclamationTriangleIcon /></span><div><strong>{msg(locale, "session.restoreFailedTitle")}</strong><p>{msg(locale, "session.restoreFailed")}</p></div><button className="mcy-restore-retry" onClick={() => window.dispatchEvent(new Event(SESSION_RESTORE_RETRY_EVENT))}>{msg(locale, "session.retry")}</button></section>
            : <section className="mcy-restore-card" role="status" data-testid="checkin-restore"><span className="mcy-restore-icon spinning" aria-hidden="true"><ReloadIcon /></span><div><strong>{msg(locale, "session.restoring")}</strong><p>{msg(locale, "session.restoringHint")}</p></div></section>) : <>
          {saving && <p role="status">{locale === "en-US" ? "Saving check-in…" : "Đang lưu check-in…"}</p>}
          {!state.signedIn && <p className="mcy-guest-save-note" data-testid="guest-save-note">{msg(locale, state.guestJournalPersistent ? "checkin.guestSaveNote" : "checkin.guestSaveSessionOnly")}</p>}
          </>}
          {saveError && <div ref={errorRef} className="mcy-form-error" role="alert">{locale === "en-US" ? "Couldn't save check-in: " : "Chưa lưu được check-in: "}{saveError}</div>}
          {saveNotice && <p role="status">{saveNotice}</p>}
        </>}
        <button className="mcy-quiet-link mcy-checkin-skip" onClick={skipBody}>{msg(locale, "checkin.step1.skip")}</button>
        <div className="mcy-inline-note"><InfoCircledIcon />{msg(locale, "checkin.disclaimer")}</div>
      </div>
    </div>
    <RegionEditor region={editing} current={selected} suggestedSide={suggestedSide} onClose={closeRegion} onSave={saveObservation} onDelete={deleteObservation} />
    <BottomSheet open={Boolean(pendingStatus)} onOpenChange={open => { if (!open) setPendingStatus(null); }} title="Đổi lựa chọn vùng cơ thể" description="Các vùng vừa ghi sẽ được xóa khỏi lần check-in này. Bạn có thể chọn lại sau." snap={0.38}><div className="mcy-sheet-actions"><button className="mcy-action" onClick={() => { update({ bodyStatus: pendingStatus, preObservations: [], regions: [] }); setPendingStatus(null); }}>Đổi lựa chọn <ArrowRightIcon /></button><button className="mcy-quiet-link" onClick={() => setPendingStatus(null)}>Giữ các vùng đã ghi</button></div></BottomSheet>
    <BottomSheet open={confirmSkip} onOpenChange={setConfirmSkip} title={locale === "en-US" ? "Skip the body check-in?" : "Bỏ ghi nhận vùng cơ thể?"} description={locale === "en-US" ? "The areas you entered will be cleared from this check-in. You can add them again later." : "Các vùng vừa ghi sẽ được xóa khỏi lần check-in này. Bạn có thể chọn lại sau."} snap={0.38}>
      <div className="mcy-sheet-actions"><button className="mcy-action" onClick={() => { applySkip(); setConfirmSkip(false); }}>{locale === "en-US" ? "Skip and continue" : "Bỏ qua và tiếp tục"} <ArrowRightIcon /></button><button className="mcy-quiet-link" onClick={() => setConfirmSkip(false)}>{locale === "en-US" ? "Keep my entries" : "Giữ các vùng đã ghi"}</button></div>
    </BottomSheet>
    <BottomSheet open={inviteOpen} onOpenChange={open => { if (!open) laterAfterInvite(); }} title={msg(locale, "checkin.inviteTitle")} snap={0.42}>
      <div className="mcy-sheet-actions mcy-chut-invite" data-testid="checkin-invite">
        <button type="button" className="mcy-action" onClick={createAccountAfterSave}>{msg(locale, "checkin.inviteCreate")}</button>
        <button type="button" className="mcy-quiet-link" onClick={laterAfterInvite}>{msg(locale, "checkin.inviteLater")}</button>
        <small>{msg(locale, "checkin.inviteNote")}</small>
      </div>
    </BottomSheet>
  </main></MobileScroll>;
}
