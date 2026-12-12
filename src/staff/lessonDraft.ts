import { blankLabels, validLabelForm, type LabelForm } from "./lessonLabels.ts";

// The lesson form and the draft kept on this device. CL3 (Owner 13/12) added the step "Nhãn" (3) between "Nội dung" and "Xem", so a
// lesson has five steps. A draft saved before that has no `labels` and four steps: it is read as a draft whose old steps 3 and 4
// are now 4 and 5, with no label chosen yet, so nobody loses work after the update.
export type LessonForm = { id: string | null; seq: number; title: string; youtubeId: string; summary: string; duration: string; orientation: "portrait" | "landscape"; tags: string; areas: string[]; labels: LabelForm };
export type LessonStep = 1 | 2 | 3 | 4 | 5;
export const LABEL_STEP: LessonStep = 3;
export const blankLesson: LessonForm = { id: null, seq: 0, title: "", youtubeId: "", summary: "", duration: "", orientation: "landscape", tags: "", areas: [], labels: blankLabels() };
export type LocalLesson = { form: LessonForm; step: LessonStep; at: string };
type StoredLesson = Omit<LocalLesson, "form"> & { form: Omit<LessonForm, "labels"> & { labels?: LabelForm } };

export const validLocalLesson = (v: unknown): v is StoredLesson => {
  const d = v as StoredLesson;
  if (!d || typeof d !== "object" || !d.form || typeof d.form !== "object") return false;
  const legacy = d.form.labels === undefined;
  return typeof d.form.title === "string" && typeof d.form.youtubeId === "string" && typeof d.form.summary === "string" && typeof d.form.duration === "string"
    && Array.isArray(d.form.areas) && typeof d.at === "string" && [1, 2, 3, 4, 5].includes(d.step) && (legacy ? d.step <= 4 : validLabelForm(d.form.labels));
};
/** Brings a stored draft (old four-step or new five-step) to the current form. */
export const upgradeLocalLesson = (d: StoredLesson): LocalLesson => d.form.labels !== undefined
  ? { ...d, form: { ...d.form, labels: d.form.labels } }
  : { ...d, step: d.step >= 3 ? (d.step + 1) as LessonStep : d.step, form: { ...d.form, labels: blankLabels() } };
