import { useMemo, useState } from "react";
import { readingEditProblem, readingLimits, validReadingUnit } from "../../supabase/functions/_shared/contentWorkspaceContract";
import type { ReadingUnitContent, ReadingUnitStep } from "../../supabase/functions/_shared/readingUnitCandidates";

// E2 (Owner 30/11): the teacher edits the text of a reading unit they own and the order or number of its steps ("khối"). Every save is a
// NEW version that the Owner must approve and switch on; the version already shown stays until then. What the teacher cannot change
// here (images, identity, language, each existing step's entry/exit) is shown read-only, and the server refuses a change to it anyway.
export type ReadingChoice = "draft" | "submit";
type Props = {
  initial: ReadingUnitContent; title: string; seq: number; approved: boolean; ownerNote: string | null; busy: boolean; stale: boolean;
  // PR A (plan 2026-12-26): a new lesson (nothing saved yet) shows the author from the activated profile and has no "Bỏ nháp" until saved.
  isNew?: boolean; authorName?: string | null; onDiscard?: () => void;
  onSend: (unit: ReadingUnitContent, title: string, choice: ReadingChoice) => void; onClose: () => void; onError: (message: string) => void;
};
type ListField = "learningObjectives" | "prerequisites" | "preparation";
const listFields: { key: ListField; label: string; hint: string }[] = [
  { key: "learningObjectives", label: "Mục tiêu", hint: "Mỗi dòng một ý." },
  { key: "prerequisites", label: "Điều kiện trước khi đọc", hint: "Mỗi dòng một ý. Có thể để trống." },
  { key: "preparation", label: "Chuẩn bị", hint: "Mỗi dòng một ý. Có thể để trống." },
];
const stepTextFields: { key: "detail" | "alternative" | "stopCue"; label: string }[] = [
  { key: "detail", label: "Chi tiết thêm (không bắt buộc)" }, { key: "alternative", label: "Lựa chọn nhẹ hơn (không bắt buộc)" }, { key: "stopCue", label: "Dừng khi (không bắt buộc)" },
];
const toLines = (value: unknown): string => Array.isArray(value) ? value.filter((t): t is string => typeof t === "string").join("\n") : typeof value === "string" ? value : "";
const fromLines = (text: string): string[] => text.split(/\r?\n/).map(t => t.trim()).filter(Boolean);
// The original shape of a text-or-list field is kept: a text that was a single paragraph stays a paragraph.
const shapeOf = (value: unknown): "list" | "text" => typeof value === "string" && value !== "" ? "text" : "list";
const fromField = (text: string, shape: "list" | "text") => shape === "list" ? fromLines(text) : text.trim();

export function nextStepId(steps: readonly Pick<ReadingUnitStep, "id">[]): string {
  const used = new Set(steps.map(s => s.id));
  let n = steps.reduce((max, s) => Math.max(max, Number(/^step-(\d+)$/.exec(s.id)?.[1] ?? 0)), 0) + 1;
  while (used.has(`step-${n}`)) n++;
  return `step-${n}`;
}

// Builds the payload to save from the edited state. Optional empty text is dropped; step order always follows the list.
export function buildReadingUnit(base: ReadingUnitContent, draft: {
  title: string; intro: string; audience: string; stopGuidance: string; lists: Record<ListField, string>; steps: ReadingUnitStep[];
}): ReadingUnitContent {
  const out: Record<string, unknown> = { ...base, title: draft.title.trim() };
  const setText = (key: string, value: string) => { if (value.trim()) out[key] = value.trim(); else delete out[key]; };
  setText("intro", draft.intro); setText("audience", draft.audience);
  out.stopGuidance = fromField(draft.stopGuidance, shapeOf(base.stopGuidance));
  for (const { key } of listFields) {
    const shape = shapeOf(base[key]);
    const value = fromField(draft.lists[key], shape);
    if (value === "" || (Array.isArray(value) && value.length === 0 && base[key] === undefined)) delete out[key]; else out[key] = value;
  }
  out.steps = draft.steps.map((step, index) => {
    const next: Record<string, unknown> = { ...step, order: index + 1, title: step.title.trim(), body: step.body.trim() };
    for (const key of ["detail", "alternative", "stopCue"] as const) { const text = (step[key] ?? "").trim(); if (text) next[key] = text; else delete next[key]; }
    return next;
  });
  return out as unknown as ReadingUnitContent;
}

// Short names of what differs between two versions of the same unit, for "what did I change".
export function changedParts(before: ReadingUnitContent, after: ReadingUnitContent): string[] {
  const parts: string[] = [];
  const differs = (a: unknown, b: unknown) => JSON.stringify(a ?? null) !== JSON.stringify(b ?? null);
  if (before.title !== after.title) parts.push("tên bài");
  if (differs(before.intro, after.intro)) parts.push("phần mở đầu");
  if (differs(before.audience, after.audience)) parts.push("đối tượng");
  for (const { key, label } of listFields) if (differs(before[key], after[key])) parts.push(label.toLowerCase());
  if (differs(before.stopGuidance, after.stopGuidance)) parts.push("dấu hiệu dừng");
  const old = new Map(before.steps.map(s => [s.id, s]));
  const added = after.steps.filter(s => !old.has(s.id)).length;
  const removed = before.steps.filter(s => !after.steps.some(n => n.id === s.id)).length;
  if (added) parts.push(`thêm ${added} bước`);
  if (removed) parts.push(`bỏ ${removed} bước`);
  const kept = after.steps.filter(s => old.has(s.id));
  const sameOrder = kept.map(s => s.id).join() === before.steps.filter(s => after.steps.some(n => n.id === s.id)).map(s => s.id).join();
  if (!sameOrder) parts.push("thứ tự bước");
  for (const step of kept) { const was = old.get(step.id)!; if (["title", "body", "detail", "alternative", "stopCue"].some(k => differs((was as Record<string, unknown>)[k], (step as Record<string, unknown>)[k]))) parts.push(`chữ ở bước “${step.title}”`); }
  return parts;
}

// A blank lesson for "Bài đọc mới". The identity fields are placeholders: the server replaces them (unit id, revision, language, empty media).
export const blankReadingUnit: ReadingUnitContent = { unitId: "reading-new", revision: "r1", locale: "vi-VN", title: "", stopGuidance: "", productionStatus: "media_draft", steps: [{ id: "step-1", order: 1, title: "", body: "" }], media: [] };

export function ReadingEditor({ initial, title: initialTitle, seq, approved, ownerNote, busy, stale, isNew = false, authorName = null, onDiscard, onSend, onClose, onError }: Props) {
  const [title, setTitle] = useState(initialTitle);
  const [intro, setIntro] = useState(initial.intro ?? "");
  const [audience, setAudience] = useState(initial.audience ?? "");
  const [stopGuidance, setStopGuidance] = useState(toLines(initial.stopGuidance));
  const [lists, setLists] = useState<Record<ListField, string>>({ learningObjectives: toLines(initial.learningObjectives), prerequisites: toLines(initial.prerequisites), preparation: toLines(initial.preparation) });
  const [steps, setSteps] = useState<ReadingUnitStep[]>(() => initial.steps.map(s => ({ ...s })));
  const media = useMemo(() => new Map(initial.media.map(m => [m.id, m])), [initial]);
  const unit = useMemo(() => buildReadingUnit(initial, { title, intro, audience, stopGuidance, lists, steps }), [initial, title, intro, audience, stopGuidance, lists, steps]);
  const changes = useMemo(() => changedParts(initial, unit), [initial, unit]);
  const size = JSON.stringify(unit).length;
  const setStep = (index: number, patch: Partial<ReadingUnitStep>) => setSteps(list => list.map((s, i) => i === index ? { ...s, ...patch } : s));
  const move = (index: number, by: -1 | 1) => setSteps(list => { const to = index + by; if (to < 0 || to >= list.length) return list; const next = list.slice(); [next[index], next[to]] = [next[to], next[index]]; return next; });
  const remove = (index: number) => setSteps(list => list.length <= 1 ? list : list.filter((_, i) => i !== index));
  const add = () => setSteps(list => list.length >= readingLimits.steps ? list : [...list, { id: nextStepId(list), order: list.length + 1, title: "", body: "" }]);

  const problem = (): string => {
    if (!title.trim()) return "Bài cần có tên.";
    if (!fromLines(stopGuidance).length && !stopGuidance.trim()) return "Cần có dấu hiệu dừng cho người đọc.";
    if (steps.some(s => !s.title.trim() || !s.body.trim())) return "Mỗi bước cần có tên và nội dung.";
    if (size > 20000) return "Bài dài quá giới hạn. Hãy rút gọn bớt chữ hoặc bớt bước.";
    if (!validReadingUnit(unit as unknown as Record<string, unknown>)) return "Có chỗ chưa hợp lệ: chữ dành cho người đọc không chứa đường link hoặc ký hiệu < >, và mỗi mục có giới hạn độ dài.";
    const locked = isNew ? null : readingEditProblem(initial as unknown as Record<string, unknown>, unit as unknown as Record<string, unknown>);
    return locked ? "Phần ảnh và thông tin cố định không sửa được ở đây." : "";
  };
  const send = (choice: ReadingChoice) => {
    if (stale) return;
    const message = problem();
    if (message) { onError(message); return; }
    onError(""); onSend(unit, title.trim(), choice);
  };

  return <section className="tw-reading-editor" aria-label={isNew ? "Bài đọc mới" : `Sửa bài đọc · ${initialTitle}`} data-testid="reading-editor">
    <div className="owner-hub-detail-head"><div><h3>{isNew ? "Bài đọc mới" : "Sửa bài đọc"}</h3>
      <p>{isNew ? "Bài chưa được lưu. Lưu nháp tạo phiên bản 1; Owner chưa thấy cho tới khi bạn gửi duyệt." : `Bạn đang sửa từ phiên bản ${seq}. Lưu sẽ tạo phiên bản ${seq + 1}.`}</p></div>
      <button type="button" disabled={busy} onClick={onClose}>Đóng</button></div>
    {isNew && <p className="owner-hub-note" role="note" data-testid="reading-new-author">Người soạn: <strong>{authorName ?? "tên trong hồ sơ giảng viên của bạn"}</strong>. Tên này lấy từ hồ sơ đã kích hoạt, không gõ ở đây. Bài chưa có ảnh; thêm ảnh sẽ có ở bản sau.</p>}
    {approved && <p className="owner-inline-warning" role="note" data-testid="edit-approved-note">Bài này đã được Owner duyệt. Phiên bản mới cần được Owner duyệt và bật hiển thị lại; trong lúc chờ, bản đã duyệt đang hiện vẫn giữ nguyên với học viên.</p>}
    {ownerNote && <p className="owner-hub-note" role="note" data-testid="owner-note-in-editor"><strong>Owner nhờ bạn sửa:</strong> {ownerNote}</p>}

    <label className="owner-field">Tên bài<input value={title} maxLength={readingLimits.title} onChange={e => setTitle(e.target.value)} disabled={busy} /></label>
    <label className="owner-field">Mở đầu (không bắt buộc)<textarea rows={3} value={intro} maxLength={readingLimits.other} onChange={e => setIntro(e.target.value)} disabled={busy} /></label>
    <label className="owner-field">Dành cho ai (không bắt buộc)<textarea rows={2} value={audience} maxLength={readingLimits.other} onChange={e => setAudience(e.target.value)} disabled={busy} /></label>
    {listFields.map(f => <label key={f.key} className="owner-field">{f.label} <small>{f.hint}</small><textarea rows={3} value={lists[f.key]} onChange={e => setLists(l => ({ ...l, [f.key]: e.target.value }))} disabled={busy} /></label>)}
    <label className="owner-field">Dấu hiệu dừng (bắt buộc) <small>Khi nào người đọc nên dừng. Người đọc luôn thấy phần này.</small><textarea rows={3} value={stopGuidance} onChange={e => setStopGuidance(e.target.value)} disabled={busy} /></label>

    <h4>Các bước ({steps.length})</h4>
    <ol className="tw-reading-steps" aria-label="Các bước của bài đọc">{steps.map((step, index) => {
      const images = (step.mediaIds ?? []).map(id => media.get(id)).filter(Boolean);
      return <li key={step.id} data-testid={`reading-step-${index + 1}`}>
        <div className="tw-reading-step-head"><strong>Bước {index + 1}</strong>
          <span className="tw-todo-actions">
            <button type="button" className="tw-button tw-quiet" disabled={busy || index === 0} aria-label={`Đưa bước ${index + 1} lên trên`} onClick={() => move(index, -1)}>Lên</button>
            <button type="button" className="tw-button tw-quiet" disabled={busy || index === steps.length - 1} aria-label={`Đưa bước ${index + 1} xuống dưới`} onClick={() => move(index, 1)}>Xuống</button>
            <button type="button" className="tw-button tw-quiet" disabled={busy || steps.length <= 1} aria-label={`Bỏ bước ${index + 1}`} onClick={() => remove(index)}>Bỏ bước</button></span></div>
        <label className="owner-field">Tên bước<input value={step.title} maxLength={readingLimits.title} onChange={e => setStep(index, { title: e.target.value })} disabled={busy} /></label>
        <label className="owner-field">Nội dung<textarea rows={4} value={step.body} maxLength={readingLimits.body} onChange={e => setStep(index, { body: e.target.value })} disabled={busy} /></label>
        {stepTextFields.map(f => <label key={f.key} className="owner-field">{f.label}<textarea rows={2} value={step[f.key] ?? ""} maxLength={readingLimits.other} onChange={e => setStep(index, { [f.key]: e.target.value })} disabled={busy} /></label>)}
        <p className="owner-hub-note">{images.length ? `Có ${images.length} ảnh đi cùng bước này. Ảnh đi theo bước khi bạn đổi thứ tự; ảnh do Owner quản lý, không sửa ở đây.` : "Bước này chưa có ảnh."}{(step.entry || step.exit) ? " Điểm vào/ra của bước do Owner chỉnh." : ""}</p>
      </li>;
    })}</ol>
    <button type="button" className="tw-button" disabled={busy || steps.length >= readingLimits.steps} onClick={add}>Thêm bước</button>
    <p className="owner-hub-note">Bước mới chưa có ảnh. Bài có bước chưa có ảnh chỉ hiện với học viên khi Owner cho phép “chỉ chữ”.</p>

    <p className="owner-hub-note" data-testid="reading-changes">{isNew ? "Bài mới: chưa lưu." : changes.length ? `So với phiên bản ${seq}, bạn đã đổi: ${changes.join(", ")}.` : `Chưa có thay đổi so với phiên bản ${seq}.`} <span>({size.toLocaleString("vi-VN")}/20.000 ký tự)</span></p>
    <div className="owner-hub-detail-head">
      <button type="button" disabled={busy || stale || (!isNew && !changes.length)} onClick={() => send("draft")}>Lưu nháp</button>
      <button type="button" className="owner-primary" disabled={busy || stale || (!isNew && !changes.length)} onClick={() => send("submit")}>Lưu và gửi Owner duyệt</button>
      {onDiscard && <button type="button" disabled={busy} data-testid="reading-discard-open" onClick={onDiscard}>Bỏ nháp</button>}</div>
  </section>;
}
