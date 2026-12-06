import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useControlPlane } from "./useControlPlane";
import { InfoCard } from "./AiInfoCard";
import { AiDialog } from "./AiDialog";
import { formatVnShort } from "./aiOwnerHelpers";
import {
  AI_CATALOG_LIMITS, AI_CATALOG_MAX_ENTRIES, ENERGY_LEVELS, FILTER_LABEL, GUIDANCE_LABEL, INTENTS, KIND_LABEL, LOCALE_LABEL, PACE_LABEL,
  PICKER_REGIONS, REGION_CODE_HINT, REGION_LABEL, SIDE_LABEL, TRUNCATED_MESSAGE, CHUT_NAMES,
  blankDraft, buildEntries, catalogCounts, catalogMessage, draftFromMeta, durationLabelSeconds, floorLabel, formatSeconds, isPaired,
  durationInRange, learnerArea, matchesFilter, metaChips, metaFromDraft, metaLine, parseCatalogRead, regionCodesOf, runOnce, setBody, shortVersion, versionWarning, wouldExceedLimit,
  type CatalogFilter, type CatalogMessage, type CatalogRead, type DetailRegion, type Entry, type LabelDraft, type LessonRow, type PendingGuard, type Side,
} from "./aiCatalog";
import "./owner-ai.css";
import "./owner-ai-catalog.css";

// Board AI10 "Cho AI chọn" (Owner-approved; plan plans/active/2026-12-06-ai-ui-build.md slice U1). The Owner switches reviewed
// lessons and the four Chút sequences on or off for layer 2, one version at a time, with fixed labels only. One action at a time,
// never resent automatically; after any failure the list is read again so the switches show the server's state.

type Load = { state: "loading" } | { state: "denied" } | { state: "error" } | { state: "ready"; read: CatalogRead; lessons: LessonRow[]; shown: Map<string, number | null> | null };
type DialogState = { entry: Entry; duration: { state: "loading" } | { state: "known"; seconds: number } | { state: "unknown" } | { state: "error" } };

function Message({ message, onClose }: { message: CatalogMessage; onClose?: () => void }) {
  return <div className={`aic-msg${message.tone === "info" ? " is-info" : ""}`} role={message.tone === "info" ? "status" : "alert"}>
    <p><b>{message.title}</b> {message.body}</p>
    {onClose && <button type="button" className="ai-btn" onClick={onClose}>Đóng</button>}
  </div>;
}

export default function AiCatalogPanel({ userId }: { userId: string }) {
  const { invoke } = useControlPlane(userId);
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [filter, setFilter] = useState<CatalogFilter>("all");
  const [view, setView] = useState<"list" | "log">("list");
  const [emptyDismissed, setEmptyDismissed] = useState(false);
  const [message, setMessage] = useState<CatalogMessage | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef<PendingGuard>({ busy: false });
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const generation = useRef(0);

  const read = useCallback(async (quiet = false) => {
    const tick = ++generation.current;
    if (!quiet) setLoad({ state: "loading" });
    const [catalog, list, tracking] = await Promise.all([
      invoke({ action: "read_ai_catalog" }), invoke({ action: "list_content" }), invoke({ action: "read_tracking" }),
    ]);
    if (tick !== generation.current || catalog.code === "stale") return;
    if (catalog.code === "owner_access_required" || list.code === "owner_access_required") { setLoad({ state: "denied" }); return; }
    const parsed = catalog.code ? null : parseCatalogRead(catalog.data);
    const items = list.data && Array.isArray((list.data as { items?: unknown }).items) ? (list.data as { items: LessonRow[] }).items : null;
    if (!parsed || !items) { setLoad({ state: "error" }); return; }
    // Tracking is read quietly: without it, a lesson that is on but unused reads "Bật, chưa dùng" without guessing why.
    const trackItems = tracking.data && Array.isArray((tracking.data as { items?: unknown }).items) ? (tracking.data as { items: { item_id?: unknown; shown_seq?: unknown }[] }).items : null;
    const shown = trackItems ? new Map(trackItems.filter(t => typeof t.item_id === "string").map(t => [t.item_id as string, typeof t.shown_seq === "number" ? t.shown_seq : null])) : null;
    setLoad({ state: "ready", read: parsed, lessons: items.filter(i => i && i.kind === "video_lesson"), shown });
  }, [invoke]);

  useEffect(() => { void read(); }, [read]);

  const entries = useMemo(() => load.state === "ready" ? buildEntries(load.read, load.lessons, load.shown) : [], [load]);
  const counts = load.state === "ready" ? catalogCounts(load.read.rows, load.read.chutSequences) : { on: 0, used: 0 };
  const visible = entries.filter(e => matchesFilter(e, filter));
  const warning = versionWarning(entries);

  const send = async (entry: Entry, eligible: boolean, meta: ReturnType<typeof metaFromDraft>, expectedSeconds: number | null): Promise<boolean> => {
    const outcome = await runOnce(pending.current, async () => {
      setBusy(true); setMessage(null);
      try {
        const result = await invoke(setBody(entry, eligible, meta));
        if (result.code === "stale") return false;
        if (result.code) {
          setMessage(catalogMessage(result.code, expectedSeconds));
          if (result.code === "owner_access_required") setLoad({ state: "denied" });
          else await read(true);
          return false;
        }
        const receipt = (result.data as { receipt?: { unchanged?: unknown } } | null)?.receipt;
        if (receipt?.unchanged === true) setMessage(catalogMessage("unchanged"));
        await read(true);
        return true;
      } finally { setBusy(false); }
    });
    if (outcome === "busy") { setMessage({ code: "busy", tone: "info", title: "Đang lưu thao tác trước", body: "Chờ thao tác đó xong rồi bấm lại." }); return false; }
    return outcome;
  };

  const openDialog = async (entry: Entry) => {
    if (load.state !== "ready") return;
    if (!entry.on && wouldExceedLimit(load.read.rows, load.read.chutSequences, entry)) { setMessage(catalogMessage("limit_50")); return; }
    setMessage(null);
    if (entry.kind === "chut_sequence") {
      setDialog({ entry, duration: entry.durationSeconds ? { state: "known", seconds: entry.durationSeconds } : { state: "unknown" } });
      return;
    }
    // A lesson's length is read from the reviewed version itself (read_content), never typed here.
    setDialog({ entry, duration: { state: "loading" } });
    const result = await invoke({ action: "read_content", itemId: entry.itemId, seq: entry.seq });
    if (result.code === "stale") return;
    const payload = (result.data as { version?: { payload?: { durationLabel?: unknown } } } | null)?.version?.payload;
    const seconds = result.code ? null : durationLabelSeconds(payload?.durationLabel);
    setDialog(current => current && current.entry.key === entry.key
      ? { entry, duration: result.code ? { state: "error" } : seconds ? { state: "known", seconds } : { state: "unknown" } } : current);
  };

  // While a save runs the buttons stay focusable (aria-disabled, not disabled), so keyboard focus is not lost; a tap is ignored.
  const toggle = (entry: Entry) => {
    if (busy || !entry.switchable) return;
    if (entry.on) { void send(entry, false, null, null); return; }
    void openDialog(entry);
  };

  if (load.state === "loading") return <section className="owner-panel aic" aria-busy="true"><p role="status">Đang đọc danh sách cho AI chọn…</p></section>;
  if (load.state === "denied") return <section className="owner-panel aic"><Message message={catalogMessage("owner_access_required")} /></section>;
  if (load.state === "error") return <section className="owner-panel aic"><div className="aic-msg" role="alert"><p><b>Chưa đọc được danh sách</b> Không có gì đổi cho học viên.</p><button type="button" className="ai-btn" onClick={() => { void read(); }}>Tải lại</button></div></section>;

  if (view === "log") return <section className="owner-panel aic" aria-labelledby="aic-log-title">
    <div className="aic-head">
      <div><h2 id="aic-log-title">Nhật ký · Cho AI chọn</h2><small className="ai-small">Chỉ đọc · 50 dòng gần nhất · không dữ liệu học viên.</small></div>
      <button type="button" className="ai-btn" onClick={() => setView("list")}>Quay lại danh sách</button>
    </div>
    {load.read.events.length === 0 ? <p className="ai-small">Chưa có thay đổi nào.</p> : <div className="ai-table-wrap"><table className="ai-table aic-table">
      <thead><tr><th scope="col">Lúc</th><th scope="col">Loại</th><th scope="col">Mục</th><th scope="col">Phiên bản</th><th scope="col">Đổi thành</th><th scope="col">Nhãn đã lưu</th></tr></thead>
      <tbody>{load.read.events.map((event, i) => {
        const lesson = event.kind === "video_lesson" ? load.lessons.find(l => l.item_id === event.item_id) : null;
        const seq = event.kind === "video_lesson" ? load.read.rows.find(r => r.kind === "video_lesson" && r.item_id === event.item_id && r.content_version === event.content_version)?.seq ?? null : null;
        const current = event.kind === "chut_sequence" && load.read.chutSequences.some(c => c.id === event.item_id && c.version === event.content_version);
        const name = event.kind === "chut_sequence" ? (CHUT_NAMES[event.item_id] ?? event.item_id).replace(/^Chút · /, "") : lesson?.title ?? event.item_id;
        return <tr key={`${event.at}-${i}`}>
          <td data-label="Lúc">{formatVnShort(event.at)}</td>
          <td data-label="Loại">{KIND_LABEL[event.kind]}</td>
          <td data-label="Mục">{name}</td>
          <td data-label="Phiên bản">{seq ? <>bản {seq} · </> : null}<code>{shortVersion(event.content_version)}</code>{event.kind === "chut_sequence" && !current ? " (cũ)" : ""}</td>
          <td data-label="Đổi thành"><span className={`aic-st ${event.ai_eligible ? "is-ok" : "is-off"}`}>{event.ai_eligible ? "Bật" : "Tắt"}</span></td>
          <td data-label="Nhãn đã lưu">{metaLine(event.meta)}</td>
        </tr>;
      })}</tbody>
    </table></div>}
    <p className="aic-note">Người đổi luôn là Owner (chỉ Owner đổi được), nên trang không hiện tên hay email. Nhật ký không sửa, không xoá được từ đây.</p>
  </section>;

  // An old Chút version that is still on does not count, but its "bật lại" row must stay visible, so it is not the empty state.
  const empty = counts.on === 0 && !warning && !emptyDismissed;
  return <section className="owner-panel aic" aria-labelledby="aic-title">
    <div className="aic-head">
      <div className="aic-title"><h2 id="aic-title">Cho AI chọn</h2>
        <InfoCard label="Cho AI chọn là gì" title="Cho AI chọn là gì"><p>Chỉ mục bật ở đây mới có thể được Trợ lý AI (lớp 2) chọn cho học viên. AI không thấy tên bài, mã bài hay chữ nào khác: chỉ thấy nhãn. Bật, tắt theo từng phiên bản; phiên bản mới bắt đầu ở Tắt.</p>
          <p>Giới hạn {AI_CATALOG_MAX_ENTRIES} mục được kiểm ngay trên trang này. Nếu vì lý do nào đó có hơn {AI_CATALOG_MAX_ENTRIES} mục đang bật, máy chủ chỉ đưa {AI_CATALOG_MAX_ENTRIES} mục đầu cho AI theo một thứ tự cố định, các mục còn lại bị bỏ qua.</p></InfoCard>
      </div>
      <button type="button" className="ai-btn" onClick={() => { setMessage(null); setView("log"); }}>Nhật ký thay đổi</button>
    </div>
    {message && <Message message={message} onClose={() => setMessage(null)} />}
    {load.read.truncated && <div className="aic-msg is-info" role="status"><p><b>{TRUNCATED_MESSAGE.title}</b> {TRUNCATED_MESSAGE.body}</p></div>}
    <div className="aic-two">
      <div className="aic-main">
        {empty ? <div className="aic-empty">
          <span className="aic-st is-off">0 mục đang bật</span>
          <h3>Chưa có mục nào được bật nên AI chưa chọn gì</h3>
          <p>Học viên vẫn nhận gợi ý theo quy tắc như hôm nay. Bật một chuỗi Chút hoặc một bài đã duyệt để Trợ lý AI có thể chọn nó.</p>
          <div className="aic-actions">
            <button type="button" className="owner-primary" onClick={() => { setEmptyDismissed(true); setFilter("chut"); }}>Xem 4 chuỗi Chút</button>
            <button type="button" className="ai-btn" onClick={() => { setEmptyDismissed(true); setFilter("video"); }}>Xem bài đã duyệt</button>
          </div>
        </div> : <>
          <p className="aic-note"><b>Đang bật {counts.on} / tối đa {AI_CATALOG_MAX_ENTRIES} mục · {counts.used} đang dùng</b></p>
          <div className="aic-filters" role="group" aria-label="Lọc danh sách">
            {(Object.keys(FILTER_LABEL) as CatalogFilter[]).map(f => <button key={f} type="button" className="ai-btn" aria-pressed={filter === f} onClick={() => setFilter(f)}>{FILTER_LABEL[f]}</button>)}
          </div>
          {warning && <div className="aic-warn" role="note">{warning}</div>}
          {visible.length === 0 ? <p className="ai-small">Không có mục nào trong bộ lọc này.</p> : <div className="ai-table-wrap"><table className="ai-table aic-table">
            <thead><tr><th scope="col">Mục</th><th scope="col">Loại</th><th scope="col">Phiên bản</th><th scope="col">Độ dài</th><th scope="col">Nhãn cho AI</th><th scope="col">Trạng thái</th><th scope="col">Cho AI chọn</th><th scope="col"><span className="ai-sr">Thao tác</span></th></tr></thead>
            <tbody>{visible.map(entry => <tr key={entry.key} className={entry.dim ? "is-dim" : undefined}>
              <td data-label="Mục"><b className="aic-name">{entry.name}</b>{entry.note && <small>{entry.note}</small>}</td>
              <td data-label="Loại">{KIND_LABEL[entry.kind]}</td>
              <td data-label="Phiên bản">{entry.versionText}{entry.versionCode && <><br /><code>{entry.versionCode}</code></>}</td>
              <td data-label="Độ dài">{formatSeconds(entry.durationSeconds)}</td>
              <td data-label="Nhãn cho AI" className="aic-labels">{entry.meta ? metaChips(entry.meta).map(c => <span key={c} className="aic-lb">{c}</span>) : entry.labelNote && (entry.labelNote.startsWith("Nhãn của") ? <span className="aic-lb">{entry.labelNote}</span> : <small>{entry.labelNote}</small>)}</td>
              <td data-label="Trạng thái"><span className={`aic-st is-${entry.tone}`}>{entry.status}</span></td>
              <td data-label="Cho AI chọn"><button type="button" role="switch" aria-checked={entry.on} className="ai-switch aic-switch"
                aria-label={`Cho AI chọn: ${entry.name}${entry.dim ? ` (${entry.versionText})` : ""}`} disabled={!entry.switchable} aria-disabled={busy || undefined} onClick={() => toggle(entry)}>
                <span aria-hidden="true" /><b>{entry.on ? "Bật" : "Tắt"}</b></button></td>
              <td data-label=""><button type="button" className="aic-edit" disabled={!entry.editable} aria-disabled={busy || undefined} onClick={() => { if (!busy) void openDialog(entry); }}>Sửa nhãn</button></td>
            </tr>)}</tbody>
          </table></div>}
          {warning && <p className="aic-note"><b>Vì sao phải bật lại?</b> Duyệt và “cho AI chọn” gắn với đúng một phiên bản. Bài hay chuỗi đổi nội dung hoặc độ dài là phiên bản mới, nên bắt đầu ở Tắt. Nếu ứng dụng quay về chuỗi cũ, dòng cũ dùng lại đúng như trước.</p>}
        </>}
      </div>
      <aside className="aic-side" aria-label="Giới hạn">
        <div className="aic-lim"><b className="aic-n">{AI_CATALOG_MAX_ENTRIES}</b><p><b>tối đa {AI_CATALOG_MAX_ENTRIES} mục</b> được bật cho AI chọn.</p>
          <InfoCard label="Các giới hạn khác" title="Các giới hạn chặn lạm dụng" align="right"><ul>
            <li><b>{AI_CATALOG_LIMITS.optionsPerTurn}</b> lựa chọn mỗi lượt gửi AI (chia đều Chút và video, xoay vòng theo ngày).</li>
            <li><b>{AI_CATALOG_LIMITS.changesPerDay}</b> lượt đổi trong 24 giờ: chặn bấm nhầm hàng loạt.</li>
            <li>Nhật ký giữ <b>{AI_CATALOG_LIMITS.logLines}</b> dòng gần nhất.</li>
            <li>Độ dài 10 giây – 60 phút, bằng độ dài thật; tối đa {AI_CATALOG_LIMITS.maxRegions} vùng mỗi mục; danh sách cắt ở {AI_CATALOG_LIMITS.listRows} dòng.</li>
          </ul></InfoCard>
        </div>
      </aside>
    </div>
    {dialog && <LabelDialog state={dialog} busy={busy} onCancel={() => { if (!busy) setDialog(null); }}
      onSave={async (meta, seconds) => { if (await send(dialog.entry, true, meta, seconds)) setDialog(null); }} message={message} />}
  </section>;
}

function Segment<T extends string>({ label, options, value, onChange, name }: { label: string; name: string; options: readonly { value: T; text: ReactNode }[]; value: T; onChange: (v: T) => void }) {
  return <fieldset className="aic-field"><legend>{label}</legend><div className="aic-seg">
    {options.map(o => <label key={o.value} className={value === o.value ? "is-on" : undefined}><input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} />{o.text}</label>)}
  </div></fieldset>;
}

function Multi({ label, options, values, onChange }: { label: string; options: readonly string[]; values: readonly string[]; onChange: (v: string[]) => void }) {
  return <fieldset className="aic-field"><legend>{label}</legend><div className="aic-seg">
    {options.map(o => { const on = values.includes(o); return <label key={o} className={on ? "is-on" : undefined}><input type="checkbox" checked={on} onChange={() => onChange(on ? values.filter(v => v !== o) : [...values, o])} />{o}</label>; })}
  </div></fieldset>;
}

function LabelDialog({ state, busy, onCancel, onSave, message }: { state: DialogState; busy: boolean; onCancel: () => void; onSave: (meta: NonNullable<ReturnType<typeof metaFromDraft>>, seconds: number) => void; message: CatalogMessage | null }) {
  const { entry, duration } = state;
  const [draft, setDraft] = useState<LabelDraft>(() => entry.on && entry.meta ? draftFromMeta(entry.meta) : blankDraft());
  const set = <K extends keyof LabelDraft>(key: K, value: LabelDraft[K]) => setDraft(d => ({ ...d, [key]: value }));
  const seconds = duration.state === "known" ? duration.seconds : null;
  const meta = seconds ? metaFromDraft(draft, seconds) : null;
  // A readable length the server will not take: say so instead of leaving "Lưu và bật" silently disabled.
  const outOfRange = seconds !== null && !durationInRange(seconds);
  const tooMany = regionCodesOf(draft.regions).length > AI_CATALOG_LIMITS.maxRegions;
  const toggleRegion = (region: DetailRegion) => setDraft(d => { const next = new Map(d.regions); if (next.has(region)) next.delete(region); else next.set(region, "unspecified"); return { ...d, regions: next }; });
  const setSide = (region: DetailRegion, side: Side) => setDraft(d => { const next = new Map(d.regions); next.set(region, side); return { ...d, regions: next }; });
  const version = entry.kind === "video_lesson" ? `bản ${entry.seq}` : `bản ${entry.versionCode ?? ""}`;
  const paired = PICKER_REGIONS.filter(r => isPaired(r) && draft.regions.has(r));
  return <AiDialog titleId="aic-dialog-title" title={`Nhãn cho AI · ${entry.name} · ${version}`} onCancel={onCancel} wide lock={busy}>
    <p className="ai-small">Chỉ lựa chọn cố định, không ô chữ tự do. Nhãn có dấu “ẩn” học viên không bao giờ thấy.</p>
    {message && message.tone === "error" && <Message message={message} />}
    <div className="aic-grid2">
      <Segment name="aic-locale" label="Ngôn ngữ" value={draft.locale} onChange={v => set("locale", v)} options={[{ value: "vi-VN", text: LOCALE_LABEL["vi-VN"] }, { value: "en-US", text: LOCALE_LABEL["en-US"] }]} />
      <div className="aic-field"><p className="aic-legend" id="aic-duration-label">Độ dài (lấy từ bài đã duyệt)</p>
        <p className="aic-in" aria-labelledby="aic-duration-label">{duration.state === "loading" ? "Đang đọc độ dài…" : duration.state === "known" ? `${formatSeconds(duration.seconds)} · không sửa ở đây` : duration.state === "error" ? "Chưa đọc được độ dài" : "—"}</p></div>
      <Segment name="aic-pace" label="Nhịp · ẩn với học viên (pace)" value={draft.pace} onChange={v => set("pace", v)} options={[{ value: "slow", text: PACE_LABEL.slow }, { value: "steady", text: PACE_LABEL.steady }]} />
      <Segment name="aic-guidance" label="Lời dẫn · ẩn với học viên (guidance)" value={draft.guidance} onChange={v => set("guidance", v)} options={[{ value: "more", text: GUIDANCE_LABEL.more }, { value: "less", text: GUIDANCE_LABEL.less }]} />
      <Segment name="aic-floor" label="Nằm sàn (floorContact)" value={draft.floorContact ? "yes" : "no"} onChange={v => set("floorContact", v === "yes")} options={[{ value: "yes", text: floorLabel(true) }, { value: "no", text: floorLabel(false) }]} />
      <Multi label="Cảm giác · học viên thấy (chọn nhiều)" options={INTENTS} values={draft.intents} onChange={v => set("intents", v)} />
    </div>
    <Multi label="Năng lượng · ẩn, chỉ xếp hạng, không lọc" options={ENERGY_LEVELS} values={draft.energy} onChange={v => set("energy", v)} />
    <fieldset className="aic-field"><legend>Vùng chi tiết · chỉ Owner thấy (bên trái, phải hoặc không rõ)</legend><div className="aic-seg">
      {PICKER_REGIONS.map(region => { const on = draft.regions.has(region); return <label key={region} className={on ? "is-on" : undefined}><input type="checkbox" checked={on} onChange={() => toggleRegion(region)} />{REGION_LABEL[region]} <code>{REGION_CODE_HINT[region]}</code></label>; })}
    </div></fieldset>
    {paired.map(region => <Segment key={region} name={`aic-side-${region}`} label={`${REGION_LABEL[region]} · bên`} value={draft.regions.get(region)!} onChange={v => setSide(region, v)}
      options={(["unspecified", "left", "right", "both"] as Side[]).map(s => ({ value: s, text: SIDE_LABEL[s] }))} />)}
    <p className="ai-small">Học viên thấy: <b>{learnerArea(regionCodesOf(draft.regions))}</b> (ánh xạ cố định từ vùng chi tiết sang 4 vùng: Cổ và vai, Lưng, Hông và chân, Toàn thân).</p>
    {duration.state === "unknown" && entry.kind === "video_lesson" && <Message message={catalogMessage("duration_unknown")} />}
    {duration.state === "error" && <Message message={catalogMessage("duration_read_error")} />}
    {outOfRange && <Message message={catalogMessage("duration_out_of_range", seconds)} />}
    {tooMany && <p className="ai-small is-bad" role="alert">Tối đa {AI_CATALOG_LIMITS.maxRegions} vùng mỗi mục.</p>}
    <p className="ai-aud">Lưu là một lượt đổi, ghi vào nhật ký.</p>
    <div className="ai-dialog-actions">
      <button type="button" className="ai-btn" data-safe disabled={busy} onClick={onCancel}>Huỷ</button>
      <button type="button" className="owner-primary" disabled={busy || !meta || !seconds} onClick={() => { if (meta && seconds) onSave(meta, seconds); }}>{busy ? "Đang lưu…" : "Lưu và bật"}</button>
    </div>
  </AiDialog>;
}
