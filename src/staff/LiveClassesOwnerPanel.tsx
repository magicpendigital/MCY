import { useEffect, useState, type FormEvent } from "react";
import { AiDialog } from "./AiDialog";
import LiveSessions, { useLiveRunner, type PanelSignal } from "./LiveSessionsPanel";
import { useControlPlane } from "./useControlPlane";
import {
  accountCode, auditFor, auditLine, cohortClosed, cohortIn, COHORT_STATUS_LABEL, COPY, entitlementStatus, expiringNowIfCap, fromVnInput,
  GRANT_SOURCES, grantKey, isAccountId, KIND_LABEL, liveErrorView, periodLine, readActiveTeachers, readAudit, readCohort, readCourseOptions,
  readEntitlement, readEntitlements, readSettings, readStaffRead, REASON_LABEL, sourceLabel, toVnInput, UPDATE_REASONS, validateCohortForm,
  vnDay, vnDayTime,
  type AuditEvent, type CohortFilter, type CohortFormErrors, type CohortFormInput, type CohortKind, type CohortStatus, type CourseOption,
  type Entitlement, type GrantSourceId, type LiveCohort, type LiveReasonCode, type LiveSettings, type StaffRead, type TeacherOption,
} from "./liveClassesStaff";
import "./owner.css";
import "./owner-ai.css";
import "./owner-early-access.css";
import "./owner-live.css";

// LC0 Owner tab "Lớp trực tuyến" (boards LC0 Owner ghi danh, LC2 Tạo lớp part 1). Every action goes through owner-control-plane
// (live_*), which re-checks the live Owner, the revision and the rules in SQL. No amount, bank or transaction field anywhere;
// a learner is shown by the name the roster returns, otherwise by a short account code (never an email).

type ReadState = { kind: "loading" } | { kind: "forbidden"; text: string } | { kind: "unavailable"; text: string } | { kind: "error"; text: string }
  | { kind: "ready"; read: StaffRead };
type ListState<T> = { kind: "idle" } | { kind: "loading" } |{ kind: "error"; text: string } | { kind: "ready"; items: T };
type Dialog =
  | { kind: "switch"; settings: LiveSettings }
  | { kind: "cohort"; cohort: LiveCohort | null }
  | { kind: "grant"; cohort: LiveCohort }
  | { kind: "update" | "revoke"; cohort: LiveCohort; entitlement: Entitlement; name: string };
type Tab = "sessions" | "enrolled" | "audit";

const online = () => typeof navigator === "undefined" || navigator.onLine !== false;
const FILTERS: { id: CohortFilter; label: string }[] = [
  { id: "open", label: "Đang mở" }, { id: "expiring", label: "Sắp hết hạn" }, { id: "ended", label: "Đã kết thúc" },
];
const REVOKE_OPTIONS: { code: LiveReasonCode; label: string }[] = [
  { code: "learner_request", label: "Học viên yêu cầu" }, { code: "refund", label: "Hoàn tiền theo chính sách" },
  { code: "correction", label: "Trùng tài khoản" }, { code: "other", label: "Khác" },
];

function cohortSubtitle(c: LiveCohort): string {
  const n = c.sessions.length;
  const span = n ? `${n} buổi từ ${vnDay(c.sessions[0].starts_at)} đến ${vnDay(c.sessions[n - 1].starts_at)}` : "chưa có buổi";
  return `${KIND_LABEL[c.kind]} · ${span} · giờ Việt Nam · ${c.teacher_name ?? "Giảng viên"}`;
}

export default function LiveClassesOwnerPanel({ userId }: { userId: string }) {
  const { invoke } = useControlPlane(userId);
  const [state, setState] = useState<ReadState>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  const [filter, setFilter] = useState<CohortFilter>("open");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("sessions");
  const [notice, setNotice] = useState<{ tone: "ok" | "conflict"; text: string } | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [dialogError, setDialogError] = useState("");
  const [entitlements, setEntitlements] = useState<ListState<Entitlement[]>>({ kind: "idle" });
  const [audit, setAudit] = useState<ListState<AuditEvent[]>>({ kind: "idle" });

  const signal = (s: PanelSignal) => {
    if (s.kind === "forbidden") { setDialog(null); setState({ kind: "forbidden", text: s.text }); return; }
    if (s.kind === "unavailable") { setDialog(null); setState({ kind: "unavailable", text: s.text }); return; }
    setNotice({ tone: s.kind, text: s.text });
    setReload(v => v + 1);
  };
  const { busy, run } = useLiveRunner(invoke, "owner", signal);

  useEffect(() => {
    let active = true;
    setState(s => (s.kind === "ready" ? s : { kind: "loading" }));
    void (async () => {
      const res = await invoke({ action: "live_staff_read" });
      if (!active || res.code === "stale") return;
      if (res.code) {
        const view = liveErrorView(res.code, { online: online(), role: "owner", scope: "read" });
        setState(view.forbidden ? { kind: "forbidden", text: view.message } : view.unavailable ? { kind: "unavailable", text: view.message }
          : { kind: "error", text: res.code === "network" && !online() ? COPY.offline : COPY.loadFailed });
        return;
      }
      const read = readStaffRead(res.data);
      setState(read ? { kind: "ready", read } : { kind: "error", text: COPY.loadFailed });
    })();
    return () => { active = false; };
  }, [invoke, reload]);

  const cohorts = state.kind === "ready" ? state.read.cohorts : [];
  const now = Date.now();
  const shown = cohorts.filter(c => cohortIn(c, filter, now));
  const selected = cohorts.find(c => c.id === selectedId) ?? null;

  // Keep a valid selection: the chosen cohort if it is still listed, otherwise the first one shown.
  useEffect(() => {
    if (state.kind !== "ready") return;
    if (!selectedId || !cohorts.some(c => c.id === selectedId)) setSelectedId(shown.length ? shown[0].id : cohorts.length ? cohorts[0].id : null);
  }, [state, filter]);

  // Another cohort: never show the previous cohort's rows while its own are loading.
  useEffect(() => { setEntitlements({ kind: "idle" }); setAudit({ kind: "idle" }); }, [selectedId]);

  useEffect(() => {
    if (!selectedId || tab === "sessions") return;
    let active = true;
    setEntitlements(s => (s.kind === "ready" ? s : { kind: "loading" }));
    void (async () => {
      const res = await invoke({ action: "live_entitlements_read", cohortId: selectedId });
      if (!active || res.code === "stale") return;
      if (res.code) {
        const view = liveErrorView(res.code, { online: online(), role: "owner", scope: "read" });
        if (view.forbidden || view.unavailable) { signal({ kind: view.forbidden ? "forbidden" : "unavailable", text: view.message }); return; }
        setEntitlements({ kind: "error", text: COPY.loadFailed });
        return;
      }
      const items = readEntitlements(res.data);
      setEntitlements(items ? { kind: "ready", items } : { kind: "error", text: COPY.loadFailed });
    })();
    return () => { active = false; };
  }, [invoke, selectedId, tab, reload]);

  useEffect(() => {
    if (!selectedId || tab !== "audit") return;
    let active = true;
    setAudit(s => (s.kind === "ready" ? s : { kind: "loading" }));
    void (async () => {
      const res = await invoke({ action: "live_audit_read", limit: 500 });
      if (!active || res.code === "stale") return;
      const events = res.code ? null : readAudit(res.data);
      setAudit(events ? { kind: "ready", items: events } : { kind: "error", text: COPY.loadFailed });
    })();
    return () => { active = false; };
  }, [invoke, selectedId, tab, reload]);

  const openDialog = (d: Dialog) => { setDialogError(""); setNotice(null); setDialog(d); };
  const closeDialog = () => { if (!busy) { setDialog(null); setDialogError(""); } };
  async function act(body: Record<string, unknown>, scope: "cohort" | "entitlement" | "settings", okText: (data: Record<string, unknown>) => string | null, enrolled = 0) {
    setDialogError("");
    const out = await run(body, scope, okText, enrolled);
    if (out.done) { setDialog(null); setDialogError(""); } else setDialogError(out.error);
  }

  const settings = state.kind === "ready" ? state.read.settings : null;
  const enabled = state.kind === "ready" ? state.read.enabled : false;

  return <section className="owner-panel eao lco" aria-label="Lớp trực tuyến">
    <div className="owner-panel-heading"><div><span className="owner-kicker">LỚP TRỰC TUYẾN</span><h2>Đợt học và ghi danh</h2>
      <p>Owner tạo đợt học, chọn giảng viên giảng dạy, ghi danh và thu hồi. Không có ô ghi số tiền hay mã giao dịch.</p></div>
      <div className="eao-actions">
        <button type="button" disabled={state.kind === "loading" || busy} onClick={() => { setNotice(null); setReload(v => v + 1); }}>Tải lại</button>
        {state.kind === "ready" && <button type="button" className="owner-primary" disabled={busy} onClick={() => openDialog({ kind: "cohort", cohort: null })}>Tạo đợt học</button>}
      </div></div>

    {notice && <p className={notice.tone === "ok" ? "eao-note is-ok" : "eao-note is-conflict"} role="status">{notice.text}</p>}
    {state.kind === "loading" && <p role="status" className="eao-muted">{COPY.loading}</p>}
    {state.kind === "forbidden" && <p className="owner-error" role="alert">{state.text}</p>}
    {state.kind === "unavailable" && <p className="eao-note is-off" role="status">{state.text}</p>}
    {state.kind === "error" && <div className="owner-error eao-retry" role="alert"><span>{state.text}</span><button type="button" onClick={() => setReload(v => v + 1)}>Thử lại</button></div>}

    {state.kind === "ready" && <div className="lco-switch">
      <p><strong>Lớp trực tuyến: {enabled ? "đang bật" : "đang tắt"}</strong></p>
      {settings && <button type="button" className={enabled ? "ai-btn-danger" : "owner-primary"} disabled={busy} onClick={() => openDialog({ kind: "switch", settings })}>{enabled ? "Tắt" : "Bật"}</button>}
      <p className="eao-muted">{enabled ? "Giảng viên thấy và quản lý buổi của đợt mình dạy; học viên đã ghi danh thấy lịch."
        : "Khi tắt: giảng viên không thấy đợt học, học viên không thấy lịch. Owner vẫn chuẩn bị đợt, buổi và ghi danh được."}
        {settings ? ` Link phòng học mở trước ${settings.link_open_before_minutes} phút, đóng sau ${settings.link_close_after_minutes} phút · tối đa ${settings.owner_grant_daily_limit} lượt ghi danh mỗi 24 giờ.` : ""}</p>
    </div>}

    {state.kind === "ready" && cohorts.length === 0 && <p className="eao-empty">{COPY.emptyOwner}</p>}
    {state.kind === "ready" && cohorts.length > 0 && <div className="eao-layout">
      <div className="eao-list">
        <div className="eao-chips" role="group" aria-label="Lọc đợt học">{FILTERS.map(f => <button key={f.id} type="button" aria-pressed={filter === f.id}
          onClick={() => setFilter(f.id)}>{f.label} ({cohorts.filter(c => cohortIn(c, f.id, now)).length})</button>)}</div>
        {filter === "expiring" && <p className="eao-muted">Bộ lọc “Sắp hết hạn” gom ghi danh còn dưới 7 ngày. Không tự gửi email cho học viên trong LC0.</p>}
        {shown.length === 0 ? <p className="eao-muted">Không có đợt học nào trong nhóm này.</p>
          : <ul className="eao-cards" aria-label="Đợt học">{shown.map(c => <li key={c.id}>
            <button type="button" className="eao-card" aria-pressed={selectedId === c.id} onClick={() => { setSelectedId(c.id); setNotice(null); }}>
              <strong>{c.title}</strong>
              <span>{KIND_LABEL[c.kind]} · {c.teacher_name ?? "Giảng viên"} · {COHORT_STATUS_LABEL[c.status]}</span>
              <span>{c.enrolled_count} đã ghi danh · {c.max_learners ? `tối đa ${c.max_learners}` : "không giới hạn sĩ số"}</span>
            </button></li>)}</ul>}
      </div>

      <div className="eao-detail" aria-live="polite">
        {selected && <article className="eao-program" aria-labelledby="lco-cohort-title">
          <header className="eao-program-head">
            <div>
              <span className={`eao-pill is-${cohortClosed(selected) ? "off" : selected.status === "active" ? "ok" : "info"}`}>{COHORT_STATUS_LABEL[selected.status]}</span>
              <h3 id="lco-cohort-title">{selected.title}</h3>
              <p className="eao-muted">{cohortSubtitle(selected)}</p>
            </div>
            {!cohortClosed(selected) && <div className="eao-actions">
              <button type="button" disabled={busy} onClick={() => openDialog({ kind: "cohort", cohort: selected })}>Sửa đợt học</button>
              <button type="button" className="owner-primary" disabled={busy} onClick={() => openDialog({ kind: "grant", cohort: selected })}>Ghi danh</button>
            </div>}
          </header>
          {cohortClosed(selected) && <p className="eao-note is-off">Đợt này đã kết thúc hoặc đã hủy: không sửa, thêm buổi hay ghi danh được nữa. Nhật ký vẫn giữ.</p>}

          <nav className="eao-subtabs" aria-label="Buổi học, ghi danh và nhật ký">
            <button type="button" aria-pressed={tab === "sessions"} onClick={() => setTab("sessions")}>Buổi học ({selected.sessions.length})</button>
            <button type="button" aria-pressed={tab === "enrolled"} onClick={() => setTab("enrolled")}>Đã ghi danh ({selected.enrolled_count})</button>
            <button type="button" aria-pressed={tab === "audit"} onClick={() => setTab("audit")}>Nhật ký</button>
          </nav>

          {tab === "sessions" && <LiveSessions cohort={selected} role="owner" busy={busy} now={now} run={run} />}
          {tab === "enrolled" && <EnrolledTable cohort={selected} state={entitlements} me={userId} now={now} busy={busy}
            onRetry={() => setReload(v => v + 1)} onDialog={openDialog} onAudit={() => setTab("audit")} />}
          {tab === "audit" && <AuditList cohort={selected} state={audit} entitlements={entitlements.kind === "ready" ? entitlements.items : []} me={userId}
            onRetry={() => setReload(v => v + 1)} />}
        </article>}
      </div>
    </div>}

    <p className="eao-muted eao-foot">Giảng viên chỉ thấy đợt mình dạy và sĩ số; tên học viên chỉ hiện khi học viên cho phép chia sẻ. Giảng viên không thấy email, nguồn ghi danh hay lý do thu hồi.</p>

    {dialog?.kind === "switch" && <AiDialog titleId="lco-switch-title" title={dialog.settings.enabled ? "Tắt lớp trực tuyến?" : "Bật lớp trực tuyến?"} onCancel={closeDialog} lock={busy}>
      <div className="eao-dlg">
        <p>{dialog.settings.enabled
          ? "Giảng viên không còn thấy hay sửa đợt học; học viên không thấy lịch và không mở được link phòng học. Dữ liệu đợt, buổi và ghi danh giữ nguyên."
          : "Giảng viên thấy và quản lý buổi của đợt mình dạy; học viên đã ghi danh thấy lịch và mở được link gần giờ học."}</p>
        {dialogError && <p className="owner-error" role="alert">{dialogError}</p>}
        <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={closeDialog}>Hủy</button>
          <button type="button" className={dialog.settings.enabled ? "ai-danger" : "owner-primary"} disabled={busy}
            onClick={() => void act({ action: "live_settings_set", enabled: !dialog.settings.enabled, expectedRevision: dialog.settings.revision }, "settings",
              data => (readSettings(data) ? (dialog.settings.enabled ? "Đã tắt lớp trực tuyến." : "Đã bật lớp trực tuyến.") : null))}>
            {busy ? "Đang lưu…" : dialog.settings.enabled ? "Tắt" : "Bật"}</button></div>
      </div></AiDialog>}
    {dialog?.kind === "cohort" && <CohortDialog cohort={dialog.cohort} invoke={invoke} busy={busy} error={dialogError} onCancel={closeDialog}
      onSubmit={body => void act(body, "cohort", data => {
        const saved = readCohort(data);
        if (!saved) return null;
        if (!dialog.cohort) { setSelectedId(saved.id); setFilter(cohortClosed(saved) ? "ended" : "open"); setTab("sessions"); }
        return dialog.cohort ? "Đã lưu đợt học." : "Đã tạo đợt học. Thêm buổi ở thẻ “Buổi học”.";
      }, dialog.cohort ? dialog.cohort.enrolled_count : 0)} />}
    {dialog?.kind === "grant" && <GrantDialog cohort={dialog.cohort} busy={busy} error={dialogError} onCancel={closeDialog}
      onSubmit={body => void act(body, "entitlement", data => {
        const e = readEntitlement(data);
        if (!e) return null;
        return data.replayed === true ? "Ghi danh này đã được lưu trước đó; không tạo dòng thứ hai." : `Đã ghi danh ${accountCode(e.user_id)}.`;
      })} />}
    {dialog?.kind === "update" && <UpdateDialog entitlement={dialog.entitlement} name={dialog.name} busy={busy} error={dialogError} onCancel={closeDialog}
      onSubmit={body => void act(body, "entitlement", data => (readEntitlement(data) ? `Đã lưu hiệu lực của ${dialog.name}.` : null))} />}
    {dialog?.kind === "revoke" && <RevokeDialog name={dialog.name} busy={busy} error={dialogError} onCancel={closeDialog}
      onSubmit={(reasonCode, note) => void act({ action: "live_entitlement_revoke", entitlementId: dialog.entitlement.id, reasonCode, ...(note ? { note } : {}),
        expectedRevision: dialog.entitlement.revision }, "entitlement", data => (readEntitlement(data) ? `Đã thu hồi ghi danh của ${dialog.name}.` : null))} />}
  </section>;
}

function EnrolledTable({ cohort, state, me, now, busy, onRetry, onDialog, onAudit }: {
  cohort: LiveCohort; state: ListState<Entitlement[]>; me: string; now: number; busy: boolean;
  onRetry: () => void; onDialog: (d: Dialog) => void; onAudit: () => void;
}) {
  if (state.kind === "idle" || state.kind === "loading") return <p role="status" className="eao-muted">{COPY.loading}</p>;
  if (state.kind === "error") return <div className="owner-error eao-retry" role="alert"><span>{state.text}</span><button type="button" onClick={onRetry}>Thử lại</button></div>;
  const names: Record<string, string> = {};
  for (const r of cohort.roster) if (r.display_name) names[r.entitlement_id] = r.display_name;
  const rows = state.items.filter(e => e.cohort_id === cohort.id);
  const closed = cohortClosed(cohort);
  return <>
    {rows.length === 0 ? <p className="eao-muted">Chưa có ai được ghi danh vào đợt này.</p>
      : <table className="eao-table"><caption className="eao-sr">Đã ghi danh</caption>
        <thead><tr><th scope="col">Học viên</th><th scope="col">Nguồn</th><th scope="col">Hiệu lực</th><th scope="col">Ai ghi danh, lúc nào</th><th scope="col">Trạng thái</th><th scope="col">Việc</th></tr></thead>
        <tbody>{rows.map(e => {
          const name = names[e.id] ?? accountCode(e.user_id);
          const status = entitlementStatus(e, now);
          const live = e.state === "active" || e.state === "scheduled" || e.state === "expired";
          return <tr key={e.id}>
            <th scope="row" data-label="Học viên">{name}</th>
            <td data-label="Nguồn">{sourceLabel(e)}</td>
            <td data-label="Hiệu lực">{periodLine(e.valid_from, e.valid_until, e.valid_until_mode)}</td>
            <td data-label="Ai ghi danh, lúc nào">{e.granted_by === me ? "Owner" : e.granted_by ? "Owner khác" : "—"}<span className="lco-small">{vnDayTime(e.granted_at)}</span></td>
            <td data-label="Trạng thái"><span className={`eao-pill is-${status.tone}`}>{status.label}</span>
              {e.state === "revoked" && e.revoke_reason_code && <span className="lco-small">Lý do: {revokeLabel(e.revoke_reason_code)}</span>}</td>
            <td data-label="Việc"><span className="eao-row-actions">
              {live && !closed && <button type="button" disabled={busy} onClick={() => onDialog({ kind: "update", cohort, entitlement: e, name })}>Gia hạn</button>}
              {e.status === "active" && !closed && <button type="button" className="ai-btn-danger" disabled={busy} onClick={() => onDialog({ kind: "revoke", cohort, entitlement: e, name })}>Thu hồi</button>}
              {(e.state === "revoked" || closed) && <button type="button" onClick={onAudit}>Xem nhật ký</button>}
            </span></td>
          </tr>;
        })}</tbody></table>}
    <p className="eao-muted">{COPY.noMoney}</p>
  </>;
}

function revokeLabel(code: string): string {
  const hit = REVOKE_OPTIONS.find(o => o.code === code);
  if (hit) return hit.label.toLowerCase();
  return code in REASON_LABEL ? REASON_LABEL[code as LiveReasonCode].toLowerCase() : "khác";
}

function AuditList({ cohort, state, entitlements, me, onRetry }: {
  cohort: LiveCohort; state: ListState<AuditEvent[]>; entitlements: Entitlement[]; me: string; onRetry: () => void;
}) {
  if (state.kind === "idle" || state.kind === "loading") return <p role="status" className="eao-muted">{COPY.loading}</p>;
  if (state.kind === "error") return <div className="owner-error eao-retry" role="alert"><span>{state.text}</span><button type="button" onClick={onRetry}>Thử lại</button></div>;
  const events = auditFor(state.items, cohort, entitlements.filter(e => e.cohort_id === cohort.id).map(e => e.id));
  return <>
    <p className="eao-muted">Ghi lại ai làm gì, lúc nào và mã lý do. Ghi chú riêng của Owner và lý do gõ tay không vào nhật ký.</p>
    {events.length === 0 ? <p className="eao-muted">Chưa có dòng nhật ký nào cho đợt này.</p>
      : <ol className="eao-audit" aria-label="Nhật ký, mới nhất ở trên">{events.map((e, i) => <li key={`${e.occurred_at}-${i}`}>{auditLine(e, me)}</li>)}</ol>}
  </>;
}

// ---- Cohort (LC2 part 1: "Giảng viên giảng dạy" is required and lists active teachers only) -------------------------------------
function CohortDialog({ cohort, invoke, busy, error, onCancel, onSubmit }: {
  cohort: LiveCohort | null; invoke: ReturnType<typeof useControlPlane>["invoke"]; busy: boolean; error: string;
  onCancel: () => void; onSubmit: (body: Record<string, unknown>) => void;
}) {
  const editing = cohort !== null;
  const [form, setForm] = useState<CohortFormInput>(() => ({
    kind: cohort ? cohort.kind : "group", title: cohort ? cohort.title : "", teacherId: cohort ? cohort.teacher_id : "",
    maxLearners: cohort && cohort.kind === "group" && cohort.max_learners ? String(cohort.max_learners) : "", courseItemId: cohort?.course_item_id ?? "",
    paidSessions: cohort?.paid_sessions ? String(cohort.paid_sessions) : "", autoMaxDays: String(cohort ? cohort.auto_max_days : 120),
    status: cohort ? cohort.status : "open",
  }));
  const [errors, setErrors] = useState<CohortFormErrors>({});
  const [teachers, setTeachers] = useState<TeacherOption[] | "loading" | "error">("loading");
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const set = <K extends keyof CohortFormInput>(key: K, value: CohortFormInput[K]) => setForm(f => ({ ...f, [key]: value }));

  useEffect(() => {
    let active = true;
    void (async () => {
      const [roster, content] = await Promise.all([invoke({ action: "teacher_roster" }), invoke({ action: "list_content" })]);
      if (!active) return;
      const list = roster.code ? null : readActiveTeachers(roster.data);
      setTeachers(list ?? "error");
      if (!content.code) setCourses(readCourseOptions(content.data));
    })();
    return () => { active = false; };
  }, [invoke]);

  const activeTeachers = Array.isArray(teachers) ? teachers : [];
  const currentMissing = editing && cohort && !activeTeachers.some(t => t.user_id === cohort.teacher_id);
  const courseMissing = form.courseItemId && !courses.some(c => c.item_id === form.courseItemId);
  const days = Number(form.autoMaxDays);
  const capWarning = editing && cohort && Number.isInteger(days) && days < cohort.auto_max_days ? expiringNowIfCap(cohort.roster, days, Date.now()) : 0;
  const closing = editing && (form.status === "finished" || form.status === "cancelled");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const checked = validateCohortForm(form, cohort ? cohort.enrolled_count : 0);
    setErrors(checked.errors);
    if (!checked.value) return;
    const v = checked.value;
    const body: Record<string, unknown> = { action: "live_cohort_save", kind: v.kind, title: v.title, teacherId: v.teacherId, autoMaxDays: v.autoMaxDays,
      status: v.status, expectedRevision: cohort ? cohort.revision : 0 };
    if (cohort) body.cohortId = cohort.id;
    if (v.kind === "group" && v.maxLearners !== null) body.maxLearners = v.maxLearners;
    if (v.courseItemId) body.courseItemId = v.courseItemId;
    if (v.kind === "pt_1_1" && v.paidSessions !== null) body.paidSessions = v.paidSessions;
    onSubmit(body);
  };
  const err = (key: keyof CohortFormErrors) => (errors[key] ? <span className="eao-field-error" id={`lco-c-err-${key}`}>{errors[key]}</span> : null);
  const statuses: CohortStatus[] = editing ? ["open", "active", "finished", "cancelled"] : ["open", "active"];

  return <AiDialog titleId="lco-cohort-form-title" title={editing ? "Sửa đợt học" : "Tạo đợt học"} onCancel={onCancel} lock={busy} wide>
    <form className="eao-dlg lco-dlg" noValidate onSubmit={submit}>
      <label className="eao-field">Khóa trực tuyến
        <select value={form.courseItemId} disabled={busy} onChange={e => set("courseItemId", e.target.value)}>
          <option value="">Không gắn khóa</option>
          {courseMissing && <option value={form.courseItemId}>Khóa đang gắn</option>}
          {courses.map(c => <option key={c.item_id} value={c.item_id}>{c.title}</option>)}
        </select><small>Không bắt buộc.</small></label>
      {editing ? <p className="eao-field">Hình thức<span className="eao-muted">{KIND_LABEL[form.kind]} · không đổi được sau khi tạo.</span></p>
        : <fieldset className="eao-field eao-fieldset"><legend>Hình thức</legend>
          {(["group", "pt_1_1"] as CohortKind[]).map(k => <label key={k} className="eao-check"><input type="radio" name="lco-kind" checked={form.kind === k} disabled={busy}
            onChange={() => set("kind", k)} /> {KIND_LABEL[k]}</label>)}</fieldset>}
      <label className="eao-field">Tên đợt
        <input type="text" value={form.title} maxLength={120} disabled={busy} aria-invalid={!!errors.title} aria-describedby={errors.title ? "lco-c-err-title" : undefined}
          onChange={e => set("title", e.target.value)} />{err("title")}</label>
      <label className="eao-field">Giảng viên giảng dạy (bắt buộc)
        <select value={form.teacherId} required disabled={busy || teachers === "loading"} aria-invalid={!!errors.teacherId}
          aria-describedby={`lco-teacher-hint${errors.teacherId ? " lco-c-err-teacherId" : ""}`} onChange={e => set("teacherId", e.target.value)}>
          <option value="">{teachers === "loading" ? COPY.loading : "Chọn giảng viên"}</option>
          {currentMissing && cohort && <option value={cohort.teacher_id}>{cohort.teacher_name ?? "Giảng viên"} (đang dạy đợt này)</option>}
          {activeTeachers.map(t => <option key={t.user_id} value={t.user_id}>{t.label}</option>)}
        </select>
        <small id="lco-teacher-hint">{COPY.teacherSelectHint}</small>{err("teacherId")}
        {teachers === "error" && <span className="eao-field-error">Chưa tải được danh sách giảng viên. Đóng hộp thoại rồi thử lại.</span>}</label>
      {form.kind === "pt_1_1" && <label className="eao-field">Số buổi trả phí (PT)
        <input type="number" inputMode="numeric" min={1} max={200} step={1} value={form.paidSessions} disabled={busy} aria-invalid={!!errors.paidSessions}
          aria-describedby={errors.paidSessions ? "lco-c-err-paidSessions" : undefined} onChange={e => set("paidSessions", e.target.value)} />{err("paidSessions")}</label>}
      <label className="eao-field">Hạn dùng tối đa (ngày)
        <input type="number" inputMode="numeric" min={7} max={400} step={1} value={form.autoMaxDays} disabled={busy} aria-invalid={!!errors.autoMaxDays}
          aria-describedby={`lco-days-hint${errors.autoMaxDays ? " lco-c-err-autoMaxDays" : ""}`} onChange={e => set("autoMaxDays", e.target.value)} />
        <small id="lco-days-hint">Ghi danh tự tính hiệu lực không kéo dài quá số ngày này kể từ ngày bắt đầu. Mặc định 120 ngày.</small>{err("autoMaxDays")}</label>
      {capWarning > 0 && <p className="lco-warn">Hạ hạn dùng tối đa làm {capWarning} ghi danh tự tính hết hạn ngay khi lưu.</p>}
      {form.kind === "group" ? <label className="eao-field">Sĩ số tối đa (tùy chọn)
        <input type="number" inputMode="numeric" min={1} max={500} step={1} value={form.maxLearners} placeholder="Để trống = không giới hạn" disabled={busy}
          aria-invalid={!!errors.maxLearners} aria-describedby={errors.maxLearners ? "lco-c-err-maxLearners" : undefined} onChange={e => set("maxLearners", e.target.value)} />{err("maxLearners")}</label>
        : <p className="eao-field">Sĩ số<span className="eao-muted">PT 1 kèm 1 luôn 1 học viên.</span></p>}
      <fieldset className="eao-field eao-fieldset"><legend>Trạng thái</legend>
        {statuses.map(s => <label key={s} className="eao-check"><input type="radio" name="lco-status" checked={form.status === s} disabled={busy}
          onChange={() => set("status", s)} /> {COHORT_STATUS_LABEL[s]}</label>)}</fieldset>
      {closing && <p className="lco-warn">Đợt đã kết thúc hoặc đã hủy thì không sửa, thêm buổi hay ghi danh được nữa.</p>}
      {error && <p className="owner-error" role="alert">{error}</p>}
      <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={onCancel}>Hủy</button>
        <button type="submit" className="owner-primary" disabled={busy || !Array.isArray(teachers)}>{busy ? "Đang lưu…" : editing ? "Lưu" : "Tạo đợt học"}</button></div>
    </form>
  </AiDialog>;
}

// ---- Grant (board LC0 Owner "Ghi danh vào {đợt}") ------------------------------------------------------------------------------
function GrantDialog({ cohort, busy, error, onCancel, onSubmit }: {
  cohort: LiveCohort; busy: boolean; error: string; onCancel: () => void; onSubmit: (body: Record<string, unknown>) => void;
}) {
  // One key per dialog: a second press or a retry after a network error replays the first answer instead of adding a row.
  const [key] = useState(() => grantKey());
  const [account, setAccount] = useState("");
  const [source, setSource] = useState<GrantSourceId>("transfer");
  const [from, setFrom] = useState("");
  const [mode, setMode] = useState<"auto" | "date">("auto");
  const [until, setUntil] = useState("");
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<"account" | "from" | "until" | "confirm" | "note", string>>>({});

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next: typeof errors = {};
    if (!isAccountId(account)) next.account = "Mã tài khoản có dạng 8-4-4-4-12 ký tự (chữ a–f và số).";
    const validFrom = from ? fromVnInput(from) : null;
    if (from && !validFrom) next.from = "Ngày bắt đầu chưa hợp lệ.";
    const validUntil = mode === "date" ? fromVnInput(until) : null;
    if (mode === "date" && !validUntil) next.until = "Hãy chọn ngày hết hạn.";
    else if (validUntil && (Date.parse(validUntil) <= Date.now() || (validFrom && Date.parse(validUntil) <= Date.parse(validFrom)))) next.until = COPY.invalidPeriod;
    if (note.trim().length > 300) next.note = "Ghi chú tối đa 300 ký tự.";
    if (!confirmed) next.confirm = "Hãy đánh dấu ô xác nhận trước khi ghi danh.";
    setErrors(next);
    if (Object.keys(next).length) return;
    const choice = GRANT_SOURCES.find(s => s.id === source) ?? GRANT_SOURCES[0];
    const body: Record<string, unknown> = { action: "live_entitlement_grant", userId: account.trim().toLowerCase(), subjectKind: "cohort", subjectRef: cohort.id,
      source: choice.source, validUntilMode: mode, reasonCode: choice.reason, idempotencyKey: key };
    if (validFrom) body.validFrom = validFrom;
    if (validUntil) body.validUntil = validUntil;
    if (note.trim()) body.note = note.trim();
    onSubmit(body);
  };
  const err = (k: keyof typeof errors) => (errors[k] ? <span className="eao-field-error" id={`lco-g-err-${k}`}>{errors[k]}</span> : null);

  return <AiDialog titleId="lco-grant-title" title={`Ghi danh vào ${cohort.title}`} onCancel={onCancel} lock={busy} wide>
    <form className="eao-dlg lco-dlg" noValidate onSubmit={submit}>
      <label className="eao-field">Học viên: mã tài khoản
        <input type="text" value={account} autoComplete="off" spellCheck={false} disabled={busy} aria-invalid={!!errors.account}
          aria-describedby={`lco-account-hint${errors.account ? " lco-g-err-account" : ""}`} onChange={e => setAccount(e.target.value)} />
        <small id="lco-account-hint">Dán mã tài khoản học viên (đã xác nhận email). Bản này chưa có ô tìm theo email.</small>{err("account")}</label>
      <fieldset className="eao-field eao-fieldset lco-radios"><legend>Nguồn ghi danh</legend>
        {GRANT_SOURCES.map(s => <span key={s.id} className="lco-radios"><label className="eao-check"><input type="radio" name="lco-source" checked={source === s.id} disabled={busy}
          onChange={() => setSource(s.id)} /> {s.label}</label>{s.hint && <small>{s.hint}</small>}</span>)}</fieldset>
      <div className="eao-dates">
        <label className="eao-field">Hiệu lực từ
          <input type="datetime-local" value={from} disabled={busy} aria-invalid={!!errors.from} aria-describedby={`lco-period-hint${errors.from ? " lco-g-err-from" : ""}`}
            onChange={e => setFrom(e.target.value)} />{err("from")}</label>
        <fieldset className="eao-field eao-fieldset"><legend>Đến</legend>
          <label className="eao-check"><input type="radio" name="lco-until" checked={mode === "auto"} disabled={busy} onChange={() => setMode("auto")} /> Tự tính theo lịch đợt</label>
          <label className="eao-check"><input type="radio" name="lco-until" checked={mode === "date"} disabled={busy} onChange={() => setMode("date")} /> Chọn ngày</label>
          {mode === "date" && <input type="datetime-local" aria-label="Ngày hết hạn" value={until} disabled={busy} aria-invalid={!!errors.until}
            aria-describedby={errors.until ? "lco-g-err-until" : undefined} onChange={e => setUntil(e.target.value)} />}
          {err("until")}</fieldset>
      </div>
      <small className="eao-muted" id="lco-period-hint">{COPY.grantDefaultHint} Giờ Việt Nam; để trống “Hiệu lực từ” là bắt đầu ngay.</small>
      <label className="eao-field">Ghi chú (không bắt buộc)
        <textarea value={note} maxLength={300} disabled={busy} aria-invalid={!!errors.note} aria-describedby={`lco-note-hint${errors.note ? " lco-g-err-note" : ""}`}
          onChange={e => setNote(e.target.value)} />
        <small id="lco-note-hint">{COPY.noteNoNames}</small>{err("note")}</label>
      <label className="eao-check"><input type="checkbox" checked={confirmed} disabled={busy} aria-invalid={!!errors.confirm}
        aria-describedby={errors.confirm ? "lco-g-err-confirm" : undefined} onChange={e => setConfirmed(e.target.checked)} /> {COPY.grantConfirm}</label>
      {err("confirm")}
      {error && <p className="owner-error" role="alert">{error}</p>}
      <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={onCancel}>Hủy</button>
        <button type="submit" className="owner-primary" disabled={busy}>{busy ? "Đang ghi danh…" : "Ghi danh"}</button></div>
      <small className="eao-muted">{COPY.grantAudit}</small>
    </form>
  </AiDialog>;
}

// ---- Extend ("Gia hạn") -------------------------------------------------------------------------------------------------------
function UpdateDialog({ entitlement, name, busy, error, onCancel, onSubmit }: {
  entitlement: Entitlement; name: string; busy: boolean; error: string; onCancel: () => void; onSubmit: (body: Record<string, unknown>) => void;
}) {
  const [mode, setMode] = useState<"auto" | "date">("date");
  const [until, setUntil] = useState(entitlement.valid_until ? toVnInput(entitlement.valid_until) : "");
  const [reason, setReason] = useState<LiveReasonCode>("extension");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Partial<Record<"until" | "note", string>>>({});
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next: typeof errors = {};
    const validUntil = mode === "date" ? fromVnInput(until) : null;
    if (mode === "date" && !validUntil) next.until = "Hãy chọn ngày hết hạn.";
    else if (validUntil && (Date.parse(validUntil) <= Date.now() || Date.parse(validUntil) <= Date.parse(entitlement.valid_from))) next.until = COPY.invalidPeriod;
    if (note.trim().length > 300) next.note = "Ghi chú tối đa 300 ký tự.";
    setErrors(next);
    if (Object.keys(next).length) return;
    const body: Record<string, unknown> = { action: "live_entitlement_update", entitlementId: entitlement.id, validUntilMode: mode, reasonCode: reason,
      expectedRevision: entitlement.revision };
    if (validUntil) body.validUntil = validUntil;
    if (note.trim()) body.note = note.trim();
    onSubmit(body);
  };
  return <AiDialog titleId="lco-update-title" title={`Gia hạn ghi danh của ${name}`} onCancel={onCancel} lock={busy}>
    <form className="eao-dlg lco-dlg" noValidate onSubmit={submit}>
      <p className="eao-muted">Hiện tại: {periodLine(entitlement.valid_from, entitlement.valid_until, entitlement.valid_until_mode)}</p>
      <fieldset className="eao-field eao-fieldset"><legend>Hiệu lực đến</legend>
        <label className="eao-check"><input type="radio" name="lco-upd-until" checked={mode === "auto"} disabled={busy} onChange={() => setMode("auto")} /> Tự tính theo lịch đợt</label>
        <label className="eao-check"><input type="radio" name="lco-upd-until" checked={mode === "date"} disabled={busy} onChange={() => setMode("date")} /> Chọn ngày</label>
        {mode === "date" && <input type="datetime-local" aria-label="Ngày hết hạn mới" value={until} disabled={busy} aria-invalid={!!errors.until}
          aria-describedby={errors.until ? "lco-u-err-until" : undefined} onChange={e => setUntil(e.target.value)} />}
        {errors.until && <span className="eao-field-error" id="lco-u-err-until">{errors.until}</span>}</fieldset>
      <label className="eao-field">Lý do (chỉ Owner thấy)
        <select value={reason} disabled={busy} onChange={e => setReason(e.target.value as LiveReasonCode)}>
          {UPDATE_REASONS.map(r => <option key={r} value={r}>{REASON_LABEL[r]}</option>)}
        </select></label>
      <label className="eao-field">Ghi chú (không bắt buộc)
        <textarea value={note} maxLength={300} disabled={busy} aria-invalid={!!errors.note} aria-describedby="lco-upd-note-hint" onChange={e => setNote(e.target.value)} />
        <small id="lco-upd-note-hint">{COPY.noteNoNames}</small>{errors.note && <span className="eao-field-error">{errors.note}</span>}</label>
      {error && <p className="owner-error" role="alert">{error}</p>}
      <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={onCancel}>Hủy</button>
        <button type="submit" className="owner-primary" disabled={busy}>{busy ? "Đang lưu…" : "Lưu hiệu lực"}</button></div>
    </form>
  </AiDialog>;
}

// ---- Revoke (board LC0 Owner "Thu hồi ghi danh của {X}") ----------------------------------------------------------------------------
function RevokeDialog({ name, busy, error, onCancel, onSubmit }: {
  name: string; busy: boolean; error: string; onCancel: () => void; onSubmit: (reasonCode: LiveReasonCode, note: string) => void;
}) {
  const [reason, setReason] = useState<LiveReasonCode | "">("");
  const [note, setNote] = useState("");
  const [reasonError, setReasonError] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!reason) { setReasonError("Hãy chọn lý do."); return; }
    if (note.trim().length > 300) { setReasonError("Ghi chú tối đa 300 ký tự."); return; }
    setReasonError("");
    onSubmit(reason, note.trim());
  };
  return <AiDialog titleId="lco-revoke-title" title={`Thu hồi ghi danh của ${name}`} onCancel={onCancel} lock={busy}>
    <form className="eao-dlg lco-dlg" noValidate onSubmit={submit}>
      <label className="eao-field">Lý do (bắt buộc, chỉ Owner thấy)
        <select value={reason} disabled={busy} aria-invalid={!!reasonError} aria-describedby={reasonError ? "lco-r-err" : undefined}
          onChange={e => setReason(e.target.value as LiveReasonCode | "")}>
          <option value="">Chọn lý do</option>
          {REVOKE_OPTIONS.map(o => <option key={o.code} value={o.code}>{o.label}</option>)}
        </select></label>
      <label className="eao-field">Ghi chú (không bắt buộc)
        <textarea value={note} maxLength={300} disabled={busy} aria-describedby="lco-r-note-hint" onChange={e => setNote(e.target.value)} />
        <small id="lco-r-note-hint">{COPY.noteNoNames}</small></label>
      {reasonError && <span className="eao-field-error" id="lco-r-err">{reasonError}</span>}
      <p className="lco-warn">{COPY.revokeWarn}</p>
      {error && <p className="owner-error" role="alert">{error}</p>}
      <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={onCancel}>Hủy</button>
        <button type="submit" className="ai-danger" disabled={busy}>{busy ? "Đang thu hồi…" : "Thu hồi"}</button></div>
      <small className="eao-muted">{COPY.revokeAudit}</small>
    </form>
  </AiDialog>;
}
