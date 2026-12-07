// Early access programme, step E2: the second source of the AI pilot cohort (Owner decision 8/12). An account is admitted when it
// is in MCY_AI_PILOT_ACTORS (unchanged) OR is an active member of an open 'chut_assistant' programme whose dates cover now.
// - The caller asks only when the env list did not match and the spend gate is open, so the env path makes no call.
// - Off unless MCY_AI_EARLY_ACCESS_SOURCE is exactly "true" (default off): deploying this code before the migration is applied,
//   or without the Owner's go, changes nothing and makes no extra call.
// - One read RPC (public.mcy_program_feature_member: one indexed query, service_role only). Any error, throw or answer other than
//   exactly true is "not a member" (fails closed). No log, no retry, no write.

export const EARLY_ACCESS_AI_SOURCE_ENV = "MCY_AI_EARLY_ACCESS_SOURCE";
export const EARLY_ACCESS_AI_FEATURE = "chut_assistant";

type Server = {
  rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown | null }>;
};

export async function earlyAccessAiMember(env: (name: string) => string | undefined, server: Server, actor: string): Promise<boolean> {
  if (env(EARLY_ACCESS_AI_SOURCE_ENV) !== "true") return false;
  try {
    const { data, error } = await server.rpc("mcy_program_feature_member", { p_actor: actor, p_feature: EARLY_ACCESS_AI_FEATURE });
    return !error && data === true;
  } catch {
    return false;
  }
}
