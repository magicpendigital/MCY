import { ArrowRightIcon } from "@radix-ui/react-icons";
import { useFlow, useKeyboard } from "../../mobile";
import { useRoutes } from "../../app/navigation";
import { useRecordReflection } from "./useRecordReflection";

/** D1-3b (Owner 24/12/2026): records the answer like "Ghi nhận phản hồi", then the pain screen takes the place of the
 * reflection, so Back returns to the lesson. A record that fails never keeps someone in pain from the screen; it then
 * opens without a "saved" line. */
export function ReflectionPainLink() {
  const flow = useFlow();
  const routes = useRoutes();
  const keyboard = useKeyboard();
  const record = useRecordReflection();
  const open = () => {
    keyboard.hide();
    try {
      if (record(false)) flow.replace(routes.chutPainAfterReflection);
    } catch {
      flow.replace(routes.chutPain);
    }
  };
  return <button type="button" className="mcy-chut-pain-link mcy-reflection-pain" data-testid="reflection-pain" onClick={open}>Tôi đang đau hoặc khó chịu<ArrowRightIcon aria-hidden="true" /></button>;
}
