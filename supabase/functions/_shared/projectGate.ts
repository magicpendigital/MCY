// Which Supabase project an Edge gate may open on (plan 2026-12-18-backend-b1-cutover, Owner approved 19/12).
// Every gate that used to compare SUPABASE_URL with one hard-coded project URL calls this helper instead.
//
// - The allowlist comes only from the function's own server environment (Supabase Edge secrets), never from a request.
// - Variable unset (undefined): exactly the old hard-coded URL, so deployed behaviour is unchanged until the Owner sets it.
// - Variable set: a comma-separated list of canonical origins `https://<20 lowercase letters/digits>.supabase.co`
//   (no spaces, path, port, trailing slash, upper case or wildcard). Any malformed, empty or oversized value closes the
//   gate for every project (fail closed); a typo never falls back to the default.
// - Nothing here logs, throws or returns the variable's value.
//
// Two scopes, two variables, because under B1 the current project becomes production and must keep its Owner/teacher
// workspace while the AI gate stays closed there by address:
// - "workspace" (MCY_ALLOWED_PROJECT_URLS): Owner/teacher control planes, teacher collaboration, live classes.
// - "ai" (MCY_AI_ALLOWED_PROJECT_URLS): AI spend gate, AI assistant handlers, the Owner's model catalogue read.

export const DEFAULT_ALLOWED_PROJECT_URL = "https://mhumbczqrzutdnraafhs.supabase.co";
export const WORKSPACE_PROJECT_URLS_ENV = "MCY_ALLOWED_PROJECT_URLS";
export const AI_PROJECT_URLS_ENV = "MCY_AI_ALLOWED_PROJECT_URLS";

export type ProjectGateScope = "workspace" | "ai";
export type ProjectGateEnv = (name: string) => string | undefined;
/** exact: compare SUPABASE_URL as is; otherwise one trailing "/" is removed first (the comparison each gate made before). */
export type ProjectGateOptions = { exact?: boolean };

const PROJECT_ORIGIN = /^https:\/\/[a-z0-9]{20}\.supabase\.co$/;
const MAX_ENTRIES = 4;
const MAX_RAW_LENGTH = 256;
const CLOSED: readonly string[] = Object.freeze([]);
const DEFAULT_LIST: readonly string[] = Object.freeze([DEFAULT_ALLOWED_PROJECT_URL]);

/** The variable that holds the allowlist of a scope. */
export function projectUrlsVariable(scope: ProjectGateScope): string {
  return scope === "ai" ? AI_PROJECT_URLS_ENV : WORKSPACE_PROJECT_URLS_ENV;
}

/** Parsed allowlist: the default when the variable is unset, [] (closed) when it is set but not entirely valid. */
export function parseAllowedProjectUrls(raw: string | undefined): readonly string[] {
  if (raw === undefined) return DEFAULT_LIST;
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_RAW_LENGTH) return CLOSED;
  const entries = raw.split(",");
  if (entries.length > MAX_ENTRIES) return CLOSED;
  if (!entries.every(entry => PROJECT_ORIGIN.test(entry))) return CLOSED;
  return Object.freeze([...new Set(entries)]);
}

/** True only when SUPABASE_URL (after the trailing-slash rule) equals one entry of the parsed allowlist. */
export function projectUrlInAllowlist(raw: string | undefined, supabaseUrl: string | undefined, options: ProjectGateOptions = {}): boolean {
  if (typeof supabaseUrl !== "string") return false;
  const current = options.exact ? supabaseUrl : supabaseUrl.replace(/\/$/, "");
  return parseAllowedProjectUrls(raw).includes(current);
}

/** The gate: reads SUPABASE_URL and the scope's variable from the server environment only. */
export function projectGateOpen(env: ProjectGateEnv, scope: ProjectGateScope = "workspace", options: ProjectGateOptions = {}): boolean {
  return projectUrlInAllowlist(env(projectUrlsVariable(scope)), env("SUPABASE_URL"), options);
}
