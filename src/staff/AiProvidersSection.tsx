import type { ReactNode } from "react";
import {
  PROVIDER_LABEL, daysLeftLabel, formatCalendarDate, formatMicroUsd, formatVnClock, formatVnDateTime, formatVnShort,
  feePercentLabel, modelsOf, withProviderFee, type AckRow, type AiProviderId, type ExpiryState, type ModelPair,
} from "./aiOwnerHelpers";
import type { AiDialogState } from "./AiOwnerDialogs";
import { AiFailoverChain } from "./AiFailoverChain";
import type { Budget, ModelListState, PriceRow, ProviderStatus } from "./aiOwnerTypes";

// Board AI2: provider cards in priority order, each with its key, acknowledgements and model table. Moves only change the
// draft; "Lưu thứ tự" sends it. Models come only from the provider's live list (the add dialog), never typed by hand.

const HINT: Record<AiProviderId, string> = {
  openrouter: "Cổng gộp nhiều nhà cung cấp; MCY yêu cầu không thu thập dữ liệu và không lưu (ZDR).",
  anthropic: "Gọi thẳng tới Anthropic. Không gửi mức sáng tạo.",
  gemini: "Không gửi mức sáng tạo.",
};

export type ModelListing = "listed" | "unchecked" | "missing";

/** Whether the loaded list shows the model; a truncated list or an unloaded one cannot prove it is gone. */
export function listing(list: ModelListState, modelId: string, flaggedMissing: boolean): ModelListing {
  if (flaggedMissing) return "missing";
  if (list.state !== "loaded") return "unchecked";
  if (list.models.some(m => m.id === modelId)) return "listed";
  return list.truncated ? "unchecked" : "missing";
}

export const priceFor = (prices: readonly PriceRow[], provider: AiProviderId, modelId: string) =>
  prices.find(p => p.provider === provider && p.model_id === modelId) ?? null;

/** A model the runtime would try: fresh price matching the provider's mode, and not shown as gone from the live list. */
export function modelUsable(status: ProviderStatus, row: PriceRow | null, listed: ModelListing): boolean {
  if (!row || row.stale || listed === "missing") return false;
  return status.mode === "free_test" ? row.free_tier : status.mode === "paid" && !row.free_tier;
}

export const providerReady = (status: ProviderStatus | undefined) => Boolean(status?.keyConfigured && status.acknowledgementsCurrent);

function shortSource(url: string): string {
  try {
    const parsed = new URL(url);
    const parts = parsed.pathname.split("/").filter(Boolean);
    return parts.length > 1 ? `${parsed.host}/…/${parts[parts.length - 1]}` : `${parsed.host}${parsed.pathname === "/" ? "" : parsed.pathname}`;
  } catch { return url; }
}

const ackRowFor = (acks: readonly AckRow[], provider: AiProviderId, kind: string, fingerprint: string | null) =>
  acks.find(a => a.provider === provider && a.ack_kind === kind && a.key_fingerprint === fingerprint) ?? null;

type Props = {
  budget: Budget;
  statuses: ProviderStatus[];
  order: AiProviderId[];
  models: ModelPair[];
  dirty: boolean;
  /** Set when the unsaved order was based on an older revision: the read-only comparison; saving waits for a choice. */
  stale?: ReactNode;
  lists: Record<AiProviderId, ModelListState>;
  missing: string[];
  now: number;
  busy: boolean;
  ackBlocked: boolean;
  geminiExpiry: { end: string | null; state: ExpiryState };
  onMoveProvider: (index: number, delta: number) => void;
  onMoveModel: (provider: AiProviderId, index: number, delta: number) => void;
  onSave: () => void;
  onDiscard: () => void;
  onReloadLists: () => void;
  onRetryList: (provider: AiProviderId) => void;
  onOpen: (dialog: AiDialogState) => void;
};

function focusLater(selector: string, fallback: string) {
  window.setTimeout(() => {
    const target = document.querySelector<HTMLButtonElement>(selector);
    if (target && !target.disabled) target.focus();
    else document.querySelector<HTMLButtonElement>(fallback)?.focus();
  }, 0);
}

export function AiProvidersSection(props: Props) {
  const { budget, statuses, order, models, dirty, lists, now } = props;
  const listTimes = order.map(p => lists[p]).filter((l): l is Extract<ModelListState, { state: "loaded" }> => l.state === "loaded").map(l => l.loadedAt);
  const lastList = listTimes.length ? Math.max(...listTimes) : 0;
  return <section className="owner-panel ai-section" aria-labelledby="ai-order-title">
    <div className="ai-section-head">
      <div>
        <h2 id="ai-order-title">Thứ tự cổng và model</h2>
        <p className="ai-small">Lượt AI thử cổng 1, model 1 trước. Thứ tự bản số {budget.priority.revision} · đổi lần cuối {formatVnShort(budget.priority.updated_at)} bởi Owner{lastList ? ` · danh sách model tải lúc ${formatVnClock(lastList)}` : ""}</p>
      </div>
      <div className="ai-head-actions">
        <button type="button" className="ai-btn" onClick={props.onReloadLists}>Tải lại danh sách</button>
        <button type="button" className="owner-primary" disabled={!dirty || props.busy || Boolean(props.stale)} onClick={props.onSave}>Lưu thứ tự</button>
      </div>
    </div>
    {props.stale}
    {dirty && !props.stale && <p className="ai-inline-note" role="status">Thứ tự có thay đổi chưa lưu. <button type="button" className="ai-link" onClick={props.onDiscard}>Bỏ thay đổi</button></p>}
    <AiFailoverChain order={order} models={models} dirty={dirty}
      ready={provider => { const status = statuses.find(s => s.provider === provider); return providerReady(status) && !(provider === "gemini" && props.geminiExpiry.state === "expired" && status?.mode !== "paid"); }}
      usable={(provider, modelId) => { const status = statuses.find(s => s.provider === provider); return Boolean(status) && modelUsable(status!, priceFor(budget.prices, provider, modelId), listing(lists[provider], modelId, props.missing.includes(`${provider} ${modelId}`))); }} />
    <div className="ai-warnbox"><p><b>Khi lỗi, lời nhắc có thể được gửi tới cổng kế tiếp trong danh sách.</b> Chỉ cổng có khóa và xác nhận còn hiệu lực mới được thử. Xem mục “Khi lỗi thì sao?”.</p></div>
    <p className="ai-small">Khóa đặt ở Supabase (bí mật Edge), không nhập ở đây. Đổi khóa thì dấu khóa đổi và mọi xác nhận của cổng đó hết hiệu lực.</p>
    {!statuses.some(s => s.keyConfigured) && <div className="ai-card"><h3>Chưa có cổng sẵn sàng</h3><p>Chưa có khóa cho cổng nào. Khóa được đặt ở Supabase (bí mật Edge) bởi Owner; màn này không nhận khóa. Khi có khóa, cổng hiện dấu khóa 12 ký tự.</p></div>}
    <ol className="ai-provider-list">
      {order.map((provider, index) => {
        const status = statuses.find(s => s.provider === provider);
        if (!status) return null;
        return <li key={provider} id={`ai-provider-${provider}`} tabIndex={-1} className="ai-provider">
          <ProviderCard {...props} status={status} index={index} total={order.length} models={modelsOf(models, provider)} full={models.length >= MAX_MODELS} />
        </li>;
      })}
    </ol>
    <p className="ai-small">Tối đa 30 model trên cả ba cổng. Cổng không có model nào trong danh sách thì bị bỏ qua. Lưu thứ tự mới có hiệu lực cho lượt kế tiếp.</p>
  </section>;
}

/** The server refuses an order with more than 30 models; the screen stops before a price is saved for a 31st. */
export const MAX_MODELS = 30;

function ProviderCard(props: Props & { status: ProviderStatus; index: number; total: number; models: ModelPair[]; full: boolean }) {
  const { status, index, total, budget, lists, now, onOpen, ackBlocked, geminiExpiry } = props;
  const provider = status.provider;
  const label = PROVIDER_LABEL[provider];
  const fp = status.keyFingerprint;
  const list = lists[provider];
  const ready = providerReady(status);
  const isGemini = provider === "gemini";
  const privacyCurrent = status.acknowledgements.some(a => a.kind === "privacy" && a.current);
  const paidCurrent = status.acknowledgements.some(a => a.kind === "paid_tier_no_logs" && a.current);
  const freeCurrent = status.mode === "free_test";
  const expiredUnresolved = isGemini && geminiExpiry.state === "expired" && status.mode !== "paid";

  let chip: { text: string; tone: string };
  if (!status.keyConfigured) chip = { text: "Tắt: chưa có khóa", tone: "is-off" };
  else if (expiredUnresolved) chip = { text: "Tắt: hết hạn thử nghiệm", tone: "is-bad" };
  else if (!ready) chip = { text: "Tắt: thiếu xác nhận", tone: "is-off" };
  else if (freeCurrent) chip = { text: `Sẵn sàng · thử nghiệm miễn phí · ${daysLeftLabel(geminiExpiry.end, now)}`, tone: "is-amber" };
  else chip = { text: "Sẵn sàng", tone: "is-ok" };

  const move = (delta: number) => {
    props.onMoveProvider(index, delta);
    const dir = delta < 0 ? "up" : "down";
    focusLater(`[data-move="p-${provider}-${dir}"]`, `[data-move="p-${provider}-${dir === "up" ? "down" : "up"}"]`);
  };
  const privacyRow = ackRowFor(budget.acknowledgements, provider, "privacy", fp);

  return <article className="ai-card" aria-labelledby={`ai-p-${provider}`}>
    <div className="ai-provider-head">
      <span className="ai-rank" aria-hidden="true">{index + 1}</span>
      <div className="ai-provider-title">
        <h3 id={`ai-p-${provider}`}>{label}</h3>
        <p className="ai-small">{HINT[provider]}</p>
      </div>
      <span className={`ai-chip ${chip.tone}`}>{chip.text}</span>
      <div className="ai-arrows">
        <button type="button" data-move={`p-${provider}-up`} disabled={index === 0 || Boolean(props.stale)} aria-label={index === 0 ? `Đưa ${label} lên (đang ở đầu)` : `Đưa ${label} lên`} onClick={() => move(-1)}>↑</button>
        <button type="button" data-move={`p-${provider}-down`} disabled={index === total - 1 || Boolean(props.stale)} aria-label={index === total - 1 ? `Đưa ${label} xuống (đang ở cuối)` : `Đưa ${label} xuống`} onClick={() => move(1)}>↓</button>
      </div>
    </div>

    <p>{status.keyConfigured ? <>Khóa: <b>có</b> · dấu <code>{fp}</code></> : <>Khóa: <b>chưa có</b></>}</p>
    <p className="ai-ack-line">Quyền riêng tư: {privacyCurrent
      ? <><span className="ai-chip is-ok">đã xác nhận</span> bản {status.ackTextVersion} · {formatVnShort(typeof privacyRow?.acknowledged_at === "string" ? privacyRow.acknowledged_at : null)} · cho dấu <code>{fp}</code> <button type="button" className="ai-btn ai-btn-danger" disabled={props.busy} onClick={() => onOpen({ kind: "withdraw", provider, ack: "privacy" })}>Rút xác nhận</button></>
      : <><span className="ai-chip is-off">chưa xác nhận</span> bản {status.ackTextVersion} <button type="button" className="ai-btn" disabled={!status.keyConfigured || ackBlocked || props.busy} onClick={() => onOpen({ kind: "ack", provider, ack: "privacy" })}>Đọc và xác nhận…</button></>}
    </p>

    {isGemini && status.keyConfigured && <GeminiModes {...props} paidCurrent={paidCurrent} freeCurrent={freeCurrent} />}
    {isGemini && status.keyConfigured && status.mode === "none" && !expiredUnresolved && <p className="ai-inline-note">Gemini có khóa (dấu <code>{fp}</code>) nhưng chưa chọn chế độ: chưa xác nhận “dùng gói trả phí, không dùng để huấn luyện”, cũng chưa bật “chế độ thử nghiệm — gói miễn phí”. Cổng này bị bỏ qua.</p>}
    {expiredUnresolved && <GeminiExpired end={geminiExpiry.end} onOpen={onOpen} busy={props.busy || ackBlocked} />}

    <ListStatus list={list} onRetry={() => props.onRetryList(provider)} />
    <ModelTable {...props} status={status} ready={ready} />
    <p className="ai-add-row">
      <button type="button" className="ai-btn" disabled={list.state !== "loaded" || props.busy || Boolean(props.stale) || props.full} onClick={() => onOpen({ kind: "add", provider })}>+ Thêm model…</button>
      <small>{props.full
        ? `Đã đủ ${MAX_MODELS} model trên cả ba cổng (mức tối đa). Bỏ một model (nút trong “Sửa giá”) rồi mới thêm được.`
        : list.state === "loaded"
        ? "Model bị chặn hoặc không còn trong danh sách được bỏ qua, lượt đi tiếp model sau. Bỏ một model khỏi danh sách: nút trong “Sửa giá”."
        : list.state === "loading" ? "Nút “+ Thêm model” khoá tới khi tải xong." : "Mở khi đọc được danh sách."}</small>
    </p>
    {isGemini && <p className="ai-small">Gói miễn phí có giới hạn lượt; khi Google báo chờ, lượt chuyển sang model hoặc cổng kế tiếp.</p>}
  </article>;
}

export function GeminiExpired({ end, onOpen, busy }: { end: string | null; onOpen: (d: AiDialogState) => void; busy: boolean }) {
  return <div className="ai-warnbox is-bad" role="status">
    <p><span className="ai-chip is-bad">Tắt: hết hạn thử nghiệm</span> Chế độ thử nghiệm của Gemini đã hết hạn lúc {formatVnDateTime(end)}. Chế độ về Tắt: cổng này không được thử; các cổng khác trong danh sách vẫn chạy. Model “Miễn phí (giá 0)” bị chặn.</p>
    <div className="ai-warn-actions">
      <button type="button" className="ai-btn" disabled={busy} onClick={() => onOpen({ kind: "freeTierRenew" })}>Ghi lại (kiểm lại)…</button>
      <button type="button" className="ai-btn" disabled={busy} onClick={() => onOpen({ kind: "ack", provider: "gemini", ack: "paid_tier_no_logs" })}>Xác nhận gói trả phí…</button>
    </div>
  </div>;
}

function GeminiModes(props: Props & { status: ProviderStatus; paidCurrent: boolean; freeCurrent: boolean }) {
  const { status, budget, paidCurrent, freeCurrent, onOpen, geminiExpiry, now, ackBlocked, busy } = props;
  const freeRow = ackRowFor(budget.acknowledgements, "gemini", "free_tier_test", status.keyFingerprint);
  const recorded = typeof freeRow?.acknowledged_at === "string" ? formatVnDateTime(freeRow.acknowledged_at) : "—";
  const blocked = ackBlocked || busy;
  return <fieldset className="ai-modes">
    <legend>Chế độ dùng (chọn một; chỉ cần một cái còn hiệu lực)</legend>
    <div className={paidCurrent ? "ai-mode is-on" : "ai-mode"}>
      <div><b>Gói trả phí — không dùng để huấn luyện</b><small>Dự án đã bật Cloud Billing. Cần nhập giá trả phí cho từng model.</small></div>
      {paidCurrent
        ? <p><span className="ai-chip is-ok">đang dùng</span> <button type="button" className="ai-btn ai-btn-danger" disabled={busy} onClick={() => onOpen({ kind: "withdraw", provider: "gemini", ack: "paid_tier_no_logs" })}>Rút xác nhận</button></p>
        : <p><span className="ai-chip is-off">chưa xác nhận</span> <button type="button" className="ai-btn" disabled={blocked} onClick={() => onOpen({ kind: "ack", provider: "gemini", ack: "paid_tier_no_logs" })}>Đọc và xác nhận…</button></p>}
    </div>
    <div className={freeCurrent ? "ai-mode is-on is-amber" : "ai-mode"}>
      <div><b>Chế độ thử nghiệm — gói miễn phí</b>
        {freeCurrent
          ? <small>Bản {String(freeRow?.text_version ?? status.freeTierAckTextVersion ?? "—")} · ghi {recorded} · cho dấu <code>{status.keyFingerprint}</code> · chỉ nhóm thử, tối đa 20 tài khoản<br /><b>Hết hạn {formatVnDateTime(geminiExpiry.end)} ({daysLeftLabel(geminiExpiry.end, now)})</b> · 30 ngày kể từ lần ghi, cố định trong mã</small>
          : <small>Chỉ nhóm thử trên staging, tối đa 20 tài khoản; tự hết hạn sau 30 ngày.</small>}
      </div>
      {freeCurrent
        ? <p><span className="ai-chip is-amber">đang dùng</span> <button type="button" className="ai-btn" disabled={blocked} onClick={() => onOpen({ kind: "freeTierRenew" })}>Ghi lại (kiểm lại)…</button> <button type="button" className="ai-btn ai-btn-danger" disabled={busy} onClick={() => onOpen({ kind: "freeTierOff" })}>Tắt chế độ thử nghiệm…</button></p>
        : <p><button type="button" className="ai-btn" disabled={blocked} onClick={() => onOpen({ kind: "freeTier" })}>Bật chế độ thử nghiệm…</button></p>}
    </div>
    <p className="ai-small">Ghi xác nhận một chế độ thì chế độ kia tự rút. Tắt chế độ thử nghiệm: model “Miễn phí (giá 0)” bị chặn tới khi nhập giá trả phí. Chế độ thử nghiệm tự hết hạn 30 ngày sau lần ghi: chế độ về Tắt, Gemini bị bỏ qua, các cổng khác vẫn chạy (trạng thái ở AI3).</p>
  </fieldset>;
}

function ListStatus({ list, onRetry }: { list: ModelListState; onRetry: () => void }) {
  if (list.state === "loading") return <p className="ai-list-status" role="status">Danh sách model… <span className="ai-skeleton" aria-hidden="true" /></p>;
  if (list.state === "nokey") return <p className="ai-list-status">Chưa có khóa nên chưa tải được danh sách. <small>Thêm khóa ở Supabase rồi bấm “Tải lại danh sách”.</small></p>;
  if (list.state === "error") return <p className="ai-list-status is-bad" role="alert">{list.message || "Không đọc được danh sách model — thử lại."} <button type="button" className="ai-link" onClick={onRetry}>Thử lại</button></p>;
  return <>
    <p className="ai-list-status">Danh sách model: đã tải {list.models.length} model lúc {formatVnClock(list.loadedAt)}</p>
    {list.truncated && <p className="ai-inline-note" role="note">Cổng trả về nhiều hơn {list.models.length} model; màn chỉ nhận {list.models.length} model đầu. Model ngoài phần này hiện là “chưa kiểm được với danh sách”, không bị coi là đã mất.</p>}
  </>;
}

function ModelTable(props: Props & { status: ProviderStatus; ready: boolean; models: ModelPair[] }) {
  const { status, ready, models, budget, lists, missing, onOpen } = props;
  const provider = status.provider;
  if (!models.length) return <p className="ai-small">Chưa có model nào cho cổng này.</p>;
  const move = (i: number, delta: number, modelId: string) => {
    props.onMoveModel(provider, i, delta);
    const dir = delta < 0 ? "up" : "down";
    const safe = modelId.replace(/["\\]/g, "");
    focusLater(`[data-move="m-${provider}-${safe}-${dir}"]`, `[data-move="m-${provider}-${safe}-${dir === "up" ? "down" : "up"}"]`);
  };
  return <div className="ai-table-wrap"><table className="ai-table">
    <thead><tr><th scope="col">#</th><th scope="col">Model</th><th scope="col">Giá vào / ra · 1 triệu token</th><th scope="col">Nguồn · ngày xem</th><th scope="col">Trạng thái</th><th scope="col">Thao tác</th></tr></thead>
    <tbody>{models.map((m, i) => {
      const row = priceFor(budget.prices, provider, m.model_id);
      const listed = listing(lists[provider], m.model_id, missing.includes(`${provider} ${m.model_id}`));
      const usable = modelUsable(status, row, listed);
      const safe = m.model_id.replace(/["\\]/g, "");
      let state: { text: string; tone: string };
      if (!ready) state = { text: "Chờ cổng bật", tone: "is-off" };
      else if (row?.stale && listed !== "missing") state = { text: "Giá cũ hơn 30 ngày — đang chặn", tone: "is-bad" };
      else if (!usable) state = { text: "Bị bỏ qua khi chạy", tone: "is-bad" };
      else state = { text: "Dùng được", tone: "is-ok" };
      return <tr key={m.model_id}>
        <td data-label="#">{i + 1}
          <span className="ai-arrows">
            <button type="button" data-move={`m-${provider}-${safe}-up`} disabled={i === 0 || Boolean(props.stale)} aria-label={i === 0 ? `Đưa model ${i + 1} lên (đang ở đầu)` : `Đưa model ${i + 1} lên`} onClick={() => move(i, -1, m.model_id)}>↑</button>
            <button type="button" data-move={`m-${provider}-${safe}-down`} disabled={i === models.length - 1 || Boolean(props.stale)} aria-label={i === models.length - 1 ? `Đưa model ${i + 1} xuống (đang ở cuối)` : `Đưa model ${i + 1} xuống`} onClick={() => move(i, 1, m.model_id)}>↓</button>
          </span>
        </td>
        <td data-label="Model"><code>{m.model_id}</code><small className={listed === "missing" ? "is-bad" : undefined}>{listed === "listed" ? "có trong danh sách của nhà cung cấp" : listed === "missing" ? "Model này không còn trong danh sách của nhà cung cấp — chọn model khác" : "chưa kiểm được với danh sách"}</small></td>
        <td data-label="Giá">{!row ? "chưa có giá" : row.free_tier
          ? <span className="ai-chip is-amber">Miễn phí (giá 0)</span>
          : <>{formatMicroUsd(row.input_micro_usd_per_mtok)} / {formatMicroUsd(row.output_micro_usd_per_mtok)}{feePercentLabel(row.fee_factor) && <small>tính cả phí {feePercentLabel(row.fee_factor)}: {formatMicroUsd(withProviderFee(row.input_micro_usd_per_mtok, provider, row.fee_factor), 2, 3)} / {formatMicroUsd(withProviderFee(row.output_micro_usd_per_mtok, provider, row.fee_factor), 2, 3)}</small>}</>}</td>
        <td data-label="Nguồn">{row ? <><a href={row.source_url} target="_blank" rel="noopener noreferrer">{shortSource(row.source_url)}</a><small>xem {formatCalendarDate(row.observed_on)}</small></> : "—"}</td>
        <td data-label="Trạng thái"><span className={`ai-chip ${state.tone}`}>{state.text}</span></td>
        <td data-label="Thao tác">{listed === "missing"
          ? <button type="button" className="ai-btn" disabled={lists[provider].state !== "loaded" || Boolean(props.stale)} onClick={() => onOpen({ kind: "add", provider, replace: m.model_id })}>Chọn model khác…</button>
          : row?.stale
            ? <button type="button" className="ai-btn" onClick={() => onOpen({ kind: "price", provider, modelId: m.model_id, reverify: true })}>Xem lại giá</button>
            : <button type="button" className="ai-btn" onClick={() => onOpen({ kind: "price", provider, modelId: m.model_id, reverify: false })}>Sửa giá</button>}</td>
      </tr>;
    })}</tbody>
  </table></div>;
}
