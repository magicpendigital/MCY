import { useCallback, useEffect, useRef, useState } from "react";
import { uploadsOf, type UploadKind } from "../../supabase/functions/_shared/contentWorkspaceContract";
import type { ReadingUnitMedia } from "../../supabase/functions/_shared/readingUnitCandidates";
import { useControlPlane } from "./useControlPlane";
import { prepareReadingImage } from "./readingImagePrepare";

// Board BD-6: the images a teacher adds to a reading lesson. Uploads live in the panel, not in the editor, so leaving the page does
// not lose one that is still on its way. A file only becomes part of a lesson version after the server has read and measured it.
export type UploadEntry = ReadingUnitMedia & { source: "upload"; alt: string; caption: string; kind: "" | UploadKind; rights: boolean };
export type ImageProblem = { title: string; text: string; retry: boolean };
export type ImageJob = { key: number; draft: string; stepId: string; name: string; status: "working" | "failed" | "ready"; problem?: ImageProblem; entry?: UploadEntry };

const cannot = (text: string): ImageProblem => ({ title: "Chưa thể thêm hình", text, retry: false });
const unfinished = (text: string): ImageProblem => ({ title: "Tải lên chưa xong", text, retry: true });
const unusable = (text: string): ImageProblem => ({ title: "Hình chưa dùng được", text, retry: false });
const tooLarge: ImageProblem = { title: "Hình quá lớn", text: "Dù đã thu nhỏ vẫn trên 400 KB. Hãy chọn hình đơn giản hơn.", retry: false };
const offline = unfinished("Mạng bị ngắt. Chữ đã gõ vẫn còn.");
const refusals: Record<string, ImageProblem> = {
  network: offline,
  media_agreement_required: cannot("Hoàn tất thỏa thuận hình ảnh ở mục Cá nhân trước, vì hình có thể có mặt bạn."),
  reading_images_disabled: cannot("Chức năng thêm hình đang tắt. Liên hệ Owner."),
  reading_image_limit_reached: cannot("Bạn đã tải nhiều hình trong 24 giờ qua. Thử lại sau."),
  content_access_required: cannot("Tài khoản này chưa có quyền thêm hình."),
  content_kind_not_allowed: cannot("Tài khoản này chưa có quyền thêm hình."),
  active_teacher_required: cannot("Tài khoản này chưa có quyền thêm hình."),
  invalid_image: unusable("Máy chủ không đọc được hình này. Hãy chọn hình khác."),
  reading_image_too_large: tooLarge,
};
const refusal = (code: string): ImageProblem => refusals[code] ?? unfinished("Máy chủ chưa nhận được hình. Chữ đã gõ vẫn còn.");

export function useReadingImages(userId: string) {
  const { invoke, upload } = useControlPlane(userId);
  const [jobs, setJobs] = useState<ImageJob[]>([]);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const files = useRef(new Map<number, File>());                     // present only while a job is wanted
  const blobs = useRef<string[]>([]);
  const next = useRef(0);
  useEffect(() => () => {
    files.current.clear(); blobs.current.forEach(url => URL.revokeObjectURL(url)); blobs.current = [];
    setJobs([]); setPreviews({});
  }, [userId]);

  const run = useCallback(async (key: number) => {
    const file = files.current.get(key);
    if (!file) return;
    const wanted = () => files.current.get(key) === file;            // false once cancelled or the account changed
    const patch = (change: Partial<ImageJob>) => { if (wanted()) setJobs(list => list.map(j => j.key === key ? { ...j, ...change } : j)); };
    const fail = (problem: ImageProblem) => patch({ status: "failed", problem });
    patch({ status: "working", problem: undefined });
    const prepared = await prepareReadingImage(file);
    if (!wanted()) return;
    if ("problem" in prepared) {
      fail(prepared.problem === "type" ? unusable(`Chỉ nhận ảnh JPEG hoặc WebP. Hình bạn chọn là ${prepared.label}.`)
        : prepared.problem === "too_large" ? tooLarge : unusable("Không đọc được hình này. Hãy chọn hình khác."));
      return;
    }
    const begun = await invoke({ action: "reading_image_begin", size: prepared.file.size });
    if (!wanted()) return;
    const { id, path, token, bucket } = begun.data ?? {};
    if (typeof id !== "string" || typeof path !== "string" || typeof token !== "string" || typeof bucket !== "string") { if (begun.code !== "stale") fail(refusal(begun.code)); return; }
    const stored = await upload(bucket, path, token, prepared.file);
    if (!wanted() || stored === "stale") return;
    if (!stored) { fail(offline); return; }
    const finished = await invoke({ action: "reading_image_finish", imageId: id });
    if (!wanted()) return;
    const image = finished.data?.image as ReadingUnitMedia | undefined;
    if (!image || typeof image.id !== "string" || typeof image.path !== "string") { if (finished.code !== "stale") fail(refusal(finished.code)); return; }
    const preview = URL.createObjectURL(prepared.file);
    blobs.current.push(preview);
    setPreviews(urls => ({ ...urls, [image.id]: preview }));
    patch({ status: "ready", entry: { ...image, stepId: "", status: "draft_present", source: "upload", alt: "", caption: "", kind: "", rights: false } });
  }, [invoke, upload]);

  const add = useCallback((draft: string, stepId: string, file: File) => {
    const key = ++next.current;
    files.current.set(key, file);
    setJobs(list => [...list, { key, draft, stepId, name: file.name, status: "working" }]);
    void run(key);
  }, [run]);
  // Cancel, dismiss, or "the lesson has taken it".
  const drop = useCallback((key: number) => { files.current.delete(key); setJobs(list => list.filter(j => j.key !== key)); }, []);
  return { jobs, previews, add, retry: run, drop };
}

// Signed 5-minute links to the uploaded images of one saved version, for its author and the Owner. Nothing is kept in the browser.
// `missing` counts the version's images that have no link: not loaded yet, refused, or a file that is gone.
export function useReadingImageUrls(userId: string, itemId: string | null, seq: number, payload: unknown): { urls: Record<string, string>; missing: number; reload: () => void } {
  const { invoke } = useControlPlane(userId);
  const uploads = itemId ? uploadsOf(payload) : [];
  const wanted = uploads.length ? `${userId}|${itemId}|${seq}` : "";
  const [found, setFound] = useState<{ key: string; urls: Record<string, string> }>({ key: "", urls: {} });
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    void invoke({ action: "reading_image_urls", itemId, seq }).then(({ data }) => {
      const urls = data?.urls;
      if (live && urls && typeof urls === "object") setFound({ key: wanted, urls: Object.fromEntries(Object.entries(urls).filter((e): e is [string, string] => typeof e[1] === "string" && /^https?:\/\//.test(e[1]))) });
    });
    return () => { live = false; };
  }, [wanted, asked]); // eslint-disable-line react-hooks/exhaustive-deps
  const reload = useCallback(() => { setFound({ key: "", urls: {} }); setAsked(n => n + 1); }, []);
  const urls = found.key === wanted ? found.urls : {};
  return { urls, missing: uploads.filter(m => !urls[String(m.id)]).length, reload };
}
