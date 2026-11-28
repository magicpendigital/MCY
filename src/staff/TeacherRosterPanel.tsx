import { useEffect, useState } from "react";
import { getAccountBoundSupabaseClient } from "../backend/supabase";

// W2 (Owner 28/11, Q5): the Owner's teacher list. Read-only. The server re-checks the Owner, masks every email
// (first letter and domain only) and returns no address for pending invitations, which only exist as hashes.
type Teacher = { user_id: string; label: string | null; email_masked: string | null; verified: boolean; profile_active: boolean; role_active: boolean; since: string | null; lessons: number; courses: number; waiting: number };
type Invite = { created_at: string; expires_at: string; expired: boolean; delivery_state: string };
type State = { kind: "loading" } | { kind: "missing" } | { kind: "error" } | { kind: "ready"; teachers: Teacher[]; invites: Invite[] };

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

export default function TeacherRosterPanel({ userId }: { userId: string }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    setState({ kind: "loading" });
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
        </li>)}</ul>}
      <h3>Lời mời đang chờ ({pending.length})</h3>
      {state.invites.length === 0 ? <p>Không có lời mời nào trong 30 ngày qua.</p>
        : <ul className="owner-roster-list" aria-label="Lời mời trong 30 ngày">{state.invites.map((i, n) => <li key={`${i.created_at}-${n}`}>
          <span>Mời ngày {day(i.created_at)} · {i.expired ? "đã hết hạn" : `hạn đến ${day(i.expires_at)}`} · {deliveryLabel[i.delivery_state] ?? i.delivery_state}</span>
        </li>)}</ul>}
    </>}
  </section>;
}
