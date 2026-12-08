// Feedback attach points: the route wrapper (the screen is a lazy chunk) and the Cá nhân row (DRAFT copy, no board for the row).
import { lazy } from "react";
import { MobileScroll, useFlow } from "../mobile";
import { useDemo } from "../app/state";
import { useRoutes } from "../app/navigation";
import { RouteSuspense } from "../app/RouteSuspense";
import { AccountRow } from "../app/ui/AccountRow";
import { backendConfigured } from "../backend/supabase";
import { msg } from "../i18n";

const FeedbackScreen = lazy(() => import("./FeedbackScreen"));

export function FeedbackRoute() {
  const { state } = useDemo();
  const userId = state.signedIn ? state.userId : null;
  return <RouteSuspense fallback={<MobileScroll className="mcy-scroll"><main className="mcy-page"><div className="mcy-inline-note" role="status" aria-busy="true">{msg(state.locale, "ea.loading")}</div></main></MobileScroll>}>
    <FeedbackScreen key={userId ?? "guest"} userId={userId} originScreen="profile" />
  </RouteSuspense>;
}

export function FeedbackProfileRow() {
  const flow = useFlow();
  const routes = useRoutes();
  const { state } = useDemo();
  if (!backendConfigured) return null;
  return <AccountRow title={msg(state.locale, "fb.row.title")} detail={msg(state.locale, "fb.row.detail")} onClick={() => flow.push(routes.feedback)} />;
}
