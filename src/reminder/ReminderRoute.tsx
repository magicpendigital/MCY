import { lazy } from "react";
import { MobileScroll } from "../mobile";
import { RouteSuspense } from "../app/RouteSuspense";

const ReminderScreen = lazy(() => import("./ReminderScreen"));

export function ReminderRoute() {
  return <RouteSuspense fallback={<MobileScroll className="mcy-scroll"><main className="mcy-page"><div className="mcy-inline-note" role="status">Đang mở…</div></main></MobileScroll>}>
    <ReminderScreen />
  </RouteSuspense>;
}
