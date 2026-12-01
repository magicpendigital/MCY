import { useEffect, useState } from "react";
import { BookmarkFilledIcon } from "@radix-ui/react-icons";
import { BottomSheet } from "../mobile";
import type { FreeCourse } from "../courses/freeCourses";
import { loadCatalog } from "../courses/contentSnapshot";
import { formatLessonDuration, LESSON_AREAS, lessonAreas, lessonSeconds } from "../courses/lessonFinder";
import { lessonThumbnailUrl } from "../courses/lessonThumbnail";
import {
  relativeDayVi, suggestUnsave, toggleSavedLesson, unsaveLesson, useLessonMemory, MAX_SAVED_LESSONS, type LessonRef, type SavedLesson,
} from "../courses/lessonMemory";
import { recordSavedLessonChange } from "./SavedLessonsSync";

// Pieces of board R2c shared by Khám phá, the lesson screen and the "Bài đã lưu" list. Loaded with those lazy screens.

export function useCatalogCourses(): FreeCourse[] | null {
  const [courses, setCourses] = useState<FreeCourse[] | null>(null);
  useEffect(() => {
    let active = true;
    void loadCatalog().then(result => { if (active) setCourses(result.courses); }).catch(() => { if (active) setCourses([]); });
    return () => { active = false; };
  }, []);
  return courses;
}

export type FoundSaved = { item: SavedLesson; course: FreeCourse; lesson: FreeCourse["lessons"][number] };
export function findSaved(courses: readonly FreeCourse[], item: SavedLesson): FoundSaved | null {
  const course = courses.find(entry => entry.id === item.courseId);
  const lesson = course?.lessons.find(entry => entry.id === item.lessonId);
  return course && lesson ? { item, course, lesson } : null;
}
export const savedKey = (ref: LessonRef) => `${ref.courseId}:${ref.lessonId}`;

/** "7 phút · Hông và chân": the length and the first label of the lesson, else the group title. */
export function lessonMeta({ course, lesson }: Pick<FoundSaved, "course" | "lesson">): string {
  const length = formatLessonDuration(lessonSeconds(lesson.duration));
  const area = LESSON_AREAS.find(entry => entry.id === lessonAreas(lesson, course.id)[0])?.label ?? course.title;
  return [length, area].filter(Boolean).join(" · ");
}

function SavedThumb({ youtubeId }: { youtubeId: string }) {
  const [failed, setFailed] = useState(false);
  const url = lessonThumbnailUrl(youtubeId);
  return <span className="mcy-saved-thumb" aria-hidden="true">{url && !failed && <img src={url} alt="" loading="lazy" decoding="async" draggable={false} referrerPolicy="no-referrer" onError={() => setFailed(true)} />}</span>;
}

/** One saved lesson: opening it and unsaving it are two separate buttons (≥ 44 px). */
export function SavedRow({ found, caption, onOpen, onUnsave }: { found: FoundSaved; caption: string; onOpen: () => void; onUnsave: () => void }) {
  return <div className="mcy-saved-row" data-testid="saved-row">
    <button type="button" className="mcy-saved-open" onClick={onOpen}>
      <SavedThumb youtubeId={found.lesson.youtubeId} />
      <span><strong>{found.lesson.title}</strong><small>{caption}</small></span>
    </button>
    <button type="button" className="mcy-saved-unsave" aria-label={`Bỏ lưu ${found.lesson.title}`} onClick={onUnsave}><BookmarkFilledIcon aria-hidden="true" /></button>
  </div>;
}

/** Saves the lesson, or returns false when the list is full and the limit sheet must open. */
export function saveOrLimit(ref: LessonRef): boolean {
  const change = toggleSavedLesson(ref);
  if (!change) return false;
  recordSavedLessonChange(change);
  return true;
}

/** Board R2c, 9: "Đã đủ 60 bài". Up to 3 lessons the learner may unsave (computed on this device only). Unsaving one saves
 * the lesson the learner chose and closes the sheet. */
export function SavedLimitSheet({ pending, courses, onClose, onSeeAll }: { pending: LessonRef | null; courses: readonly FreeCourse[] | null; onClose: () => void; onSeeAll: () => void }) {
  const memory = useLessonMemory();
  const suggestions = pending && courses
    ? suggestUnsave(memory, MAX_SAVED_LESSONS).map(entry => ({ entry, found: findSaved(courses, entry.item) })).filter(row => row.found).slice(0, 3)
    : [];
  const swap = (item: SavedLesson) => {
    recordSavedLessonChange(unsaveLesson(item));
    if (pending) recordSavedLessonChange(toggleSavedLesson(pending));
    onClose();
  };
  return <BottomSheet open={Boolean(pending)} onOpenChange={open => { if (!open) onClose(); }} title={`Đã đủ ${MAX_SAVED_LESSONS} bài`} description="Bỏ lưu một bài để thêm bài mới. Đây là vài bài bạn có thể bỏ:" snap={0.7}>
    <div className="mcy-sheet-actions mcy-saved-limit" data-testid="saved-limit-sheet">
      {suggestions.map(({ entry, found }) => {
        const since = entry.since ? relativeDayVi(entry.since) : "";
        const caption = entry.reason === "last_opened" ? `Mở lần cuối ${since}` : since ? `Lưu từ ${since}, chưa mở lại` : "Lưu từ trước, chưa mở lại";
        return <div className="mcy-saved-row" key={savedKey(entry.item)}>
          <span className="mcy-saved-open static"><SavedThumb youtubeId={found!.lesson.youtubeId} /><span><strong>{found!.lesson.title}</strong><small>{caption}</small></span></span>
          <button type="button" className="mcy-toggle mcy-saved-swap" aria-label={`Bỏ lưu ${found!.lesson.title}`} onClick={() => swap(entry.item)}>Bỏ lưu</button>
        </div>;
      })}
      <button type="button" className="mcy-toggle" onClick={onSeeAll}>{`Xem cả ${MAX_SAVED_LESSONS} bài`}</button>
      <button type="button" className="mcy-quiet-link" onClick={onClose}>Thôi</button>
    </div>
  </BottomSheet>;
}
