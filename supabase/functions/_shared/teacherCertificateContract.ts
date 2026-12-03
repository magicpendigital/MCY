// Wave B, slice B2: the certificate fields, shared by the Edge function and the staff UI. The database repeats every rule.
export const certificateConsentVersion = "teacher-certificate-2026-12-03";
export const certificateMimes = ["image/jpeg", "image/png", "application/pdf"] as const;
export const certificateMaxBytes = 10 * 1024 * 1024;
export type CertificateFields = { title: string; issuer: string; issuedYear: number; verifyUrl: string };

const line = (v: unknown, max: number) => typeof v === "string" && v.length >= 1 && v.length <= max && v === v.trim()
  && !/[<>]/.test(v) && !/[\u0001-\u001f\u007f]/.test(v);
export const certificateHttpsUrl = /^https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(\/[^\s<>"]*)?$/;

export function validCertificate(fields: unknown, now = new Date()): fields is CertificateFields {
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) return false;
  const f = fields as Record<string, unknown>;
  if (Object.keys(f).some(k => !["title", "issuer", "issuedYear", "verifyUrl"].includes(k))) return false;
  return line(f.title, 120) && line(f.issuer, 120) && Number.isInteger(f.issuedYear) && (f.issuedYear as number) >= 1950
    && (f.issuedYear as number) <= now.getUTCFullYear() && typeof f.verifyUrl === "string"
    && (f.verifyUrl === "" || (f.verifyUrl.length <= 300 && certificateHttpsUrl.test(f.verifyUrl)));
}

export const validUpload = (mime: unknown, size: unknown) => typeof mime === "string" && (certificateMimes as readonly string[]).includes(mime)
  && Number.isInteger(size) && (size as number) >= 1 && (size as number) <= certificateMaxBytes;

// Slice C2 (Owner 2/12): the teacher's per-certificate choice to show it on the teacher page. The database repeats every rule
// (supabase/migrations/20261202163418_teacher_certificates_public.sql); this file adds no behaviour the database lacks.
export const certificatePublicConsentVersion = "teacher-certificate-public-2026-12-03";
export const certificatePublicBucket = "teacher-certificates-public";
export const certificatePublicSources = ["original", "redacted"] as const;
export type CertificatePublicSource = (typeof certificatePublicSources)[number];
/** The public file name: random, never the account or certificate id. The extension follows the file type. */
export const certificatePublicName = /^[0-9a-f]{32}\.(jpg|png|pdf)$/;
/** Private paths in teacher-private: the original (certificates/<teacher>/<certificate>) and the covered copy (…/r-<uuid>). */
export const certificateOriginalPath = /^certificates\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/;
export const certificateRedactedPath = /^certificates\/[0-9a-f-]{36}\/r-[0-9a-f-]{36}$/;
export const certificatePublicMax = 5;
export const certificatePublicCleanupBatch = 20;
export const certificatePublicStates = ["unavailable", "off", "blocked", "waiting_owner", "profile_not_shown", "shown", "copying"] as const;
export type CertificatePublicState = (typeof certificatePublicStates)[number];

export const publicMimeOfName = (name: string) => name.endsWith(".pdf") ? "application/pdf" : name.endsWith(".png") ? "image/png" : "image/jpeg";
/** The first bytes a file of that type must start with; Storage metadata alone is not trusted before a file becomes public. */
export function matchesFileSignature(mime: string, head: Uint8Array): boolean {
  const at = (...bytes: number[]) => bytes.every((b, i) => head[i] === b);
  if (mime === "application/pdf") return at(0x25, 0x50, 0x44, 0x46, 0x2d);   // %PDF-
  if (mime === "image/png") return at(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
  if (mime === "image/jpeg") return at(0xff, 0xd8, 0xff);
  return false;
}

/** What the teacher and the Owner see about one certificate's public choice. Never a file path. block_note is the Owner's note to the teacher. */
export type PublicCertificateItem = {
  certificate_id: string; state: CertificatePublicState; show: boolean; source: CertificatePublicSource; blocked: boolean; block_note: string;
  consent_version: string | null; consented_at: string | null; redacted: { ready: boolean; mime: string | null; size_bytes: number | null };
  line: { title: string; issuer: string; year: number; month_seen: string | null; verify_url: string | null; kind: "image" | "pdf" };
};
const uuidShape = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Rebuilds the list key by key from what the database returned; an entry that is not exactly this shape makes the whole list unusable. */
export function readPublicItems(raw: unknown): PublicCertificateItem[] | null {
  if (!Array.isArray(raw) || raw.length > 200) return null;
  const out: PublicCertificateItem[] = [];
  for (const r of raw) {
    if (!isPlain(r) || !isPlain(r.line) || !isPlain(r.redacted)) return null;
    const l = r.line, d = r.redacted;
    if (typeof r.certificate_id !== "string" || !uuidShape.test(r.certificate_id) || !(certificatePublicStates as readonly string[]).includes(r.state as string)
      || typeof r.show !== "boolean" || typeof r.blocked !== "boolean" || typeof r.block_note !== "string" || !(r.source === "original" || r.source === "redacted")
      || !(r.consent_version === null || typeof r.consent_version === "string") || !(r.consented_at === null || typeof r.consented_at === "string")
      || typeof d.ready !== "boolean" || !(d.mime === null || typeof d.mime === "string") || !(d.size_bytes === null || Number.isInteger(d.size_bytes))
      || typeof l.title !== "string" || typeof l.issuer !== "string" || !Number.isInteger(l.year) || !(l.month_seen === null || typeof l.month_seen === "string")
      || !(l.verify_url === null || l.verify_url === undefined || typeof l.verify_url === "string") || !(l.kind === "image" || l.kind === "pdf")) return null;
    out.push({
      certificate_id: r.certificate_id, state: r.state as CertificatePublicState, show: r.show, source: r.source, blocked: r.blocked, block_note: r.block_note,
      consent_version: (r.consent_version ?? null) as string | null, consented_at: (r.consented_at ?? null) as string | null,
      redacted: { ready: d.ready, mime: (d.mime ?? null) as string | null, size_bytes: (d.size_bytes ?? null) as number | null },
      line: { title: l.title, issuer: l.issuer, year: l.year as number, month_seen: (l.month_seen ?? null) as string | null, verify_url: typeof l.verify_url === "string" ? l.verify_url : null, kind: l.kind },
    });
  }
  return out;
}

export type CertificateBadge = { on: boolean; accepted: number; profile_approved: boolean };
// Why the verify badge is on or off, in the words the teacher and the Owner both see.
export function badgeLine(badge: CertificateBadge): string {
  if (badge.on) return `Nhãn xác minh đang bật: ${badge.accepted} chứng chỉ đã được nhận và hồ sơ đã được duyệt.`;
  if (badge.accepted > 0) return "Nhãn xác minh đang tắt: đã có chứng chỉ được nhận nhưng hồ sơ chưa có bản được duyệt.";
  return badge.profile_approved ? "Nhãn xác minh đang tắt: chưa có chứng chỉ nào được Owner nhận." : "Nhãn xác minh đang tắt: cần ít nhất một chứng chỉ được nhận và hồ sơ được duyệt.";
}
