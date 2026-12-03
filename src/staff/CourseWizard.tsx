import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Field, HelpToggle } from "./TeacherGuide";
import { writeLocal } from "./localDraft";

// Wave A (board A3, Owner approved 29/11): a free course in four steps (Loại và tên → Chọn và sắp bài → Xem như học viên → Gửi).
// Step 2 is built for a teacher with many lessons: search, status chips, "Chọn tất cả (n)" on the filtered list, whole-row
// tap targets, and an order list that can be dragged with a finger or reordered with Lên/Xuống. Group classes and 1-1 sessions
// show as "sắp có" cards only (wave D). Changes are kept on this device until the teacher saves or sends in step 4.
// benefits / cautions: one idea per line. They are the teacher's own wording (Owner 30/11) and are always sent as unreviewed:
// the server refuses any other flag, and nothing reaches learners until the Owner approves and switches on this course version.
export type CourseForm = { id: string | null; seq: number; title: string; summary: string; lessonIds: string[]; benefits: string; cautions: string };
export type CourseStep = 1 | 2 | 3 | 4;
export type CourseChoice = "submit" | "draft";
export const blankCourse: CourseForm = { id: null, seq: 0, title: "", summary: "", lessonIds: [], benefits: "", cautions: "" };
export const GUIDANCE_MAX_LINES = 8, GUIDANCE_MAX_LENGTH = 300;
const lines = (text: string) => text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
export const guidanceToText = (v: unknown): string => Array.isArray(v) ? v.filter((s): s is string => typeof s === "string").join("\n") : "";
// The guidance sent with a course; absent when both boxes are empty (a course without guidance stays valid).
export const guidanceOf = (form: Pick<CourseForm, "benefits" | "cautions">): { reviewed: false; benefits: string[]; cautions: string[] } | null => {
  const benefits = lines(form.benefits), cautions = lines(form.cautions);
  return benefits.length || cautions.length ? { reviewed: false, benefits, cautions } : null;
};
export const guidanceProblem = (form: Pick<CourseForm, "benefits" | "cautions">): string => {
  for (const [name, text] of [["Lợi ích", form.benefits], ["Lưu ý", form.cautions]] as const) {
    const list = lines(text);
    if (list.length > GUIDANCE_MAX_LINES) return `${name}: tối đa ${GUIDANCE_MAX_LINES} dòng.`;
    if (list.some(l => l.length > GUIDANCE_MAX_LENGTH)) return `${name}: mỗi dòng tối đa ${GUIDANCE_MAX_LENGTH} ký tự.`;
  }
  return "";
};
export type LocalCourse = { form: CourseForm; step: CourseStep; at: string };
export const validLocalCourse = (v: unknown): v is LocalCourse => {
  const d = v as LocalCourse;
  return !!d && typeof d === "object" && !!d.form && typeof d.form.title === "string" && typeof d.form.summary === "string" && Array.isArray(d.form.lessonIds)
    && d.form.lessonIds.every(id => typeof id === "string") && [1, 2, 3, 4].includes(d.step) && typeof d.at === "string"
    && (d.form.benefits === undefined || typeof d.form.benefits === "string") && (d.form.cautions === undefined || typeof d.form.cautions === "string");
};
export type LessonChoice = { item_id: string; title: string; status: "draft" | "submitted"; review: { decision: string } };
type Bucket = "all" | "approved" | "submitted" | "draft" | "changes";
const bucketName: Record<Bucket, string> = { all: "Tất cả", approved: "Đã duyệt", submitted: "Chờ duyệt", draft: "Nháp", changes: "Cần sửa" };
const bucketOf = (l: LessonChoice): Exclude<Bucket, "all"> => l.status === "draft" ? "draft" : l.review.decision === "approved" ? "approved" : l.review.decision === "changes_requested" ? "changes" : "submitted";
const stepNames = ["Loại và tên", "Chọn và sắp bài", "Xem như học viên", "Gửi"] as const;
const fold = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

export function CourseWizard({ userId, initial, initialStep, lessons, statusLabel, busy, stale, authorLabel, onError, onSend, onClose }: {
  userId: string; initial: CourseForm; initialStep: CourseStep; lessons: LessonChoice[]; statusLabel: (l: LessonChoice) => string;
  busy: boolean; stale: boolean; authorLabel: string | null; onError: (message: string) => void; onSend: (form: CourseForm, choice: CourseChoice) => void; onClose: () => void;
}) {
  const [form, setForm] = useState<CourseForm>({ ...blankCourse, ...initial });   // older drafts on this device have no benefits/cautions
  const [step, setStep] = useState<CourseStep>(initialStep);
  const [reached, setReached] = useState<CourseStep>(initial.id ? 4 : initialStep);
  const [choice, setChoice] = useState<CourseChoice>("submit");
  const [query, setQuery] = useState("");
  const [bucket, setBucket] = useState<Bucket>("all");
  const [dragging, setDragging] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const dirty = useRef(initial.lessonIds.length > 0 && !initial.id);
  const orderRef = useRef<HTMLOListElement>(null);
  const set = (patch: Partial<CourseForm>) => { dirty.current = true; setForm(f => ({ ...f, ...patch })); };

  useEffect(() => {
    if (!dirty.current) return;
    const timer = window.setTimeout(() => {
      const at = new Date().toISOString();
      if (writeLocal(userId, "course", { form, step, at } satisfies LocalCourse)) setSavedAt(at);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [form, step, userId]);

  const titleOf = (id: string) => lessons.find(l => l.item_id === id)?.title ?? id;
  const rowOf = (id: string) => lessons.find(l => l.item_id === id);
  const approved = form.lessonIds.filter(id => rowOf(id)?.review.decision === "approved").length;
  const countLine = `${approved}/${form.lessonIds.length} bài đã được Owner duyệt. Học viên chỉ thấy những bài đã duyệt, sau khi Owner duyệt và bật hiển thị khóa.`;
  const shown = lessons.filter(l => (bucket === "all" || bucketOf(l) === bucket) && (!query.trim() || fold(l.title).includes(fold(query.trim()))));
  const addable = shown.filter(l => !form.lessonIds.includes(l.item_id));

  const toggle = (id: string, on: boolean) => set({ lessonIds: on ? (form.lessonIds.includes(id) ? form.lessonIds : [...form.lessonIds, id]) : form.lessonIds.filter(x => x !== id) });
  const move = (index: number, by: -1 | 1) => {
    if (index + by < 0 || index + by >= form.lessonIds.length) return;
    const next = form.lessonIds.slice(); const [item] = next.splice(index, 1); next.splice(index + by, 0, item);
    set({ lessonIds: next });
  };
  // Drag by the handle only (44 px, touch-action none), so scrolling the page with a finger elsewhere still works. The new place is
  // where the pointer is among the other rows' midpoints; keyboard and screen-reader users keep the Lên/Xuống buttons.
  const dragStart = (event: ReactPointerEvent<HTMLButtonElement>, id: string) => {
    event.preventDefault();
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable: moves still arrive while over the handle */ }
    setDragging(id);
  };
  const dragMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!dragging || !orderRef.current) return;
    const others = Array.from(orderRef.current.querySelectorAll<HTMLElement>("[data-lesson-id]")).filter(el => el.dataset.lessonId !== dragging);
    const target = others.filter(el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2 < event.clientY; }).length;
    const rest = form.lessonIds.filter(id => id !== dragging);
    const next = [...rest.slice(0, target), dragging, ...rest.slice(target)];
    if (next.join("|") !== form.lessonIds.join("|")) set({ lessonIds: next });
  };
  const dragEnd = () => setDragging(null);

  const problemFor = (to: CourseStep): string => {
    if (to >= 2 && (!form.title.trim() || !form.summary.trim())) return "Khóa cần tên và mô tả.";
    if (to >= 2 && guidanceProblem(form)) return guidanceProblem(form);
    if (to >= 3 && !form.lessonIds.length) return "Chọn ít nhất một bài video của bạn.";
    return "";
  };
  const go = (to: CourseStep) => {
    const issue = to > step ? problemFor(to) : "";
    if (issue) { onError(issue); return; }
    onError(""); dirty.current = true; setStep(to); if (to > reached) setReached(to);
  };
  // "Thoát" keeps the work on this device at once (the timed save may not have run yet); "Việc của tôi" then offers "Làm tiếp".
  const exit = () => { if (dirty.current) writeLocal(userId, "course", { form, step, at: new Date().toISOString() } satisfies LocalCourse); onClose(); };
  const next = () => { if (step < 4) go((step + 1) as CourseStep); else { const issue = problemFor(3); if (issue) { onError(issue); return; } onSend(form, choice); } };

  return <form className="owner-hub-compose tw-wizard" aria-label="Soạn khóa miễn phí" onSubmit={e => { e.preventDefault(); next(); }}>
    <fieldset disabled={busy || stale}><legend>{form.id ? "Sửa khóa (tạo phiên bản mới)" : "Tạo khóa"}</legend>
      <ol className="tw-stepper" aria-label="Các bước tạo khóa">{stepNames.map((name, i) => {
        const n = (i + 1) as CourseStep;
        return <li key={name} aria-current={step === n ? "step" : undefined} className={n < step ? "is-done" : undefined}>
          <button type="button" disabled={n > reached} onClick={() => go(n)}><i aria-hidden="true">{n}</i>{name}</button></li>;
      })}</ol>

      {step === 1 && <>
        <fieldset className="tw-types"><legend>Loại khóa <HelpToggle topic="courseType" /></legend>
          <label className="tw-type is-on"><input type="radio" name="tw-course-type" checked readOnly /><span><b>Khóa video</b><span>Các bài video của bạn theo thứ tự học. Miễn phí.</span></span></label>
          <div className="tw-type is-soon" aria-disabled="true"><span><b>Lớp nhóm trực tuyến</b><span>Sắp có</span></span></div>
          <div className="tw-type is-soon" aria-disabled="true"><span><b>PT 1-1</b><span>Sắp có</span></span></div>
        </fieldset>
        <Field label="Tên khóa" hint="Ví dụ: “Buổi sáng nhẹ cho người ngồi nhiều”.">
          <input maxLength={200} value={form.title} onChange={e => set({ title: e.target.value })} />
        </Field>
        <Field label="Mô tả: khóa dành cho ai, học được gì">
          <textarea maxLength={1000} value={form.summary} onChange={e => set({ summary: e.target.value })} />
        </Field>
        <Field label="Lợi ích của khóa (không bắt buộc, mỗi dòng một ý)" hint={`Tối đa ${GUIDANCE_MAX_LINES} dòng, mỗi dòng ${GUIDANCE_MAX_LENGTH} ký tự. Viết cảm nhận và mục đích tập, không hứa chữa hay điều trị bệnh.`}>
          <textarea maxLength={GUIDANCE_MAX_LINES * (GUIDANCE_MAX_LENGTH + 1)} value={form.benefits} onChange={e => set({ benefits: e.target.value })} />
        </Field>
        <Field label="Lưu ý khi tập (không bắt buộc, mỗi dòng một ý)" hint="Ví dụ khi nào nên dừng, ai nên hỏi thầy cô hoặc bác sĩ trước.">
          <textarea maxLength={GUIDANCE_MAX_LINES * (GUIDANCE_MAX_LENGTH + 1)} value={form.cautions} onChange={e => set({ cautions: e.target.value })} />
        </Field>
        <p className="tw-note">Khóa miễn phí. Phần lợi ích và lưu ý là lời của bạn; học viên chỉ thấy sau khi Owner duyệt và bật khóa. Nhãn "Chuyên gia đã thẩm định" chỉ Owner bật được, cho đúng phiên bản; mỗi lần bạn sửa chữ là một phiên bản mới và nhãn bắt đầu ở trạng thái tắt.</p>
      </>}

      {step === 2 && <div className="tw-pick">
        <div className="tw-pick-tools">
          <label className="tw-search"><span className="tw-visually-hidden">Tìm bài theo tên</span>
            <input type="search" placeholder="Tìm bài theo tên" value={query} onChange={e => setQuery(e.target.value)} /></label>
          <div className="tw-chips" role="group" aria-label="Lọc bài theo trạng thái">{(Object.keys(bucketName) as Bucket[]).map(b =>
            <button key={b} type="button" aria-pressed={bucket === b} onClick={() => setBucket(b)}>{bucketName[b]}</button>)}<HelpToggle topic="status" /></div>
          <div className="tw-select-all">
            <button type="button" className="tw-button" disabled={addable.length === 0} onClick={() => set({ lessonIds: [...form.lessonIds, ...addable.map(l => l.item_id)] })}>Chọn tất cả ({addable.length})</button>
            <button type="button" className="tw-button tw-quiet" disabled={form.lessonIds.length === 0} onClick={() => set({ lessonIds: [] })}>Bỏ chọn tất cả</button>
            <HelpToggle topic="selectAll" />
          </div>
        </div>
        <div className="tw-pick-columns">
          <fieldset className="tw-pick-list"><legend>Chọn bài video của bạn ({shown.length})</legend>
            {shown.length === 0 && <p className="tw-muted">Không có bài nào khớp tìm kiếm hoặc bộ lọc.</p>}
            {shown.map(l => <label key={l.item_id} className={`tw-pick-row${form.lessonIds.includes(l.item_id) ? " is-on" : ""}`}>
              <input type="checkbox" checked={form.lessonIds.includes(l.item_id)} onChange={e => toggle(l.item_id, e.target.checked)} />
              <span><b>{l.title}</b> <span className="tw-muted">({statusLabel(l)})</span></span></label>)}
          </fieldset>
          <div className="tw-order">
            <h4>Thứ tự trong khóa ({form.lessonIds.length})</h4>
            {form.lessonIds.length === 0 ? <p className="tw-muted">Chưa chọn bài nào.</p>
              : <ol ref={orderRef} aria-label="Thứ tự bài trong khóa">{form.lessonIds.map((id, i) => <li key={id} data-lesson-id={id} className={dragging === id ? "is-dragging" : undefined}>
                <button type="button" className="tw-handle" aria-label={`Kéo để đổi chỗ “${titleOf(id)}”`} onPointerDown={e => dragStart(e, id)} onPointerMove={dragMove} onPointerUp={dragEnd} onPointerCancel={dragEnd} onKeyDown={e => {
                  if (e.key === "ArrowUp") { e.preventDefault(); move(i, -1); } else if (e.key === "ArrowDown") { e.preventDefault(); move(i, 1); } }}>⋮⋮</button>
                <span className="tw-order-name"><i aria-hidden="true">{i + 1}</i>{titleOf(id)}</span>
                <button type="button" className="tw-button tw-quiet" aria-label={`Đưa “${titleOf(id)}” lên`} disabled={i === 0} onClick={() => move(i, -1)}>Lên</button>
                <button type="button" className="tw-button tw-quiet" aria-label={`Đưa “${titleOf(id)}” xuống`} disabled={i === form.lessonIds.length - 1} onClick={() => move(i, 1)}>Xuống</button></li>)}</ol>}
            {form.lessonIds.length > 0 && <p className="owner-inline-warning" data-testid="course-approved-count">{countLine}</p>}
          </div>
        </div>
      </div>}

      {step === 3 && <section className="tw-preview" aria-label="Xem trước khóa như học viên thấy">
        <div className="tw-phone"><div className="tw-card">
          <b>{form.title.trim()}</b>
          <span className="tw-card-author">{authorLabel ? `Giảng viên: ${authorLabel}` : "Tên giảng viên hiện khi hồ sơ được duyệt và có chứng chỉ được Owner nhận"}</span>
          <span>{form.summary.trim()}</span>
          {guidanceOf(form) && <div data-testid="course-guidance-preview"><b>Lợi ích và lưu ý</b>
            {lines(form.benefits).length > 0 && <ul aria-label="Lợi ích">{lines(form.benefits).map((l, i) => <li key={i}>{l}</li>)}</ul>}
            {lines(form.cautions).length > 0 && <ul aria-label="Lưu ý">{lines(form.cautions).map((l, i) => <li key={i}>{l}</li>)}</ul>}</div>}
          <ol>{form.lessonIds.map(id => <li key={id}>{titleOf(id)}{rowOf(id)?.review.decision === "approved" ? "" : " · chưa hiện với học viên cho tới khi bài được duyệt"}</li>)}</ol>
        </div></div>
        <p className="tw-note" data-testid="course-approved-count">{countLine}</p>
      </section>}

      {step === 4 && <fieldset className="tw-choices"><legend>Bạn muốn làm gì với khóa này?</legend>
        {([["submit", "Gửi Owner xem", "Owner đọc và duyệt khóa. Mỗi bài trong khóa cũng cần được duyệt."],
          ["draft", "Lưu nháp", "Lưu một phiên bản nháp lên máy chủ. Chưa ai thấy khóa; bạn mở lại ở “Khóa học của tôi”."]] as const).map(([value, name, text]) =>
          <label key={value} className={`tw-choice${choice === value ? " is-on" : ""}`}><input type="radio" name="tw-course-send" value={value} checked={choice === value} onChange={() => setChoice(value)} />
            <span><b>{name}</b><span>{text}</span></span></label>)}
        <p className="tw-note" data-testid="course-approved-count">{countLine} Mỗi lần lưu tạo một phiên bản mới; phiên bản cũ giữ nguyên.</p>
      </fieldset>}

      <div className="owner-form-footer tw-footer">
        {step > 1 ? <button type="button" className="tw-button tw-quiet" onClick={() => go((step - 1) as CourseStep)}>← Quay lại</button> : <span />}
        <span className="tw-saved" data-testid="local-saved">{savedAt ? "Đã lưu nháp trên máy này" : ""}</span>
        <span className="tw-footer-actions">
          <button type="button" className="tw-button tw-quiet" onClick={exit}>Thoát</button>
          <button type="submit" className="owner-primary tw-primary">{step < 4 ? `Tiếp: ${stepNames[step as 1 | 2 | 3]} →` : choice === "submit" ? "Gửi Owner xem" : "Lưu nháp"}</button>
        </span>
      </div>
    </fieldset></form>;
}
