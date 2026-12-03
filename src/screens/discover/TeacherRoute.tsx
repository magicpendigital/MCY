import { lazy } from "react";
import { MobileScroll, useFlow } from "../../mobile";
import { useDemo } from "../../app/state";
import { RouteSuspense } from "../../app/RouteSuspense";
import { useRoutes } from "../../app/navigation";
import { formatMessage } from "../../i18n";

const TeacherScreen = lazy(() => import("../../courses/TeacherScreen"));

// Wave B3: the teacher page, opened from the teacher card on a course. A course chosen here opens the course page again.
export function TeacherRoute() {
  const flow = useFlow();
  const routes = useRoutes();
  const { state, update } = useDemo();
  return <RouteSuspense fallback={<MobileScroll className="mcy-scroll"><main className="mcy-page"><div className="mcy-inline-note" role="status">{formatMessage(state.locale, "teacher.opening", {})}</div></main></MobileScroll>}>
    <TeacherScreen
      locale={state.locale}
      teacherRef={state.selectedTeacherRef}
      active={flow.current.id === routes.teacherPage.id}
      onOpenCourse={(courseId, lessonId) => { update({ selectedCourseId: courseId, selectedLessonId: lessonId }); flow.push(routes.courseDetail); }}
    />
  </RouteSuspense>;
}
