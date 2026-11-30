import { getAccountBoundSupabaseClient } from "./supabase";
import type { SendResult } from "../chut/practiceSync";

// X3: the only client path to the account's practice rows, through the Edge function `learner-practice` (JWT required;
// the user id comes from the token, never from this body). Never throws: no answer is status 0, so the row waits.
export async function sendLearnerPractice(userId: string, body: Record<string, unknown>): Promise<SendResult> {
  try {
    const client = await getAccountBoundSupabaseClient(userId);
    const { data, error } = await client.functions.invoke("learner-practice", { body });
    if (!error) return { ok: true, data: data && typeof data === "object" ? (data as { result?: unknown }).result : undefined };
    const response = (error as { context?: unknown }).context;
    return { ok: false, status: response instanceof Response ? response.status : 0 };
  } catch {
    return { ok: false, status: 0 };
  }
}
