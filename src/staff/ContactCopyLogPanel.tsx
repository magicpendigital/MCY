import { useEffect, useRef, useState } from "react";
import { useControlPlane } from "./useControlPlane";
import { readContactLogPage, type ContactLogCursor, type ContactLogItem, type ContactLogPage } from "../../supabase/functions/_shared/ownerContactCopyLogContract";
import { vnDayTime, vnFull } from "./earlyAccessOwner";
import {
  activeFilterCount, contactLogBody, contactLogErrorView, copierView, DEFAULT_LOG_FILTERS, learnerView, LOG_COLUMNS, LOG_COPY, meterView,
  mergeLogItems, OWNER_FILTERS, RANGE_FILTERS, SOURCE_FILTERS, SOURCE_LABEL, targetView, totalsLabel, type LogFilters,
} from "./contactCopyLogView";
import "./owner-feedback.css";
import "./owner-contact-log.css";

// Board E0f (Owner 10/12): the Owner's "Chép email" log. owner-control-plane owner_contact_copy_log re-checks the Owner; the
// answer holds no email, no feedback text and no full account id. Reading the log is not logged. Names are plain text only.

type ListState =
  | { kind: "loading" } | { kind: "forbidden" } | { kind: "error"; message: string }
  | { kind: "ready"; items: ContactLogItem[]; next: ContactLogCursor | null; page: ContactLogPage };

const online = () => typeof navigator === "undefined" || navigator.onLine !== false;

type Props = { userId: string; onOpenProgram?: (programId: string) => void; onOpenFeedback?: (feedbackId: string) => void };

export default function ContactCopyLogPanel({ userId, onOpenProgram, onOpenFeedback }: Props) {
  const { invoke } = useControlPlane(userId);
  const [filters, setFilters] = useState<LogFilters>(DEFAULT_LOG_FILTERS);
  const [list, setList] = useState<ListState>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Whether another Owner has copied: kept across reloads so the "Người chép" group does not flicker while loading.
  const [others, setOthers] = useState(false);
  // A filter change, a reload or a retry starts a new generation; a late answer for an older one is dropped.
  const generation = useRef(0);
  // "Xem thêm" runs once at a time: a double click before React re-renders must not send the same cursor twice.
  const moreRef = useRef(false);

  useEffect(() => {
    let active = true;
    const gen = ++generation.current;
    setList({ kind: "loading" });
    moreRef.current = false; setLoadingMore(false); setMoreError("");
    void (async () => {
      const res = await invoke(contactLogBody(filters) as unknown as Record<string, unknown>);
      if (!active || gen !== generation.current || res.code === "stale") return;
      if (res.code) {
        const view = contactLogErrorView(res.code, online());
        setList(view.forbidden ? { kind: "forbidden" } : { kind: "error", message: view.message });
        return;
      }
      const page = readContactLogPage(res.data);
      if (!page) { setList({ kind: "error", message: LOG_COPY.loadFailed }); return; }
      setOthers(page.other_copiers);
      setList({ kind: "ready", items: page.items, next: page.next, page });
    })();
    return () => { active = false; };
  }, [invoke, filters, reload]);

  const loadMore = async () => {
    if (list.kind !== "ready" || !list.next || loadingMore || moreRef.current) return;
    const gen = generation.current;
    moreRef.current = true; setLoadingMore(true); setMoreError("");
    const res = await invoke(contactLogBody(filters, list.next) as unknown as Record<string, unknown>);
    if (gen !== generation.current) return;
    moreRef.current = false; setLoadingMore(false);
    if (res.code === "stale") return;
    if (res.code) {
      const view = contactLogErrorView(res.code, online());
      if (view.forbidden) { setList({ kind: "forbidden" }); return; }
      // The loaded rows stay; the error sits right under the table.
      setMoreError(view.message);
      return;
    }
    const page = readContactLogPage(res.data);
    if (!page) { setMoreError(LOG_COPY.loadFailed); return; }
    setOthers(page.other_copiers);
    setList(s => s.kind !== "ready" ? s : { kind: "ready", items: mergeLogItems(s.items, page.items), next: page.next, page });
  };

  const setFilter = (next: Partial<LogFilters>) => setFilters(f => ({ ...f, ...next }));
  const clearFilters = () => setFilters(DEFAULT_LOG_FILTERS);
  const loading = list.kind === "loading";
  const ready = list.kind === "ready" ? list : null;
  const count = activeFilterCount(filters);
  const meter = ready ? meterView(ready.page.mine_24h, ready.page.per_day) : null;
  const showOwners = others || filters.mine;

  const groups = <>
    <div className="fbo-chips" role="group" aria-label="Nguồn"><span className="fbo-label ccl-label">Nguồn</span>
      {SOURCE_FILTERS.map(s => <button key={s.label} type="button" disabled={loading} aria-pressed={filters.source === s.id} onClick={() => setFilter({ source: s.id })}>{s.label}</button>)}</div>
    <div className="fbo-chips" role="group" aria-label="Thời gian"><span className="fbo-label ccl-label">Thời gian</span>
      {RANGE_FILTERS.map(r => <button key={r.id} type="button" disabled={loading} aria-pressed={filters.range === r.id} onClick={() => setFilter({ range: r.id })}>{r.label}</button>)}</div>
    {showOwners && <div className="fbo-chips" role="group" aria-label="Người chép"><span className="fbo-label ccl-label">Người chép</span>
      {OWNER_FILTERS.map(o => <button key={o.label} type="button" disabled={loading} aria-pressed={filters.mine === o.id} onClick={() => setFilter({ mine: o.id })}>{o.label}</button>)}</div>}
  </>;

  return <section className="owner-panel fbo ccl" aria-label={LOG_COPY.tab}>
    <div className="owner-panel-heading"><div><h2>{LOG_COPY.title}</h2><p>{LOG_COPY.intro}</p></div>
      <div className="fbo-actions"><button type="button" disabled={loading || loadingMore} onClick={() => setReload(v => v + 1)}>{LOG_COPY.reload}</button></div></div>

    {list.kind === "forbidden" ? <p className="owner-error" role="alert">{LOG_COPY.forbidden}</p> : <>
      {meter && <div className="ccl-meter">
        <p className="ccl-meter-label">{meter.label}</p>
        <div className="ccl-bar" role="progressbar" aria-label={meter.aria} aria-valuemin={0} aria-valuemax={meter.cap} aria-valuenow={meter.used}>
          <span style={{ width: `${meter.percent}%` }} /></div>
        <p className="fbo-muted">{LOG_COPY.meterHint}</p>
        {meter.capped && <p className="fbo-note is-conflict" role="status">{meter.capNotice}</p>}
      </div>}
      {ready && <p className="ccl-totals">
        <span>{totalsLabel(filters.range)} <strong>{ready.page.totals.program_member + ready.page.totals.feedback}</strong></span>
        <span aria-hidden="true"> · </span><span>{SOURCE_LABEL.program_member} <strong>{ready.page.totals.program_member}</strong></span>
        <span aria-hidden="true"> · </span><span>{SOURCE_LABEL.feedback} <strong>{ready.page.totals.feedback}</strong></span></p>}

      <div className="ccl-filters">
        <button type="button" className="ccl-filter-toggle" aria-expanded={filtersOpen} aria-controls="ccl-filter-panel" onClick={() => setFiltersOpen(v => !v)}>
          Lọc ({count})</button>
        <div id="ccl-filter-panel" className={`fbo-filters ccl-filter-panel${filtersOpen ? " is-open" : ""}`}>
          {groups}
          <div className="fbo-actions ccl-filter-actions">
            <button type="button" disabled={loading || count === 0} onClick={clearFilters}>{LOG_COPY.clearFilters}</button>
            <button type="button" onClick={() => setFiltersOpen(false)}>{LOG_COPY.close}</button></div>
        </div>
      </div>

      {loading && <div className="ccl-skeleton" role="status" aria-label="Đang tải…">{[0, 1, 2, 3].map(i => <span key={i} />)}</div>}
      {list.kind === "error" && <div className="owner-error fbo-retry" role="alert"><span>{list.message}</span>
        <button type="button" onClick={() => setReload(v => v + 1)}>{LOG_COPY.retry}</button></div>}

      {ready && (ready.items.length === 0
        ? (count === 0
          ? <div className="ccl-empty"><p className="fbo-empty">{LOG_COPY.empty}</p><p className="fbo-muted">{LOG_COPY.emptyHint}</p></div>
          : <div className="fbo-empty-filter"><p>{LOG_COPY.emptyFilter}</p><button type="button" onClick={clearFilters}>{LOG_COPY.clearFilters}</button></div>)
        : <>
          <p className="fbo-muted">{LOG_COPY.newestFirst}</p>
          <table className="ccl-table">
            <thead><tr>{LOG_COLUMNS.map(c => <th key={c} scope="col">{c}</th>)}</tr></thead>
            <tbody>{ready.items.map(item => {
              const copier = copierView(item), target = targetView(item), learner = learnerView(item);
              return <tr key={item.id}>
                <td data-label={LOG_COLUMNS[0]}><time dateTime={item.created_at} title={vnFull(item.created_at)}>{vnDayTime(item.created_at)}</time></td>
                <td data-label={LOG_COLUMNS[1]}><span>{copier.label}</span>{copier.code && <small>{copier.code}</small>}</td>
                <td data-label={LOG_COLUMNS[2]}><span className={`fbo-pill ccl-source is-${item.source === "feedback" ? "info" : "ok"}`}>{SOURCE_LABEL[item.source]}</span></td>
                <td data-label={LOG_COLUMNS[3]}><span className="ccl-target">{target.title}</span>{target.sub && <small>{target.sub}</small>}</td>
                <td data-label={LOG_COLUMNS[4]}>{learner.deleted
                  ? <span className="fbo-pill ccl-deleted">{LOG_COPY.accountDeleted}</span>
                  : <>{learner.name ? <><span className="ccl-name">{learner.name}</span><small>{learner.code}</small></> : <span>{learner.code}</span>}
                    {learner.note && <small>{learner.note}</small>}</>}</td>
                <td data-label={LOG_COLUMNS[5]}>{target.open === "program" && item.program_id
                  ? <button type="button" onClick={() => onOpenProgram?.(item.program_id as string)}>{LOG_COPY.openProgram}</button>
                  : target.open === "feedback" && item.feedback_id
                    ? <button type="button" onClick={() => onOpenFeedback?.(item.feedback_id as string)}>{LOG_COPY.openFeedback}</button>
                    : <small>{LOG_COPY.nothingToOpen}</small>}</td>
              </tr>;
            })}</tbody>
          </table>
          {moreError && <p className="owner-error" role="alert">{moreError}</p>}
          {ready.next && <button type="button" className="fbo-more" disabled={loadingMore} onClick={() => { void loadMore(); }}>{loadingMore ? LOG_COPY.loadingMore : LOG_COPY.more}</button>}
        </>)}

      <p className="fbo-muted ccl-note">{LOG_COPY.note}</p>
    </>}
  </section>;
}
