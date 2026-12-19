import { useCallback, useEffect, useRef, useState } from "react";
import { AiDialog } from "./AiDialog";
import { useControlPlane } from "./useControlPlane";
import {
  DEFAULT_RANGE, EVENT_LABEL, EVENT_ORDER, PLATFORM_LABEL, PLATFORM_ORDER, PURGE_PHRASE, RANGE_OPTIONS, SOURCE_LABEL, anyComplement, capReached, clockText,
  configGetBody, configSetBody, figureText, hiddenReason, lessonRows, measureMessage, numberText, parseSetAnswer, parseState, parseSummary, parseVersions,
  percentText, phraseMatches, purgeBody, shownRate, summaryBody, summaryEmpty, type Cohort, type MeasureMessage, type MeasureRange, type MeasureState,
  type MeasureSummary,
} from "./measureOwner";
import "./owner-ai.css";
import "./owner-ai-catalog.css";
import "./owner-measure.css";

// Board "P1b-Do-luong-man-Owner" (Owner approved 18/12/2026). Counts from devices that agreed; no name, email, check-in content, body
// region or lesson. The switch and the accepted consent versions are the Owner's; a rate is shown only when the server sent one and its
// own denominator reaches 10 ("chưa đủ để kết luận" otherwise). A figure the server hid (fewer than 10 devices behind it, or hidden so
// that such a figure cannot be found by subtraction) arrives as null and reads "ít hơn 10" or "ẩn"; it is never shown or summed as 0. One action at a time; after any failure the state is read again.
// Giảng viên không thấy tab này. No CSV export.

type Load = { state: "loading" } | { state: "denied" } | { state: "error" } | { state: "ready"; data: MeasureState };
type Sum = { state: "loading" } | { state: "error" } | { state: "ready"; data: MeasureSummary };
type Dialog = null | "enable" | "versions" | "purge";
const SMALL = "chưa đủ để kết luận";

export default function MeasureOwnerPanel({ userId }: { userId: string }) {
  const { invoke } = useControlPlane(userId);
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [sum, setSum] = useState<Sum>({ state: "loading" });
  const [range, setRange] = useState<MeasureRange>(DEFAULT_RANGE);
  const [message, setMessage] = useState<MeasureMessage | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const configTick = useRef(0);
  const sumTick = useRef(0);

  const readConfig = useCallback(async (quiet = false) => {
    const tick = ++configTick.current;
    if (!quiet) setLoad({ state: "loading" });
    const result = await invoke(configGetBody());
    if (tick !== configTick.current || result.code === "stale") return;
    if (result.code === "owner_access_required") { setLoad({ state: "denied" }); return; }
    const parsed = result.code ? null : parseState(result.data);
    setLoad(parsed ? { state: "ready", data: parsed } : { state: "error" });
  }, [invoke]);

  const readSummary = useCallback(async (days: MeasureRange) => {
    const tick = ++sumTick.current;
    setSum({ state: "loading" });
    const result = await invoke(summaryBody(days));
    if (tick !== sumTick.current || result.code === "stale") return;
    if (result.code === "owner_access_required") { setLoad({ state: "denied" }); return; }
    const parsed = result.code ? null : parseSummary(result.data);
    setSum(parsed ? { state: "ready", data: parsed } : { state: "error" });
  }, [invoke]);

  useEffect(() => { void readConfig(); }, [readConfig]);
  useEffect(() => { void readSummary(range); }, [readSummary, range]);

  /** One request at a time; never resent automatically. */
  const once = async (task: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true; setBusy(true); setMessage(null);
    try { await task(); } finally { pending.current = false; setBusy(false); }
  };

  const save = (state: MeasureState, enabled: boolean, versions: string[]) => once(async () => {
    const result = await invoke(configSetBody(state.config, enabled, versions));
    if (result.code === "stale") return;
    const next = result.code ? null : parseSetAnswer(result.data, state);
    if (!next) {
      setMessage(measureMessage(result.code));
      if (result.code === "owner_access_required") { setLoad({ state: "denied" }); return; }
      await readConfig(true);
      return;
    }
    setLoad({ state: "ready", data: next });
    setDialog(null);
    const switched = enabled !== state.config.enabled;
    setMessage({ tone: "info", title: switched ? (enabled ? "Đã bật thu số đo." : "Đã tắt thu số đo.") : "Đã lưu danh sách bản chữ.",
      body: switched && enabled ? "Máy chủ nhận số đo từ máy gửi đúng bản chữ trong danh sách." : switched ? "Máy chủ không ghi số mới; số cũ vẫn xem được." : "" });
    await readConfig(true);
  });

  const purge = (typed: string) => once(async () => {
    const body = purgeBody(typed);
    if (!body) { setMessage(measureMessage("confirmation_required")); return; }
    const result = await invoke(body);
    if (result.code === "stale") return;
    const data = result.data as { deletedEvents?: unknown; deletedInstalls?: unknown } | null;
    if (result.code || !data || typeof data.deletedEvents !== "number" || typeof data.deletedInstalls !== "number") {
      setMessage(measureMessage(result.code));
      if (result.code === "owner_access_required") setLoad({ state: "denied" });
      return;
    }
    setDialog(null);
    setMessage({ tone: "info", title: `Đã xóa mọi số đo lúc ${clockText(new Date())}.`,
      body: `Đã xóa ${numberText(data.deletedEvents)} sự kiện và ${numberText(data.deletedInstalls)} mã máy. Công tắc thu giữ nguyên.` });
    await readConfig(true);
    await readSummary(range);
  });

  if (load.state === "loading") return <p role="status">Đang mở số đo…</p>;
  if (load.state === "denied") return <section className="owner-state-card"><h2>Chỉ Owner xem số đo.</h2><p>Tài khoản này không có quyền.</p></section>;
  if (load.state === "error") return <section className="owner-state-card"><h2>Chưa tải được số đo.</h2><p>Công tắc chưa đổi.</p><button type="button" className="ai-btn" onClick={() => void readConfig()}>Thử lại</button></section>;

  const state = load.data;
  const { config, counts, limits } = state;
  const versions = config.acceptedVersions;
  const cap = capReached(state);
  const canEnable = versions.length > 0;

  return <section className="aic oms" aria-label="Đo lường ẩn danh">
    <header className="aic-head"><div><h2>Đo lường ẩn danh</h2>
      <p className="oms-lead">Số đếm tổng hợp từ máy đã đồng ý. Không có tên, email, nội dung check-in, vùng cơ thể hay bài cụ thể.</p></div></header>

    {message && <div className={`aic-msg${message.tone === "info" ? " is-info" : ""}`} role={message.tone === "info" ? "status" : "alert"}>
      <p><b>{message.title}</b>{message.body && ` ${message.body}`}</p><button type="button" className="ai-btn" onClick={() => setMessage(null)}>Đóng</button></div>}

    <div className="oms-cards">
      <div className="oms-card ai-switch-row"><div><h3>Đang thu số đo</h3>
        <p>Tắt thì máy chủ không ghi gì; học viên vẫn xóa được số của mình.</p>
        {!config.enabled && !canEnable && <p className="oms-note">Thêm ít nhất một bản chữ đồng ý trước khi bật.</p>}</div>
        <button type="button" role="switch" aria-checked={config.enabled} className="ai-switch aic-switch" aria-label="Đang thu số đo"
          disabled={!config.enabled && !canEnable} aria-disabled={busy || undefined}
          onClick={() => { if (busy) return; if (config.enabled) void save(state, false, versions); else if (canEnable) setDialog("enable"); }}>
          <span aria-hidden="true" /><b>{config.enabled ? "Bật" : "Tắt"}</b></button></div>

      <div className="oms-card"><h3>Bản chữ đồng ý được nhận</h3>
        {versions.length ? <ul className="oms-versions">{versions.map(v => <li key={v}><code>{v}</code></li>)}</ul>
          : <p>Chưa có bản chữ nào. Máy chủ không nhận số đo nào.</p>}
        <button type="button" className="ai-btn" disabled={busy} onClick={() => setDialog("versions")}>Sửa danh sách</button></div>
    </div>

    {config.enabled && !canEnable && <div className="aic-msg" role="alert"><p><b>Đang bật nhưng danh sách bản chữ trống.</b> Máy chủ từ chối mọi số đo (lỗi 409) và học viên bị hỏi lại đồng ý. Thêm bản chữ hoặc tắt thu.</p></div>}
    {!config.enabled && <p className="oms-banner" role="status">Đang tắt thu số đo. Số cũ vẫn xem được; không có số mới.</p>}
    {cap && <p className="oms-banner is-warn" role="status">{cap === "events" ? "Hôm nay máy chủ đã đủ số sự kiện tối đa nên ngừng nhận đến hết ngày. Số hôm nay có thể thiếu."
      : "Hôm nay máy chủ đã đủ số máy mới tối đa nên không nhận thêm máy mới đến hết ngày. Số hôm nay có thể thiếu."}</p>}
    <p className="oms-note">Giới hạn máy chủ: {numberText(limits.eventsPerDay)} sự kiện mỗi ngày, {numberText(limits.newInstallsPerDay)} máy mới mỗi ngày, {numberText(limits.eventsPerInstallPerDay)} sự kiện mỗi máy mỗi ngày; số đo giữ {limits.retentionDays} ngày. Hôm nay: {numberText(counts.eventsToday)} sự kiện, {numberText(counts.newInstallsToday)} máy mới. Đang lưu: {numberText(counts.events)} sự kiện từ {numberText(counts.installs)} mã máy.</p>

    <div className="aic-filters" role="group" aria-label="Khoảng thời gian">{RANGE_OPTIONS.map(d =>
      <button key={d} type="button" className="ai-btn" aria-pressed={range === d} onClick={() => setRange(d)}>{d} ngày</button>)}</div>

    {sum.state === "loading" ? <div className="oms-skeleton" role="status" aria-label="Đang tải số đo"><span /><span /><span /></div>
      : sum.state === "error" ? <div className="aic-msg" role="alert"><p><b>Chưa tải được số đo.</b> Thử lại.</p><button type="button" className="ai-btn" onClick={() => void readSummary(range)}>Thử lại</button></div>
      : summaryEmpty(sum.data) ? <div className="aic-empty"><p>Chưa có số đo nào. Có thể thu đang tắt, hoặc chưa ai đồng ý.</p></div>
      : <Summary data={sum.data} />}

    <div className="oms-danger"><h3>Xóa mọi số đo</h3>
      <p>Xóa toàn bộ số đếm và mã máy trên máy chủ. Không hoàn tác. Ghi vào nhật ký, không kèm số liệu của ai.</p>
      <button type="button" className="ai-btn ai-btn-danger" disabled={busy} onClick={() => setDialog("purge")}>Xóa mọi số đo…</button></div>
    <p className="oms-note">Chỉ Owner thấy màn này. Không có xuất tệp.</p>

    {dialog === "enable" && <EnableDialog versions={versions} busy={busy} onCancel={() => setDialog(null)} onConfirm={() => void save(state, true, versions)} />}
    {dialog === "versions" && <VersionsDialog initial={versions} enabled={config.enabled} busy={busy} onCancel={() => setDialog(null)} onSave={list => void save(state, config.enabled, list)} />}
    {dialog === "purge" && <PurgeDialog busy={busy} onCancel={() => setDialog(null)} onConfirm={typed => void purge(typed)} />}
  </section>;
}

function RateLine({ c, path, unit, min, data }: { c: Cohort; path: string; unit: string; min: number; data: MeasureSummary }) {
  const rate = shownRate(c.rate, c.cohort, min);
  const cohort = figureText(c.cohort, hiddenReason(data, `${path}.cohort`));
  // A hidden cohort says only that it is small; its count is then hidden too, and "x trên ít hơn 10" would read oddly.
  if (c.cohort === null) return <><p className="oms-kpi-main">{cohort} {unit}</p><p className="oms-kpi-sub">{SMALL}</p></>;
  return <><p className="oms-kpi-main">{figureText(c.count, hiddenReason(data, `${path}.count`))} trên {cohort} {unit}</p>
    <p className="oms-kpi-sub">{rate === null ? SMALL : percentText(rate)} · n = {cohort}</p></>;
}

function Summary({ data }: { data: MeasureSummary }) {
  const min = data.minSample;
  const checkinRate = shownRate(data.checkin.rate, data.checkin.openInstalls, min);
  const f = (value: number | null, path: string) => figureText(value, hiddenReason(data, path));
  return <div className="oms-summary">
    <ul className="oms-kpis" aria-label="Số chính">
      <li><h3>Máy hoạt động</h3><p className="oms-kpi-main">{f(data.active.installs, "active.installs")} máy</p><p className="oms-kpi-sub">trung bình {data.active.perDay === null ? f(null, "active.perDay") : data.active.perDay.toLocaleString("vi-VN")} máy mỗi ngày</p></li>
      <li><h3>Quay lại ngày +1 (D1)</h3><RateLine c={data.retention.d1} path="retention.d1" unit="máy" min={min} data={data} /></li>
      <li><h3>Quay lại ngày +7 (D7)</h3><RateLine c={data.retention.d7} path="retention.d7" unit="máy" min={min} data={data} /></li>
      <li><h3>Bắt đầu bài ngay ngày đầu</h3><RateLine c={data.retention.activation} path="retention.activation" unit="máy" min={min} data={data} /></li>
    </ul>

    <div className="oms-block"><h3>Bài học: bắt đầu và xem xong, theo lối vào</h3>
      <div className="aic-table-wrap"><table className="aic-table"><thead><tr><th>Lối vào</th><th>Bắt đầu</th><th>Xong</th><th>Tỉ lệ xong</th></tr></thead>
        <tbody>{lessonRows(data).map(row => { const rate = shownRate(row.rate, row.started, min); return <tr key={row.source}>
          <td data-label="Lối vào">{SOURCE_LABEL[row.source] ?? row.source}</td><td data-label="Bắt đầu">{f(row.started, `lessons.${row.source}.started`)}</td>
          <td data-label="Xong">{f(row.completed, `lessons.${row.source}.completed`)}</td><td data-label="Tỉ lệ xong">{rate === null ? <span className="oms-small">{SMALL}</span> : percentText(rate)}</td></tr>; })}</tbody></table></div>
      <p className="oms-note">Đếm theo lượt. Hàng có dưới 10 lượt bắt đầu chỉ hiện số đếm.</p></div>

    <div className="oms-block"><h3>Chương trình 7 ngày: số máy xong từng ngày</h3>
      <ol className="oms-days">{data.programme.map(p => <li key={p.day}><b>Ngày {p.day}</b><span>{f(p.installs, `programme.${p.day}`)} máy</span></li>)}</ol></div>

    <div className="oms-two">
      <div className="oms-block"><h3>Check-in: mở và lưu</h3>
        <p>Mở: {f(data.checkin.opens, "checkin.opens")} lượt từ {f(data.checkin.openInstalls, "checkin.opens")} máy. Lưu: {f(data.checkin.saves, "checkin.saves")} lượt từ {f(data.checkin.saveInstalls, "checkin.saves")} máy.</p>
        <p className="oms-kpi-sub">Máy mở rồi lưu: {checkinRate === null ? SMALL : percentText(checkinRate)} · n = {f(data.checkin.openInstalls, "checkin.opens")}</p>
        <p className="oms-note">Chỉ số máy. Không có nội dung, vùng cơ thể hay cảm nhận.</p></div>
      <div className="oms-block"><h3>Chia sẻ</h3>
        <p>Thẻ: {f(data.share.card, "share.card")} · Lời mời: {f(data.share.invite, "share.invite")}</p>
        <p className="oms-note">Số lần bấm, không biết gửi cho ai.</p></div>
    </div>

    <div className="oms-two">
      <div className="oms-block"><h3>Máy theo nền tảng</h3>
        <ul className="oms-plain">{PLATFORM_ORDER.map(p => <li key={p}>{PLATFORM_LABEL[p]}: {f(data.platforms[p], `platforms.${p}`)} máy</li>)}</ul>
        <p className="oms-note">iOS chưa có bản dựng; luôn 0 cho tới khi có.</p></div>
      <div className="oms-block"><h3>Sự kiện theo loại</h3>
        <ul className="oms-plain">{EVENT_ORDER.map(e => <li key={e}>{EVENT_LABEL[e]}: {f(data.events[e], `events.${e}`)}</li>)}</ul></div>
    </div>

    <p className="oms-note">Từ {data.range.from} đến {data.range.to} (giờ Việt Nam). D1: trong các máy mở app lần đầu ở khoảng này và đã qua ít nhất 2 ngày, bao nhiêu máy mở lại đúng ngày hôm sau. D7: như vậy với ngày thứ 7, chỉ tính máy đã qua ít nhất 8 ngày. Dưới 10 máy (hoặc 10 lượt) chỉ hiện số đếm, không hiện phần trăm. Số nào chỉ có 1 đến 9 máy đứng sau thì hiện "ít hơn 10".</p>
    {anyComplement(data) && <p className="oms-note">"ẩn": số này được giấu thêm để không ai lấy tổng trừ đi các số còn lại mà ra một số "ít hơn 10".</p>}
  </div>;
}

function EnableDialog({ versions, busy, onCancel, onConfirm }: { versions: string[]; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  return <AiDialog titleId="oms-enable-title" title="Bật thu số đo?" onCancel={onCancel} lock={busy}>
    <p>Máy chủ chỉ nhận số đo từ máy gửi đúng một trong các bản chữ đồng ý sau:</p>
    <ul className="oms-versions">{versions.map(v => <li key={v}><code>{v}</code></li>)}</ul>
    <p className="ai-small">Máy gửi bản khác sẽ bị từ chối (lỗi 409) và không ghi gì. Danh sách trống nghĩa là không nhận gì.</p>
    <div className="ai-dialog-actions"><button type="button" className="ai-btn" data-safe disabled={busy} onClick={onCancel}>Hủy</button>
      <button type="button" className="ai-btn" disabled={busy} onClick={onConfirm}>Bật thu</button></div>
  </AiDialog>;
}

function VersionsDialog({ initial, enabled, busy, onCancel, onSave }: { initial: string[]; enabled: boolean; busy: boolean; onCancel: () => void; onSave: (list: string[]) => void }) {
  const [text, setText] = useState(initial.join("\n"));
  const parsed = parseVersions(text);
  const emptyWhileOn = enabled && parsed.ok && parsed.versions.length === 0;
  return <AiDialog titleId="oms-versions-title" title="Bản chữ đồng ý được nhận" onCancel={onCancel} lock={busy}>
    <label className="owner-field">Mỗi dòng một mã bản chữ (tối đa 10)
      <textarea rows={4} value={text} spellCheck={false} autoCapitalize="none" onChange={e => setText(e.target.value)} /></label>
    <p className="ai-small">Bỏ một mã khỏi danh sách thì máy đang dùng bản đó bị từ chối và học viên được hỏi lại đồng ý.</p>
    {!parsed.ok && <p className="owner-error" role="alert">{parsed.error}</p>}
    {emptyWhileOn && <p className="owner-error" role="alert">Đang bật thu: cần giữ ít nhất một bản chữ. Tắt thu trước nếu muốn bỏ hết.</p>}
    <div className="ai-dialog-actions"><button type="button" className="ai-btn" data-safe disabled={busy} onClick={onCancel}>Hủy</button>
      <button type="button" className="ai-btn" disabled={busy || !parsed.ok || emptyWhileOn} onClick={() => { if (parsed.ok && !emptyWhileOn) onSave(parsed.versions); }}>Lưu danh sách</button></div>
  </AiDialog>;
}

function PurgeDialog({ busy, onCancel, onConfirm }: { busy: boolean; onCancel: () => void; onConfirm: (typed: string) => void }) {
  const [typed, setTyped] = useState("");
  const match = phraseMatches(typed);
  return <AiDialog titleId="oms-purge-title" title="Xóa mọi số đo?" onCancel={onCancel} lock={busy} tone="amber">
    <p>Sẽ xóa toàn bộ sự kiện, mã máy và bộ đếm theo ngày trên máy chủ. Học viên không được báo. Không hoàn tác. Công tắc thu và danh sách bản chữ giữ nguyên.</p>
    <label className="owner-field">Gõ cụm sau để xác nhận: {PURGE_PHRASE}
      <input value={typed} autoComplete="off" spellCheck={false} onChange={e => setTyped(e.target.value)} /></label>
    <div className="ai-dialog-actions"><button type="button" className="ai-btn" data-safe disabled={busy} onClick={onCancel}>Hủy</button>
      <button type="button" className="ai-danger" disabled={busy || !match} onClick={() => { if (match) onConfirm(typed); }}>Xóa mọi số đo</button></div>
  </AiDialog>;
}
