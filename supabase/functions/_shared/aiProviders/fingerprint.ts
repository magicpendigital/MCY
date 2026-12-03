// Key fingerprint (plan section 6, "Xác nhận riêng tư theo nhà cung cấp"): the first 12 hex characters of the SHA-256
// of the key, computed by Edge at run time. An Owner acknowledgement is bound to it, so changing the key voids the old
// acknowledgement (for Gemini: both the privacy and the paid-tier/no-logs acknowledgement). The key itself is never
// stored, logged or returned; only this short digest is.
export const KEY_FINGERPRINT_LENGTH = 12;

export async function keyFingerprint(apiKey: string): Promise<string> {
  if (typeof apiKey !== "string" || !apiKey.trim()) throw new Error("ai_key_missing");
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(apiKey)));
  let hex = "";
  for (const byte of digest) hex += byte.toString(16).padStart(2, "0");
  return hex.slice(0, KEY_FINGERPRINT_LENGTH);
}

export function isKeyFingerprint(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{12}$/.test(value);
}
