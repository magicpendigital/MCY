// "Chép email" on the Owner screens (plan plans/active/2026-12-09-owner-copy-contact.md, boards E0a and E0d): request bodies,
// the strict answer reader shared with the Edge, the clipboard write and the Vietnamese copy. No React, no network here.
// The server writes one audit row each time the database releases an email (not proof that it reached the screen); the screen
// never copies an email it did not get from that logged answer. iOS 15 safe: no APIs from INC-001.

import { readContactCopy, type ContactCopy, type ContactCopySource } from "../../supabase/functions/_shared/ownerContactCopy.ts";

export { readContactCopy, type ContactCopy, type ContactCopySource };

export function memberCopyBody(memberId: string): Record<string, unknown> {
  return { action: "early_access_copy_contact", memberId };
}

export function feedbackCopyBody(feedbackId: string): Record<string, unknown> {
  return { action: "owner_feedback_copy_contact", feedbackId };
}

/**
 * Writes the text with the async Clipboard API. Resolves false when the API is missing or refuses (old Safari, a page
 * without focus, a denied permission); the screen then shows the email as selectable text for a manual copy.
 */
export async function copyText(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Refused: fall back to the selectable text.
  }
  return false;
}

export type CopyWhenReady<T> = { value: T; email: string | null; copied: boolean };

/**
 * Starts the clipboard write INSIDE the click, before the server answers, so Safari (iOS 15 included) keeps the user gesture:
 * when ClipboardItem exists, navigator.clipboard.write gets a promise of the email Blob that resolves after `pending` does. A
 * refusal (pick returns null) rejects that promise, so nothing reaches the clipboard. Without ClipboardItem, or when write is
 * refused, it falls back to writeText after the answer; if that is refused too, `copied` is false and the screen shows the email
 * as selectable text. Call it synchronously from the click handler, with no await before it.
 */
export async function copyWhenReady<T>(pending: Promise<T>, pick: (value: T) => string | null): Promise<CopyWhenReady<T>> {
  const settle = async (): Promise<CopyWhenReady<T>> => {
    const value = await pending;
    const email = pick(value);
    return { value, email, copied: email ? await copyText(email) : false };
  };
  const clipboard = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
  if (!clipboard || typeof clipboard.write !== "function" || typeof ClipboardItem !== "function") return settle();
  const blob = pending.then(value => {
    const email = pick(value);
    if (!email) throw new Error("no_email");
    return new Blob([email], { type: "text/plain" });
  });
  blob.catch(() => undefined);
  let written: Promise<void>;
  try {
    written = clipboard.write([new ClipboardItem({ "text/plain": blob })]);
  } catch {
    return settle();
  }
  try {
    await written;
    const value = await pending;
    return { value, email: pick(value), copied: true };
  } catch {
    return settle();
  }
}

// Draft copy (plan §12: the Owner may still reword it).
export const CONTACT_COPY_TEXT = {
  button: "Chép email",
  busy: "Đang chép…",
  done: "Đã chép email (đã ghi nhật ký).",
  fallback: "Trình duyệt không cho chép tự động. Lần lấy email này đã được ghi nhật ký; hãy chọn email bên dưới rồi chép tay.",
  logNote: "Mỗi lần bấm “Chép email” được ghi vào nhật ký (ai, lúc nào, của ai).",
  memberNoConsent: "Không cho liên hệ, nên không chép được email.",
  memberNoEmail: "Cho phép liên hệ nhưng tài khoản không có email để chép.",
  feedbackGuest: "Khách gửi không có tài khoản, không có email để chép.",
  feedbackNoContact: "Người gửi không để lại liên hệ, nên không chép được email.",
  notAllowed: "Người này vừa tắt cho phép liên hệ hoặc không còn email. Đã tải lại; không có gì được chép.",
  notLive: "Người này không còn trong chương trình hay hàng chờ. Đã tải lại; không có gì được chép.",
  feedbackGone: "Góp ý này không còn (có thể đã bị xóa). Đã tải lại; không có gì được chép.",
  limited:"Đã chép 200 email trong 24 giờ qua, mức tối đa. Hãy thử lại sau.",
  failed: "Chưa chép được email. Thử lại sau.",
  offline: "Đang ngoại tuyến. Kết nối lại rồi thử lại.",
} as const;

/** Why a member's email cannot be copied, or null when the button may be pressed. */
export function memberCopyBlocked(member: { allow_contact: boolean; email: string | null }): string | null {
  if (!member.allow_contact) return CONTACT_COPY_TEXT.memberNoConsent;
  if (!member.email) return CONTACT_COPY_TEXT.memberNoEmail;
  return null;
}

/** Why a feedback sender's email cannot be copied, or null when the button may be pressed. */
export function feedbackCopyBlocked(item: { from_account: boolean; contact_email: string | null }): string | null {
  if (!item.from_account) return CONTACT_COPY_TEXT.feedbackGuest;
  if (!item.contact_email) return CONTACT_COPY_TEXT.feedbackNoContact;
  return null;
}

export type ContactCopyErrorView = { message: string; reload: boolean; forbidden: boolean };

const FORBIDDEN = ["owner_access_required", "owner_required", "actor_required", "account_blocked", "email_not_confirmed"];

/** What the Owner reads when the server refused a copy. Nothing was copied and nothing was logged in every case here. */
export function contactCopyErrorView(code: string, online: boolean): ContactCopyErrorView {
  if (FORBIDDEN.indexOf(code) !== -1) return { message: "", reload: false, forbidden: true };
  if (code === "contact_not_allowed") return { message: CONTACT_COPY_TEXT.notAllowed, reload: true, forbidden: false };
  if (code === "member_not_live" || code === "member_not_found") return { message: CONTACT_COPY_TEXT.notLive, reload: true, forbidden: false };
  if (code === "feedback_not_found") return { message: CONTACT_COPY_TEXT.feedbackGone, reload: true, forbidden: false };
  if (code === "contact_copy_rate_limited") return { message: CONTACT_COPY_TEXT.limited, reload: false, forbidden: false };
  if (code === "network" && !online) return { message: CONTACT_COPY_TEXT.offline, reload: false, forbidden: false };
  return { message: CONTACT_COPY_TEXT.failed, reload: false, forbidden: false };
}
