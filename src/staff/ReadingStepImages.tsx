import { useRef, useState } from "react";
import { readingImageKinds, readingImageLimits } from "../../supabase/functions/_shared/readingImageContract";
import { useControlPlane } from "./useControlPlane";
import { READ_ONLY_REASON } from "./TeacherAgreementNotices";
import { canAddImage, imageKindLabel, imageProblem, imagesOfStep, moveImage, type ReadingImageDraft } from "./readingImageDraft";
import { readingImagePickMimes, shrinkReadingImage } from "./readingImageShrink";

// Board BD-6 (Owner 26/12): pictures of one step of a reading lesson. All wording below is "chữ nháp" until the Owner approves it.
// The picture is shrunk here, uploaded through a one-time URL the server issues, and only then named by the lesson's next save.
export const imageErrorText: Record<string, string> = {
  image_limit_reached: "Bạn đã tải nhiều hình trong 24 giờ qua. Thử lại sau.",
  image_has_metadata: "Hình còn chứa thông tin ẩn (vị trí, thiết bị). Hãy chọn hình khác hoặc chụp màn hình hình đó.",
  upload_mismatch: "Tệp tải lên không đúng loại hoặc quá lớn nên đã bị bỏ. Hãy chọn hình khác.",
  upload_missing: "Hình chưa tải lên xong. Bấm Thử lại.",
  image_conflict: "Hình vừa đổi trạng thái. Hãy tải lại trang.",
  content_item_not_found: "Không tìm thấy bài này. Hãy tải lại trang.",
  active_teacher_required: "Tài khoản này chưa có quyền giảng viên đang hiệu lực.",
  content_access_required: "Bạn không thêm được hình vào bài này.",
  image_storage_unavailable: "Kho hình đang bận. Thử lại sau ít phút.",
  image_result_uncertain: "Chưa xác định hình đã được gửi hay chưa. Tải lại trang để đối chiếu.",
  media_agreement_required: READ_ONLY_REASON,
  network: "Chưa kết nối được máy chủ. Kiểm tra mạng rồi thử lại.",
};
const pickText = { type: "Chỉ nhận hình JPG, PNG hoặc WebP, không nhận PDF.", unreadable: "Không đọc được hình này. Hãy chọn hình khác.",
  too_big: "Hình vẫn lớn hơn 400 KB sau khi thu nhỏ. Hãy chọn hình đơn giản hơn." };
const imageFull = "Bước này đã đủ 4 hình. Hãy bỏ một hình trước khi thêm.";
const lessonFull = "Bài đã đủ 12 hình. Hãy bỏ một hình trước khi thêm.";

type Phase = "idle" | "shrinking" | "uploading" | "finishing";
type Props = {
  itemId: string; userId: string; stepId: string; stepNumber: number; images: ReadingImageDraft[];
  update: (fn: (list: ReadingImageDraft[]) => ReadingImageDraft[]) => void; busy: boolean;
  /** Part A of the media agreement is not held: no new picture is sent (the server refuses it too). */
  locked: boolean;
  /** True once the teacher pressed save and some picture is incomplete. */
  showProblems: boolean;
};

export function ReadingStepImages({ itemId, userId, stepId, stepNumber, images, update, busy, locked, showProblems }: Props) {
  const { invoke, upload } = useControlPlane(userId);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState<File | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const run = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const mine = imagesOfStep(images, stepId);
  const working = phase !== "idle";

  const patch = (imageId: string, change: Partial<ReadingImageDraft>) => update(list => list.map(i => i.imageId === imageId ? { ...i, ...change } : i));
  const setUrl = (imageId: string, url: string) => setUrls(u => ({ ...u, [imageId]: url }));

  const send = async (file: File) => {
    if (working || locked) return;
    setError(""); setRetry(null); const mine_ = ++run.current; const stale = () => run.current !== mine_; setPhase("shrinking");
    try {
      const small = await shrinkReadingImage(file);
      if (stale()) return;
      if ("problem" in small) { setError(pickText[small.problem]); return; }
      setPhase("uploading");
      const begun = await invoke({ action: "reading_image_begin", itemId, size: small.blob.size });
      if (stale() || begun.code === "stale") return;
      const b = begun.data as { id?: string; path?: string; token?: string; bucket?: string } | null;
      if (!b?.id || !b.path || !b.token || !b.bucket) { setError(imageErrorText[begun.code] ?? imageErrorText.image_result_uncertain); return; }
      const sent = await upload(b.bucket, b.path, b.token, new File([small.blob], "picture.jpg", { type: "image/jpeg" }));
      if (stale() || sent === "stale") return;
      if (!sent) { setError("Tải hình lên bị gián đoạn. Bấm Thử lại; lần tải dở sẽ tự hết hạn."); setRetry(file); return; }
      setPhase("finishing");
      const done = await invoke({ action: "reading_image_finish", imageId: b.id });
      if (stale() || done.code === "stale") return;
      const receipt = done.data?.receipt as { width?: number; height?: number } | undefined;
      if (!receipt) { setError(imageErrorText[done.code] ?? imageErrorText.image_result_uncertain); if (done.code === "upload_missing") setRetry(file); return; }
      const newId = b.id;
      setUrl(newId, URL.createObjectURL(small.blob));
      update(list => [...list, { imageId: newId, stepId, alt: "", caption: "", kind: "", rights: false, width: Number(receipt.width) || small.width, height: Number(receipt.height) || small.height }]);
    } finally { if (!stale()) setPhase("idle"); if (input.current) input.current.value = ""; }
  };
  const pick = (file: File | null) => { if (!file) return; if (!readingImagePickMimes.includes(file.type)) { setError(pickText.type); return; } void send(file); };
  const view = async (imageId: string) => {
    const { data, code } = await invoke({ action: "reading_image_open", imageId });
    if (typeof data?.url === "string") setUrl(imageId, data.url); else setError(imageErrorText[code] ?? "Chưa mở được hình. Thử lại.");
  };

  const full = !canAddImage(images, stepId);
  const fullText = mine.length >= readingImageLimits.perStep ? imageFull : images.length >= readingImageLimits.perLesson ? lessonFull : "";
  return <section className="tw-step-images" aria-label={`Hình của bước ${stepNumber}`} data-testid={`step-images-${stepNumber}`}>
    <h5>Hình của bước {stepNumber} ({mine.length} / {readingImageLimits.perStep})</h5>
    {mine.map((image, index) => {
      const problem = showProblems ? imageProblem(image) : "";
      const id = `img-${image.imageId}`;
      return <div className="tw-step-image" key={image.imageId} data-testid="step-image">
        <div className="tw-step-image-pic">{urls[image.imageId] ? <img src={urls[image.imageId]} alt="" width={image.width || undefined} height={image.height || undefined} />
          : <button type="button" className="tw-button tw-quiet" disabled={busy} onClick={() => void view(image.imageId)}>Xem hình</button>}</div>
        <label className="owner-field">Mô tả hình (bắt buộc) <small>Cho người đọc bằng màn hình đọc chữ. Ít nhất {readingImageLimits.altMin} chữ.</small>
          <textarea rows={2} value={image.alt} maxLength={readingImageLimits.altMax} disabled={busy} aria-invalid={problem ? true : undefined} aria-describedby={problem ? `${id}-problem` : undefined}
            onChange={e => patch(image.imageId, { alt: e.target.value })} /></label>
        <small className="tw-field-count">{image.alt.length} / {readingImageLimits.altMax}</small>
        <label className="owner-field">Chú thích (không bắt buộc)<input value={image.caption} maxLength={readingImageLimits.captionMax} disabled={busy} onChange={e => patch(image.imageId, { caption: e.target.value })} /></label>
        <fieldset className="tw-step-image-kind" disabled={busy}><legend>Hình này là</legend>
          {readingImageKinds.map(kind => <label key={kind}><input type="radio" name={`${id}-kind`} checked={image.kind === kind} onChange={() => patch(image.imageId, { kind })} /> {imageKindLabel[kind]}</label>)}
          {image.kind === "ai" && <small>Hình tạo bằng AI luôn hiện nhãn “HÌNH AI” cho người đọc.</small>}</fieldset>
        <label className="tw-step-image-rights"><input type="checkbox" checked={image.rights} disabled={busy} onChange={e => patch(image.imageId, { rights: e.target.checked })} />
          {" "}Tôi có quyền dùng hình này. Nếu có người trong hình, người đó đã đồng ý.</label>
        {problem && <small className="tw-field-error" id={`${id}-problem`} role="alert">{problem}</small>}
        <span className="tw-todo-actions">
          <button type="button" className="tw-button tw-quiet" disabled={busy || index === 0} aria-label={`Đưa hình ${index + 1} của bước ${stepNumber} lên trên`} onClick={() => update(list => moveImage(list, image.imageId, -1))}>Lên</button>
          <button type="button" className="tw-button tw-quiet" disabled={busy || index === mine.length - 1} aria-label={`Đưa hình ${index + 1} của bước ${stepNumber} xuống dưới`} onClick={() => update(list => moveImage(list, image.imageId, 1))}>Xuống</button>
          <button type="button" className="tw-button tw-quiet" disabled={busy} aria-label={`Bỏ hình ${index + 1} của bước ${stepNumber}`} onClick={() => update(list => list.filter(i => i.imageId !== image.imageId))}>Bỏ hình</button></span>
      </div>;
    })}
    {working && <p role="status">{phase === "shrinking" ? "Đang thu nhỏ hình…" : phase === "uploading" ? "Đang tải hình lên…" : "Đang kiểm tra hình…"}{" "}
      <button type="button" className="tw-button tw-quiet" onClick={() => { run.current++; setPhase("idle"); setError("Đã hủy tải. Hình chưa được thêm vào bài."); }}>Hủy tải</button></p>}
    {error && <p className="owner-error" role="alert">{error}{retry && <> <button type="button" className="tw-button tw-quiet" disabled={working} onClick={() => void send(retry)}>Thử lại</button></>}</p>}
    {full && fullText && <small className="tw-field-note">{fullText}</small>}
    {locked ? <small className="tw-field-note">{READ_ONLY_REASON}</small>
      : <><input ref={input} type="file" hidden accept={readingImagePickMimes.join(",")} data-testid="step-image-input" onChange={e => pick(e.target.files?.[0] ?? null)} />
        <button type="button" className="tw-button" disabled={busy || working || full} onClick={() => input.current?.click()}>Thêm hình</button></>}
  </section>;
}
