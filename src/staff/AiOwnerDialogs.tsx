import { useState, type ReactNode } from "react";
import { AiDialog } from "./AiDialog";
import {
  BUNDLED_FREE_TIER_ACK_TEXT_VERSION, FREE_TIER_CHECKS, bundledAckVersion, geminiPaidText, privacyText, textVersionDate, type AckText,
} from "./aiAckTexts";
import {
  PROVIDER_LABEL, aiErrorMessage, filterModels, formatCalendarDate, formatMicroUsd, formatVnClock,
  feePercentLabel, isConflictCode, listedPerTokenToMicroPerMtok, microToInput, parseUsdInput, priceChangeFactor, usdInputError, vnDatePlusDays, vnToday,
  FREE_TIER_TEST_DAYS, type AckRow, type AiProviderId, type LiveModel,
} from "./aiOwnerHelpers";
import type { ControlPlaneResult } from "./useControlPlane";
import type { ModelListState, PriceRow, ProviderStatus } from "./aiOwnerTypes";

// Dialogs of the Owner AI screen (board AI2 dialogs 2-9, AI5 rules). Every confirmation checkbox starts unticked; the
// confirming button stays disabled until each is ticked; Escape and the first focus are always the safe choice.

/** textVersion: the server's text version captured when the dialog opened (filled by the panel); it is what gets sent. */
export type AiDialogState =
  | { kind: "noCap" }
  | { kind: "ack"; provider: AiProviderId; ack: "privacy" | "paid_tier_no_logs"; textVersion?: string | null }
  | { kind: "withdraw"; provider: AiProviderId; ack: "privacy" | "paid_tier_no_logs" }
  | { kind: "freeTier"; textVersion?: string | null }
  | { kind: "freeTierRenew"; textVersion?: string | null }
  | { kind: "freeTierOff" }
  | { kind: "price"; provider: AiProviderId; modelId: string; reverify: boolean }
  | { kind: "add"; provider: AiProviderId; replace?: string };

function Check({ checked, onChange, children }: { checked: boolean; onChange: (value: boolean) => void; children: ReactNode }) {
  return <label className="ai-check"><input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} /><span>{children}</span></label>;
}

function Actions({ onCancel, cancel, confirm, disabled, busy, onConfirm, danger }: {
  onCancel: () => void; cancel: string; confirm: string; disabled?: boolean; busy?: boolean; onConfirm: () => void; danger?: boolean;
}) {
  return <div className="ai-dialog-actions">
    <button type="button" className="ai-btn" data-safe disabled={busy} onClick={onCancel}>{cancel}</button>
    <button type="button" className={danger ? "ai-danger" : "owner-primary"} disabled={disabled || busy} onClick={onConfirm}>{busy ? "Đang ghi…" : confirm}</button>
  </div>;
}

export function NoCapDialog({ capMicro, globalLimit, busy, error, onCancel, onConfirm }: {
  capMicro: number; globalLimit: number; busy: boolean; error: string; onCancel: () => void; onConfirm: () => void;
}) {
  const [ok, setOk] = useState(false);
  const cap = formatMicroUsd(capMicro);
  return <AiDialog titleId="ai-dlg-nocap" title="Bỏ trần chi mỗi ngày?" onCancel={onCancel} lock={busy} tone="amber">
    <p>Khi không đặt trần, MCY <b>không tự dừng</b> Trợ lý AI vì tiền trong ngày. Chi phí chỉ dừng khi:</p>
    <ul>
      <li>bạn tắt công tắc chính, hoặc đặt lại trần;</li>
      <li>hết lượt mỗi người hoặc lượt toàn hệ thống (hiện {globalLimit} lượt / 24 giờ; một lượt có thể thử nhiều cổng khi lỗi);</li>
      <li>cổng tự chặn theo hạn mức bạn đặt trên trang của cổng đó.</li>
    </ul>
    <p>Mọi lượt vẫn được ghi tiền và vẫn hiện ở trang này.</p>
    <Check checked={ok} onChange={setOk}>Tôi hiểu tiền trong ngày có thể vượt {cap} và tôi chịu khoản này.</Check>
    {error && <p className="owner-error" role="alert">{error}</p>}
    <Actions onCancel={onCancel} cancel="Giữ trần" confirm="Bỏ trần" disabled={!ok} busy={busy} onConfirm={onConfirm} danger />
    <p className="ai-aud">Ghi vào nhật ký: Owner, giờ, “trần {cap} → không đặt trần”. Bật lại trần không cần hộp này.</p>
  </AiDialog>;
}

function AckBody({ text }: { text: AckText }) {
  return <div className="ai-ack-text" tabIndex={0} role="region" aria-label="Văn bản xác nhận">
    {text.intro && <p>{text.intro}</p>}
    <ul>{text.lines.map(line => <li key={line.text}>{line.strong ? <b>{line.text}</b> : line.text}{line.sources?.length ? <small className="ai-src"> {line.sources.join(" · ")}</small> : null}</li>)}</ul>
  </div>;
}

/** True when the server's text version (captured at open) is the one whose words this bundle shows. */
export const textVersionCurrent = (captured: string | null | undefined, bundled: string) => captured === bundled;

/** The server names a text this bundle does not carry: nothing can be confirmed until the page loads the new words. */
function OutdatedText({ onReloadPage }: { onReloadPage: () => void }) {
  return <div className="owner-error" role="alert">
    <p><b>Chữ xác nhận đã đổi, tải lại.</b> Máy chủ đang dùng một bản chữ khác bản hiện trong hộp này, nên chưa ghi được gì. Tải lại trang để đọc bản mới.</p>
    <button type="button" className="ai-btn" onClick={onReloadPage}>Tải lại trang</button>
  </div>;
}

export function AckDialog({ status, ack, textVersion, busy, error, blocked, onCancel, onConfirm, onReloadPage }: {
  status: ProviderStatus; ack: "privacy" | "paid_tier_no_logs"; textVersion: string | null; busy: boolean; error: string; blocked: boolean;
  onCancel: () => void; onConfirm: () => void; onReloadPage: () => void;
}) {
  const fingerprint = status.keyFingerprint ?? "—";
  const text = ack === "privacy" ? privacyText(status.provider, fingerprint) : geminiPaidText(fingerprint);
  const [ticks, setTicks] = useState<boolean[]>(() => text.checks.map(() => false));
  const label = PROVIDER_LABEL[status.provider];
  const current = textVersionCurrent(textVersion, bundledAckVersion(status.provider, ack));
  const date = textVersionDate(textVersion ?? "");
  return <AiDialog titleId="ai-dlg-ack" title={ack === "privacy" ? `Xác nhận quyền riêng tư · ${label}` : `Xác nhận gói trả phí · ${label}`} onCancel={onCancel} lock={busy} wide>
    <p className="ai-dialog-meta">Bản chữ {textVersion ?? "—"}{date ? ` · ${date}` : ""} · <b>bản nháp, Owner duyệt</b></p>
    {!current && <OutdatedText onReloadPage={onReloadPage} />}
    <AckBody text={text} />
    <p>Áp dụng cho khóa có dấu <code>{fingerprint}</code>. Đổi khóa hoặc đổi bản chữ thì phải xác nhận lại.</p>
    {text.checks.map((check, i) => <Check key={check} checked={ticks[i]} onChange={value => setTicks(t => t.map((v, j) => j === i ? value : v))}>{check}</Check>)}
    {error && <p className="owner-error" role="alert">{error}</p>}
    <Actions onCancel={onCancel} cancel="Huỷ" confirm="Ghi xác nhận" disabled={blocked || !current || !ticks.every(Boolean)} busy={busy} onConfirm={onConfirm} />
  </AiDialog>;
}

export function WithdrawDialog({ provider, ack, nextLabel, busy, error, blocked, onCancel, onConfirm }: {
  provider: AiProviderId; ack: "privacy" | "paid_tier_no_logs"; nextLabel: string | null; busy: boolean; error: string; blocked: boolean;
  onCancel: () => void; onConfirm: () => void;
}) {
  const label = PROVIDER_LABEL[provider];
  return <AiDialog titleId="ai-dlg-withdraw" title={ack === "privacy" ? `Rút xác nhận của ${label}?` : `Rút xác nhận gói trả phí của ${label}?`} onCancel={onCancel} lock={busy}>
    <p>{label} ngừng nhận lượt mới ngay. Lượt sẽ đi tới cổng kế tiếp còn sẵn sàng{nextLabel ? ` (hiện là ${nextLabel})` : " (hiện không còn cổng nào)"}; không còn cổng nào thì học viên nhận gợi ý cơ bản.</p>
    <p className="ai-small">Lượt đang chạy vẫn tính tiền.</p>
    {error && <p className="owner-error" role="alert">{error}</p>}
    <Actions onCancel={onCancel} cancel="Giữ" confirm="Rút xác nhận" disabled={blocked} busy={busy} onConfirm={onConfirm} danger />
  </AiDialog>;
}

function FreeTierFacts() {
  return <>
    <div className="ai-warnbox is-amber"><p>Theo trang của Google, xem ngày 3/12/2026: ở gói miễn phí, Google dùng lời nhắc và câu trả lời để cải thiện sản phẩm, và người xem duyệt có thể đọc. Google tự khuyên không gửi thông tin nhạy cảm, bí mật hoặc cá nhân vào gói này.</p></div>
    <ul>
      <li>Chỉ cho nhóm thử trên staging, tối đa 20 tài khoản.</li>
      <li>Phải tắt trước khi mở AI cho nhiều người hơn.</li>
      <li>Tự hết hạn sau 30 ngày; muốn dùng tiếp phải ghi lại và kiểm lại.</li>
      <li>Chữ đồng ý AI mà học viên đọc phải nói rằng ở chế độ này nội dung có thể được Google dùng (văn bản riêng, Owner duyệt).</li>
      <li>Model Gemini tính giá 0; vẫn đếm lượt. Khi Google báo chờ (giới hạn gói miễn phí), lượt chuyển sang model hoặc cổng kế tiếp.</li>
      <li>Gói trả phí của Gemini (nếu đã xác nhận) sẽ tự rút.</li>
    </ul>
  </>;
}

export function FreeTierDialog({ status, textVersion, busy, error, blocked, onCancel, onConfirm, onReloadPage }: {
  status: ProviderStatus; textVersion: string | null; busy: boolean; error: string; blocked: boolean; onCancel: () => void; onConfirm: () => void;
  onReloadPage: () => void;
}) {
  const [ticks, setTicks] = useState([false, false]);
  const current = textVersionCurrent(textVersion, BUNDLED_FREE_TIER_ACK_TEXT_VERSION);
  return <AiDialog titleId="ai-dlg-free" title="Dùng Gemini gói miễn phí cho nhóm thử?" onCancel={onCancel} lock={busy} tone="amber" wide>
    <p className="ai-dialog-meta">Bản chữ {textVersion ?? "—"} · <b>bản nháp, Owner duyệt</b> (toàn văn ở bảng AI4) · không phải ý kiến pháp lý</p>
    {!current && <OutdatedText onReloadPage={onReloadPage} />}
    <FreeTierFacts />
    <p>Áp dụng cho khóa có dấu <code>{status.keyFingerprint ?? "—"}</code>. Đổi khóa hoặc đổi bản chữ thì phải xác nhận lại.</p>
    {FREE_TIER_CHECKS.map((check, i) => <Check key={check} checked={ticks[i]} onChange={value => setTicks(t => t.map((v, j) => j === i ? value : v))}>{check}</Check>)}
    {error && <p className="owner-error" role="alert">{error}</p>}
    <Actions onCancel={onCancel} cancel="Huỷ" confirm="Bật chế độ thử nghiệm" disabled={blocked || !current || !ticks.every(Boolean)} busy={busy} onConfirm={onConfirm} />
    <p className="ai-aud">Nhật ký ghi: Owner, giờ, dấu khóa, mã bản chữ, “gói trả phí → thử nghiệm miễn phí”. Tắt chế độ này có hộp xác nhận ngắn, nói rằng model giá 0 sẽ bị chặn tới khi nhập giá.</p>
  </AiDialog>;
}

export function FreeTierRenewDialog({ status, textVersion, row, now, busy, error, blocked, onCancel, onConfirm, onReloadPage }: {
  status: ProviderStatus; textVersion: string | null; row: AckRow | null; now: number; busy: boolean; error: string; blocked: boolean;
  onCancel: () => void; onConfirm: () => void; onReloadPage: () => void;
}) {
  const [ticks, setTicks] = useState([false, false, false]);
  const current = textVersionCurrent(textVersion, BUNDLED_FREE_TIER_ACK_TEXT_VERSION);
  const keyMatches = Boolean(row && status.keyFingerprint && row.key_fingerprint === status.keyFingerprint);
  const textMatches = Boolean(current && row && row.text_version === textVersion);
  const checks = ["Tôi đã xem lại trang điều khoản gói miễn phí của Google hôm nay.", ...FREE_TIER_CHECKS];
  const Tag = ({ ok }: { ok: boolean }) => <span className={ok ? "ai-chip is-ok" : "ai-chip is-bad"}>{ok ? "khớp" : "không khớp"}</span>;
  return <AiDialog titleId="ai-dlg-renew" title="Dùng tiếp Gemini gói miễn phí thêm 30 ngày?" onCancel={onCancel} lock={busy} tone="amber" wide>
    <p className="ai-dialog-meta">Bản chữ {textVersion ?? "—"} · bản nháp, Owner duyệt · không phải ý kiến pháp lý</p>
    {!current && <OutdatedText onReloadPage={onReloadPage} />}
    <div className="ai-card ai-recheck">
      <h4>Kiểm lại trước khi ghi</h4>
      <p><Tag ok={keyMatches} /> Dấu khóa hiện tại <code>{status.keyFingerprint ?? "—"}</code> giống dấu lần ghi trước.</p>
      <p><Tag ok={textMatches} /> Bản chữ xác nhận vẫn là bản hiện hành.</p>
      <p><span className="ai-chip">Owner tự kiểm</span> Trang điều khoản gói miễn phí của Google có đổi gì từ lần xem 3/12/2026 không.</p>
      <p><span className="ai-chip">Owner tự kiểm</span> Nhóm thử vẫn ≤ 20 tài khoản và đều biết đang thử.</p>
      <p className="ai-small">Khóa đổi hoặc bản chữ đổi: không gia hạn được, phải ghi xác nhận mới như hộp 8.</p>
    </div>
    {checks.map((check, i) => <Check key={check} checked={ticks[i]} onChange={value => setTicks(t => t.map((v, j) => j === i ? value : v))}>{check}</Check>)}
    <p>Hạn mới tính từ lúc ghi: <b>{vnDatePlusDays(now, FREE_TIER_TEST_DAYS)}</b> (30 ngày từ hôm nay, không cộng dồn số ngày còn lại). Các ô không đánh dấu sẵn.</p>
    {error && <p className="owner-error" role="alert">{error}</p>}
    <Actions onCancel={onCancel} cancel="Huỷ" confirm="Ghi lại 30 ngày" disabled={blocked || !keyMatches || !textMatches || !ticks.every(Boolean)} busy={busy} onConfirm={onConfirm} />
    <p className="ai-aud">Nhật ký ghi: Owner, giờ, dấu khóa, mã bản chữ, “ghi lại thử nghiệm miễn phí”, hạn cũ và hạn mới. Học viên đã đồng ý (AI6) không bị hỏi lại khi Owner ghi lại 30 ngày mới (Owner quyết 5/12).</p>
  </AiDialog>;
}

export function FreeTierOffDialog({ busy, error, blocked, onCancel, onConfirm }: {
  busy: boolean; error: string; blocked: boolean; onCancel: () => void; onConfirm: () => void;
}) {
  return <AiDialog titleId="ai-dlg-freeoff" title="Tắt chế độ thử nghiệm của Gemini?" onCancel={onCancel} lock={busy}>
    <p>Model “Miễn phí (giá 0)” bị chặn tới khi nhập giá trả phí. Gemini bị bỏ qua tới khi bạn xác nhận một chế độ; các cổng khác vẫn chạy.</p>
    {error && <p className="owner-error" role="alert">{error}</p>}
    <Actions onCancel={onCancel} cancel="Giữ" confirm="Tắt chế độ thử nghiệm" disabled={blocked} busy={busy} onConfirm={onConfirm} danger />
  </AiDialog>;
}

// ----- prices -----

export type PriceBody = {
  action: "set_ai_model_price"; provider: AiProviderId; modelId: string; inputMicroUsdPerMtok: number; outputMicroUsdPerMtok: number;
  sourceUrl: string; observedOn: string; expectedRevision: number; confirmLargeChange: boolean; confirmUnchangedReverified: boolean;
  freeTier: boolean;
};

type Confirm = null | { kind: "large"; side: "vào" | "ra"; from: number; to: number; factor: number; freePaid?: boolean } | { kind: "same" };

/** Price form + confirmations 4 and 5. Only one AiDialog is mounted at a time (no nested focus traps). */
function usePriceFlow(provider: AiProviderId, row: PriceRow | null, freeTier: boolean, submit: (body: PriceBody) => Promise<ControlPlaneResult | null>, onSaved: (modelId: string) => void, onReload: () => void) {
  const [input, setInput] = useState(row && !row.free_tier ? microToInput(row.input_micro_usd_per_mtok) : "");
  const [output, setOutput] = useState(row && !row.free_tier ? microToInput(row.output_micro_usd_per_mtok) : "");
  const [url, setUrl] = useState(row?.source_url ?? "");
  const [observed, setObserved] = useState(() => vnToday(Date.now()));
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, setBusy] = useState(false);

  const values = () => {
    const inParsed = freeTier ? { micro: 0 } : parseUsdInput(input);
    const outParsed = freeTier ? { micro: 0 } : parseUsdInput(output);
    if (!("micro" in inParsed) && inParsed.error === "ambiguous") return { error: usdInputError("ambiguous") };
    if (!("micro" in outParsed) && outParsed.error === "ambiguous") return { error: usdInputError("ambiguous") };
    const inMicro = "micro" in inParsed ? inParsed.micro : null;
    const outMicro = "micro" in outParsed ? outParsed.micro : null;
    if (inMicro === null || outMicro === null || (!freeTier && (inMicro < 1 || outMicro < 1))) return { error: "Nhập giá lớn hơn 0, dạng 0,25 (US$ cho 1 triệu token, không dùng dấu ngăn hàng nghìn)." };
    const link = url.trim();
    if (link.length < 12 || link.length > 500 || !/^https:\/\/[!-~]+$/.test(link)) return { error: "Link trang giá phải bắt đầu bằng https:// và không có dấu cách." };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(observed)) return { error: "Chọn ngày bạn xem giá." };
    if (observed > vnToday(Date.now())) return { error: "Ngày xem giá không được sau hôm nay (giờ Việt Nam)." };
    return { inMicro, outMicro, link };
  };

  const send = async (modelId: string, confirmLarge: boolean, confirmSame: boolean) => {
    const v = values();
    if ("error" in v) { setError(v.error ?? ""); return; }
    setBusy(true); setError(""); setConflict(false);
    const result = await submit({
      action: "set_ai_model_price", provider, modelId, inputMicroUsdPerMtok: v.inMicro, outputMicroUsdPerMtok: v.outMicro,
      sourceUrl: v.link, observedOn: observed, expectedRevision: row?.revision ?? 0,
      confirmLargeChange: confirmLarge, confirmUnchangedReverified: confirmSame, freeTier,
    });
    setBusy(false);
    if (!result) return;
    if (result.data) { onSaved(modelId); return; }
    const required = result.body?.confirmationRequired;
    if (required === "large_change" && row) {
      const rawIn = priceChangeFactor(row.input_micro_usd_per_mtok, v.inMicro);
      const rawOut = priceChangeFactor(row.output_micro_usd_per_mtok, v.outMicro);
      // One side is 0 (free) and the other is not: there is no "times" to show, only a switch between free and paid.
      if (row.free_tier !== freeTier || rawIn === null || rawOut === null) {
        setConfirm({ kind: "large", side: "ra", from: row.free_tier ? 0 : row.output_micro_usd_per_mtok, to: v.outMicro, factor: 0, freePaid: true });
        return;
      }
      const fIn = rawIn;
      const fOut = rawOut;
      setConfirm(fOut >= fIn
        ? { kind: "large", side: "ra", from: row.output_micro_usd_per_mtok, to: v.outMicro, factor: fOut }
        : { kind: "large", side: "vào", from: row.input_micro_usd_per_mtok, to: v.inMicro, factor: fIn });
      return;
    }
    if (required === "unchanged_reverified") { setConfirm({ kind: "same" }); return; }
    setConfirm(null);
    setConflict(isConflictCode(result.code));
    setError(aiErrorMessage(result.code, { provider: result.body?.provider, modelId: result.body?.modelId, context: "price" }));
  };

  const fee = feePercentLabel(row?.fee_factor);
  const feeNote = fee ? `${PROVIDER_LABEL[provider]} cộng phí ${fee} tự động (theo máy chủ).`
    : provider === "openrouter" ? "OpenRouter cộng phí nạp tự động; tỉ lệ do máy chủ giữ." : "";
  const fields = <>
    {freeTier
      ? <p><span className="ai-chip is-ok">Miễn phí (giá 0)</span></p>
      : <div className="ai-price-grid">
        <label className="owner-field">Giá vào (US$ / 1 triệu token)<input inputMode="decimal" value={input} onChange={e => setInput(e.target.value)} /></label>
        <label className="owner-field">Giá ra (US$ / 1 triệu token)<input inputMode="decimal" value={output} onChange={e => setOutput(e.target.value)} /></label>
      </div>}
    <label className="owner-field">Link trang giá (https)<input type="url" value={url} onChange={e => setUrl(e.target.value)} /></label>
    <label className="owner-field">Ngày bạn xem giá<input type="date" max={vnToday(Date.now())} value={observed} onChange={e => setObserved(e.target.value)} /></label>
    <p className="ai-small">Giá nhập tay là giá MCY dùng để tính trần; giá cổng báo chỉ để đối chiếu. {feeNote} Với Gemini ở chế độ thử nghiệm, ô giá thay bằng chip “Miễn phí (giá 0)”.</p>
    {error && <div className="owner-error" role="alert"><p>{error}</p>{conflict && <button type="button" className="ai-btn" onClick={onReload}>Tải lại</button>}</div>}
  </>;

  const confirmDialog = (modelId: string) => {
    if (!confirm) return null;
    if (confirm.kind === "large") {
      return <LargeChange key="large" modelId={modelId} confirm={confirm} busy={busy} onCancel={() => setConfirm(null)} onConfirm={() => { void send(modelId, true, false); }} />;
    }
    const v = values();
    const price = "error" in v ? "" : `${formatMicroUsd(v.inMicro)} / ${formatMicroUsd(v.outMicro)}`;
    return <AiDialog key="same" titleId="ai-dlg-same" title="Giá không đổi: xác nhận đã xem lại?" onCancel={() => setConfirm(null)} lock={busy}>
      <p>Bạn lưu cùng giá {price} với ngày xem mới <b>{formatCalendarDate(observed)}</b>. Model này sẽ hết bị chặn.</p>
      <p className="ai-small">Chỉ bấm khi bạn vừa mở trang giá và thấy giá vẫn như vậy.</p>
      <Actions onCancel={() => setConfirm(null)} cancel="Huỷ" confirm="Đã xem lại, lưu" busy={busy} onConfirm={() => { void send(modelId, false, true); }} />
      <p className="ai-aud">Nhật ký ghi “xem lại, giá không đổi”, ngày xem.</p>
    </AiDialog>;
  };

  return { fields, send, busy, confirmDialog };
}

function LargeChange({ modelId, confirm, busy, onCancel, onConfirm }: {
  modelId: string; confirm: { side: "vào" | "ra"; from: number; to: number; factor: number; freePaid?: boolean }; busy: boolean; onCancel: () => void; onConfirm: () => void;
}) {
  const [ok, setOk] = useState(false);
  const priceText = (micro: number) => micro === 0 ? "Miễn phí (giá 0)" : formatMicroUsd(micro);
  return <AiDialog titleId="ai-dlg-large" title={confirm.freePaid ? "Đổi giữa miễn phí và trả phí" : "Giá mới khác hơn 5 lần"} onCancel={onCancel} lock={busy} tone="amber">
    {confirm.freePaid
      ? <p>Giá {confirm.side} của <code>{modelId}</code>: {priceText(confirm.from)} → <b>{priceText(confirm.to)}</b> (đổi giữa miễn phí và trả phí).</p>
      : <p>Giá {confirm.side} của <code>{modelId}</code>: {formatMicroUsd(confirm.from)} → <b>{formatMicroUsd(confirm.to)}</b> (gấp {String(confirm.factor).replace(".", ",")} lần).</p>}
    <p className="ai-small">Hay gặp: nhầm đơn vị (1 nghìn và 1 triệu token) hoặc nhầm dấu phẩy. Mở lại link nguồn để đối chiếu.</p>
    <Check checked={ok} onChange={setOk}>Tôi đã đối chiếu với trang giá.</Check>
    <Actions onCancel={onCancel} cancel="Sửa lại" confirm="Lưu giá mới" disabled={!ok} busy={busy} onConfirm={onConfirm} />
    <p className="ai-aud">Nhật ký ghi giá cũ, giá mới, link, ngày xem.</p>
  </AiDialog>;
}

export function PriceDialog({ provider, modelId, row, freeTier, reverify, submit, onSaved, onRemove, onCancel, onReload }: {
  provider: AiProviderId; modelId: string; row: PriceRow | null; freeTier: boolean; reverify: boolean;
  submit: (body: PriceBody) => Promise<ControlPlaneResult | null>; onSaved: (modelId: string) => void;
  onRemove: () => void; onCancel: () => void; onReload: () => void;
}) {
  const flow = usePriceFlow(provider, row, freeTier, submit, onSaved, onReload);
  const confirmDialog = flow.confirmDialog(modelId);
  if (confirmDialog) return confirmDialog;
  return <AiDialog key="price" titleId="ai-dlg-price" title={reverify ? `Xem lại giá · ${PROVIDER_LABEL[provider]}` : `Sửa giá · ${PROVIDER_LABEL[provider]}`} onCancel={onCancel} lock={flow.busy}>
    <p><code>{modelId}</code></p>
    {flow.fields}
    <div className="ai-dialog-actions">
      <button type="button" className="ai-btn ai-btn-danger" disabled={flow.busy} onClick={onRemove}>Bỏ khỏi danh sách</button>
      <span className="ai-spacer" />
      <button type="button" className="ai-btn" data-safe disabled={flow.busy} onClick={onCancel}>Huỷ</button>
      <button type="button" className="owner-primary" disabled={flow.busy} onClick={() => { void flow.send(modelId, false, false); }}>{flow.busy ? "Đang lưu…" : "Lưu giá"}</button>
    </div>
  </AiDialog>;
}

export function AddModelDialog({ provider, list, existing, prices, freeTier, replace, submit, onSaved, onCancel, onReloadList, onReload }: {
  provider: AiProviderId; list: ModelListState; existing: string[]; prices: PriceRow[]; freeTier: boolean; replace?: string;
  submit: (body: PriceBody) => Promise<ControlPlaneResult | null>; onSaved: (modelId: string) => void;
  onCancel: () => void; onReloadList: () => void; onReload: () => void;
}) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string>("");
  const row = prices.find(p => p.provider === provider && p.model_id === picked) ?? null;
  const flow = usePriceFlow(provider, row, freeTier, submit, onSaved, onReload);
  const confirmDialog = picked ? flow.confirmDialog(picked) : null;
  if (confirmDialog) return confirmDialog;
  const label = PROVIDER_LABEL[provider];
  const loaded = list.state === "loaded" ? list : null;
  const { matches, total } = loaded ? filterModels(loaded.models, query) : { matches: [] as LiveModel[], total: 0 };
  const reported = (m: LiveModel) => {
    const a = listedPerTokenToMicroPerMtok(m.inputCostPerToken);
    const b = listedPerTokenToMicroPerMtok(m.outputCostPerToken);
    return a === null || b === null ? "" : `giá cổng báo: ${formatMicroUsd(a)} / ${formatMicroUsd(b)}`;
  };
  return <AiDialog key="add" titleId="ai-dlg-add" title={replace ? `Chọn model khác cho ${label}` : `Thêm model cho ${label}`} onCancel={onCancel} lock={flow.busy} wide>
    {replace && <p className="ai-small">Thay cho <code>{replace}</code> (không còn trong danh sách của nhà cung cấp).</p>}
    <label className="owner-field">Tìm model<input type="search" value={query} onChange={e => setQuery(e.target.value)} /></label>
    {loaded && <p className="ai-small">Đã tải lúc {formatVnClock(loaded.loadedAt)} · {loaded.models.length} model · {total} khớp <button type="button" className="ai-link" onClick={onReloadList}>Tải lại danh sách</button></p>}
    {loaded?.truncated && <p className="ai-inline-note" role="note">Cổng trả về nhiều hơn {loaded.models.length} model; màn chỉ hiện {loaded.models.length} model đầu. Không thấy model cần tìm thì gõ thêm chữ để lọc; model ngoài danh sách này chưa chọn được ở đây.</p>}
    {!loaded && <p className="ai-small">Mở khi đọc được danh sách.</p>}
    <fieldset className="ai-model-pick">
      <legend className="ai-sr">Model trong danh sách của {label}</legend>
      {matches.map(m => {
        const already = existing.includes(m.id);
        return <label key={m.id} className={already ? "ai-pick is-disabled" : "ai-pick"}>
          <input type="radio" name="ai-pick" value={m.id} checked={picked === m.id} disabled={already} onChange={() => setPicked(m.id)} />
          <span><b>{m.name}</b> <code>{m.id}</code><small>{already ? "đã có trong danh sách của bạn" : reported(m)}</small></span>
        </label>;
      })}
      {loaded && !matches.length && <p className="ai-small">Không có model khớp.</p>}
    </fieldset>
    {total > matches.length && <p className="ai-small">Đang hiện {matches.length} trên {total} model khớp; gõ thêm để lọc.</p>}
    {picked && flow.fields}
    <div className="ai-dialog-actions">
      <button type="button" className="ai-btn" data-safe disabled={flow.busy} onClick={onCancel}>Huỷ</button>
      <button type="button" className="owner-primary" disabled={!picked || flow.busy} onClick={() => { void flow.send(picked, false, false); }}>{flow.busy ? "Đang lưu…" : replace ? "Dùng model này" : "Thêm vào cuối danh sách"}</button>
    </div>
  </AiDialog>;
}

