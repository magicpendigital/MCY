// P1-1 anonymous consented measurement: the public, write-only Edge path (`mcy-measure`, verify_jwt = false, the same exception the Owner
// gave `invite-open` on 30/11 because guests have no account; plan plans/active/2026-12-18-anonymous-measurement-p1-1.md).
// Nothing here trusts the caller: strict closed shape (measureContract.ts), tiny bounded body, app origins only, and the database
// functions keep their own checks and limits. Anonymity rules this file must keep:
// - Our code never reads Authorization, cookies, the IP, X-Forwarded-For or any other header except Origin and Content-Type, never logs
//   anything and never echoes input. No IP is hashed or stored by this function or the database (unlike mcy-feedback): limits are per
//   random install key and global. That is NOT a claim that no IP exists anywhere on the path: the gateway / Edge provider may record
//   IP addresses and User-Agent in its own infrastructure logs (CHƯA KIỂM; the privacy text must not say "no IP anywhere").
//   The stored install key is a pseudonym (unsalted sha256 of a random id), not absolute anonymity.
// - The answer never says whether a given install existed. `forget` always answers {ok:true}.
// - Server-side consent evidence is the Owner's switch and accepted copy versions (database); the server cannot prove a given device
//   consented, so the client sends only after the person agreed.

import { MEASURE_LIMITS, parseMeasureRequest } from "./measureContract.ts";
import { allowedInviteOrigin } from "./inviteOpen.ts";

export type MeasureServer = {
  rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>;
};

export type MeasureDependencies = {
  server(): MeasureServer;
  readJson(request: Request, maxBytes: number): Promise<unknown>;
  isBodyTooLarge(error: unknown): boolean;
  isBodyTimeout(error: unknown): boolean;
};

/** The app origins of `invite-open` (public domain, Vercel Previews, Android, iOS, local development). */
export const allowedMeasureOrigin = allowedInviteOrigin;

function headers(origin: string | null): Record<string, string> {
  const base: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  };
  if (origin && allowedMeasureOrigin(origin)) {
    base["Access-Control-Allow-Origin"] = origin;
    base["Access-Control-Allow-Headers"] = "content-type";
    base["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    base["Access-Control-Max-Age"] = "86400";
  }
  return base;
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 1000 ? value : 0;
}

export function createMeasureHandler(dependencies: MeasureDependencies) {
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get("Origin");
    const json = (status: number, body: Record<string, unknown>) =>
      new Response(JSON.stringify(body), { status, headers: headers(origin) });

    if (!allowedMeasureOrigin(origin)) return json(403, { error: "origin_not_allowed" });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: headers(origin) });
    if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") ?? "")) {
      return json(415, { error: "unsupported_media_type" });
    }

    let payload: unknown;
    try {
      payload = await dependencies.readJson(request, MEASURE_LIMITS.maxRequestBytes);
    } catch (error) {
      if (dependencies.isBodyTooLarge(error)) return json(413, { error: "request_too_large" });
      if (dependencies.isBodyTimeout(error)) return json(408, { error: "request_timeout" });
      return json(400, { error: "invalid_request" });
    }
    const parsed = parseMeasureRequest(payload);
    if (!parsed) return json(400, { error: "invalid_request" });

    try {
      if (parsed.action === "forget") {
        const { error } = await dependencies.server().rpc("mcy_measure_forget", { p_install_id: parsed.install_id });
        if (error) return json(error.code === "22023" ? 400 : 503, { error: error.code === "22023" ? "invalid_request" : "unavailable" });
        return json(200, { ok: true });
      }
      const { data, error } = await dependencies.server().rpc("mcy_measure_ingest", {
        p_install_id: parsed.install_id,
        p_consent_version: parsed.consent_version,
        p_platform: parsed.platform,
        p_app_version: parsed.app_version,
        p_events: parsed.events,
      });
      if (error) {
        if (error.code === "22023") return json(400, { error: "invalid_request" });
        if (error.code === "PT409" && error.message === "consent_version_not_accepted") return json(409, { error: "consent_version_not_accepted" });
        if (error.code === "PT429") return json(429, { error: "rate_limited" });
        return json(503, { error: "unavailable" });
      }
      const result = data && typeof data === "object" && !Array.isArray(data) ? data as Record<string, unknown> : null;
      if (!result) return json(503, { error: "unavailable" });
      if (result.collecting !== true) return json(200, { ok: true, collecting: false });
      return json(200, { ok: true, collecting: true, accepted: count(result.accepted), duplicates: count(result.duplicates) });
    } catch {
      return json(503, { error: "unavailable" });
    }
  };
}
