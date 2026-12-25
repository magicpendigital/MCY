import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";

// UI/UX platform plan G2 (Owner 25/12/2026): a light tap only when a body area is chosen and when a sequence is completed.
// Installed app only. A device without a vibrator, or with haptics off, simply does nothing.
const native = () => Capacitor.isNativePlatform();
const ignore = () => undefined;

export function hapticSelect() {
  if (native()) void Haptics.impact({ style: ImpactStyle.Light }).catch(ignore);
}

export function hapticDone() {
  if (native()) void Haptics.notification({ type: NotificationType.Success }).catch(ignore);
}
