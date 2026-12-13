import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useControlPlane } from "./useControlPlane";
import {
  EMPTY_LINE, FILTER_LABEL, SNAPSHOT_NOT_SYNCED, globalBody, lessonState, matchesFilter, missingText, nudges, parsePoolRead, poolMessage, regionBadge, regionCounts,
  regionLine, runOnce, setBody, snapshotSynced, type LessonRow, type LessonState, type PendingGuard, type PoolFilter, type PoolMessage, type PoolRead,
} from "./chutPool";
import "./owner-ai.css";
import "./owner-ai-catalog.css";
import "./owner-chut-pool.css";

// Board "CL4-Kho-bai-cho-Chut" (Owner approved 14/12/2026). The Owner switches approved video lessons on or off for Chút, one version at a
// time, and switches the whole pool on or off ("Chút dùng kho bài", default off). One action at a time, never resent automatically; after
// any failure the list is read again so the switches show the server's state. A switch rebuilds the public file; if that did not
// succeed the screen says so and offers "Cập nhật bản công khai". Giảng viên không thấy màn này.

type Load = { state: "loading" } | { state: "denied" } | { state: "error" } | { state: "ready"; read: PoolRead; lessons: LessonRow[] };
const STATE_TEXT: Readonly<Record<LessonState, { text: string; tone: string }>> = {
  not_approved: { text: "Chưa duyệt", tone: "off" }, missing: { text: "Thiếu nhãn", tone: "soon" }, on: { text: "Đang bật", tone: "ok" },
  new_version: { text: "Đã tắt: có phiên bản mới", tone: "soon" }, ready: { text: "Đủ nhãn, chưa bật", tone: "wait" }, off: { text: "Tắt", tone: "off" },
};

export default function ChutPoolPanel({ userId }: { userId: string }) {
  const { invoke } = useControlPlane(userId);
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [filter, setFilter] = useState<PoolFilter>("all");
  const [message, setMessage] = useState<PoolMessage | null>(null);
  const [needSync, setNeedSync] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef<PendingGuard>({ busy: false });
  const generation = useRef(0);

  const read = useCallback(async (quiet = false) => {
    const tick = ++generation.current;
    if (!quiet) setLoad({ state: "loading" });
    const [pool, list] = await Promise.all([invoke({ action: "read_chut_pool" }), invoke({ action: "list_content" })]);
    if (tick !== generation.current || pool.code === "stale") return;
    if (pool.code === "owner_access_required" || list.code === "owner_access_required") { setLoad({ state: "denied" }); return; }
    const parsed = pool.code ? null : parsePoolRead(pool.data);
    const items = list.data && Array.isArray((list.data as { items?: unknown }).items) ? (list.data as { items: LessonRow[] }).items : null;
    if (!parsed || !items) { setLoad({ state: "error" }); return; }
    setLoad({ state: "ready", read: parsed, lessons: items.filter(i => i && i.kind === "video_lesson") });
  }, [invoke]);
  useEffect(() => { void read(); }, [read]);

  const act = async (body: Record<string, unknown>) => {
    const outcome = await runOnce(pending.current, async () => {
      setBusy(true); setMessage(null);
      try {
        const result = await invoke(body);
        if (result.code === "stale") return;
        if (result.code) { setMessage(poolMessage(result.code)); setNeedSync(false); }
        else if (!snapshotSynced(result.data?.snapshotSynced)) { setMessage(SNAPSHOT_NOT_SYNCED); setNeedSync(true); }
        else setNeedSync(false);
        await read(true);
      } finally { setBusy(false); }
    });
    void outcome;
  };
  const sync = async () => {
    await runOnce(pending.current, async () => {
      setBusy(true);
      try {
        const result = await invoke({ action: "sync_content_snapshot" });
        if (result.code || result.data?.synced !== true) setMessage({ tone: "error", title: "Chưa cập nhật được bản công khai.", body: "Thử lại sau ít phút." });
        else { setMessage({ tone: "info", title: "Đã cập nhật bản công khai.", body: "Học viên thấy trạng thái mới trong khoảng một phút." }); setNeedSync(false); }
      } finally { setBusy(false); }
    });
  };

  const ready = load.state === "ready" ? load : null;
  const rows = useMemo(() => ready ? ready.lessons.map(lesson => ({ lesson, state: lessonState(lesson, ready.read) })).filter(r => matchesFilter(r.state, filter)) : [], [ready, filter]);
  const counts = ready ? regionCounts(ready.read) : [];
  const todo = ready ? nudges(ready.lessons, ready.read) : null;
  const anyOn = counts.some(c => c.count > 0);

  if (load.state === "loading") return <p role="status">Đang mở kho bài cho Chút…</p>;
  if (load.state === "denied") return <section className="owner-state-card"><h2>Không có quyền.</h2><p>Chỉ Owner mở được màn này.</p></section>;
  if (load.state === "error" || !ready || !todo) return <section className="owner-state-card"><h2>Không đọc được kho bài.</h2><p>Công tắc chưa đổi.</p><button type="button" className="ai-btn" onClick={() => void read()}>Thử lại</button></section>;

  return <section className="aic ocp" aria-label="Kho bài cho Chút">
    <header className="aic-head"><div><h2>Kho bài cho Chút</h2>
      <p className="ocp-lead">Chút (luật, không AI) chọn bài theo vùng từ các bài công khai, đủ 4 nhãn bắt buộc và do bạn bật. Nhãn là lời giảng viên khai: xem video đối chiếu (nhất là “không nằm sàn”) rồi mới bật.</p></div></header>

    {message && <div className={`aic-msg${message.tone === "info" ? " is-info" : ""}`} role={message.tone === "info" ? "status" : "alert"}><p><b>{message.title}</b> {message.body}</p>
      {needSync && <button type="button" className="ai-btn" disabled={busy} onClick={() => void sync()}>Cập nhật bản công khai</button>}
      <button type="button" className="ai-btn" onClick={() => setMessage(null)}>Đóng</button></div>}

    <div className="ocp-global ai-switch-row"><div><h3>Chút dùng kho bài</h3>
      <p>{ready.read.global ? "Bật: vùng có từ 3 bài trong kho sẽ lấy bài từ kho; vùng còn lại vẫn dùng danh sách cố định." : "Tắt: Chút chỉ dùng 15 bài cố định như hiện nay, bất kể các bài đã bật bên dưới. Mặc định tắt."}</p></div>
      <button type="button" role="switch" aria-checked={ready.read.global} className="ai-switch aic-switch" aria-label="Chút dùng kho bài" aria-disabled={busy || undefined}
        onClick={() => { if (!busy) void act(globalBody(!ready.read.global)); }}><span aria-hidden="true" /><b>{ready.read.global ? "Bật" : "Tắt"}</b></button></div>

    <ul className="ocp-regions" aria-label="Số bài đang bật theo vùng">{counts.map(c => <li key={c.id}><b>{c.label}</b><span>{regionLine(c)}</span>
      <span className={`aic-st is-${c.enough ? "ok" : "off"}`}>{regionBadge(c)}</span></li>)}</ul>
    <p className="ocp-note">Một bài tính vào mọi vùng bài đó khai. Kho chỉ đếm bài đang công khai, đủ nhãn và đã bật; bài bị gỡ khỏi Khám phá tự rời kho.{!anyOn && ` ${EMPTY_LINE}`}</p>

    {(todo.ready > 0 || todo.newVersion > 0 || todo.thin.length > 0) && <div className="ocp-todo"><h3>Việc của tôi</h3><ul>
      {todo.ready > 0 && <li><b>{todo.ready} bài đủ nhãn, chưa bật cho Chút.</b> Xem từng bài và bật nếu hợp. <button type="button" className="ai-btn" onClick={() => setFilter("ready")}>Xem danh sách</button></li>}
      {todo.newVersion > 0 && <li><b>{todo.newVersion} bài đã bật nhưng giảng viên vừa sửa.</b> Công tắc đã tắt, cần xem lại nhãn phiên bản mới. <button type="button" className="ai-btn" onClick={() => setFilter("ready")}>Xem danh sách</button></li>}
      {todo.thin.length > 0 && todo.thin.length < 4 && <li><b>{todo.thin.join(" và ")} còn mỏng.</b> Cần thêm bài đủ nhãn ở các vùng này để Chút dùng kho.</li>}
    </ul></div>}

    <div className="aic-filters" role="group" aria-label="Lọc danh sách bài">{(Object.keys(FILTER_LABEL) as PoolFilter[]).map(f =>
      <button key={f} type="button" className="ai-btn" aria-pressed={filter === f} onClick={() => setFilter(f)}>{FILTER_LABEL[f]}</button>)}</div>
    <p className="ocp-note">Không có nút “bật tất cả”: mỗi bài một lần xem và một lần bật, vì nhãn an toàn là lời khai.</p>

    {rows.length === 0 ? <div className="aic-empty"><p>Không có bài nào trong bộ lọc này.</p></div> :
      <div className="aic-table-wrap"><table className="aic-table"><thead><tr><th>Bài</th><th>Trạng thái</th><th>Cho Chút dùng bài này</th></tr></thead>
        <tbody>{rows.map(({ lesson, state }) => {
          const switchable = state === "on" || state === "ready" || state === "new_version";
          const on = state === "on";
          return <tr key={lesson.item_id}>
            <td data-label="Bài">{lesson.title}<small>{state === "missing" ? `Chưa bật được: bài còn thiếu nhãn ${missingText(lesson)}.` : state === "new_version" ? "Đã tắt vì bài có phiên bản mới. Xem lại nhãn của phiên bản mới rồi bật lại nếu hợp." : on ? "Áp dụng cho phiên bản đã duyệt hiện tại." : ""}</small></td>
            <td data-label="Trạng thái"><span className={`aic-st is-${STATE_TEXT[state].tone}`}>{STATE_TEXT[state].text}</span></td>
            <td data-label="Cho Chút dùng bài này"><button type="button" role="switch" aria-checked={on} className="ai-switch aic-switch" aria-label={`Cho Chút dùng: ${lesson.title}`}
              disabled={!switchable} aria-disabled={busy || undefined} onClick={() => { if (!busy && lesson.approved_seq !== null) void act(setBody(lesson.item_id, lesson.approved_seq, !on)); }}>
              <span aria-hidden="true" /><b>{on ? "Bật" : "Tắt"}</b></button></td>
          </tr>;
        })}</tbody></table></div>}
    {ready.read.truncated && <p className="ocp-note">Danh sách công tắc dài hơn 500 dòng; chỉ hiện 500 dòng đầu.</p>}
    <p className="ocp-note">Giảng viên không thấy màn này. Tắt công tắc: bài rời khỏi kho ở lần cập nhật bản công khai kế tiếp (hệ thống tự cập nhật sau mỗi lần bạn đổi).</p>
  </section>;
}
