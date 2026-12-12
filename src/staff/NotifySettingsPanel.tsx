import { lazy, Suspense, useEffect, useState } from "react";
import { useControlPlane } from "./useControlPlane";
import { readNotifySettings, saveNotifySettings, type NotifySettings } from "../backend/notificationsClient";
import { parseDailyLimit } from "../notifications/notifyView";
import "./owner.css";
import "./owner-early-access.css";
import "./owner-live.css";
import "./staff-notifications.css";

// LC1a Owner "Thông báo lớp" (board "LC1 Giảng viên · Owner", Owner screen): the switch private.mcy_notify_settings.in_app_enabled
// and the per-person daily limit, saved through owner-control-plane notify_settings_set with the revision read (a concurrent change is
// PT409 -> "tải lại"). The server writes the audit row. The consent version is sent back unchanged (not editable here).
// The board's limit range "1 tới 1000" is replaced by the server's 1..50 (NHÁP). Email (LC1b) is not shown.
const StaffNotificationsPanel = lazy(() => import("./StaffNotificationsPanel"));

type View = { kind: "loading" } | { kind: "forbidden" } | { kind: "off" } | { kind: "error" } | { kind: "ready"; settings: NotifySettings };

export default function NotifySettingsPanel({ userId }: { userId: string }) {
  const { invoke } = useControlPlane(userId);
  const [view, setView] = useState<View>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [enabled, setEnabled] = useState(false);
  const [limit, setLimit] = useState("10");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "conflict" | "error"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    void readNotifySettings(invoke).then(result => {
      if (!active) return;
      if (result.status !== "ok") { setView({ kind: result.status === "forbidden" ? "forbidden" : result.status === "off" ? "off" : "error" }); return; }
      setView({ kind: "ready", settings: result.settings });
      setEnabled(result.settings.inAppEnabled);
      setLimit(String(Math.min(result.settings.inAppDailyPerUser, 50)));
    });
    return () => { active = false; };
  }, [invoke, attempt]);

  if (view.kind === "forbidden") return null;
  const parsedLimit = parseDailyLimit(limit);
  const settings = view.kind === "ready" ? view.settings : null;
  const changed = !!settings && (enabled !== settings.inAppEnabled || parsedLimit !== settings.inAppDailyPerUser);
  const reload = () => { setNotice(null); setView({ kind: "loading" }); setAttempt(v => v + 1); };
  const save = async () => {
    if (!settings || busy) return;
    if (parsedLimit === null) { setNotice({ tone: "error", text: "Hạn mức phải từ 1 tới 50." }); return; } // NHÁP (board: 1 tới 1000; server allows 1..50)
    setBusy(true);
    setNotice(null);
    const result = await saveNotifySettings(invoke, { inAppEnabled: enabled, inAppDailyPerUser: parsedLimit, consentVersion: settings.consentVersion }, settings.revision);
    setBusy(false);
    if (result.status === "ok") {
      setView({ kind: "ready", settings: result.value });
      setEnabled(result.value.inAppEnabled);
      setLimit(String(result.value.inAppDailyPerUser));
      setNotice({ tone: "ok", text: result.value.inAppEnabled ? "Đã lưu. Thông báo trong app đang bật." : "Đã lưu. Thông báo trong app đang tắt." }); // NHÁP
      return;
    }
    if (result.status === "stale") { setNotice({ tone: "conflict", text: "Quy tắc vừa được sửa ở nơi khác. Tải lại để xem bản mới nhất." }); return; } // NHÁP
    if (result.status === "invalid") { setNotice({ tone: "error", text: "Hạn mức phải từ 1 tới 50." }); return; } // NHÁP
    if (result.status === "forbidden") { setView({ kind: "forbidden" }); return; }
    setNotice({ tone: "error", text: "Chưa lưu được. Kiểm tra kết nối rồi thử lại." }); // NHÁP
  };

  return <>
    <section className="owner-panel eao lco nsp" aria-label="Thông báo lớp" data-testid="notify-settings-panel">
      <div className="owner-panel-heading"><div><span className="owner-kicker">LỚP TRỰC TUYẾN</span><h2>Thông báo lớp</h2>{/* NHÁP: kicker, title and every label of this panel */}</div>
        <div className="eao-actions"><button type="button" disabled={view.kind === "loading" || busy} onClick={reload}>Tải lại</button></div></div>
      {view.kind === "loading" && <p className="eao-muted">Đang tải…</p>}
      {view.kind === "off" && <p className="eao-note is-off">Lớp trực tuyến chưa mở trên máy chủ này nên chưa chỉnh được thông báo lớp.</p>}{/* NHÁP */}
      {view.kind === "error" && <div className="owner-error eao-retry" role="alert"><span>Chưa tải được quy tắc thông báo. Kiểm tra kết nối rồi thử lại.</span><button type="button" onClick={reload}>Thử lại</button></div>}{/* NHÁP */}
      {notice && <p className={notice.tone === "ok" ? "eao-note is-ok" : notice.tone === "conflict" ? "eao-note is-conflict" : "owner-error"} role={notice.tone === "ok" ? "status" : "alert"}>
        {notice.text}{notice.tone === "conflict" && <> <button type="button" onClick={reload}>Tải lại</button></>}</p>}
      {settings && <>
        <div className="nsp-row">
          <p><strong id="nsp-switch-label">Thông báo trong app</strong></p>
          <button type="button" className={enabled ? "owner-primary nsp-toggle" : "nsp-toggle"} aria-pressed={enabled} aria-labelledby="nsp-switch-label nsp-switch-state" disabled={busy} onClick={() => setEnabled(value => !value)}>
            <span id="nsp-switch-state">{enabled ? "Bật" : "Tắt"}</span></button>
          <p className="eao-muted">Chuông cho học viên, giảng viên, Owner. Tắt = ẩn chuông lớp, không tạo mục mới.</p>{/* NHÁP */}
          {!settings.liveEnabled && <p className="eao-muted">Lớp trực tuyến đang tắt: chuông chỉ hiện khi cả hai cùng bật.</p>}{/* NHÁP */}
        </div>
        <div className="nsp-row">
          <label className="eao-field nsp-limit" htmlFor="nsp-limit">Mục mới trong app<small>mỗi người mỗi ngày; quá thì gộp</small>
            <input id="nsp-limit" type="number" inputMode="numeric" min={1} max={50} step={1} value={limit} aria-invalid={parsedLimit === null} disabled={busy} onChange={event => setLimit(event.target.value)} /></label>
        </div>
        <p className="eao-muted">Nếu có người vừa sửa cùng lúc, màn này báo để bạn tải lại trước khi lưu. Mọi thay đổi đều được ghi nhật ký.</p>{/* NHÁP (review L7: no technical code) */}
        <div className="nsp-actions"><button type="button" className="owner-primary" disabled={busy || !changed} onClick={() => { void save(); }}>{busy ? "Đang lưu…" : "Lưu quy tắc"}</button>{/* NHÁP */}</div>
      </>}
    </section>
    {settings?.inAppEnabled && <Suspense fallback={null}><StaffNotificationsPanel key={userId} userId={userId} role="owner" /></Suspense>}
  </>;
}
