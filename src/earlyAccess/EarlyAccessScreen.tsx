// Early access enrolment, learner screen (board E0b, Owner decisions of 8/12 in plans/active/2026-12-06-early-access-and-feedback.md).
// Lazy chunk opened from Cá nhân or the Hôm nay card. One status read when it opens, one write per tap, no polling (E0e).
// Tapping "Tham gia" / "Vào hàng chờ" is the consent: the terms version and a link to its full text sit above the button.
// Withdrawing never touches the separate AI consent.
import { useEffect, useRef, useState } from "react";
import { BottomSheet, MobileScroll, useFlow } from "../mobile";
import { useDemo } from "../app/state";
import { useRoutes, finishAtAuthDestination } from "../app/navigation";
import { msg, type MessageKey } from "../i18n";
import { authRedirectUrl, getSupabaseClient } from "../backend/supabase";
import { emailLinkErrorMessage } from "../backend/authRouting";
import {
  EARLY_ACCESS_MESSAGES_VI_DRAFT, newEarlyAccessJoin, type EarlyAccessJoinRequest, type EarlyAccessProgramView, type EarlyAccessStatus,
} from "../backend/earlyAccessClient";
import type { EarlyAccessError } from "../../supabase/functions/_shared/earlyAccessContract";
import {
  applyContact, applyJoin, applyLeave, dayMonth, fillText, sameJoin, visiblePrograms, type ProgramPhase,
} from "./programView";
import { boundEarlyAccessClient, loadEarlyAccessStatus, setEarlyAccessStatus, useEarlyAccessStatus, useOnline } from "./earlyAccessApi";
import { termsFor } from "./terms";
import { SwitchRow } from "./Switch";

type Notice = { tone: "alert" | "grey"; text: string; reload?: boolean };

export default function EarlyAccessScreen({ userId }: { userId: string | null }) {
  const { state, update } = useDemo();
  const flow = useFlow();
  const routes = useRoutes();
  const t = (key: MessageKey, values?: Record<string, string | number>) => fillText(msg(state.locale, key), values);
  const online = useOnline();
  const snapshot = useEarlyAccessStatus(userId, false);
  const opened = useRef(false);
  useEffect(() => {
    if (!userId || opened.current || !online) return;
    opened.current = true;
    void loadEarlyAccessStatus(userId, true);
  }, [userId, online]);

  const signIn = (mode: "login" | "create") => {
    update({ authMode: mode, authReturnTo: "earlyAccess" });
    flow.push(routes.authEmail);
  };

  if (!userId) {
    return <Page t={t}>
      <div className="mcy-ea-status grey" role="status">{t("ea.guest.status")}</div>
      <button type="button" className="mcy-action" onClick={() => signIn("login")}>{t("ea.guest.signIn")}</button>
      <button type="button" className="mcy-quiet-link" onClick={() => signIn("create")}>{t("ea.guest.create")}</button>
    </Page>;
  }

  const status = snapshot?.status ?? null;
  if (!status) {
    if (!online) return <Page t={t}><div className="mcy-ea-status grey" role="status">{t("ea.offline")}</div></Page>;
    if (snapshot?.phase === "error") {
      return <Page t={t}>
        <div className="mcy-ea-status bad" role="alert">{t("ea.loadFailed")}</div>
        <button type="button" className="mcy-action secondary" onClick={() => void loadEarlyAccessStatus(userId, true)}>{t("ea.retry")}</button>
      </Page>;
    }
    return <Page t={t}><div className="mcy-ea-skeleton" aria-busy="true" role="status"><span>{t("ea.loading")}</span><i /><i /><i /></div></Page>;
  }
  return <ProgramsView key={userId} userId={userId} status={status} reloading={snapshot?.phase === "loading"}
    loadError={snapshot?.phase === "error"} online={online} t={t} email={state.accountEmail}
    onHome={() => finishAtAuthDestination(flow, routes, "home")} />;
}

type T = (key: MessageKey, values?: Record<string, string | number>) => string;

function Page({ t, children }: { t: T; children: React.ReactNode }) {
  return <MobileScroll className="mcy-scroll"><main className="mcy-page mcy-ea-page">
    <div className="mcy-eyebrow">{t("ea.eyebrow")}</div>
    <p className="mcy-ea-intro">{t("ea.intro")}</p>
    {children}
  </main></MobileScroll>;
}

function errorText(error: EarlyAccessError): string {
  return EARLY_ACCESS_MESSAGES_VI_DRAFT[error] ?? EARLY_ACCESS_MESSAGES_VI_DRAFT.unavailable ?? "";
}

/** No answer, a timeout or a server failure after a write: the write may or may not have happened. */
const uncertainAfterWrite = (httpStatus: number) => httpStatus === 0 || httpStatus === 408 || httpStatus >= 500;

function ProgramsView({ userId, status, reloading, loadError, online, t, email, onHome }: {
  userId: string; status: EarlyAccessStatus; reloading: boolean; loadError: boolean; online: boolean; t: T; email: string; onHome: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pendingJoin, setPendingJoin] = useState<EarlyAccessJoinRequest | null>(null);
  const [contactDraft, setContactDraft] = useState<Record<string, boolean>>({});
  const [rejoining, setRejoining] = useState<Record<string, boolean>>({});
  const [withdrawFor, setWithdrawFor] = useState<EarlyAccessProgramView | null>(null);
  const [termsVersion, setTermsVersion] = useState<string | null>(null);
  const [resend, setResend] = useState<{ busy: boolean; text: string; error: boolean } | null>(null);
  // A join kept for a retry belongs to one unclear answer. Once a status read succeeds (or a write changes the status) the
  // learner sees the server's state, so the kept request is dropped: a later "Đăng ký lại" or "Tham gia" is a new request
  // instead of a repeat that the server would answer with the old result. A failed read keeps the same status object.
  useEffect(() => { setPendingJoin(null); }, [status]);
  const reload = () => { setNotice(null); void loadEarlyAccessStatus(userId, true); };
  const locked = busy !== null || reloading || !online;

  const run = async (label: string, work: (client: NonNullable<Awaited<ReturnType<typeof boundEarlyAccessClient>>>) => Promise<void>) => {
    if (busy) return;
    setBusy(label);
    setNotice(null);
    try {
      const client = await boundEarlyAccessClient(userId);
      if (!client) { setNotice({ tone: "alert", text: errorText("authentication_required") }); return; }
      await work(client);
    } finally {
      setBusy(null);
    }
  };

  const join = (program: EarlyAccessProgramView) => run(`join:${program.id}`, async client => {
    const allowContact = contactDraft[program.id] === true;
    // A retry after an unclear answer sends the same request id, so the server answers it unchanged instead of joining twice.
    const request = sameJoin(pendingJoin, program.id, program.consentTextVersion, allowContact) && pendingJoin
      ? pendingJoin : newEarlyAccessJoin(program.id, program.consentTextVersion, allowContact);
    setPendingJoin(request);
    const answer = await client.join(request);
    if (!answer.ok) {
      if (uncertainAfterWrite(answer.status)) { setNotice({ tone: "alert", text: t("ea.uncertain"), reload: true }); return; }
      setPendingJoin(null);
      if (answer.error === "email_not_confirmed") { setEarlyAccessStatus(userId, { ...status, emailConfirmed: false }); return; }
      setNotice({ tone: "alert", text: errorText(answer.error), reload: answer.status === 409 || answer.status === 404 });
      return;
    }
    setPendingJoin(null);
    setRejoining(current => ({ ...current, [program.id]: false }));
    const next = applyJoin(status, request, answer.value);
    if (next) setEarlyAccessStatus(userId, next);
    else void loadEarlyAccessStatus(userId, true);
  });

  const leave = (program: EarlyAccessProgramView, kind: "withdraw" | "leave_waitlist") => run(`leave:${program.id}`, async client => {
    const answer = kind === "withdraw" ? await client.withdraw(program.id) : await client.leaveWaitlist(program.id);
    if (!answer.ok) {
      if (uncertainAfterWrite(answer.status)) { setNotice({ tone: "alert", text: t("ea.uncertainLeave"), reload: true }); return; }
      setNotice({ tone: "alert", text: errorText(answer.error), reload: answer.status === 409 || answer.status === 404 });
      return;
    }
    const next = applyLeave(status, program.id, answer.value, new Date().toISOString());
    if (next) setEarlyAccessStatus(userId, next);
    else void loadEarlyAccessStatus(userId, true);
  });

  const setContact = (program: EarlyAccessProgramView, allow: boolean) => run(`contact:${program.id}`, async client => {
    const answer = await client.setContact(program.id, allow);
    if (!answer.ok) {
      setNotice({ tone: "alert", text: uncertainAfterWrite(answer.status) ? t("ea.loadFailed") : errorText(answer.error), reload: true });
      return;
    }
    setEarlyAccessStatus(userId, applyContact(status, answer.value));
  });

  const resendEmail = async () => {
    if (!email || resend?.busy) return;
    setResend({ busy: true, text: "", error: false });
    try {
      const client = await getSupabaseClient();
      if (!client) throw new Error("backend_unavailable");
      const { error } = await client.auth.resend({ type: "signup", email, options: { emailRedirectTo: authRedirectUrl() } });
      // A 429 shows the existing safe copy and is never retried on its own.
      setResend(error ? { busy: false, text: emailLinkErrorMessage(error), error: true } : { busy: false, text: t("ea.unconfirmed.sent"), error: false });
    } catch (cause) {
      setResend({ busy: false, text: emailLinkErrorMessage(cause), error: true });
    }
  };

  const entries = visiblePrograms(status);
  return <MobileScroll className="mcy-scroll"><main className="mcy-page mcy-ea-page" aria-busy={reloading || busy !== null}>
    {!online && <div className="mcy-ea-status grey" role="status">{t("ea.offline")}</div>}
    {loadError && online && <div className="mcy-ea-status bad" role="alert">{t("ea.loadFailed")} <button type="button" className="mcy-ea-inline-link" onClick={reload}>{t("ea.retry")}</button></div>}
    {notice && <div className={`mcy-ea-status ${notice.tone === "alert" ? "bad" : "grey"}`} role="alert" data-testid="ea-notice">
      <span>{notice.text}</span>
      {notice.reload && <button type="button" className="mcy-action secondary" disabled={reloading || !online} onClick={reload}>{t("ea.reload")}</button>}
    </div>}
    {entries.length === 0 && <><div className="mcy-eyebrow">{t("ea.eyebrow")}</div><div className="mcy-ea-status grey" role="status">{t("ea.empty")}</div></>}
    {entries.map(({ program, phase }, index) => <ProgramCard key={program.id} program={program} phase={phase} t={t} locked={locked}
      emailConfirmed={status.emailConfirmed} busy={busy} rejoining={rejoining[program.id] === true}
      contact={contactDraft[program.id] === true} onContactDraft={value => setContactDraft(current => ({ ...current, [program.id]: value }))}
      onJoin={() => void join(program)} onRejoin={() => setRejoining(current => ({ ...current, [program.id]: true }))}
      onWithdraw={() => setWithdrawFor(program)} onLeaveWaitlist={() => void leave(program, "leave_waitlist")}
      onSetContact={allow => void setContact(program, allow)} onTerms={() => setTermsVersion(program.consentTextVersion)} onHome={onHome}
      unconfirmed={index > 0 ? null : <div className="mcy-ea-unconfirmed">
        <div className="mcy-ea-status warm" role="status"><strong>{t("ea.unconfirmed.title")}</strong> {t("ea.unconfirmed.body")}</div>
        {email && <button type="button" className="mcy-action secondary" disabled={resend?.busy || !online} onClick={() => void resendEmail()}>{t("ea.unconfirmed.resend")}</button>}
        {resend?.text && <div className={`mcy-ea-status ${resend.error ? "bad" : "ok"}`} role={resend.error ? "alert" : "status"}>{resend.text}</div>}
        <button type="button" className="mcy-quiet-link" disabled={reloading || !online} onClick={reload}>{t("ea.unconfirmed.reload")}</button>
      </div>} />)}
    <BottomSheet open={withdrawFor !== null} onOpenChange={open => { if (!open) setWithdrawFor(null); }} title={t("ea.sheet.title")} description={t("ea.sheet.body")} snap={0.48}>
      <div className="mcy-sheet-actions mcy-ea-sheet" data-testid="ea-withdraw-sheet">
        <p className="mcy-ea-small">{t("ea.sheet.note")}</p>
        {/* Board E0b screen 5: "Rút lui" (not the main colour) first, then "Ở lại" as the main button. */}
        <button type="button" className="mcy-action secondary mcy-ea-danger" disabled={locked} onClick={() => {
          const program = withdrawFor;
          setWithdrawFor(null);
          if (program) void leave(program, "withdraw");
        }}>{t("ea.withdraw")}</button>
        <button type="button" className="mcy-action" onClick={() => setWithdrawFor(null)}>{t("ea.sheet.stay")}</button>
      </div>
    </BottomSheet>
    <BottomSheet open={termsVersion !== null} onOpenChange={open => { if (!open) setTermsVersion(null); }} title={t("ea.terms.title", { version: termsVersion ?? "" })} snap={0.88}>
      <ol className="mcy-ea-terms" data-testid="ea-terms">
        {(termsFor(termsVersion ?? "") ?? []).map(section => <li key={section.heading}><strong>{section.heading}</strong> {section.body}</li>)}
      </ol>
      <button type="button" className="mcy-action secondary" onClick={() => setTermsVersion(null)}>{t("ea.terms.close")}</button>
    </BottomSheet>
  </main></MobileScroll>;
}

const EYEBROW: Record<ProgramPhase, MessageKey> = {
  active: "ea.active.eyebrow", waitlist: "ea.wait.eyebrow", open_seats: "ea.eyebrow", open_full: "ea.eyebrow", withdrawn: "ea.eyebrow",
  removed: "ea.eyebrow", blocked: "ea.eyebrow", closed: "ea.closed.eyebrow", closed_member: "ea.closed.eyebrow",
};

function ProgramCard({ program, phase, t, locked, emailConfirmed, busy, rejoining, contact, onContactDraft, onJoin, onRejoin, onWithdraw,
  onLeaveWaitlist, onSetContact, onTerms, onHome, unconfirmed }: {
  program: EarlyAccessProgramView; phase: ProgramPhase; t: T; locked: boolean; emailConfirmed: boolean; busy: string | null; rejoining: boolean;
  contact: boolean; onContactDraft: (value: boolean) => void; onJoin: () => void; onRejoin: () => void; onWithdraw: () => void;
  onLeaveWaitlist: () => void; onSetContact: (allow: boolean) => void; onTerms: () => void; onHome: () => void; unconfirmed: React.ReactNode;
}) {
  const member = program.membership;
  const headingId = `ea-title-${program.id}`;
  const open = phase === "open_seats" || phase === "open_full" || ((phase === "withdrawn" || phase === "removed") && rejoining);
  const full = program.seatsLeft === 0;
  const facts: { text: string; full?: boolean }[] = [];
  if (phase === "active") {
    facts.push({ text: t("ea.fact.joinedFrom", { date: dayMonth(member?.admittedAt ?? member?.joinedAt ?? null) }) }, { text: t("ea.fact.endsOn", { date: dayMonth(program.closesAt) }) });
  } else if (phase === "closed" || phase === "closed_member") {
    facts.push({ text: t("ea.fact.closedOn", { date: dayMonth(program.closesAt) }) });
  } else {
    facts.push(full ? { text: t("ea.fact.full", { capacity: program.capacity }), full: true } : { text: t("ea.fact.seats", { left: program.seatsLeft, capacity: program.capacity }) },
      { text: t("ea.fact.openUntil", { date: dayMonth(program.closesAt) }) });
  }
  const terms = termsFor(program.consentTextVersion);
  const joining = busy === `join:${program.id}`;
  return <section className="mcy-ea-card" aria-labelledby={headingId} data-testid="ea-program" data-phase={phase}>
    <div className="mcy-eyebrow">{t(EYEBROW[phase])}</div>
    <h2 id={headingId}>{program.title}</h2>
    {(open || phase === "blocked") && <p className="mcy-ea-intro">{t("ea.intro")}</p>}
    <ul className="mcy-ea-facts">{facts.map(fact => <li key={fact.text} className={fact.full ? "full" : undefined}>{fact.text}</li>)}</ul>

    {!emailConfirmed && phase !== "closed" && phase !== "closed_member" ? unconfirmed : <>
      {phase === "active" && <>
        <div className="mcy-ea-status ok" role="status"><strong>{t("ea.active.title", { title: program.title })}</strong> {t("ea.active.body")}</div>
        <p className="mcy-ea-small">{t("ea.consent.done", { version: member?.consentVersion ?? "", date: dayMonth(member?.joinedAt ?? null) })}</p>
        <SwitchRow title={t("ea.contact.title")} detail={t("ea.contact.detail")} checked={member?.allowContact === true} disabled={locked} onChange={onSetContact} testId="ea-contact" />
        <button type="button" className="mcy-action secondary" onClick={onHome}>{t("ea.toHome")}</button>
        <button type="button" className="mcy-quiet-link" disabled={locked} onClick={onWithdraw}>{t("ea.withdraw")}</button>
      </>}
      {phase === "waitlist" && <>
        <div className="mcy-ea-status wait" role="status"><strong>{t("ea.wait.title", { position: member?.waitlistPosition ?? "" })}</strong> {t("ea.wait.body")}</div>
        <p className="mcy-ea-small">{t("ea.consent.done", { version: member?.consentVersion ?? "", date: dayMonth(member?.joinedAt ?? null) })}</p>
        <SwitchRow title={t("ea.contact.title")} detail={t("ea.contact.detail")} checked={member?.allowContact === true} disabled={locked} onChange={onSetContact} testId="ea-contact" />
        <button type="button" className="mcy-quiet-link" disabled={locked} onClick={onLeaveWaitlist}>{t("ea.wait.leave")}</button>
      </>}
      {(phase === "withdrawn" || phase === "removed") && !rejoining && <>
        <div className="mcy-ea-status grey" role="status">
          {phase === "removed" ? <strong>{t("ea.removed.title")}</strong>
            : member?.admittedAt ? <><strong>{t("ea.withdrawn.title", { date: dayMonth(member.endedAt) })}</strong> {t("ea.withdrawn.body")}</>
            : <strong>{t("ea.leftWait.title", { date: dayMonth(member?.endedAt ?? null) })}</strong>}
        </div>
        {program.blocked
          ? <p className="mcy-ea-small" data-testid="ea-blocked">{t("ea.blocked")}</p>
          : <button type="button" className="mcy-action secondary" disabled={locked} onClick={onRejoin}>{t("ea.rejoin")}</button>}
      </>}
      {phase === "blocked" && <div className="mcy-ea-status grey" role="status" data-testid="ea-blocked">{t("ea.blocked")}</div>}
      {phase === "closed" && <div className="mcy-ea-status grey" role="status">{t("ea.closed.body")}</div>}
      {phase === "closed_member" && <div className="mcy-ea-status grey" role="status">{t("ea.closed.member")}</div>}
      {open && !program.blocked && <>
        {full
          ? <p className="mcy-ea-body">{t("ea.full.body")}</p>
          : <ul className="mcy-ea-bullets"><li>{t("ea.bullet.consent")}</li><li>{t("ea.bullet.queue")}</li><li>{t("ea.bullet.change")}</li></ul>}
        {terms
          ? <p className="mcy-ea-consent">{t(full ? "ea.consent.wait" : "ea.consent.join", { version: program.consentTextVersion })} <button type="button" className="mcy-ea-inline-link" onClick={onTerms}>{t("ea.consent.read")}</button></p>
          : <div className="mcy-ea-status grey" role="status">{t("ea.consent.unknown", { version: program.consentTextVersion })}</div>}
        <SwitchRow title={t("ea.contact.title")} detail={t("ea.contact.detail")} checked={contact} disabled={locked} onChange={onContactDraft} testId="ea-contact" />
        <button type="button" className="mcy-action mcy-ea-primary" disabled={locked || !terms} aria-busy={joining} onClick={onJoin}>
          {t(full ? "ea.joinWait" : "ea.join")}
        </button>
      </>}
    </>}
  </section>;
}
