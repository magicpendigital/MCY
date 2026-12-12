import { useRef, useState } from "react";
import { AiDialog } from "./AiDialog";
import type { ControlPlaneResult } from "./useControlPlane";
import { COPY, proposalErrorView, readProposalSettings, settingsBody, writeAnswerCode, type ProposalSettings } from "./liveProposalsStaff";

// LC2 part 2: the Owner's switch for private.mcy_live_settings.teacher_proposals_enabled (Edge action live_proposals_settings_set).
// Not on board LC2-Tao-lop: built on the LC0 "Lớp trực tuyến: đang bật / Tắt" pattern (lco-switch + confirm dialog). Every visible
// string here is NHÁP until the Owner approves it. Kept in its own file so other live-class work can change the LC0 panel freely.

const online = () => typeof navigator === "undefined" || navigator.onLine !== false;

export default function LiveProposalsSwitch({ settings, invoke, disabled, onDone }: {
  settings: ProposalSettings;
  invoke: (body: Record<string, unknown>) => Promise<ControlPlaneResult>;
  disabled?: boolean;
  /** After a write (or a conflict): the text to show and whether the list must be read again. */
  onDone: (tone: "ok" | "conflict", text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const busyRef = useRef(false);
  const on = settings.teacher_proposals_enabled;
  const close = () => { if (!busyRef.current) { setOpen(false); setError(""); } };

  async function save() {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setError("");
    const answer = await invoke(settingsBody(settings));
    const res = { ...answer, code: writeAnswerCode(answer) };
    busyRef.current = false; setBusy(false);
    if (res.code === "stale") return;
    if (res.code) {
      const view = proposalErrorView(res.code, { online: online(), role: "owner" });
      if (view.reload || view.forbidden || view.off) { setOpen(false); onDone("conflict", view.message); return; }
      setError(view.message);
      return;
    }
    const saved = readProposalSettings(res.data);
    setOpen(false);
    if (!saved) { onDone("conflict", COPY.ownerClosed); return; }
    onDone("ok", saved.teacher_proposals_enabled ? "Đã bật đề xuất lớp cho giảng viên." /* NHÁP */ : "Đã tắt đề xuất lớp cho giảng viên." /* NHÁP */);
  }

  return <>
    <div className="lco-switch">
      <p><strong>Giảng viên đề xuất lớp: {on ? "đang bật" : "đang tắt"}</strong>{/* NHÁP */}</p>
      <button type="button" className={on ? "ai-btn-danger" : "owner-primary"} disabled={disabled || busy}
        aria-label={on ? "Tắt đề xuất lớp của giảng viên" /* NHÁP */ : "Bật đề xuất lớp của giảng viên" /* NHÁP */}
        onClick={() => { setError(""); setOpen(true); }}>{on ? "Tắt" /* NHÁP */ : "Bật" /* NHÁP */}</button>
      <p className="eao-muted">{on ? COPY.switchOn : COPY.switchOff}{!settings.live_enabled ? ` ${COPY.switchNeedsLive}` : ""}</p>
    </div>
    {open && <AiDialog titleId="lcp-switch-title" title={on ? "Tắt đề xuất lớp của giảng viên?" /* NHÁP */ : "Bật đề xuất lớp của giảng viên?" /* NHÁP */}
      onCancel={close} lock={busy}>
      <div className="eao-dlg">
        <p>{on ? COPY.switchConfirmOff : COPY.switchConfirmOn}</p>
        {error && <p className="owner-error" role="alert">{error}</p>}
        <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={close}>Hủy{/* NHÁP */}</button>
          <button type="button" className={on ? "ai-danger" : "owner-primary"} disabled={busy} onClick={() => void save()}>
            {busy ? "Đang lưu…" : on ? "Tắt" /* NHÁP */ : "Bật" /* NHÁP */}</button></div>
      </div></AiDialog>}
  </>;
}
