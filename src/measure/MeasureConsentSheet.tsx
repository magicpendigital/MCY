import { MotionConfig } from "motion/react";
import { BottomSheet } from "../mobile";
import { msg, type AppLocale } from "../i18n";
import { MEASURE_SHEET_ITEMS } from "../i18n/measure";
import { PRIVACY_POLICY_WEB_URL } from "../screens/account/accountData";
import "./measure.css";

/**
 * Board P1 state 1: the consent sheet. REVIEW TEXT (measurement-review-0.2 = Phương án A, Owner 20/12 chat; not legally
 * approved; words in src/i18n/measure.ts, rendered verbatim). The five counts are a real list (<ul>/<li>) so screen readers
 * announce them as one. The sheet body scrolls (BottomSheet .sheet-content). Two buttons of equal weight and the same style,
 * 52 px tall; no close cross. Swiping down or tapping outside counts as "Để sau" (onDecline). Reduced motion: no slide.
 */
export function MeasureConsentSheet({ open, locale, onAgree, onDecline, testId = "measure-consent-sheet" }: {
  open: boolean; locale: AppLocale; onAgree: () => void; onDecline: () => void; testId?: string;
}) {
  return <MotionConfig reducedMotion="user">
    <BottomSheet open={open} onOpenChange={next => { if (!next) onDecline(); }} title={msg(locale, "measure.sheet.title")} snap={0.92}>
      <div className="mcy-measure-sheet" data-testid={testId}>
        <p data-copy="measure.sheet.intro">{msg(locale, "measure.sheet.intro")}</p>
        <ul className="mcy-measure-sheet-list" data-testid="measure-sheet-items">
          {MEASURE_SHEET_ITEMS.map(key => <li key={key} data-copy={key}>{msg(locale, key)}</li>)}
        </ul>
        <p><strong data-copy="measure.sheet.notLead">{msg(locale, "measure.sheet.notLead")}</strong> <span data-copy="measure.sheet.notRest">{msg(locale, "measure.sheet.notRest")}</span></p>
        <p data-copy="measure.sheet.code">{msg(locale, "measure.sheet.code")}</p>
        <p><span data-copy="measure.sheet.offLead">{msg(locale, "measure.sheet.offLead")}</span> <strong data-copy="measure.sheet.offPath">{msg(locale, "measure.sheet.offPath")}</strong><span data-copy="measure.sheet.offRest">{msg(locale, "measure.sheet.offRest")}</span></p>
        <div className="mcy-measure-sheet-actions">
          <button type="button" className="mcy-action secondary" data-testid="measure-agree" data-copy="measure.sheet.agree" onClick={onAgree}>{msg(locale, "measure.sheet.agree")}</button>
          <button type="button" className="mcy-action secondary" data-testid="measure-decline" data-copy="measure.sheet.decline" onClick={onDecline}>{msg(locale, "measure.sheet.decline")}</button>
        </div>
        <p className="mcy-measure-sheet-more"><span data-copy="measure.sheet.moreLead">{msg(locale, "measure.sheet.moreLead")}</span> <a className="mcy-measure-link" data-testid="measure-policy-link" data-copy="measure.sheet.moreLink" href={PRIVACY_POLICY_WEB_URL} target="_blank" rel="noopener noreferrer">{msg(locale, "measure.sheet.moreLink")}</a></p>
      </div>
    </BottomSheet>
  </MotionConfig>;
}
