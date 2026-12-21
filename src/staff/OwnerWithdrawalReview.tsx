import { useEffect, useRef, useState, type ReactNode } from "react";
import { newId } from "../compat";
import { decideWithdrawalItem, readLessonPreview, type LessonPreview } from "./ownerWithdrawalApi";
import {
  applyDecision, canRemove, caseCounts, changeTo, dayText, finishedNotice, OWX, REASON_MAX, reasonLength, reasonValid, sortItems,
  type WithdrawalCase, type WithdrawalDecision, type WithdrawalItem,
} from "./ownerWithdrawalModel";
import { LearnerPreviewCard } from "./LearnerPreviewCard";
import { CONTENT_COPY } from "./teacherDeletionStaff";

// TM9 (Owner approved 21/12/2026): one teacher's lessons after part A was withdrawn. The Owner decides each lesson alone (Q9: no
// decision for several at once), writes a reason (1-500 characters) and confirms in a box; a lesson is taken away from learners only
// by "Gỡ khỏi học viên". Nothing is decided by the app (Q3). Every write carries a request id kept for "Thử lại", so a resend never
// records twice; a 409 means the lesson changed meanwhile and the page must be read again.

const FOCUSABLE = "button:not([disabled]), textarea:not([disabled]), a[href], [tabindex=\"0\"]";
const ID11 = /^[A-Za-z0-9_-]{11}$/;

/** Same modal as the agreement card (no native dialog, no inert: iOS 15.0-15.3); TM9 puts focus on the title. */
function Dialog({ titleId, title, onCancel, locked, children }: { titleId: string; title: string; onCancel: () => void; locked: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const cancel = useRef(onCancel); cancel.current = onCancel;
  const lock = useRef(locked); lock.current = locked;
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    heading.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      const root = box.current;
      if (!root) return;
      if (event.key === "Escape") { event.preventDefault(); if (!lock.current) cancel.current(); return; }
      if (event.key !== "Tab") return;
      const items = Array.prototype.slice.call(root.querySelectorAll<HTMLElement>(FOCUSABLE)) as HTMLElement[];
      if (!items.length) { event.preventDefault(); root.focus(); return; }
      const first = items[0]; const last = items[items.length - 1]; const now = document.activeElement;
      const inside = now instanceof Node && root.contains(now) && items.indexOf(now as HTMLElement) >= 0;
      if (!inside) { event.preventDefault(); (event.shiftKey ? last : first).focus(); }
      else if (event.shiftKey && now === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && now === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); if (opener && document.contains(opener)) opener.focus(); };
  }, []);
  return <div className="tma-back"><div ref={box} tabIndex={-1} className="tma-dlg owx-dlg" role="dialog" aria-modal="true" aria-labelledby={titleId}>
    <h2 id={titleId} ref={heading} tabIndex={-1}>{title}</h2>{children}
  </div></div>;
}

type Draft = { itemId: string; decision: WithdrawalDecision; text: string; missing: boolean; confirm: boolean; requestId: string | null; sending: boolean; problem: "" | "failed" | "offline" };

const kindLabel = (item: WithdrawalItem) => (item.kind === "live_class" ? OWX.kindLiveClass : item.kind === "proposal" ? OWX.kindProposal : "");

export default function OwnerWithdrawalReview({ userId, loading, failed, item: current, teacherName, onBack, onReload, onDecided }: {
  userId: string; loading: boolean; failed: boolean; item: WithdrawalCase | null; teacherName: string;
  onBack: () => void; onReload: () => void; onDecided: (next: WithdrawalCase) => void;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [changed, setChanged] = useState(false);
  const [offline, setOffline] = useState(false);
  const [preview, setPreview] = useState<{ itemId: string; state: "loading" | "error" | LessonPreview } | null>(null);
  const [play, setPlay] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const caseRef = useRef(current); caseRef.current = current;
  useEffect(() => { title.current?.focus(); }, []);
  // A fresh read after "Tải lại trang" ends state G.
  useEffect(() => { if (!loading) setChanged(false); }, [loading]);

  const back = <button type="button" className="tma-btn is-sm" onClick={onBack}>← {OWX.back}</button>;
  const header = (extra?: ReactNode) => <div className="owx-review-head">
    {back}
    <span className="owner-kicker">{OWX.reviewKicker}</span>
    <h3 ref={title} tabIndex={-1}>{teacherName}</h3>
    {extra}
  </div>;

  if (loading && !current) return <section className="owner-panel owx-review" aria-busy="true">
    {header()}
    <div className="owx-skel" aria-hidden="true"><i /><i /><i /></div>
    <p role="status">{OWX.loadingItems}</p>
  </section>;
  if (failed && !current) return <section className="owner-panel owx-review">
    {header()}
    <div className="owner-error owx-retry" role="alert"><span>{OWX.queueFailed}</span><button type="button" className="tma-btn is-sm" onClick={onReload}>{OWX.retry}</button></div>
  </section>;
  if (!current || current.items.length === 0) return <section className="owner-panel owx-review">
    {header()}
    <div className="owx-state"><b>{OWX.nothingTitle}</b><p>{OWX.nothingText}</p>{back}</div>
  </section>;

  const c = current;
  const n = caseCounts(c);
  const done = finishedNotice(c);
  const reagreed = c.reagreed_at !== null;
  const items = sortItems(c.items);

  const startForm = (item: WithdrawalItem, decision: WithdrawalDecision) => {
    setDraft(d => (d && d.itemId === item.item_id && d.decision === decision ? null
      : { itemId: item.item_id, decision, text: "", missing: false, confirm: false, requestId: null, sending: false, problem: "" }));
  };
  const next = () => {
    if (!draft) return;
    if (!reasonValid(draft.text)) { setDraft({ ...draft, missing: true }); field.current?.focus(); return; }
    setDraft({ ...draft, missing: false, confirm: true });
  };
  const send = async () => {
    const d = draft;
    const live = caseRef.current;
    if (!d || !live || d.sending) return;
    const item = live.items.filter(i => i.item_id === d.itemId)[0];
    if (!item) return;
    const requestId = d.requestId ?? newId();
    setDraft({ ...d, requestId, sending: true, problem: "" });
    const outcome = await decideWithdrawalItem(userId, { caseId: live.case_id, itemId: d.itemId, decision: d.decision, reason: d.text, expectedState: item.state, requestId });
    if (outcome.kind === "ok") {
      setOffline(false); setDraft(null);
      onDecided(applyDecision(live, outcome.item));
      return;
    }
    if (outcome.kind === "changed") { setDraft(null); setChanged(true); return; }
    if (outcome.network) setOffline(true);
    // The reason, the decision and the request id stay; "Thử lại" sends the same request again.
    setDraft(x => (x ? { ...x, sending: false, confirm: false, problem: outcome.network ? "offline" : "failed" } : x));
  };
  const openPreview = async (item: WithdrawalItem) => {
    if (preview && preview.itemId === item.item_id) { setPreview(null); return; }
    setPlay(false);
    setPreview({ itemId: item.item_id, state: "loading" });
    const value = await readLessonPreview(userId, item.item_id);
    setPreview(p => (p && p.itemId === item.item_id ? { itemId: item.item_id, state: value ?? "error" } : p));
  };

  // State F: the decision buttons stay visible but cannot be used until the network is back ("Thử lại").
  const decideProps = (onClick: () => void) => (offline ? { "aria-disabled": true as const, onClick: () => undefined } : { onClick });

  const card = (item: WithdrawalItem) => {
    const titleId = `owx-item-${item.item_id}`;
    const open = draft && draft.itemId === item.item_id ? draft : null;
    const target = changeTo(item);
    const decided = item.state !== "waiting";
    const kind = kindLabel(item);
    const p = preview && preview.itemId === item.item_id ? preview.state : null;
    const ready = p && typeof p === "object" ? p : null;
    const youtube = ready ? String(ready.payload.youtubeId ?? "") : "";
    return <li key={item.item_id} className={decided ? "owx-item is-decided" : "owx-item"} role="group" aria-labelledby={titleId}>
      <div className="owx-item-head">
        <div><b id={titleId}>{item.title}</b>{kind && <small>{kind}</small>}</div>
        {item.state === "waiting" ? <span className="owx-chip is-wait">{OWX.chipWaiting}</span>
          : item.state === "kept" ? <span className="owx-chip is-keep">{OWX.chipKept(dayText(item.decided_at))}</span>
          : <span className="owx-chip is-off">{OWX.chipRemoved(dayText(item.decided_at))}</span>}
      </div>
      <dl className="owx-kv">
        {item.state === "removed" && <><dt>{OWX.shownAt}</dt><dd>{OWX.removedWhere}</dd></>}
        {item.kind === "lesson" && item.state !== "removed" && <><dt>{OWX.used}</dt><dd><span className="owx-chip">{OWX.usedUnknown}</span></dd></>}
        {decided && item.reason && <><dt>{OWX.ownerReason}</dt><dd>{item.reason}</dd></>}
      </dl>
      <div className="owx-acts">
        {item.kind === "lesson" && <button type="button" className="tma-btn is-sm" aria-expanded={!!p} onClick={() => { void openPreview(item); }}>{OWX.preview}</button>}
        {item.state === "waiting" && !reagreed && <>
          {canRemove(item) && <button type="button" className="tma-btn is-sm is-danger" aria-expanded={!!open && open.decision === "remove"} {...decideProps(() => startForm(item, "remove"))}>{OWX.remove}</button>}
          <button type="button" className="tma-btn is-sm" aria-expanded={!!open && open.decision === "keep"} {...decideProps(() => startForm(item, "keep"))}>{OWX.keep}</button>
        </>}
        {decided && target && <button type="button" className="tma-btn is-sm" aria-expanded={!!open} {...decideProps(() => startForm(item, target))}>{OWX.change}</button>}
      </div>
      {p === "loading" && <p role="status">{CONTENT_COPY.previewLoading}</p>}
      {p === "error" && <div className="owner-error owx-retry" role="alert"><span>{CONTENT_COPY.previewFailed}</span>
        <button type="button" className="tma-btn is-sm" onClick={() => { setPreview(null); void openPreview(item); }}>{CONTENT_COPY.retry}</button></div>}
      {ready && <div className="owner-hub-learner owx-preview" aria-label={CONTENT_COPY.learnerSees}><h4>{CONTENT_COPY.learnerSees}</h4>
        <LearnerPreviewCard version={ready} byline={teacherName} lesson={() => null}
          video={ready.kind === "video_lesson" ? (ID11.test(youtube)
            ? (play ? <iframe className="tdc-video" title={CONTENT_COPY.videoTitle(ready.title)} src={`https://www.youtube-nocookie.com/embed/${youtube}?playsinline=1&rel=0&autoplay=1`}
              allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
              : <button type="button" className="tdc-cover" aria-label={CONTENT_COPY.videoCover} onClick={() => setPlay(true)}><span>{CONTENT_COPY.videoTap}</span></button>)
            : <p className="tdl-small">{CONTENT_COPY.videoCover}</p>) : undefined} />
      </div>}
      {open && <div className="owx-form">
        <label htmlFor={`owx-reason-${item.item_id}`}>{open.decision === "remove" ? OWX.reasonRemove : OWX.reasonKeep}</label>
        <p className="owx-hint" id={`owx-hint-${item.item_id}`}>{OWX.reasonHint}</p>
        <textarea id={`owx-reason-${item.item_id}`} ref={field} className={open.missing ? "owx-ta is-err" : "owx-ta"} value={open.text} maxLength={REASON_MAX * 2}
          aria-describedby={open.missing ? `owx-hint-${item.item_id} owx-err-${item.item_id}` : `owx-hint-${item.item_id}`}
          aria-invalid={open.missing} aria-required="true" disabled={open.sending} readOnly={!!open.problem}
          onChange={event => { const text = event.target.value; setDraft(d => (d ? { ...d, text, missing: false, requestId: null } : d)); }} />
        {open.missing && <p className="owx-err" id={`owx-err-${item.item_id}`} role="alert">{OWX.reasonMissing}</p>}
        <span className="owx-count" aria-live="polite">{OWX.counter(reasonLength(open.text))}</span>
        {open.problem === "failed" && <div className="owner-error owx-retry" role="alert"><span>{OWX.saveFailed}</span>
          <button type="button" className="tma-btn is-sm" onClick={() => { void send(); }}>{OWX.retry}</button></div>}
        <div className="owx-acts">
          {!open.problem && <button type="button" className="tma-btn is-sm is-pri" {...decideProps(next)}>{OWX.next}</button>}
          <button type="button" className="tma-btn is-sm" disabled={open.sending} onClick={() => setDraft(null)}>{OWX.cancel}</button>
        </div>
      </div>}
    </li>;
  };

  const confirmItem = draft && draft.confirm ? c.items.filter(i => i.item_id === draft.itemId)[0] : null;
  return <section className="owner-panel owx-review">
    {header(<div className="owx-badges">
      <b className="owx-badge is-out">{OWX.withdrawnBadge(dayText(c.withdrawn_at))}</b>
      {c.status === "pending" ? <b className="owx-badge is-q">{OWX.progressBadge(n.decided, n.total)}</b> : <b className="owx-badge is-dn">{OWX.statusHandled}</b>}
    </div>)}
    <p className="owx-note-line" role="note">{OWX.note}</p>
    {offline && <div className="owner-error owx-retry" role="alert"><span>{OWX.offline}</span>
      <button type="button" className="tma-btn is-sm" onClick={() => {
        if (draft && draft.problem === "offline") { void send(); return; }
        setOffline(false); onReload();
      }}>{OWX.retry}</button></div>}
    {changed && <div className="owner-error owx-retry" role="alert"><span>{OWX.changed}</span>
      <button type="button" className="tma-btn is-sm" onClick={onReload}>{OWX.reloadPage}</button></div>}
    {done && <div className="owx-state" role="status"><b>{done.title}</b><p>{done.text}</p>{back}</div>}
    <ul className="owx-items">{items.map(card)}</ul>
    {draft && confirmItem && <Dialog titleId="owx-confirm-title" title={draft.decision === "remove" ? OWX.removeTitle : OWX.keepTitle}
      locked={draft.sending} onCancel={() => setDraft(d => (d ? { ...d, confirm: false } : d))}>
      <p>{draft.decision === "remove" ? OWX.removeText(confirmItem.title) : OWX.keepText(confirmItem.title)}</p>
      {draft.decision === "keep" && <p><span className="owx-flag">{OWX.legalFlag}</span></p>}
      <div className="owx-reason-box"><b>{OWX.yourReason}</b><p>{draft.text.trim()}</p></div>
      <div className="tma-actions owx-acts">
        <button type="button" className="tma-btn" disabled={draft.sending} onClick={() => setDraft(d => (d ? { ...d, confirm: false } : d))}>{OWX.goBack}</button>
        <button type="button" className={draft.decision === "remove" ? "tma-btn is-danger" : "tma-btn is-pri"} disabled={draft.sending} onClick={() => { void send(); }}>
          {draft.decision === "remove" ? OWX.remove : OWX.keep}</button>
      </div>
    </Dialog>}
  </section>;
}
