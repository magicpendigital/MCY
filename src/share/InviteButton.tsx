import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import type { ChutRegionId } from "../chut/sequences";
import { chutRegion } from "../chut/sequences";
import { INVITE_LINKS_ENABLED, inviteMessage, inviteOrigin, inviteUrl, newInviteCode } from "./inviteLink";
import { shareInviteLink } from "./shareActions";

function isNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/** The link for one Chút topic, made on this device; a fresh random code each time (never stored). */
export function makeInviteLink(regionId: ChutRegionId | null | undefined, kind: "s1" | "s4"): string | null {
  if (!INVITE_LINKS_ENABLED) return null;
  const origin = inviteOrigin(typeof window !== "undefined" ? window.location.origin : null, isNative());
  return inviteUrl(origin, regionId, kind, newInviteCode());
}

// X2 S4 (Owner 29/11): "Rủ bạn tập cùng" shares the invite text and a link to this Chút topic. Nothing about the sender
// goes into the link. Without a share sheet the text and link are copied, with "Đã chép link rủ bạn."
export function InviteButton({ regionId, minutes, className }: { regionId: ChutRegionId; minutes: string; className: string }) {
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  const region = chutRegion(regionId);
  if (!INVITE_LINKS_ENABLED || !region) return null;
  const invite = async () => {
    if (busy) return;
    const url = makeInviteLink(regionId, "s4");
    if (!url) return;
    setToast(null);
    setBusy(true);
    try {
      const outcome = await shareInviteLink(inviteMessage(minutes, region.label), url);
      if (outcome === "copied") setToast("Đã chép link rủ bạn.");
      // Nothing could be copied: show the link itself so it can be selected by hand (no new wording).
      else if (outcome === "failed") setToast(url);
    } finally {
      setBusy(false);
    }
  };
  return <>
    <button type="button" className={className} data-testid="chut-invite-friend" disabled={busy} onClick={() => { void invite(); }}>Rủ bạn tập cùng</button>
    {toast && <p className="mcy-share-toast mcy-share-link" role="status" data-testid="invite-toast">{toast}</p>}
  </>;
}
