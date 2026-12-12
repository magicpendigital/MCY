import { useEffect, useRef, useState } from "react";
import { PrivacyToggle } from "../screens/account/PrivacyToggle";
import type { NotifyPrefChoice, NotifyPrefs } from "../backend/notificationsClient";
import { readPrefs, savePrefs } from "./notifyApi";
import "./notifications.css";

// LC1a board 3 "Nhắc tập · nhóm Lớp học" (Owner 5/12): one consent ("Nhắc lịch lớp", purpose notifications, version 0.2) owned by
// AccountDetailScreen, then the class group's three switches saved as server preferences. The switches write only while the consent
// is current both on this device and on the server (consent_current); a stale (0.1) or revoked consent shows them read-only.
// Hidden entirely (renders nothing) when the server says the feature is off, on the Android/iOS apps, or for guests.
// Not shown: the board's "QUA EMAIL" group (LC1b).

type Props = { userId: string; consentCurrent: boolean; consentPending: boolean; onAvailable: (available: boolean) => void };
type View = { kind: "loading" } | { kind: "hidden" } | { kind: "error" } | { kind: "ready"; prefs: NotifyPrefs };

export default function ClassReminderPrefs({ userId, consentCurrent, consentPending, onAvailable }: Props) {
  const [view, setView] = useState<View>({ kind: "loading" });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);
  const account = useRef(userId);
  account.current = userId;
  const available = useRef(onAvailable);
  available.current = onAvailable;

  // Read again when the consent changes so the server's consent_current follows the switch above.
  useEffect(() => {
    let current = true;
    void readPrefs(userId).then(result => {
      if (!current || account.current !== userId) return;
      if (result.status === "ok" && result.prefs.enabled) { setView({ kind: "ready", prefs: result.prefs }); available.current(true); return; }
      if (result.status === "unavailable") { setView(previous => previous.kind === "ready" ? previous : { kind: "error" }); return; }
      setView({ kind: "hidden" });
      available.current(false);
    });
    return () => { current = false; };
  }, [userId, consentCurrent, attempt]);

  if (view.kind === "hidden" || view.kind === "loading") return null;
  if (view.kind === "error") return <div className="mcy-form-error subtle" role="alert">Chưa tải được nhắc lịch lớp. Kiểm tra kết nối rồi thử lại.{/* NHÁP */}<button className="mcy-quiet-link" onClick={() => { setView({ kind: "loading" }); setAttempt(value => value + 1); }}>Thử lại</button></div>;

  const prefs = view.prefs;
  const writable = consentCurrent && prefs.consentCurrent && !consentPending && !saving;
  const change = async (patch: Partial<NotifyPrefChoice>) => {
    if (!writable) return;
    const choice: NotifyPrefChoice = { reminderDay: prefs.reminderDay, accessEnding: prefs.accessEnding, ptLeft: prefs.ptLeft, ...patch };
    const actor = userId;
    setSaving(true);
    setMessage("");
    try {
      const result = await savePrefs(actor, choice, prefs.revision, consentCurrent && prefs.consentCurrent);
      if (account.current !== actor) return;
      if (result.status === "ok") { setView({ kind: "ready", prefs: { ...prefs, ...choice, revision: result.value.revision } }); return; }
      if (result.status === "stale") { setMessage("Lựa chọn vừa được đổi ở nơi khác. Đã tải lại bản mới nhất."); setAttempt(value => value + 1); return; } // NHÁP
      if (result.status === "off") { setView({ kind: "hidden" }); available.current(false); return; }
      setMessage("Chưa lưu được. Kiểm tra kết nối rồi thử lại."); // NHÁP
    } finally {
      if (account.current === actor) setSaving(false);
    }
  };
  const consentNote = !consentCurrent
    ? "Bật “Nhắc lịch lớp” ở trên để nhận các nhắc này." // NHÁP
    : !prefs.consentCurrent ? "Đang xác nhận đồng ý với máy chủ. Thử lại sau ít phút." : ""; // NHÁP
  return <div className="mcy-nf-prefs" data-testid="class-reminder-prefs">
    <span className="mcy-section-label">LỚP HỌC</span>
    {consentNote && <p className="mcy-inline-note" role="status">{consentNote}</p>}
    <PrivacyToggle title="Nhắc 1 ngày trước" detail="Trong app" value={prefs.reminderDay} disabled={!writable} onToggle={value => { void change({ reminderDay: value }); }} />
    <PrivacyToggle title="Sắp hết hạn quyền học" detail="7 ngày trước; PT còn buổi thì thêm 1 ngày" value={prefs.accessEnding} disabled={!writable} onToggle={value => { void change({ accessEnding: value }); }} />
    <PrivacyToggle title="Số buổi PT còn lại" detail="Khi còn 1 buổi và khi dùng hết" value={prefs.ptLeft} disabled={!writable} onToggle={value => { void change({ ptLeft: value }); }} />
    {message && <div className="mcy-form-error subtle" role="alert">{message}</div>}
    <p className="mcy-nf-footnote">Đổi giờ, hủy buổi và xác nhận ghi danh luôn hiện trong app, kể cả khi tắt nhắc.</p>
  </div>;
}
