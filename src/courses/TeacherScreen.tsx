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
import { formatMessage, type AppLocale, type MessageKey } from "../i18n";
import { youtubeEmbedSrc } from "./youtubeEmbed";

// Wave B3 (Owner 29/11, mock approved on the B4 canvas): the teacher page a learner opens from a course. Only what the published
// snapshot holds: the Owner-approved profile text, the verify badge, the certificates the teacher chose to show (slice C3, Owner 2/12)
// and the courses that carry this teacher's name. No contact links.
// Texts come from src/i18n/teacher.ts (vi-VN + en-US, Owner 3/12). Every helper takes the locale last and defaults to Vietnamese, which is
// what the teacher's own preview (outside the app, no locale) uses.
const tt = (locale: AppLocale, key: MessageKey, values: Record<string, string | number> = {}) => formatMessage(locale, key, values);
const plural = (locale: AppLocale, n: number, one: MessageKey, other: MessageKey) => (new Intl.PluralRules(locale).select(n) === "one" ? one : other);
export const verifiedLabel = (locale: AppLocale = "vi-VN") => tt(locale, "teacher.sheetTitle");

export function yearsLabel(years: number, locale: AppLocale = "vi-VN"): string {
  return tt(locale, plural(locale, years, "teacher.yearsOne", "teacher.yearsOther"), { count: years });
}
export function teacherMeta(t: Pick<PublishedTeacher, "years_teaching" | "expertise">, locale: AppLocale = "vi-VN"): string {
  return [t.expertise[0] ? expertiseLabel(t.expertise[0]) : null, t.years_teaching !== null ? yearsLabel(t.years_teaching, locale) : null].filter(Boolean).join(" · ");
}
const languageLabel = (id: string) => languageOptions.find(o => o.id === id)?.label ?? id;
/** "11/2026" in Vietnamese; "Nov 2026" in English (a numeric month/year reads as day/month for some English readers). */
export function monthLabel(m: string | null, locale: AppLocale = "vi-VN"): string | null {
  if (!m) return null;
  if (locale === "vi-VN") return `${m.slice(5, 7)}/${m.slice(0, 4)}`;
  return new Intl.DateTimeFormat(locale, { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1)));
}
export const teacherCourses = (courses: FreeCourse[], ref: string) => courses.filter(c => c.teacherRef === ref || c.lessons.some(l => l.teacherRef === ref));

// Slice C3: "n bài · khoảng x phút" replaces "n bài · YouTube". Durations are "m:ss"; the total is rounded to whole minutes.
export function courseLine(c: Pick<FreeCourse, "lessons">, locale: AppLocale = "vi-VN"): string {
  const seconds = c.lessons.reduce((sum, l) => { const m = /^([0-9]{1,2}):([0-9]{2})$/.exec(l.duration); return sum + (m ? Number(m[1]) * 60 + Number(m[2]) : 0); }, 0);
  const count = c.lessons.length;
  return seconds > 0
    ? tt(locale, plural(locale, count, "teacher.courseTimedOne", "teacher.courseTimedOther"), { count, minutes: Math.max(1, Math.round(seconds / 60)) })
    : tt(locale, plural(locale, count, "teacher.coursePlainOne", "teacher.coursePlainOther"), { count });
}
/** The line on the teacher card of a lesson page. Counts only certificates the snapshot holds, which are only the ones shown to learners. */
export const certificateCountLabel = (t: Pick<PublishedTeacher, "certificates">, locale: AppLocale = "vi-VN"): string | null => t.certificates?.length ? tt(locale, "teacher.certCount", { count: t.certificates.length }) : null;
export function certificateFileUrl(c: Pick<PublishedCertificate, "file">): string | null {
  const root = publicStorageBase(certificatePublicBucket);
  return root ? `${root}/${c.file}` : null;
}

export function VerifiedBadge({ onOpen, locale = "vi-VN" }: { onOpen?: () => void; locale?: AppLocale }) {
  const label = verifiedLabel(locale);
  if (!onOpen) return <span className="mcy-teacher-badge" role="img" aria-label={label}><CheckIcon aria-hidden="true" /></span>;
  return <button type="button" className="mcy-teacher-badge" aria-label={label} data-testid="teacher-badge" onClick={onOpen}><CheckIcon aria-hidden="true" /></button>;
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
function CertificateCard({ c, fileUrl, locale }: { c: PublishedCertificate; fileUrl: string | null; locale: AppLocale }) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const month = monthLabel(c.month_seen, locale);
  return <li className="mcy-teacher-cert" data-testid="teacher-certificate">
    <strong>{c.title}</strong>
    <span className="mcy-teacher-cert-meta">{tt(locale, "teacher.certIssued", { issuer: c.issuer, year: c.year })}</span>
    {month && <span className="mcy-teacher-cert-seen">{tt(locale, "teacher.certReviewed", { month })}</span>}
    {c.kind === "image" && (fileUrl
      ? <>
        <button type="button" className="mcy-teacher-cert-toggle" aria-expanded={open} onClick={() => { setOpen(v => !v); setFailed(false); }}>{tt(locale, open ? "teacher.certImageHide" : "teacher.certImageShow")}</button>
        {open && (failed
          ? <small role="status">{tt(locale, "teacher.certImageFailed")}</small>
          : <img className="mcy-teacher-cert-image" src={fileUrl} alt={tt(locale, "teacher.certImageAlt", { title: c.title })} loading="lazy" decoding="async" draggable={false} onError={() => setFailed(true)} />)}
      </>
      : <small>{tt(locale, "teacher.certImagePending")}</small>)}
    {c.kind === "pdf" && (fileUrl
      ? <a className="mcy-teacher-cert-link" href={fileUrl} target="_blank" rel="noopener noreferrer">{tt(locale, "teacher.certPdf")}</a>
      : <small>{tt(locale, "teacher.certPdfPending")}</small>)}
    {c.verify_url && <a className="mcy-teacher-cert-link" href={c.verify_url} target="_blank" rel="noopener noreferrer">{tt(locale, "teacher.certVerify")}</a>}
  </li>;
}

type TeacherPageViewProps = {
  /** Interface language of the frame around the teacher's own text (Owner 3/12); the teacher's text itself is never translated. */
  locale?: AppLocale;
  teacher: PublishedTeacher; courses: FreeCourse[]; active?: boolean; onOpenCourse: (courseId: string, lessonId: string | null) => void;
  /** Teacher preview (slice C4): the same page on draft data. Certificate files are not public yet there, so the caller passes () => null. */
  fileUrl?: (c: PublishedCertificate) => string | null;
  /** The preview runs outside the phone frame (no BottomSheet there): the badge is a plain mark and the course buttons do nothing. */
  preview?: boolean;
};

// The page itself, shared by the learner screen and the teacher's "see it as a learner" preview. The order follows the learner's three
// questions (Owner mock T1, 2/12): who teaches and are they trained, is it for me, can I try it now. The cautions stay in full below the courses.
export function TeacherPageView({ teacher: t, courses, active = true, onOpenCourse, fileUrl = certificateFileUrl, preview = false, locale = "vi-VN" }: TeacherPageViewProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  useEffect(() => { if (!active) { setVideoOpen(false); setSheetOpen(false); } }, [active]);

  const facts = [t.years_teaching !== null ? yearsLabel(t.years_teaching, locale) : null, t.languages.length ? t.languages.map(languageLabel).join(", ") : null].filter(Boolean).join(" · ");
  const thumb = t.intro_video_id ? lessonThumbnailUrl(t.intro_video_id) : null;
  const certificates = t.certificates ?? [];
  const hasVerifyLink = certificates.some(c => c.verify_url);
  const section = ([titleKey, body, key]: [MessageKey, string, string]) => body ? <section className="mcy-teacher-section" key={key} data-testid={`teacher-${key}`}><h2>{tt(locale, titleKey)}</h2><p>{body}</p></section> : null;
  const verifiedTitle = verifiedLabel(locale);
  const lastReviewed = monthLabel(t.verified_month, locale);

  return <main className="mcy-page mcy-teacher-page" data-testid="teacher-page">
    <header className="mcy-teacher-head">
      <TeacherAvatar teacher={t} />
      <div>
        <h1><span data-testid="teacher-name">{t.name}</span>{t.verified && <VerifiedBadge locale={locale} onOpen={preview ? undefined : () => setSheetOpen(true)} />}</h1>
        {facts && <p className="mcy-teacher-facts">{facts}</p>}
      </div>
    </header>
    {locale !== "vi-VN" && <p className="mcy-inline-note" data-testid="teacher-lang-note">{tt(locale, "teacher.langNote")}</p>}
    <p className="mcy-teacher-tagline">{t.tagline}</p>
    {t.expertise.length > 0 && <ul className="mcy-teacher-chips" aria-label={tt(locale, "teacher.expertiseAria")}>{t.expertise.map(e => <li key={e}>{expertiseLabel(e)}</li>)}</ul>}
    {t.intro_video_id && <div className="mcy-teacher-video" data-testid="teacher-video">
      {videoOpen
        ? <iframe title={tt(locale, "teacher.introVideoTitle", { name: t.name })} src={youtubeEmbedSrc(t.intro_video_id, "autoplay=1&playsinline=1&rel=0&modestbranding=1")} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
        : <button type="button" onClick={() => setVideoOpen(true)}>{thumb && <img src={thumb} alt="" loading="lazy" decoding="async" draggable={false} referrerPolicy="no-referrer" />}<span><PlayIcon aria-hidden="true" />{tt(locale, "teacher.introVideo")}</span></button>}
    </div>}
    {certificates.length > 0 && <section className="mcy-teacher-section" aria-labelledby="teacher-certs-heading" data-testid="teacher-certificates">
      <h2 id="teacher-certs-heading">{tt(locale, "teacher.certHeading")}</h2>
      <ul className="mcy-teacher-certs">{certificates.map(c => <CertificateCard key={c.file} c={c} fileUrl={fileUrl(c)} locale={locale} />)}</ul>
      <p className="mcy-teacher-cert-note">{tt(locale, "teacher.certNote")}</p>
    </section>}
    {section(["teacher.sectionSuited", t.suited_for, "suited"])}
    {courses.length > 0 && <section className="mcy-teacher-section" aria-labelledby="teacher-courses-heading">
      <h2 id="teacher-courses-heading">{tt(locale, "teacher.sectionTry")}</h2>
      <div className="mcy-teacher-courses">{courses.map(c => {
        const first = c.lessons.find(l => l.teacherRef === t.ref) ?? c.lessons[0];
        return <button type="button" className="mcy-teacher-course" key={c.id} data-testid="teacher-course" onClick={() => onOpenCourse(c.id, first?.id ?? null)}>
          <span><strong>{c.title}</strong><small>{courseLine(c, locale)}</small></span><ArrowRightIcon aria-hidden="true" />
        </button>;
      })}</div>
    </section>}
    {section(["teacher.sectionCautions", t.cautions, "cautions"])}
    {section(["teacher.sectionStory", t.story, "story"])}
    {section(["teacher.sectionStyle", t.style, "style"])}
    {!preview && <BottomSheet open={sheetOpen} onOpenChange={setSheetOpen} title={verifiedTitle} snap={0.5}>
      <div className="mcy-sheet-actions mcy-teacher-sheet" data-testid="teacher-badge-sheet">
        <p>{tt(locale, "teacher.sheetSeen")}</p>
        {hasVerifyLink && <p>{tt(locale, "teacher.sheetLink")}</p>}
        <p>{tt(locale, "teacher.sheetNotPre")}<strong>{tt(locale, "teacher.sheetNotStrong")}</strong>{tt(locale, "teacher.sheetNotPost")}</p>
        {lastReviewed && <small>{tt(locale, "teacher.sheetLast", { month: lastReviewed })}</small>}
        <button type="button" className="mcy-action" onClick={() => setSheetOpen(false)}>{tt(locale, "teacher.sheetOk")}</button>
      </div>
    </BottomSheet>}
  </main>;
}

type TeacherScreenProps = { locale?: AppLocale; teacherRef: string | null; active: boolean; onOpenCourse: (courseId: string, lessonId: string | null) => void };

export default function TeacherScreen({ locale = "vi-VN", teacherRef, active, onOpenCourse }: TeacherScreenProps) {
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

  if (!state) return <MobileScroll className="mcy-scroll"><main className="mcy-page"><div className="mcy-inline-note" role="status">{tt(locale, "teacher.opening")}</div></main></MobileScroll>;
  if (!state.teacher) return <MobileScroll className="mcy-scroll"><main className="mcy-page"><div className="mcy-inline-note" role="status" data-testid="teacher-missing">{tt(locale, "teacher.missing")}</div></main></MobileScroll>;
  return <MobileScroll className="mcy-scroll"><TeacherPageView locale={locale} teacher={state.teacher} courses={state.courses} active={active} onOpenCourse={onOpenCourse} /></MobileScroll>;
}
