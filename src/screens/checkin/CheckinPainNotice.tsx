import { ArrowRightIcon } from "@radix-ui/react-icons";
import { msg } from "../../i18n";
import { useFlow, useKeyboard } from "../../mobile";
import { useDemo } from "../../app/state";
import { useRoutes } from "../../app/navigation";

// PL-01: a notice, not a gate. It reuses the approved stop sentence and the existing "Tôi đang đau hoặc khó chịu" button
// (the stop screen), adds no copy, writes nothing and never changes the main button.
export function CheckinPainNotice() {
  const flow = useFlow();
  const routes = useRoutes();
  const keyboard = useKeyboard();
  const { state } = useDemo();
  return <section className="mcy-stop-card mcy-checkin-pain-notice" role="status" data-testid="checkin-pain-notice">
    <p className="mcy-checkin-pain-sentence">{msg(state.locale, "chut.stop.sentence")}</p>
    <button type="button" className="mcy-chut-secondary" onClick={() => { keyboard.hide(); flow.push(routes.chutPain); }}>Tôi đang đau hoặc khó chịu<ArrowRightIcon aria-hidden="true" /></button>
  </section>;
}
