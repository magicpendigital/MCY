import { useState } from "react";
import { readLocal, writeLocal } from "./localDraft";
import { READ_ONLY_REASON, readOnlyProps } from "./TeacherAgreementNotices";

// The reason text of the first tile; the switched-off list buttons below are described by it (aria-describedby), not left with a bare disabled attribute.
const WHY = "tma-why-home";

// Wave A (board A1, Owner approved 29/11): the teacher's first page answers "what do I do now?". Three large ways in, then what waits
// for the teacher (Owner asked for changes, work left half-done on this device), then what waits for the Owner. "Bắt đầu" shows for
// every new teacher (Owner 29/11) until its three steps are done or the teacher hides it; that choice is kept on this device only.
export type HomeRow = { item_id: string; kind: string; title: string; status: "draft" | "submitted"; review: { decision: string } };
type Start = { nameChecked: boolean; hidden: boolean };
const validStart = (v: unknown): v is Start => !!v && typeof v === "object" && typeof (v as Start).nameChecked === "boolean" && typeof (v as Start).hidden === "boolean";

export function TeacherHome({ userId, label, rows, notes, localLesson, localCourse, onNewLesson, onNewCourse, onGuide, onFix, onOpen, onResumeLesson, onResumeCourse, onDropLocal, readOnly = false }: {
  userId: string; label: string | null; rows: HomeRow[] | null; notes: Map<string, string>;
  localLesson: { title: string; at: string } | null; localCourse: { title: string; at: string } | null;
  onNewLesson: () => void; onNewCourse: () => void; onGuide: () => void; onFix: (row: HomeRow) => void; onOpen: (row: HomeRow) => void;
  onResumeLesson: () => void; onResumeCourse: () => void; onDropLocal: (name: "lesson" | "course") => void;
  /** Part A of the image agreement is not held (board TM3): creating and fixing are switched off, with the reason shown. */
  readOnly?: boolean;
}) {
  const [start, setStart] = useState<Start>(() => readLocal(userId, "start", validStart) ?? { nameChecked: false, hidden: false });
  const keep = (next: Start) => { setStart(next); writeLocal(userId, "start", next); };
  const lessons = (rows ?? []).filter(r => r.kind === "video_lesson");
  const changes = (rows ?? []).filter(r => r.status === "submitted" && r.review.decision === "changes_requested");
  const waiting = (rows ?? []).filter(r => r.status === "submitted" && (r.review.decision === "pending" || r.review.decision === "withdrawn"));
  const steps = [
    { done: start.nameChecked, name: "Kiểm tra tên và lời giới thiệu", text: label ? `Tên hiển thị: ${label}. Sai thì báo Owner. Học viên chỉ thấy tên khi bạn có ít nhất một chứng chỉ được Owner nhận.` : "Tên chỉ hiện khi Owner kích hoạt hồ sơ giảng viên của bạn và bạn có ít nhất một chứng chỉ được Owner nhận." },
    { done: lessons.length > 0, name: "Tạo bài video đầu tiên", text: "Dán link YouTube của bạn, MCY điền phần còn lại." },
    { done: lessons.some(l => l.status !== "draft"), name: "Gửi Owner xem", text: "Owner đọc và duyệt trước khi học viên thấy." },
  ];
  const doneCount = steps.filter(s => s.done).length;
  const showStart = rows !== null && !start.hidden && doneCount < steps.length;
  const when = (at: string) => { const d = new Date(at); return Number.isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(d); };
  const kindName = (r: HomeRow) => r.kind === "course_group" ? "Khóa" : "Bài";

  return <div className="tw-home">
    <div className="tw-home-head"><h2>Chào {label ?? "bạn"}, hôm nay bạn muốn làm gì?</h2></div>
    <div className="tw-tiles">
      <button type="button" className={"tw-tile is-main" + (readOnly ? " tma-off" : "")} aria-disabled={readOnly ? "true" : undefined} onClick={readOnly ? undefined : onNewLesson}><b>Tạo bài video</b><span id={readOnly ? WHY : undefined}>{readOnly ? READ_ONLY_REASON : "Dán link YouTube, MCY tự điền thời lượng và khung hình."}</span></button>
      <button type="button" className={"tw-tile" + (readOnly ? " tma-off" : "")} aria-disabled={readOnly ? "true" : undefined} disabled={!readOnly && rows !== null && lessons.length === 0} onClick={readOnly ? undefined : onNewCourse}><b>Tạo khóa</b><span>{readOnly ? READ_ONLY_REASON : rows !== null && lessons.length === 0 ? "Cần có ít nhất một bài video trước." : "Gom bài của bạn theo thứ tự học."}</span></button>
      <button type="button" className="tw-tile" onClick={onGuide}><b>Đọc hướng dẫn</b><span>Bài viết có ảnh, từng bước.</span></button>
    </div>

    {showStart && <section className="tw-start" aria-label="Bắt đầu">
      <div className="tw-section-head"><h3>Bắt đầu · {doneCount}/3 việc</h3><button type="button" className="tw-button tw-quiet" onClick={() => keep({ ...start, hidden: true })}>Ẩn mục này</button></div>
      <ol className="tw-start-list">{steps.map((s, i) => <li key={s.name} className={s.done ? "is-done" : undefined}>
        <i aria-hidden="true">{s.done ? "✓" : i + 1}</i><span><b>{s.name}</b>{s.done ? <span className="tw-visually-hidden"> (đã xong)</span> : null}<span>{s.text}</span></span>
        {i === 0 && !s.done && <button type="button" className="tw-button" onClick={() => keep({ ...start, nameChecked: true })}>Đã kiểm</button>}
        {i === 1 && !s.done && <button type="button" className="tw-button" {...readOnlyProps(readOnly, WHY)} onClick={readOnly ? undefined : onNewLesson}>Tạo bài</button>}</li>)}</ol>
    </section>}

    <section className="tw-todo" aria-label="Đang chờ bạn"><h3>Đang chờ bạn</h3>
      {rows === null && <p className="tw-muted">Đang tải…</p>}
      {localLesson && <div className="tw-todo-item"><span className="tw-state is-local">Làm dở</span><span><b>Bạn đang làm dở một bài video{localLesson.title.trim() ? `: “${localLesson.title.trim()}”` : ""}</b><span>Lưu trên máy này lúc {when(localLesson.at)}. Chưa gửi máy chủ.</span></span>
        <span className="tw-todo-actions"><button type="button" className="tw-button" {...readOnlyProps(readOnly, WHY)} onClick={readOnly ? undefined : onResumeLesson}>Làm tiếp</button><button type="button" className="tw-button tw-quiet" onClick={() => onDropLocal("lesson")}>Bỏ bài dở</button></span></div>}
      {localCourse && <div className="tw-todo-item"><span className="tw-state is-local">Làm dở</span><span><b>Bạn đang làm dở một khóa{localCourse.title.trim() ? `: “${localCourse.title.trim()}”` : ""}</b><span>Lưu trên máy này lúc {when(localCourse.at)}. Chưa gửi máy chủ.</span></span>
        <span className="tw-todo-actions"><button type="button" className="tw-button" {...readOnlyProps(readOnly, WHY)} onClick={readOnly ? undefined : onResumeCourse}>Làm tiếp</button><button type="button" className="tw-button tw-quiet" onClick={() => onDropLocal("course")}>Bỏ khóa dở</button></span></div>}
      {changes.map(r => <div key={r.item_id} className="tw-todo-item"><span className="tw-state is-changes">Cần sửa</span>
        <span><b>{kindName(r)} “{r.title}”: Owner nhờ bạn sửa.</b><span>{notes.get(r.item_id) ? `Owner ghi: ${notes.get(r.item_id)}` : "Mở bài để đọc ghi chú của Owner."}</span></span>
        <span className="tw-todo-actions"><button type="button" className="tw-button" {...readOnlyProps(readOnly, WHY)} onClick={readOnly ? undefined : () => onFix(r)}>{r.kind === "course_group" ? "Sửa khóa" : "Sửa bài"}</button></span></div>)}
      {rows !== null && !localLesson && !localCourse && changes.length === 0 && <p className="tw-muted">Không có việc nào đang chờ bạn.</p>}
    </section>

    <section className="tw-todo" aria-label="Đang chờ Owner"><h3>Đang chờ Owner</h3>
      {rows !== null && waiting.length === 0 && <p className="tw-muted">Không có bài hay khóa nào đang chờ Owner.</p>}
      {waiting.map(r => <div key={r.item_id} className="tw-todo-item"><span className="tw-state is-waiting">Chờ duyệt</span>
        <span><b>{kindName(r)} “{r.title}”</b><span>Đã gửi, Owner chưa xem xong.</span></span>
        <span className="tw-todo-actions"><button type="button" className="tw-button tw-quiet" onClick={() => onOpen(r)}>Xem</button></span></div>)}
      {waiting.length > 0 && <p className="tw-muted">Bạn chưa cần làm gì. Nếu Owner nhờ sửa, việc đó sẽ hiện ở “Đang chờ bạn”.</p>}
    </section>
  </div>;
}
