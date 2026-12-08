// "Chép email" (plan plans/active/2026-12-09-owner-copy-contact.md, R3 personal data export): the answer shape shared by the
// migration 20261209090000_owner_contact_copy_audit.sql (LOCAL DRAFT), the owner-control-plane actions
// `early_access_copy_contact` and `owner_feedback_copy_contact`, and the Owner screen (src/staff/ownerContactCopy.ts).
// No imports, so Deno, Vite and the Node tests all load it; nothing here may use an API that iOS 15.0 Safari lacks (INC-001).
// The database returns an email only with the learner's consent and writes one audit row in the same transaction; this reader
// only refuses an answer that does not look like that (the Edge then answers 503 and the screen shows nothing).

export const CONTACT_COPY_SOURCES = ["program_member", "feedback"] as const;
export type ContactCopySource = typeof CONTACT_COPY_SOURCES[number];
export type ContactCopy = { source: ContactCopySource; id: string; email: string; copied_at: string };

/** Same numbers as the database (per Owner, rolling 24 hours; email length like private.mcy_feedback.contact_email). */
export const CONTACT_COPY_LIMITS = { perDay: 200, emailMin: 3, emailMax: 320 } as const;

// ISO time as Postgres writes a timestamptz into jsonb (checked by shape, not Date.parse, which differs between engines).
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:\d{2})?)$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// One "@", no whitespace, no control or invisible format characters: what an account email can be, nothing that could hide text.
const EMAIL = /^[^\s@\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff]+@[^\s@\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff]+$/;

export function isContactCopyEmail(value: unknown): value is string {
  return typeof value === "string" && value.length >= CONTACT_COPY_LIMITS.emailMin && value.length <= CONTACT_COPY_LIMITS.emailMax
    && EMAIL.test(value);
}

/** The copy answer for exactly the source and id that were asked for, or null. Keys outside the contract are refused. */
export function readContactCopy(data: unknown, source: ContactCopySource, id: string): ContactCopy | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const row = data as Record<string, unknown>;
  const keys = Object.keys(row).sort().join(",");
  if (keys !== "copied_at,email,id,source") return null;
  if (row.source !== source || typeof row.id !== "string" || row.id.toLowerCase() !== id.toLowerCase() || !UUID.test(row.id.toLowerCase())) return null;
  if (!isContactCopyEmail(row.email)) return null;
  if (typeof row.copied_at !== "string" || !TIME.test(row.copied_at)) return null;
  return { source, id: row.id.toLowerCase(), email: row.email, copied_at: row.copied_at };
}
