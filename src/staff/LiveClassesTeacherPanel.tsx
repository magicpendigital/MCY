import { useEffect, useState } from "react";
import LiveSessions, { useLiveRunner, type PanelSignal } from "./LiveSessionsPanel";
import { useControlPlane } from "./useControlPlane";
import { cohortClosed, COHORT_STATUS_LABEL, COPY, KIND_LABEL, liveErrorView, readStaffRead, type StaffRead } from "./liveClassesStaff";
import { ReadOnlyNote } from "./TeacherAgreementNotices";
import "./owner.css";
import "./owner-ai.css";
import "./owner-early-access.css";
import "./owner-live.css";

// LC0 teacher section "Đợt học của tôi" (board LC0 Giảng viên 12). Only the cohorts this teacher teaches, as live_staff_read returns
// them: sessions, the count of enrolled learners, and names only of learners who allow sharing with the teacher. No email, no
// enrolment source, no practice data. The server re-checks the teacher, the cohort and the 24-hour rule on every write.

type ReadState = { kind: "loading" } | { kind: "forbidden"; text: string } | { kind: "off"; text: string } | { kind: "error"; text: string }
  | { kind: "ready"; read: StaffRead };
const online = () => typeof navigator === "undefined" || navigator.onLine !== false;

export default function LiveClassesTeacherPanel({ userId, readOnly = false }: { userId: string; readOnly?: boolean }) {
  const { invoke } = useControlPlane(userId);
  const [state, setState] = useState<ReadState>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<"sessions" | "learners">("sessions");
  const [notice, setNotice] = useState<{ tone: "ok" | "conflict"; text: string } | null>(null);

  const signal = (s: PanelSignal) => {
    if (s.kind === "forbidden") { setState({ kind: "forbidden", text: s.text }); return; }
    if (s.kind === "unavailable") { setState({ kind: "off", text: s.text }); return; }
    setNotice({ tone: s.kind, text: s.text });
    setReload(v => v + 1);
  };
  const { busy, run } = useLiveRunner(invoke, "teacher", signal);

  useEffect(() => {
    let active = true;
    setState(s => (s.kind === "ready" ? s : { kind: "loading" }));
    void (async () => {
      const res = await invoke({ action: "live_staff_read" });
      if (!active || res.code === "stale") return;
      if (res.code) {
        const view = liveErrorView(res.code, { online: online(), role: "teacher", scope: "read" });
        setState(view.forbidden ? { kind: "forbidden", text: view.message } : view.unavailable ? { kind: "off", text: view.message }
          : { kind: "error", text: res.code === "network" && !online() ? COPY.offline : COPY.loadFailed });
        return;
      }
      const read = readStaffRead(res.data);
      if (!read) { setState({ kind: "error", text: COPY.loadFailed }); return; }
      if (!read.enabled && read.role === "teacher") { setState({ kind: "off", text: COPY.teacherOff }); return; }
      setState({ kind: "ready", read });
      setSelectedId(current => (current && read.cohorts.some(c => c.id === current) ? current : read.cohorts.length ? read.cohorts[0].id : null));
    })();
    return () => { active = false; };
  }, [invoke, reload]);

  const cohorts = state.kind === "ready" ? state.read.cohorts : [];
  const selected = cohorts.find(c => c.id === selectedId) ?? null;
  const now = Date.now();
  const named = selected ? selected.roster.filter(r => r.display_name).map(r => r.display_name as string) : [];

  return <section className="owner-panel eao lco" aria-label="Đợt học của tôi">
    <div className="owner-panel-heading"><div><span className="owner-kicker">LỚP TRỰC TUYẾN</span><h2>Đợt học của tôi</h2>
      <p>Đợt học Owner giao cho bạn dạy. Bạn thêm, dời, hủy buổi và đánh dấu đã học; ghi danh học viên do Owner làm.</p>
      {readOnly && <ReadOnlyNote page="live" />}</div>
      <div className="eao-actions"><button type="button" disabled={state.kind === "loading" || busy} onClick={() => { setNotice(null); setReload(v => v + 1); }}>Tải lại</button></div></div>

    {notice && <p className={notice.tone === "ok" ? "eao-note is-ok" : "eao-note is-conflict"} role="status">{notice.text}</p>}
    {state.kind === "loading" && <p role="status" className="eao-muted">{COPY.loading}</p>}
    {state.kind === "forbidden" && <p className="owner-error" role="alert">{state.text}</p>}
    {state.kind === "off" && <p className="eao-note is-off" role="status">{state.text}</p>}
    {state.kind === "error" && <div className="owner-error eao-retry" role="alert"><span>{state.text}</span><button type="button" onClick={() => setReload(v => v + 1)}>Thử lại</button></div>}
    {state.kind === "ready" && cohorts.length === 0 && <p className="eao-empty">{COPY.emptyTeacher}</p>}

    {state.kind === "ready" && cohorts.length > 0 && <div className="eao-layout">
      <ul className="eao-cards" aria-label="Đợt học">{cohorts.map(c => <li key={c.id}>
        <button type="button" className="eao-card" aria-pressed={selectedId === c.id} onClick={() => { setSelectedId(c.id); setNotice(null); }}>
          <strong>{c.title}</strong>
          <span>{KIND_LABEL[c.kind]} · {COHORT_STATUS_LABEL[c.status]}</span>
          <span>{c.sessions.length} buổi · {c.enrolled_count} đã ghi danh</span>
        </button></li>)}</ul>

      <div className="eao-detail" aria-live="polite">
        {selected && <article className="eao-program" aria-labelledby="lco-t-cohort-title">
          <header className="eao-program-head"><div>
            <h3 id="lco-t-cohort-title">{selected.title}</h3>
            <p className="eao-muted">{KIND_LABEL[selected.kind]} · {selected.max_learners ? `tối đa ${selected.max_learners} học viên` : "không giới hạn sĩ số"} · <span
              className={`eao-pill is-${cohortClosed(selected) ? "off" : selected.status === "active" ? "ok" : "info"}`}>{COHORT_STATUS_LABEL[selected.status]}</span></p>
          </div></header>
          <nav className="eao-subtabs" aria-label="Buổi học và học viên">
            <button type="button" aria-pressed={tab === "sessions"} onClick={() => setTab("sessions")}>Buổi học ({selected.sessions.length})</button>
            <button type="button" aria-pressed={tab === "learners"} onClick={() => setTab("learners")}>Học viên ({selected.enrolled_count})</button>
          </nav>
          {tab === "sessions" && <LiveSessions cohort={selected} role="teacher" busy={busy} now={now} run={run} readOnly={readOnly} />}
          {tab === "learners" && <div className="lco-roster">
            <strong>Học viên: {selected.enrolled_count} đã ghi danh</strong>
            {named.length > 0 && <span>Cho phép chia sẻ với giảng viên: {named.join(", ")}.</span>}
            <span className="lco-small">{selected.hidden_count > 0 ? `${selected.hidden_count} người chưa cho phép: chỉ được đếm, không hiện tên. ` : ""}{COPY.rosterPrivacy}</span>
          </div>}
        </article>}
      </div>
    </div>}
  </section>;
}
