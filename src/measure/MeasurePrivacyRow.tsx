import { useEffect, useRef, useState } from "react";
import { useDemo } from "../app/state";
import { formatMessage, msg, type AppLocale, type MessageKey } from "../i18n";
import { MeasureConsentSheet } from "./MeasureConsentSheet";
import { measureClient, useMeasure } from "./measure";
import type { MeasureView } from "./measureClient";
import "./measure.css";

const shortDate = (day: string) => {
  const [, month, date] = day.split("-").map(Number);
  return month && date ? `${date}/${month}` : day;
};

function lastSent(locale: AppLocale, view: MeasureView): string {
  if (!view.lastSentDay) return msg(locale, "measure.on.lastSentNever");
  if (view.lastSentDay === view.today) return msg(locale, "measure.on.lastSentToday");
  return formatMessage(locale, "measure.on.lastSentOn", { date: shortDate(view.lastSentDay) });
}

const SENT: MessageKey[] = ["measure.sent.open", "measure.sent.lesson", "measure.sent.programme", "measure.sent.checkin", "measure.sent.share", "measure.sent.platform"];

/**
 * Board P1 states 2–10 in Cá nhân › Quyền riêng tư: one switch for anonymous measurement, what is and is not sent, turning off
 * with deletion, and the waiting / busy / paused / not-collecting notes. Rule R0: the whole block is hidden until collection is
 * opened. "Off" means: stop at once, empty the local queue, ask the server to delete everything sent under this device's random
 * id, then destroy the id (kept only while the delete waits for the network). Nothing else in the app changes.
 */
export function MeasurePrivacyRow() {
  const { state } = useDemo();
  const locale = state.locale;
  const view = useMeasure();
  const [sheet, setSheet] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const confirmTitle = useRef<HTMLHeadingElement | null>(null);
  const wasConfirm = useRef(false);

  useEffect(() => {
    if (confirm) confirmTitle.current?.focus();
    else if (wasConfirm.current) trigger.current?.focus();
    wasConfirm.current = confirm;
  }, [confirm]);

  if (!view.offered) return null;
  const { status, busy } = view;
  const on = status === "on" || status === "serverOff";
  const paused = status === "paused";
  const waiting = status === "forgetPending" || status === "forgetBusy";
  const detail = msg(locale, waiting ? (status === "forgetBusy" ? "measure.switch.detailBusy" : "measure.switch.detailPending")
    : paused ? "measure.switch.detailPaused" : on ? "measure.switch.detailOn" : "measure.switch.detailOff");
  const label = msg(locale, paused ? "measure.switch.paused" : on ? "measure.switch.on" : "measure.switch.off");
  const aria = msg(locale, paused ? "measure.switch.ariaPaused" : on ? "measure.switch.ariaOn" : "measure.switch.ariaOff");

  const askToTurnOff = (button: HTMLButtonElement) => { trigger.current = button; setConfirm(true); };
  const onSwitch = (button: HTMLButtonElement) => {
    if (waiting || busy) return;
    if (on) askToTurnOff(button);
    else setSheet(true);
  };
  const turnOff = () => { setConfirm(false); void measureClient().optOut(); };

  return <section className="mcy-measure" aria-labelledby="mcy-measure-label" data-testid="measure-privacy">
    <p className="mcy-measure-label" id="mcy-measure-label">{msg(locale, "measure.section")}</p>
    <div className="mcy-measure-card">
      <button type="button" role="switch" aria-checked={on} aria-label={aria} disabled={waiting || busy}
        className={on ? "mcy-measure-switch on" : paused ? "mcy-measure-switch paused" : "mcy-measure-switch"}
        data-testid="measure-switch" onClick={event => onSwitch(event.currentTarget)}>
        <span className="mcy-measure-switch-text"><strong>{msg(locale, "measure.switch.title")}</strong><small>{detail}</small></span>
        <span className="mcy-measure-switch-state" aria-hidden="true"><em>{label}</em><span className="mcy-measure-track"><i /></span></span>
      </button>

      {status === "forgotten" && <p className="mcy-measure-note done" role="status" data-testid="measure-forgotten"><span aria-hidden="true">✓</span> {msg(locale, "measure.forgotten")}</p>}

      {(status === "off" || status === "forgotten") && <>
        {/* "Nothing has been sent" is true only when the learner never agreed; after turning off, a different true sentence. */}
        <p className="mcy-measure-text" data-testid="measure-off-body">{msg(locale, view.consent === "unasked" || view.consent === "declined" ? "measure.off.body" : "measure.off.bodyAfter")}</p>
        <button type="button" className="mcy-measure-link" data-testid="measure-read" onClick={() => setSheet(true)}>{msg(locale, "measure.readFull")}</button>
      </>}

      {on && <>
        {status === "serverOff"
          ? <p className="mcy-measure-note" role="status">{msg(locale, "measure.serverOff")}</p>
          : <p className="mcy-measure-text" data-testid="measure-on-meta">{formatMessage(locale, "measure.on.agreed", { version: view.consentVersion ?? "" })} {lastSent(locale, view)}</p>}
        <p className="mcy-measure-label small">{msg(locale, "measure.sent.label")}</p>
        <ul className="mcy-measure-list">{SENT.map(key => <li key={key}>{msg(locale, key)}</li>)}</ul>
        <p className="mcy-measure-text"><strong>{msg(locale, "measure.notSent.lead")}</strong> {msg(locale, "measure.notSent.rest")}</p>
        <button type="button" className="mcy-action secondary mcy-measure-button" data-testid="measure-delete" disabled={busy}
          onClick={event => askToTurnOff(event.currentTarget)}>{msg(locale, "measure.delete")}</button>
      </>}

      {paused && <>
        <p className="mcy-measure-note" role="status" data-testid="measure-paused">{msg(locale, "measure.paused.status")}</p>
        <button type="button" className="mcy-action secondary mcy-measure-button" onClick={() => setSheet(true)}>{msg(locale, "measure.paused.view")}</button>
        <button type="button" className="mcy-action secondary mcy-measure-button" disabled={busy}
          onClick={event => askToTurnOff(event.currentTarget)}>{msg(locale, "measure.paused.stop")}</button>
      </>}

      {status === "forgetPending" && <>
        <p className="mcy-measure-note" role="status" data-testid="measure-offline">{msg(locale, "measure.offline.status")}</p>
        <p className="mcy-measure-text">{msg(locale, "measure.offline.body")}</p>
        <button type="button" className="mcy-action secondary mcy-measure-button" disabled={busy} data-testid="measure-retry"
          onClick={() => { void measureClient().retryForget(); }}>{msg(locale, busy ? "measure.working" : "measure.offline.retry")}</button>
      </>}

      {status === "forgetBusy" && <>
        <p className="mcy-measure-note alert" role="alert" data-testid="measure-busy">{msg(locale, "measure.busy.status")}</p>
        <p className="mcy-measure-text">{msg(locale, "measure.busy.body")}</p>
        <button type="button" className="mcy-action secondary mcy-measure-button" disabled={busy} data-testid="measure-retry"
          onClick={() => { void measureClient().retryForget(); }}>{msg(locale, busy ? "measure.working" : "measure.busy.retry")}</button>
      </>}

      {confirm && <div className="mcy-measure-confirm" role="alertdialog" aria-modal="false" aria-labelledby="mcy-measure-confirm-title"
        aria-describedby="mcy-measure-confirm-body" data-testid="measure-confirm">
        <h3 id="mcy-measure-confirm-title" tabIndex={-1} ref={confirmTitle}>{msg(locale, "measure.confirm.title")}</h3>
        <p id="mcy-measure-confirm-body">{msg(locale, "measure.confirm.body")}</p>
        <p className="small">{msg(locale, "measure.confirm.small")}</p>
        <button type="button" className="mcy-action mcy-measure-button" data-testid="measure-confirm-yes" onClick={turnOff}>{msg(locale, "measure.confirm.yes")}</button>
        <button type="button" className="mcy-action secondary mcy-measure-button" data-testid="measure-confirm-keep" onClick={() => setConfirm(false)}>{msg(locale, "measure.confirm.keep")}</button>
      </div>}
    </div>

    <MeasureConsentSheet open={sheet} locale={locale} testId="measure-privacy-sheet"
      onAgree={() => { setSheet(false); void measureClient().grant(); }}
      onDecline={() => { setSheet(false); measureClient().decline(); }} />
  </section>;
}
