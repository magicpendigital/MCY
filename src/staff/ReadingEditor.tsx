import { useEffect, useMemo, useState } from "react";
import { contentByteLimit, hasLinkOrTag, newReadingBytes, readingEditProblem, readingLimits, storedBytes, uploadId, uploadLimits, uploadsEditable, validNewReadingUnit, validReadingUnit } from "../../supabase/functions/_shared/contentWorkspaceContract";
import type { ReadingUnitContent, ReadingUnitMedia, ReadingUnitStep } from "../../supabase/functions/_shared/readingUnitCandidates";
import { ReadingStepImages, type ImageFieldIssue } from "./ReadingStepImages";
import type { ImageJob, UploadEntry } from "./useReadingImages";

// E2 (Owner 30/11): the teacher edits the text of a reading unit they own and the order or number of its steps ("khối"). Every save is a
// NEW version that the Owner must approve and switch on; the version already shown stays until then. What the teacher cannot change
// here (library images, identity, language, each existing step's entry/exit) is shown read-only, and the server refuses a change to it
// anyway. Images the teacher uploaded themselves are edited here (board BD-6).
export type ReadingChoice = "draft" | "submit";
type Props = {
  initial: ReadingUnitContent; title: string; seq: number; approved: boolean; ownerNote: string | null; busy: boolean; stale: boolean;
  // Board BD-5: a lesson that does not exist yet. The author name comes from the activated profile; `failure` is the server's refusal.
  create?: { authorName: string | null; failure: string };
  // What is typed lives in the panel as well, so leaving the page and coming back never loses it.
  kept?: ReadingDraft; onDraft: (draft: ReadingDraft) => void;
  onSend: (unit: ReadingUnitContent, title: string, choice: ReadingChoice) => void; onClose: () => void; onError: (message: string) => void;
  // Board BD-6. Without it (an older server) nothing about images changes.
  images?: ReadingImages;
};
export type ReadingImages = {
  canAdd: boolean; jobs: ImageJob[]; urls: Record<string, string>;
  onAdd: (stepId: string, file: File) => void; onRetry: (key: number) => void; onDrop: (key: number) => void;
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
  title: string; intro: string; audience: string; stopGuidance: string; lists: Record<ListField, string>; steps: ReadingUnitStep[]; media?: ReadingUnitMedia[];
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
    if (next.mediaIds !== undefined && !(next.mediaIds as string[]).length && uploadsEditable(base as unknown as Record<string, unknown>)) delete next.mediaIds;
    return next;
  });
  // The teacher's own uploads: only the ones a step still names, in the order the steps name them.
  if (draft.media && uploadsEditable(base as unknown as Record<string, unknown>)) {
    const byId = new Map(draft.media.map(m => [m.id, m as UploadEntry]));
    out.media = draft.steps.flatMap(step => (step.mediaIds ?? []).flatMap(id => {
      const image = byId.get(id);
      return image ? [{ ...image, stepId: step.id, alt: (image.alt ?? "").trim(), caption: (image.caption ?? "").trim() }] : [];
    }));
  }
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
  const pictures = (unit: ReadingUnitContent, step: ReadingUnitStep) => (step.mediaIds ?? []).map(id => unit.media.find(m => m.id === id) ?? id);
  for (const step of kept) {
    const was = old.get(step.id)!;
    if (["title", "body", "detail", "alternative", "stopCue"].some(k => differs((was as Record<string, unknown>)[k], (step as Record<string, unknown>)[k]))) parts.push(`chữ ở bước “${step.title}”`);
    if (differs(pictures(before, was), pictures(after, step))) parts.push(`hình ở bước “${step.title}”`);
  }
  return parts;
}

export const blankReading: ReadingUnitContent = { unitId: "", revision: "", locale: "", title: "", steps: [{ id: "step-1", order: 1, title: "", body: "" }], media: [] };
const stepParts = [["title", "Tên bước"], ["body", "Nội dung"], ["detail", "Chi tiết thêm"], ["alternative", "Lựa chọn nhẹ hơn"], ["stopCue", "Dừng khi"]] as const;
const blankStep = (step: ReadingUnitStep) => stepParts.every(([key]) => !(step[key] ?? "").trim()) && !step.mediaIds?.length;
export type ReadingDraft = { title: string; intro: string; audience: string; stopGuidance: string; lists: Record<ListField, string>; steps: ReadingUnitStep[]; media?: ReadingUnitMedia[] };
type Draft = ReadingDraft;
export const hasTypedText = (draft: ReadingDraft): boolean =>
  [draft.title, draft.intro, draft.audience, draft.stopGuidance, ...Object.values(draft.lists)].some(text => text.trim()) || !draft.steps.every(blankStep);

// A new lesson carries its text and the teacher's own images: the database sets the id, revision and language. Steps left entirely
// empty are dropped, and the stop guidance stays one paragraph.
export function newReadingPayload(draft: Draft): Record<string, unknown> {
  const built = buildReadingUnit(blankReading, { ...draft, steps: draft.steps.filter(step => !blankStep(step)) }) as unknown as Record<string, unknown>;
  const { unitId: _unitId, revision: _revision, locale: _locale, media, ...payload } = built;
  return { ...payload, ...((media as unknown[]).length ? { media } : {}), stopGuidance: draft.stopGuidance.trim() };
}

// Board BD-6: what a picture still needs before the lesson can be sent to the Owner. Saving a draft does not ask for these.
export function imageIssues(steps: readonly ReadingUnitStep[], media: readonly ReadingUnitMedia[]): ImageFieldIssue[] {
  const byId = new Map(media.map(m => [m.id, m as UploadEntry]));
  return steps.flatMap((step, at) => (step.mediaIds ?? []).filter(id => uploadId.test(id)).flatMap((id, index): ImageFieldIssue[] => {
    const image = byId.get(id);
    if (!image) return [];
    const name = `Hình ${index + 1} ở bước ${at + 1}`;
    return [
      ...((image.alt ?? "").trim().length < uploadLimits.minAlt ? [{ id, field: "alt" as const, text: `${name} chưa có mô tả. Thêm một câu ngắn để gửi.` }] : []),
      ...(image.kind ? [] : [{ id, field: "kind" as const, text: `${name} chưa chọn “Hình này là”.` }]),
      ...(image.rights ? [] : [{ id, field: "rights" as const, text: `${name} chưa được xác nhận quyền dùng.` }]),
    ];
  }));
}

// Picture descriptions and captions are part of the lesson's size.
const tooLong = (draft: { media?: unknown[] }) => `Bài dài quá giới hạn. Hãy rút gọn bớt chữ hoặc bớt bước.${draft.media?.length ? " Mô tả và chú thích hình cũng tính vào độ dài." : ""}`;
// Board BD-5: what is missing, and where a link or markup was typed. `field` puts each line under the box it belongs to.
export function newReadingIssues(draft: Draft): { missing: { field: string; text: string }[]; banned: { field: string; label: string }[] } {
  const missing: { field: string; text: string }[] = [];
  const banned: { field: string; label: string }[] = [];
  if (!draft.title.trim()) missing.push({ field: "title", text: "Bài chưa có tên." });
  if (!draft.stopGuidance.trim()) missing.push({ field: "stopGuidance", text: "Hãy thêm dấu hiệu dừng: người đọc luôn cần thấy phần này." });
  if (!draft.steps.some(step => step.title.trim() && step.body.trim())) missing.push({ field: "steps", text: "Cần ít nhất một bước có tên và nội dung." });
  else draft.steps.forEach((step, index) => { if (!blankStep(step) && !(step.title.trim() && step.body.trim())) missing.push({ field: `step:${step.id}`, text: `Bước ${index + 1} cần có cả tên và nội dung.` }); });
  const check = (field: string, label: string, text: string) => { if (hasLinkOrTag(text)) banned.push({ field, label }); };
  check("title", "Tên bài", draft.title); check("intro", "Mở đầu", draft.intro); check("audience", "Dành cho ai", draft.audience);
  for (const { key, label } of listFields) check(key, label, draft.lists[key]);
  check("stopGuidance", "Dấu hiệu dừng", draft.stopGuidance);
  draft.steps.forEach((step, index) => { for (const [key, label] of stepParts) check(`step:${step.id}:${key}`, `Bước ${index + 1} · ${label}`, step[key] ?? ""); });
  draft.steps.forEach((step, index) => (step.mediaIds ?? []).forEach((id, at) => {
    const image = draft.media?.find(m => m.id === id);
    if (image) { check(`image:${id}:alt`, `Bước ${index + 1} · Mô tả hình ${at + 1}`, image.alt ?? ""); check(`image:${id}:caption`, `Bước ${index + 1} · Chú thích hình ${at + 1}`, image.caption ?? ""); }
  }));
  if (!missing.length && !banned.length) {
    const payload = newReadingPayload(draft);
    if (JSON.stringify(payload).length > 20000 || newReadingBytes(payload, draft.title.trim()) > contentByteLimit) missing.push({ field: "", text: tooLong(draft) });
    else if (!validNewReadingUnit(payload)) missing.push({ field: "", text: "Có mục dài quá giới hạn. Hãy rút gọn rồi lưu lại." });
  }
  return { missing, banned };
}
const bannedText = "Không dán liên kết hoặc ký tự < > vào bài.";

export function ReadingEditor({ initial, title: initialTitle, seq, approved, ownerNote, busy, stale, create, kept, onDraft, onSend, onClose, onError, images }: Props) {
  const [title, setTitle] = useState(kept?.title ?? initialTitle);
  const [intro, setIntro] = useState(kept?.intro ?? initial.intro ?? "");
  const [audience, setAudience] = useState(kept?.audience ?? initial.audience ?? "");
  const [stopGuidance, setStopGuidance] = useState(kept?.stopGuidance ?? toLines(initial.stopGuidance));
  const [lists, setLists] = useState<Record<ListField, string>>(kept?.lists ?? { learningObjectives: toLines(initial.learningObjectives), prerequisites: toLines(initial.prerequisites), preparation: toLines(initial.preparation) });
  const [steps, setSteps] = useState<ReadingUnitStep[]>(() => (kept?.steps ?? initial.steps).map(s => ({ ...s })));
  const [pictures, setPictures] = useState<ReadingUnitMedia[]>(() => (kept?.media ?? initial.media).map(m => ({ ...m })));
  const [tried, setTried] = useState<ReadingChoice | null>(null);
  const draft: Draft = { title, intro, audience, stopGuidance, lists, steps, media: pictures };
  useEffect(() => { onDraft({ title, intro, audience, stopGuidance, lists, steps, media: pictures }); }, [title, intro, audience, stopGuidance, lists, steps, pictures]); // eslint-disable-line react-hooks/exhaustive-deps
  const imagesEditable = Boolean(images) && uploadsEditable(initial as unknown as Record<string, unknown>) && (images!.canAdd || initial.media.length > 0 || pictures.length > 0);
  // A finished upload joins its step. A step removed meanwhile takes nothing; the server drops the unused file later.
  useEffect(() => {
    for (const job of images?.jobs ?? []) {
      const entry = job.entry;
      if (job.status !== "ready" || !entry) continue;
      if (steps.some(s => s.id === job.stepId)) {
        setPictures(list => list.some(m => m.id === entry.id) ? list : [...list, { ...entry, stepId: job.stepId }]);
        setSteps(list => list.map(s => s.id !== job.stepId || s.mediaIds?.includes(entry.id) ? s : { ...s, mediaIds: [...(s.mediaIds ?? []), entry.id] }));
      }
      images!.onDrop(job.key);
    }
  }, [images?.jobs]); // eslint-disable-line react-hooks/exhaustive-deps
  const uploading = Boolean(images?.jobs.some(job => job.status === "working" && steps.some(s => s.id === job.stepId)));
  const issues = create && tried ? newReadingIssues(draft) : { missing: [], banned: [] };
  const pictureIssues = tried === "submit" ? imageIssues(steps, pictures) : [];
  const issueText = (field: string) => issues.missing.find(i => i.field === field)?.text ?? (issues.banned.some(i => i.field === field) ? bannedText : "");
  const fieldId = (field: string) => `reading-issue-${field.replace(/:/g, "-")}`;
  const flagged = (field: string) => issueText(field) ? { "aria-invalid": true, "aria-describedby": fieldId(field) } : {};
  const under = (field: string) => issueText(field) ? <small className="tw-field-error" id={fieldId(field)}>{issueText(field)}</small> : null;
  const media = useMemo(() => new Map(initial.media.map(m => [m.id, m])), [initial]);
  const unit = useMemo(() => buildReadingUnit(initial, { title, intro, audience, stopGuidance, lists, steps, media: pictures }), [initial, title, intro, audience, stopGuidance, lists, steps, pictures]);
  const changes = useMemo(() => changedParts(initial, unit), [initial, unit]);
  const size = JSON.stringify(unit).length;
  const setStep = (index: number, patch: Partial<ReadingUnitStep>) => setSteps(list => list.map((s, i) => i === index ? { ...s, ...patch } : s));
  const move = (index: number, by: -1 | 1) => setSteps(list => { const to = index + by; if (to < 0 || to >= list.length) return list; const next = list.slice(); [next[index], next[to]] = [next[to], next[index]]; return next; });
  const remove = (index: number) => {
    if (steps.length <= 1) return;
    // An upload still on its way to this step goes with it: a new step may take the same id.
    for (const job of images?.jobs ?? []) if (job.stepId === steps[index].id) images!.onDrop(job.key);
    setSteps(list => list.filter((_, i) => i !== index));
  };
  const add = () => setSteps(list => list.length >= readingLimits.steps ? list : [...list, { id: nextStepId(list), order: list.length + 1, title: "", body: "" }]);

  const problem = (): string => {
    if (!title.trim()) return "Bài cần có tên.";
    if (!fromLines(stopGuidance).length && !stopGuidance.trim()) return "Cần có dấu hiệu dừng cho người đọc.";
    if (steps.some(s => !s.title.trim() || !s.body.trim())) return "Mỗi bước cần có tên và nội dung.";
    if (size > 20000 || storedBytes(unit) > contentByteLimit) return tooLong(draft);
    if (!validReadingUnit(unit as unknown as Record<string, unknown>)) return "Có chỗ chưa hợp lệ: chữ dành cho người đọc không chứa đường link hoặc ký hiệu < >, và mỗi mục có giới hạn độ dài.";
    const locked = readingEditProblem(initial as unknown as Record<string, unknown>, unit as unknown as Record<string, unknown>);
    return locked ? "Phần ảnh và thông tin cố định không sửa được ở đây." : "";
  };
  const send = (choice: ReadingChoice) => {
    if (stale || uploading) return;
    setTried(choice);
    const unready = choice === "submit" ? imageIssues(steps, pictures) : [];
    if (create) {
      onError("");
      const found = newReadingIssues(draft);
      if (!found.missing.length && !found.banned.length && !unready.length) onSend(newReadingPayload(draft) as unknown as ReadingUnitContent, title.trim(), choice);
      return;
    }
    const message = problem() || (unready[0]?.text ?? "");
    if (message) { onError(message); return; }
    onError(""); onSend(unit, title.trim(), choice);
  };

  const listInput = (key: ListField) => {
    const f = listFields.find(x => x.key === key)!;
    return <div key={f.key}><label className="owner-field">{f.label} <small>{create && key === "learningObjectives" ? "Mỗi dòng một ý. Có thể để trống." : f.hint}</small><textarea rows={3} value={lists[f.key]} onChange={e => setLists(l => ({ ...l, [f.key]: e.target.value }))} disabled={busy} {...flagged(f.key)} /></label>{under(f.key)}</div>;
  };
  const titleInput = <div><label className="owner-field">Tên bài<input value={title} maxLength={readingLimits.title} onChange={e => setTitle(e.target.value)} disabled={busy} {...flagged("title")} /></label>
    {create && <small className="tw-field-count">{title.length} / {readingLimits.title}</small>}{under("title")}</div>;
  const introInput = <div><label className="owner-field">Mở đầu (không bắt buộc)<textarea rows={3} value={intro} maxLength={readingLimits.other} onChange={e => setIntro(e.target.value)} disabled={busy} {...flagged("intro")} /></label>{under("intro")}</div>;
  const audienceInput = <div><label className="owner-field">Dành cho ai (không bắt buộc)<textarea rows={2} value={audience} maxLength={readingLimits.other} onChange={e => setAudience(e.target.value)} disabled={busy} {...flagged("audience")} /></label>{under("audience")}</div>;
  const stopInput = <div><label className="owner-field">Dấu hiệu dừng (bắt buộc) <small>{create ? "Người đọc luôn thấy phần này, đứng trước hình và các bước." : "Khi nào người đọc nên dừng. Người đọc luôn thấy phần này."}</small><textarea rows={3} value={stopGuidance} onChange={e => setStopGuidance(e.target.value)} disabled={busy} {...flagged("stopGuidance")} /></label>{under("stopGuidance")}</div>;
  const heading = create ? "Bài đọc mới" : "Sửa bài đọc";

  return <section className="tw-reading-editor" aria-label={create ? heading : `Sửa bài đọc · ${initialTitle}`} data-testid="reading-editor">
    <div className="owner-hub-detail-head"><div><h3>{heading}</h3><p>{create ? "Bản 1. Lưu nháp để viết tiếp sau; gửi Owner khi đã xong." : `Bạn đang sửa từ phiên bản ${seq}. Lưu sẽ tạo phiên bản ${seq + 1}.`}</p></div>
      <button type="button" disabled={busy} onClick={onClose}>Đóng</button></div>
    {approved && <p className="owner-inline-warning" role="note" data-testid="edit-approved-note">Bài này đã được Owner duyệt. Phiên bản mới cần được Owner duyệt và bật hiển thị lại; trong lúc chờ, bản đã duyệt đang hiện vẫn giữ nguyên với học viên.</p>}
    {ownerNote && <p className="owner-hub-note" role="note" data-testid="owner-note-in-editor"><strong>Owner nhờ bạn sửa:</strong> {ownerNote}</p>}

    {create ? <>
      <div className="tw-reading-two">{titleInput}
        <div className="owner-field">Người soạn<p className="tw-reading-author" data-testid="reading-author"><b>{create.authorName ?? "Chưa có tên hiển thị"}</b><small>lấy từ hồ sơ đã kích hoạt của bạn, không gõ tay</small></p></div></div>
      <div className="tw-reading-two">{introInput}{audienceInput}</div>
      <div className="tw-reading-two">{listInput("learningObjectives")}{listInput("prerequisites")}</div>
      <div className="tw-reading-two">{listInput("preparation")}{stopInput}</div>
    </> : <>{titleInput}{introInput}{audienceInput}{listFields.map(f => listInput(f.key))}{stopInput}</>}

    <h4>Các bước ({steps.length})</h4>
    {under("steps")}
    <ol className="tw-reading-steps" aria-label="Các bước của bài đọc">{steps.map((step, index) => {
      const attached = (step.mediaIds ?? []).map(id => media.get(id)).filter(Boolean);
      return <li key={step.id} data-testid={`reading-step-${index + 1}`}>
        <div className="tw-reading-step-head"><strong>Bước {index + 1}</strong>
          <span className="tw-todo-actions">
            <button type="button" className="tw-button tw-quiet" disabled={busy || index === 0} aria-label={`Đưa bước ${index + 1} lên trên`} onClick={() => move(index, -1)}>Lên</button>
            <button type="button" className="tw-button tw-quiet" disabled={busy || index === steps.length - 1} aria-label={`Đưa bước ${index + 1} xuống dưới`} onClick={() => move(index, 1)}>Xuống</button>
            <button type="button" className="tw-button tw-quiet" disabled={busy || steps.length <= 1} aria-label={`Bỏ bước ${index + 1}`} onClick={() => remove(index)}>Bỏ bước</button></span></div>
        <label className="owner-field">Tên bước<input value={step.title} maxLength={readingLimits.title} onChange={e => setStep(index, { title: e.target.value })} disabled={busy} {...flagged(`step:${step.id}:title`)} /></label>{under(`step:${step.id}:title`)}
        <label className="owner-field">Nội dung<textarea rows={4} value={step.body} maxLength={readingLimits.body} onChange={e => setStep(index, { body: e.target.value })} disabled={busy} {...flagged(`step:${step.id}:body`)} /></label>{under(`step:${step.id}:body`)}
        {stepTextFields.map(f => <div key={f.key}><label className="owner-field">{f.label}<textarea rows={2} value={step[f.key] ?? ""} maxLength={readingLimits.other} onChange={e => setStep(index, { [f.key]: e.target.value })} disabled={busy} {...flagged(`step:${step.id}:${f.key}`)} /></label>{under(`step:${step.id}:${f.key}`)}</div>)}
        {under(`step:${step.id}`)}
        {imagesEditable ? <ReadingStepImages step={index + 1} total={steps.reduce((n, s) => n + (s.mediaIds?.length ?? 0), 0) + images!.jobs.filter(j => j.status === "working").length}
            entries={(step.mediaIds ?? []).flatMap(id => { const image = pictures.find(m => m.id === id); return image ? [image as UploadEntry] : []; })}
            urls={images!.urls} jobs={images!.jobs.filter(j => j.stepId === step.id)} canAdd={images!.canAdd} busy={busy} issues={pictureIssues}
            onAdd={file => images!.onAdd(step.id, file)} onRetry={images!.onRetry} onDrop={images!.onDrop}
            onPatch={(id, patch) => setPictures(list => list.map(m => m.id === id ? { ...m, ...patch } : m))}
            onMove={(at, by) => setSteps(list => list.map((s, i) => { if (i !== index) return s; const ids = [...(s.mediaIds ?? [])]; [ids[at], ids[at + by]] = [ids[at + by], ids[at]]; return { ...s, mediaIds: ids }; }))}
            onRemove={id => { setSteps(list => list.map((s, i) => i === index ? { ...s, mediaIds: (s.mediaIds ?? []).filter(x => x !== id) } : s)); setPictures(list => list.filter(m => m.id !== id)); }} />
          : !create && <p className="owner-hub-note">{attached.length ? `Có ${attached.length} ảnh đi cùng bước này. Ảnh đi theo bước khi bạn đổi thứ tự; ảnh do Owner quản lý, không sửa ở đây.` : "Bước này chưa có ảnh."}</p>}
        {!create && (step.entry || step.exit) && <p className="owner-hub-note">Điểm vào/ra của bước do Owner chỉnh.</p>}
      </li>;
    })}</ol>
    <button type="button" className="tw-button" disabled={busy || steps.length >= readingLimits.steps} onClick={add}>{create ? "+ Thêm bước" : "Thêm bước"}</button>
    <p className="owner-hub-note">Bước mới chưa có ảnh. Bài có bước chưa có ảnh chỉ hiện với học viên khi Owner cho phép “chỉ chữ”.</p>

    {!create && <p className="owner-hub-note" data-testid="reading-changes">{changes.length ? `So với phiên bản ${seq}, bạn đã đổi: ${changes.join(", ")}.` : `Chưa có thay đổi so với phiên bản ${seq}.`} <span>({size.toLocaleString("vi-VN")}/20.000 ký tự)</span></p>}
    {issues.missing.length > 0 && <div className="tw-reading-issue" role="alert"><strong>{tried === "submit" ? "Chưa gửi được" : "Chưa lưu được"}</strong>{issues.missing.map(i => <p key={i.field || i.text}>{i.text}</p>)}</div>}
    {issues.banned.length > 0 && <div className="tw-reading-issue" role="alert">{issues.banned.map(i => <strong key={i.field}>Chữ chưa hợp lệ ở “{i.label}”</strong>)}<p>{bannedText}</p></div>}
    {pictureIssues.length > 0 && <div className="tw-reading-issue" role="alert"><strong>Chưa gửi được</strong>{pictureIssues.map(i => <p key={`${i.id}-${i.field}`}>{i.text}</p>)}</div>}
    {create?.failure && !issues.missing.length && !issues.banned.length && <div className="tw-reading-issue" role="alert"><strong>{tried === "submit" ? "Chưa gửi được" : "Chưa lưu được"}</strong><p>{create.failure}</p></div>}
    <div className="owner-hub-detail-head">
      <button type="button" disabled={busy || stale || uploading || (!create && !changes.length)} onClick={() => send("draft")}>Lưu nháp</button>
      <button type="button" className="owner-primary" disabled={busy || stale || uploading || (!create && !changes.length)} onClick={() => send("submit")}>Lưu và gửi Owner duyệt</button></div>
    {uploading && <p className="owner-hub-note">Còn hình đang tải lên. Đợi xong hoặc bấm “Hủy tải” rồi lưu.</p>}
  </section>;
}
