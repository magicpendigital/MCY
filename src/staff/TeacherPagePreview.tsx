import type { PublishedTeacher } from "../../supabase/functions/_shared/contentManifestTypes";
import { TeacherPageView } from "../courses/TeacherScreen";
import "../courses/styles/teacher.css";
import "./teacher-certificates-public.css";

// Slice C4 (Owner 2/12, mock T4): "Xem trang như học viên". The learner page itself (TeacherPageView) on the teacher's own draft, outside the phone
// frame. It is a preview: nothing here is published, certificate files are not public yet (so no file link is built) and the courses fill in
// when a course carrying the teacher's name is live. The banner says so in words, always.
export default function TeacherPagePreview({ teacher }: { teacher: PublishedTeacher }) {
  return <div className="tpp" data-testid="teacher-preview">
    <p className="tpp-banner" role="note"><b>Bản xem thử, chưa hiện cho học viên.</b> Trang dưới đây dùng đúng bố cục học viên thấy, với chữ bạn đang gõ (kể cả chỗ chưa lưu). Chứng chỉ chỉ hiện ở đây dòng chữ; ảnh/PDF chỉ hiện cho học viên khi Owner đã nhận và bạn đã bật hiện. Các khóa của bạn hiện ở mục “Thử miễn phí” khi đã có khóa đang hiện.</p>
    <div className="tpp-frame"><TeacherPageView teacher={teacher} courses={[]} preview fileUrl={() => null} onOpenCourse={() => undefined} /></div>
  </div>;
}
