import { useEffect, useRef, useState, type FormEvent } from "react";
import { AiDialog } from "./AiDialog";
import { useControlPlane } from "./useControlPlane";
import {
  ADMIT_SOURCE_LABEL, BLOCKED_LABEL, canAddSeats, canClose, canEdit, canReopen, DTS_VERSION, EA_COPY, earlyAccessErrorView, FEATURE_KEY,
  FEATURE_LABEL, MEMBER_STATUS_LABEL, memberCode, needsNewWave, opensAtLocked, auditLine, programGroup, programKeyFor, programStateLine,
  programTone, readOwnerMemberChange, readOwnerProgram, readOwnerProgramDetail, readOwnerProgramList, REMOVE_REASON_LABEL,
  REMOVE_REASON_ORDER, seatsAdmitted, toVnInput, validateProgramForm, validateSeatDelta, vnDay, vnDayTime,
  type EarlyAccessRemoveReason, type OwnerMember, type OwnerProgram, type OwnerProgramDetail, type ProgramFormErrors,
  type ProgramFormInput, type ProgramGroup,
} from "./earlyAccessOwner";
import { CONTACT_COPY_TEXT, contactCopyErrorView, copyWhenReady, memberCopyBlocked, memberCopyBody, readContactCopy } from "./ownerContactCopy";
import "./owner-ai.css";
import "./owner-early-access.css";

// E3 wave 2b, board E0a (Owner 8/12): the Owner's early-access programmes. Every action goes through owner-control-plane
// (early_access_*), which re-checks the live Owner, the revision and the state in SQL. The screen shows only what the
// contract returns: no account id, and a name or email only while the member allows contact.

type ListState = { kind: "loading" } | { kind: "forbidden" } | { kind: "error"; message: string } | { kind: "ready"; programs: OwnerProgram[]; purged: number };
type DetailState = { kind: "idle" } | { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; detail: OwnerProgramDetail };
type Dialog =
  | { kind: "form"; mode: "create" | "edit" | "wave"; program: OwnerProgram | null }
  | { kind: "seats" | "close" | "reopen" | "admit"; program: OwnerProgram }
  | { kind: "remove" | "drop"; program: OwnerProgram; member: OwnerMember };
type Notice = { tone: "ok" | "conflict" | "error"; text: string } | null;
type MemberTab = "active" | "waitlist" | "left" | "audit";
type GroupFilter = "all" | ProgramGroup;

const online = () => typeof navigator === "undefined" || navigator.onLine !== false;
const GROUPS: { id: GroupFilter; label: string }[] = [
  { id: "all", label: "Tất cả" }, { id: "open", label: "Đang mở" }, { id: "draft", label: "Nháp" }, { id: "closed", label: "Đã đóng" },
];
const GATE_NOTE = "Chương trình chỉ quyết ai thấy tính năng khi tính năng đã bật. Nó không bật AI, không thay các cổng ở “Cấu hình AI” (quyền riêng tư, model, giá, ngân sách, công tắc).";
const BLOCK_NOTE = "Chỉ áp cho chương trình này; học viên thấy câu trung tính, không thấy lý do. Chặn gắn với mã tài khoản nên tài khoản mới vẫn đăng ký được.";

export default function EarlyAccessOwnerPanel({ userId, initialProgramId = null }: { userId: string; initialProgramId?: string | null }) {
  const { invoke } = useControlPlane(userId);
  const [list, setList] = useState<ListState>({ kind: "loading" });
  const [listReload, setListReload] = useState(0);
  const [group, setGroup] = useState<GroupFilter>("all");
  // "Mở chương trình" from the email log opens that programme; a programme that no longer exists falls back to the first one.
  const [selectedId, setSelectedId] = useState<string | null>(initialProgramId);
  const [detail, setDetail] = useState<DetailState>({ kind: "idle" });
  const [detailReload, setDetailReload] = useState(0);
  // True while the programme detail is being read again (after an action or "Tải lại"): the old detail stays on screen but
  // its action buttons are disabled, so the Owner never acts on a stale revision.
  const [detailFetching, setDetailFetching] = useState(false);
  const [tab, setTab] = useState<MemberTab>("active");
  const [leftFilter, setLeftFilter] = useState<"all" | "withdrawn" | "removed">("all");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [dialogError, setDialogError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  // "Chép email": the member being copied, and the email shown as selectable text when the browser refused the clipboard.
  const [copying, setCopying] = useState<string | null>(null);
  const [copyFallback, setCopyFallback] = useState<string | null>(null);
  const busyRef = useRef(false);
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;

  const reloadAll = () => { setListReload(v => v + 1); setDetailReload(v => v + 1); };

  // A copied email never stays on screen once another programme or another signed-in account is shown.
  useEffect(() => { setCopyFallback(null); }, [selectedId, userId]);

  useEffect(() => {
    let active = true;
    setList(s => (s.kind === "ready" ? s : { kind: "loading" }));
    void (async () => {
      const res = await invoke({ action: "early_access_list" });
      if (!active || res.code === "stale") return;
      if (res.code) {
        const view = earlyAccessErrorView(res.code, online());
        setList(view.forbidden ? { kind: "forbidden" } : { kind: "error", message: res.code === "network" && !online() ? EA_COPY.offline : EA_COPY.loadFailed });
        return;
      }
      const parsed = readOwnerProgramList(res.data);
      if (!parsed) { setList({ kind: "error", message: EA_COPY.loadFailed }); return; }
      setList({ kind: "ready", programs: parsed.programs, purged: parsed.purged });
      const current = selectedRef.current;
      if (!current || !parsed.programs.some(p => p.id === current)) {
        // "Mở chương trình" from the email log for a programme that is no longer listed: say so instead of a silent switch.
        if (current && current === initialProgramId) setNotice({ tone: "conflict", text: EA_COPY.notFound });
        setSelectedId(parsed.programs.length ? parsed.programs[0].id : null);
      }
    })();
    return () => { active = false; };
  }, [invoke, listReload]);

  useEffect(() => {
    if (!selectedId) { setDetail({ kind: "idle" }); setDetailFetching(false); return; }
    let active = true;
    setDetail(s => (s.kind === "ready" && s.detail.program.id === selectedId ? s : { kind: "loading" }));
    setDetailFetching(true);
    void (async () => {
      const res = await invoke({ action: "early_access_get", programId: selectedId, auditLimit: 50 });
      if (!active || res.code === "stale") return;
      setDetailFetching(false);
      if (res.code) {
        const view = earlyAccessErrorView(res.code, online());
        if (view.forbidden) { setList({ kind: "forbidden" }); return; }
        if (res.code === "program_not_found") { setNotice({ tone: "conflict", text: EA_COPY.notFound }); setSelectedId(null); setListReload(v => v + 1); return; }
        setDetail({ kind: "error", message: res.code === "network" && !online() ? EA_COPY.offline : EA_COPY.loadFailed });
        return;
      }
      const parsed = readOwnerProgramDetail(res.data);
      setDetail(parsed ? { kind: "ready", detail: parsed } : { kind: "error", message: EA_COPY.loadFailed });
    })();
    return () => { active = false; };
  }, [invoke, selectedId, detailReload]);

  const openDialog = (next: Dialog) => { setDialogError(""); setNotice(null); setDialog(next); };
  const closeDialog = () => { if (!busyRef.current) { setDialog(null); setDialogError(""); } };

  /** Sends one Owner action. A conflict closes the dialog, shows the calm PT409 line and reloads; other refusals stay in the dialog. */
  async function run(body: Record<string, unknown>, activeCount: number, onOk: (data: Record<string, unknown> | null) => string | null) {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setDialogError("");
    const res = await invoke(body);
    busyRef.current = false; setBusy(false);
    if (res.code === "stale") return;
    if (res.code) {
      const view = earlyAccessErrorView(res.code, online(), activeCount);
      if (view.forbidden) { setDialog(null); setList({ kind: "forbidden" }); return; }
      if (view.reload) { setDialog(null); setNotice({ tone: "conflict", text: view.message }); reloadAll(); return; }
      setDialogError(view.message);
      return;
    }
    const text = onOk(res.data);
    if (text === null) { setDialogError(EA_COPY.saveFailed); reloadAll(); return; }
    setDialog(null);
    setNotice({ tone: "ok", text });
    reloadAll();
  }

  /** One press = one server call = one audit row. The email comes only from that logged answer, never from the row on screen. */
  async function copyMember(m: OwnerMember) {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setCopying(m.member_id); setNotice(null); setCopyFallback(null);
    // No await before copyWhenReady: the clipboard write must start inside the click (Safari).
    const outcome = await copyWhenReady(invoke(memberCopyBody(m.member_id)),
      res => (res.code ? null : readContactCopy(res.data, "program_member", m.member_id)?.email ?? null));
    busyRef.current = false; setBusy(false); setCopying(null);
    const res = outcome.value;
    if (res.code === "stale") return;
    if (res.code) {
      const view = contactCopyErrorView(res.code, online());
      if (view.forbidden) { setList({ kind: "forbidden" }); return; }
      setNotice({ tone: view.reload ? "conflict" : "error", text: view.message });
      if (view.reload) reloadAll();
      return;
    }
    if (!outcome.email) { setNotice({ tone: "error", text: CONTACT_COPY_TEXT.failed }); return; }
    if (outcome.copied) setNotice({ tone: "ok", text: CONTACT_COPY_TEXT.done });
    else setCopyFallback(outcome.email);
  }

  const programs = list.kind === "ready" ? list.programs : [];
  const countIn = (g: GroupFilter) => (g === "all" ? programs.length : programs.filter(p => programGroup(p) === g).length);
  const shown = group === "all" ? programs : programs.filter(p => programGroup(p) === group);
  const ready = detail.kind === "ready" ? detail.detail : null;

  return <section className="owner-panel eao" aria-label="Dùng thử sớm">
    <div className="owner-panel-heading"><div><span className="owner-kicker">DÙNG THỬ SỚM</span><h2>Chương trình dùng thử sớm</h2>
      <p>{GATE_NOTE}</p></div>
      <div className="eao-actions">
        <button type="button" disabled={list.kind === "loading" || busy} onClick={() => { setNotice(null); reloadAll(); }}>Tải lại</button>
        {list.kind === "ready" && <button type="button" className="owner-primary" onClick={() => openDialog({ kind: "form", mode: "create", program: null })}>Tạo chương trình</button>}
      </div></div>

    {notice && <p className={notice.tone === "ok" ? "eao-note is-ok" : "eao-note is-conflict"} role="status">{notice.text}</p>}
    {copyFallback && <div className="eao-note is-info eao-copy-fallback" role="status"><p>{CONTACT_COPY_TEXT.fallback}</p>
      <span className="eao-copy-text">{copyFallback}</span>
      <button type="button" onClick={() => setCopyFallback(null)}>Đóng</button></div>}
    {list.kind === "loading" && <p role="status" className="eao-muted">Đang tải…</p>}
    {list.kind === "forbidden" && <p className="owner-error" role="alert">{EA_COPY.forbidden}</p>}
    {list.kind === "error" && <div className="owner-error eao-retry" role="alert"><span>{list.message}</span><button type="button" onClick={() => setListReload(v => v + 1)}>Thử lại</button></div>}

    {list.kind === "ready" && list.purged > 0 && <p className="eao-muted">Đã tự xóa {list.purged} dòng thành viên quá hạn lưu.</p>}
    {list.kind === "ready" && programs.length === 0 && <p className="eao-empty">Chưa có chương trình nào. Tạo chương trình đầu tiên để học viên đăng ký dùng thử.</p>}
    {list.kind === "ready" && programs.length > 0 && <div className="eao-layout">
      <div className="eao-list">
        <div className="eao-chips" role="group" aria-label="Lọc chương trình">{GROUPS.map(g => <button key={g.id} type="button" aria-pressed={group === g.id} onClick={() => setGroup(g.id)}>{g.label} ({countIn(g.id)})</button>)}</div>
        {shown.length === 0 ? <p className="eao-muted">Không có chương trình nào trong nhóm này.</p>
          : <ul className="eao-cards" aria-label="Chương trình">{shown.map(p => <li key={p.id}>
            <button type="button" className="eao-card" aria-pressed={selectedId === p.id} onClick={() => { setSelectedId(p.id); setTab("active"); setNotice(null); }}>
              <strong>{p.title}</strong>
              <span>Tính năng: {FEATURE_LABEL}</span>
              <span>{p.counts.active}/{p.capacity} chỗ · {p.counts.waitlist} đang chờ · đóng {vnDay(p.closes_at)}</span>
              <span className={`eao-pill is-${programTone(p)}`}>{programStateLine(p)}</span>
            </button></li>)}</ul>}
      </div>

      <div className="eao-detail" aria-live="polite">
        {detail.kind === "loading" && <p role="status" className="eao-muted">Đang tải…</p>}
        {detail.kind === "error" && <div className="owner-error eao-retry" role="alert"><span>{detail.message}</span><button type="button" onClick={() => setDetailReload(v => v + 1)}>Thử lại</button></div>}
        {ready && <ProgramDetail detail={ready} tab={tab} setTab={setTab} leftFilter={leftFilter} setLeftFilter={setLeftFilter} busy={busy || detailFetching} onDialog={openDialog}
          copying={copying} onCopy={m => { void copyMember(m); }} />}
      </div>
    </div>}

    <p className="eao-muted eao-foot">Chỉ tài khoản đã xác nhận email mới đăng ký được. Giảng viên không thấy tab này. Tài khoản bị xóa thì dòng của người đó bị xóa theo và chỗ được trả lại cho hàng chờ.</p>

    {dialog?.kind === "form" && <ProgramFormDialog key={`${dialog.mode}-${dialog.program?.id ?? "new"}`} mode={dialog.mode} program={dialog.program} busy={busy} error={dialogError}
      onCancel={closeDialog} onSubmit={(value, status) => {
        if (dialog.mode === "edit" && dialog.program) {
          const p = dialog.program;
          void run({ action: "early_access_update", programId: p.id, expectedRevision: p.revision, title: value.title, opensAt: value.opensAt,
            closesAt: value.closesAt, status, consentTextVersion: p.consent_text_version }, p.counts.active, data => (readOwnerProgram(data) ? "Đã lưu thay đổi." : null));
        } else {
          void run({ action: "early_access_create", key: programKeyFor(value.title), title: value.title, featureKey: FEATURE_KEY, capacity: value.capacity,
            opensAt: value.opensAt, closesAt: value.closesAt, status, consentTextVersion: DTS_VERSION }, 0, data => {
            const created = readOwnerProgram(data);
            if (!created) return null;
            setSelectedId(created.id); setTab("active"); setGroup("all");
            return status === "open" ? "Đã tạo và mở đăng ký." : "Đã lưu nháp.";
          });
        }
      }} />}
    {dialog?.kind === "seats" && <SeatsDialog program={dialog.program} busy={busy} error={dialogError} onCancel={closeDialog}
      onSubmit={delta => void run({ action: "early_access_add_capacity", programId: dialog.program.id, expectedRevision: dialog.program.revision, delta },
        dialog.program.counts.active, data => (readOwnerProgram(data) ? `Đã thêm ${delta} chỗ.` : null))} />}
    {dialog?.kind === "close" && <AiDialog titleId="eao-close-title" title={`Đóng “${dialog.program.title}”?`} onCancel={closeDialog} lock={busy}>
      <div className="eao-dlg">
        <p>Không nhận đăng ký mới; {dialog.program.counts.active} người đang tham gia và {dialog.program.counts.waitlist} người đang chờ kết thúc. Tính năng chỉ còn theo đường dự phòng của Owner.</p>
        {dialogError && <p className="owner-error" role="alert">{dialogError}</p>}
        <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={closeDialog}>Hủy</button>
          <button type="button" className="ai-danger" disabled={busy} onClick={() => void run({ action: "early_access_close", programId: dialog.program.id, expectedRevision: dialog.program.revision },
            dialog.program.counts.active, data => (readOwnerProgram(data) ? "Đã đóng chương trình." : null))}>{busy ? "Đang đóng…" : "Đóng chương trình"}</button></div>
      </div></AiDialog>}
    {dialog?.kind === "reopen" && <AiDialog titleId="eao-reopen-title" title={`Mở lại “${dialog.program.title}”?`} onCancel={closeDialog} lock={busy}>
      <div className="eao-dlg">
        <p>Học viên lại đăng ký được đến {vnDayTime(dialog.program.closes_at)} (giờ Việt Nam). Ngày đóng giữ nguyên; muốn kéo dài thì tạo đợt mới.</p>
        {dialogError && <p className="owner-error" role="alert">{dialogError}</p>}
        <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={closeDialog}>Hủy</button>
          <button type="button" className="owner-primary" disabled={busy} onClick={() => void run({ action: "early_access_reopen", programId: dialog.program.id, expectedRevision: dialog.program.revision },
            dialog.program.counts.active, data => (readOwnerProgram(data) ? "Đã mở lại chương trình." : null))}>{busy ? "Đang mở lại…" : "Mở lại"}</button></div>
      </div></AiDialog>}
    {dialog?.kind === "remove" && <RemoveDialog member={dialog.member} busy={busy} error={dialogError} onCancel={closeDialog}
      onSubmit={(reason, block) => void run({ action: "early_access_remove_member", memberId: dialog.member.member_id, reason, blockReenroll: block },
        dialog.program.counts.active, data => (readOwnerMemberChange(data) ? `Đã rút ${memberCode(dialog.member.member_id)} khỏi chương trình.${block ? " Người này không đăng ký lại được." : ""}` : null))} />}
    {dialog?.kind === "drop" && <AiDialog titleId="eao-drop-title" title={`Bỏ ${memberCode(dialog.member.member_id)} khỏi hàng chờ?`} onCancel={closeDialog} lock={busy}>
      <div className="eao-dlg">
        <p>Người này rời hàng chờ; những người sau lên một bậc. Không xóa dòng: đổi trạng thái sang “Owner đã rút ra”, giữ nhật ký.</p>
        {dialogError && <p className="owner-error" role="alert">{dialogError}</p>}
        <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={closeDialog}>Hủy</button>
          <button type="button" className="ai-danger" disabled={busy} onClick={() => void run({ action: "early_access_drop_from_waitlist", memberId: dialog.member.member_id },
            dialog.program.counts.active, data => (readOwnerMemberChange(data) ? `Đã bỏ ${memberCode(dialog.member.member_id)} khỏi hàng chờ.` : null))}>{busy ? "Đang lưu…" : "Bỏ khỏi hàng chờ"}</button></div>
      </div></AiDialog>}
    {dialog?.kind === "admit" && <AiDialog titleId="eao-admit-title" title="Nhận người đầu hàng chờ vào chương trình?" onCancel={closeDialog} lock={busy}>
      <div className="eao-dlg">
        <p>{dialog.program.counts.active >= dialog.program.capacity
          ? `Đã đủ ${dialog.program.capacity} chỗ: hệ thống thêm 1 chỗ (thành ${dialog.program.capacity + 1}) rồi nhận người đầu hàng chờ.`
          : "Còn chỗ trống: người đầu hàng chờ được nhận ngay."}</p>
        <p className="eao-muted">Hệ thống nhận người đứng đầu hàng chờ lúc bấm. Nếu hàng chờ vừa đổi, người được nhận có thể khác người đang hiện trên màn.</p>
        {dialogError && <p className="owner-error" role="alert">{dialogError}</p>}
        <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={closeDialog}>Hủy</button>
          {/* The server admits whoever heads the waitlist when it runs (a learner leaving does not bump the revision), so the
              success line names the member the server returned, never the row the dialog was opened from. */}
          <button type="button" className="owner-primary" disabled={busy} onClick={() => void run({ action: "early_access_admit_from_waitlist", programId: dialog.program.id, expectedRevision: dialog.program.revision },
            dialog.program.counts.active, data => {
              const change = readOwnerMemberChange(data);
              return change ? `Đã nhận ${memberCode(change.member.member_id)} vào chương trình.` : null;
            })}>{busy ? "Đang nhận…" : "Nhận vào"}</button></div>
      </div></AiDialog>}
  </section>;
}

function ProgramDetail({ detail, tab, setTab, leftFilter, setLeftFilter, busy, onDialog, copying, onCopy }: {
  detail: OwnerProgramDetail; tab: MemberTab; setTab: (t: MemberTab) => void;
  leftFilter: "all" | "withdrawn" | "removed"; setLeftFilter: (f: "all" | "withdrawn" | "removed") => void;
  busy: boolean; onDialog: (d: Dialog) => void; copying: string | null; onCopy: (m: OwnerMember) => void;
}) {
  const p = detail.program;
  const now = Date.now();
  const editable = canEdit(p);
  const full = p.counts.active >= p.capacity;
  const withdrawn = detail.left.filter(m => m.status === "withdrawn");
  const removed = detail.left.filter(m => m.status === "removed");
  const leftShown = leftFilter === "all" ? detail.left : leftFilter === "withdrawn" ? withdrawn : removed;
  const percent = p.capacity > 0 ? Math.min(100, Math.round((p.counts.active / p.capacity) * 100)) : 0;
  const tabs: { id: MemberTab; label: string }[] = [
    { id: "active", label: `Đang tham gia (${detail.active.length})` }, { id: "waitlist", label: `Hàng chờ (${detail.waitlist.length})` },
    { id: "left", label: `Đã rời (${detail.left.length})` }, { id: "audit", label: "Nhật ký" },
  ];
  // "Chép email" sits with the contact it copies; without consent it stays visible but disabled, with the reason under it.
  const copyButton = (m: OwnerMember) => {
    const blocked = memberCopyBlocked(m);
    const why = `eao-copy-why-${m.member_id}`;
    return <>
      {blocked && <span id={why}>{blocked}</span>}
      <button type="button" className="eao-copy" disabled={busy || blocked !== null} aria-describedby={blocked ? why : undefined}
        onClick={() => onCopy(m)}>{copying === m.member_id ? CONTACT_COPY_TEXT.busy : CONTACT_COPY_TEXT.button}</button>
    </>;
  };
  const contact = (m: OwnerMember) => (m.allow_contact
    ? <span className="eao-contact"><span>Cho phép liên hệ</span>{m.display_name && <span>{m.display_name}</span>}{m.email && <span className="eao-email">{m.email}</span>}{copyButton(m)}</span>
    : <span className="eao-contact">{copyButton(m)}</span>);

  return <article className="eao-program" aria-labelledby="eao-program-title">
    <header className="eao-program-head">
      <div>
        <span className={`eao-pill is-${programTone(p)}`}>{programStateLine(p)}</span>
        <h3 id="eao-program-title">{p.title}</h3>
        <p className="eao-muted">Tính năng: {FEATURE_LABEL} · mở {vnDay(p.opens_at)} – đóng {vnDay(p.closes_at)} (giờ Việt Nam) · điều khoản dùng thử sớm phiên bản {p.consent_text_version} · sửa lần {p.revision}</p>
      </div>
      <div className="eao-actions">
        {editable && <button type="button" disabled={busy} onClick={() => onDialog({ kind: "form", mode: "edit", program: p })}>Sửa</button>}
        {canAddSeats(p) && <button type="button" disabled={busy} onClick={() => onDialog({ kind: "seats", program: p })}>Thêm chỗ</button>}
        {canClose(p) && <button type="button" className="ai-btn-danger" disabled={busy} onClick={() => onDialog({ kind: "close", program: p })}>Đóng chương trình</button>}
        {canReopen(p, now) && <button type="button" disabled={busy} onClick={() => onDialog({ kind: "reopen", program: p })}>Mở lại</button>}
        {needsNewWave(p, now) && <button type="button" className="owner-primary" disabled={busy} onClick={() => onDialog({ kind: "form", mode: "wave", program: p })}>Tạo đợt mới từ chương trình này</button>}
      </div>
    </header>

    {p.status === "closed" && <p className="eao-note is-off">Đã đóng {vnDayTime(p.closed_at ?? p.closes_at)} · {p.counts.active} người đã tham gia · {p.counts.waitlist} người chưa tới lượt.</p>}
    {p.state === "ended" && <p className="eao-note is-off">Đã qua ngày đóng {vnDayTime(p.closes_at)}: không nhận đăng ký mới và không sửa được nữa. Muốn tiếp tục thì tạo đợt mới.</p>}

    <div className="eao-meter">
      <p><strong>{p.counts.active} / {p.capacity}</strong> chỗ đã nhận</p>
      <div className="eao-bar" role="img" aria-label={`${p.counts.active} trên ${p.capacity} chỗ đã nhận`}><span style={{ width: `${percent}%` }} /></div>
      {full && editable && <p className="eao-muted">Đã nhận đủ {p.counts.active}/{p.capacity} chỗ. Người đăng ký mới vào hàng chờ theo thứ tự. Thêm chỗ thì hệ thống tự nhận người đầu hàng chờ.</p>}
      <dl className="eao-kv">
        <div><dt>Hàng chờ</dt><dd>{p.counts.waitlist}</dd></div>
        <div><dt>Đã rút lui</dt><dd>{withdrawn.length}</dd></div>
        <div><dt>Owner đã rút ra</dt><dd>{removed.length}</dd></div>
      </dl>
    </div>

    <nav className="eao-subtabs" aria-label="Thành viên và nhật ký">{tabs.map(t => <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>)}</nav>
    <p className="eao-muted">{EA_COPY.retention}</p>
    {(tab === "active" || tab === "waitlist") && <p className="eao-muted">{CONTACT_COPY_TEXT.logNote}</p>}

    {tab === "active" && (detail.active.length === 0 ? <p className="eao-muted">Chưa có ai đang tham gia.</p>
      : <table className="eao-table"><caption className="eao-sr">Đang tham gia</caption>
        <thead><tr><th scope="col">Tài khoản</th><th scope="col">Liên hệ</th><th scope="col">Đăng ký lúc</th><th scope="col">Nhận chỗ lúc</th><th scope="col">Cách nhận</th><th scope="col">Trạng thái</th>{editable && <th scope="col">Việc</th>}</tr></thead>
        <tbody>{detail.active.map(m => <tr key={m.member_id}>
          <th scope="row" data-label="Tài khoản">{memberCode(m.member_id)}</th>
          <td data-label="Liên hệ">{contact(m)}</td>
          <td data-label="Đăng ký lúc">{vnDayTime(m.joined_at)}</td>
          <td data-label="Nhận chỗ lúc">{vnDayTime(m.admitted_at)}</td>
          <td data-label="Cách nhận">{m.admit_source ? ADMIT_SOURCE_LABEL[m.admit_source] : "—"}</td>
          <td data-label="Trạng thái">{MEMBER_STATUS_LABEL[m.status]}</td>
          {editable && <td data-label="Việc"><button type="button" className="ai-btn-danger" disabled={busy} onClick={() => onDialog({ kind: "remove", program: p, member: m })}>Rút khỏi chương trình…</button></td>}
        </tr>)}</tbody></table>)}

    {tab === "waitlist" && (detail.waitlist.length === 0 ? <p className="eao-muted">Hàng chờ trống.</p>
      : <table className="eao-table"><caption className="eao-sr">Hàng chờ theo thứ tự</caption>
        <thead><tr><th scope="col">#</th><th scope="col">Tài khoản</th><th scope="col">Liên hệ</th><th scope="col">Vào hàng chờ lúc</th>{editable && <th scope="col">Việc</th>}</tr></thead>
        <tbody>{detail.waitlist.map((m, index) => <tr key={m.member_id}>
          <td data-label="#">{m.waitlist_position ?? index + 1}</td>
          <th scope="row" data-label="Tài khoản">{memberCode(m.member_id)}</th>
          <td data-label="Liên hệ">{contact(m)}</td>
          <td data-label="Vào hàng chờ lúc">{vnDayTime(m.joined_at)}</td>
          {editable && <td data-label="Việc"><span className="eao-row-actions">
            {index === 0 && <button type="button" disabled={busy || (full && p.capacity >= 500)} onClick={() => onDialog({ kind: "admit", program: p })}>{full ? "Nhận vào (thêm 1 chỗ)…" : "Nhận vào…"}</button>}
            <button type="button" className="ai-btn-danger" disabled={busy} onClick={() => onDialog({ kind: "drop", program: p, member: m })}>Bỏ khỏi hàng chờ…</button>
          </span></td>}
        </tr>)}</tbody></table>)}

    {tab === "left" && <>
      <div className="eao-chips" role="group" aria-label="Lọc người đã rời">
        <button type="button" aria-pressed={leftFilter === "all"} onClick={() => setLeftFilter("all")}>Tất cả ({detail.left.length})</button>
        <button type="button" aria-pressed={leftFilter === "withdrawn"} onClick={() => setLeftFilter("withdrawn")}>Đã rút lui ({withdrawn.length})</button>
        <button type="button" aria-pressed={leftFilter === "removed"} onClick={() => setLeftFilter("removed")}>Owner đã rút ra ({removed.length})</button>
      </div>
      {leftShown.length === 0 ? <p className="eao-muted">Không có ai trong nhóm này.</p>
        : <table className="eao-table"><caption className="eao-sr">Đã rời</caption>
          <thead><tr><th scope="col">Tài khoản</th><th scope="col">Trạng thái</th><th scope="col">Rời lúc</th><th scope="col">Đăng ký lại</th></tr></thead>
          <tbody>{leftShown.map(m => <tr key={m.member_id}>
            <th scope="row" data-label="Tài khoản">{memberCode(m.member_id)}</th>
            <td data-label="Trạng thái">{MEMBER_STATUS_LABEL[m.status]}{m.status === "removed" && m.removed_reason ? ` · lý do: ${REMOVE_REASON_LABEL[m.removed_reason] ?? "khác"}` : ""}</td>
            <td data-label="Rời lúc">{vnDayTime(m.ended_at)}</td>
            <td data-label="Đăng ký lại">{m.blocked_reenroll ? <span className="eao-pill is-off">{BLOCKED_LABEL}</span> : "Được đăng ký lại"}</td>
          </tr>)}</tbody></table>}
      <p className="eao-muted">Chặn gắn với mã tài khoản nên tài khoản mới vẫn đăng ký được.</p>
    </>}

    {tab === "audit" && <>
      <p className="eao-muted">Ghi lại: ai tạo hoặc sửa, lúc nào, giá trị trước và sau. Mỗi lần lưu tăng số lần sửa; hai người sửa cùng lúc thì người lưu sau được báo để tải lại.</p>
      {detail.audit.length === 0 ? <p className="eao-muted">Chưa có dòng nhật ký nào.</p>
        : <ol className="eao-audit" aria-label="Nhật ký, mới nhất ở trên">{detail.audit.map(a => <li key={a.id}>{auditLine(a)}</li>)}</ol>}
      {detail.audit.length >= 50 && <p className="eao-muted">Hiện 50 dòng mới nhất.</p>}
    </>}
  </article>;
}

function ProgramFormDialog({ mode, program, busy, error, onCancel, onSubmit }: {
  mode: "create" | "edit" | "wave"; program: OwnerProgram | null; busy: boolean; error: string;
  onCancel: () => void; onSubmit: (value: { title: string; capacity: number; opensAt: string; closesAt: string }, status: "draft" | "open") => void;
}) {
  const editing = mode === "edit" && program !== null;
  const locked = editing && program !== null && opensAtLocked(program);
  const [form, setForm] = useState<ProgramFormInput>(() => ({
    title: program ? program.title : "",
    capacity: program && mode === "wave" ? String(program.capacity) : "",
    opensAt: editing && program ? toVnInput(program.opens_at) : "",
    closesAt: editing && program ? toVnInput(program.closes_at) : "",
  }));
  const [errors, setErrors] = useState<ProgramFormErrors>({});
  const set = (key: keyof ProgramFormInput, value: string) => setForm(f => ({ ...f, [key]: value }));

  const submit = (status: "draft" | "open") => (event?: FormEvent) => {
    event?.preventDefault();
    const checked = validateProgramForm(form, Date.now(), { checkCapacity: !editing });
    if (!checked.ok) { setErrors(checked.errors); return; }
    setErrors({});
    const value = { ...checked.value };
    // Unchanged dates go back exactly as the server sent them (the field keeps minutes only).
    if (editing && program) {
      if (locked || form.opensAt === toVnInput(program.opens_at)) value.opensAt = program.opens_at;
      if (form.closesAt === toVnInput(program.closes_at)) value.closesAt = program.closes_at;
    }
    onSubmit(value, status);
  };
  const title = editing ? "Sửa chương trình" : mode === "wave" ? "Tạo đợt mới từ chương trình này" : "Tạo chương trình dùng thử sớm";
  const fieldError = (key: keyof ProgramFormErrors) => (errors[key] ? <span className="eao-field-error" id={`eao-err-${key}`}>{errors[key]}</span> : null);
  const described = (key: keyof ProgramFormErrors, hint?: string) => [errors[key] ? `eao-err-${key}` : "", hint ?? ""].filter(Boolean).join(" ") || undefined;
  const keepOpen = editing && program?.status === "open";

  return <AiDialog titleId="eao-form-title" title={title} onCancel={onCancel} lock={busy} wide>
    <form className="eao-dlg eao-form" noValidate onSubmit={submit(keepOpen ? "open" : "draft")}>
      <label className="eao-field">Tên chương trình (học viên thấy)
        <input type="text" value={form.title} maxLength={120} disabled={busy} aria-invalid={!!errors.title} aria-describedby={described("title")}
          onChange={e => set("title", e.target.value)} />{fieldError("title")}</label>
      <fieldset className="eao-field eao-fieldset"><legend>Tính năng</legend>
        <label className="eao-check"><input type="radio" name="eao-feature" checked readOnly disabled={busy} /> {FEATURE_LABEL}</label>
        <small>Danh sách cố định do hệ thống cung cấp; không gõ tự do.</small></fieldset>
      {editing && program
        ? <p className="eao-field">Số chỗ<span className="eao-muted">{program.capacity} chỗ · đổi bằng nút “Thêm chỗ”.</span></p>
        : <label className="eao-field">Số chỗ
          <input type="number" inputMode="numeric" min={1} max={500} step={1} value={form.capacity} disabled={busy} aria-invalid={!!errors.capacity}
            aria-describedby={described("capacity")} onChange={e => set("capacity", e.target.value)} />{fieldError("capacity")}</label>}
      <div className="eao-dates">
        <label className="eao-field">Mở đăng ký từ
          <input type="datetime-local" value={form.opensAt} disabled={busy || locked} aria-invalid={!!errors.opensAt} aria-describedby={described("opensAt", "eao-date-hint")}
            onChange={e => set("opensAt", e.target.value)} />{fieldError("opensAt")}</label>
        <label className="eao-field">Đóng lúc
          <input type="datetime-local" required value={form.closesAt} disabled={busy} aria-invalid={!!errors.closesAt} aria-describedby={described("closesAt", "eao-date-hint")}
            onChange={e => set("closesAt", e.target.value)} />{fieldError("closesAt")}</label>
      </div>
      <small className="eao-muted" id="eao-date-hint">Giờ Việt Nam. Ngày đóng bắt buộc và không quá 90 ngày sau ngày mở.{locked ? " Chương trình đã mở nên ngày mở giữ nguyên." : ""}</small>
      <div className="eao-field"><span>Điều khoản dùng thử sớm</span><span className="eao-muted">Phiên bản {editing && program ? program.consent_text_version : DTS_VERSION}</span>
        <small>Đổi phiên bản điều khoản thì người đang tham gia được hỏi lại ở lần mở app sau.</small></div>
      {error && <p className="owner-error" role="alert">{error}</p>}
      <div className="ai-dialog-actions">
        <button type="button" data-safe disabled={busy} onClick={onCancel}>Hủy</button>
        {keepOpen
          ? <button type="submit" className="owner-primary" disabled={busy}>{busy ? "Đang lưu…" : "Lưu"}</button>
          : <>
            <button type="submit" disabled={busy}>{busy ? "Đang lưu…" : "Lưu nháp"}</button>
            <button type="button" className="owner-primary" disabled={busy} onClick={() => submit("open")()}>{busy ? "Đang lưu…" : "Lưu và mở đăng ký"}</button>
          </>}
      </div>
    </form>
  </AiDialog>;
}

function SeatsDialog({ program, busy, error, onCancel, onSubmit }: {
  program: OwnerProgram; busy: boolean; error: string; onCancel: () => void; onSubmit: (delta: number) => void;
}) {
  const [raw, setRaw] = useState("1");
  const delta = validateSeatDelta(raw, program.capacity);
  const admitted = delta ? seatsAdmitted(program, delta) : 0;
  const max = 500 - program.capacity;
  return <AiDialog titleId="eao-seats-title" title="Thêm chỗ" onCancel={onCancel} lock={busy}>
    <form className="eao-dlg" noValidate onSubmit={event => { event.preventDefault(); if (delta) onSubmit(delta); }}>
      <p>Hiện có {program.capacity} chỗ, {program.counts.active} người đang tham gia, {program.counts.waitlist} người đang chờ.</p>
      <label className="eao-field">Số chỗ thêm
        <input type="number" inputMode="numeric" min={1} max={max} step={1} value={raw} disabled={busy} aria-invalid={delta === null}
          aria-describedby="eao-seats-hint" onChange={e => setRaw(e.target.value)} /></label>
      <p id="eao-seats-hint" className={delta === null ? "eao-field-error" : "eao-muted"} role="status">{delta === null
        ? `Nhập số từ 1 đến ${max}. Số chỗ từ 1 đến 500.`
        : admitted > 0 ? `Thêm ${delta} chỗ: ${admitted} người đầu hàng chờ sẽ được nhận ngay.` : `Thêm ${delta} chỗ: thành ${program.capacity + delta} chỗ.`}</p>
      {error && <p className="owner-error" role="alert">{error}</p>}
      <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={onCancel}>Hủy</button>
        <button type="submit" className="owner-primary" disabled={busy || delta === null}>{busy ? "Đang lưu…" : "Thêm chỗ"}</button></div>
    </form>
  </AiDialog>;
}

function RemoveDialog({ member, busy, error, onCancel, onSubmit }: {
  member: OwnerMember; busy: boolean; error: string; onCancel: () => void; onSubmit: (reason: EarlyAccessRemoveReason, block: boolean) => void;
}) {
  const [reason, setReason] = useState<EarlyAccessRemoveReason | "">("");
  const [block, setBlock] = useState(false);
  const [missing, setMissing] = useState(false);
  return <AiDialog titleId="eao-remove-title" title={`Rút ${memberCode(member.member_id)} khỏi chương trình?`} onCancel={onCancel} lock={busy}>
    <form className="eao-dlg" noValidate onSubmit={event => { event.preventDefault(); if (!reason) { setMissing(true); return; } onSubmit(reason, block); }}>
      <label className="eao-field">Lý do (bắt buộc, chỉ Owner thấy)
        <select value={reason} disabled={busy} aria-invalid={missing && !reason} aria-describedby={missing && !reason ? "eao-reason-error" : undefined}
          onChange={e => { setReason(e.target.value as EarlyAccessRemoveReason | ""); setMissing(false); }}>
          <option value="">Chọn lý do</option>
          {REMOVE_REASON_ORDER.map(r => <option key={r} value={r}>{REMOVE_REASON_LABEL[r]}</option>)}
        </select>
        {missing && !reason && <span className="eao-field-error" id="eao-reason-error">{EA_COPY.reason}</span>}</label>
      <p className="eao-note is-info">Người này không còn thấy tính năng từ lần mở app sau. Chỗ trống được tự chuyển cho người đầu hàng chờ. Học viên thấy “Bạn không còn trong chương trình”, không thấy lý do.</p>
      <label className="eao-check"><input type="checkbox" checked={block} disabled={busy} onChange={e => setBlock(e.target.checked)} />
        <span>Không cho người này đăng ký lại chương trình này (mặc định tắt)</span></label>
      <small className="eao-muted">{BLOCK_NOTE}</small>
      <small className="eao-muted">Không xóa dòng: đổi trạng thái sang “Owner đã rút ra”, giữ nhật ký.</small>
      {error && <p className="owner-error" role="alert">{error}</p>}
      <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={onCancel}>Hủy</button>
        <button type="submit" className="ai-danger" disabled={busy}>{busy ? "Đang rút…" : "Rút khỏi chương trình"}</button></div>
    </form>
  </AiDialog>;
}
