import { lazy, Suspense, useEffect, useState } from "react";
import { getAccountBoundSupabaseClient } from "../backend/supabase";
import { listAgreementStatus, type AgreementList } from "./teacherAgreementApi";
import { AgreementRosterLine } from "./TeacherAgreementNotices";
import { useWithdrawalCases, WithdrawalRosterLine } from "./OwnerWithdrawalNotices";

// W2 (Owner 28/11, Q5): the Owner's teacher list. Read-only. The server re-checks the Owner, masks every email
// (first letter and domain only) and returns no address for pending invitations, which only exist as hashes.
type Teacher = { user_id: string; label: string | null; email_masked: string | null; verified: boolean; profile_active: boolean; role_active: boolean; since: string | null; lessons: number; courses: number; waiting: number };
type Invite = { created_at: string; expires_at: string; expired: boolean; delivery_state: string };
type State = { kind: "loading" } | { kind: "missing" } | { kind: "error" } | { kind: "ready"; teachers: Teacher[]; invites: Invite[] };
const TeacherProfileReview = lazy(() => import("./TeacherProfileReview"));
// B10 staff MFA (board C3/C5, Owner 19/12): "Đặt lại xác minh" per teacher and the recent reset log, loaded only when needed.
const StaffMfaResetDialog = lazy(() => import("./StaffMfaGate").then(m => ({ default: m.StaffMfaResetDialog })));
const StaffMfaResetLog = lazy(() => import("./StaffMfaGate").then(m => ({ default: m.StaffMfaResetLog })));

const day = (iso: string | null) => {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
};
const deliveryLabel: Record<string, string> = { ready: "chưa gửi thư", in_progress: "đang gửi thư", sent: "đã gửi thư", uncertain: "chưa rõ thư đã đi hay chưa" };
function roleText(t: Teacher) {
  if (t.role_active && t.profile_active) return "Đang hoạt động";
  if (t.role_active) return "Có quyền, hồ sơ chưa kích hoạt";
  return "Đã kết thúc hoặc chưa có quyền";
}

export default function TeacherRosterPanel({ userId, onOpenWithdrawal }: { userId: string; onOpenWithdrawal?: (caseId: string) => void }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  // Wave B, slice B1: which teachers have a profile version waiting. An older server without profiles answers an error; then no badge.
  const [profileWaiting, setProfileWaiting] = useState<Record<string, number>>({});
  // Teacher media agreement (board TM5): where each teacher stands. An older server answers an error; then no line.
  const [agreements, setAgreements] = useState<AgreementList | null>(null);
  // TM8 column "Việc xem bài" (Owner 21/12): read silently; a failure shows no line.
  const withdrawalCases = useWithdrawalCases(userId, reload);
  const [openTeacher, setOpenTeacher] = useState<string | null>(null);
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [resetLog, setResetLog] = useState(0);
  // Slice B2: how many certificates each teacher has waiting. Same fallback: an older server answers an error, then no badge.
  const [certWaiting, setCertWaiting] = useState<Record<string, number>>({});
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const client = await getAccountBoundSupabaseClient(userId);
        const { data, error } = await client.functions.invoke("owner-control-plane", { body: { action: "owner_certificates_pending" } });
        if (!active || error || !data || !Array.isArray(data.items)) return;
        const next: Record<string, number> = {};
        for (const item of data.items as { teacher_id?: unknown; count?: unknown }[]) if (typeof item.teacher_id === "string" && Number.isInteger(item.count)) next[item.teacher_id] = item.count as number;
        setCertWaiting(next);
      } catch { /* no badge */ }
    })();
    return () => { active = false; };
  }, [userId, reload]);
  // Slice B4: portraits waiting, and approved ones whose public copy did not finish. This call also empties the portrait cleanup queue a little.
  const [portraitWaiting, setPortraitWaiting] = useState<Record<string, "pending" | "unpublished">>({});
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const client = await getAccountBoundSupabaseClient(userId);
        const { data, error } = await client.functions.invoke("owner-control-plane", { body: { action: "owner_portraits_pending" } });
        if (!active || error || !data || !Array.isArray(data.items)) return;
        const next: Record<string, "pending" | "unpublished"> = {};
        for (const item of (Array.isArray(data.unpublished) ? data.unpublished : []) as { teacher_id?: unknown }[]) if (typeof item.teacher_id === "string") next[item.teacher_id] = "unpublished";
        for (const item of data.items as { teacher_id?: unknown }[]) if (typeof item.teacher_id === "string") next[item.teacher_id] = "pending";
        setPortraitWaiting(next);
      } catch { /* no badge */ }
    })();
    return () => { active = false; };
  }, [userId, reload]);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const client = await getAccountBoundSupabaseClient(userId);
        const { data, error } = await client.functions.invoke("owner-control-plane", { body: { action: "owner_profiles_pending" } });
        if (!active || error || !data || !Array.isArray(data.items)) return;
        const next: Record<string, number> = {};
        for (const item of data.items as { teacher_id?: unknown; seq?: unknown }[]) if (typeof item.teacher_id === "string" && Number.isInteger(item.seq)) next[item.teacher_id] = item.seq as number;
        setProfileWaiting(next);
      } catch { /* no badge */ }
    })();
    return () => { active = false; };
  }, [userId, reload]);
  useEffect(() => {
    let active = true;
    void (async () => {
      const result = await listAgreementStatus(userId);
      if (active) setAgreements(result.ok ? result.value : null);
    })();
    return () => { active = false; };
  }, [userId, reload]);
  useEffect(() => {
    let active = true;
    // A refresh after a decision keeps the list (and the open profile with its confirmation) on screen until the new list arrives.
    setState(s => s.kind === "ready" ? s : { kind: "loading" });
    void (async () => {
      try {
        const client = await getAccountBoundSupabaseClient(userId);
        const { data, error } = await client.functions.invoke("owner-control-plane", { body: { action: "teacher_roster" } });
        if (!active) return;
        if (error) {
          let code = "";
          const response = (error as { context?: unknown }).context;
          if (response instanceof Response) { try { code = (await response.clone().json()).error ?? ""; } catch { /* unknown */ } }
          if (active) setState({ kind: code === "invalid_request" ? "missing" : "error" });
          return;
        }
        if (!data || !Array.isArray(data.teachers) || !Array.isArray(data.invites)) { setState({ kind: "missing" }); return; }
        setState({ kind: "ready", teachers: data.teachers as Teacher[], invites: data.invites as Invite[] });
      } catch { if (active) setState({ kind: "error" }); }
    })();
    return () => { active = false; };
  }, [userId, reload]);

  const pending = state.kind === "ready" ? state.invites.filter(i => !i.expired) : [];
  return <section className="owner-panel owner-roster" aria-label="Danh sách giảng viên">
    <div className="owner-panel-heading"><div><span className="owner-kicker">GIẢNG VIÊN</span><h2>Giảng viên</h2>
      <p>Email được che bớt; trang này không có dữ liệu học viên. Lời mời đang chờ chỉ có ngày và hạn, vì máy chủ không giữ địa chỉ email của lời mời.</p></div>
      <div className="owner-hub-actions"><button type="button" disabled={state.kind === "loading"} onClick={() => setReload(v => v + 1)}>Tải lại</button></div></div>
    {state.kind === "loading" && <p role="status">Đang tải danh sách giảng viên…</p>}
    {state.kind === "missing" && <p className="owner-attention-note">Danh sách giảng viên chưa có trên máy chủ này. Ô mời giảng viên vẫn dùng được.</p>}
    {state.kind === "error" && <p className="owner-error" role="alert">Chưa đọc được danh sách giảng viên. Thử tải lại.</p>}
    {state.kind === "ready" && <>
      {state.teachers.length === 0 ? <p>Chưa có giảng viên nào.</p>
        : <ul className="owner-roster-list" aria-label="Giảng viên">{state.teachers.map(t => <li key={t.user_id}>
          <strong>{t.label ?? "Chưa đặt tên hiển thị"}</strong>
          <span>{t.email_masked ?? "—"}{t.verified ? "" : " · email chưa xác minh"} · {roleText(t)} · từ {day(t.since)}</span>
          <span>{t.lessons} bài · {t.courses} khóa{t.waiting > 0 ? ` · ${t.waiting} chờ duyệt` : ""}</span>
          {agreements?.teachers.filter(row => row.user_id === t.user_id).map(row => <AgreementRosterLine key={row.user_id} row={row} currentVersion={agreements.current_version} />)}
          <WithdrawalRosterLine cases={withdrawalCases} teacherId={t.user_id} onOpen={onOpenWithdrawal}
            withdrewA={!!agreements && agreements.teachers.some(row => row.user_id === t.user_id && row.status === "withdrawn_a")} />
          <span className="owner-hub-actions">{profileWaiting[t.user_id] ? <b className="owner-roster-badge">Hồ sơ bản {profileWaiting[t.user_id]} chờ duyệt</b> : null}
            {certWaiting[t.user_id] ? <b className="owner-roster-badge">{certWaiting[t.user_id]} chứng chỉ chờ xem</b> : null}
            {portraitWaiting[t.user_id] ? <b className="owner-roster-badge">{portraitWaiting[t.user_id] === "pending" ? "Ảnh chờ duyệt" : "Ảnh chưa lên trang"}</b> : null}
            <button type="button" aria-expanded={openTeacher === t.user_id} onClick={() => setOpenTeacher(open => open === t.user_id ? null : t.user_id)}>{openTeacher === t.user_id ? "Đóng hồ sơ" : "Xem hồ sơ"}</button>
            {t.role_active && <button type="button" aria-expanded={resetFor === t.user_id} onClick={() => setResetFor(open => open === t.user_id ? null : t.user_id)}>Đặt lại xác minh</button>}</span>
          {resetFor === t.user_id && <Suspense fallback={<p role="status">Đang mở…</p>}><StaffMfaResetDialog userId={userId} targetId={t.user_id}
            targetName={t.label ?? "giảng viên chưa đặt tên"} onClose={() => setResetFor(null)} onDone={() => setResetLog(v => v + 1)} /></Suspense>}
          {openTeacher === t.user_id && <Suspense fallback={<p role="status">Đang mở hồ sơ…</p>}><TeacherProfileReview userId={userId} teacherId={t.user_id}
            label={t.label ?? "Giảng viên chưa đặt tên"} onChanged={() => setReload(v => v + 1)} onClose={() => setOpenTeacher(null)} /></Suspense>}
        </li>)}</ul>}
      {state.teachers.length > 0 && <Suspense fallback={null}><StaffMfaResetLog userId={userId} refresh={resetLog}
        names={Object.fromEntries(state.teachers.map(t => [t.user_id, t.label ?? "giảng viên chưa đặt tên"]))} /></Suspense>}
      <h3>Lời mời đang chờ ({pending.length})</h3>
      {state.invites.length === 0 ? <p>Không có lời mời nào trong 30 ngày qua.</p>
        : <ul className="owner-roster-list" aria-label="Lời mời trong 30 ngày">{state.invites.map((i, n) => <li key={`${i.created_at}-${n}`}>
          <span>Mời ngày {day(i.created_at)} · {i.expired ? "đã hết hạn" : `hạn đến ${day(i.expires_at)}`} · {deliveryLabel[i.delivery_state] ?? i.delivery_state}</span>
        </li>)}</ul>}
    </>}
  </section>;
}
