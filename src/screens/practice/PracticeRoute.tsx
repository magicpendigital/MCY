import { lazy, useEffect } from "react";
import { FreeTierEndedNote, FreeTierResultLine } from "../account/FreeTierConsentScreens";
import { shouldInviteFreeTier } from "../account/aiFreeTier";
import type { PracticeContext } from "../../../supabase/functions/_shared/practiceContract";
import { bodyRegionCodes } from "../../bodyRegions";
import { MobileScroll, useFlow } from "../../mobile";
import { rememberedPace } from "../../practice/feedbackMemory";
import { startChutRun } from "../../chut/chutRun";
import { useDemo } from "../../app/state";
import { hasCurrentAiConsent } from "../../app/predicates";
import { RouteSuspense } from "../../app/RouteSuspense";
import { useRoutes } from "../../app/navigation";
import { AI_CLIENT_ENABLED } from "../../app/aiClientGate";

const PracticeFlowScreen = lazy(() => import("../../practice/PracticeFlowScreen"));

// AI6: the first ask opens at most once per account per app session; "Để sau" is recorded, so it is not asked again later.
const freeTierAsked = new Set<string>();

export function PracticeRoute() {
  const flow = useFlow();
  const routes = useRoutes();
  const { state, update } = useDemo();
  const active = flow.current.id === routes.dailyPractice.id;
  // B12 (Owner 19/12): no free-tier invite while the AI client is off.
  const invite = AI_CLIENT_ENABLED && active && !!state.userId && !freeTierAsked.has(state.userId)
    && shouldInviteFreeTier({ signedIn: state.signedIn, freeTier: state.aiFreeTier, mainAiConsentCurrent: hasCurrentAiConsent(state) });
  useEffect(() => {
    if (!invite || !state.userId || freeTierAsked.has(state.userId)) return;
    freeTierAsked.add(state.userId);
    flow.push(routes.aiFreeTierInvite);
  }, [invite, state.userId, flow, routes.aiFreeTierInvite]);
  const context: Omit<PracticeContext, "revision" | "pace" | "guidance" | "floor"> = {
    locale: state.locale, minutes: state.minutes, energy: state.energy, intent: state.intent, bodyStatus: state.bodyStatus,
    regions: [...new Set(state.preObservations.flatMap(item => bodyRegionCodes(item.region, item.side)))],
  };
  return <RouteSuspense fallback={<MobileScroll className="mcy-scroll"><main className="mcy-page"><p role="status">Đang mở buổi học…</p></main></MobileScroll>}><PracticeFlowScreen
    context={context} userId={state.userId} consentCurrent={hasCurrentAiConsent(state)} active={active}
    notice={<><FreeTierResultLine allow={["granted", "declined"]} /><FreeTierEndedNote /></>}
    previousWasTooFast={Boolean(rememberedPace(state.history, state.saveFeedbackConsent && state.rememberPace))}
    onBrowse={() => flow.push(routes.discover)} onConsent={() => flow.push(routes.privacy)} onAdjust={() => flow.pop()}
    onOpenLesson={(courseId, lessonId) => { update({ selectedCourseId: courseId, selectedLessonId: lessonId }); flow.push(routes.courseDetail); }}
    contract={state.aiPracticeContract} capabilityReady={state.aiCapability === "ready"}
    onOpenChut={regionId => { startChutRun(regionId); flow.push(routes.chutSequence); }}
    onPain={() => flow.push(routes.chutPain)}
    onReflect={(title, endedEarly) => {
      update({ checkinBaselineReady: false, reflectionHasCheckinBaseline: state.checkinBaselineReady, reflectionBeforeStatus: state.checkinBaselineReady ? state.bodyStatus : null, reflectionBeforeObservations: state.checkinBaselineReady ? [...state.preObservations] : [], reflectionLessonTitle: title, postObservations: [], postBodyStatus: null, outcome: null, pace: null, note: "", endedEarly });
      flow.push(routes.reflection);
    }}
  /></RouteSuspense>;
}
