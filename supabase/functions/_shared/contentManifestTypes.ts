// Shape of the public content snapshot. No imports on purpose: the learner app imports these types, and the Edge function that
// writes the file (contentPublication.ts) imports them too, so both sides agree on one definition.
export type PublishedLesson = {
  id: string; title: string; youtube_id: string; summary: string; duration: string; orientation: "portrait" | "landscape";
  visibility?: string; captions_verified: boolean; caption_languages: string[]; tags?: string[]; areas?: string[]; byline: string | null;
  /** Wave B3: the public reference of the teacher page behind the byline; present only when names are shown and the page is published. */
  teacher_ref?: string;
};
export type PublishedGroup = { id: string; title: string; summary: string; lesson_ids: string[]; guidance?: { reviewed: boolean; benefits: string[]; cautions: string[] }; byline: string | null; teacher_ref?: string };
/** Wave B3: a teacher page. Only the Owner-approved public profile text, the verify badge and the month of the latest accepted
 * certificate; never an account id, email, contact link, certificate detail or internal note. */
export type PublishedTeacher = {
  ref: string; name: string; tagline: string; story: string; style: string; suited_for: string; cautions: string;
  years_teaching: number | null; languages: string[]; expertise: string[]; intro_video_id: string | null; verified: boolean; verified_month: string | null;
  /** Wave B4: the Owner-approved portrait, a random file name in the public bucket teacher-public; null shows the initial. */
  portrait: string | null;
};
export type PublishedScreens = Partial<Record<"vi-VN" | "en-US", Record<string, string>>>;
export type ContentManifest = {
  v: 1; generated_at: string;
  display: { discover_order: string[]; policies: { show_teacher_names: boolean; ai_image_label: boolean }; editors_choice: string[] };
  groups: PublishedGroup[]; lessons: PublishedLesson[];
  // Teacher pages (wave B3); absent when teacher names are switched off or no shown content links to a published teacher page.
  teachers?: PublishedTeacher[];
  // Replacement texts for the unlocked screen keys only (screenTextKeys.ts); absent means the app's own text.
  screens?: PublishedScreens;
};
