// Slice C2/C3 (plan section 2): a certificate picture is shrunk to at most 1600 px on the long edge and encoded again as JPEG in the teacher's
// own browser, which drops location and device data (EXIF). A PDF cannot be encoded again, so it is passed on untouched and the form warns about
// metadata. Nothing is read or sent anywhere here; the result is the file the teacher then uploads.
export const certificateImageMaxEdge = 1600;
export const certificateJpegQuality = 0.88;

export type PreparedFile = { file: File; reencoded: boolean } | { problem: "unreadable_image" };

/** Output size for an image of this size: unchanged when it already fits, otherwise scaled so the long edge is the maximum. */
export function fittedSize(width: number, height: number, maxEdge = certificateImageMaxEdge): { width: number; height: number } {
  const longEdge = Math.max(width, height);
  if (longEdge <= maxEdge) return { width, height };
  const scale = maxEdge / longEdge;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export const loadImage = (file: Blob) => new Promise<HTMLImageElement>((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
  image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("unreadable_image")); };
  image.src = url;
});

export async function prepareCertificateFile(file: File): Promise<PreparedFile> {
  if (file.type === "application/pdf") return { file, reencoded: false };
  if (file.type !== "image/jpeg" && file.type !== "image/png") return { file, reencoded: false };
  try {
    const image = await loadImage(file);
    const { width, height } = fittedSize(image.naturalWidth, image.naturalHeight);
    if (!width || !height) return { problem: "unreadable_image" };
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return { problem: "unreadable_image" };
    context.fillStyle = "#ffffff";                                   // a PNG with transparency becomes white, not black, in JPEG
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", certificateJpegQuality));
    if (!blob || blob.size < 1) return { problem: "unreadable_image" };
    const name = file.name.replace(/\.[A-Za-z0-9]+$/, "") || "certificate";
    return { file: new File([blob], `${name}.jpg`, { type: "image/jpeg" }), reencoded: true };
  } catch { return { problem: "unreadable_image" }; }
}
