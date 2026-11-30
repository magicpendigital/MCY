import { useEffect, useState } from "react";
import { ArrowRightIcon, CheckIcon, PlayIcon } from "@radix-ui/react-icons";
import { BottomSheet, MobileScroll } from "../mobile";
import type { PublishedTeacher } from "../../supabase/functions/_shared/contentManifestTypes";
import { expertiseLabel, languageOptions } from "../../supabase/functions/_shared/teacherProfileContract";
import type { FreeCourse } from "./freeCourses";
import { loadCatalog } from "./contentSnapshot";
import { publicStorageBase } from "../backend/supabase";
import { portraitPublicBucket } from "../../supabase/functions/_shared/teacherPortraitContract";
import { lessonThumbnailUrl } from "./lessonThumbnail";

// Wave B3 (Owner 29/11, mock approved on the B4 canvas): the teacher page a learner opens from a course. Only what the published
// snapshot holds: the Owner-approved profile text, the verify badge and the courses that carry this teacher's name. No contact links.
export const VERIFIED_LABEL = "Hồ sơ đã được MCY kiểm tra";

export function teacherMeta(t: Pick<PublishedTeacher, "years_teaching" | "expertise">): string {
  return [t.expertise[0] ? expertiseLabel(t.expertise[0]) : null, t.years_teaching !== null ? `${t.years_teaching} năm dạy` : null].filter(Boolean).join(" · ");
}
const languageLabel = (id: string) => languageOptions.find(o => o.id === id)?.label ?? id;
const monthLabel = (m: string | null) => m ? `${m.slice(5, 7)}/${m.slice(0, 4)}` : null;
export const teacherCourses = (courses: FreeCourse[], ref: string) => courses.filter(c => c.teacherRef === ref || c.lessons.some(l => l.teacherRef === ref));

export function VerifiedBadge({ onOpen }: { onOpen?: () => void }) {
  if (!onOpen) return <span className="mcy-teacher-badge" role="img" aria-label={VERIFIED_LABEL}><CheckIcon aria-hidden="true" /></span>;
  return <button type="button" className="mcy-teacher-badge" aria-label={VERIFIED_LABEL} data-testid="teacher-badge" onClick={onOpen}><CheckIcon aria-hidden="true" /></button>;
}

// Wave B4: the Owner-approved portrait from the public bucket; the initial shows while there is none or when the image fails to load.
export function portraitUrl(portrait: string | null): string | null {
  const root = portrait ? publicStorageBase(portraitPublicBucket) : null;
  return root && portrait ? `${root}/${portrait}` : null;
}
export function TeacherAvatar({ teacher }: { teacher: Pick<PublishedTeacher, "name" | "portrait"> }) {
  const [failed, setFailed] = useState(false);
  const src = failed ? null : portraitUrl(teacher.portrait);
  useEffect(() => setFailed(false), [teacher.portrait]);
  return <span className="mcy-teacher-avatar" aria-hidden="true" data-testid={src ? "teacher-portrait" : undefined}>
    {src ? <img src={src} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setFailed(true)} /> : teacher.name.trim().slice(0, 1).toUpperCase()}
  </span>;
}

type TeacherScreenProps = { teacherRef: string | null; active: boolean; onOpenCourse: (courseId: string, lessonId: string | null) => void };

export default function TeacherScreen({ teacherRef, active, onOpenCourse }: TeacherScreenProps) {
  const [state, setState] = useState<{ teacher: PublishedTeacher | null; courses: FreeCourse[] } | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);

  useEffect(() => {
    let mounted = true;
    void loadCatalog().then(catalog => {
      if (!mounted) return;
      const teacher = teacherRef ? catalog.teachers.find(t => t.ref === teacherRef) ?? null : null;
      setState({ teacher, courses: teacher ? teacherCourses(catalog.courses, teacher.ref) : [] });
    }).catch(() => { if (mounted) setState({ teacher: null, courses: [] }); });
    return () => { mounted = false; };
  }, [teacherRef]);
  useEffect(() => { if (!active) { setVideoOpen(false); setSheetOpen(false); } }, [active]);

  if (!state) return <MobileScroll className="mcy-scroll"><main className="mcy-page"><div className="mcy-inline-note" role="status">Đang mở trang giảng viên…</div></main></MobileScroll>;
  const t = state.teacher;
  if (!t) return <MobileScroll className="mcy-scroll"><main className="mcy-page"><div className="mcy-inline-note" role="status" data-testid="teacher-missing">Trang giảng viên này hiện không hiển thị.</div></main></MobileScroll>;

  const facts = [t.years_teaching !== null ? `${t.years_teaching} năm dạy` : null, t.languages.length ? t.languages.map(languageLabel).join(", ") : null].filter(Boolean).join(" · ");
  const thumb = t.intro_video_id ? lessonThumbnailUrl(t.intro_video_id) : null;
  const sections: [string, string, string][] = [["Phù hợp với ai", t.suited_for, "suited"], ["Lưu ý", t.cautions, "cautions"]];
  const more: [string, string, string][] = [["Câu chuyện", t.story, "story"], ["Cách dạy", t.style, "style"]];
  const section = ([title, body, key]: [string, string, string]) => body ? <section className="mcy-teacher-section" key={key} data-testid={`teacher-${key}`}><h2>{title}</h2><p>{body}</p></section> : null;

  return <MobileScroll className="mcy-scroll"><main className="mcy-page mcy-teacher-page" data-testid="teacher-page">
    <header className="mcy-teacher-head">
      <TeacherAvatar teacher={t} />
      <div>
        <h1><span data-testid="teacher-name">{t.name}</span>{t.verified && <VerifiedBadge onOpen={() => setSheetOpen(true)} />}</h1>
        {facts && <p className="mcy-teacher-facts">{facts}</p>}
      </div>
    </header>
    <p className="mcy-teacher-tagline">{t.tagline}</p>
    {t.expertise.length > 0 && <ul className="mcy-teacher-chips" aria-label="Chuyên môn">{t.expertise.map(e => <li key={e}>{expertiseLabel(e)}</li>)}</ul>}
    {t.intro_video_id && <div className="mcy-teacher-video" data-testid="teacher-video">
      {videoOpen
        ? <iframe title={`Video giới thiệu · ${t.name}`} src={`https://www.youtube-nocookie.com/embed/${t.intro_video_id}?autoplay=1&playsinline=1&rel=0&modestbranding=1`} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
        : <button type="button" onClick={() => setVideoOpen(true)}>{thumb && <img src={thumb} alt="" loading="lazy" decoding="async" draggable={false} referrerPolicy="no-referrer" />}<span><PlayIcon aria-hidden="true" />Video giới thiệu</span></button>}
    </div>}
    {sections.map(section)}
    {state.courses.length > 0 && <section className="mcy-teacher-section" aria-labelledby="teacher-courses-heading">
      <h2 id="teacher-courses-heading">Khóa và bài miễn phí</h2>
      <div className="mcy-teacher-courses">{state.courses.map(c => {
        const first = c.lessons.find(l => l.teacherRef === t.ref) ?? c.lessons[0];
        return <button type="button" className="mcy-teacher-course" key={c.id} data-testid="teacher-course" onClick={() => onOpenCourse(c.id, first?.id ?? null)}>
          <span><strong>{c.title}</strong><small>{c.lessons.length} bài · YouTube</small></span><ArrowRightIcon aria-hidden="true" />
        </button>;
      })}</div>
    </section>}
    {more.map(section)}
    <BottomSheet open={sheetOpen} onOpenChange={setSheetOpen} title={VERIFIED_LABEL} snap={0.5}>
      <div className="mcy-sheet-actions mcy-teacher-sheet" data-testid="teacher-badge-sheet">
        <p>MCY đã xem chứng chỉ yoga giảng viên gửi và đối chiếu thông tin trên hồ sơ này.</p>
        <p>Nhãn này <strong>không</strong> phải lời bảo đảm về kết quả tập, và không phải chứng nhận chất lượng. Hãy nghe cơ thể bạn và dừng khi thấy đau.</p>
        {monthLabel(t.verified_month) && <small>Kiểm lần gần nhất: {monthLabel(t.verified_month)}</small>}
        <button type="button" className="mcy-action" onClick={() => setSheetOpen(false)}>Đã hiểu</button>
      </div>
    </BottomSheet>
  </main></MobileScroll>;
}
