import { cloneElement, isValidElement, useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from "react";
import { LABEL_HELP, type LabelHelpTopic } from "./lessonLabels";
import "./teacher-wave-a.css";

// Wave A (Owner 29/11, decision 6): written guides with pictures first; short videos only if feedback says the articles are not
// enough. Every "?" opens a short explanation right under the field, by tap (tablets have no hover). All wording here is draft
// text for the Owner to approve; pictures are taken from the fictional test fixture, never from real accounts.
export type HelpTopic = "link" | "duration" | "title" | "summary" | "areas" | "courseType" | "selectAll" | "status" | LabelHelpTopic;
const help: Record<HelpTopic, { title: string; body: string; good?: string; avoid?: string }> = {
  link: { title: "Link YouTube", body: "Địa chỉ video trên kênh YouTube của chính bạn. Mở video trên YouTube, bấm Chia sẻ, chọn Sao chép đường liên kết rồi dán vào đây.", good: "youtu.be/AbC123xYz_0 hoặc youtube.com/shorts/AbC123xYz_0", avoid: "Link video của người khác, hoặc link cả danh sách phát." },
  duration: { title: "Thời lượng", body: "Độ dài video, viết phút:giây. MCY tự điền khi trình phát báo số; bạn vẫn sửa được.", good: "0:43 hoặc 12:05", avoid: "“43 giây” hay “12 phút” viết bằng chữ." },
  title: { title: "Tên bài", body: "Ngắn, nói bài làm gì. Học viên đọc tên trước tiên.", good: "Giãn cổ 5 phút", avoid: "“Bài 1” hay tên chỉ người soạn hiểu." },
  summary: { title: "Tóm tắt", body: "1–2 câu cho học viên biết bài này giúp gì và tập ở đâu. Học viên đọc câu này trước khi bấm xem.", good: "Một chuỗi ngắn để vai và cổ nhẹ hơn sau khi ngồi lâu. Ngồi trên ghế, không cần thảm.", avoid: "“Chữa đau vai gáy.” MCY không hứa chữa bệnh." },
  areas: { title: "Vùng cơ thể", body: "Học viên tìm bài theo vùng. Chỉ chọn những vùng bài thật sự tập trung vào; không chọn vùng nào thì bài không hiện trong mục tìm theo vùng.", good: "Bài thả lỏng vai: chọn Cổ và vai.", avoid: "Chọn hết mọi vùng cho dễ được thấy." },
  courseType: { title: "Loại khóa", body: "Hiện làm được Khóa video: gom các bài video của bạn theo thứ tự học. Lớp nhóm trực tuyến và PT 1-1 đang được chuẩn bị, chưa chọn được." },
  selectAll: { title: "Chọn tất cả", body: "Chỉ chọn những bài đang thấy sau khi tìm và lọc. Bấm cả dòng để chọn hay bỏ một bài.", good: "Gõ “vai” vào ô tìm rồi bấm Chọn tất cả: chọn mọi bài có chữ “vai” trong tên." },
  ...LABEL_HELP,
  status: { title: "Trạng thái duyệt", body: "Nháp: chưa gửi. Chờ duyệt: Owner đang xem, bài tạm khóa sửa. Cần sửa: Owner ghi chú, bạn sửa rồi gửi lại. Đã duyệt: Owner đã duyệt; học viên thấy khi Owner bật hiển thị." },
};

// A field with its label, an optional "?" and an optional hint; the explanation opens below the field and closes on a second tap,
// on Escape or on a tap anywhere else.
export function Field({ label, topic, hint, children, id: given }: { label: string; topic?: HelpTopic; hint?: ReactNode; children: ReactNode; id?: string }) {
  const auto = useId();
  const id = given ?? `tw-${auto}`;
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => { if (box.current && !box.current.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);
  const text = topic ? help[topic] : null;
  return <div className="tw-field" ref={box}>
    <div className="tw-label-row"><label htmlFor={id}>{label}</label>
      {text && <button type="button" className="tw-help-button" aria-expanded={open} aria-controls={`${id}-help`} aria-label={`Giải thích: ${text.title}`} onClick={() => setOpen(o => !o)}>?</button>}</div>
    {isValidElement(children) ? cloneElement(children as ReactElement<{ id?: string; "aria-describedby"?: string }>, { id, "aria-describedby": hint ? `${id}-hint` : undefined }) : children}
    {hint && <span className="tw-hint" id={`${id}-hint`}>{hint}</span>}
    {text && open && <HelpPanel id={`${id}-help`} topic={topic!} />}
  </div>;
}

// A "?" for a group of controls (a fieldset or a list) where there is no single input to label.
export function HelpToggle({ topic }: { topic: HelpTopic }) {
  const auto = useId();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => { if (box.current && !box.current.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  return <span className="tw-help-inline" ref={box}>
    <button type="button" className="tw-help-button" aria-expanded={open} aria-controls={`tw-${auto}-help`} aria-label={`Giải thích: ${help[topic].title}`} onClick={() => setOpen(o => !o)}>?</button>
    {open && <HelpPanel id={`tw-${auto}-help`} topic={topic} />}
  </span>;
}

function HelpPanel({ id, topic }: { id: string; topic: HelpTopic }) {
  const text = help[topic];
  return <span id={id} className="tw-help-panel" role="note">
    <b>{text.title}</b><span>{text.body}</span>
    {text.good && <span className="tw-help-good"><b>Ví dụ tốt:</b> {text.good}</span>}
    {text.avoid && <span className="tw-help-avoid"><b>Tránh:</b> {text.avoid}</span>}
  </span>;
}

type Guide = { id: string; title: string; meta: string; need?: string; steps: { text: ReactNode; shot?: { src: string; alt: string } }[]; tip?: string };
const guides: Guide[] = [
  { id: "first-lesson", title: "Tạo bài video đầu tiên", meta: "6 bước · 3 phút đọc", need: "Bạn cần: một video đã đăng trên kênh YouTube của chính bạn, và cho phép nhúng.",
    steps: [
      { text: <>Ở “Việc của tôi”, bấm ô lớn <b>Tạo bài video</b>.</>, shot: { src: "/staff-guide/home.png", alt: "Trang Việc của tôi với ô Tạo bài video" } },
      { text: <>Mở video trên YouTube, bấm <b>Chia sẻ</b>, chép link. Quay lại MCY, dán vào ô lớn. MCY tự lấy thời lượng và khung hình.</>, shot: { src: "/staff-guide/lesson-link.png", alt: "Bước 1: ô link đã dán và các dấu MCY tự nhận" } },
      { text: <>Gõ tên bài và 1–2 câu tóm tắt. Chọn vùng cơ thể. Bấm <b>Tiếp</b>.</> },
      { text: <>Khai nhãn cho Chút: nhịp, có nằm sàn không, mức hướng dẫn. Thiếu nhãn bạn vẫn lưu và gửi được, nhưng Chút chưa dùng bài này.</> },
      { text: <>Xem thẻ bài như học viên sẽ thấy. Sai thì bấm <b>Quay lại</b>.</> },
      { text: <>Chọn <b>Gửi Owner xem</b>. Bài sẽ hiện ở “Đang chờ Owner”.</>, shot: { src: "/staff-guide/lesson-send.png", alt: "Bước Gửi: ba lựa chọn gửi" } },
    ], tip: "Không lấy được thời lượng? Bấm phát video một lần, hoặc tự gõ phút:giây vào ô." },
  { id: "course", title: "Tạo khóa từ bài của bạn", meta: "4 bước",
    steps: [
      { text: <>Ở “Việc của tôi”, bấm <b>Tạo khóa</b>. Chọn <b>Khóa video</b>, gõ tên và mô tả khóa.</> },
      { text: <>Tìm bài bằng ô tìm hoặc lọc theo trạng thái. Bấm cả dòng để chọn, hoặc <b>Chọn tất cả</b> những bài đang thấy.</>, shot: { src: "/staff-guide/course-pick.png", alt: "Chọn và sắp bài trong khóa" } },
      { text: <>Giữ biểu tượng sáu chấm và kéo để đổi thứ tự, hoặc dùng nút <b>Lên</b>, <b>Xuống</b>.</> },
      { text: <>Xem khóa như học viên thấy, rồi <b>Gửi Owner xem</b>. Học viên chỉ thấy những bài đã được duyệt.</> },
    ] },
  { id: "status", title: "Bài của tôi đang ở đâu?", meta: "Đọc các trạng thái",
    steps: [
      { text: <><b>Nháp</b>: chỉ bạn thấy, chưa gửi.</> },
      { text: <><b>Chờ duyệt</b>: Owner đang xem. Trong lúc chờ, bài tạm khóa sửa.</> },
      { text: <><b>Cần sửa</b>: Owner ghi chú cho bạn. Ghi chú hiện ở “Đang chờ bạn”.</> },
      { text: <><b>Đã duyệt</b>: Owner đã duyệt. Học viên thấy bài khi Owner bật hiển thị, qua một khóa đang hiện. Mục “Theo dõi” cho biết bài đã hiện chưa.</> },
    ] },
  { id: "fix", title: "Sửa bài khi Owner nhờ", meta: "3 bước",
    steps: [
      { text: <>Ở “Việc của tôi”, mục <b>Đang chờ bạn</b>, đọc ghi chú của Owner.</> },
      { text: <>Bấm <b>Sửa bài</b>. Trang tạo bài mở ở bước Nội dung với bài cũ đã điền sẵn.</> },
      { text: <>Sửa đúng chỗ Owner nhờ, đi tới bước Gửi và bấm <b>Gửi Owner xem</b>. Bản cũ vẫn được giữ.</> },
    ] },
  { id: "tablet", title: "Dùng trên máy tính bảng", meta: "Mẹo cầm và chạm",
    steps: [
      { text: <>Cầm dọc cũng được: mọi trang một cột, nút chính nằm ở cuối trang.</> },
      { text: <>Thanh bên thu vào nút <b>Menu</b> ở trên cùng.</> },
      { text: <>Bài đang soạn tự lưu trên máy này. Thoát giữa chừng rồi vào lại, bấm <b>Làm tiếp</b> ở “Việc của tôi”. Đổi sang máy khác thì chưa thấy bản đang soạn.</> },
    ] },
];
const soon = [{ title: "Hồ sơ và chứng chỉ", meta: "Sắp có" }, { title: "Cùng soạn bài với người mời", meta: "Sắp có" }];

export function TeacherGuide({ initial = "first-lesson" }: { initial?: string }) {
  const [open, setOpen] = useState(guides.some(g => g.id === initial) ? initial : "first-lesson");
  const guide = guides.find(g => g.id === open) ?? guides[0];
  const article = useRef<HTMLElement>(null);
  return <section className="owner-panel tw-guide" aria-label="Hướng dẫn">
    <div className="tw-guide-list">
      <span className="tw-kicker">Hướng dẫn</span>
      <ul aria-label="Các bài hướng dẫn">
        {guides.map(g => <li key={g.id}><button type="button" aria-current={g.id === open ? "true" : undefined} onClick={() => { setOpen(g.id); if (article.current && typeof article.current.scrollIntoView === "function") article.current.scrollIntoView({ block: "nearest" }); }}><b>{g.title}</b><span>{g.meta}</span></button></li>)}
        {soon.map(g => <li key={g.title}><span className="tw-guide-soon"><b>{g.title}</b><span>{g.meta}</span></span></li>)}
      </ul>
      <button type="button" className="tw-button tw-ghost" onClick={() => { try { window.print(); } catch { /* print unavailable */ } }}>In hoặc lưu PDF</button>
    </div>
    <article className="tw-article" ref={article} aria-label={guide.title}>
      <p className="tw-kicker">Hướng dẫn</p>
      <h2>{guide.title}</h2>
      {guide.need && <p className="tw-muted">{guide.need}</p>}
      <ol className="tw-steps-list">{guide.steps.map((step, i) => <li key={i}><span className="tw-num" aria-hidden="true">{i + 1}</span><div><p>{step.text}</p>
        {step.shot && <figure className="tw-shot"><img src={step.shot.src} alt={step.shot.alt} loading="lazy" onError={e => { (e.currentTarget.parentElement as HTMLElement).hidden = true; }} /></figure>}</div></li>)}</ol>
      {guide.tip && <p className="tw-note">{guide.tip}</p>}
      <p className="tw-muted tw-small">Ảnh chụp từ bản thử với dữ liệu giả, không có tên hay email người thật.</p>
    </article>
  </section>;
}
