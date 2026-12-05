// AI6 Bản A (Owner 5/12): learner consent for the Gemini free-tier test. Pure helpers, no React and no network,
// so tests/ai-free-tier-client.test.mjs can run them in Node. Copy below is the Owner-approved text, verbatim.
import type { FreeTierTestState } from "../../../supabase/functions/_shared/aiFreeTierConsent";

export type FreeTierNotice = "granted" | "declined" | "error" | "withdrawn";

export const FREE_TIER_COPY = {
  header: "Gợi ý riêng",
  eyebrow: "LỜI MỜI DÀNH CHO NHÓM THỬ",
  title: "Để Chút gợi ý riêng cho bạn",
  intro: "Bạn được mời vào nhóm nhỏ thử trợ lý AI của Một chút yoga.",
  what: "Trợ lý phân tích những lựa chọn bạn đã đưa ra trong app để gợi ý bài tập hợp với bạn hôm nay.",
  google: "Trong giai đoạn thử, trợ lý chạy trên dịch vụ miễn phí của Google: Google có thể dùng nội dung được gửi để cải thiện sản phẩm của họ, và người của Google có thể đọc nội dung đó.",
  decline: "Bạn có thể từ chối; Chút vẫn gợi ý như bình thường.",
  noIdentity: "Chút không gửi tên hay email của bạn.",
  fine: "Gợi ý chỉ để tham khảo khi tập, không phải lời khuyên y tế. Bạn đổi ý lúc nào cũng được ở Cá nhân › Quyền riêng tư.",
  agree: "Đồng ý, gợi ý riêng cho tôi",
  later: "Để sau",
  cardTitle: "Gợi ý riêng trong giai đoạn thử",
  cardGranted: "Trợ lý AI phân tích lựa chọn của bạn để gợi ý bài tập. Giai đoạn thử chạy trên dịch vụ miễn phí của Google: Google có thể dùng nội dung được gửi để cải thiện sản phẩm, và người của Google có thể đọc.",
  cardOff: "Bạn đang dùng gợi ý như bình thường.",
  review: "Xem lại lời mời",
  withdraw: "Rút đồng ý",
  openInvite: "Xem lời mời và đồng ý",
  endedTitle: "Giai đoạn thử AI đã kết thúc",
  endedOk: "Đã hiểu",
} as const;

export const FREE_TIER_NOTICE_TEXT: Record<FreeTierNotice, string> = {
  granted: "Đã bật. Trong giai đoạn thử, Chút gợi ý riêng cho bạn.",
  declined: "Không sao. Chút vẫn gợi ý như bình thường. Muốn thử, bạn bật ở Cá nhân › Quyền riêng tư.",
  error: "Chưa lưu được lựa chọn của bạn. Kiểm tra kết nối rồi thử lại.",
  withdrawn: "Đã tắt gợi ý qua dịch vụ thử của Google. Chút vẫn gợi ý như bình thường. Nội dung đã gửi trước đó không lấy lại được.",
};

/** DD/MM/YYYY in the device's local time (no Intl options that differ on iOS 15). */
export function formatViDate(iso: string | null | undefined) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => (n < 10 ? "0" : "") + n;
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export function endedText(endedAt: string | null | undefined) {
  return `Từ ngày ${formatViDate(endedAt)}, Chút không còn dùng dịch vụ miễn phí của Google. Lựa chọn AI của bạn giữ nguyên như trước. Nội dung đã gửi trong giai đoạn thử không lấy lại được.`;
}

export type FreeTierInputs = { signedIn: boolean; freeTier: FreeTierTestState | null | undefined; mainAiConsentCurrent: boolean };

/** First ask: pilot only (the server sends test state only to pilot actors), test mode on, main AI consent current, no current answer. */
export function shouldInviteFreeTier({ signedIn, freeTier, mainAiConsentCurrent }: FreeTierInputs) {
  if (!signedIn || !mainAiConsentCurrent || !freeTier || freeTier.mode !== "on") return false;
  return freeTier.consent.state === "none" || freeTier.consent.state === "stale";
}

/** The privacy card shows while test mode is on, and whenever a grant exists so it can always be withdrawn. */
export function showFreeTierCard({ signedIn, freeTier }: Pick<FreeTierInputs, "signedIn" | "freeTier">) {
  if (!signedIn || !freeTier) return false;
  return freeTier.mode === "on" || freeTier.consent.state === "granted";
}

/**
 * The card's paragraph. The Google free-service text only while test mode is on; a grant kept after the test ended (or
 * with no test) shows no paragraph, only its status line and "Rút đồng ý" (no new copy until the Owner decides).
 */
export function cardBodyText(freeTier: FreeTierTestState): string | null {
  if (freeTier.consent.state !== "granted") return FREE_TIER_COPY.cardOff;
  return freeTier.mode === "on" ? FREE_TIER_COPY.cardGranted : null;
}

/** The learner may agree from the card only while test mode is on and the main AI consent is current. */
export function canGrantFreeTier({ signedIn, freeTier, mainAiConsentCurrent }: FreeTierInputs) {
  return signedIn && mainAiConsentCurrent && !!freeTier && freeTier.mode === "on" && freeTier.consent.state !== "granted";
}

export function cardStatusText(freeTier: FreeTierTestState) {
  const { state, at } = freeTier.consent;
  if (state === "granted") return `Đã đồng ý ngày ${formatViDate(at)}`;
  if (state === "withdrawn") return `Chưa đồng ý · đã rút ngày ${formatViDate(at)}`;
  return "Chưa đồng ý";
}

/** Local state after a saved choice, so the screen updates before the next capability read. */
export function withFreeTierChoice(freeTier: FreeTierTestState, granted: boolean, nowIso: string): FreeTierTestState {
  const previous = freeTier.consent.state;
  const state = granted ? "granted" : previous === "granted" ? "withdrawn" : "declined";
  return { ...freeTier, consent: { state, at: nowIso } };
}

const ENDED_KEY = "mcy.aiFreeTierEndedSeen";
type KeyStore = Pick<Storage, "getItem" | "setItem">;
function endedKey(userId: string, endedAt: string) { return `${ENDED_KEY}:${userId}:${endedAt}`; }

/** Trial-ended note: only for a learner who answered during the test, once per ended trial, until "Đã hiểu". */
export function showEndedNote(userId: string | null, freeTier: FreeTierTestState | null | undefined, store: KeyStore | null) {
  if (!userId || !freeTier || freeTier.mode !== "ended" || !freeTier.endedAt) return false;
  if (freeTier.consent.state === "none") return false;
  try { return store?.getItem(endedKey(userId, freeTier.endedAt)) !== "1"; } catch { return true; }
}

export function dismissEndedNote(userId: string, endedAt: string, store: KeyStore | null) {
  try { store?.setItem(endedKey(userId, endedAt), "1"); } catch { /* storage blocked: the note returns next session */ }
}

export function browserStore(): KeyStore | null {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}
