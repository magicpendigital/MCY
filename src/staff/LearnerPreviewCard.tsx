import type { ReactNode } from "react";
import type { ReadingUnitContent } from "../../supabase/functions/_shared/readingUnitCandidates";
import { ReadingUnitPreview } from "./ReadingUnitPreview";

// "Xem như học viên thấy": one content version drawn the way a learner sees it. Shared by the Owner content hub (ContentHubPanel) and
// step 2 of a teacher deletion request (TeacherDeletionContent, LC3d). Pure rendering: the caller reads the version and passes the
// byline and the titles; nothing here calls the server. The markup and class names are the ones the content hub always used.

export type PreviewKind = "video_lesson" | "course_group" | "reading_unit" | "screen_text";
export type PreviewVersion = { kind: PreviewKind; title: string; payload: Record<string, unknown> };
export const previewKindLabel: Record<PreviewKind, string> = { video_lesson: "Bài video", course_group: "Nhóm khóa", reading_unit: "Bài đọc", screen_text: "Văn bản màn hình" };
export const previewStrings = (v: unknown): string[] => Array.isArray(v) ? v.filter((s): s is string => typeof s === "string") : [];

export function LearnerPreviewCard({ version, byline, lesson, guidanceNote, video, readingImages, onReloadImages }: {
  version: PreviewVersion;
  byline: string;
  /** One lesson of a course, by id (the hub shows its title; the deletion step adds a "Xem trước" button). */
  lesson: (id: string) => ReactNode;
  /** The sentence about the expert label of a course's guidance, when the caller knows it. */
  guidanceNote?: string;
  /** Replaces the plain video facts line (the deletion step shows a click-to-load player there). */
  video?: ReactNode;
  /** 5-minute links to a teacher's uploaded pictures, by media id; without them the pictures are only described. */
  readingImages?: Record<string, string>;
  onReloadImages?: () => void;
}) {
  if (version.kind === "reading_unit") return <ReadingUnitPreview unit={version.payload as unknown as ReadingUnitContent} images={readingImages} onReload={onReloadImages} />;
  const p = version.payload;
  const guidance = p.guidance && typeof p.guidance === "object" ? p.guidance as Record<string, unknown> : null;
  return <div className="owner-hub-card">
    <span className="mcy-tag">{previewKindLabel[version.kind]}</span><strong>{version.title}</strong><small>{byline}</small>
    {version.kind === "video_lesson" && <><p>{String(p.summary ?? "")}</p>{video ?? <p><small>{String(p.durationLabel ?? "")} · {p.orientation === "landscape" ? "khung ngang" : "khung dọc"} · YouTube {String(p.youtubeId ?? "")}</small></p>}</>}
    {version.kind === "course_group" && <><p>{String(p.summary ?? "")}</p><ol>{previewStrings(p.lessonIds).map(id => <li key={id}>{lesson(id)}</li>)}</ol>
      {guidance && <>{guidanceNote !== undefined && <p><small>{guidanceNote}</small></p>}
        <ul>{previewStrings(guidance.benefits).map(t => <li key={t}>{t}</li>)}</ul><ul>{previewStrings(guidance.cautions).map(t => <li key={t}>{t}</li>)}</ul></>}</>}
    {version.kind === "screen_text" && <dl>{Object.entries((p.entries ?? {}) as Record<string, string>).map(([k, t]) => <div key={k}><dt>{k}</dt><dd>{t}</dd></div>)}</dl>}
  </div>;
}
