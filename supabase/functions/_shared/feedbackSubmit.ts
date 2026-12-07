// E4 user feedback, the public submit path (Edge function `mcy-feedback`, verify_jwt = false so guests can send; plan
// plans/active/2026-12-08-feedback-backend-1b.md). Nothing here trusts the caller:
// - Signed in or guest is decided by the Authorization header alone. A Bearer token is verified with the auth server; a token that
//   does not verify is refused (401), never quietly treated as a guest. The account id always comes from the verified token.
// - Strict body shape (unknown fields refused), small bounded body, app origins only (same list as invite-open).
// - The caller's IP is hashed here (sha256 of a fixed prefix and the address) and only that digest goes to the database, which
//   hashes it again with a salt that is deleted after its day. The raw address is never logged, stored or returned.
// - Limits, cleaning and the contact/context switches are enforced again in the database (public.mcy_feedback_submit).
// Behind Supabase the client address is the first entry of X-Forwarded-For (the platform's edge sets it); with no usable address the
// request falls into one shared "unknown" bucket with the strict guest cap.

import {
  checkFeedbackBody, FEEDBACK_APP_VERSION, FEEDBACK_CONTEXT_KEYS, FEEDBACK_LIMITS, FEEDBACK_LOCALE, FEEDBACK_SCREEN_HINT,
  FEEDBACK_SUBMISSION_KEYS, FEEDBACK_UUID, type FeedbackSubmitError, isFeedbackKind, readFeedbackReceipt,
} from "./feedbackContract.ts";

export type FeedbackServer = {
  rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>;
  auth: {
    getUser(token: string): PromiseLike<{ data: { user: { id?: string | null } | null }; error: unknown | null }>;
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
const IPV6 = /^[0-9a-f:.]{2,45}$/;

/** The caller's address: the first X-Forwarded-For entry when it is a plain IPv4 or IPv6 address, otherwise null ("unknown"). */
export function clientIpFrom(requestHeaders: Headers): string | null {
  const first = (requestHeaders.get("X-Forwarded-For") ?? "").split(",")[0].trim().toLowerCase();
  if (!first || first.length > 45) return null;
  if (IPV4.test(first)) return first;
  if (first.indexOf(":") !== -1 && IPV6.test(first) && (first.match(/:/g) ?? []).length >= 2) return first;
  return null;
}

/** Hex sha256 of "mcy-feedback-ip:" and the address; the database salts and hashes this again. */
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
  // The guest-wide daily cap answers like a personal limit, so the reply never says how busy the service is.
  if (code === "PT429") return { status: 429, error: "feedback_rate_limited" };
  if (code === "PT409") return { status: 409, error: "feedback_request_conflict" };
  if (code === "42501") return message === "account_blocked" ? { status: 403, error: "account_blocked" } : { status: 401, error: "authentication_invalid" };
  if (code === "22023") return { status: 400, error: forwarded.has(message) ? message as FeedbackSubmitError : "invalid_request" };
  return { status: 503, error: "unavailable" };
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
      if (token !== null) {
        const { data, error } = await server.auth.getUser(token);
        const id = data?.user?.id;
        if (error || typeof id !== "string" || !FEEDBACK_UUID.test(id)) return json(401, { error: "authentication_invalid" });
        actor = id;
      }
      if (!actor && submission.allowContact) return json(400, { error: "contact_requires_account" });
      // Accounts are limited per account; only guests need the address digest.
      const ip = actor ? null : clientIpFrom(request.headers);
      const ipDigest = ip ? await digestIp(ip) : null;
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
