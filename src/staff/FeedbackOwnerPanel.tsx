import { useEffect, useRef, useState } from "react";
import { AiDialog } from "./AiDialog";
import { useControlPlane } from "./useControlPlane";
import {
  FEEDBACK_LIMITS, ownerFeedbackDeleteBody, ownerFeedbackGetBody, ownerFeedbackListBody, ownerFeedbackUpdateBody, readFeedbackPage,
  readOwnerFeedbackDeleted, readOwnerFeedbackItem, type FeedbackItem, type FeedbackKind, type FeedbackPage, type FeedbackStatus,
} from "../backend/feedbackClient";
import { vnDayTime } from "./earlyAccessOwner";
import {
  excerpt, FB_COPY, feedbackCode, feedbackErrorView, KIND_LABEL, KIND_ORDER, matchesSender, mergeItems, senderLine, shiftCounts,
  STATUS_LABEL, STATUS_ORDER, type SenderFilter,
} from "./feedbackOwnerView";
import "./owner-ai.css";
import "./owner-feedback.css";

// E3 wave 2b, board E0d (Owner 8/12): the Owner's feedback inbox. owner-control-plane owner_feedback_* re-checks the Owner,
// the revision (feedback_changed = PT409) and the filters. Learner text is rendered as plain text only; no link, no HTML.

type ListState =
  | { kind: "loading" } | { kind: "forbidden" } | { kind: "error"; message: string }
  | { kind: "ready"; items: FeedbackItem[]; total: number; page: number; counts: FeedbackPage["status_counts"]; purged: number };
type Notice = { tone: "ok" | "conflict" | "error"; text: string } | null;

const online = () => typeof navigator === "undefined" || navigator.onLine !== false;
const SENDERS: { id: SenderFilter; label: string }[] = [{ id: "all", label: "Mọi người gửi" }, { id: "account", label: "Có tài khoản" }, { id: "guest", label: "Khách" }];

export default function FeedbackOwnerPanel({ userId }: { userId: string }) {
  const { invoke } = useControlPlane(userId);
  const [kind, setKind] = useState<FeedbackKind | null>(null);
  const [status, setStatus] = useState<FeedbackStatus | null>("new");
  const [sender, setSender] = useState<SenderFilter>("all");
  const [list, setList] = useState<ListState>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const busyRef = useRef(false);

  useEffect(() => {
    let active = true;
    setList({ kind: "loading" });
    void (async () => {
      const res = await invoke(ownerFeedbackListBody({ kind, status, page: 1 }));
      if (!active || res.code === "stale") return;
      if (res.code) {
        const view = feedbackErrorView(res.code, online());
        setList(view.forbidden ? { kind: "forbidden" } : { kind: "error", message: res.code === "network" && !online() ? FB_COPY.offline : FB_COPY.loadFailed });
        return;
      }
      const page = readFeedbackPage(res.data);
      if (!page) { setList({ kind: "error", message: FB_COPY.loadFailed }); return; }
      setList({ kind: "ready", items: page.items, total: page.total, page: page.page, counts: page.status_counts, purged: page.purged });
    })();
    return () => { active = false; };
  }, [invoke, kind, status, reload]);

  const items = list.kind === "ready" ? list.items : [];
  const shown = items.filter(item => matchesSender(item, sender));
  const selected = items.filter(item => item.id === selectedId)[0] ?? null;

  const select = (item: FeedbackItem) => { setSelectedId(item.id); setNote(item.owner_note ?? ""); setNotice(null); };
  const replaceItem = (item: FeedbackItem, previous: FeedbackStatus | null) => setList(s => s.kind !== "ready" ? s : {
    ...s, items: s.items.map(x => (x.id === item.id ? item : x)), counts: previous ? shiftCounts(s.counts, previous, item.status) : s.counts,
  });

  const loadMore = async () => {
    if (list.kind !== "ready" || loadingMore) return;
    setLoadingMore(true);
    const res = await invoke(ownerFeedbackListBody({ kind, status, page: list.page + 1 }));
    setLoadingMore(false);
    if (res.code === "stale") return;
    const page = res.code ? null : readFeedbackPage(res.data);
    if (!page) { setNotice({ tone: "error", text: res.code === "network" && !online() ? FB_COPY.offline : FB_COPY.loadFailed }); return; }
    setList(s => s.kind !== "ready" ? s : { ...s, items: mergeItems(s.items, page.items), total: page.total, page: page.page, counts: page.status_counts });
  };

  /** After a conflict: read the one item again and keep it selected with its server note. */
  const refetch = async (id: string) => {
    const res = await invoke(ownerFeedbackGetBody(id));
    if (res.code === "stale") return;
    const item = res.code ? null : readOwnerFeedbackItem(res.data);
    if (item) {
      setList(s => s.kind !== "ready" ? s : { ...s, items: s.items.map(x => (x.id === item.id ? item : x)) });
      setNote(item.owner_note ?? "");
      return;
    }
    setSelectedId(null);
    setReload(v => v + 1);
  };

  const handleError = (code: string, id: string) => {
    const view = feedbackErrorView(code, online());
    if (view.forbidden) { setConfirmDelete(false); setList({ kind: "forbidden" }); return; }
    if (view.reload) { setConfirmDelete(false); setNotice({ tone: "conflict", text: view.message }); void refetch(id); return; }
    if (confirmDelete) setDialogError(view.message);
    else setNotice({ tone: "error", text: view.message });
  };

  const update = async (item: FeedbackItem, next: FeedbackStatus) => {
    if (busyRef.current) return;
    const trimmed = note.trim();
    if (trimmed.length > FEEDBACK_LIMITS.ownerNoteMaxChars) { setNotice({ tone: "error", text: FB_COPY.noteTooLong }); return; }
    busyRef.current = true; setBusy(true); setNotice(null);
    const res = await invoke(ownerFeedbackUpdateBody(item.id, next, trimmed ? trimmed : null, item.revision));
    busyRef.current = false; setBusy(false);
    if (res.code === "stale") return;
    if (res.code) { handleError(res.code, item.id); return; }
    const saved = readOwnerFeedbackItem(res.data);
    if (!saved) { setNotice({ tone: "error", text: FB_COPY.saveFailed }); void refetch(item.id); return; }
    replaceItem(saved, item.status);
    setNote(saved.owner_note ?? "");
    setNotice({ tone: "ok", text: saved.status === item.status ? "Đã lưu ghi chú." : `Đã chuyển sang “${STATUS_LABEL[saved.status]}”.` });
  };

  const remove = async (item: FeedbackItem) => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setDialogError("");
    const res = await invoke(ownerFeedbackDeleteBody(item.id, item.revision));
    busyRef.current = false; setBusy(false);
    if (res.code === "stale") return;
    if (res.code) { handleError(res.code, item.id); return; }
    if (readOwnerFeedbackDeleted(res.data) !== item.id) { setDialogError(FB_COPY.saveFailed); return; }
    setConfirmDelete(false);
    setSelectedId(null);
    setList(s => s.kind !== "ready" ? s : {
      ...s, items: s.items.filter(x => x.id !== item.id), total: Math.max(0, s.total - 1),
      counts: { ...s.counts, [item.status]: Math.max(0, s.counts[item.status] - 1) },
    });
    setNotice({ tone: "ok", text: "Đã xóa góp ý." });
  };

  const counts = list.kind === "ready" ? list.counts : null;
  const allCount = counts ? counts.new + counts.triaged + counts.done : null;
  const filtered = kind !== null || status !== null;
  const noteLength = note.trim().length;

  return <section className="owner-panel fbo" aria-label="Góp ý">
    <div className="owner-panel-heading"><div><span className="owner-kicker">GÓP Ý</span><h2>Hộp góp ý</h2>
      <p>Góp ý không bao giờ được gửi cho AI, không vào báo cáo đo lường, không chia sẻ cho giảng viên. Xóa tài khoản thì góp ý của tài khoản đó bị xóa theo.</p>
      <p>Góp ý được giữ tối đa {FEEDBACK_LIMITS.retentionMonths} tháng rồi tự xóa.</p></div>
      <div className="fbo-actions"><button type="button" disabled={list.kind === "loading" || busy} onClick={() => { setNotice(null); setReload(v => v + 1); }}>Tải lại</button></div></div>

    <div className="fbo-filters">
      <div className="fbo-chips" role="group" aria-label="Loại góp ý"><span className="fbo-label">LOẠI</span>
        <button type="button" aria-pressed={kind === null} onClick={() => setKind(null)}>Tất cả</button>
        {KIND_ORDER.map(k => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{KIND_LABEL[k]}</button>)}</div>
      <div className="fbo-chips" role="group" aria-label="Trạng thái"><span className="fbo-label">TRẠNG THÁI</span>
        {STATUS_ORDER.map(s => <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}>{STATUS_LABEL[s]}{counts ? ` (${counts[s]})` : ""}</button>)}
        <button type="button" aria-pressed={status === null} onClick={() => setStatus(null)}>Tất cả{allCount !== null ? ` (${allCount})` : ""}</button></div>
      <div className="fbo-chips" role="group" aria-label="Người gửi"><span className="fbo-label">NGƯỜI GỬI</span>
        {SENDERS.map(s => <button key={s.id} type="button" aria-pressed={sender === s.id} onClick={() => setSender(s.id)}>{s.label}</button>)}</div>
      {sender !== "all" && <p className="fbo-muted">Lọc người gửi chỉ áp cho các góp ý đã tải trên màn này.</p>}
    </div>

    {notice && <p className={`fbo-note is-${notice.tone}`} role={notice.tone === "error" ? "alert" : "status"}>{notice.text}</p>}
    {list.kind === "loading" && <p role="status" className="fbo-muted">Đang tải…</p>}
    {list.kind === "forbidden" && <p className="owner-error" role="alert">{FB_COPY.forbidden}</p>}
    {list.kind === "error" && <div className="owner-error fbo-retry" role="alert"><span>{list.message}</span><button type="button" onClick={() => setReload(v => v + 1)}>Thử lại</button></div>}
    {list.kind === "ready" && list.purged > 0 && <p className="fbo-muted">Đã tự xóa {list.purged} góp ý quá {FEEDBACK_LIMITS.retentionMonths} tháng.</p>}

    {list.kind === "ready" && (list.total === 0 && !filtered
      ? <p className="fbo-empty">Chưa có góp ý nào.</p>
      : <div className="fbo-layout">
        <div className="fbo-list">
          <p className="fbo-muted">Mới nhất ở trên · {FEEDBACK_LIMITS.pageSize} góp ý mỗi trang</p>
          {shown.length === 0
            ? <div className="fbo-empty-filter"><p>Không có góp ý nào khớp bộ lọc.</p>
              <button type="button" onClick={() => { setKind(null); setStatus(null); setSender("all"); }}>Bỏ lọc</button></div>
            : <ul className="fbo-items" aria-label="Góp ý">{shown.map(item => <li key={item.id}>
              <button type="button" className="fbo-item" aria-pressed={selectedId === item.id} onClick={() => select(item)}>
                <span className="fbo-tags"><span className={`fbo-pill is-${item.kind}`}>{KIND_LABEL[item.kind]}</span><span className={`fbo-pill is-${item.status}`}>{STATUS_LABEL[item.status]}</span><span>{vnDayTime(item.created_at)}</span></span>
                <span className="fbo-excerpt">{excerpt(item.body)}</span>
                <span className="fbo-sender">{senderLine(item)}</span>
              </button></li>)}</ul>}
          {list.page * FEEDBACK_LIMITS.pageSize < list.total && <button type="button" className="fbo-more" disabled={loadingMore} onClick={() => { void loadMore(); }}>{loadingMore ? "Đang tải…" : "Xem thêm"}</button>}
        </div>

        <div className="fbo-detail" aria-live="polite">
          {!selected ? <p className="fbo-muted">Chọn một góp ý để xem đầy đủ.</p> : <article className="fbo-card" aria-labelledby="fbo-detail-title">
            <h3 id="fbo-detail-title">{KIND_LABEL[selected.kind]} · {vnDayTime(selected.created_at)}</h3>
            <p className="fbo-muted">Mã góp ý {feedbackCode(selected.id)} · Trạng thái: {STATUS_LABEL[selected.status]}</p>
            <blockquote className="fbo-quote">{selected.body}</blockquote>
            {selected.app_version || selected.screen_hint || selected.locale
              ? <dl className="fbo-kv">
                {selected.app_version && <div><dt>Phiên bản app:</dt><dd>{selected.app_version}</dd></div>}
                {selected.screen_hint && <div><dt>Màn:</dt><dd>{selected.screen_hint}</dd></div>}
                {selected.locale && <div><dt>Ngôn ngữ:</dt><dd>{selected.locale}</dd></div>}
              </dl>
              : <p className="fbo-muted">Học viên không gửi kèm thông tin màn hình.</p>}
            <div className="fbo-sender-block"><strong>Người gửi</strong>
              {!selected.from_account ? <p>Khách, không có tài khoản. Không có cách liên hệ lại.</p>
                : selected.contact_email ? <p>Có tài khoản, cho phép liên hệ: <span className="fbo-email">{selected.contact_email}</span></p>
                  : <p>Có tài khoản · Không để lại liên hệ.</p>}</div>
            <label className="fbo-field">Ghi chú của Owner (học viên không thấy)
              <textarea value={note} maxLength={FEEDBACK_LIMITS.ownerNoteMaxChars} disabled={busy} aria-describedby="fbo-note-hint"
                aria-invalid={noteLength > FEEDBACK_LIMITS.ownerNoteMaxChars} onChange={e => setNote(e.target.value)} />
              <small id="fbo-note-hint">Tối đa {FEEDBACK_LIMITS.ownerNoteMaxChars} ký tự ({noteLength}/{FEEDBACK_LIMITS.ownerNoteMaxChars}). Lưu cùng lúc với việc đổi trạng thái.</small></label>
            <div className="fbo-actions">
              {selected.status === "new" && <button type="button" className="owner-primary" disabled={busy} onClick={() => { void update(selected, "triaged"); }}>Đánh dấu đã xem</button>}
              {selected.status !== "done" && <button type="button" className={selected.status === "triaged" ? "owner-primary" : undefined} disabled={busy} onClick={() => { void update(selected, "done"); }}>Đánh dấu đã xử lý</button>}
              {selected.status !== "new" && <button type="button" disabled={busy} onClick={() => { void update(selected, "new"); }}>Mở lại</button>}
              <button type="button" disabled={busy} onClick={() => { void update(selected, selected.status); }}>{busy ? "Đang lưu…" : "Lưu ghi chú"}</button>
              <button type="button" className="ai-btn-danger" disabled={busy} onClick={() => { setDialogError(""); setNotice(null); setConfirmDelete(true); }}>Xóa góp ý…</button>
            </div>
          </article>}
        </div>
      </div>)}

    {confirmDelete && selected && <AiDialog titleId="fbo-delete-title" title="Xóa vĩnh viễn góp ý này?" onCancel={() => { if (!busyRef.current) setConfirmDelete(false); }} lock={busy}>
      <div className="fbo-dlg">
        <p>Góp ý {feedbackCode(selected.id)} và ghi chú của Owner bị xóa hẳn, không khôi phục được.</p>
        {dialogError && <p className="owner-error" role="alert">{dialogError}</p>}
        <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={() => setConfirmDelete(false)}>Hủy</button>
          <button type="button" className="ai-danger" disabled={busy} onClick={() => { void remove(selected); }}>{busy ? "Đang xóa…" : "Xóa vĩnh viễn"}</button></div>
      </div>
    </AiDialog>}
  </section>;
}
