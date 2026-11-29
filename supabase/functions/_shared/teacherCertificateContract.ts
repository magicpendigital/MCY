// Wave B, slice B2: the certificate fields, shared by the Edge function and the staff UI. The database repeats every rule.
export const certificateConsentVersion = "teacher-certificate-2026-11-29";
export const certificateMimes = ["image/jpeg", "image/png", "application/pdf"] as const;
export const certificateMaxBytes = 10 * 1024 * 1024;
export type CertificateFields = { title: string; issuer: string; issuedYear: number; verifyUrl: string };

const line = (v: unknown, max: number) => typeof v === "string" && v.length >= 1 && v.length <= max && v === v.trim()
  && !/[<>]/.test(v) && !/[\u0001-\u001f\u007f]/.test(v);
const httpsUrl = /^https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(\/[^\s<>"]*)?$/;

export function validCertificate(fields: unknown, now = new Date()): fields is CertificateFields {
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) return false;
  const f = fields as Record<string, unknown>;
  if (Object.keys(f).some(k => !["title", "issuer", "issuedYear", "verifyUrl"].includes(k))) return false;
  return line(f.title, 120) && line(f.issuer, 120) && Number.isInteger(f.issuedYear) && (f.issuedYear as number) >= 1950
    && (f.issuedYear as number) <= now.getUTCFullYear() && typeof f.verifyUrl === "string"
    && (f.verifyUrl === "" || (f.verifyUrl.length <= 300 && httpsUrl.test(f.verifyUrl)));
}

export const validUpload = (mime: unknown, size: unknown) => typeof mime === "string" && (certificateMimes as readonly string[]).includes(mime)
  && Number.isInteger(size) && (size as number) >= 1 && (size as number) <= certificateMaxBytes;

export type CertificateBadge = { on: boolean; accepted: number; profile_approved: boolean };
// Why the verify badge is on or off, in the words the teacher and the Owner both see.
export function badgeLine(badge: CertificateBadge): string {
  if (badge.on) return `Nhãn xác minh đang bật: ${badge.accepted} chứng chỉ đã được nhận và hồ sơ đã được duyệt.`;
  if (badge.accepted > 0) return "Nhãn xác minh đang tắt: đã có chứng chỉ được nhận nhưng hồ sơ chưa có bản được duyệt.";
  return badge.profile_approved ? "Nhãn xác minh đang tắt: chưa có chứng chỉ nào được Owner nhận." : "Nhãn xác minh đang tắt: cần ít nhất một chứng chỉ được nhận và hồ sơ được duyệt.";
}
