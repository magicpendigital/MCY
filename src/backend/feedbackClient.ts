// E4 user feedback, the typed client (plan plans/active/2026-12-08-feedback-backend-1b.md). The feedback screen (src/feedback/FeedbackScreen.tsx) uses it.
// Pure and injected: the caller passes the endpoint (publicFunctionUrl("mcy-feedback")), the signed-in access token or null for a
// guest, and fetch. Every answer is checked against the contract; anything else counts as "unavailable". Never throws.
// iOS 15 (INC-001): ids and timeouts come from src/compat only.

import { newId, timeoutSignal } from "../compat/index.ts";
import {
  checkFeedbackBody, FEEDBACK_APP_VERSION, FEEDBACK_COPY_DRAFT_VI, FEEDBACK_LIMITS, FEEDBACK_LOCALE, FEEDBACK_OWNER_ERRORS,
  FEEDBACK_SCREEN_HINT, FEEDBACK_SUBMIT_ERRORS, FEEDBACK_UUID, type FeedbackContext, type FeedbackItem, type FeedbackKind,
  type FeedbackOwnerError, type FeedbackPage, type FeedbackReceipt, type FeedbackStatus, type FeedbackSubmission,
  type FeedbackSubmitError, isFeedbackKind, readFeedbackItem, readFeedbackPage, readFeedbackReceipt,
} from "../../supabase/functions/_shared/feedbackContract.ts";

export { readFeedbackItem, readFeedbackPage, FEEDBACK_LIMITS };
export type { FeedbackItem, FeedbackKind, FeedbackPage, FeedbackReceipt, FeedbackStatus, FeedbackSubmission };

export const FEEDBACK_TIMEOUT_MS = 15000;

/** One id per feedback the learner writes; reuse it when retrying the same text so the server keeps a single row. */
export function newFeedbackRequestId(): string {
  return newId();
}

export type FeedbackDraft = {
  requestId: string;
  kind: FeedbackKind;
  body: string;
  includeContext: boolean;
  context?: FeedbackContext;
  allowContact: boolean;
  signedIn: boolean;
};

/**
 * The request body for a draft, or the error the server would give. Context goes only when the switch is on, and only the
 * fields that match the contract; "cho phép liên hệ" is refused for a guest instead of being dropped silently.
 */
export function buildFeedbackSubmission(draft: FeedbackDraft): { ok: true; submission: FeedbackSubmission } | { ok: false; error: FeedbackSubmitError } {
  if (!FEEDBACK_UUID.test(draft.requestId) || !isFeedbackKind(draft.kind)) return { ok: false, error: "invalid_request" };
  const body = checkFeedbackBody(draft.body);
  if (!body.ok) return { ok: false, error: body.error };
  if (draft.allowContact && !draft.signedIn) return { ok: false, error: "contact_requires_account" };
  const submission: FeedbackSubmission = {
    requestId: draft.requestId, kind: draft.kind, body: body.body, includeContext: draft.includeContext, allowContact: draft.allowContact,
  };
  if (draft.includeContext && draft.context) {
    const context: FeedbackContext = {};
    const { screen, appVersion, locale } = draft.context;
    if (typeof screen === "string" && FEEDBACK_SCREEN_HINT.test(screen)) context.screen = screen;
    if (typeof appVersion === "string" && FEEDBACK_APP_VERSION.test(appVersion)) context.appVersion = appVersion;
    if (typeof locale === "string" && FEEDBACK_LOCALE.test(locale)) context.locale = locale;
    if (Object.keys(context).length) submission.context = context;
  }
  return { ok: true, submission };
}

export type FeedbackSubmitResult =
  | { ok: true; receipt: FeedbackReceipt }
  | { ok: false; error: FeedbackSubmitError | "network"; retryable: boolean };

type Fetcher = (input: string, init: RequestInit) => Promise<{ status: number; json(): Promise<unknown> }>;
const RETRYABLE = new Set<string>(["network", "request_timeout", "unavailable"]);
const submitErrors = FEEDBACK_SUBMIT_ERRORS as readonly string[];

/** Sends one submission. A retry with the same requestId is safe: the server answers with the first receipt (duplicate true). */
export async function submitFeedback(input: {
  endpoint: string | null;
  accessToken: string | null;
  fetcher: Fetcher | null;
  submission: FeedbackSubmission;
  timeoutMs?: number;
}): Promise<FeedbackSubmitResult> {
  if (!input.endpoint || !input.fetcher) return { ok: false, error: "unavailable", retryable: false };
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (input.accessToken) headers.Authorization = `Bearer ${input.accessToken}`;
  const timer = timeoutSignal(input.timeoutMs ?? FEEDBACK_TIMEOUT_MS);
  try {
    const response = await input.fetcher(input.endpoint, {
      method: "POST", headers, body: JSON.stringify(input.submission), credentials: "omit", mode: "cors", signal: timer.signal,
    });
    let payload: unknown = null;
    try { payload = await response.json(); } catch { payload = null; }
    const record = payload && typeof payload === "object" && !Array.isArray(payload) ? payload as Record<string, unknown> : null;
    if ((response.status === 200 || response.status === 201) && record?.ok === true) {
      const receipt = readFeedbackReceipt(record.receipt);
      if (receipt) return { ok: true, receipt };
      return { ok: false, error: "unavailable", retryable: true };
    }
    const error = typeof record?.error === "string" && submitErrors.indexOf(record.error) !== -1 ? record.error as FeedbackSubmitError : "unavailable";
    return { ok: false, error, retryable: RETRYABLE.has(error) };
  } catch {
    return { ok: false, error: "network", retryable: true };
  } finally {
    timer.clear();
  }
}

/** DRAFT Vietnamese text for a result (see FEEDBACK_COPY_DRAFT_VI: only the rate-limit line is Owner-approved copy). */
export function feedbackMessageDraftVi(result: FeedbackSubmitResult): string {
  if (result.ok) return result.receipt.duplicate ? FEEDBACK_COPY_DRAFT_VI.duplicate : FEEDBACK_COPY_DRAFT_VI.sent;
  return FEEDBACK_COPY_DRAFT_VI[result.error];
}

// Owner inbox: request bodies for owner-control-plane and the readers of its answers.
export function ownerFeedbackListBody(filter: { kind?: FeedbackKind | null; status?: FeedbackStatus | null; page?: number } = {}) {
  const body: Record<string, unknown> = { action: "owner_feedback_list", page: filter.page ?? 1 };
  if (filter.kind) body.kind = filter.kind;
  if (filter.status) body.status = filter.status;
  return body;
}
export const ownerFeedbackGetBody = (feedbackId: string) => ({ action: "owner_feedback_get", feedbackId });
export const ownerFeedbackUpdateBody = (feedbackId: string, status: FeedbackStatus, ownerNote: string | null, expectedRevision: number) =>
  ({ action: "owner_feedback_update", feedbackId, status, ownerNote, expectedRevision });
export const ownerFeedbackDeleteBody = (feedbackId: string, expectedRevision: number) =>
  ({ action: "owner_feedback_delete", feedbackId, expectedRevision });

/** The `item` of a get or update answer, or null. */
export function readOwnerFeedbackItem(value: unknown): FeedbackItem | null {
  return value && typeof value === "object" && !Array.isArray(value) ? readFeedbackItem((value as Record<string, unknown>).item) : null;
}
/** The id of a delete answer, or null. */
export function readOwnerFeedbackDeleted(value: unknown): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  return record.deleted === true && typeof record.id === "string" && FEEDBACK_UUID.test(record.id) ? record.id : null;
}
/** A known Owner error code of an answer, otherwise "feedback_unavailable". */
export function readOwnerFeedbackError(value: unknown): FeedbackOwnerError {
  const code = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>).error : null;
  return typeof code === "string" && (FEEDBACK_OWNER_ERRORS as readonly string[]).indexOf(code) !== -1 ? code as FeedbackOwnerError : "feedback_unavailable";
}
