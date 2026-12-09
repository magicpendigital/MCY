// Early access programme, learner side (Edge function `mcy-early-access`, verify_jwt = true). Same shape as learnerPractice.ts:
// JWT required at the gateway and again here; the user id comes only from the verified token, never from the body. The database
// re-checks the live account, the server-confirmed email, the open window, the consent version and the seat allocation; this layer
// refuses anything off-contract before any RPC and maps database errors to stable codes. Nothing is logged.
import {
  EARLY_ACCESS_LIMITS, EARLY_ACCESS_UUID, earlyAccessFailure, type EarlyAccessRpcError,
} from "./earlyAccessContract.ts";

export type EarlyAccessLearnerClients = {
  user: {
    auth: {
      getUser(token: string): Promise<{ data: { user: { id?: string | null } | null }; error: unknown | null }>;
    };
  };
  server: {
    rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: EarlyAccessRpcError }>;
  };
};

export type EarlyAccessLearnerDependencies = {
  clients(authorization: string): EarlyAccessLearnerClients;
  readJson(request: Request, maxBytes: number): Promise<unknown>;
  isBodyTooLarge(error: unknown): boolean;
  isBodyTimeout(error: unknown): boolean;
};

export const EARLY_ACCESS_MAX_BYTES = 4096;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "Vary": "Origin",
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

const exactKeys = (payload: Record<string, unknown>, keys: string[]) =>
  Object.keys(payload).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(payload, key));
const uuid = (value: unknown): value is string => typeof value === "string" && EARLY_ACCESS_UUID.test(value);
const plain = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);

/** Body of one learner action, or null when it is off-contract (unknown or missing keys, wrong types). */
export function earlyAccessLearnerCall(payload: Record<string, unknown>): { rpc: string; args: Record<string, unknown> } | null {
  switch (payload.action) {
    case "status":
      return exactKeys(payload, ["action"]) ? { rpc: "mcy_program_status", args: {} } : null;
    case "join":
      if (!exactKeys(payload, ["action", "programId", "consentVersion", "allowContact", "requestId"]) || !uuid(payload.programId)
        || !uuid(payload.requestId) || typeof payload.allowContact !== "boolean" || typeof payload.consentVersion !== "string"
        || !EARLY_ACCESS_LIMITS.consentVersionPattern.test(payload.consentVersion)) return null;
      return { rpc: "mcy_program_join", args: { p_program_id: payload.programId.toLowerCase(), p_consent_version: payload.consentVersion,
        p_allow_contact: payload.allowContact, p_request_id: payload.requestId.toLowerCase() } };
    case "withdraw":
    case "leave_waitlist":
      if (!exactKeys(payload, ["action", "programId"]) || !uuid(payload.programId)) return null;
      return { rpc: "mcy_program_leave", args: { p_program_id: payload.programId.toLowerCase(),
        p_from: payload.action === "withdraw" ? "active" : "waitlist" } };
    case "set_contact":
      if (!exactKeys(payload, ["action", "programId", "allowContact"]) || !uuid(payload.programId)
        || typeof payload.allowContact !== "boolean") return null;
      return { rpc: "mcy_program_set_contact", args: { p_program_id: payload.programId.toLowerCase(), p_allow_contact: payload.allowContact } };
    default:
      return null;
  }
}

export function createEarlyAccessLearnerHandler(dependencies: EarlyAccessLearnerDependencies) {
  return async (request: Request): Promise<Response> => {
    if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
    const authorization = request.headers.get("Authorization") ?? "";
    const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return json(401, { error: "authentication_required" });

    try {
      const { user, server } = dependencies.clients(authorization);
      const { data: identity, error: authError } = await user.auth.getUser(token);
      const userId = identity?.user?.id;
      if (authError || !userId) return json(401, { error: "authentication_required" });

      let parsed: unknown;
      try {
        parsed = await dependencies.readJson(request, EARLY_ACCESS_MAX_BYTES);
      } catch (error) {
        if (dependencies.isBodyTooLarge(error)) return json(413, { error: "request_too_large" });
        if (dependencies.isBodyTimeout(error)) return json(408, { error: "request_timeout" });
        return json(400, { error: "invalid_request" });
      }
      if (!plain(parsed)) return json(400, { error: "invalid_request" });
      const call = earlyAccessLearnerCall(parsed);
      if (!call) return json(400, { error: "invalid_request" });

      const { data, error } = await server.rpc(call.rpc, { p_actor: userId, ...call.args });
      if (error) {
        const failure = earlyAccessFailure(error, "unavailable");
        return json(failure.status, failure.body);
      }
      if (!plain(data)) return json(503, { error: "unavailable" });
      return json(200, { result: data });
    } catch {
      return json(503, { error: "unavailable" });
    }
  };
}
