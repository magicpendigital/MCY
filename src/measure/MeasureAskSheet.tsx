import { useEffect, useState } from "react";
import { useDemo } from "../app/state";
import { MeasureConsentSheet } from "./MeasureConsentSheet";
import { measureClient, useMeasure } from "./measure";

/**
 * Board P1 / P1c decisions 1–2: the question is asked once, after the first session, when the learner is back on Hôm nay. The
 * caller passes ready=false during a lesson, on the pain path, while another Hôm nay prompt is open, or when the app was opened
 * from a reminder. Hidden entirely until collection is opened (R0). Any answer, including a swipe down, is final; afterwards
 * the switch in Cá nhân › Quyền riêng tư is the only way in.
 */
export function MeasureAskSheet({ ready }: { ready: boolean }) {
  const { state } = useDemo();
  const view = useMeasure();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!ready || open || !view.offered || view.consent !== "unasked") return;
    if (!measureClient().canAsk()) return;
    const timer = setTimeout(() => setOpen(true), 600);
    return () => clearTimeout(timer);
  }, [ready, open, view.offered, view.consent]);
  if (!view.offered) return null;
  return <MeasureConsentSheet open={open} locale={state.locale}
    onAgree={() => { setOpen(false); void measureClient().grant(); }}
    onDecline={() => { setOpen(false); measureClient().decline(); }} />;
}
