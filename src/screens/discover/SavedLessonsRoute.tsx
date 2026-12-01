import { lazy } from "react";
import { MobileScroll, useFlow } from "../../mobile";
import { useDemo } from "../../app/state";
import { RouteSuspense } from "../../app/RouteSuspense";
import { useRoutes } from "../../app/navigation";
import type { FreeCourseId } from "../../courses/freeCourses";
import { maskEmail, savedAccountUserId } from "../../sync/SavedLessonsSync";

const SavedLessonsScreen = lazy(() => import("../../sync/SavedLessonsScreen"));

/** "Bài đã lưu" (board R2c): opened from Khám phá ("Xem tất cả"), Hành trình and the "Đã đủ 60 bài" sheet. */
export function SavedLessonsRoute() {
  const flow = useFlow();
  const routes = useRoutes();
  const { state, update } = useDemo();
  const userId = savedAccountUserId(state);
  return <RouteSuspense fallback={<MobileScroll className="mcy-scroll"><main className="mcy-page"><div className="mcy-inline-note" role="status">Đang mở danh sách…</div></main></MobileScroll>}>
    <SavedLessonsScreen
      account={userId ? { userId, email: maskEmail(state.accountEmail) || "của bạn" } : null}
      onOpenLesson={(courseId, lessonId) => {
        update({ selectedCourseId: courseId as FreeCourseId, selectedLessonId: lessonId });
        flow.push(routes.courseDetail);
      }}
      onOpenDiscover={() => flow.replace(routes.discover)}
    />
  </RouteSuspense>;
}
