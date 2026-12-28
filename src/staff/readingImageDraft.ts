import { isTeacherImageEntry, readingImageKinds, readingImageLimits, type ReadingImageInput, type ReadingImageKind } from "../../supabase/functions/_shared/readingImageContract.ts";

// Pictures in a teacher's reading lesson, as the staff editor holds them (board BD-6). Pure rules only: the picture file is shrunk and
// sent by ReadingStepImages; the server builds the stored entry from database facts and repeats every check here.
export type ReadingImageDraft = { imageId: string; stepId: string; alt: string; caption: string; kind: ReadingImageKind | ""; rights: boolean; width: number; height: number };
export type ImageStep = { id: string; title?: string };

export const imageKindLabel: Record<ReadingImageKind, string> = { photo: "Ảnh chụp", drawing: "Tranh vẽ", ai: "Tạo bằng AI" };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The teacher pictures already stored in a version, in the order the lesson shows them (step by step, then media order). */
export function draftsFromMedia(payload: { media?: unknown; steps?: unknown }): ReadingImageDraft[] {
  const media = Array.isArray(payload.media) ? payload.media : [];
  const out: ReadingImageDraft[] = [];
  for (const m of media) {
    if (!isTeacherImageEntry(m)) continue;
    const e = m as Record<string, unknown>;
    if (typeof e.imageId !== "string" || !uuid.test(e.imageId) || typeof e.stepId !== "string") continue;
    const kind = (readingImageKinds as readonly unknown[]).includes(e.kind) ? e.kind as ReadingImageKind : "";
    out.push({ imageId: e.imageId, stepId: e.stepId, alt: typeof e.alt === "string" ? e.alt : "", caption: typeof e.caption === "string" ? e.caption : "", kind,
      rights: e.rights === "teacher_confirmed", width: Number(e.width) || 0, height: Number(e.height) || 0 });
  }
  return out;
}

export const imagesOfStep = (images: readonly ReadingImageDraft[], stepId: string) => images.filter(i => i.stepId === stepId);
export const canAddImage = (images: readonly ReadingImageDraft[], stepId: string) =>
  imagesOfStep(images, stepId).length < readingImageLimits.perStep && images.length < readingImageLimits.perLesson;

/** What the picture of one card still lacks, in the words shown under it. Empty means ready to save. */
export function imageProblem(image: ReadingImageDraft): string {
  const alt = image.alt.trim();
  if (alt.length < readingImageLimits.altMin) return "Hãy mô tả hình bằng lời (ít nhất 10 chữ) để người dùng đọc màn hình hiểu được.";
  if (alt.length > readingImageLimits.altMax || image.caption.length > readingImageLimits.captionMax) return "Mô tả hoặc chú thích dài quá giới hạn.";
  if (/[<>]/.test(image.alt + image.caption) || /(https?:|www\.)/i.test(image.alt + image.caption)) return "Không dán liên kết hoặc ký tự < > vào mô tả hình.";
  if (!image.kind) return "Hãy chọn hình này là ảnh chụp, tranh vẽ hay tạo bằng AI.";
  if (!image.rights) return "Hãy xác nhận bạn có quyền dùng hình này.";
  return "";
}

/** Pictures of steps that no longer exist are dropped; the editor asks before removing a step that has any. */
export const imagesForSteps = (images: readonly ReadingImageDraft[], steps: readonly ImageStep[]) => images.filter(i => steps.some(s => s.id === i.stepId));

/** The first problem of the whole list (a step label for the teacher), or "". */
export function imagesProblem(images: readonly ReadingImageDraft[], steps: readonly ImageStep[]): string {
  for (const image of imagesForSteps(images, steps)) {
    const message = imageProblem(image);
    if (message) return `Bước ${steps.findIndex(s => s.id === image.stepId) + 1}: ${message}`;
  }
  return "";
}

/** The full list a save asks for. The server decides the stored entry; it takes only these fields. */
export function toSaveImages(images: readonly ReadingImageDraft[], steps: readonly ImageStep[]): ReadingImageInput[] {
  const stepOrder = new Map(steps.map((s, i) => [s.id, i]));
  return imagesForSteps(images, steps)
    .map((image, index) => ({ image, index }))
    .sort((a, b) => (stepOrder.get(a.image.stepId)! - stepOrder.get(b.image.stepId)!) || (a.index - b.index))
    .map(({ image }) => ({ imageId: image.imageId, stepId: image.stepId, alt: image.alt.trim(), ...(image.caption.trim() ? { caption: image.caption.trim() } : {}),
      kind: image.kind as ReadingImageKind, rights: true as const }));
}

/** True when the picture list differs from the stored one (a new, removed, moved or re-described picture). */
export const imagesChanged = (before: readonly ReadingImageDraft[], after: readonly ReadingImageDraft[]) => {
  const key = (list: readonly ReadingImageDraft[]) => JSON.stringify(list.map(i => [i.imageId, i.stepId, i.alt.trim(), i.caption.trim(), i.kind, i.rights]));
  return key(before) !== key(after);
};

/** Moves a picture one place up or down inside its own step; the other steps' pictures keep their places. */
export function moveImage(images: readonly ReadingImageDraft[], imageId: string, by: -1 | 1): ReadingImageDraft[] {
  const at = images.findIndex(i => i.imageId === imageId);
  if (at < 0) return images.slice();
  const sibling = by === -1 ? findLast(images, at) : images.findIndex((i, n) => n > at && i.stepId === images[at].stepId);
  if (sibling < 0) return images.slice();
  const next = images.slice(); [next[at], next[sibling]] = [next[sibling], next[at]]; return next;
}
function findLast(images: readonly ReadingImageDraft[], before: number): number {
  for (let n = before - 1; n >= 0; n--) if (images[n].stepId === images[before].stepId) return n;
  return -1;
}
