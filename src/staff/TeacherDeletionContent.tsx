import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  readMoreDeletionContent, transferDeletionContent,
  type DeletionContentMoved, type DeletionContentRow, type DeletionContentSummary, type OwnerDeletionInvoke, type TransferOutcome,
} from "../backend/teacherDeletionClient";
import { AiDialog } from "./AiDialog";
import { LearnerPreviewCard, type PreviewVersion } from "./LearnerPreviewCard";
import { vnDay } from "./earlyAccessOwner";
import { CONTENT_COPY as C } from "./teacherDeletionStaff";
import {
  CONTENT_MAX_ROWS, CONTENT_PAGE, COURSE_PREVIEW_LESSONS, MOVE_MAX, courseCheck, filterRows, hideItems, itemsById, pruneSelection, readRecipients,
  summarize, toggleCourse, toggleItem, type ContentFilter, type HideInvoke, type Recipient,
} from "./teacherDeletionContentModel";
import "./owner.css";
import "./owner-deletion.css";

// LC3d step 2 "Nội dung của giảng viên" of one teacher deletion request (board LC3d-Owner-noi-dung-giang-vien, approved 12/12/2026;
// plan plans/active/2026-12-12-lc3d-owner-content-ui.md). Loaded lazily, and only when a request is opened: opening the queue costs
// no extra call. Shown: titles, kinds, version numbers, switches and counts. Never shown: an item id, an account id, an email, a learner.
// Every write (move to MCY, move to another teacher, hide) is a click plus a confirm dialog; nothing is retried on its own.

type List =
  | { kind: "loading" } | { kind: "error" } | { kind: "off" } | { kind: "old" } | { kind: "request_changed" }
  /** `leavingId`: the leaving teacher's account id from the list (null when not sent): kept in memory to filter the recipients only. */
  | { kind: "ready"; rows: DeletionContentRow[]; nextCursor: string | null; moved: DeletionContentMoved[]; summary: DeletionContentSummary; open: boolean; leavingId: string | null };
type Dialog = null | "mcy" | "teacher" | "hide";
type Notice = null | { tone: "ok" | "conflict" | "error"; text: string; retry?: boolean };
type Preview = null | { row: DeletionContentRow; state: "loading" | "error" | { version: PreviewVersion; seq: number | null } };
type Roster = { kind: "loading" } | { kind: "error" } | { kind: "ready"; list: Recipient[] };

const ID11 = /^[A-Za-z0-9_-]{11}$/;
const MOVED_SHOWN = 100;

export default function TeacherDeletionContent({ invoke, requestId, teacherName, leavingName, readOnly, onSummary }: {
  invoke: OwnerDeletionInvoke & HideInvoke;
  requestId: string;
  teacherName: string;
  /** The request's own public name (null when the teacher has none): leaves them out of "Chuyển cho giảng viên khác" only when the
   * list sent no account id (the id, when sent, decides and a namesake stays). */
  leavingName: string | null;
  /** An approved request (deletion running): the list stays readable, nothing can be chosen. */
  readOnly: boolean;
  /** The list's counts for the step header and the step 3 reminder (Q1); null while not read. */
  onSummary: (s: DeletionContentSummary | null) => void;
}) {
  const [list, setList] = useState<List>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  const [filter, setFilter] = useState<ContentFilter>("all");
  const [pages, setPages] = useState(1);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [allLessons, setAllLessons] = useState<Record<string, boolean>>({});
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [preview, setPreview] = useState<Preview>(null);
  const [roster, setRoster] = useState<Roster>({ kind: "loading" });
  /** Index into the roster list of the dialog (-1 = none): no account id in the DOM (R3 review L6). */
  const [to, setTo] = useState(-1);
  const [lastMove, setLastMove] = useState<"mcy" | "teacher">("mcy");
  /** A read of the whole list is running over a list already on screen (after a write): picking and the bar are locked (L3). */
  const [reloading, setReloading] = useState(false);
  /** That read failed: the old rows stay with a note and "Thử lại", and nothing can be chosen until a read succeeds (L4). */
  const [reloadFailed, setReloadFailed] = useState(false);
  const guard = useRef(false);
  const alive = useRef(true);
  /** Bumped by every preview open and by "Quay lại danh sách": a late answer of an older preview is dropped (L1). */
  const previewReq = useRef(0);
  const listNow = useRef(list); listNow.current = list;
  const summaryOut = useRef(onSummary); summaryOut.current = onSummary;
  // Set again on mount: React StrictMode mounts, unmounts and mounts once more in development.
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  // The whole list (up to the cap) is read once per open and after each write, so the filters count every row, not one page (R3 M2a).
  // A cursor that moved under us ("stale") restarts from the beginning once.
  useEffect(() => {
    let active = true;
    setReloading(true);
    setList(l => (l.kind === "ready" ? l : { kind: "loading" }));
    void (async () => {
      let res = await readMoreDeletionContent(invoke, requestId, [], null, CONTENT_MAX_ROWS);
      if (!res.ok && res.reason === "stale" && active) res = await readMoreDeletionContent(invoke, requestId, [], null, CONTENT_MAX_ROWS);
      if (!active) return;
      setReloading(false);
      const first = res.ok ? res.value.first : null;
      if (!res.ok || !first) {
        const reason = res.ok ? "unavailable" : res.reason;
        if (reason === "off" || reason === "invalid" || reason === "request_changed") {
          summaryOut.current(null); setReloadFailed(false);
          setList(reason === "off" ? { kind: "off" } : reason === "invalid" ? { kind: "old" } : { kind: "request_changed" });
        } else if (listNow.current.kind === "ready") setReloadFailed(true); // keep the rows and the result notice of the write (L4)
        else { summaryOut.current(null); setList({ kind: "error" }); }
        return;
      }
      setReloadFailed(false);
      summaryOut.current(first.summary);
      setSel(s => pruneSelection(s, res.value.rows));
      setList({ kind: "ready", rows: res.value.rows, nextCursor: res.value.nextCursor, moved: first.transferred, summary: first.summary, open: first.open, leavingId: first.teacherId });
    })();
    return () => { active = false; };
  }, [invoke, requestId, reload]);

  const again = () => setReload(v => v + 1);
  const ready = list.kind === "ready" ? list : null;
  const rows = ready ? ready.rows : [];
  const view = useMemo(() => filterRows(rows, filter), [rows, filter]);
  const byId = useMemo(() => itemsById(rows), [rows]);
  const s = useMemo(() => summarize(sel, rows), [sel, rows]);
  const shown = view.slice(0, pages * CONTENT_PAGE);
  const pageCount = Math.max(1, Math.ceil(view.length / CONTENT_PAGE));
  const locked = busy || reloading || reloadFailed;
  const canPick = !readOnly && !locked && !!ready && ready.open;
  const tooMany = s.total > MOVE_MAX;
  const hideTooMany = s.hide.length > MOVE_MAX;

  const loadMore = async () => {
    if (!ready || !ready.nextCursor || loadingMore) return;
    setLoadingMore(true);
    const res = await readMoreDeletionContent(invoke, requestId, ready.rows, ready.nextCursor, ready.rows.length + CONTENT_MAX_ROWS);
    if (!alive.current) return;
    setLoadingMore(false);
    if (!res.ok) { if (res.reason === "stale") { setNotice({ tone: "conflict", text: C.changed }); again(); } else setNotice({ tone: "error", text: C.loadFailed }); return; }
    setList({ ...ready, rows: res.value.rows, nextCursor: res.value.nextCursor });
    setPages(p => p + 1);
  };

  const closeDialog = useCallback(() => { if (!guard.current) setDialog(null); }, []);
  const openTeacher = async () => {
    setDialog("teacher");
    setTo(-1);
    setRoster({ kind: "loading" });
    const r = await invoke({ action: "teacher_roster" });
    if (!alive.current) return;
    const now = listNow.current;
    const parsed = r.code ? null : readRecipients(r.data, leavingName, now.kind === "ready" ? now.leavingId : null);
    setRoster(parsed ? { kind: "ready", list: parsed } : { kind: "error" });
  };

  const afterMove = (res: TransferOutcome, label: string | null, count: number, readingTitle: string) => {
    // The move is done but the learner view was not rebuilt this time: the same note as after hiding (no new copy).
    const late = res.snapshotSynced === false ? ` ${C.snapshotLate}` : "";
    if (res.ok) {
      const text = res.moved === 0 ? (label ? C.nothingNewTeacher(count, label) : C.nothingNew(count))
        : label ? C.doneTeacher(res.moved, res.alreadyThere, label) : C.done(res.moved, res.alreadyThere);
      setNotice({ tone: "ok", text: text + late });
      setSel(new Set());
      again();
      return;
    }
    const before = res.failedBatch > 1 ? `${C.partial(res.failedBatch, res.batches, res.moved)} ` : "";
    if (res.failedBatch > 1) { setSel(new Set()); again(); }
    switch (res.reason) {
      case "busy": case "unavailable": setNotice({ tone: "error", text: before + C.busy + late, retry: true }); return;
      case "network": setNotice({ tone: "error", text: before + C.failed + late, retry: true }); return;
      case "limit": setNotice({ tone: "error", text: before + C.limit + late }); return;
      case "off": setList({ kind: "off" }); summaryOut.current(null); return;
      case "not_transferable": setNotice({ tone: "error", text: before + C.notTransferable(readingTitle) + late }); return;
      case "teacher_not_active": setNotice({ tone: "error", text: before + C.teacherGone(label || "Giảng viên") + late }); return;
      case "stale": case "not_found": case "invalid": setNotice({ tone: "conflict", text: before + C.changed + late }); again(); return;
      default: setNotice({ tone: "error", text: before + C.failed + late });
    }
  };

  const move = async (toTeacher: Recipient | null) => {
    if (guard.current || s.total === 0 || tooMany || reloading || reloadFailed) return;
    guard.current = true; setBusy(true); setNotice(null);
    const readingTitle = s.readingTitles[0] || "";
    setLastMove(toTeacher ? "teacher" : "mcy");
    try {
      const res = await transferDeletionContent(invoke, s.ids, toTeacher ? toTeacher.userId : null);
      if (!alive.current) return;
      setDialog(null);
      afterMove(res, toTeacher ? toTeacher.label : null, s.total, readingTitle);
    } finally { guard.current = false; if (alive.current) setBusy(false); }
  };

  const hide = async () => {
    if (guard.current || s.hide.length === 0 || hideTooMany || reloading || reloadFailed) return;
    guard.current = true; setBusy(true); setNotice(null);
    try {
      const res = await hideItems(invoke, s.hide);
      if (!alive.current) return;
      setDialog(null);
      const late = res.snapshot === false ? ` ${C.snapshotLate}` : "";
      if (res.reason === "") setNotice({ tone: "ok", text: C.hideDone(res.hidden) + late });
      else if (res.reason === "limit") setNotice({ tone: "error", text: (res.hidden > 0 ? `${C.hideStopped(res.hidden, res.total, res.stopTitle)} ` : "") + C.hideLimit + late });
      else setNotice({ tone: res.reason === "stale" || res.reason === "not_found" ? "conflict" : "error", text: C.hideStopped(res.hidden, res.total, res.stopTitle) + late });
      setSel(new Set());
      again();
    } finally { guard.current = false; if (alive.current) setBusy(false); }
  };

  const openPreview = async (row: DeletionContentRow) => {
    const seq = row.shownSeq ?? row.latestSeq;
    const ticket = ++previewReq.current;
    setPreview({ row, state: "loading" });
    const r = await invoke({ action: "read_content", itemId: row.itemId, ...(seq !== null ? { seq } : {}) });
    // The Owner went back to the list or opened another item meanwhile: this answer is not for the screen any more (L1).
    if (!alive.current || ticket !== previewReq.current) return;
    const data = r.data && typeof r.data === "object" ? r.data as Record<string, unknown> : null;
    const v = r.code || !data ? null : data.version as Record<string, unknown> | undefined;
    const payload = v && typeof v === "object" && v.payload && typeof v.payload === "object" ? v.payload as Record<string, unknown> : null;
    // A reading unit is drawn by ReadingUnitPreview, which needs its step and media lists.
    const drawable = !!payload && (row.kind !== "reading_unit" || (Array.isArray(payload.steps) && Array.isArray(payload.media)));
    if (!v || typeof v.title !== "string" || !drawable || v.kind !== row.kind) {
      setPreview({ row, state: "error" }); return;
    }
    setPreview({ row, state: { version: { kind: row.kind, title: v.title, payload: v.payload as Record<string, unknown> }, seq: typeof v.seq === "number" ? v.seq : seq } });
  };

  // ---------- states without a list ----------
  if (list.kind === "loading") return <div className="tdc"><p className="tdl-skeleton" role="status">{C.loading}</p></div>;
  if (list.kind === "off") return <div className="tdc"><p className="eao-note is-off" role="status">{C.off}</p></div>;
  if (list.kind === "old") return <div className="tdc"><p className="eao-note is-off" role="status">{C.oldServer}</p><Note /></div>;
  if (list.kind === "request_changed") return <div className="tdc"><p className="eao-note is-conflict" role="status">{C.requestChanged}</p></div>;
  if (list.kind === "error") return <div className="tdc"><div className="owner-error eao-retry" role="alert"><span>{C.loadFailed}</span>
    <button type="button" onClick={again}>{C.retry}</button></div></div>;

  const sum = list.summary;
  const items = sum.lessons + sum.readingUnits;
  const total = sum.courses + items;
  if (total === 0 && sum.transferred === 0) return <div className="tdc"><p className="eao-note is-info" role="status">{C.empty(teacherName)}</p></div>;

  if (preview) return <div className="tdc"><PreviewView preview={preview} teacherName={teacherName} byId={byId}
    onBack={() => { previewReq.current += 1; setPreview(null); }} onOpen={r => { void openPreview(r); }} onRetry={() => { void openPreview(preview.row); }} /></div>;

  const status = notice && notice.tone !== "error" ? notice : null;
  const alert = notice && notice.tone === "error" ? notice : null;

  return <div className="tdc">
    <div role="status" aria-live="polite">{status && <p className={status.tone === "ok" ? "eao-note is-ok" : "eao-note is-conflict"}>{status.text}</p>}</div>
    {alert && <div className="owner-error eao-retry" role="alert"><span>{alert.text}</span>
      {alert.retry && s.total > 0 && <button type="button" disabled={locked} onClick={() => { setNotice(null); if (lastMove === "teacher") void openTeacher(); else setDialog("mcy"); }}>{C.retryMove}</button>}</div>}

    {reloadFailed && <div className="owner-error eao-retry" role="alert"><span>{C.reloadFailed}</span>
      <button type="button" disabled={reloading} onClick={again}>{C.retry}</button></div>}
    {reloading && <p className="tdl-small" role="status">{C.reloading}</p>}

    <div className="tdl-filters" role="group" aria-label={C.filters}>
      {([["all", C.all(total)], ["visible", C.visible(sum.visible)], ["hidden", C.hidden(sum.hidden)], ["moved", C.moved(sum.transferred)]] as [ContentFilter, string][])
        .map(([f, label]) => <button key={f} type="button" aria-pressed={filter === f} onClick={() => { setFilter(f); setPages(1); }}>{label}</button>)}
    </div>

    {filter === "moved" ? <MovedList moved={list.moved} total={sum.transferred} /> : <>
      <ul className="tdc-tree" aria-label={C.tree(teacherName)}>
        {shown.map(({ row, lessons }, index) => row.kind === "course_group"
          ? <CourseItem key={row.itemId} index={index} row={row} lessons={lessons} filtered={filter !== "all"} sel={sel} canPick={canPick}
            expanded={open[row.itemId] !== false} showAll={!!allLessons[row.itemId]}
            onToggle={() => setSel(x => toggleCourse(x, row))} onPickLesson={id => setSel(x => toggleItem(x, id))}
            onExpand={() => setOpen(o => ({ ...o, [row.itemId]: o[row.itemId] === false }))}
            onShowAll={() => setAllLessons(a => ({ ...a, [row.itemId]: true }))} onPreview={r => { void openPreview(r); }} />
          : <li key={row.itemId} className="tdc-item">
            <ItemRow row={row} level="top" checked={sel.has(row.itemId) ? "true" : "false"} canPick={canPick}
              onPick={() => setSel(x => toggleItem(x, row.itemId))} onPreview={() => { void openPreview(row); }} />
          </li>)}
      </ul>
      <p className="eao-muted tdc-foot">{C.footer(shown.length, view.length)}{pageCount > 1 ? ` · trang ${Math.min(pages, pageCount)}/${pageCount}` : ""}</p>
      {list.nextCursor && <p className="eao-muted">{C.notAll(rows.length)}</p>}
      {(view.length > shown.length || list.nextCursor) && <div className="eao-actions">
        <button type="button" disabled={loadingMore} onClick={() => { if (view.length > shown.length) setPages(p => p + 1); else void loadMore(); }}>
          {C.more(Math.min(CONTENT_PAGE, Math.max(view.length - shown.length, 0)) || CONTENT_PAGE)}</button></div>}
    </>}

    {!readOnly && list.open && <div className="tdc-bar" role="region" aria-label={C.bar}>
      <p role="status" aria-live="polite" className="tdc-picked">{s.total > 0 ? C.picked(s.courses, s.inCourse, s.lessons + s.reading, s.total) : ""}</p>
      {tooMany && <p className="tdl-why" role="alert">{C.tooMany(s.total)}</p>}
      {hideTooMany &&<p className="tdl-why" role="alert">{C.hideTooMany(s.hide.length)}</p>}
      <div className="eao-actions">
        <button type="button" className="ai-primary" aria-disabled={s.total === 0 || tooMany || locked}
          onClick={() => { if (s.total > 0 && !tooMany && !locked) { setNotice(null); setDialog("mcy"); } }}>{C.toMcyButton}</button>
        <button type="button" aria-disabled={s.total === 0 || tooMany || locked || s.reading > 0} aria-describedby={s.reading > 0 ? "tdc-reading" : undefined}
          onClick={() => { if (s.total > 0 && !tooMany && !locked && s.reading === 0) { setNotice(null); void openTeacher(); } }}>{C.toTeacherButton}</button>
        <button type="button" aria-disabled={s.hide.length === 0 || hideTooMany || locked}
          onClick={() => { if (s.hide.length > 0 && !hideTooMany && !locked) { setNotice(null); setDialog("hide"); } }}>{C.hide}</button>
        <button type="button" disabled={s.total === 0 || locked} onClick={() => setSel(new Set())}>{C.clear}</button>
      </div>
      {s.reading > 0 && s.total > 0 && <p id="tdc-reading" className="eao-muted">{C.readingOnlyMcy}</p>}
    </div>}
    <Note />

    {dialog === "mcy" && <AiDialog titleId="tdc-mcy-title" title={C.mcyTitle(s.total)} onCancel={closeDialog} lock={busy} wide>
      <div className="eao-dlg tdl-dlg"><ul className="tdc-dlg-list">
        {s.lines.map((l, i) => <li key={i}>{l.kind === "course_group" ? C.mcyCourse(l.title, l.lessons.length, l.lessons.join(", "))
          : C.mcyItem(l.kind === "reading_unit" ? C.kindReading : C.kindLesson, l.title)}</li>)}
        <li>{C.mcyName2(teacherName)}</li><li>{C.mcyKeep}</li><li>{C.mcyLater}</li>
      </ul>
      <p className="eao-muted">{C.agreement} <Flag /></p>
      <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={closeDialog}>{C.cancel}</button>
        <button type="button" className="ai-primary" disabled={busy} onClick={() => { void move(null); }}>{C.mcyGo(s.total)}</button></div></div>
    </AiDialog>}

    {dialog === "teacher" && <AiDialog titleId="tdc-teacher-title" title={C.teacherTitle(s.total)} onCancel={closeDialog} lock={busy} wide>
      <div className="eao-dlg tdl-dlg">
        {roster.kind === "loading" && <p className="tdl-skeleton" role="status">{C.loading}</p>}
        {roster.kind === "error" && <p className="owner-error" role="alert">{C.teacherFailed}</p>}
        {roster.kind === "ready" && (roster.list.length === 0 ? <p className="eao-note is-off">{C.teacherNone}</p>
          : <div role="radiogroup" aria-label={C.teacherGroup} className="tdc-radios"><p className="tdc-legend">{C.teacherGroup}</p>
            {roster.list.map((t, i) => <label key={i} className="tdl-radio" aria-disabled={!t.active}>
              <input type="radio" name="tdc-to" value={String(i)} checked={to === i} disabled={!t.active || busy} onChange={() => setTo(i)} />
              {t.active ? C.teacherActive(t.label, t.lessons) : C.teacherStopped(t.label)}</label>)}
          </div>)}
        <p className="eao-muted">{C.teacherNote}</p>
        <p className="eao-muted">{C.agreement} <Flag /></p>
        {(() => {
          const t = roster.kind === "ready" && to >= 0 ? roster.list[to] : undefined;
          const pick = t && t.active ? t : null;
          return <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={closeDialog}>{C.cancel}</button>
            <button type="button" className="ai-primary" aria-disabled={!pick || busy} onClick={() => { if (pick && !busy) void move(pick); }}>
              {pick ? C.teacherGo(pick.label) : C.teacherPick}</button></div>;
        })()}
      </div>
    </AiDialog>}

    {dialog === "hide" && <AiDialog titleId="tdc-hide-title" title={C.hideTitle(s.hide.length)} onCancel={closeDialog} lock={busy}>
      <div className="eao-dlg tdl-dlg"><ul className="tdc-dlg-list">{s.hide.map(h => <li key={h.itemId}>{h.title}</li>)}</ul>
        <p>{C.hideBody}</p>
        {s.alreadyHidden > 0 && <p className="eao-muted">{C.hideAlready(s.alreadyHidden)}</p>}
        <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={closeDialog}>{C.cancel}</button>
          <button type="button" className="ai-danger" disabled={busy} onClick={() => { void hide(); }}>{C.hideGo(s.hide.length)}</button></div></div>
    </AiDialog>}
  </div>;
}

function Flag() {
  return <span className="tdl-flag" role="img" aria-label={C.flag} title={C.flag}>⚑</span>;
}
function Note() {
  return <p className="eao-muted tdc-note">{C.note} <Flag /></p>;
}

function versionLine(row: DeletionContentRow): string {
  const seq = row.latestSeq;
  if (seq === null) return "";
  if (row.latestStatus === "draft") return `${C.version(seq)} · ${C.draft}`;
  if (row.latestDecision === "pending") return row.shownSeq !== null && row.shownSeq !== seq ? C.pendingOver(seq, row.shownSeq) : C.pendingOnly(seq);
  if (row.latestDecision === "changes_requested") return `${C.version(seq)} · ${C.changes}`;
  if (row.latestDecision === "approved") return `${C.version(seq)} · ${C.approved}`;
  return C.version(seq);
}
const kindText = (row: DeletionContentRow, level: "top" | "lesson") => row.kind === "course_group" ? C.kindCourse
  : row.kind === "reading_unit" ? C.kindReading : level === "top" ? C.kindLoose : C.kindLesson;

function Chips({ row }: { row: DeletionContentRow }) {
  return <span className="tdc-chips">
    {row.visible ? <span className="tdc-chip is-shown">{C.chipShown}</span> : <span className="tdc-chip is-hidden">{C.chipHidden}</span>}
    {row.latestDecision === "pending" && <span className="tdc-chip is-pending">{C.chipPending}</span>}
    {row.kind === "reading_unit" && <span className="tdc-chip">{C.chipMcyOnly}</span>}
  </span>;
}

function CheckBox({ label, checked, canPick, onPick }: { label: string; checked: "true" | "false" | "mixed"; canPick: boolean; onPick: () => void }) {
  return <button type="button" role="checkbox" className="tdc-box" aria-checked={checked} aria-label={label} aria-disabled={!canPick}
    onClick={() => { if (canPick) onPick(); }}><span aria-hidden="true">{checked === "true" ? "✓" : checked === "mixed" ? "–" : ""}</span></button>;
}

function ItemRow({ row, level, checked, canPick, onPick, onPreview, extra }: {
  row: DeletionContentRow; level: "top" | "lesson"; checked: "true" | "false" | "mixed"; canPick: boolean; onPick: () => void; onPreview: () => void; extra?: ReactNode;
}) {
  const label = row.kind === "reading_unit" ? C.pickReading(row.title) : C.pickLesson(row.title);
  const sub = (row.kind === "video_lesson" && level === "top" ? [C.loose, versionLine(row)] : [versionLine(row)]).filter(Boolean).join(" · ");
  return <div className="tdc-row">
    <CheckBox label={label} checked={checked} canPick={canPick} onPick={onPick} />
    {extra}
    <div className="tdc-main"><strong>{kindText(row, level)} · {row.title}</strong><span className="tdl-small">{sub}</span></div>
    <Chips row={row} />
    <button type="button" className="tdc-preview" onClick={onPreview} aria-label={`${C.preview} ${row.title}`}>{C.preview}</button>
  </div>;
}

function CourseItem({ index, row, lessons, filtered, sel, canPick, expanded, showAll, onToggle, onPickLesson, onExpand, onShowAll, onPreview }: {
  index: number; row: DeletionContentRow; lessons: DeletionContentRow[]; filtered: boolean; sel: ReadonlySet<string>; canPick: boolean; expanded: boolean; showAll: boolean;
  onToggle: () => void; onPickLesson: (id: string) => void; onExpand: () => void; onShowAll: () => void; onPreview: (r: DeletionContentRow) => void;
}) {
  const own = row.lessons ? row.lessons.length : 0;
  const count = own + (row.otherLessons || 0);
  const list = showAll || filtered ? lessons : lessons.slice(0, COURSE_PREVIEW_LESSONS);
  const rest = lessons.length - list.length;
  // Position on the page, never the item id: no id reaches the DOM (R3 review L7).
  const groupId = `tdc-g-${index}`;
  return <li className="tdc-item">
    <div className="tdc-row">
      <CheckBox label={C.pickCourse(row.title, own)} checked={courseCheck(sel, row)} canPick={canPick} onPick={onToggle} />
      <button type="button" className="tdc-expand" aria-expanded={expanded} aria-controls={groupId} aria-label={expanded ? C.collapse : C.expand} onClick={onExpand}>
        <span aria-hidden="true">{expanded ? "▾" : "▸"}</span></button>
      <div className="tdc-main"><strong>{C.kindCourse} · {row.title}</strong><span className="tdl-small">{[C.lessonsCount(count), versionLine(row)].filter(Boolean).join(" · ")}</span></div>
      <Chips row={row} />
      <button type="button" className="tdc-preview" onClick={() => onPreview(row)} aria-label={`${C.preview} ${row.title}`}>{C.preview}</button>
    </div>
    {expanded && <ul id={groupId} className="tdc-group">
      {list.map(l => <li key={l.itemId} className="tdc-item">
        <ItemRow row={l} level="lesson" checked={sel.has(l.itemId) ? "true" : "false"} canPick={canPick} onPick={() => onPickLesson(l.itemId)} onPreview={() => onPreview(l)} />
      </li>)}
      {rest > 0 && <li className="tdc-rest"><span>{C.moreInCourse(rest)}</span><button type="button" onClick={onShowAll}>{C.showMore}</button></li>}
      {(row.otherLessons || 0) > 0 && <li className="tdc-rest"><span className="tdl-small">{C.otherLessons(row.otherLessons || 0)}</span></li>}
    </ul>}
  </li>;
}

function MovedList({ moved, total }: { moved: DeletionContentMoved[]; total: number }) {
  const list = moved.slice(0, MOVED_SHOWN);
  const rest = Math.max(0, total - list.length);
  if (list.length === 0) return <p className="eao-muted">{C.moved(0)}</p>;
  return <ul className="tdc-tree tdc-moved">
    {list.map(m => <li key={m.itemId} className="tdc-item"><div className="tdc-row">
      <button type="button" role="checkbox" className="tdc-box" aria-checked="false" aria-disabled="true"
        aria-label={`${m.kind === "course_group" ? C.kindCourse : m.kind === "reading_unit" ? C.kindReading : C.kindLesson} ${m.title} đã chuyển, không chọn được`} />
      <div className="tdc-main"><strong>{m.kind === "course_group" ? C.kindCourse : m.kind === "reading_unit" ? C.kindReading : C.kindLesson} · {m.title}</strong>
        <span className="tdl-small">{C.movedLine(m.to === "mcy" ? C.toMcy : C.toTeacher, vnDay(m.at))}{m.to === "mcy" ? C.movedName : ""}</span></div>
      <span className="tdc-chips"><span className="tdc-chip is-moved">{C.chipMoved}</span></span>
    </div></li>)}
    {rest > 0 && <li className="tdc-rest">{C.movedMore(rest)}</li>}
  </ul>;
}

function PreviewView({ preview, teacherName, byId, onBack, onOpen, onRetry }: {
  preview: NonNullable<Preview>; teacherName: string; byId: Map<string, DeletionContentRow>;
  onBack: () => void; onOpen: (r: DeletionContentRow) => void; onRetry: () => void;
}) {
  const [play, setPlay] = useState(false);
  const { row, state } = preview;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [row.itemId]);
  useEffect(() => { setPlay(false); }, [row.itemId]);
  const ready = typeof state === "object" ? state : null;
  const id = ready ? String(ready.version.payload.youtubeId ?? "") : "";
  const video = ready && ready.version.kind === "video_lesson" ? (ID11.test(id)
    ? (play ? <iframe className="tdc-video" title={C.videoTitle(ready.version.title)} src={`https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0&autoplay=1`}
      allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
      : <button type="button" className="tdc-cover" aria-label={C.videoCover} onClick={() => setPlay(true)}><span>{C.videoTap}</span></button>)
    : <p className="tdl-small">{C.videoCover}</p>) : undefined;
  return <section className="tdc-preview-view" aria-labelledby="tdc-preview-title">
    <div className="eao-actions"><button type="button" onClick={onBack}>← {C.back}</button></div>
    <h4 id="tdc-preview-title" ref={heading} tabIndex={-1}>{C.previewTitle(row.title)}</h4>
    {state === "loading" && <p className="tdl-skeleton" role="status">{C.previewLoading}</p>}
    {state === "error" && <div className="owner-error eao-retry" role="alert"><span>{C.previewFailed}</span><button type="button" onClick={onRetry}>{C.retry}</button></div>}
    {ready && <>
      <span className="tdc-chips"><span className={row.visible ? "tdc-chip is-shown" : "tdc-chip is-hidden"}>{ready.seq === null ? (row.visible ? C.chipShown : C.chipHidden) : row.visible ? C.previewShown(ready.seq) : C.previewHidden(ready.seq)}</span></span>
      <div className="owner-hub-learner" aria-label={C.learnerSees}><h4>{C.learnerSees}</h4>
        <LearnerPreviewCard version={ready.version} byline={teacherName} video={video}
          lesson={lessonId => {
            const l = byId.get(lessonId);
            return l ? <span className="tdc-lesson">{l.title} <button type="button" className="tdc-preview" aria-label={`${C.preview} ${l.title}`} onClick={() => onOpen(l)}>{C.preview}</button></span>
              : <span className="tdl-small">{C.otherLesson}</span>;
          }} />
      </div>
      <div className="tdc-after"><p className="eao-muted">{C.afterMove}</p><p className="tdc-mcy">{C.mcyName}</p></div>
    </>}
  </section>;
}
