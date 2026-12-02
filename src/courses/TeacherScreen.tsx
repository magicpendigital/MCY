import { useEffect, useState } from "react";
import { ArrowRightIcon, CheckIcon, PlayIcon } from "@radix-ui/react-icons";
import { BottomSheet, MobileScroll } from "../mobile";
import type { PublishedCertificate, PublishedTeacher } from "../../supabase/functions/_shared/contentManifestTypes";
import { expertiseLabel, languageOptions } from "../../supabase/functions/_shared/teacherProfileContract";
import type { FreeCourse } from "./freeCourses";
import { loadCatalog } from "./contentSnapshot";
import { publicStorageBase } from "../backend/supabase";
import { portraitPublicBucket } from "../../supabase/functions/_shared/teacherPortraitContract";
import { certificatePublicBucket } from "../../supabase/functions/_shared/teacherCertificateContract";
import { lessonThumbnailUrl } from "./lessonThumbnail";

// Wave B3 (Owner 29/11, mock approved on the B4 canvas): the teacher page a learner opens from a course. Only what the published
// snapshot holds: the Owner-approved profile text, the verify badge, the certificates the teacher chose to show (slice C3, Owner 2/12)
// and the courses that carry this teacher's name. No contact links.
export const VERIFIED_LABEL = "Hồ sơ đã được MCY kiểm tra";

export function teacherMeta(t: Pick<PublishedTeacher, "years_teaching" | "expertise">): string {
  return [t.expertise[0] ? expertiseLabel(t.expertise[0]) : null, t.years_teaching !== null ? `${t.years_teaching} năm dạy` : null].filter(Boolean).join(" · ");
}
const languageLabel = (id: string) => languageOptions.find(o => o.id === id)?.label ?? id;
const monthLabel = (m: string | null) => m ? `${m.slice(5, 7)}/${m.slice(0, 4)}` : null;
export const teacherCourses = (courses: FreeCourse[], ref: string) => courses.filter(c => c.teacherRef === ref || c.lessons.some(l => l.teacherRef === ref));

// Slice C3: "n bài · khoảng x phút" replaces "n bài · YouTube". Durations are "m:ss"; the total is rounded to whole minutes.
export function courseLine(c: Pick<FreeCourse, "lessons">): string {
  const seconds = c.lessons.reduce((sum, l) => { const m = /^([0-9]{1,2}):([0-9]{2})$/.exec(l.duration); return sum + (m ? Number(m[1]) * 60 + Number(m[2]) : 0); }, 0);
  return seconds > 0 ? `${c.lessons.length} bài · khoảng ${Math.max(1, Math.round(seconds / 60))} phút` : `${c.lessons.length} bài`;
}
/** The line on the teacher card of a lesson page. Counts only certificates the snapshot holds, which are only the ones shown to learners. */
export const certificateCountLabel = (t: Pick<PublishedTeacher, "certificates">): string | null => t.certificates?.length ? `${t.certificates.length} chứng chỉ yoga` : null;
export function certificateFileUrl(c: Pick<PublishedCertificate, "file">): string | null {
  const root = publicStorageBase(certificatePublicBucket);
  return root ? `${root}/${c.file}` : null;
}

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

// A certificate the teacher chose to show. The picture loads only after a tap (weight, and nothing is fetched for a learner who does not
// look); a PDF opens by link in the system browser and is never embedded. Plain text only; the issuer link is https (checked when the file is read).
function CertificateCard({ c, fileUrl }: { c: PublishedCertificate; fileUrl: string | null }) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const month = monthLabel(c.month_seen);
  return <li className="mcy-teacher-cert" data-testid="teacher-certificate">
    <strong>{c.title}</strong>
    <span className="mcy-teacher-cert-meta">Cấp bởi {c.issuer} · {c.year}</span>
    {month && <span className="mcy-teacher-cert-seen">MCY đã xem tháng {month}</span>}
    {c.kind === "image" && (fileUrl
      ? <>
        <button type="button" className="mcy-teacher-cert-toggle" aria-expanded={open} onClick={() => { setOpen(v => !v); setFailed(false); }}>{open ? "Ẩn ảnh chứng chỉ" : "Xem ảnh chứng chỉ"}</button>
        {open && (failed
          ? <small role="status">Chưa mở được ảnh. Thử lại sau.</small>
          : <img className="mcy-teacher-cert-image" src={fileUrl} alt={`Ảnh chứng chỉ: ${c.title}`} loading="lazy" decoding="async" draggable={false} onError={() => setFailed(true)} />)}
      </>
      : <small>Ảnh chứng chỉ sẽ hiện ở đây khi giảng viên bật hiện và Owner đã nhận.</small>)}
    {c.kind === "pdf" && (fileUrl
      ? <a className="mcy-teacher-cert-link" href={fileUrl} target="_blank" rel="noopener noreferrer">Xem chứng chỉ (PDF) · mở ở trình duyệt</a>
      : <small>Liên kết tệp PDF sẽ có ở đây khi giảng viên bật hiện và Owner đã nhận.</small>)}
    {c.verify_url && <a className="mcy-teacher-cert-link" href={c.verify_url} target="_blank" rel="noopener noreferrer">Kiểm tra tại nơi cấp</a>}
  </li>;
}

type TeacherPageViewProps = {
  teacher: PublishedTeacher; courses: FreeCourse[]; active?: boolean; onOpenCourse: (courseId: string, lessonId: string | null) => void;
  /** Teacher preview (slice C4): the same page on draft data. Certificate files are not public yet there, so the caller passes () => null. */
  fileUrl?: (c: PublishedCertificate) => string | null;
  /** The preview runs outside the phone frame (no BottomSheet there): the badge is a plain mark and the course buttons do nothing. */
  preview?: boolean;
};

// The page itself, shared by the learner screen and the teacher's "see it as a learner" preview. The order follows the learner's three
// questions (Owner mock T1, 2/12): who teaches and are they trained, is it for me, can I try it now. The cautions stay in full below the courses.
export function TeacherPageView({ teacher: t, courses, active = true, onOpenCourse, fileUrl = certificateFileUrl, preview = false }: TeacherPageViewProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  useEffect(() => { if (!active) { setVideoOpen(false); setSheetOpen(false); } }, [active]);

  const facts = [t.years_teaching !== null ? `${t.years_teaching} năm dạy` : null, t.languages.length ? t.languages.map(languageLabel).join(", ") : null].filter(Boolean).join(" · ");
  const thumb = t.intro_video_id ? lessonThumbnailUrl(t.intro_video_id) : null;
  const certificates = t.certificates ?? [];
  const hasVerifyLink = certificates.some(c => c.verify_url);
  const section = ([title, body, key]: [string, string, string]) => body ? <section className="mcy-teacher-section" key={key} data-testid={`teacher-${key}`}><h2>{title}</h2><p>{body}</p></section> : null;

  return <main className="mcy-page mcy-teacher-page" data-testid="teacher-page">
    <header className="mcy-teacher-head">
      <TeacherAvatar teacher={t} />
      <div>
        <h1><span data-testid="teacher-name">{t.name}</span>{t.verified && <VerifiedBadge onOpen={preview ? undefined : () => setSheetOpen(true)} />}</h1>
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
    {certificates.length > 0 && <section className="mcy-teacher-section" aria-labelledby="teacher-certs-heading" data-testid="teacher-certificates">
      <h2 id="teacher-certs-heading">Chứng chỉ yoga</h2>
      <ul className="mcy-teacher-certs">{certificates.map(c => <CertificateCard key={c.file} c={c} fileUrl={fileUrl(c)} />)}</ul>
      <p className="mcy-teacher-cert-note">MCY xem chứng chỉ giảng viên gửi; đây không phải lời bảo đảm về kết quả tập và không thay thế ý kiến bác sĩ.</p>
    </section>}
    {section(["Phù hợp với ai", t.suited_for, "suited"])}
    {courses.length > 0 && <section className="mcy-teacher-section" aria-labelledby="teacher-courses-heading">
      <h2 id="teacher-courses-heading">Thử miễn phí</h2>
      <div className="mcy-teacher-courses">{courses.map(c => {
        const first = c.lessons.find(l => l.teacherRef === t.ref) ?? c.lessons[0];
        return <button type="button" className="mcy-teacher-course" key={c.id} data-testid="teacher-course" onClick={() => onOpenCourse(c.id, first?.id ?? null)}>
          <span><strong>{c.title}</strong><small>{courseLine(c)}</small></span><ArrowRightIcon aria-hidden="true" />
        </button>;
      })}</div>
    </section>}
    {section(["Lưu ý", t.cautions, "cautions"])}
    {section(["Câu chuyện", t.story, "story"])}
    {section(["Cách dạy", t.style, "style"])}
    {!preview && <BottomSheet open={sheetOpen} onOpenChange={setSheetOpen} title={VERIFIED_LABEL} snap={0.5}>
      <div className="mcy-sheet-actions mcy-teacher-sheet" data-testid="teacher-badge-sheet">
        <p>MCY đã xem chứng chỉ yoga giảng viên gửi và đối chiếu thông tin trên hồ sơ này.</p>
        {hasVerifyLink && <p>Có chứng chỉ kèm link tra cứu do nơi cấp quản lý. MCY không đứng ra bảo đảm nơi cấp; bạn có thể tự kiểm tra ở link.</p>}
        <p>Nhãn này <strong>không</strong> phải lời bảo đảm về kết quả tập, và không phải chứng nhận chất lượng. Hãy nghe cơ thể bạn và dừng khi thấy đau.</p>
        {monthLabel(t.verified_month) && <small>Kiểm lần gần nhất: {monthLabel(t.verified_month)}</small>}
        <button type="button" className="mcy-action" onClick={() => setSheetOpen(false)}>Đã hiểu</button>
      </div>
    </BottomSheet>}
  </main>;
}

type TeacherScreenProps = { teacherRef: string | null; active: boolean; onOpenCourse: (courseId: string, lessonId: string | null) => void };

export default function TeacherScreen({ teacherRef, active, onOpenCourse }: TeacherScreenProps) {
  const [state, setState] = useState<{ teacher: PublishedTeacher | null; courses: FreeCourse[] } | null>(null);

  useEffect(() => {
    let mounted = true;
    void loadCatalog().then(catalog => {
      if (!mounted) return;
      const teacher = teacherRef ? catalog.teachers.find(t => t.ref === teacherRef) ?? null : null;
      setState({ teacher, courses: teacher ? teacherCourses(catalog.courses, teacher.ref) : [] });
    }).catch(() => { if (mounted) setState({ teacher: null, courses: [] }); });
    return () => { mounted = false; };
  }, [teacherRef]);

  if (!state) return <MobileScroll className="mcy-scroll"><main className="mcy-page"><div className="mcy-inline-note" role="status">Đang mở trang giảng viên…</div></main></MobileScroll>;
  if (!state.teacher) return <MobileScroll className="mcy-scroll"><main className="mcy-page"><div className="mcy-inline-note" role="status" data-testid="teacher-missing">Trang giảng viên này hiện không hiển thị.</div></main></MobileScroll>;
  return <MobileScroll className="mcy-scroll"><TeacherPageView teacher={state.teacher} courses={state.courses} active={active} onOpenCourse={onOpenCourse} /></MobileScroll>;
}
