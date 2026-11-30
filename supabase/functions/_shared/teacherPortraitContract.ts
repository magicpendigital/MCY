// Wave B, slice B4: the portrait rules, shared by the Edge function, the staff page and the learner app. The database repeats them.
export const portraitConsentVersion = "teacher-portrait-2026-11-30";
/** The file the teacher picks, before the staff page crops and re-encodes it. */
export const portraitPickMaxBytes = 5 * 1024 * 1024;
export const portraitPickMimes = ["image/jpeg", "image/png"];
/** What is stored: a square JPEG of portraitSide pixels re-encoded in the browser, which also drops the photo metadata (EXIF, GPS). */
export const portraitMaxBytes = 1024 * 1024;
export const portraitSide = 512;
export const portraitPublicBucket = "teacher-public";
/** The public file name: random, never the account id. */
export const portraitPublicName = /^[0-9a-f]{32}\.jpg$/;

export const validPortraitUpload = (mime: unknown, size: unknown) => mime === "image/jpeg"
  && typeof size === "number" && Number.isInteger(size) && size >= 1 && size <= portraitMaxBytes;
