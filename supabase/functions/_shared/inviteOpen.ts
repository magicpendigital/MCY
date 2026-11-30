// X2b (plan 2026-11-30-x2-invite-open-count, Owner approved 30/11): the one public, write-only Edge path.
// Counts an invite-link opening anonymously: topic, entry kind (s1/s4) and the link's random 8-character code.
// No JWT (the Owner's exception of 30/11), so nothing here trusts the caller: strict shape, tiny body, app origins only,
// and the database function keeps its own limits (one row per code per 10 minutes, 2,000 rows per day).
// Nothing is logged and no IP, user agent or header is stored. The answer never says whether a row was written.

export type InviteOpenServer = {
  rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>;
};

export type InviteOpenDependencies = {
  server(): InviteOpenServer;
  readJson(request: Request, maxBytes: number): Promise<unknown>;
  isBodyTooLarge(error: unknown): boolean;
  isBodyTimeout(error: unknown): boolean;
};

export const INVITE_OPEN_MAX_BYTES = 200;
const TOPICS = new Set(["co-vai", "lung", "hong-chan", "toan-than"]);
const KINDS = new Set(["s1", "s4"]);
const CODE = /^[a-z0-9]{8}$/;

// The public domain, Vercel Preview deployments of this project, the Android app (https://localhost),
// a future iOS app (capacitor://localhost) and local development.
const EXACT_ORIGINS = new Set(["https://motchutyoga.magicpendigital.com", "https://localhost", "capacitor://localhost"]);
const PATTERN_ORIGINS = [
  /^https:\/\/mcy(?:-[a-z0-9-]+)?-magicpens-projects\.vercel\.app$/,
  /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/,
];

export function allowedInviteOrigin(origin: string | null): boolean {
  if (!origin) return false;
  return EXACT_ORIGINS.has(origin) || PATTERN_ORIGINS.some(pattern => pattern.test(origin));
}

export function validInviteOpen(payload: unknown): payload is { topic: string; kind: string; code: string } {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return false;
  const record = payload as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return keys.length === 3 && keys[0] === "code" && keys[1] === "kind" && keys[2] === "topic"
    && typeof record.topic === "string" && TOPICS.has(record.topic)
    && typeof record.kind === "string" && KINDS.has(record.kind)
    && typeof record.code === "string" && CODE.test(record.code);
}

function headers(origin: string | null): Record<string, string> {
  const base: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  };
  if (origin && allowedInviteOrigin(origin)) {
    base["Access-Control-Allow-Origin"] = origin;
    base["Access-Control-Allow-Headers"] = "content-type";
    base["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    base["Access-Control-Max-Age"] = "86400";
  }
  return base;
}

export function createInviteOpenHandler(dependencies: InviteOpenDependencies) {
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get("Origin");
    const json = (status: number, body: Record<string, unknown>) =>
      new Response(JSON.stringify(body), { status, headers: headers(origin) });

    if (!allowedInviteOrigin(origin)) return json(403, { error: "origin_not_allowed" });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: headers(origin) });
    if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") ?? "")) {
      return json(415, { error: "unsupported_media_type" });
    }

    let payload: unknown;
    try {
      payload = await dependencies.readJson(request, INVITE_OPEN_MAX_BYTES);
    } catch (error) {
      if (dependencies.isBodyTooLarge(error)) return json(413, { error: "request_too_large" });
      if (dependencies.isBodyTimeout(error)) return json(408, { error: "request_timeout" });
      return json(400, { error: "invalid_request" });
    }
    if (!validInviteOpen(payload)) return json(400, { error: "invalid_request" });

    try {
      const { error } = await dependencies.server().rpc("mcy_record_invite_open", {
        p_topic: payload.topic,
        p_kind: payload.kind,
        p_code: payload.code,
      });
      if (error) return json(error.code === "22023" ? 400 : 503, { error: error.code === "22023" ? "invalid_request" : "unavailable" });
    } catch {
      return json(503, { error: "unavailable" });
    }
    return json(202, { ok: true });
  };
}
