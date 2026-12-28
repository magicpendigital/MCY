import { uploadKinds, uploadLimits, type UploadKind } from "../../supabase/functions/_shared/contentWorkspaceContract";
import { readingImageTypes } from "./readingImagePrepare";
import type { ImageJob, UploadEntry } from "./useReadingImages";

// Board BD-6: the pictures of one step. Each needs a description, its type and the teacher's confirmation before it can be sent.
export const uploadKindLabel: Record<UploadKind, string> = { photo: "Ảnh chụp", drawing: "Tranh vẽ", ai: "Tạo bằng AI" };
export type ImageFieldIssue = { id: string; field: "alt" | "kind" | "rights"; text: string };

type Props = {
  step: number; entries: UploadEntry[]; urls: Record<string, string>; jobs: ImageJob[]; total: number; canAdd: boolean; busy: boolean; issues: ImageFieldIssue[];
  onAdd: (file: File) => void; onPatch: (id: string, patch: Partial<UploadEntry>) => void; onMove: (index: number, by: -1 | 1) => void;
  onRemove: (id: string) => void; onRetry: (key: number) => void; onDrop: (key: number) => void;
};

export function ReadingStepImages({ step, entries, urls, jobs, total, canAdd, busy, issues, onAdd, onPatch, onMove, onRemove, onRetry, onDrop }: Props) {
  const pending = jobs.filter(job => job.status !== "failed").length;
  const stepFull = entries.length + pending >= uploadLimits.perStep;
  const lessonFull = total >= uploadLimits.perLesson;
  return <div className="tw-images" data-testid={`step-images-${step}`}>
    <p className="tw-images-head">Hình của bước {step} ({entries.length} / {uploadLimits.perStep})</p>
    {entries.map((image, index) => {
      const name = `hình ${index + 1} của bước ${step}`;
      const issue = (field: ImageFieldIssue["field"]) => issues.find(i => i.id === image.id && i.field === field)?.text;
      const errorId = (field: string) => `${image.id}-${field}-error`;
      const flagged = (field: ImageFieldIssue["field"]) => issue(field) ? { "aria-invalid": true, "aria-describedby": errorId(field) } : {};
      const under = (field: ImageFieldIssue["field"]) => issue(field) ? <small className="tw-field-error" id={errorId(field)}>{issue(field)}</small> : null;
      return <div className="tw-image-card" key={image.id} role="group" aria-label={`Hình ${index + 1} của bước ${step}`}>
        {urls[image.id] ? <img className="tw-image-thumb" src={urls[image.id]} alt="" width={120} height={90} /> : <span className="tw-image-thumb is-blank" aria-hidden="true">Hình {index + 1}</span>}
        <div className="tw-image-fields">
          <label className="owner-field">Mô tả hình cho người nghe đọc màn hình (bắt buộc)<textarea rows={2} maxLength={uploadLimits.alt} value={image.alt} disabled={busy} onChange={e => onPatch(image.id, { alt: e.target.value })} {...flagged("alt")} /></label>
          <small className="tw-field-count">{image.alt.length} / {uploadLimits.alt}</small>{under("alt")}
          <label className="owner-field">Chú thích hiện dưới hình (không bắt buộc)<input maxLength={uploadLimits.caption} placeholder="Để trống" value={image.caption} disabled={busy} onChange={e => onPatch(image.id, { caption: e.target.value })} /></label>
          <fieldset className="tw-image-kind" disabled={busy} {...flagged("kind")}><legend>Hình này là</legend>
            {uploadKinds.map(kind => <label key={kind}><input type="radio" name={`kind-${image.id}`} checked={image.kind === kind} onChange={() => onPatch(image.id, { kind })} />{uploadKindLabel[kind]}</label>)}</fieldset>
          {under("kind")}
          <label className="tw-image-rights"><input type="checkbox" checked={image.rights} disabled={busy} onChange={e => onPatch(image.id, { rights: e.target.checked })} {...flagged("rights")} />Tôi có quyền dùng hình này. Nếu có người trong hình, người đó đã đồng ý.</label>
          {under("rights")}
          <span className="tw-todo-actions">
            <button type="button" className="tw-button tw-quiet" disabled={busy || index === 0} aria-label={`Đưa ${name} lên trên`} onClick={() => onMove(index, -1)}>Lên</button>
            <button type="button" className="tw-button tw-quiet" disabled={busy || index === entries.length - 1} aria-label={`Đưa ${name} xuống dưới`} onClick={() => onMove(index, 1)}>Xuống</button>
            <button type="button" className="tw-button tw-quiet" disabled={busy} aria-label={`Bỏ ${name}`} onClick={() => onRemove(image.id)}>Bỏ hình</button></span>
        </div>
      </div>;
    })}
    {jobs.map(job => job.status === "working" ? <div className="tw-image-job" key={job.key} role="status">
      <b>Đang tải…</b><small>{job.name}</small><progress aria-label={`Đang tải ${job.name}`} />
      <p>Đang tải lên. Bạn vẫn soạn chữ tiếp được.</p>
      <button type="button" className="tw-button tw-quiet" onClick={() => onDrop(job.key)}>Hủy tải</button></div>
      : job.status === "failed" && job.problem ? <div className="tw-reading-issue" key={job.key} role="alert">
        <strong>{job.problem.title}</strong><p>{job.problem.text}</p>
        <span className="tw-todo-actions">{job.problem.retry && !stepFull && !lessonFull && <button type="button" className="tw-button" onClick={() => onRetry(job.key)}>Thử lại</button>}
          <button type="button" className="tw-button tw-quiet" aria-label={`Bỏ thông báo về ${job.name}`} onClick={() => onDrop(job.key)}>Bỏ qua</button></span></div> : null)}
    {canAdd && (stepFull ? entries.length >= uploadLimits.perStep && <p className="owner-hub-note">Đã có {uploadLimits.perStep} hình ở bước này. Bỏ bớt một hình hoặc chuyển sang bước khác.</p>
      : lessonFull ? <p className="owner-hub-note">Bài đã có {uploadLimits.perLesson} hình. Bỏ bớt một hình để thêm hình khác.</p>
        : <label className={`tw-button tw-image-add${busy ? " is-off" : ""}`}>Thêm hình<input className="tw-sr" type="file" accept={readingImageTypes.join(",")} disabled={busy} aria-label={`Thêm hình cho bước ${step}`}
          onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) onAdd(file); }} /></label>)}
  </div>;
}
