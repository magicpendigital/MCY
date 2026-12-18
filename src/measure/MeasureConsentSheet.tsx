import { MotionConfig } from "motion/react";
import { BottomSheet } from "../mobile";
import { msg, type AppLocale } from "../i18n";
import "./measure.css";

/**
 * Board P1 state 1: the consent sheet. REVIEW TEXT (draft measurement-review-0.1, not legally approved; words in
 * src/i18n/measure.ts). Two buttons of equal weight and the same style, 52 px tall; no close cross. Swiping down or tapping
 * outside counts as "Không, cảm ơn" (onDecline). Reduced motion: no slide (MotionConfig follows the system setting).
 */
export function MeasureConsentSheet({ open, locale, onAgree, onDecline, testId = "measure-consent-sheet" }: {
  open: boolean; locale: AppLocale; onAgree: () => void; onDecline: () => void; testId?: string;
}) {
  return <MotionConfig reducedMotion="user">
    <BottomSheet open={open} onOpenChange={next => { if (!next) onDecline(); }} title={msg(locale, "measure.sheet.title")} snap={0.92}>
      <div className="mcy-measure-sheet" data-testid={testId}>
        <p>{msg(locale, "measure.sheet.what")}</p>
        <p>{msg(locale, "measure.sheet.notLead")} <strong>{msg(locale, "measure.sheet.not")}</strong> {msg(locale, "measure.sheet.notRest")}</p>
        <p>{msg(locale, "measure.sheet.off")}</p>
        <div className="mcy-measure-sheet-actions">
          <button type="button" className="mcy-action secondary" data-testid="measure-agree" onClick={onAgree}>{msg(locale, "measure.sheet.agree")}</button>
          <button type="button" className="mcy-action secondary" data-testid="measure-decline" onClick={onDecline}>{msg(locale, "measure.sheet.decline")}</button>
        </div>
      </div>
    </BottomSheet>
  </MotionConfig>;
}
