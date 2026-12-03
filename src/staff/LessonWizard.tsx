import { useEffect, useRef, useState } from "react";
import { AreaPicker } from "./AreaPicker";
import { Field, HelpToggle } from "./TeacherGuide";
import { YoutubePreview, type PlayerProblem } from "./YoutubePreview";
import { durationLabelFrom, youtubeLinkFrom } from "./youtubeInput";
import { writeLocal } from "./localDraft";
import { LESSON_AREAS, lessonAreas } from "../courses/lessonFinder";
import { lessonThumbnailUrl } from "../courses/lessonThumbnail";

// Wave A (board A2, Owner approved 29/11): "Tạo bài video" is its own page in four steps (Link → Nội dung → Xem → Gửi). MCY fills in
// what it can read from the link (id, Shorts frame, duration from the player); the teacher can still change each value. Each change is
// kept on this device; the server only receives the lesson when the teacher chooses to save or send in step 4.
export type LessonForm = { id: string | null; seq: number; title: string; youtubeId: string; summary: string; duration: string; orientation: "portrait" | "landscape"; tags: string; areas: string[] };
export type LessonStep = 1 | 2 | 3 | 4;
export type SendChoice = "submit" | "draft" | "course";
export const blankLesson: LessonForm = { id: null, seq: 0, title: "", youtubeId: "", summary: "", duration: "", orientation: "landscape", tags: "", areas: [] };
export type LocalLesson = { form: LessonForm; step: LessonStep; at: string };
export const validLocalLesson = (v: unknown): v is LocalLesson => {
  const d = v as LocalLesson;
  return !!d && typeof d === "object" && !!d.form && typeof d.form === "object" && typeof d.form.title === "string" && typeof d.form.youtubeId === "string"
    && typeof d.form.summary === "string" && typeof d.form.duration === "string" && Array.isArray(d.form.areas) && [1, 2, 3, 4].includes(d.step) && typeof d.at === "string";
};
const durationPattern = /^\d{1,2}:\d{2}$/;
const stepNames = ["Link", "Nội dung", "Xem", "Gửi"] as const;
const choiceButton: Record<SendChoice, string> = { submit: "Gửi Owner xem", draft: "Lưu nháp", course: "Gửi xem và thêm vào khóa" };
const notRecognised = "MCY chưa nhận ra link này. Hãy mở video trên YouTube, bấm Chia sẻ, chép link rồi dán lại.";

export function LessonWizard({ userId, initial, initialStep, busy, stale, authorLabel, onError, onSend, onClose }: {
  userId: string; initial: LessonForm; initialStep: LessonStep; busy: boolean; stale: boolean; authorLabel: string | null;
  onError: (message: string) => void; onSend: (form: LessonForm, choice: SendChoice) => void; onClose: () => void;
}) {
  const [form, setForm] = useState(initial);
  const [step, setStep] = useState<LessonStep>(initialStep);
  const [reached, setReached] = useState<LessonStep>(initial.id ? 4 : initialStep);
  const [choice, setChoice] = useState<SendChoice>("submit");
  const [autoDuration, setAutoDuration] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [problem, setProblem] = useState<PlayerProblem | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const dirty = useRef(false);
  const link = youtubeLinkFrom(form.youtubeId);
  const set = (patch: Partial<LessonForm>) => { dirty.current = true; setForm(f => ({ ...f, ...patch })); };

  // Kept on this device a moment after each change and on every step change; nothing is written before the teacher changes something.
  useEffect(() => {
    if (!dirty.current) return;
    const timer = window.setTimeout(() => {
      const at = new Date().toISOString();
      if (writeLocal(userId, "lesson", { form, step, at } satisfies LocalLesson)) setSavedAt(at);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [form, step, userId]);

  const changeLink = (value: string) => {
    const next = youtubeLinkFrom(value);
    const patch: Partial<LessonForm> = { youtubeId: value };
    if (next && next.shorts !== null) patch.orientation = next.shorts ? "portrait" : "landscape";
    if (autoDuration && form.duration === autoDuration) patch.duration = "";
    setAutoDuration(null); setWaiting(false); setProblem(null);
    set(patch);
  };
  const gotDuration = (seconds: number) => {
    const label = durationLabelFrom(seconds);
    setWaiting(false);
    if (!label) return;
    setForm(f => (!f.duration.trim() || f.duration === autoDuration) ? { ...f, duration: label } : f);
    setAutoDuration(label);
  };

  const problemFor = (to: LessonStep): string => {
    if (to >= 2) {
      if (!link) return notRecognised;
      if (!durationPattern.test(form.duration.trim())) return "Cần thời lượng dạng phút:giây (ví dụ 0:43). Chờ MCY lấy từ video, bấm phát video một lần, hoặc tự gõ vào ô.";
    }
    if (to >= 3 && (!form.title.trim() || !form.summary.trim())) return "Bài cần tên và tóm tắt.";
    return "";
  };
  const go = (to: LessonStep) => {
    const issue = to > step ? problemFor(to) : "";
    if (issue) { onError(issue); return; }
    onError("");
    dirty.current = true;
    setStep(to);
    if (to > reached) setReached(to);
  };
  // "Thoát" keeps the work on this device at once (the timed save may not have run yet); "Việc của tôi" then offers "Làm tiếp".
  const exit = () => { if (dirty.current) writeLocal(userId, "lesson", { form, step, at: new Date().toISOString() } satisfies LocalLesson); onClose(); };
  const next = () => { if (step < 4) go((step + 1) as LessonStep); else { const issue = problemFor(3); if (issue) { onError(issue); return; } onSend({ ...form, youtubeId: link!.id }, choice); } };
  const suggestion = lessonAreas({ title: form.title }, "gentle");
  const areaName = (id: string) => LESSON_AREAS.find(a => a.id === id)?.label ?? id;
  const thumb = link ? lessonThumbnailUrl(link.id) : null;

  return <form className="owner-hub-compose tw-wizard" aria-label="Soạn bài video" onSubmit={e => { e.preventDefault(); next(); }}>
    <fieldset disabled={busy || stale}><legend>{form.id ? "Sửa bài (tạo phiên bản mới)" : "Tạo bài video"}</legend>
      <ol className="tw-stepper" aria-label="Các bước tạo bài">{stepNames.map((name, i) => {
        const n = (i + 1) as LessonStep;
        return <li key={name} aria-current={step === n ? "step" : undefined} className={n < step ? "is-done" : undefined}>
          <button type="button" disabled={n > reached} onClick={() => go(n)}><i aria-hidden="true">{n}</i>{name}</button></li>;
      })}</ol>

      {step === 1 && <>
        <Field label="Dán link YouTube của bạn" topic="link" hint="Dạng nào cũng được: youtube.com/watch, youtu.be, youtube.com/shorts. Video phải ở trên kênh YouTube của chính bạn.">
          <input className="tw-input-big" inputMode="url" autoComplete="off" spellCheck={false} placeholder="https://youtu.be/…" value={form.youtubeId} onChange={e => changeLink(e.target.value)} />
        </Field>
        {form.youtubeId.trim() !== "" && !link && <p className="owner-inline-warning" data-testid="youtube-id-status">{notRecognised}</p>}
        {link && <p className="tw-muted" data-testid="youtube-id-status">Đã nhận ra video: {link.id}</p>}
        {link && <YoutubePreview key={link.id} id={link.id} portrait={form.orientation === "portrait"} onDuration={gotDuration} onProblem={setProblem} onGaveUp={() => setWaiting(true)} />}
        {link && <div className="tw-badges" aria-live="polite">
          {link.shorts && form.orientation === "portrait" && <span className="tw-auto">Video Shorts: MCY đặt khung dọc</span>}
          {autoDuration && form.duration === autoDuration && <span className="tw-auto" data-testid="duration-auto">Thời lượng {autoDuration}, lấy từ video</span>}
          {!autoDuration && waiting && <span className="tw-auto is-waiting" data-testid="duration-waiting">Chưa lấy được thời lượng. Bấm phát video một lần để MCY lấy thời lượng, hoặc tự gõ vào ô.</span>}
        </div>}
        {problem === "not_embeddable" && <p className="owner-inline-warning" role="alert">Video này tắt chế độ nhúng nên học viên sẽ không xem được trong MCY. Hãy bật “Cho phép nhúng” trong YouTube Studio.</p>}
        {problem === "not_found" && <p className="owner-inline-warning" role="alert">Trình phát YouTube báo không mở được video này. Kiểm tra video còn trên kênh và không đặt riêng tư.</p>}
        <div className="tw-row">
          <Field label="Thời lượng (phút:giây)" topic="duration" hint={autoDuration && form.duration === autoDuration ? "Đã tự điền. Bạn vẫn sửa được nếu muốn." : undefined}>
            <input className="tw-input-short" inputMode="text" placeholder="0:43" value={form.duration} onChange={e => set({ duration: e.target.value })} />
          </Field>
          <Field label="Khung hình">
            <select value={form.orientation} onChange={e => set({ orientation: e.target.value as LessonForm["orientation"] })}><option value="portrait">Dọc</option><option value="landscape">Ngang</option></select>
          </Field>
        </div>
      </>}

      {step === 2 && <>
        <Field label="Tên bài" topic="title" hint="Ngắn, nói bài làm gì. Ví dụ: “Giãn cổ 5 phút”.">
          <input maxLength={200} value={form.title} onChange={e => set({ title: e.target.value })} />
        </Field>
        <Field label="Tóm tắt" topic="summary" hint="1–2 câu: bài giúp gì, tập ở đâu. Không hứa chữa bệnh.">
          <textarea maxLength={1000} value={form.summary} onChange={e => set({ summary: e.target.value })} />
        </Field>
        <div className="tw-areas"><HelpToggle topic="areas" />
          <AreaPicker value={form.areas} onChange={areas => set({ areas })} /></div>
        {suggestion.length > 0 && suggestion.some(a => !form.areas.includes(a)) && <p className="tw-muted" data-testid="area-suggestion">MCY gợi ý từ tên bài: {suggestion.map(areaName).join(", ")}.{" "}
          <button type="button" className="tw-button tw-quiet" onClick={() => set({ areas: LESSON_AREAS.map(a => a.id).filter(id => form.areas.includes(id) || suggestion.includes(id)) })}>Dùng gợi ý</button></p>}
        <Field label="Thẻ (không bắt buộc, cách nhau bằng dấu phẩy)">
          <input value={form.tags} onChange={e => set({ tags: e.target.value })} />
        </Field>
      </>}

      {step === 3 && <section className="tw-preview" aria-label="Xem bài như học viên thấy">
        <p className="tw-muted">Học viên sẽ thấy bài của bạn như thế này trong ứng dụng (sau khi Owner duyệt và bật hiển thị).</p>
        <div className="tw-phone"><div className="tw-card">
          {thumb && <img className={form.orientation === "portrait" ? "is-portrait" : undefined} src={thumb} alt="" onError={e => { e.currentTarget.hidden = true; }} />}
          <b>{form.title.trim()}</b>
          <span>{[form.duration.trim(), ...form.areas.map(areaName)].filter(Boolean).join(" · ")}</span>
          <span>{form.summary.trim()}</span>
          <span className="tw-card-author">{authorLabel ?? "Tên giảng viên hiện khi hồ sơ được duyệt và có chứng chỉ được Owner nhận"}</span>
        </div></div>
        <p className="tw-note">Sai chỗ nào thì bấm “Quay lại” để sửa. Ảnh bìa lấy từ YouTube.</p>
      </section>}

      {step === 4 && <fieldset className="tw-choices"><legend>Bạn muốn làm gì với bài này?</legend>
        {([["submit", "Gửi Owner xem", "Owner đọc và duyệt. “Việc của tôi” cho biết khi Owner xem xong."],
          ["draft", "Lưu nháp, làm tiếp sau", "Lưu một phiên bản nháp lên máy chủ. Chưa ai thấy bài; bạn mở lại ở “Bài video của tôi”."],
          ["course", "Gửi xem và thêm vào khóa", "Gửi Owner xem, rồi mở trang “Tạo khóa” với bài này đã chọn sẵn."]] as const).map(([value, name, text]) =>
          <label key={value} className={`tw-choice${choice === value ? " is-on" : ""}`}><input type="radio" name="tw-send" value={value} checked={choice === value} onChange={() => setChoice(value)} />
            <span><b>{name}</b><span>{text}</span></span></label>)}
        <p className="tw-note">Bài chỉ tới học viên sau khi Owner <b>duyệt</b> và <b>bật hiển thị</b>, qua một khóa đang hiện. Mỗi lần lưu tạo một phiên bản mới; phiên bản cũ giữ nguyên.</p>
      </fieldset>}

      <div className="owner-form-footer tw-footer">
        {step > 1 ? <button type="button" className="tw-button tw-quiet" onClick={() => go((step - 1) as LessonStep)}>← Quay lại</button> : <span />}
        <span className="tw-saved" data-testid="local-saved">{savedAt ? "Đã lưu nháp trên máy này" : ""}</span>
        <span className="tw-footer-actions">
          <button type="button" className="tw-button tw-quiet" onClick={exit}>Thoát</button>
          <button type="submit" className="owner-primary tw-primary">{step < 4 ? `Tiếp: ${stepNames[step as 1 | 2 | 3]} →` : choiceButton[choice]}</button>
        </span>
      </div>
    </fieldset></form>;
}
