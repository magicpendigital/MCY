import { msg } from "../../i18n";
import { useFlow, useKeyboard } from "../../mobile";
import { useDemo } from "../../app/state";
import { Action } from "../../app/ui/controls";
import { useRoutes } from "../../app/navigation";
import { useRecordReflection } from "./useRecordReflection";

export function ReflectionFooter() {
  const flow = useFlow();
  const routes = useRoutes();
  const keyboard = useKeyboard();
  const { state } = useDemo();
  const locale = state.locale;
  const record = useRecordReflection();
  const save = (skip: boolean) => {
    keyboard.hide();
    if (record(skip)) flow.replace(routes.sync);
  };
  return <div className="mcy-flow-footer"><button className="mcy-quiet-link" onClick={() => save(true)}>{msg(locale, "reflection.skip")}</button><Action onClick={() => save(false)}>{msg(locale, "reflection.save")}</Action></div>;
}
