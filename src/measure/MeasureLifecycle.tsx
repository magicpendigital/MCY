import { useEffect } from "react";
import { measureClient } from "./measure";

let opened = false;

/**
 * P1-1 send points: at app open (once per app run: pending delete retry, id rotation, today's app_open, one send) and when the
 * app moves to the background (one send). Renders nothing; inert without consent and the server's switch.
 */
export function MeasureLifecycle() {
  useEffect(() => {
    if (!opened) {
      opened = true;
      void measureClient().appOpen().catch(() => undefined);
    }
    const onVisibility = () => {
      if (document.visibilityState === "hidden") void measureClient().flush().catch(() => undefined);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);
  return null;
}
