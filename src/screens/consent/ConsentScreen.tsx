import { useRef } from "react";
import { ExternalLinkIcon } from "@radix-ui/react-icons";
import { MobileScroll } from "../../mobile";
import { useDemo } from "../../app/state";
import { isCheckinAuthReturn } from "../../app/predicates";
import { AI_CLIENT_ENABLED } from "../../app/aiClientGate";
import { DemoNote, Eyebrow } from "../../app/ui/controls";
import { PUBLIC_POLICY_PAGES, publicPolicyVersionLine } from "./publicPolicyPages";
import { consentCardVisibility, updatedPolicyNotice } from "./consentCards";
import { checkinCanSave } from "../checkin/checkinSave";

export function ConsentScreen() {
  const { state, update } = useDemo();
  const togglePurpose = (key: "aiConsent" | "saveFeedbackConsent" | "teacherShareConsent" | "marketingConsent") => {
    if (key === "aiConsent") update({ aiConsent: !state.aiConsent });
    if (key === "saveFeedbackConsent") update({ saveFeedbackConsent: !state.saveFeedbackConsent });
    if (key === "teacherShareConsent" && state.teacherShareConsent) update({ teacherShareConsent: false });
    if (key === "marketingConsent") update({ marketingConsent: !state.marketingConsent });
  };
  const requiredAccepted = state.termsAccepted && state.privacyAccepted;
  const updatedNotice = updatedPolicyNotice(state.consentBaseline, state.consentPolicyVersions);
  // PL-03 / design board D1-6 (Owner-approved 24/12): see consentCards.ts for which optional cards show and why.
  // Once a card has been shown (the person has it on) it stays for this visit, so withdrawing does not make it vanish under the finger.
  const shown = useRef({ ai: false, marketing: false });
  const visible = consentCardVisibility({ aiClientEnabled: AI_CLIENT_ENABLED, aiConsent: state.aiConsent || state.consentBaseline.ai_processing, marketingConsent: state.marketingConsent || state.consentBaseline.marketing });
  shown.current = { ai: shown.current.ai || visible.ai, marketing: shown.current.marketing || visible.marketing };
  const showAiCard = shown.current.ai, showMarketingCard = shown.current.marketing;
  const purposes = ([
    ...(showAiCard ? [["aiConsent", "Cho phép AI hỗ trợ trao đổi ngắn", "Trợ lý chỉ hoạt động khi máy chủ xác nhận sẵn sàng cho phiên của bạn. Khi bạn xác nhận lựa chọn và đồng ý AI hiện hành, chỉ thời lượng, năng lượng, mục tiêu, mã vùng và sở thích hiện tại được gửi tới dịch vụ AI bên ngoài. Không gửi hội thoại trước đó, tên/email, ghi chú tự do hoặc feedback lịch sử. AI chỉ chọn nội dung đã duyệt, không tạo động tác hoặc chẩn đoán. Bạn có thể rút đồng ý bất cứ lúc nào. Nội dung quyền riêng tư vẫn là bản rà soát, chưa phải văn bản pháp lý cuối cùng.", state.aiConsent] as const] : []),
    ["saveFeedbackConsent", "Lưu check-in cơ thể", "Cho phép lưu các lần check-in và ghi chú để xem trong Hành trình, cùng các buổi tập và câu trả lời sau buổi vào tài khoản. Ghi chú sau buổi chỉ giữ trong phiên.", state.saveFeedbackConsent] as const,
    ["teacherShareConsent", "Chia sẻ với một giáo viên cụ thể", "Chưa có lớp được kết nối. Lựa chọn này luôn tắt cho đến khi bạn chọn rõ người nhận, phạm vi và thời hạn.", state.teacherShareConsent] as const,
    ...(showMarketingCard ? [["marketingConsent", "Nhận tin về nội dung mới", "Tùy chọn; tách khỏi thông báo dịch vụ và nhắc tập.", state.marketingConsent] as const] : []),
  ]);
  return <MobileScroll className="mcy-scroll"><main lang="vi" className="mcy-page mcy-auth-page mcy-consent-screen">
    <Eyebrow>QUYỀN VÀ ĐIỀU KHOẢN</Eyebrow><h1>Bạn chọn dữ liệu nào được dùng.</h1>
    <p className="mcy-lead">Mỗi mục đích là một lựa chọn riêng.</p>
    {state.locale === "en-US" && <div className="mcy-locale-note" role="note">This consent screen is shown in Vietnamese. Consent evidence records the language displayed as vi-VN.</div>}
    <section className="mcy-consent-card required"><span className="mcy-tag">CẦN ĐỂ TIẾP TỤC TRONG APP</span><strong>Điều khoản dịch vụ và thông báo quyền riêng tư</strong>{updatedNotice
        ? <p data-testid="consent-updated-notice">{updatedNotice}</p>
        : <p>Email của bạn đã được xác minh. Đồng ý để tiếp tục sử dụng tài khoản; lựa chọn và phiên bản được ghi thành sự kiện.</p>}
      <ul className="mcy-consent-links" data-testid="consent-policy-links">{PUBLIC_POLICY_PAGES.map(page => <li key={page.key}><a href={page.href} target="_blank" rel="noopener noreferrer" data-policy={page.key}><span><u>{page.label}</u><small>{publicPolicyVersionLine(page)}</small></span><ExternalLinkIcon aria-hidden="true" /></a></li>)}</ul>
      <button aria-pressed={requiredAccepted} onClick={() => { update({ termsAccepted: !requiredAccepted, privacyAccepted: !requiredAccepted }); }}><i>{requiredAccepted ? "✓" : ""}</i>{requiredAccepted ? "Đã đồng ý" : "Tôi đã đọc và đồng ý điều khoản sử dụng và chính sách quyền riêng tư."}</button></section>
    {purposes.map(([key, title, description, value]) => <section className="mcy-consent-card" key={key}><strong>{title}</strong><p>{description}</p><button disabled={key === "teacherShareConsent" && !value} aria-pressed={value} onClick={() => togglePurpose(key)}><i>{value ? "✓" : ""}</i>{key === "teacherShareConsent" && !value ? "Chưa có lớp được kết nối" : value && key !== "saveFeedbackConsent" ? "Rút đồng ý" : value ? "Cho phép" : "Không cho phép"}</button></section>)}
    <div className="mcy-form-error subtle">{showAiCard ? "Từ chối AI, bạn vẫn có thể tự chọn video miễn phí. " : ""}Từ chối lưu thì check-in chỉ còn trong phiên và không được ghi vào tài khoản.</div>
    {state.onboardingComplete && isCheckinAuthReturn(state.authReturnTo) && checkinCanSave(state) && <div className="mcy-consent-card"><strong>Nháp check-in trong phiên này</strong><p>{state.saveFeedbackConsent ? "Xác nhận tiếp tục sẽ gắn nháp với tài khoản của bạn." : "Bạn chưa cho phép lưu check-in; nháp chỉ dùng trong phiên này."} Nếu không muốn dùng nháp nữa, chọn Bỏ nháp.</p></div>}
    <DemoNote>Mỗi thay đổi được ghi thành sự kiện đồng ý riêng của tài khoản. Ngôn ngữ và phiên bản hiển thị được lưu cùng lựa chọn.</DemoNote>
  </main></MobileScroll>;
}
