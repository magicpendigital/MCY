// E4 user feedback, the public submit path (Edge function `mcy-feedback`, verify_jwt = false so guests can send; plan
// plans/active/2026-12-08-feedback-backend-1b.md). Nothing here trusts the caller:
// - Signed in or guest is decided by the Authorization header alone. A Bearer token is verified with the auth server; a token that
//   does not verify is refused (401), never quietly treated as a guest. The account id always comes from the verified token.
// - Strict body shape (unknown fields refused), small bounded body, app origins only (same list as invite-open).
// - The caller's IP is reduced to a limit key (an IPv4 address as is, an IPv6 address by its /64 prefix, since one subscriber usually
//   holds a whole /64) and hashed here (sha256 of a fixed prefix and the key); only that digest goes to the database, which hashes it
//   again with a salt that is deleted after its day. The raw address is never logged, stored or returned.
// - Supabase anonymous users (user.is_anonymous) are limited like guests (address digest, no contact email); the database checks
//   auth.users.is_anonymous itself.
// - Limits, cleaning and the contact/context switches are enforced again in the database (public.mcy_feedback_submit).
// Which X-Forwarded-For entry is the caller is decided in forwardedClientEntry alone. It reads the FIRST entry today; whether the
// Supabase platform appends the real address after a client-supplied (forgeable) header is NOT verified: an E5 staging precondition
// (plan section 11) sends a forged X-Forwarded-For and reads what the function receives, and if the platform appends, that function
// changes to the platform-added entry. With no usable address the request falls into one shared "unknown" bucket with the guest cap.

import {
  checkFeedbackBody, FEEDBACK_APP_VERSION, FEEDBACK_CONTEXT_KEYS, FEEDBACK_LIMITS, FEEDBACK_LOCALE, FEEDBACK_SCREEN_HINT,
  FEEDBACK_SUBMISSION_KEYS, FEEDBACK_UUID, type FeedbackSubmitError, isFeedbackKind, readFeedbackReceipt,
} from "./feedbackContract.ts";

export type FeedbackServer = {
  rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>;
  auth: {
    getUser(token: string): PromiseLike<{
      data: { user: { id?: string | null; is_anonymous?: boolean | null } | null } | null;
      error: { status?: number; name?: string; message?: string } | null;
    }>;
  };
};

export type FeedbackDependencies = {
  server(): FeedbackServer;
  readJson(request: Request, maxBytes: number): Promise<unknown>;
  isBodyTooLarge(error: unknown): boolean;
  isBodyTimeout(error: unknown): boolean;
};

const EXACT_ORIGINS = new Set(["https://motchutyoga.magicpendigital.com", "https://localhost", "capacitor://localhost"]);
const PATTERN_ORIGINS = [
  /^https:\/\/mcy(?:-[a-z0-9-]+)?-magicpens-projects\.vercel\.app$/,
  /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/,
];

export function allowedFeedbackOrigin(origin: string | null): boolean {
  if (!origin) return false;
  return EXACT_ORIGINS.has(origin) || PATTERN_ORIGINS.some(pattern => pattern.test(origin));
}

function headers(origin: string | null): Record<string, string> {
  const base: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  };
  if (origin && allowedFeedbackOrigin(origin)) {
    base["Access-Control-Allow-Origin"] = origin;
    base["Access-Control-Allow-Headers"] = "authorization, content-type, apikey, x-client-info";
    base["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    base["Access-Control-Max-Age"] = "86400";
  }
  return base;
}

const IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
const HEXTET = /^[0-9a-f]{1,4}$/;

/**
 * THE one place that says which X-Forwarded-For entry is the caller. Today: the first entry. If the E5 staging check shows that the
 * platform appends the real address after a client-supplied header, return the platform-added entry here instead (for an appended
 * address: the last entry, `entries[entries.length - 1]`).
 */
export function forwardedClientEntry(forwardedFor: string): string {
  const entries = forwardedFor.split(",");
  return entries[0].trim();
}

/** Eight 16-bit groups of an IPv6 address ("::" expanded, a trailing dotted IPv4 allowed), or null when it is not one. */
function ipv6Groups(address: string): number[] | null {
  let text = address;
  const lastColon = text.lastIndexOf(":");
  if (lastColon === -1) return null;
  const tail = text.slice(lastColon + 1);
  if (tail.indexOf(".") !== -1) {
    if (!IPV4.test(tail)) return null;
    const o = tail.split(".").map(Number);
    text = `${text.slice(0, lastColon + 1)}${((o[0] << 8) | o[1]).toString(16)}:${((o[2] << 8) | o[3]).toString(16)}`;
  }
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const read = (part: string): number[] | null => {
    if (part === "") return [];
    const groups: number[] = [];
    for (const group of part.split(":")) {
      if (!HEXTET.test(group)) return null;
      groups.push(parseInt(group, 16));
    }
    return groups;
  };
  const left = read(halves[0]);
  const right = halves.length === 2 ? read(halves[1]) : [];
  if (!left || !right) return null;
  if (halves.length === 1) return left.length === 8 ? left : null;
  const missing = 8 - left.length - right.length;
  if (missing < 1) return null;
  const zeros: number[] = [];
  for (let i = 0; i < missing; i++) zeros.push(0);
  return left.concat(zeros, right);
}

/**
 * The limit key of the caller, or null ("unknown" bucket): an IPv4 address as written; an IPv6 address as its /64 prefix
 * ("2001:db8:1:2::/64"), so the addresses one subscriber rotates through share one bucket; an IPv4-mapped IPv6 address as its IPv4.
 */
export function clientAddressKey(requestHeaders: Headers): string | null {
  const entry = forwardedClientEntry(requestHeaders.get("X-Forwarded-For") ?? "").toLowerCase();
  if (!entry || entry.length > 45) return null;
  if (IPV4.test(entry)) return entry;
  const groups = ipv6Groups(entry);
  if (!groups) return null;
  if (groups[0] === 0 && groups[1] === 0 && groups[2] === 0 && groups[3] === 0 && groups[4] === 0 && groups[5] === 0xffff) {
    return [groups[6] >> 8, groups[6] & 255, groups[7] >> 8, groups[7] & 255].join(".");
  }
  return `${groups.slice(0, 4).map(group => group.toString(16)).join(":")}::/64`;
}

/** Hex sha256 of "mcy-feedback-ip:" and the limit key; the database salts and hashes this again. */
export async function digestIp(ip: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`mcy-feedback-ip:${ip}`));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

type Parsed = {
  requestId: string; kind: string; body: string; includeContext: boolean; allowContact: boolean;
  screen: string | null; appVersion: string | null; locale: string | null;
};

/** The submission exactly as the contract says, or an error code. Context fields are read only when includeContext is true. */
export function parseFeedbackSubmission(payload: unknown): { ok: true; value: Parsed } | { ok: false; error: FeedbackSubmitError } {
  const invalid = { ok: false as const, error: "invalid_request" as const };
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return invalid;
  const record = payload as Record<string, unknown>;
  if (Object.keys(record).some(key => (FEEDBACK_SUBMISSION_KEYS as readonly string[]).indexOf(key) === -1)) return invalid;
  const { requestId, kind, body, includeContext, context, allowContact } = record;
  if (typeof requestId !== "string" || !FEEDBACK_UUID.test(requestId) || !isFeedbackKind(kind)
    || typeof includeContext !== "boolean" || typeof allowContact !== "boolean") return invalid;
  let screen: string | null = null, appVersion: string | null = null, locale: string | null = null;
  if (context !== undefined) {
    if (!includeContext || !context || typeof context !== "object" || Array.isArray(context)) return invalid;
    const fields = context as Record<string, unknown>;
    if (Object.keys(fields).some(key => (FEEDBACK_CONTEXT_KEYS as readonly string[]).indexOf(key) === -1)) return invalid;
    const pick = (value: unknown, pattern: RegExp): string | null | false =>
      value === undefined || value === null ? null : typeof value === "string" && pattern.test(value) ? value : false;
    const s = pick(fields.screen, FEEDBACK_SCREEN_HINT), v = pick(fields.appVersion, FEEDBACK_APP_VERSION), l = pick(fields.locale, FEEDBACK_LOCALE);
    if (s === false || v === false || l === false) return invalid;
    screen = s; appVersion = v; locale = l;
  }
  const checked = checkFeedbackBody(body);
  if (!checked.ok) return { ok: false, error: checked.error };
  return { ok: true, value: { requestId, kind, body: checked.body, includeContext, allowContact, screen, appVersion, locale } };
}

const forwarded = new Set(["feedback_body_empty", "feedback_body_too_long", "contact_requires_account"]);
/** Database error to a stable public code; nothing else of the database answer is echoed. */
export function feedbackSubmitFailure(error: { code?: string; message?: string } | null): { status: number; error: FeedbackSubmitError } {
  const code = error?.code, message = error?.message ?? "";
  // The guest-wide and account-wide daily caps answer like a personal limit, so the reply never says how busy the service is.
  if (code === "PT429") return { status: 429, error: "feedback_rate_limited" };
  if (code === "PT409") return { status: 409, error: "feedback_request_conflict" };
  if (code === "42501") return message === "account_blocked" ? { status: 403, error: "account_blocked" } : { status: 401, error: "authentication_invalid" };
  if (code === "22023") return { status: 400, error: forwarded.has(message) ? message as FeedbackSubmitError : "invalid_request" };
  return { status: 503, error: "unavailable" };
}

/**
 * The token's account, "invalid" (the auth server refused it: a 4xx answer, or no usable user) or "unavailable" (the auth server
 * could not be asked: a thrown call, a retryable fetch error, status 0 or 5xx). Only "invalid" becomes 401; the client retries the
 * other.
 */
export async function verifyToken(server: FeedbackServer, token: string): Promise<{ id: string; anonymous: boolean } | "invalid" | "unavailable"> {
  let answer: Awaited<ReturnType<FeedbackServer["auth"]["getUser"]>>;
  try {
    answer = await server.auth.getUser(token);
  } catch {
    return "unavailable";
  }
  const error = answer?.error;
  if (error) {
    const status = typeof error.status === "number" ? error.status : 0;
    if (error.name === "AuthRetryableFetchError" || status < 400 || status >= 500) return "unavailable";
    return "invalid";
  }
  const user = answer?.data?.user;
  const id = user?.id;
  if (typeof id !== "string" || !FEEDBACK_UUID.test(id)) return "invalid";
  return { id, anonymous: user?.is_anonymous === true };
}

export function createFeedbackHandler(dependencies: FeedbackDependencies) {
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get("Origin");
    const json = (status: number, body: Record<string, unknown>) =>
      new Response(JSON.stringify(body), { status, headers: headers(origin) });

    if (!allowedFeedbackOrigin(origin)) return json(403, { error: "origin_not_allowed" });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: headers(origin) });
    if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") ?? "")) {
      return json(415, { error: "unsupported_media_type" });
    }

    // Signed in or guest, before the body is read: a header that is present must be a Bearer token that verifies.
    const authorization = request.headers.get("Authorization");
    let token: string | null = null;
    if (authorization !== null) {
      const match = /^Bearer\s+([A-Za-z0-9._~+/-]+=*)$/i.exec(authorization.trim());
      if (!match) return json(401, { error: "authentication_invalid" });
      token = match[1];
    }

    let payload: unknown;
    try {
      payload = await dependencies.readJson(request, FEEDBACK_LIMITS.submitMaxBytes);
    } catch (error) {
      if (dependencies.isBodyTooLarge(error)) return json(413, { error: "request_too_large" });
      if (dependencies.isBodyTimeout(error)) return json(408, { error: "request_timeout" });
      return json(400, { error: "invalid_request" });
    }
    const parsed = parseFeedbackSubmission(payload);
    if (!parsed.ok) return json(400, { error: parsed.error });
    const submission = parsed.value;

    try {
      const server = dependencies.server();
      let actor: string | null = null;
      let anonymous = false;
      if (token !== null) {
        const verified = await verifyToken(server, token);
        if (verified === "unavailable") return json(503, { error: "unavailable" });
        if (verified === "invalid") return json(401, { error: "authentication_invalid" });
        actor = verified.id;
        anonymous = verified.anonymous;
      }
      const guestLimited = actor === null || anonymous;
      if (guestLimited && submission.allowContact) return json(400, { error: "contact_requires_account" });
      // Accounts are limited per account; guests and anonymous users by the address digest.
      const key = guestLimited ? clientAddressKey(request.headers) : null;
      const ipDigest = key ? await digestIp(key) : null;
      const { data, error } = await server.rpc("mcy_feedback_submit", {
        p_actor: actor,
        p_request_id: submission.requestId,
        p_kind: submission.kind,
        p_body: submission.body,
        p_include_context: submission.includeContext,
        p_screen_hint: submission.includeContext ? submission.screen : null,
        p_app_version: submission.includeContext ? submission.appVersion : null,
        p_locale: submission.includeContext ? submission.locale : null,
        p_allow_contact: submission.allowContact,
        p_ip_digest: ipDigest,
      });
      if (error) {
        const failure = feedbackSubmitFailure(error);
        return json(failure.status, { error: failure.error });
      }
      const receipt = readFeedbackReceipt(data);
      if (!receipt) return json(503, { error: "unavailable" });
      return json(receipt.duplicate ? 200 : 201, { ok: true, receipt });
    } catch {
      return json(503, { error: "unavailable" });
    }
  };
}
