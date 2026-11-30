// X3 (plan 2026-11-30-x3-account-practice-sync, Owner approved 30/11): practice sessions and the learner's own answer
// after a session follow the account. JWT required at the gateway and again here; the user id comes only from the
// verified token. The database re-checks consent, shape and limits; this layer refuses anything off-contract early and
// maps database errors to stable codes. Nothing is logged.

export type LearnerPracticeClients = {
  user: {
    auth: {
      getUser(token: string): Promise<{ data: { user: { id?: string | null } | null }; error: unknown | null }>;
    };
  };
  server: {
    rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>;
  };
};

export type LearnerPracticeDependencies = {
  clients(authorization: string): LearnerPracticeClients;
  readJson(request: Request, maxBytes: number): Promise<unknown>;
  isBodyTooLarge(error: unknown): boolean;
  isBodyTimeout(error: unknown): boolean;
};

export const LEARNER_PRACTICE_MAX_BYTES = 16384;
export const LEARNER_PRACTICE_MAX_ENTRIES = 20;
const ENTRY_KEYS = ["day", "id", "kind", "outcome", "recordedAt", "regionId", "seconds", "total", "watched"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const REGIONS = new Set(["neck-shoulders", "back", "hips-legs", "whole-body"]);
const OUTCOMES = new Set(["better", "unchanged", "worse", "uncertain", "skipped"]);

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

const isInt = (value: unknown, min: number, max: number) => typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

/** The contract shape of one entry; the database applies the same rules and the date window. */
export function validPracticeEntry(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const entry = value as Record<string, unknown>;
  const keys = Object.keys(entry).sort();
  if (keys.length !== ENTRY_KEYS.length || keys.some((key, index) => key !== ENTRY_KEYS[index])) return false;
  if (typeof entry.id !== "string" || !UUID.test(entry.id)) return false;
  if (typeof entry.day !== "string" || !DAY.test(entry.day)) return false;
  if (typeof entry.recordedAt !== "string" || Number.isNaN(Date.parse(entry.recordedAt)) || !/^\d{4}-\d{2}-\d{2}T/.test(entry.recordedAt)) return false;
  if (entry.outcome !== null && !(typeof entry.outcome === "string" && OUTCOMES.has(entry.outcome))) return false;
  if (!isInt(entry.watched, 0, 100) || !isInt(entry.total, 0, 100) || !isInt(entry.seconds, 0, 86400)) return false;
  if ((entry.watched as number) > (entry.total as number)) return false;
  if (entry.kind === "chut") {
    return (entry.watched as number) >= 1 && (entry.regionId === null || (typeof entry.regionId === "string" && REGIONS.has(entry.regionId)));
  }
  if (entry.kind === "lesson") return entry.regionId === null && entry.watched === 0 && entry.total === 0 && entry.seconds === 0;
  return false;
}

function exactKeys(payload: Record<string, unknown>, allowed: string[]) {
  return Object.keys(payload).every(key => allowed.includes(key));
}

const LESSON_ID = /^[A-Za-z0-9_-]{1,40}$/;
const AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:?\d{2})$/;
const COPY_VERSION = /^[a-z0-9][a-z0-9.-]{0,39}$/;
const SAVED_KEYS = ["at", "courseId", "lessonId", "saved"];

/** One saved-lesson change {courseId, lessonId, saved, at} (R3 "Lưu vào tài khoản"); the database repeats these rules. */
export function validSavedLessonChange(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  const keys = Object.keys(item).sort();
  if (keys.length !== SAVED_KEYS.length || keys.some((key, index) => key !== SAVED_KEYS[index])) return false;
  return typeof item.courseId === "string" && LESSON_ID.test(item.courseId)
    && typeof item.lessonId === "string" && LESSON_ID.test(item.lessonId)
    && typeof item.saved === "boolean"
    && typeof item.at === "string" && AT.test(item.at) && !Number.isNaN(Date.parse(item.at));
}

function mapError(error: { code?: string; message?: string }) {
  if (error.code === "PT409" && error.message === "account_sync_off") return json(409, { error: "account_sync_off" });
  if (error.code === "42501" && error.message === "wellbeing_consent_required") return json(403, { error: "consent_required" });
  if (error.code === "42501") return json(401, { error: "authentication_required" });
  if (error.code === "22023") return json(400, { error: "invalid_request" });
  if (error.code === "PT429") return json(429, { error: "limit_reached" });
  return json(503, { error: "unavailable" });
}

export function createLearnerPracticeHandler(dependencies: LearnerPracticeDependencies) {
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
        parsed = await dependencies.readJson(request, LEARNER_PRACTICE_MAX_BYTES);
      } catch (error) {
        if (dependencies.isBodyTooLarge(error)) return json(413, { error: "request_too_large" });
        if (dependencies.isBodyTimeout(error)) return json(408, { error: "request_timeout" });
        return json(400, { error: "invalid_request" });
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json(400, { error: "invalid_request" });
      const payload = parsed as Record<string, unknown>;

      if (payload.action === "save") {
        const entries = payload.entries;
        if (!exactKeys(payload, ["action", "entries"]) || !Array.isArray(entries) || entries.length < 1
          || entries.length > LEARNER_PRACTICE_MAX_ENTRIES || !entries.every(validPracticeEntry)) {
          return json(400, { error: "invalid_request" });
        }
        const { data, error } = await server.rpc("mcy_practice_entries_save", { p_user_id: userId, p_entries: entries });
        if (error) return mapError(error);
        return json(200, { result: data as Record<string, unknown> });
      }

      if (payload.action === "list") {
        const since = payload.since ?? null;
        if (!exactKeys(payload, ["action", "since"]) || (since !== null && (typeof since !== "string" || !DAY.test(since)))) {
          return json(400, { error: "invalid_request" });
        }
        const { data, error } = await server.rpc("mcy_practice_entries_list", { p_user_id: userId, p_since: since });
        if (error) return mapError(error);
        return json(200, { result: data as Record<string, unknown> });
      }

      if (payload.action === "delete_all") {
        if (!exactKeys(payload, ["action"])) return json(400, { error: "invalid_request" });
        const { data, error } = await server.rpc("mcy_practice_entries_delete", { p_user_id: userId });
        if (error) return mapError(error);
        return json(200, { result: data as Record<string, unknown> });
      }

      // R3 "Lưu vào tài khoản" (plan 2026-11-30-dong-bo-du-lieu): one choice for saved lessons and the journal.
      const call = async (name: string, args: Record<string, unknown>) => {
        const { data, error } = await server.rpc(name, { p_user_id: userId, ...args });
        if (error) return mapError(error);
        return json(200, { result: data as Record<string, unknown> });
      };

      if (payload.action === "sync_get") {
        if (!exactKeys(payload, ["action"])) return json(400, { error: "invalid_request" });
        return await call("mcy_account_sync_get", {});
      }

      if (payload.action === "sync_set") {
        if (!exactKeys(payload, ["action", "enabled", "copyVersion"]) || typeof payload.enabled !== "boolean"
          || typeof payload.copyVersion !== "string" || !COPY_VERSION.test(payload.copyVersion)) {
          return json(400, { error: "invalid_request" });
        }
        return await call("mcy_account_sync_set", { p_enabled: payload.enabled, p_copy_version: payload.copyVersion });
      }

      if (payload.action === "saved_put") {
        const items = payload.items;
        if (!exactKeys(payload, ["action", "items"]) || !Array.isArray(items) || items.length < 1
          || items.length > LEARNER_PRACTICE_MAX_ENTRIES || !items.every(validSavedLessonChange)) {
          return json(400, { error: "invalid_request" });
        }
        return await call("mcy_saved_lessons_put", { p_items: items });
      }

      if (payload.action === "saved_list") {
        if (!exactKeys(payload, ["action"])) return json(400, { error: "invalid_request" });
        return await call("mcy_saved_lessons_list", {});
      }

      if (payload.action === "data_delete") {
        if (!exactKeys(payload, ["action"])) return json(400, { error: "invalid_request" });
        return await call("mcy_account_data_delete", {});
      }

      return json(400, { error: "invalid_request" });
    } catch {
      return json(503, { error: "unavailable" });
    }
  };
}
