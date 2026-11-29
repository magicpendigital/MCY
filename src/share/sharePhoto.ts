// X1: the learner's own photo for the share card. Read on the device only,
// never uploaded. Remembered (as a small JPEG) only when the learner turns on
// "Nhớ ảnh này trên máy này"; cleared by "Bỏ ảnh", "Xóa tất cả" in Hành trình
// and account deletion. Also holds the small card preferences (mcy.share.v1).

import type { ShareBackground, ShareFormat, SharePhoto } from "./shareCard";

export const SHARE_PHOTO_KEY = "mcy.share.photo.v1";
export const SHARE_PREFS_KEY = "mcy.share.v1";
export const SHARE_PHOTO_MAX_BYTES = 15 * 1024 * 1024;
const WORKING_SIDE = 640;
const REMEMBER_SIDE = 320;

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image decode failed"));
    image.src = src;
  });
}

/** Centre square of the image, scaled down to at most `side` px. */
function squareCanvas(source: CanvasImageSource, width: number, height: number, side: number): HTMLCanvasElement {
  const crop = Math.min(width, height);
  const size = Math.max(1, Math.min(side, crop));
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d unavailable");
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(source, (width - crop) / 2, (height - crop) / 2, crop, crop, 0, 0, size, size);
  return canvas;
}

/** Reads a picked file into a small square canvas. Rejects for non-images, files over 15 MB, or undecodable images. */
export async function readSharePhoto(file: File): Promise<SharePhoto> {
  if (!file || file.size > SHARE_PHOTO_MAX_BYTES || (file.type && !file.type.startsWith("image/"))) {
    throw new Error("unsupported photo");
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!width || !height) throw new Error("empty image");
    const canvas = squareCanvas(image, width, height, WORKING_SIDE);
    return { source: canvas, width: canvas.width, height: canvas.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Keeps a 320 px JPEG copy on this device. Returns false when storage refuses. */
export function rememberSharePhoto(photo: SharePhoto): boolean {
  const store = storage();
  if (!store) return false;
  try {
    const small = squareCanvas(photo.source, photo.width, photo.height, REMEMBER_SIDE);
    store.setItem(SHARE_PHOTO_KEY, small.toDataURL("image/jpeg", 0.85));
    return true;
  } catch {
    return false;
  }
}

export function hasRememberedSharePhoto(): boolean {
  try {
    return Boolean(storage()?.getItem(SHARE_PHOTO_KEY));
  } catch {
    return false;
  }
}

export async function loadRememberedSharePhoto(): Promise<SharePhoto | null> {
  let data: string | null = null;
  try {
    data = storage()?.getItem(SHARE_PHOTO_KEY) ?? null;
  } catch {
    return null;
  }
  if (!data || !data.startsWith("data:image/")) return null;
  try {
    const image = await loadImage(data);
    const canvas = squareCanvas(image, image.naturalWidth || image.width, image.naturalHeight || image.height, REMEMBER_SIDE);
    return { source: canvas, width: canvas.width, height: canvas.height };
  } catch {
    return null;
  }
}

/** Removes the remembered photo (Bỏ ảnh, Xóa tất cả, account deletion). */
export function clearSharePhoto(): void {
  try {
    storage()?.removeItem(SHARE_PHOTO_KEY);
  } catch {
    // Nothing stored or storage blocked: nothing to clear.
  }
}

export type SharePrefs = { lastLineId: string | null; background: ShareBackground; format: ShareFormat };

export const DEFAULT_SHARE_PREFS: SharePrefs = { lastLineId: null, background: "ivory", format: "story" };

export function loadSharePrefs(): SharePrefs {
  try {
    const raw = storage()?.getItem(SHARE_PREFS_KEY);
    if (!raw) return { ...DEFAULT_SHARE_PREFS };
    const value = JSON.parse(raw) as Partial<SharePrefs>;
    return {
      lastLineId: typeof value.lastLineId === "string" && value.lastLineId.length <= 40 ? value.lastLineId : null,
      background: value.background === "forest" ? "forest" : "ivory",
      format: value.format === "post" ? "post" : "story",
    };
  } catch {
    return { ...DEFAULT_SHARE_PREFS };
  }
}

export function saveSharePrefs(prefs: SharePrefs): void {
  try {
    storage()?.setItem(SHARE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Preferences are a convenience; the card still works without them.
  }
}

/** Clears everything X1 keeps on the device (photo and preferences). */
export function clearShareData(): void {
  clearSharePhoto();
  try {
    storage()?.removeItem(SHARE_PREFS_KEY);
  } catch {
    // ignore
  }
}
