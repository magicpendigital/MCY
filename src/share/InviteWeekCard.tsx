import { useEffect, useState } from "react";
import { Cross2Icon, Share2Icon } from "@radix-ui/react-icons";
import { chutSequenceFor } from "../chut/lessonPool";
import { approxMinutes, chutRegion, type ChutRegionId } from "../chut/sequences";
import { localDay, mondayOf } from "../chut/practiceLog";
import { INVITE_LINKS_ENABLED } from "./inviteLink";
import { dismissInvite, INVITE_MORE_ENABLED, markInviteShown, readInvitePrompt, shouldOfferInvite, snoozeInvite, updateInvitePrompt, writeInvitePrompt } from "./invitePrompt";
import { InviteToast, useInviteShare } from "./InviteButton";

/** "khoảng {n} phút" of the full sequence a friend opens, from the same catalogue they will load; null until known. */
function useSequenceMinutes(regionId: ChutRegionId): string | null {
  const [minutes, setMinutes] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    const region = chutRegion(regionId);
    if (!region) return;
    void import("../courses/contentSnapshot").then(async snapshot => {
      const { courses } = await snapshot.loadCatalog();
      if (!active) return;
      const sequence = chutSequenceFor(courses, region, { day: localDay(), usePool: true });
      setMinutes(sequence.totalSeconds > 0 ? approxMinutes(sequence.totalSeconds) : null);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [regionId]);
  return minutes;
}

type Phase = "waiting" | "shown" | "hidden" | "gone";

// CL2 N1 (plan 2026-12-05-chut-invite-friends, board CL2 cells 1–6, Owner 5/12): one light card under the Chút card and
// "Tuần này", at most once a week, only after a session this week and never after "Khó chịu hơn". The learner shares by
// their own tap (the system share sheet or copy, as X2); nothing is counted and nothing about them goes into the link.
// Once shown it stays for this visit to Hôm nay; leaving and coming back the same week does not show it again.
export function InviteWeekCard({ regionId, weekCount, latestWorse, zeroStop, offerOpen, focusId }: {
  /** The area of the latest session, else whole body. */
  regionId: ChutRegionId;
  weekCount: number;
  latestWorse: boolean;
  /** The stop-at-0-clips notice; when it greets this visit, the card waits for another visit. */
  zeroStop: boolean;
  /** The sync offer sheet is open: one prompt at a time. */
  offerOpen: boolean;
  /** The "Tuần này" block, which takes focus after the card is hidden. */
  focusId: string;
}) {
  const [zeroStopAtMount] = useState(zeroStop);
  const [phase, setPhase] = useState<Phase>("waiting");
  const minutes = useSequenceMinutes(regionId);
  const { toast, busy, invite } = useInviteShare();
  const region = chutRegion(regionId);
  const monday = mondayOf(localDay());
  const enabled = INVITE_MORE_ENABLED && INVITE_LINKS_ENABLED;

  useEffect(() => {
    if (phase !== "waiting" || !minutes) return;
    const memory = readInvitePrompt();
    if (!shouldOfferInvite({ enabled, memory, monday, weekCount, latestWorse, otherNotice: zeroStopAtMount || zeroStop || offerOpen })) return;
    writeInvitePrompt(markInviteShown(memory, monday));
    setPhase("shown");
  }, [phase, minutes, enabled, monday, weekCount, latestWorse, zeroStopAtMount, zeroStop, offerOpen]);

  useEffect(() => {
    if (phase !== "hidden") return;
    const timer = window.setTimeout(() => setPhase("gone"), 4000);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const hide = (forGood: boolean) => {
    updateInvitePrompt(memory => forGood ? dismissInvite(memory) : snoozeInvite(memory, monday));
    setPhase("hidden");
    document.getElementById(focusId)?.focus();
  };

  if (phase === "hidden") return <p className="mcy-share-toast mcy-invite-week-hidden" role="status" data-testid="invite-week-hidden">Đã ẩn. Nút “Rủ bạn tập cùng” vẫn có ở cuối mỗi buổi.</p>;
  if (phase !== "shown" || offerOpen || !region || !minutes) return null;
  return <section className="mcy-invite-week" aria-labelledby="invite-week-heading" data-testid="invite-week">
    <div className="mcy-invite-week-top">
      <p className="mcy-eyebrow">TẬP CÙNG BẠN</p>
      <button type="button" className="mcy-invite-week-close" aria-label="Không hiện thẻ này nữa" data-testid="invite-week-close" onClick={() => hide(true)}><Cross2Icon aria-hidden="true" /></button>
    </div>
    <h2 id="invite-week-heading">Rủ một người bạn tập một chút?</h2>
    <p className="mcy-invite-week-body">Gửi link chuỗi {region.label} khoảng {minutes} phút. Bạn ấy mở là tập, không cần cài app.</p>
    <button type="button" className="mcy-chut-secondary" data-testid="invite-week-share" disabled={busy} onClick={() => { void invite(region.id, minutes); }}><Share2Icon aria-hidden="true" />Rủ bạn tập cùng</button>
    <InviteToast toast={toast} />
    <button type="button" className="mcy-quiet-link mcy-invite-week-later" data-testid="invite-week-later" onClick={() => hide(false)}>Để tuần sau</button>
  </section>;
}
