import { useEffect, useState } from "react";
import { MobileScroll } from "../mobile";
import { toggleSavedLesson, unsaveLesson, useLessonMemory, type SavedLesson } from "../courses/lessonMemory";
import { practiceStorage } from "../chut/usePracticeSync";
import { accountSyncWaiting, readSavedOutbox, savedHere } from "./accountSync";
import { recordSavedLessonChange, useAccountSyncVersion } from "./SavedLessonsSync";
import { findSaved, lessonMeta, SavedRow, savedKey, useCatalogCourses } from "./SavedLessonsParts";

type Props = {
  /** Masked email of the signed-in account, or null for the guest list on this device. */
  account: { userId: string; email: string } | null;
  onOpenLesson: (courseId: string, lessonId: string) => void;
  onOpenDiscover: () => void;
};

function useOnline() {
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine !== false);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  return online;
}

/** Board R2c, "Bài đã lưu": the whole list, newest first. Unsaving shows an undo bar; undo saves the lesson again. */
export default function SavedLessonsScreen({ account, onOpenLesson, onOpenDiscover }: Props) {
  const memory = useLessonMemory();
  const courses = useCatalogCourses();
  const online = useOnline();
  useAccountSyncVersion();
  const [undo, setUndo] = useState<{ item: SavedLesson; title: string } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), 6000);
    return () => window.clearTimeout(timer);
  }, [undo]);

  const storage = practiceStorage();
  const here = account ? savedHere(account.userId, storage) : null;
  const pending = new Set(account ? readSavedOutbox(account.userId, storage).map(savedKey) : []);
  const waiting = Boolean(account) && (!online || accountSyncWaiting(account!.userId));
  const rows = courses ? memory.saved.map(item => findSaved(courses, item)).filter((row): row is NonNullable<typeof row> => row !== null) : [];

  const unsave = (item: SavedLesson, title: string) => {
    const change = unsaveLesson(item);
    if (!change) return;
    recordSavedLessonChange(change);
    setUndo({ item, title });
  };
  const restore = () => {
    if (!undo) return;
    recordSavedLessonChange(toggleSavedLesson(undo.item));
    setUndo(null);
  };

  return <MobileScroll className="mcy-scroll">
    <main className="mcy-page mcy-saved-page" data-testid="saved-lessons-screen">
      <p className="mcy-saved-where">{account ? `${memory.saved.length} bài · trong tài khoản ${account.email}` : `${memory.saved.length} bài · trên máy này`}</p>
      {account && !online && <p className="mcy-saved-offline" role="status">Đang mất mạng. Đây là danh sách lần cập nhật trước; bài bạn lưu bây giờ sẽ gửi khi có mạng.</p>}
      {courses === null && memory.saved.length > 0 && <div className="mcy-inline-note" role="status">Đang mở danh sách…</div>}
      {memory.saved.length === 0 && <div className="mcy-saved-empty" data-testid="saved-empty">
        <strong>Chưa có bài đã lưu</strong>
        <p>Chạm biểu tượng lưu ở một bài để giữ lại đây.</p>
        <button type="button" className="mcy-toggle" onClick={onOpenDiscover}>Xem bài ở Khám phá</button>
      </div>}
      <div className="mcy-saved-list">
        {rows.map(found => {
          const key = savedKey(found.item);
          const parts = [lessonMeta(found)];
          if (here && !here.has(key)) parts.push("từ máy khác");
          if (waiting && pending.has(key)) parts.push("chờ gửi");
          return <SavedRow key={key} found={found} caption={parts.join(" · ")} onOpen={() => onOpenLesson(found.course.id, found.lesson.id)} onUnsave={() => unsave(found.item, found.lesson.title)} />;
        })}
      </div>
      {undo && <div className="mcy-saved-undo" role="status" data-testid="saved-undo"><span>{`Đã bỏ lưu “${undo.title}”.`}</span><button type="button" onClick={restore}>Hoàn tác</button></div>}
    </main>
  </MobileScroll>;
}
