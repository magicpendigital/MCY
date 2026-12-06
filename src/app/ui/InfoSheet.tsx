import { useState, type ReactNode } from "react";
import { BottomSheet, useKeyboard } from "../../mobile";
import { msg, type AppLocale } from "../../i18n";

type InfoButtonProps = {
  /** Accessible name of the "i" button, e.g. "Vì sao là bài này". */
  label: string;
  /** Title of the sheet it opens. */
  title: string;
  locale: AppLocale;
  children: ReactNode;
  className?: string;
  testId?: string;
};

/** U2 (boards AI11 / AI13): the shared "i" button. Explanations, policy and source labels live here so the main content
 * stays first. It opens the runtime BottomSheet (keyboard hidden first, Runtime Contract); the sheet ends with "Đóng". */
export function InfoButton({ label, title, locale, children, className, testId }: InfoButtonProps) {
  const keyboard = useKeyboard();
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className={`mcy-info-button${className ? ` ${className}` : ""}`} aria-label={label} aria-haspopup="dialog" aria-expanded={open} data-testid={testId}
      onClick={() => { keyboard.hide(); setOpen(true); }}>
      <span aria-hidden="true">i</span>
    </button>
    <BottomSheet open={open} onOpenChange={setOpen} title={title} snap={0.6}>
      <div className="mcy-info-sheet" data-testid={testId ? `${testId}-sheet` : undefined}>
        {children}
        <button type="button" className="mcy-info-close" onClick={() => setOpen(false)}>{msg(locale, "info.close")}</button>
      </div>
    </BottomSheet>
  </>;
}
