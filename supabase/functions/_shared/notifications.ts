// LC1a in-app notifications (LOCAL DRAFT migration 20261211000100_lc1a_notifications.sql, NOT applied; Edge NOT deployed).
// Same gate as LC0: MCY_LIVE_CLASSES_ENABLED === "true" on the staging project, else 404 live_classes_unavailable. The DB switches
// (private.mcy_live_settings.enabled and private.mcy_notify_settings.in_app_enabled, both default off) are checked inside SQL.
// Registered with one import and one branch in teacherCollaboration.ts (own feed and preferences) and ownerControlPlane.ts
// (staff feed and the Owner's settings). No email, no timer: mcy_notify_purge_expired is not reachable from any action here.
import { liveClassesOpen, liveUnavailable } from "./liveClasses.ts";
import { notifyAnswer, notifyFailure, notifyInvalid, notifyLearnerActions, notifyStaffActions, parseNotifyLearner, parseNotifyStaff }
  from "./notificationsContract.ts";
import type { NotifyCall, NotifyResult, NotifyRpcError } from "./notificationsContract.ts";

type Env = (name: string) => string | undefined;
export type NotifyServer = { rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: NotifyRpcError }> };

export const notifyLearnerActionNames: readonly string[] = notifyLearnerActions;

async function call(operation: NotifyCall | null, actor: string, server: NotifyServer): Promise<NotifyResult> {
  if (!operation) return notifyInvalid;
  const { data, error } = await server.rpc(operation.rpc, { p_actor: actor, ...operation.args });
  if (error) return notifyFailure(error);
  return notifyAnswer(operation.rpc, data);
}

/** teacher-collaboration: action is one of notifyLearnerActions; payload has snake_case fields. */
export async function handleNotificationsLearner(action: string, payload: Record<string, unknown>, actor: string, server: NotifyServer,
  env: Env): Promise<NotifyResult> {
  if (!liveClassesOpen(env)) return liveUnavailable;
  if (!(notifyLearnerActions as readonly string[]).includes(action)) return notifyInvalid;
  return call(parseNotifyLearner(action, payload), actor, server);
}

/** owner-control-plane: payload {action: "notify_*", ...camelCase}. Returns null for any other action so the next handler runs. */
export async function handleNotificationsStaff(payload: Record<string, unknown>, actor: string, server: NotifyServer,
  env: Env): Promise<NotifyResult | null> {
  const action = payload.action;
  if (typeof action !== "string" || !(notifyStaffActions as readonly string[]).includes(action)) return null;
  if (!liveClassesOpen(env)) return liveUnavailable;
  return call(parseNotifyStaff(payload), actor, server);
}
