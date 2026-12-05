// AI6 Bản A (Owner 5/12): the Gemini free-tier test invite, the privacy card, result lines and the trial-ended note.
// Only pilot learners ever receive test state from the server, so none of this renders for anyone else.
import { useState } from "react";
import { LockClosedIcon } from "@radix-ui/react-icons";
import { MobileScroll, useFlow } from "../../mobile";
import { useDemo } from "../../app/state";
import { hasCurrentAiConsent } from "../../app/predicates";
import { useRoutes } from "../../app/navigation";
import { Eyebrow } from "../../app/ui/controls";
import {
  browserStore, canGrantFreeTier, cardStatusText, dismissEndedNote, endedText, FREE_TIER_COPY as C, FREE_TIER_NOTICE_TEXT,
  showEndedNote, showFreeTierCard, type FreeTierNotice,
} from "./aiFreeTier";
import { useFreeTierConsent } from "./useFreeTierConsent";
import "./styles/ai-free-tier.css";

export function FreeTierResultLine({ allow }: { allow: FreeTierNotice[] }) {
  const { state } = useDemo();
  const notice = state.aiFreeTierNotice;
  if (!notice || !allow.includes(notice)) return null;
  return <p className={notice === "error" ? "mcy-freetier-result error" : "mcy-freetier-result"} role="status" data-testid="ai-free-tier-result">{FREE_TIER_NOTICE_TEXT[notice]}</p>;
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
    {granted && state.aiFreeTier ? <p className="mcy-freetier-result" role="status">{cardStatusText(state.aiFreeTier)}</p> : <>
      <button className="mcy-action" disabled={pending || !state.aiFreeTier || state.aiFreeTier.mode !== "on"} onClick={() => { void choose(true); }}>{C.agree}</button>
      <button className="mcy-quiet-link" disabled={pending} onClick={() => { void choose(false); }}>{C.later}</button>
    </>}
    <FreeTierResultLine allow={["error"]} />
  </main></MobileScroll>;
}

export function FreeTierPrivacyCard() {
  const flow = useFlow();
  const routes = useRoutes();
  const { state, update } = useDemo();
  const { pending, save } = useFreeTierConsent();
  const freeTier = state.aiFreeTier;
  const inputs = { signedIn: state.signedIn, freeTier, mainAiConsentCurrent: hasCurrentAiConsent(state) };
  if (!freeTier || !showFreeTierCard(inputs)) return null;
  const granted = freeTier.consent.state === "granted";
  const openInvite = () => { update({ aiFreeTierNotice: null }); flow.push(routes.aiFreeTierInvite); };
  return <div className="mcy-consent-card mcy-freetier-card" data-testid="ai-free-tier-card">
    <strong>{C.cardTitle}</strong>
    <p>{granted ? C.cardGranted : C.cardOff}</p>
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
