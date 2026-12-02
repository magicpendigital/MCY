import { useEffect, useMemo, useRef, useState } from "react";
import { VIS_DAILY_LIMIT, courseMembers, fallOffAfterHide, forecastShow, hideCandidates, lessonsOfCourse, overLimit, showCandidates, toTargets, visCountConfirmed, visReceiptMatches, visSummary, type VisMode, type VisRow, type VisTrack } from "./bulkVisibility";

// Owner bulk "bật hiển thị" (plan 2026-12-02-bulk-visibility.md). Each item is written with its own audited `set_visibility` call, one at a time,
// with the public snapshot rebuilt ONCE at the end (`deferSnapshot` + `sync_content_snapshot`). The first call the server does not confirm stops the batch;
// nothing is retried. Approval never shows anything: this is the separate, Owner-only step, and "lên app" is only a forecast until the list is read again.
type Run = (body: Record<string, unknown>, write: boolean) => Promise<Record<string, unknown> | null>;
type Row = VisRow & { author_kind: "teacher" | "mcy"; author_label: string | null };
export const BULK_VISIBILITY_DAILY_LIMIT = VIS_DAILY_LIMIT;

export function BulkVisibilityPanel({ rows, track, run, lastError, disabled, onOpen, onDone }: {
  rows: Row[]; track: Map<string, VisTrack> | null; run: Run; lastError: () => string; disabled: boolean; onOpen: (itemId: string) => void;
  onDone: (message: string, stopped: boolean) => void | Promise<void>;
}) {
  const [mode, setMode] = useState<VisMode>("show");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [typed, setTyped] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [working, setWorking] = useState(false);
  const [progress, setProgress] = useState("");
  const [result, setResult] = useState("");
  const [notOnApp, setNotOnApp] = useState<{ id: string; title: string; reason: string }[]>([]);
  const [snapshotFailed, setSnapshotFailed] = useState(false);
  const guard = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const members = useMemo(() => track ? courseMembers(track, rows) : new Map<string, string[]>(), [track, rows]);
  const showList = useMemo(() => showCandidates(rows, track), [rows, track]);
  const hideList = useMemo(() => hideCandidates(rows, track), [rows, track]);
  const list: (Row & { shown_seq?: number })[] = mode === "show" ? showList : hideList;
  const chosen = list.filter(r => picked.has(r.item_id));
  const targets = useMemo(() => toTargets(mode, chosen), [mode, chosen]);
  const forecast = useMemo(() => {
    if (!track || mode !== "show") return new Map<string, { onApp: boolean; reason: string }>();
    return new Map(forecastShow(targets, rows, track, members).map(f => [f.item_id, f]));
  }, [mode, targets, rows, track, members]);
  const fallOff = useMemo(() => track && mode === "hide" && targets.length > 0 ? fallOffAfterHide(targets, rows, track, members) : [], [mode, targets, rows, track, members]);
  const titles = useMemo(() => new Map(rows.map(r => [r.item_id, r.title])), [rows]);
  const countOk = visCountConfirmed(typed, chosen.length);
  const willApp = [...forecast.values()].filter(f => f.onApp).length;
  const reset = () => { setConfirm(false); setTyped(""); };

  const toggle = (r: Row, on: boolean) => {
    setPicked(p => {
      const n = new Set(p);
      if (on) { n.add(r.item_id); if (mode === "show" && r.kind === "course_group") lessonsOfCourse(r.item_id, showList, members).forEach(id => n.add(id)); }
      else n.delete(r.item_id);
      return n;
    });
    reset();
  };

  const syncSnapshot = async (): Promise<boolean> => {
    const data = await run({ action: "sync_content_snapshot" }, false);
    return data?.synced === true;
  };

  const send = async () => {
    if (guard.current || !countOk || targets.length === 0 || !track) return;
    guard.current = true; setWorking(true); setConfirm(false); setResult(""); setNotOnApp([]); setSnapshotFailed(false);
    const visible = mode === "show";
    const plan = targets.slice();
    const predicted = visible ? forecastShow(plan, rows, track, members) : [];
    const written: string[] = [];
    let stopTitle = "", reason = "", snapshot: boolean | null = null;
    try {
      for (const t of plan) {
        if (!alive.current) { stopTitle = t.title; reason = "màn hình đã đóng."; break; }
        setProgress(`Đang ghi ${written.length + 1}/${plan.length}: ${t.title}`);
        const data = await run({ action: "set_visibility", itemId: t.item_id, seq: t.seq, visible, deferSnapshot: true }, true);
        if (!data) { const why = lastError(); stopTitle = t.title; reason = `máy chủ chưa xác nhận${why ? ` (${why})` : " (xem thông báo ở trên)"}.`; break; }
        if (!visReceiptMatches(data.receipt, t, visible)) { stopTitle = t.title; reason = "biên nhận không khớp mục đã gửi."; break; }
        written.push(t.item_id);
      }
      if (written.length > 0) { setProgress("Đang dựng bản công khai một lần cho cả lô…"); snapshot = await syncSnapshot(); }
    } finally {
      guard.current = false;
      if (alive.current) { setWorking(false); setProgress(""); setTyped(""); }
    }
    const done = new Set(written);
    const flags = predicted.filter(f => done.has(f.item_id));
    const off = flags.filter(f => !f.onApp);
    const message = visSummary({ mode, done: written.length, total: plan.length, stopTitle, reason, onApp: flags.length - off.length, notOnApp: off.length, snapshot });
    if (alive.current) {
      setResult(message); setSnapshotFailed(snapshot === false);
      setNotOnApp(off.map(f => ({ id: f.item_id, title: titles.get(f.item_id) ?? f.item_id, reason: f.reason })));
      setPicked(p => { const n = new Set(p); written.forEach(id => n.delete(id)); return n; });
    }
    await onDone(message, Boolean(stopTitle));
  };

  const retrySnapshot = async () => {
    if (guard.current) return;
    guard.current = true; setWorking(true);
    const ok = await syncSnapshot();
    guard.current = false;
    if (!alive.current) return;
    setWorking(false); setSnapshotFailed(!ok);
    setResult(ok ? "Bản công khai cho học viên đã cập nhật; app thấy thay đổi ở lần mở sau." : "Vẫn chưa dựng được bản công khai nên học viên chưa thấy thay đổi. Thử lại sau; trạng thái từng mục đã ghi không mất.");
  };

  const lock = disabled || working;
  const verbNow = mode === "show" ? "Bật" : "Tắt";
  return <section className="owner-hub-share owner-hub-bulk owner-bulk-review owner-bulk-visibility" aria-label="Bật hiển thị hàng loạt">
    <div className="owner-vis-head"><h3>Bật hiển thị hàng loạt</h3>
      <span className="owner-vis-modes" role="group" aria-label="Chế độ">
        <button type="button" aria-pressed={mode === "show"} disabled={lock} onClick={() => { setMode("show"); setPicked(new Set()); reset(); }}>Bật</button>
        <button type="button" aria-pressed={mode === "hide"} disabled={lock} onClick={() => { setMode("hide"); setPicked(new Set()); reset(); }}>Tắt</button>
      </span></div>
    <p className="owner-hub-note">Duyệt chưa làm nội dung hiện lên app; ở đây bạn bật hiển thị cho nhiều mục đã duyệt cùng lúc. Mỗi mục vẫn có <b>một dòng nhật ký riêng mang tên bạn</b>. Tối đa {BULK_VISIBILITY_DAILY_LIMIT} thay đổi hiển thị mỗi 24 giờ cho cả tài khoản (dùng chung với lưu cấu hình hiển thị); máy chủ không báo số còn lại nên việc ghi dừng ngay khi chạm giới hạn. Bản công khai cho học viên chỉ dựng một lần cuối lô. Bài video chỉ tới app khi nằm trong một khóa đang bật, và khóa chỉ tới app khi có ít nhất một bài đang bật.</p>
    {!track ? <p className="owner-hub-note" role="note">Máy chủ này chưa cho biết bài nào đang hiển thị nên chưa thể lập danh sách. Dùng nút bật/tắt ở từng mục.</p>
      : list.length === 0 ? <p className="owner-hub-note">{mode === "show" ? "Không có bài video hoặc khóa nào đã duyệt mà chưa bật hiển thị." : "Không có bài video hoặc khóa nào đang hiển thị."}</p> : <>
      <label className="owner-hub-legacy-all"><input type="checkbox" disabled={lock} checked={chosen.length === list.length} onChange={e => { setPicked(e.target.checked ? new Set(list.map(r => r.item_id)) : new Set()); reset(); }} /><span>Chọn tất cả ({chosen.length}/{list.length})</span></label>
      <ul className="owner-bulk-review-list" aria-label={mode === "show" ? "Mục đã duyệt chưa bật hiển thị" : "Mục đang hiển thị"}>{list.map(r => {
        const f = forecast.get(r.item_id);
        return <li key={r.item_id}>
          <label><input type="checkbox" aria-label={`${verbNow} ${r.title}`} disabled={lock} checked={picked.has(r.item_id)} onChange={e => toggle(r, e.target.checked)} />
            <span><strong>{r.title}</strong> <small>{r.kind === "course_group" ? "Khóa" : "Bài video"} · {r.author_kind === "mcy" ? "MCY biên soạn" : (r.author_label ?? "Giảng viên")} · {mode === "show" ? `bản ${r.approved_seq} đã duyệt` : `đang hiển thị bản ${r.shown_seq}`}</small>
              {f && <small className={`owner-vis-reason ${f.onApp ? "is-ok" : "is-warn"}`}>{f.reason}</small>}</span></label>
          <button type="button" disabled={lock} onClick={() => onOpen(r.item_id)}>Xem</button>
        </li>;
      })}</ul>
      {mode === "show" && chosen.length > 0 && <p className="owner-hub-note" role="note">Dự báo: {willApp}/{chosen.length} mục sẽ lên app. Chọn một khóa sẽ chọn kèm các bài đã duyệt của khóa; bạn bỏ chọn được từng bài. Máy chủ vẫn là nơi quyết định, kết quả thật thấy ở mục "Cần Owner xử lý" sau khi tải lại.</p>}
      {mode === "hide" && fallOff.length > 0 && <p className="owner-inline-warning" role="note">Tắt các mục này cũng làm {fallOff.length} mục khác rời app vì mất khóa hoặc bài đi kèm: {fallOff.slice(0, 5).map(id => titles.get(id) ?? id).join(", ")}{fallOff.length > 5 ? ", …" : ""}. Chúng vẫn đang bật và lên app lại khi khóa/bài kèm theo được bật.</p>}
      {overLimit(chosen.length) && <p className="owner-inline-warning" role="note">Bạn chọn {chosen.length} mục, nhiều hơn {BULK_VISIBILITY_DAILY_LIMIT} thay đổi tối đa mỗi 24 giờ. Máy chủ sẽ từ chối khi quá giới hạn và việc ghi dừng lại; phần còn lại làm tiếp sau.</p>}
      {!confirm && <button type="button" className="owner-primary" disabled={lock || chosen.length === 0} onClick={() => setConfirm(true)}>{verbNow} hiển thị {chosen.length} mục đã chọn</button>}
      {confirm && <div role="alertdialog" aria-label="Xác nhận bật hiển thị hàng loạt">
        <p><strong>{verbNow} hiển thị cho {chosen.length} mục?</strong> Mỗi mục có một dòng nhật ký riêng mang tên bạn. {mode === "show" ? "Học viên sẽ thấy các mục lên app ở lần mở sau." : "Các mục rời app ở lần mở sau của học viên."} Có thể làm ngược lại từng mục, nhưng không có nút "hủy cả lô".</p>
        <label className="owner-field">Gõ lại số lượng ({chosen.length}) để xác nhận<input inputMode="numeric" autoComplete="off" value={typed} onChange={e => setTyped(e.target.value)} /></label>
        <button type="button" className="owner-primary" disabled={working || !countOk} onClick={() => void send()}>Xác nhận {verbNow.toLowerCase()} {chosen.length} mục</button> <button type="button" disabled={working} onClick={reset}>Hủy</button>
      </div>}
    </>}
    {progress && <p role="status">{progress}</p>}
    {result && <p className="owner-success" role="status">{result}</p>}
    {notOnApp.length > 0 && <ul className="owner-vis-notonapp" aria-label="Đã bật nhưng chưa lên app">{notOnApp.map(n => <li key={n.id}><strong>{n.title}</strong> <small>{n.reason}</small></li>)}</ul>}
    {snapshotFailed && <button type="button" disabled={lock} onClick={() => void retrySnapshot()}>Thử dựng lại bản công khai</button>}
  </section>;
}
