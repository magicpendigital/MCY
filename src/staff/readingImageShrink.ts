import { fittedSize } from "./certificateImage.ts";
import { readingImageLimits } from "../../supabase/functions/_shared/readingImageContract.ts";

// BD-6: the picture is shrunk in the teacher's own browser to a small JPEG (long edge 1600 px, under 400 KB). Drawing it on a canvas keeps
// only the pixels, so place and device data (EXIF) never leave the phone; the server still refuses any file that carries metadata.
export const readingImagePickMimes = ["image/jpeg", "image/png", "image/webp"];
export const readingImageMaxEdge = 1600;
const edges = [readingImageMaxEdge, 1280, 1024, 800];
const qualities = [0.85, 0.75, 0.65, 0.55];

export type Shrunk = { blob: Blob; width: number; height: number } | { problem: "type" | "unreadable" | "too_big" };

const loadImage = (file: File) => new Promise<HTMLImageElement>((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
  image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("unreadable")); };
  image.src = url;
});

export async function shrinkReadingImage(file: File): Promise<Shrunk> {
  if (!readingImagePickMimes.includes(file.type)) return { problem: "type" };
  try {
    const image = await loadImage(file);
    if (!image.naturalWidth || !image.naturalHeight) return { problem: "unreadable" };
    for (const edge of edges) {
      const { width, height } = fittedSize(image.naturalWidth, image.naturalHeight, edge);
      const canvas = document.createElement("canvas");
      canvas.width = width; canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) return { problem: "unreadable" };
      context.fillStyle = "#ffffff"; context.fillRect(0, 0, width, height); // transparent PNG parts become white, not black
      context.drawImage(image, 0, 0, width, height);
      for (const quality of qualities) {
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
        if (blob && blob.size >= 1 && blob.size <= readingImageLimits.maxBytes) return { blob, width, height };
      }
    }
    return { problem: "too_big" };
  } catch { return { problem: "unreadable" }; }
}
