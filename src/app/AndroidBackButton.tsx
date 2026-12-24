import { useEffect, useRef } from "react";
import { App as CapacitorApp } from "@capacitor/app";
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { useFlow } from "../mobile";
import { activePasswordStep, activeSequence, decideBack } from "./backButton";
import { finishAtAuthDestination, useRoutes } from "./navigation";

type FullscreenDocument = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };

// D1-2: Android only. Registering a listener turns off Capacitor's own Back handling, so everything Back does is decided in
// backButton.ts. A sheet is closed with Escape, the way it already closes itself, so its own rules (and refusals) still apply.
export function AndroidBackButton() {
  const flow = useFlow();
  const routes = useRoutes();
  const press = () => {
    const page = document as FullscreenDocument;
    const sheet = page.querySelector("[role='dialog'][data-state='open']");
    const sequence = activeSequence();
    const action = decideBack({
      screen: flow.current.id,
      canGoBack: flow.canGoBack,
      fullscreen: Boolean(page.fullscreenElement ?? page.webkitFullscreenElement),
      sheet: !sheet ? "none" : sheet.querySelector("[aria-busy='true']") ? "busy" : "open",
      sequence: sequence && { countingDown: sequence.countingDown(), clipsDone: sequence.clipsDone() },
      passwordSaving: activePasswordStep()?.saving() ?? false,
    });
    if (action === "exit-fullscreen") { if (page.exitFullscreen) void page.exitFullscreen().catch(() => undefined); else page.webkitExitFullscreen?.(); }
    else if (action === "close-sheet") page.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    else if (action === "stop-countdown") sequence?.stopCountdown();
    else if (action === "stop-sequence") sequence?.stop();
    else if (action === "skip-password") activePasswordStep()?.skip();
    else if (action === "home") finishAtAuthDestination(flow, routes, "home");
    else if (action === "pop") flow.pop();
    else if (action === "background") void CapacitorApp.minimizeApp().catch(() => undefined);
  };
  const pressRef = useRef(press);
  pressRef.current = press;
  useEffect(() => {
    if (Capacitor.getPlatform() !== "android") return;
    let active = true;
    let listener: PluginListenerHandle | undefined;
    void CapacitorApp.addListener("backButton", () => pressRef.current()).then(handle => {
      if (active) listener = handle;
      else void handle.remove();
    }).catch(() => undefined);
    return () => { active = false; void listener?.remove(); };
  }, []);
  return null;
}
