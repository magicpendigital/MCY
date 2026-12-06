import { useState } from "react";
import { useDemo } from "../../app/state";
import { InfoButton } from "../../app/ui/InfoSheet";
import { formatMessage, msg } from "../../i18n";
import { ChutTextConsentSheet, ChutTextInfoCard, useChutTextMode } from "./ChutTextBox";
import { useChutTextConsent } from "./useChutTextConsent";

const shortDate = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.getDate()}/${d.getMonth() + 1}`;
};

/**
 * Slice U3 (board AI7 screen 6): one switch in Cá nhân › Quyền riêng tư for the separate ai_free_text consent, editable like
 * the other optional purposes. Turning it on shows the consent sheet (so the 16+ line is always read before agreeing);
 * turning it off records the withdrawal at once. Shown only when the server offers the box for this account.
 */
export function ChutTextPrivacyRow() {
  const { state } = useDemo();
  const locale = state.locale;
  const mode = useChutTextMode();
  const { pending, save } = useChutTextConsent();
  const [sheet, setSheet] = useState(false);
  const consent = state.chutText?.consent;
  if (mode === "absent" || !consent) return null;
  const on = consent.state === "granted";
  const detail = on ? formatMessage(locale, "chut.privacy.granted", { date: shortDate(consent.at) }) : msg(locale, "chut.privacy.off");
  const notice = state.chutTextNotice === "withdrawn" && !on ? msg(locale, "chut.privacy.withdrawn") : state.chutTextNotice === "error" ? msg(locale, "chut.consent.error") : "";
  return <div className="mcy-chut-text-privacy" data-testid="chut-text-privacy">
    <div className="mcy-chut-text-privacy-row">
      <div className="mcy-account-panel mcy-toggle-row">
        <span><strong>{msg(locale, "chut.privacy.title")}</strong><small>{detail}</small></span>
        <button disabled={pending} aria-pressed={on} className={on ? "on" : ""} onClick={() => { if (on) void save(false); else setSheet(true); }}><i>{on ? "✓" : ""}</i><span>{on ? "Bật" : "Tắt"}</span></button>
      </div>
      <InfoButton label={msg(locale, "chut.privacy.info")} title={msg(locale, "chut.consent.info")} locale={locale} testId="chut-text-privacy-about"><ChutTextInfoCard locale={locale} /></InfoButton>
    </div>
    <p className="mcy-chut-text-privacy-note" role="status" data-testid="chut-text-privacy-result">{notice}</p>
    <ChutTextConsentSheet open={sheet} stale={consent.state === "stale"} onOpenChange={setSheet} onAnswered={() => undefined} />
  </div>;
}
