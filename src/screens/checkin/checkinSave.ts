import type { DemoState } from "../../app/model";

/** Something to save: body areas, one overall state other than "skipped", or a signed-in save still to confirm. */
export function checkinCanSave(state: Pick<DemoState, "preObservations" | "bodyStatus" | "signedIn" | "pendingCheckinPayload">): boolean {
  return state.preObservations.length > 0 || Boolean(state.bodyStatus && state.bodyStatus !== "skipped") || Boolean(state.signedIn && state.pendingCheckinPayload);
}
