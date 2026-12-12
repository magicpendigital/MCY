import { lazy } from "react";
import { MobileScroll } from "../../mobile";
import { useDemo } from "../../app/state";
import { RouteSuspense } from "../../app/RouteSuspense";

// LC1a learner "Thông báo" (board "LC1 Học viên · thông báo"): the list loads only when this route opens.
const NotificationsScreen = lazy(() => import("../../notifications/NotificationsScreen"));

export function NotificationCenterRoute() {
  const { state } = useDemo();
  if (!state.signedIn || !state.userId) return <MobileScroll className="mcy-scroll"><main className="mcy-page"><div className="mcy-inline-note" role="status">Đăng nhập để xem thông báo lớp của bạn.</div></main></MobileScroll>; // NHÁP (guests never see the bell)
  return <RouteSuspense fallback={<MobileScroll className="mcy-scroll"><main className="mcy-page"><div className="mcy-inline-note" role="status">Đang tải…</div></main></MobileScroll>}>
    <NotificationsScreen key={state.userId} userId={state.userId} />
  </RouteSuspense>;
}
