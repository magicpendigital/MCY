// Shape of the public content snapshot. No imports on purpose: the learner app imports these types, and the Edge function that
// writes the file (contentPublication.ts) imports them too, so both sides agree on one definition.
/** CL4 (plan 2026-12-14): the teacher-declared labels of a lesson the Owner switched on for Chút. Optional everywhere: an older file has none. */
export type PublishedLabels = { pace?: "slow" | "steady"; floorContact?: boolean; guidance?: "more" | "less"; intents?: string[]; energy?: string[]; contexts?: string[] };
export type PublishedLesson = {
  id: string; title: string; youtube_id: string; summary: string; duration: string; orientation: "portrait" | "landscape";
  visibility?: string; captions_verified: boolean; caption_languages: string[]; tags?: string[]; areas?: string[]; byline: string | null;
  /** Wave B3: the public reference of the teacher page behind the byline; present only when names are shown and the page is published. */
  teacher_ref?: string;
  /** CL4: only for lessons the Owner switched on for Chút; the learner app reads it to build Chút sequences. Never shown as a promise about the body. */
  labels?: PublishedLabels;
};
export type PublishedGroup = { id: string; title: string; summary: string; lesson_ids: string[]; guidance?: { reviewed: boolean; benefits: string[]; cautions: string[] }; byline: string | null; teacher_ref?: string };
/** Wave B3: a teacher page. Only the Owner-approved public profile text, the verify badge and the month of the latest accepted
 * certificate; never an account id, email, contact link or internal note. Certificate details appear only as `certificates` (slice C). */
export type PublishedTeacher = {
  ref: string; name: string; tagline: string; story: string; style: string; suited_for: string; cautions: string;
  years_teaching: number | null; languages: string[]; expertise: string[]; intro_video_id: string | null; verified: boolean; verified_month: string | null;
  /** Wave B4: the Owner-approved portrait, a random file name in the public bucket teacher-public; null shows the initial. */
  portrait: string | null;
  /** Slice C (Owner 2/12): certificates the teacher chose to show and the Owner accepted and did not block; at most 5, absent when none.
   * `file` is a random name in the public bucket teacher-certificates-public. Never an original path, Owner note, email or account id. */
  certificates?: PublishedCertificate[];
};
export type PublishedCertificate = { title: string; issuer: string; year: number; month_seen: string; verify_url?: string; file: string; kind: "image" | "pdf" };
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
