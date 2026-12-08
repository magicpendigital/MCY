// Learner feedback: the draft kept on this device and the safe copy for every answer (board E0c, Owner 8/12 rows 11–14).
// Pure apart from the small storage wrappers; Node-testable (tests/early-access-ui.test.mjs). Nothing here sends anything:
// a kept draft is never sent again on its own, the learner taps Gửi.
import { newFeedbackRequestId, feedbackMessageDraftVi, type FeedbackKind, type FeedbackSubmitResult } from "../backend/feedbackClient.ts";
import type { FeedbackContext } from "../../supabase/functions/_shared/feedbackContract.ts";
import { feedbackDraftKey } from "./draftKey.ts";

export type FeedbackDraftState = {
  kind: FeedbackKind | null;
  body: string;
  includeContext: boolean;
  allowContact: boolean;
  /** The id of the last attempt and what it carried; reused only while the same thing is sent again. */
  requestId: string | null;
  requestFingerprint: string | null;
};

export const EMPTY_FEEDBACK_DRAFT: FeedbackDraftState = {
  kind: null, body: "", includeContext: true, allowContact: false, requestId: null, requestFingerprint: null,
};

const KINDS: readonly FeedbackKind[] = ["bug", "dislike", "idea"];
export { feedbackDraftKey };

export function parseFeedbackDraft(raw: string | null): FeedbackDraftState {
  if (!raw) return EMPTY_FEEDBACK_DRAFT;
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (!value || typeof value !== "object") return EMPTY_FEEDBACK_DRAFT;
    return {
      kind: KINDS.indexOf(value.kind as FeedbackKind) !== -1 ? value.kind as FeedbackKind : null,
      body: typeof value.body === "string" ? value.body.slice(0, 4000) : "",
      includeContext: value.includeContext !== false,
      allowContact: value.allowContact === true,
      requestId: typeof value.requestId === "string" ? value.requestId : null,
      requestFingerprint: typeof value.requestFingerprint === "string" ? value.requestFingerprint : null,
    };
  } catch {
    return EMPTY_FEEDBACK_DRAFT;
  }
}

export function isEmptyDraft(draft: FeedbackDraftState): boolean {
  return !draft.kind && !draft.body && !draft.requestId;
}

/** What one attempt carries; equal fingerprints may share a request id (the server answers a repeat with the first receipt). */
export function feedbackFingerprint(input: { kind: FeedbackKind; body: string; includeContext: boolean; allowContact: boolean; context?: FeedbackContext }): string {
  return JSON.stringify([input.kind, input.body.trim(), input.includeContext, input.allowContact,
    input.includeContext && input.context ? [input.context.screen ?? null, input.context.appVersion ?? null, input.context.locale ?? null] : null]);
}

/** The id for this attempt: the kept one when the same text is retried, otherwise a new one. */
export function requestIdFor(draft: FeedbackDraftState, fingerprint: string, makeId: () => string = newFeedbackRequestId): string {
  return draft.requestId && draft.requestFingerprint === fingerprint ? draft.requestId : makeId();
}

/** "uncertain": the request may have reached the server (no answer, timeout, server failure); the retry reuses the same id. */
export type FeedbackNotice = { tone: "error" | "limit" | "uncertain"; text: string };

/** Safe Vietnamese text for a failed answer. 429 is calm copy and is never retried on its own. */
export function feedbackFailureCopy(
  result: Exclude<FeedbackSubmitResult, { ok: true }>,
  copy: { failed: string; uncertain: string; length: string; rateLimited: string },
): FeedbackNotice {
  switch (result.error) {
    case "feedback_rate_limited": return { tone: "limit", text: copy.rateLimited };
    case "feedback_body_empty":
    case "feedback_body_too_long":
    case "request_too_large": return { tone: "error", text: copy.length };
    case "network":
    case "request_timeout":
    case "unavailable": return result.retryable ? { tone: "uncertain", text: copy.uncertain } : { tone: "error", text: copy.failed };
    case "feedback_request_conflict": return { tone: "error", text: copy.failed };
    default: return { tone: "error", text: feedbackMessageDraftVi(result) };
  }
}

export function readFeedbackDraft(userId: string | null): FeedbackDraftState {
  try {
    return parseFeedbackDraft(window.localStorage.getItem(feedbackDraftKey(userId)));
  } catch {
    return EMPTY_FEEDBACK_DRAFT;
  }
}

export function writeFeedbackDraft(userId: string | null, draft: FeedbackDraftState): void {
  try {
    if (isEmptyDraft(draft)) window.localStorage.removeItem(feedbackDraftKey(userId));
    else window.localStorage.setItem(feedbackDraftKey(userId), JSON.stringify(draft));
  } catch {
    // Storage blocked or full: the text stays on screen; only the copy kept after closing the app is lost.
  }
}
