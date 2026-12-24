import { MobileScroll } from "../../mobile";
import { DemoNote, Eyebrow } from "../../app/ui/controls";

export function DiscoverDetailScreen() {
  return <MobileScroll className="mcy-scroll"><main className="mcy-page mcy-discover-detail"><Eyebrow>HƯỚNG DẪN</Eyebrow><h1>Tự chọn nội dung theo điều bạn cần hôm nay.</h1><section className="mcy-article-body"><ul><li>Bạn tự chọn: một chuỗi Chút hoặc từng bài trong Khám phá.</li><li>MCY chưa chọn bài theo check-in; video chưa được đánh giá theo sức khỏe riêng của bạn.</li><li>Tập theo nhịp của bạn, dừng nếu không phù hợp; ghi cảm nhận nếu bạn muốn.</li></ul></section><DemoNote>Đây là hướng dẫn sử dụng chung, không phải tư vấn y tế. Nếu cần chăm sóc, hãy tìm hỗ trợ phù hợp tại nơi bạn đang ở.</DemoNote></main></MobileScroll>;
}
