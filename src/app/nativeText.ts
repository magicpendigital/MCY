// G2 (board docs/design/2026-12-25-g2-g3-de-xuat.html, Owner 28/12/2026): text in the installed app.
// iOS reads body text and buttons in the system face (prototype.css keys on the attribute below); iOS and Android follow the
// phone's text size up to 130%. The web and the review frames are left alone.
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";

export const TEXT_ZOOM_CEILING = 1.3;

// Set while the code loads, so the first screen is already drawn in the phone's own face.
if (typeof document !== "undefined" && Capacitor.isNativePlatform()) document.documentElement.dataset.mcyApp = Capacitor.getPlatform();

/**
 * The zoom to apply for the size the phone asks for, or null to leave it as it is. iOS never goes below 100%: a smaller
 * page would shrink the 16 px fields and bring back the zoom-on-focus bug (INC-005). Android keeps smaller sizes, as before.
 */
export function cappedTextZoom(preferred: unknown, platform: string): number | null {
  if (typeof preferred !== "number" || !Number.isFinite(preferred) || preferred <= 0) return null;
  const capped = Math.min(preferred, TEXT_ZOOM_CEILING);
  return platform === "ios" ? Math.max(1, capped) : capped;
}

async function applyTextZoom() {
  try {
    const { TextZoom } = await import("@capacitor/text-zoom");
    const value = cappedTextZoom((await TextZoom.getPreferred()).value, Capacitor.getPlatform());
    if (value !== null) await TextZoom.set({ value });
  } catch { /* an older install without the plugin keeps the system's own size */ }
}

/** Applies the text size now and again whenever the app comes back. */
export function startNativeText(): () => void {
  if (!Capacitor.isNativePlatform()) return () => undefined;
  void applyTextZoom();
  let active = true;
  let remove: (() => Promise<void>) | undefined;
  void CapacitorApp.addListener("resume", () => { void applyTextZoom(); }).then(handle => {
    if (active) remove = () => handle.remove();
    else void handle.remove();
  }).catch(() => undefined);
  return () => { active = false; void remove?.(); };
}
