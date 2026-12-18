// AI6 Bản A (Owner 5/12): the Gemini free-tier test invite, the privacy card, result lines and the trial-ended note.
// Only pilot learners ever receive test state from the server, so none of this renders for anyone else.
import { useEffect, useRef, useState } from "react";
import { LockClosedIcon } from "@radix-ui/react-icons";
import { MobileScroll, useFlow } from "../../mobile";
import { useDemo } from "../../app/state";
import { hasCurrentAiConsent } from "../../app/predicates";
import { useRoutes } from "../../app/navigation";
import { Eyebrow } from "../../app/ui/controls";
import {
  browserStore, canGrantFreeTier, cardBodyText, cardStatusText, dismissEndedNote, endedText, FREE_TIER_COPY as C, FREE_TIER_NOTICE_TEXT,
  showEndedNote, showFreeTierCard, type FreeTierNotice,
} from "./aiFreeTier";
import { useFreeTierConsent } from "./useFreeTierConsent";
import { AI_CLIENT_ENABLED } from "../../app/aiClientGate";
import "./styles/ai-free-tier.css";

/**
 * One persistent live region (present and empty before anything is said, so screen readers announce the change).
 * A one-shot notice is taken only by the line on the top flow screen: it is cleared from the shared state as it is shown,
 * and the line empties as soon as its screen is no longer on top, so it never shows again on a later visit or elsewhere.
 */
export function FreeTierResultLine({ allow, fallback }: { allow: FreeTierNotice[]; fallback?: string | null }) {
  const flow = useFlow();
  const { state, setState } = useDemo();
  const ref = useRef<HTMLParagraphElement>(null);
  const [shown, setShown] = useState<FreeTierNotice | null>(null);
  const notice = state.aiFreeTierNotice ?? null;
  const topKey = flow.current.key;
  const allowKey = allow.join(",");
  useEffect(() => {
    const onTop = ref.current?.closest(".flow-screen")?.getAttribute("data-flow-current") !== "false";
    if (!onTop) { setShown(null); return; }
    if (notice && allowKey.split(",").includes(notice)) {
      setShown(notice);
      setState(previous => previous.aiFreeTierNotice === notice ? { ...previous, aiFreeTierNotice: null } : previous);
    }
  }, [topKey, notice, allowKey, setState]);
  const text = shown ? FREE_TIER_NOTICE_TEXT[shown] : fallback ?? "";
  // A polite live region (what role=status means), without the role so the host screen keeps its own single status.
  return <p ref={ref} className={shown === "error" ? "mcy-freetier-result error" : "mcy-freetier-result"} aria-live="polite" aria-atomic="true" data-testid="ai-free-tier-result">{text}</p>;
}

export function AiFreeTierInviteScreen() {
  const flow = useFlow();
  const { state, update } = useDemo();
  const { pending, save } = useFreeTierConsent();
  const granted = state.aiFreeTier?.consent.state === "granted";
  const choose = async (agree: boolean) => {
    update({ aiFreeTierNotice: null });
    if (await save(agree)) flow.pop();
  };
  return <MobileScroll className="mcy-scroll"><main className="mcy-page mcy-freetier-invite" data-testid="ai-free-tier-invite">
    <Eyebrow>{C.eyebrow}</Eyebrow>
    <h1>{C.title}</h1>
    <p>{C.intro}</p>
    <p>{C.what}</p>
    <p className="mcy-freetier-google" role="note">{C.google}</p>
    <p>{C.decline}</p>
    <p className="mcy-freetier-lock"><LockClosedIcon aria-hidden="true" />{C.noIdentity}</p>
    <p className="mcy-freetier-fine">{C.fine}</p>
    {!granted && <>
      <button className="mcy-action" disabled={pending || !state.aiFreeTier || state.aiFreeTier.mode !== "on"} onClick={() => { void choose(true); }}>{C.agree}</button>
      <button className="mcy-quiet-link" disabled={pending} onClick={() => { void choose(false); }}>{C.later}</button>
    </>}
    <FreeTierResultLine allow={["error"]} fallback={granted && state.aiFreeTier ? cardStatusText(state.aiFreeTier) : null} />
  </main></MobileScroll>;
}

export function FreeTierPrivacyCard() {
  const flow = useFlow();
  const routes = useRoutes();
  const { state, update } = useDemo();
  const { pending, save } = useFreeTierConsent();
  const freeTier = state.aiFreeTier;
  const inputs = { signedIn: state.signedIn, freeTier, mainAiConsentCurrent: hasCurrentAiConsent(state) };
  // B12 (Owner 19/12): no free-tier card while the AI client is off (no test state is ever fetched then either).
  if (!AI_CLIENT_ENABLED || !freeTier || !showFreeTierCard(inputs)) return null;
  const granted = freeTier.consent.state === "granted";
  const body = cardBodyText(freeTier);
  const openInvite = () => { update({ aiFreeTierNotice: null }); flow.push(routes.aiFreeTierInvite); };
  return <div className="mcy-consent-card mcy-freetier-card" data-testid="ai-free-tier-card">
    <strong>{C.cardTitle}</strong>
    {body && <p>{body}</p>}
    <span className="mcy-freetier-status">{cardStatusText(freeTier)}</span>
    <div className="mcy-freetier-actions">
      {granted ? <>
        {freeTier.mode === "on" && <button onClick={openInvite}>{C.review}</button>}
        <button disabled={pending} onClick={() => { update({ aiFreeTierNotice: null }); void save(false); }}>{C.withdraw}</button>
      </> : canGrantFreeTier(inputs) && <button className="primary" onClick={openInvite}>{C.openInvite}</button>}
    </div>
    <FreeTierResultLine allow={["granted", "declined", "withdrawn", "error"]} />
  </div>;
}

export function FreeTierEndedNote() {
  const { state } = useDemo();
  const [dismissed, setDismissed] = useState(false);
  const freeTier = state.aiFreeTier;
  if (dismissed || !state.userId || !freeTier?.endedAt || !showEndedNote(state.userId, freeTier, browserStore())) return null;
  const userId = state.userId, endedAt = freeTier.endedAt;
  return <section className="mcy-freetier-ended" role="note" data-testid="ai-free-tier-ended">
    <strong>{C.endedTitle}</strong>
    <p>{endedText(endedAt)}</p>
    <button onClick={() => { dismissEndedNote(userId, endedAt, browserStore()); setDismissed(true); }}>{C.endedOk}</button>
  </section>;
}
