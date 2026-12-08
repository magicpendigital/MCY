// Where the unsent feedback text lives on this device. Kept apart from feedbackDraft.ts so account deletion can clear it without
// pulling the feedback client into the main bundle.
const DRAFT_KEY = "mcy.feedback.draft.v1";

/** One draft per account (or "guest") on this device, so a different account never sees another's text. */
export function feedbackDraftKey(userId: string | null): string {
  return `${DRAFT_KEY}:${userId ?? "guest"}`;
}

/** Account deletion on this device: the unsent feedback text of that account goes too. */
export function clearFeedbackDraft(userId: string): void {
  try { window.localStorage.removeItem(feedbackDraftKey(userId)); } catch { /* storage unavailable */ }
}
