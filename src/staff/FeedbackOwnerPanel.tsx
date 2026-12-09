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
import { CONTACT_COPY_TEXT, contactCopyErrorView, copyWhenReady, feedbackCopyBlocked, feedbackCopyBody, readContactCopy } from "./ownerContactCopy";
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

export default function FeedbackOwnerPanel({ userId, initialFeedbackId = null }: { userId: string; initialFeedbackId?: string | null }) {
  const { invoke } = useControlPlane(userId);
  const [kind, setKind] = useState<FeedbackKind | null>(null);
  const [status, setStatus] = useState<FeedbackStatus | null>("new");
  const [sender, setSender] = useState<SenderFilter>("all");
  const [list, setList] = useState<ListState>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // The selected item lives apart from the list: after a status change it may leave the filtered list, but the Owner keeps
  // reading it until they pick another one.
  const [selected, setSelected] = useState<FeedbackItem | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [dialogError, setDialogError] = useState("");
  // "Chép email": true while the copy call runs; the email shown as selectable text when the browser refused the clipboard.
  const [copying, setCopying] = useState(false);
  const [copyFallback, setCopyFallback] = useState<string | null>(null);
  const busyRef = useRef(false);
  // Set once the Owner picks an item themselves: a late "Mở góp ý" answer then never replaces their choice.
  const pickedRef = useRef(false);
  // Every list request carries the generation it was sent in; a filter change, a reload or a refresh starts a new one, so a
  // late answer for old filters (or an old offset) is dropped instead of being merged into the current list.
  const generation = useRef(0);
  const filters = useRef({ kind, status });
  filters.current = { kind, status };

  useEffect(() => {
    let active = true;
    const gen = ++generation.current;
    setList({ kind: "loading" });
    setLoadingMore(false); setRefreshing(false);
    void (async () => {
      const res = await invoke(ownerFeedbackListBody({ kind, status, page: 1 }));
      if (!active || gen !== generation.current || res.code === "stale") return;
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
  const selectedId = selected ? selected.id : null;

  // "Mở góp ý" from the email log: read that one item and show it, whatever the list filters (it may not be on page 1).
  useEffect(() => {
    if (!initialFeedbackId) return;
    let active = true;
    void (async () => {
      const res = await invoke(ownerFeedbackGetBody(initialFeedbackId));
      if (!active || pickedRef.current || res.code === "stale") return;
      if (res.code) {
        const view = feedbackErrorView(res.code, online());
        if (view.forbidden) { setList({ kind: "forbidden" }); return; }
        setNotice({ tone: "error", text: res.code === "feedback_not_found" ? FB_COPY.notFound : view.message });
        return;
      }
      const item = readOwnerFeedbackItem(res.data);
      if (!item) { setNotice({ tone: "error", text: FB_COPY.loadFailed }); return; }
      setSelected(item); setNote(item.owner_note ?? "");
    })();
    return () => { active = false; };
  }, [invoke, initialFeedbackId]);

  // A copied email never stays on screen once another signed-in account is shown.
  useEffect(() => { setCopyFallback(null); }, [userId]);

  const select = (item: FeedbackItem) => { pickedRef.current = true; setSelected(item); setNote(item.owner_note ?? ""); setNotice(null); setCopyFallback(null); };
  const replaceItem = (item: FeedbackItem, previous: FeedbackStatus | null) => setList(s => s.kind !== "ready" ? s : {
    ...s, items: s.items.map(x => (x.id === item.id ? item : x)), counts: previous ? shiftCounts(s.counts, previous, item.status) : s.counts,
  });

  const loadMore = async () => {
    if (list.kind !== "ready" || loadingMore || refreshing) return;
    const gen = generation.current;
    setLoadingMore(true);
    const res = await invoke(ownerFeedbackListBody({ kind, status, page: list.page + 1 }));
    if (gen !== generation.current) return;
    setLoadingMore(false);
    if (res.code === "stale") return;
    const page = res.code ? null : readFeedbackPage(res.data);
    if (!page) { setNotice({ tone: "error", text: res.code === "network" && !online() ? FB_COPY.offline : FB_COPY.loadFailed }); return; }
    setList(s => s.kind !== "ready" ? s : { ...s, items: mergeItems(s.items, page.items), total: page.total, page: page.page, counts: page.status_counts });
  };

  /**
   * The server pages by offset (25 a page). When an item leaves the filtered set (status change under a status filter, or a
   * delete), every later row moves up, so "Xem thêm" for page n+1 would skip rows. Read pages 1..n again and replace the list
   * instead of appending, so the Owner keeps as many rows on screen and none is skipped.
   */
  const refresh = async () => {
    if (list.kind !== "ready") return;
    const pages = Math.max(1, list.page);
    const gen = ++generation.current;
    const { kind: k, status: st } = filters.current;
    setLoadingMore(false); setRefreshing(true);
    let merged: FeedbackItem[] = [];
    let last: FeedbackPage | null = null;
    for (let n = 1; n <= pages; n += 1) {
      const res = await invoke(ownerFeedbackListBody({ kind: k, status: st, page: n }));
      if (gen !== generation.current || res.code === "stale") return;
      const page = res.code ? null : readFeedbackPage(res.data);
      if (!page) { setRefreshing(false); setReload(v => v + 1); return; }
      merged = mergeItems(merged, page.items);
      last = page;
      if (n * FEEDBACK_LIMITS.pageSize >= page.total) break;
    }
    setRefreshing(false);
    if (!last) return;
    const done = last;
    setList(s => s.kind !== "ready" ? s : { ...s, items: merged, total: done.total, page: done.page, counts: done.status_counts });
  };

  /** After a conflict: read the one item again and keep it selected with its server note. */
  const refetch = async (id: string) => {
    const res = await invoke(ownerFeedbackGetBody(id));
    if (res.code === "stale") return;
    const item = res.code ? null : readOwnerFeedbackItem(res.data);
    if (item) {
      setList(s => s.kind !== "ready" ? s : { ...s, items: s.items.map(x => (x.id === item.id ? item : x)) });
      setSelected(item);
      setNote(item.owner_note ?? "");
      return;
    }
    setSelected(null);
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
    setSelected(saved);
    setNote(saved.owner_note ?? "");
    setNotice({ tone: "ok", text: saved.status === item.status ? "Đã lưu ghi chú." : `Đã chuyển sang “${STATUS_LABEL[saved.status]}”.` });
    // Left the filtered set: later rows moved up on the server.
    if (status !== null && saved.status !== item.status) void refresh();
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
    setSelected(null);
    setList(s => s.kind !== "ready" ? s : {
      ...s, items: s.items.filter(x => x.id !== item.id), total: Math.max(0, s.total - 1),
      counts: { ...s.counts, [item.status]: Math.max(0, s.counts[item.status] - 1) },
    });
    setNotice({ tone: "ok", text: "Đã xóa góp ý." });
    // A delete moves every later row up, whatever the filter.
    void refresh();
  };

  /** One press = one server call = one audit row. The email comes only from that logged answer, never from the item on screen. */
  const copyContact = async (item: FeedbackItem) => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setCopying(true); setNotice(null); setCopyFallback(null);
    // No await before copyWhenReady: the clipboard write must start inside the click (Safari).
    const outcome = await copyWhenReady(invoke(feedbackCopyBody(item.id)),
      res => (res.code ? null : readContactCopy(res.data, "feedback", item.id)?.email ?? null));
    busyRef.current = false; setBusy(false); setCopying(false);
    const res = outcome.value;
    if (res.code === "stale") return;
    if (res.code) {
      const view = contactCopyErrorView(res.code, online());
      if (view.forbidden) { setList({ kind: "forbidden" }); return; }
      setNotice({ tone: view.reload ? "conflict" : "error", text: view.message });
      if (view.reload) void refetch(item.id);
      return;
    }
    if (!outcome.email) { setNotice({ tone: "error", text: CONTACT_COPY_TEXT.failed }); return; }
    if (outcome.copied) setNotice({ tone: "ok", text: CONTACT_COPY_TEXT.done });
    else setCopyFallback(outcome.email);
  };

  const counts = list.kind === "ready" ? list.counts : null;
  const allCount = counts ? counts.new + counts.triaged + counts.done : null;
  // status_counts cover every status under the kind filter, so with no kind filter a zero sum means the inbox is empty,
  // even while the default "Mới" filter is on.
  const inboxEmpty = kind === null && allCount === 0;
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

    {list.kind === "ready" && (inboxEmpty
      ? <p className="fbo-empty">Chưa có góp ý nào.</p>
      : <div className="fbo-layout">
        <div className="fbo-list">
          <p className="fbo-muted">Mới nhất ở trên · {FEEDBACK_LIMITS.pageSize} góp ý mỗi trang</p>
          {shown.length === 0
            ? <div className="fbo-empty-filter"><p>Không có góp ý nào khớp bộ lọc.</p>
              <button type="button" onClick={() => { setKind(null); setStatus(null); setSender("all"); }}>Bỏ lọc</button></div>
            : <ul className="fbo-items" aria-label="Góp ý">{shown.map(item => <li key={item.id}>
              <button type="button" className="fbo-item" aria-pressed={selectedId === item.id} disabled={busy} onClick={() => select(item)}>
                <span className="fbo-tags"><span className={`fbo-pill is-${item.kind}`}>{KIND_LABEL[item.kind]}</span><span className={`fbo-pill is-${item.status}`}>{STATUS_LABEL[item.status]}</span><span>{vnDayTime(item.created_at)}</span></span>
                <span className="fbo-excerpt">{excerpt(item.body)}</span>
                <span className="fbo-sender">{senderLine(item)}</span>
              </button></li>)}</ul>}
          {list.page * FEEDBACK_LIMITS.pageSize < list.total && <button type="button" className="fbo-more" disabled={loadingMore || refreshing} onClick={() => { void loadMore(); }}>{loadingMore || refreshing ? "Đang tải…" : "Xem thêm"}</button>}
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
                  : <p>Có tài khoản · Không để lại liên hệ.</p>}
              {(() => {
                const blocked = feedbackCopyBlocked(selected);
                return <div className="fbo-copy">
                  <button type="button" disabled={busy || blocked !== null} aria-describedby={blocked ? "fbo-copy-why" : "fbo-copy-log"}
                    onClick={() => { void copyContact(selected); }}>{copying ? CONTACT_COPY_TEXT.busy : CONTACT_COPY_TEXT.button}</button>
                  {blocked ? <small id="fbo-copy-why">{blocked}</small> : <small id="fbo-copy-log">{CONTACT_COPY_TEXT.logNote}</small>}
                </div>;
              })()}
              {copyFallback && <div className="fbo-note is-conflict fbo-copy-fallback" role="status"><p>{CONTACT_COPY_TEXT.fallback}</p>
                <span className="fbo-copy-text">{copyFallback}</span>
                <button type="button" onClick={() => setCopyFallback(null)}>Đóng</button></div>}</div>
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
