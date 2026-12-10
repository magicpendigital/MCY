// Early access terms bundled in the app, by version. dts-1 is copied word for word from
// docs/product/EARLY_ACCESS_TERMS_DTS1_DRAFT.vi.md (content approved by the Owner on 8/12; the Owner reported the legal packet approved on 10/12, text unchanged). A programme whose
// consentTextVersion is not here cannot be joined from this app version: the terms must be readable before the button.
export type TermsSection = { heading: string; body: string };

export const EARLY_ACCESS_TERMS: Record<string, readonly TermsSection[]> = {
  "dts-1": [
    { heading: "Đây là gì.", body: "Dùng thử sớm là chương trình cho một nhóm nhỏ dùng thử một tính năng mới của Một chút yoga (hiện là Trợ lý Chút) trước khi mở cho mọi người. Mỗi chương trình có số chỗ và ngày kết thúc." },
    { heading: "Không phải mua bán.", body: "Trong thời gian thử, bạn dùng tính năng không mất phí. Khi chương trình kết thúc, tính năng có thể ngừng hoặc trở thành tính năng trả phí. Chúng tôi không hứa tiếp tục miễn phí." },
    { heading: "Chúng tôi lưu gì.", body: "Tài khoản của bạn đã tham gia chương trình nào, giờ đăng ký, giờ nhận chỗ, giờ rút lui, phiên bản điều khoản bạn đã đồng ý, và lựa chọn \"Cho phép Owner liên hệ qua email\". Email của bạn chỉ hiện cho Owner khi bạn tự bật lựa chọn đó. Chúng tôi không đưa dữ liệu này cho bên thứ ba." },
    { heading: "AI là mục riêng.", body: "Tham gia không bật AI và không gửi gì cho nhà cung cấp AI. Trước khi gửi lựa chọn của bạn cho AI, Chút hỏi đồng ý riêng ở màn Tài khoản; bạn rút đồng ý bất cứ lúc nào." },
    { heading: "Chỗ và hàng chờ.", body: "Hết chỗ thì bạn vào hàng chờ theo thứ tự đăng ký và được nhận tự động khi có chỗ trống. Không chắc sẽ tới lượt trước khi chương trình đóng." },
    { heading: "Rút lui và rút ra.", body: "Bạn rút lui bất cứ lúc nào. Owner có thể rút bạn khỏi chương trình, ví dụ khi dùng sai mục đích hoặc theo yêu cầu của bạn; Owner có thể không cho đăng ký lại chương trình đó." },
    { heading: "Có thể thay đổi hoặc dừng.", body: "Tính năng đang thử, có thể sai, thay đổi hoặc tạm dừng. Trợ lý Chút không thay lời khuyên của người có chuyên môn y tế; khi đau lúc tập, hãy dừng lại." },
    { heading: "Xóa dữ liệu.", body: "Xóa tài khoản thì dòng tham gia của bạn bị xóa ngay. Nếu không, chúng tôi giữ tối đa 12 tháng sau khi chương trình kết thúc rồi xóa." },
    { heading: "Liên hệ.", body: "Magicpen Digital, theo thông tin hỗ trợ trong app." },
  ],
};

export function termsFor(version: string): readonly TermsSection[] | null {
  return Object.prototype.hasOwnProperty.call(EARLY_ACCESS_TERMS, version) ? EARLY_ACCESS_TERMS[version] : null;
}
