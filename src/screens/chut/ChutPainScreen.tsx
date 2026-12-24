import { useEffect, useState } from "react";
import { ChevronDownIcon, SewingPinFilledIcon } from "@radix-ui/react-icons";
import { MobileScroll, useFlow, useKeyboard } from "../../mobile";
import { finishAtAuthDestination, useRoutes } from "../../app/navigation";
import { useDemo } from "../../app/state";
import { CHUT_FALLBACK_CLIPS } from "../../chut/sequences";
import { PainSavedNotice } from "./PainSavedNotice";
import type { ChutStopKind } from "../../chut/chutIntentText";
import { lessonThumbnailUrl } from "../../courses/lessonThumbnail";
import { msg, type AppLocale } from "../../i18n";

/** A map search by query only: no geolocation, the app reads and sends no location. The maps app or site finds places
 * near the person itself. */
export function medicalFacilityMapUrl(locale: AppLocale): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(msg(locale, "chut.stop.mapQuery"))}`;
}

type GentleRow = { courseId: string; lessonId: string; title: string; duration: string; youtubeId: string };

/** The two gentle clips the Owner approved as Chút's fallback (sequences.ts), resolved from the reviewed catalogue only
 * once "Bài nhẹ" is opened. */
function useGentleRows(load: boolean): GentleRow[] | null {
  const [rows, setRows] = useState<GentleRow[] | null>(null);
  useEffect(() => {
    if (!load || rows) return;
    let active = true;
    void import("../../courses/contentSnapshot").then(async snapshot => {
      const { courses } = await snapshot.loadCatalog();
      if (!active) return;
      setRows(CHUT_FALLBACK_CLIPS.flatMap(ref => {
        const lesson = courses.find(course => course.id === ref.courseId)?.lessons.find(item => item.id === ref.lessonId);
        return lesson && (lesson.visibility === "public" || lesson.visibility === "unlisted")
          ? [{ courseId: ref.courseId, lessonId: lesson.id, title: lesson.title, duration: lesson.duration, youtubeId: lesson.youtubeId }] : [];
      }));
    }).catch(() => { if (active) setRows([]); });
    return () => { active = false; };
  }, [load, rows]);
  return rows;
}

function GentleThumb({ youtubeId }: { youtubeId: string }) {
  const [failed, setFailed] = useState(false);
  const url = lessonThumbnailUrl(youtubeId);
  return <span className="mcy-stop-gentle-thumb" aria-hidden="true">{url && !failed && <img src={url} alt="" loading="lazy" decoding="async" draggable={false} referrerPolicy="no-referrer" onError={() => setFailed(true)} />}</span>;
}

// Board AI9 (Owner approved 6/12, "Đồng ý 7 đề xuất"): fixed text, never written or sent by AI. Medical stop: the stop
// sentence, the facility line, a map search, one collapsed "Bài nhẹ" list and "Về Hôm nay". Self-harm stop: no lesson
// list; adds the 115 line. No other phone number anywhere. `afterReflection` (D1-3b): opened by the pain link on a
// reflection, which was recorded first, so one line above says where it was saved.
export function ChutPainScreen({ stopKind = "medical", afterReflection = false }: { stopKind?: ChutStopKind; afterReflection?: boolean }) {
  const flow = useFlow(); const routes = useRoutes(); const keyboard = useKeyboard();
  const { state, update } = useDemo();
  const locale = state.locale;
  const [gentleOpen, setGentleOpen] = useState(false);
  const selfHarm = stopKind === "self_harm";
  const rows = useGentleRows(gentleOpen && !selfHarm);
  return <MobileScroll className="mcy-scroll"><main className="mcy-page mcy-chut-page mcy-chut-pain" data-testid="chut-pain" data-stop-kind={stopKind}>
    {afterReflection && <PainSavedNotice />}
    <span className="mcy-chut-fixed-label">{msg(locale, "chut.fixedTag")}</span>
    <section className="mcy-stop-card" role="alert">
      <p className="mcy-chut-pain-lead">{msg(locale, "chut.stop.sentence")}</p>
      <p>{msg(locale, "chut.stop.facility")}</p>
      {selfHarm && <p data-testid="chut-stop-urgent">{msg(locale, "chut.stop.urgent")}</p>}
      <a className="mcy-stop-map" href={medicalFacilityMapUrl(locale)} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" onClick={() => keyboard.hide()}>
        <SewingPinFilledIcon aria-hidden="true" />{msg(locale, "chut.stop.map")}
      </a>
    </section>
    {!selfHarm && <section className="mcy-stop-gentle">
      <button type="button" className="mcy-stop-gentle-toggle" aria-expanded={gentleOpen} aria-controls="chut-stop-gentle-list" onClick={() => setGentleOpen(open => !open)}>
        {msg(locale, "chut.stop.gentle")}<ChevronDownIcon aria-hidden="true" />
      </button>
      <div className="mcy-stop-gentle-list" id="chut-stop-gentle-list" hidden={!gentleOpen} data-testid="chut-stop-gentle-list">
        {rows === null ? <p role="status">{locale === "en-US" ? "Loading…" : "Đang tải…"}</p> : rows.length === 0 ? <p data-testid="chut-stop-gentle-empty">{msg(locale, "chut.stop.gentleEmpty")}</p> : rows.map(row => <button type="button" className="mcy-stop-gentle-row" key={`${row.courseId}:${row.lessonId}`}
          onClick={() => { keyboard.hide(); update({ selectedCourseId: row.courseId, selectedLessonId: row.lessonId }); flow.push(routes.courseDetail); }}>
          <GentleThumb youtubeId={row.youtubeId} />
          <span className="mcy-stop-gentle-copy"><strong>{row.title}</strong><small>{row.duration}</small></span>
        </button>)}
      </div>
    </section>}
    <button type="button" className="mcy-chut-secondary" onClick={() => { keyboard.hide(); finishAtAuthDestination(flow, routes, "home"); }}>{msg(locale, "chut.stop.home")}</button>
  </main></MobileScroll>;
}
