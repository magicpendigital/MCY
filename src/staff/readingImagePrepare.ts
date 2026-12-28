import { maxUploadBytes } from "../../supabase/functions/_shared/contentWorkspaceContract";
import { fittedSize, loadImage } from "./certificateImage";

// Board BD-6: a picture for a reading lesson is shrunk and encoded again as JPEG on the teacher's own device (which drops location and
// device data) until it is small enough to upload. The server reads the stored file again and applies the same limit.
export const readingImageTypes = ["image/jpeg", "image/webp"] as const;
const attempts: readonly (readonly [number, number])[] = [[1600, 0.86], [1600, 0.76], [1600, 0.66], [1280, 0.72], [1280, 0.6]];

export type PreparedImage = { file: File } | { problem: "type"; label: string } | { problem: "unreadable" | "too_large" };

export async function prepareReadingImage(file: File): Promise<PreparedImage> {
  if (!(readingImageTypes as readonly string[]).includes(file.type)) {
    const extension = /\.([A-Za-z0-9]{1,5})$/.exec(file.name)?.[1];
    return { problem: "type", label: (extension ?? file.type.split("/")[1] ?? "loại khác").toUpperCase() };
  }
  try {
    const image = await loadImage(file);
    const canvas = document.createElement("canvas");
    for (const [edge, quality] of attempts) {
      const { width, height } = fittedSize(image.naturalWidth, image.naturalHeight, edge);
      if (!width || !height) return { problem: "unreadable" };
      canvas.width = width; canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) return { problem: "unreadable" };
      context.fillStyle = "#ffffff";                                 // a transparent WebP becomes white, not black, in JPEG
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
      if (!blob || blob.size < 1) return { problem: "unreadable" };
      if (blob.size <= maxUploadBytes) return { file: new File([blob], "image.jpg", { type: "image/jpeg" }) };
    }
    return { problem: "too_large" };
  } catch { return { problem: "unreadable" }; }
}
