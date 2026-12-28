import { useEffect, useRef, useState } from "react";

// BD-7 (Owner 27/12): "Xóa hẳn" for a reading lesson that no learner has seen. It sits at the end of the detail, away from the
// review and visibility buttons. The server decides whether the lesson may go; this only asks twice and says what happened.
export type DeleteFailure = { title: string; text: string };

export function OwnerDeleteReading({ title, disabled, onDelete }: { title: string; disabled: boolean; onDelete: () => Promise<DeleteFailure | null> }) {
  const [asking, setAsking] = useState(false);
  const [failure, setFailure] = useState<DeleteFailure | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const backToTrigger = useRef(false);
  useEffect(() => { if (!asking && backToTrigger.current) { backToTrigger.current = false; trigger.current?.focus(); } }, [asking]);
  const keep = () => { backToTrigger.current = true; setAsking(false); };
  const remove = async () => { setAsking(false); setFailure(await onDelete()); };

  return <section className="owner-hub-delete" aria-label="Xóa bài đọc này">
    <h4>Xóa bài đọc này</h4>
    <p>Chỉ xóa được bài chưa từng hiện cho học viên.</p>
    {!asking
      ? <button ref={trigger} type="button" className="owner-hub-delete-go" disabled={disabled} onClick={() => { setFailure(null); setAsking(true); }}>Xóa hẳn</button>
      : <div className="owner-hub-delete-ask" role="alertdialog" aria-label="Xác nhận xóa hẳn" onKeyDown={e => { if (e.key === "Escape") keep(); }}>
          <p><strong>Xóa hẳn “{title}”?</strong>Bài và mọi phiên bản, kể cả bản đã duyệt mà chưa bật, cùng ghi chú và lời mời góp ý, sẽ bị xóa khỏi hệ thống. Lịch sử duyệt được giữ. Không khôi phục được.</p>
          <div><button type="button" className="owner-primary" autoFocus onClick={keep}>Giữ lại</button>
            <button type="button" className="owner-hub-delete-go" disabled={disabled} onClick={() => void remove()}>Xóa hẳn</button></div>
        </div>}
    {failure && <p className="owner-error" role="alert"><strong>{failure.title}</strong>{failure.text}</p>}
  </section>;
}
