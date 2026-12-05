// Owner acknowledgement texts, copied from board AI4 (draft, "bản nháp, Owner duyệt"; sources viewed 3/12/2026). The words
// below ARE one text version: the BUNDLED_* constants name it and must equal the server's AI_ACK_TEXT_VERSIONS /
// AI_FREE_TIER_ACK_TEXT_VERSION (supabase/functions/_shared/aiProviderSelection.ts) for the same wording. The screen captures
// the server's version when a dialog opens and sends that captured version; if it differs from the bundled one the Owner
// would be agreeing to words this bundle does not show, so nothing is sent and the dialog asks for a page reload.
import type { AiProviderId } from "./aiOwnerHelpers";

export const BUNDLED_ACK_TEXT_VERSIONS: Readonly<Record<AiProviderId, string>> = {
  openrouter: "openrouter-ack-plan-2026-12-05",
  anthropic: "anthropic-ack-plan-2026-12-05",
  gemini: "gemini-ack-plan-2026-12-05",
};
export const BUNDLED_FREE_TIER_ACK_TEXT_VERSION = "gemini-free-tier-test-plan-2026-12-05";

/** The text version these words carry for an acknowledgement kind (paid_tier_no_logs uses the provider's version, like the server). */
export function bundledAckVersion(provider: AiProviderId, kind: "privacy" | "paid_tier_no_logs" | "free_tier_test"): string {
  return kind === "free_tier_test" ? BUNDLED_FREE_TIER_ACK_TEXT_VERSION : BUNDLED_ACK_TEXT_VERSIONS[provider];
}

export type AckLine = { text: string; strong?: boolean; sources?: string[] };
export type AckText = { title: string; intro?: string; lines: AckLine[]; checks: string[] };

const failover: AckLine = { text: "Khi lỗi, lời nhắc có thể được gửi tới cổng kế tiếp trong danh sách.", strong: true };
const failoverTail = "Mỗi cổng có văn bản xác nhận riêng; cổng chưa xác nhận không bao giờ được thử.";
const keyLine = (fingerprint: string): AckLine => ({ text: `Xác nhận này gắn với khóa có dấu ${fingerprint}. Đổi khóa thì phải xác nhận lại.` });

export function privacyText(provider: AiProviderId, fingerprint: string): AckText {
  if (provider === "openrouter") {
    return {
      title: "OpenRouter · quyền riêng tư",
      intro: "Tôi hiểu rằng khi Trợ lý AI gọi qua OpenRouter:",
      lines: [
        { text: "Lời nhắc của học viên đi qua OpenRouter tới nhà cung cấp model đứng sau.", sources: ["O2"] },
        { text: "MCY gửi kèm yêu cầu “không thu thập dữ liệu” và “không lưu” (ZDR), và không cho OpenRouter tự đổi sang nhà cung cấp khác. Chỉ nhà cung cấp OpenRouter ghi là đáp ứng mới được chọn.", sources: ["O2", "O3"] },
        { text: "Nhãn dữ liệu của từng nhà cung cấp là “hiểu biết tốt nhất” của OpenRouter, không phải cam kết của nhà cung cấp.", sources: ["O2"] },
        { text: "Một số điểm cuối có lưu để kiểm tra an toàn vẫn có thể giữ lời nhắc, trừ khi tài khoản OpenRouter đặt “chỉ ZDR”. Tôi tự kiểm cài đặt này trên tài khoản.", sources: ["O3"] },
        { text: "Hạn mức tiêu của khóa trên OpenRouter đặt lại lúc 0 giờ UTC, tức 7 giờ sáng giờ Việt Nam, khác ngày tính tiền của MCY.", sources: ["O4", "O1"] },
        failover, { text: failoverTail },
        keyLine(fingerprint),
      ],
      checks: ["Tôi đã đọc và đồng ý gửi lời nhắc của học viên qua OpenRouter theo nội dung trên."],
    };
  }
  if (provider === "anthropic") {
    return {
      title: "Anthropic · quyền riêng tư",
      intro: "Tôi hiểu rằng khi Trợ lý AI gọi thẳng Anthropic:",
      lines: [
        { text: "Đầu vào và đầu ra qua API thương mại được xoá trong vòng 30 ngày (hai trang của Anthropic diễn đạt hơi khác nhau).", sources: ["A17", "A14"] },
        { text: "Dữ liệu không được dùng để huấn luyện nếu không có cho phép rõ ràng.", sources: ["A14"] },
        { text: "Nội dung bị gắn cờ vi phạm chính sách có thể được giữ tới 2 năm, điểm phân loại tới 7 năm, kể cả khi có chế độ không lưu.", sources: ["A14", "A17"] },
        { text: "Chế độ không lưu (ZDR) chỉ có qua bộ phận bán hàng, theo từng tổ chức. MCY chưa có. Tài khoản nhỏ có xin được không: chưa xác minh.", sources: ["A14"] },
        { text: "Việt Nam có trong danh sách nước được hỗ trợ.", sources: ["A15"] },
        { text: "Tôi đã đồng ý mức lưu 30 ngày cho nhóm thử trên staging." },
        failover, { text: failoverTail },
        keyLine(fingerprint),
      ],
      checks: ["Tôi đã đọc và đồng ý gửi lời nhắc của học viên tới Anthropic theo nội dung trên."],
    };
  }
  return {
    title: "Gemini · quyền riêng tư",
    lines: [
      { text: "Google giữ nhật ký giám sát lạm dụng 55 ngày; nhân viên Google được phép có thể đọc. Chưa thấy cách tắt.", sources: ["G15"] },
      { text: "Dự án tạo từ 26/10/2026 bật sẵn nhật ký lời gọi, giữ tới 55 ngày; tắt được ở trang Logs. Tôi đã kiểm trang Logs của dự án.", sources: ["G16"] },
      { text: "Chưa thấy chế độ không lưu (ZDR) cho Gemini API: chưa xác minh." },
      { text: "Điều khoản yêu cầu từ 18 tuổi, không dùng trong ứng dụng nhắm tới hoặc có khả năng được người dưới 18 tuổi truy cập, và dành cho mục đích chuyên nghiệp hoặc kinh doanh. Rủi ro này là của tôi.", sources: ["G2"] },
      failover, { text: failoverTail },
      keyLine(fingerprint),
    ],
    checks: ["Tôi đã đọc và đồng ý gửi lời nhắc của học viên tới Google Gemini theo nội dung trên."],
  };
}

export function geminiPaidText(fingerprint: string): AckText {
  return {
    title: "Gemini · dùng gói trả phí, không dùng để huấn luyện",
    intro: "Thay thế cho chế độ thử nghiệm: chỉ cần một trong hai còn hiệu lực.",
    lines: [
      { text: "Gói miễn phí dùng dữ liệu để cải thiện sản phẩm và có người xem xét đọc. MCY không được dùng gói miễn phí.", sources: ["G2"] },
      { text: "Gói trả phí (dự án đã bật Cloud Billing) không dùng dữ liệu để huấn luyện.", sources: ["G2", "G1"] },
      { text: "Mã của MCY không tự biết khóa thuộc gói nào. Xác nhận này của tôi là lớp kiểm duy nhất." },
      failover, { text: failoverTail },
    ],
    checks: [`Tôi xác nhận khóa có dấu ${fingerprint} thuộc dự án đã bật Cloud Billing (gói trả phí).`],
  };
}

/** Dialog 8 / 9 (AI2): the two free-tier checkboxes, in the drawn order. */
export const FREE_TIER_CHECKS = [
  "Tôi hiểu nội dung học viên gửi qua Gemini ở chế độ này có thể được Google dùng và người xem duyệt.",
  "Tôi chỉ bật cho nhóm thử và sẽ tắt trước khi mở rộng.",
];

/** "gemini-ack-plan-2026-12-05" -> "5/12/2026" (the date shown beside a text version); "" when the version has no date. */
export function textVersionDate(version: string): string {
  const match = /(\d{4})-(\d{2})-(\d{2})$/.exec(version);
  return match ? `${Number(match[3])}/${Number(match[2])}/${match[1]}` : "";
}
