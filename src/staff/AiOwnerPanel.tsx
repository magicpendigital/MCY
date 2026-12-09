import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useControlPlane, type ControlPlaneResult } from "./useControlPlane";
import {
  AI_PROVIDER_IDS, PROVIDER_LABEL, aiErrorMessage, gateMissingParts, parseGateStatus, type AiGateStatus, capUsedPercent, completeProviderOrder, daysLeftLabel, formatCalendarDate,
  formatMicroUsd, formatVnClock, formatVnDateTime, formatVnShort, freeTierExpiry, freeTierRow, isConflictCode, isProviderId,
  meterWidths, microToInput, moveItem, moveModelWithinProvider, modelsOf, parsePriorityModels, parseUsdInput, positionAnnouncement,
  priorityPayload, samePriority, expiryState, feePercentLabel, usdInputError, type AiProviderId, type LiveModel, type ModelPair,
} from "./aiOwnerHelpers";
import type { AiConfig, Budget, ModelListState, ProviderStatus } from "./aiOwnerTypes";
import { AI_TURN_LIMITS } from "./aiFailoverTiers";
import {
  AckDialog, AddModelDialog, FreeTierDialog, FreeTierOffDialog, FreeTierRenewDialog, NoCapDialog, PriceDialog, WithdrawDialog,
  type AiDialogState, type PriceBody,
} from "./AiOwnerDialogs";
import { AiProvidersSection, GeminiExpired, listing, modelUsable, priceFor, providerReady } from "./AiProvidersSection";
import { bundledAckVersion } from "./aiAckTexts";
import "./owner-ai.css";

// S6 Owner AI screen: gates and money (boards AI1-AI5). One read when the tab opens; nothing polls; "Tải lại" reads again and
// keeps every unsaved value. No action is ever resent automatically: an unknown result tells the Owner to reload and compare.

type Section = "overview" | "order" | "failover" | "legacy";
type Limits = { per_user_daily_limit: string; global_daily_limit: string; max_output_tokens: string; temperature: number };
type Alert = { message: string; reload: boolean };
type Order = { providers: AiProviderId[]; models: ModelPair[] };
/** An unsaved value and the saved revision it started from. */
type Drafted<T> = { value: T; base: number };

const orderLabel = (o: Order) => o.providers.map(p => {
  const ids = modelsOf(o.models, p).map(m => m.model_id);
  return ids.length ? `${PROVIDER_LABEL[p]} (${ids.join(", ")})` : PROVIDER_LABEL[p];
}).join(" → ");
const limitsLabel = (l: Limits) =>
  `${l.per_user_daily_limit} lượt mỗi người, ${l.global_daily_limit} lượt toàn hệ thống, ${l.max_output_tokens} token, mức sáng tạo ${l.temperature.toFixed(2).replace(".", ",")}`;

/** A draft based on an older revision: shown read-only next to the new saved values, with an explicit choice. */
function StaleDraft({ what, theirs, mine, onRebase, onDiscard }: { what: string; theirs: string; mine: string; onRebase: () => void; onDiscard: () => void }) {
  return <div className="ai-warnbox is-amber ai-stale" role="alert">
    <p><b>{what} vừa được đổi ở nơi khác.</b> Chỉnh sửa chưa lưu của bạn chưa được gửi.</p>
    <dl className="ai-stale-values">
      <div><dt>Giá trị mới đã lưu</dt><dd>{theirs}</dd></div>
      <div><dt>Chỉnh sửa của bạn (chưa lưu)</dt><dd>{mine}</dd></div>
    </dl>
    <div className="ai-warn-actions">
      <button type="button" onClick={onRebase}>Áp lại chỉnh sửa của tôi</button>
      <button type="button" onClick={onDiscard}>Bỏ thay đổi của tôi</button>
    </div>
    <p className="ai-small">“Áp lại” chỉ đặt chỉnh sửa của bạn lên bản mới; vẫn phải bấm lưu.</p>
  </div>;
}

const loadingLists = (): Record<AiProviderId, ModelListState> => ({ openrouter: { state: "loading" }, anthropic: { state: "loading" }, gemini: { state: "loading" } });

function parseStatus(data: Record<string, unknown> | null): { budget: Budget; providers: ProviderStatus[]; gate: AiGateStatus | null } | null {
  const budget = data?.budget;
  const providers = data?.providers;
  if (!budget || typeof budget !== "object" || !Array.isArray(providers)) return null;
  const b = budget as Budget;
  const priority = (b.priority ?? {}) as Partial<Budget["priority"]>;
  return {
    budget: {
      ...b,
      prices: Array.isArray(b.prices) ? b.prices : [],
      acknowledgements: Array.isArray(b.acknowledgements) ? b.acknowledgements : [],
      priority: {
        providers: completeProviderOrder(priority.providers),
        models: parsePriorityModels(priority.models),
        revision: typeof priority.revision === "number" ? priority.revision : 0,
        updated_at: typeof priority.updated_at === "string" ? priority.updated_at : null,
      },
    },
    providers: (providers as ProviderStatus[]).filter(p => p && isProviderId(p.provider)),
    // Non-secret staging gate booleans (6/12); an older server sends none and the screen says nothing extra.
    gate: parseGateStatus(data?.gate),
  };
}

const limitsOf = (config: AiConfig): Limits => ({
  per_user_daily_limit: String(config.per_user_daily_limit), global_daily_limit: String(config.global_daily_limit),
  max_output_tokens: String(config.max_output_tokens), temperature: config.temperature,
});

const NAV: { id: Section; title: string; sub: (n: number) => string }[] = [
  { id: "overview", title: "Tổng quan và ngân sách", sub: () => "Tiền hôm nay, trần, công tắc" },
  { id: "order", title: "Thứ tự cổng và model", sub: n => `3 cổng · ${n} model` },
  { id: "failover", title: "Khi lỗi thì sao?", sub: () => "Quy tắc tự chuyển" },
  { id: "legacy", title: "Cấu hình cũ (chỉ đọc)", sub: () => "Prompt hội thoại trước đây" },
];

export default function AiOwnerPanel({ userId, initialConfig, environment, onConfigChange }: {
  userId: string; initialConfig: AiConfig; environment?: string;
  /** Lifts every saved or re-read config to the workspace, so leaving the tab and coming back shows the current switch. */
  onConfigChange?: (config: AiConfig) => void;
}) {
  const { invoke } = useControlPlane(userId);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const [config, setConfigState] = useState(initialConfig);
  const lift = useRef(onConfigChange);
  lift.current = onConfigChange;
  const setConfig = useCallback((next: AiConfig) => { setConfigState(next); lift.current?.(next); }, []);
  const [status, setStatus] = useState<{ budget: Budget; providers: ProviderStatus[]; gate: AiGateStatus | null } | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "error" | "ready">("loading");
  const [readAt, setReadAt] = useState(0);
  const [lists, setLists] = useState(loadingLists);
  const [section, setSection] = useState<Section>("overview");
  const [alert, setAlert] = useState<Alert | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  // Every unsaved draft remembers the revision it was based on. When a reload shows a newer revision (another window saved),
  // the draft is shown read-only beside the new values and cannot be saved until the Owner re-bases it or drops it.
  const [capDraft, setCapDraft] = useState<Drafted<string> | null>(null);
  const [capError, setCapError] = useState("");
  const [limitsDraft, setLimitsDraft] = useState<Drafted<Limits> | null>(null);
  const [limitsError, setLimitsError] = useState("");
  const [orderDraft, setOrderDraft] = useState<Drafted<Order> | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const [ackBlocked, setAckBlocked] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [hideSoon, setHideSoon] = useState(false);
  const [dialog, setDialog] = useState<AiDialogState | null>(null);
  const [announce, setAnnounce] = useState("");
  const now = Date.now();

  // ----- reads -----
  const loadList = useCallback(async (provider: AiProviderId) => {
    setLists(l => ({ ...l, [provider]: { state: "loading" } }));
    const result = await invoke({ action: "read_ai_models", provider });
    if (!alive.current || result.code === "stale") return;
    const models = result.data?.models;
    if (result.data && Array.isArray(models)) {
      const clean = (models as LiveModel[]).filter(m => m && typeof m.id === "string" && typeof m.name === "string");
      setLists(l => ({ ...l, [provider]: { state: "loaded", models: clean, truncated: result.data?.truncated === true, loadedAt: Date.now() } }));
      setMissing(list => list.filter(key => !key.startsWith(`${provider} `) || !clean.some(m => `${provider} ${m.id}` === key)));
    } else {
      setLists(l => ({ ...l, [provider]: result.code === "ai_key_missing" ? { state: "nokey" }
        : { state: "error", message: result.code === "models_unavailable" || result.code === "model_catalog_unavailable"
          ? aiErrorMessage(result.code, {
            provider, reason: result.body?.reason, httpStatus: result.body?.httpStatus, providerErrorType: result.body?.providerErrorType,
          }) : undefined } }));
    }
  }, [invoke]);

  const shownAt = useRef(0);
  const readBudget = useCallback(async (withLists: boolean) => {
    const result = await invoke({ action: "read_ai_budget" });
    if (!alive.current || result.code === "stale") return null;
    const parsed = parseStatus(result.data);
    if (!parsed) {
      // First read: show nothing rather than guessed numbers. Later reads (after a save or "Tải lại") keep the screen and
      // the success notice, and say the numbers are from the earlier read.
      if (shownAt.current) setAlert({ message: `Chưa đọc lại được số mới. Số trên màn là lần đọc lúc ${formatVnClock(shownAt.current)}. Bấm “Tải lại” để thử lại.`, reload: true });
      else setLoadState("error");
      return null;
    }
    shownAt.current = Date.now();
    setStatus(parsed);
    setLoadState("ready");
    setReadAt(Date.now());
    if (withLists) {
      for (const p of parsed.providers) {
        if (p.keyConfigured) void loadList(p.provider);
        else setLists(l => ({ ...l, [p.provider]: { state: "nokey" } }));
      }
    }
    return parsed;
  }, [invoke, loadList]);

  const readConfig = useCallback(async () => {
    const result = await invoke({ action: "read_ai" });
    if (!alive.current || result.code === "stale") return;
    const next = result.data?.config;
    if (next && typeof next === "object") setConfig(next as AiConfig);
  }, [invoke, setConfig]);

  useEffect(() => { void readBudget(true); }, [readBudget]);

  /**
   * "Tải lại": read everything again; unsaved cap, order and limits stay as typed. The acknowledgement block set after an
   * unknown result lifts only once read_ai_budget has succeeded and its status is on screen; a failed reload keeps it.
   */
  const reloadAll = () => {
    setAlert(null); setNotice(""); setDialogError("");
    setLoadState(s => s === "error" ? "loading" : s);
    void readConfig();
    void readBudget(true).then(parsed => { if (parsed && alive.current) setAckBlocked(false); });
  };

  /** One action at a time; the reply is ignored after unmount or an account change. */
  const send = async (body: Record<string, unknown>): Promise<ControlPlaneResult | null> => {
    if (busyRef.current) {
      // Never silently drop a click: say why nothing happened. Nothing is queued or resent later.
      setNotice("Đang có thao tác khác, đợi xong rồi thử lại. Thao tác vừa bấm chưa được gửi.");
      return null;
    }
    busyRef.current = true; setBusy(true);
    try {
      const result = await invoke(body);
      if (!alive.current || result.code === "stale") return null;
      return result;
    } finally {
      busyRef.current = false;
      if (alive.current) setBusy(false);
    }
  };

  const fail = (result: ControlPlaneResult) => {
    const message = aiErrorMessage(result.code, {
      provider: result.body?.provider, modelId: result.body?.modelId, reason: result.body?.reason, gate: result.body?.gate,
      httpStatus: result.body?.httpStatus, providerErrorType: result.body?.providerErrorType,
    });
    if (message) setAlert({ message, reload: true });
  };

  if (loadState === "loading" && !status) return <section className="owner-panel ai-loading" role="status"><p>Đang đọc cổng và ngân sách…</p></section>;
  if (!status) {
    return <section className="owner-panel ai-load-error" role="alert">
      <p>Không đọc được cấu hình AI. Thử lại.</p>
      <button type="button" onClick={reloadAll}>Thử lại</button>
    </section>;
  }

  const { budget, providers, gate } = status;
  const statusOf = (p: AiProviderId) => providers.find(s => s.provider === p);
  const savedOrder: Order = { providers: budget.priority.providers, models: budget.priority.models };
  const orderStale = orderDraft !== null && orderDraft.base !== budget.priority.revision;
  // A stale draft is shown only in the read-only comparison box; the list shows what is saved now.
  const order = orderDraft && !orderStale ? orderDraft.value : savedOrder;
  const orderDirty = orderDraft !== null && (orderStale || !samePriority(orderDraft.value, savedOrder));
  const editOrder = (value: Order) => {
    if (orderStale) { setNotice("Thứ tự vừa đổi ở nơi khác: chọn “Áp lại chỉnh sửa của tôi” hoặc “Bỏ thay đổi của tôi” trước."); return; }
    setOrderDraft({ value, base: orderDraft?.base ?? budget.priority.revision });
  };
  const gemini = statusOf("gemini");
  const geminiEnd = gemini ? freeTierExpiry(gemini.freeTierExpiresAt, freeTierRow(budget.acknowledgements, gemini.keyFingerprint)) : null;
  const geminiState = gemini ? (gemini.mode === "free_test" || gemini.freeTierExpired ? expiryState(geminiEnd, gemini.freeTierExpired, now) : "none") : "none";
  const geminiExpiredUnresolved = geminiState === "expired" && gemini?.mode !== "paid";

  // ----- master switch conditions (AI1) -----
  const usableModel = (p: AiProviderId) => {
    const s = statusOf(p);
    if (!s || !providerReady(s)) return null;
    return modelsOf(savedOrder.models, p).find(m => modelUsable(s, priceFor(budget.prices, p, m.model_id), listing(lists[p], m.model_id, missing.includes(`${p} ${m.model_id}`)))) ?? null;
  };
  const anyReady = savedOrder.providers.some(p => providerReady(statusOf(p)));
  const firstUsable = savedOrder.providers.map(p => usableModel(p)).find(Boolean) ?? null;
  const capNonZero = !budget.cap_enabled || budget.daily_cap_micro_usd > 0;
  const staging = environment === undefined || environment === "staging";
  const openRouterFee = feePercentLabel(budget.prices.find(p => p.provider === "openrouter" && typeof p.fee_factor === "number")?.fee_factor);
  // The server's own gate booleans (read_ai_budget): a flag that is not exactly "true" is named here before the switch is tried.
  const gateMissing = gateMissingParts(gate && { ...gate, stagingUrl: staging ? gate.stagingUrl : undefined });
  const missingConditions = [
    !anyReady && "một cổng sẵn sàng", anyReady && !firstUsable && "giá còn mới", !capNonZero && "trần khác 0", !staging && "môi trường staging",
    gateMissing.length > 0 && `cổng staging (${gateMissing.join("; ")})`,
  ].filter(Boolean) as string[];

  const saveConfig = async (next: AiConfig, onDone: (saved: AiConfig) => void) => {
    const body = {
      action: "save_ai",
      config: {
        provider: isProviderId(next.provider) ? next.provider : "openrouter",
        enabled: next.enabled, model_id: next.model_id, system_prompt: next.system_prompt, temperature: next.temperature,
        max_output_tokens: next.max_output_tokens, per_user_daily_limit: next.per_user_daily_limit,
        global_daily_limit: next.global_daily_limit, version_no: next.version_no,
      },
    };
    const result = await send(body);
    if (!result) return;
    const saved = result.data?.config;
    if (saved && typeof saved === "object") {
      const savedConfig = saved as AiConfig;
      setConfig(savedConfig);
      // Our own save moves the version on; an untouched limits draft based on the version we just saved follows it.
      setLimitsDraft(d => d && d.base === next.version_no ? { ...d, base: savedConfig.version_no } : d);
      onDone(savedConfig);
      return;
    }
    fail(result);
  };

  const toggleSwitch = () => {
    setAlert(null); setNotice("");
    if (config.enabled) {
      void saveConfig({ ...config, enabled: false }, () => setNotice("Đã tắt Trợ lý AI. Lượt AI mới dừng ngay; học viên nhận gợi ý cơ bản."));
      return;
    }
    if (!firstUsable || missingConditions.length) return;
    void saveConfig({ ...config, enabled: true, provider: firstUsable.provider, model_id: firstUsable.model_id },
      () => setNotice("Đã bật Trợ lý AI cho học viên trả phí."));
  };

  // ----- cap -----
  const capStale = capDraft !== null && capDraft.base !== budget.cap_revision;
  const capInput = capDraft && !capStale ? capDraft.value : microToInput(budget.daily_cap_micro_usd);
  const saveCap = async () => {
    setCapError(""); setAlert(null); setNotice("");
    if (capStale) return;
    const parsed = parseUsdInput(capInput);
    if (!("micro" in parsed)) { setCapError(usdInputError(parsed.error)); return; }
    const micro = parsed.micro;
    const result = await send({ action: "set_ai_budget_cap", expectedRevision: budget.cap_revision, dailyCapMicroUsd: micro, capEnabled: true, confirmNoCap: false });
    if (!result) return;
    if (result.data?.cap) { setCapDraft(null); setNotice("Đã lưu trần. Có hiệu lực ngay cho lượt mới."); void readBudget(false); return; }
    fail(result);
  };
  const removeCap = async () => {
    setDialogError("");
    const result = await send({ action: "set_ai_budget_cap", expectedRevision: budget.cap_revision, dailyCapMicroUsd: budget.daily_cap_micro_usd, capEnabled: false, confirmNoCap: true });
    if (!result) return;
    if (result.data?.cap) { setDialog(null); setCapDraft(null); setNotice("Đã bỏ trần chi mỗi ngày."); void readBudget(false); return; }
    if (isConflictCode(result.code)) { setDialog(null); fail(result); return; }
    setDialogError(aiErrorMessage(result.code));
  };

  // ----- limits form (save_ai, always with provider) -----
  const limitsStale = limitsDraft !== null && limitsDraft.base !== config.version_no;
  const limits = limitsDraft && !limitsStale ? limitsDraft.value : limitsOf(config);
  const setLimit = (patch: Partial<Limits>) => limitsStale ? undefined : setLimitsDraft({ value: { ...limits, ...patch }, base: limitsDraft?.base ?? config.version_no });
  const saveLimits = async (event: FormEvent) => {
    event.preventDefault();
    setLimitsError(""); setAlert(null); setNotice("");
    if (limitsStale) return;
    const perUser = Number(limits.per_user_daily_limit);
    const global = Number(limits.global_daily_limit);
    const tokens = Number(limits.max_output_tokens);
    if (!Number.isInteger(perUser) || perUser < 1 || perUser > 50 || !Number.isInteger(global) || global < 1 || global > 500
      || !Number.isInteger(tokens) || tokens < 64 || tokens > 2048) {
      setLimitsError("Kiểm lại các số: lượt mỗi người 1 tới 50, lượt toàn hệ thống 1 tới 500, token 64 tới 2048.");
      return;
    }
    await saveConfig({ ...config, per_user_daily_limit: perUser, global_daily_limit: global, max_output_tokens: tokens, temperature: limits.temperature },
      saved => { setLimitsDraft(null); setNotice(`Đã lưu cấu hình AI · V${saved.version_no}.`); });
  };

  // ----- order -----
  const moveProvider = (index: number, delta: number) => {
    const providersNext = moveItem(order.providers, index, delta);
    editOrder({ ...order, providers: providersNext });
    const p = order.providers[index];
    const to = providersNext.indexOf(p);
    setAnnounce(positionAnnouncement(PROVIDER_LABEL[p], to, providersNext.length));
  };
  const moveModel = (provider: AiProviderId, index: number, delta: number) => {
    const group = modelsOf(order.models, provider);
    const next = moveModelWithinProvider(order.models, provider, index, delta);
    editOrder({ ...order, models: next });
    const item = group[index];
    if (item) setAnnounce(positionAnnouncement(item.model_id, modelsOf(next, provider).indexOf(next.find(m => m.provider === provider && m.model_id === item.model_id)!), group.length));
  };
  const saveOrder = async () => {
    setAlert(null); setNotice("");
    if (orderStale) return;
    const result = await send(priorityPayload(budget.priority.revision, order.providers, order.models));
    if (!result) return;
    if (result.data?.order) { setOrderDraft(null); setMissing([]); setNotice("Đã lưu thứ tự. Có hiệu lực cho lượt kế tiếp."); void readBudget(false); return; }
    if (result.code === "model_not_listed" && isProviderId(result.body?.provider) && typeof result.body?.modelId === "string") {
      const key = `${result.body.provider} ${result.body.modelId}`;
      setMissing(list => list.includes(key) ? list : [...list, key]);
    }
    fail(result);
  };

  // ----- acknowledgements (no automatic retry, ever) -----
  const sendAck = async (provider: AiProviderId, kind: "privacy" | "paid_tier_no_logs" | "free_tier_test", acknowledged: boolean, textVersion: string | null) => {
    setDialogError(""); setNotice("");
    // The words on screen are the bundled version; agreeing is only sent for exactly that version (the dialog also locks).
    if (acknowledged && textVersion !== bundledAckVersion(provider, kind)) return;
    const body: Record<string, unknown> = { action: "set_ai_provider_ack", provider, kind, acknowledged };
    if (acknowledged) body.textVersion = textVersion;
    const result = await send(body);
    if (!result) return;
    if (result.data?.acknowledgement) {
      setDialog(null);
      setHideSoon(false);
      setNotice(acknowledged ? "Đã ghi xác nhận." : "Đã rút xác nhận.");
      void readBudget(false);
      return;
    }
    if (result.code === "ack_text_outdated" || result.code === "ai_key_missing" || result.code === "owner_access_required" || result.code === "request_rejected" || result.code === "invalid_request") {
      setDialogError(aiErrorMessage(result.code, { provider }));
      return;
    }
    // 503 owner_service_unavailable, network or anything unknown: the record may or may not exist. Block every
    // acknowledgement button until the Owner reloads; nothing is resent.
    setAckBlocked(true);
    setDialog(null);
    setAlert({ message: aiErrorMessage("unknown"), reload: true });
  };

  // ----- prices -----
  const submitPrice = (body: PriceBody) => send(body);
  const priceSaved = (provider: AiProviderId, modelId: string, replace?: string) => {
    setDialog(null);
    const base = order;
    let models = base.models;
    if (!models.some(m => m.provider === provider && m.model_id === modelId)) {
      if (replace) models = models.map(m => m.provider === provider && m.model_id === replace ? { provider, model_id: modelId } : m);
      else models = [...models, { provider, model_id: modelId }];
      editOrder({ ...base, models });
      setNotice("Đã lưu giá. Bấm “Lưu thứ tự” để model vào danh sách chạy.");
    } else {
      setNotice("Đã lưu giá.");
    }
    void readBudget(false);
  };
  const removeModel = (provider: AiProviderId, modelId: string) => {
    setDialog(null);
    editOrder({ ...order, models: order.models.filter(m => !(m.provider === provider && m.model_id === modelId)) });
  };

  const nextReadyLabel = (excluded: AiProviderId) => {
    const next = savedOrder.providers.find(p => p !== excluded && providerReady(statusOf(p)));
    if (!next) return null;
    return next === "gemini" && gemini?.mode === "free_test" ? "Gemini, chế độ thử nghiệm" : PROVIDER_LABEL[next];
  };

  /** Acknowledgement dialogs capture the server's text version now; that captured version is what a confirm sends. */
  const openDialog = (d: AiDialogState) => {
    setDialogError(""); setAlert(null);
    if (d.kind === "ack") setDialog({ ...d, textVersion: statusOf(d.provider)?.ackTextVersion ?? null });
    else if (d.kind === "freeTier" || d.kind === "freeTierRenew") setDialog({ ...d, textVersion: gemini?.freeTierAckTextVersion ?? null });
    else setDialog(d);
  };
  const reloadPage = () => window.location.reload();
  const closeDialog = () => { setDialog(null); setDialogError(""); };
  const goGemini = () => {
    setSection("order");
    window.setTimeout(() => document.getElementById("ai-provider-gemini")?.focus(), 0);
  };

  // ----- money -----
  const cap = budget.daily_cap_micro_usd;
  const used = capUsedPercent(budget.spent_micro_usd, budget.held_micro_usd, cap);
  const widths = meterWidths(budget.spent_micro_usd, budget.held_micro_usd, cap);
  const spentPct = Math.round(widths.spent);
  const heldPct = Math.round(widths.held);
  const reached = budget.cap_enabled && cap > 0 && budget.remaining_micro_usd !== null && budget.remaining_micro_usd <= 0;
  const modelCount = order.models.length;

  return <div className="ai-owner">
    <nav className="ai-nav" aria-label="Các phần của Trợ lý AI">
      {NAV.map(item => <button key={item.id} type="button" aria-current={section === item.id ? "page" : undefined} onClick={() => setSection(item.id)}>
        <b>{item.title}</b><small>{item.sub(modelCount)}</small>
      </button>)}
      <p className="ai-small">Một lần đọc khi mở tab. Số không tự chạy lại; bấm “Tải lại” để đọc mới.</p>
    </nav>

    <div className="ai-main">
      <header className="ai-header">
        <div>
          <h2>Trợ lý AI — Cổng và ngân sách</h2>
          <p className="ai-small">Ngày tính tiền {formatCalendarDate(budget.budget_day)} · theo giờ Việt Nam (0 giờ tới 24 giờ) · đọc lúc {formatVnClock(readAt)}</p>
        </div>
        <span className={config.enabled ? "ai-chip is-ok" : "ai-chip is-off"}>{config.enabled ? "Đang bật" : "Đang tắt"}</span>
        <button type="button" onClick={reloadAll} disabled={busy}>Tải lại</button>
      </header>

      {alert && <div className="owner-error ai-alert" role="alert"><p>{alert.message}</p>{alert.reload && <button type="button" onClick={reloadAll}>Tải lại</button>}</div>}
      {notice && <p className="owner-success" role="status">{notice}</p>}
      <p className="ai-sr" aria-live="polite">{announce}</p>

      {gemini?.mode === "free_test" && geminiState !== "expired" && <div className="ai-warnbox is-amber ai-banner">
        <p><b>Gemini đang ở chế độ thử nghiệm miễn phí:</b> Google có thể dùng nội dung để cải thiện sản phẩm và người xem duyệt; chỉ nhóm thử. <b>Hết hạn {formatVnDateTime(geminiEnd)} ({daysLeftLabel(geminiEnd, now)}).</b></p>
        {section !== "order" && <button type="button" onClick={goGemini}>Xem cổng Gemini</button>}
      </div>}
      {geminiState === "soon" && gemini?.mode === "free_test" && !hideSoon && <div className="ai-warnbox is-amber">
        <p><b>Sắp hết hạn: {formatVnDateTime(geminiEnd)} ({daysLeftLabel(geminiEnd, now)}).</b></p>
        <div className="ai-warn-actions">
          <button type="button" disabled={busy || ackBlocked} onClick={() => openDialog({ kind: "freeTierRenew" })}>Ghi lại (kiểm lại)…</button>
          <button type="button" onClick={() => setHideSoon(true)}>Để hết hạn</button>
        </div>
      </div>}
      {geminiExpiredUnresolved && section !== "order" && <GeminiExpired end={geminiEnd} onOpen={openDialog} busy={busy || ackBlocked} />}

      {section === "overview" && <>
        <section className="owner-panel ai-section" aria-labelledby="ai-switch-title">
          <div className="ai-switch-row">
            <div>
              <h3 id="ai-switch-title">Công tắc chính: Trợ lý AI cho học viên trả phí</h3>
              <p className="ai-small">Tắt là dừng mọi lượt AI mới ngay. Học viên nhận gợi ý cơ bản. Lượt đang chạy vẫn tính tiền.</p>
            </div>
            <button type="button" role="switch" aria-checked={config.enabled} aria-labelledby="ai-switch-title ai-switch-state" className="ai-switch"
              disabled={busy || (!config.enabled && (missingConditions.length > 0 || !firstUsable))} onClick={toggleSwitch}>
              <span aria-hidden="true" /><b id="ai-switch-state">{config.enabled ? "Đang bật" : "Đang tắt"}</b>
            </button>
          </div>
          <p className="ai-conditions">Điều kiện bật: {[["1 cổng sẵn sàng", anyReady], ["giá còn mới", Boolean(firstUsable)], ["trần khác 0", capNonZero], ["môi trường: staging", staging]].map(([text, ok]) =>
            <span key={String(text)} className={ok ? "ai-chip is-ok" : "ai-chip is-off"}>{text}</span>)}</p>
          {!config.enabled && missingConditions.length > 0
            ? <p className="ai-inline-note">Thiếu: {missingConditions.join(", ")}</p>
            : <p className="ai-small">Thiếu điều kiện nào thì nút bật bị khóa và ghi rõ thiếu gì.</p>}
          <p className="ai-small">Chip “môi trường” chỉ đọc tên môi trường của trang này. Cổng chi tiền do máy chủ quyết định: màn này không mở hay khoá được việc gọi cổng AI.</p>
        </section>

        <section className="owner-panel ai-section" aria-labelledby="ai-money-title">
          <div className="ai-section-head">
            <div>
              <h3 id="ai-money-title">Tiền hôm nay (ước tính)</h3>
              <p className="ai-small">Bản ghi trần số {budget.cap_revision} · đổi lần cuối {formatVnShort(budget.cap_updated_at)} bởi Owner</p>
            </div>
            {!budget.cap_enabled && <span className="ai-chip is-amber">Không đặt trần</span>}
            {reached && <span className="ai-chip is-bad">Hết trần ngày</span>}
          </div>
          <dl className="ai-kpis">
            <div><dt>Đã dùng</dt><dd>{formatMicroUsd(budget.spent_micro_usd)}</dd></div>
            <div><dt>Đang giữ chỗ</dt><dd>{formatMicroUsd(budget.held_micro_usd)}</dd></div>
            {budget.cap_enabled && <div><dt>Còn lại</dt><dd>{formatMicroUsd(budget.remaining_micro_usd)}</dd></div>}
            {budget.cap_enabled && <div><dt>Trần hôm nay</dt><dd>{formatMicroUsd(cap)}</dd></div>}
          </dl>
          {budget.cap_enabled && cap > 0 && <div className="ai-meter" role="img" aria-label={`Đã dùng ${spentPct}%, đang giữ ${heldPct}%, còn ${Math.max(0, 100 - spentPct - heldPct)}%`}>
            <span className="is-spent" style={{ width: `${widths.spent}%` }} /><span className="is-held" style={{ width: `${widths.held}%` }} />
          </div>}
          {budget.cap_enabled && cap === 0 && <div className="ai-warnbox is-bad"><p>Trần bằng 0: mọi lượt AI dừng hôm nay và các ngày sau, tới khi bạn đổi trần.</p></div>}
          {reached && cap > 0 && <div className="ai-warnbox is-bad"><p><b>Đã dùng hết {formatMicroUsd(cap)} hôm nay.</b> AI dừng tới 0 giờ ngày mai. Học viên đang nhận gợi ý cơ bản.</p><p className="ai-small">Nâng trần thì lượt mới chạy lại ngay. <button type="button" className="ai-link" onClick={() => document.getElementById("ai-cap-input")?.focus()}>Đổi trần…</button></p></div>}
          {!reached && budget.cap_enabled && cap > 0 && budget.warning && <div className="ai-warnbox is-amber"><p><b>Đã dùng {used ?? 0}% trần hôm nay.</b> Khi chạm trần, mọi lượt AI dừng tới 0 giờ ngày mai (giờ Việt Nam). Học viên lặng lẽ nhận gợi ý cơ bản, không thấy thông báo lỗi.</p></div>}
          {!budget.cap_enabled && <div className="ai-warnbox is-amber"><p>Đang không có trần ngày từ {formatVnShort(budget.cap_updated_at)}. Tiền chỉ dừng theo giới hạn lượt và hạn mức trên trang của từng cổng.</p></div>}
          <p className="ai-small">Đã tính xong {budget.settled_count} lượt · đang giữ {budget.held_count} · chỗ giữ quá 5 phút được tính như đã dùng: {budget.expired_hold_count} · bị chặn hôm nay: {budget.blocked_count}{budget.blocked_count > 0 && gemini?.freeTierExpired ? " (có lúc Gemini đã hết hạn thử nghiệm)" : ""}. Số tiền = số token × giá Owner nhập; {openRouterFee ? `qua OpenRouter cộng phí nạp ${openRouterFee} (theo máy chủ);` : "cộng phí của cổng nếu máy chủ báo có;"} lượt qua Gemini thử nghiệm tính US$0 nhưng vẫn đếm lượt{budget.free_tier_attempt_count > 0 ? ` (hôm nay ${budget.free_tier_attempt_count} lượt)` : ""}. Hoá đơn thật xem ở trang của từng cổng.</p>
        </section>

        <section className="owner-panel ai-section" aria-labelledby="ai-cap-title">
          <h3 id="ai-cap-title">Trần chi mỗi ngày</h3>
          <div className="ai-cap-options" role="radiogroup" aria-labelledby="ai-cap-title">
            <label className="ai-radio">
              <input type="radio" name="ai-cap-mode" checked={budget.cap_enabled} onChange={() => document.getElementById("ai-cap-input")?.focus()} />
              <span><b>Đặt trần</b><small>Mặc định giai đoạn thử: US$1,00 mỗi ngày. Đặt 0 là dừng mọi lượt AI.</small></span>
            </label>
            <div className="ai-cap-field">
              <label className="owner-field">Trần (US$ / ngày)<input id="ai-cap-input" inputMode="decimal" value={capInput} readOnly={capStale}
                onChange={e => setCapDraft({ value: e.target.value, base: capDraft?.base ?? budget.cap_revision })} /></label>
              <button type="button" className="owner-primary" disabled={busy || capStale} onClick={() => { void saveCap(); }}>{budget.cap_enabled ? "Lưu trần" : "Đặt lại trần…"}</button>
            </div>
            {!budget.cap_enabled && <p className="ai-small">Đặt lại trần có hiệu lực ngay.</p>}
            <label className="ai-radio">
              <input type="radio" name="ai-cap-mode" checked={!budget.cap_enabled} disabled={busy} onChange={() => { if (budget.cap_enabled) openDialog({ kind: "noCap" }); }} />
              <span><b>Không đặt trần</b><small>MCY không tự dừng AI vì tiền trong ngày. Chọn là mở hộp xác nhận.</small></span>
            </label>
          </div>
          {capStale && capDraft && <StaleDraft what="Trần chi mỗi ngày"
            theirs={budget.cap_enabled ? `${formatMicroUsd(budget.daily_cap_micro_usd)} mỗi ngày` : "Không đặt trần"} mine={`US$ ${capDraft.value}`}
            onRebase={() => setCapDraft({ value: capDraft.value, base: budget.cap_revision })} onDiscard={() => { setCapDraft(null); setCapError(""); }} />}
          {capError && <p className="owner-error" role="alert">{capError}</p>}
          <p className="ai-small">Đổi trần có hiệu lực ngay cho lượt mới; có nhật ký (ai, lúc nào, từ bao nhiêu thành bao nhiêu).</p>
        </section>

        <form className="owner-panel ai-section owner-ai-form" aria-labelledby="ai-limits-title" onSubmit={event => { void saveLimits(event); }}>
          <h3 id="ai-limits-title">Giới hạn lượt và độ dài</h3>
          <div className="owner-config-grid">
            <label className="owner-field">Lượt mỗi người / 24 giờ<input type="number" min="1" max="50" value={limits.per_user_daily_limit} disabled={limitsStale} onChange={e => setLimit({ per_user_daily_limit: e.target.value })} /><small>Tối đa 50.</small></label>
            <label className="owner-field">Lượt toàn hệ thống / 24 giờ<input type="number" min="1" max="500" value={limits.global_daily_limit} disabled={limitsStale} onChange={e => setLimit({ global_daily_limit: e.target.value })} /><small>Tối đa 500.</small></label>
            <label className="owner-field">Token đầu ra tối đa mỗi lần<input type="number" min="64" max="2048" value={limits.max_output_tokens} disabled={limitsStale} onChange={e => setLimit({ max_output_tokens: e.target.value })} /><small>64 tới 2048.</small></label>
            <label className="owner-field">Mức sáng tạo <strong>{limits.temperature.toFixed(2).replace(".", ",")}</strong><input type="range" min="0" max="0.7" step="0.05" value={limits.temperature} disabled={limitsStale} onChange={e => setLimit({ temperature: Number(e.target.value) })} /><small>0 tới 0,70 · chỉ áp dụng cho OpenRouter.</small></label>
          </div>
          {limitsStale && limitsDraft && <StaleDraft what="Giới hạn lượt và độ dài" theirs={limitsLabel(limitsOf(config))} mine={limitsLabel(limitsDraft.value)}
            onRebase={() => setLimitsDraft({ value: limitsDraft.value, base: config.version_no })} onDiscard={() => { setLimitsDraft(null); setLimitsError(""); }} />}
          {limitsError && <p className="owner-error" role="alert">{limitsError}</p>}
          <div className="owner-form-footer"><span>Cấu hình AI · V{config.version_no}</span><button className="owner-primary" type="submit" disabled={busy || limitsStale}>{busy ? "Đang lưu…" : "Lưu cấu hình"}</button></div>
        </form>
      </>}

      {section === "order" && <AiProvidersSection
        budget={budget} statuses={providers} order={order.providers} models={order.models} dirty={orderDirty} lists={lists}
        stale={orderStale && orderDraft ? <StaleDraft what="Thứ tự cổng và model" theirs={orderLabel(savedOrder)} mine={orderLabel(orderDraft.value)}
          onRebase={() => setOrderDraft({ value: orderDraft.value, base: budget.priority.revision })} onDiscard={() => { setOrderDraft(null); setAnnounce(""); }} /> : null}
        missing={missing} now={now} busy={busy} ackBlocked={ackBlocked} geminiExpiry={{ end: geminiEnd, state: geminiState }}
        onMoveProvider={moveProvider} onMoveModel={moveModel} onSave={() => { void saveOrder(); }} onDiscard={() => { setOrderDraft(null); setAnnounce(""); }}
        onReloadLists={() => { for (const p of AI_PROVIDER_IDS) { if (statusOf(p)?.keyConfigured) void loadList(p); } }}
        onRetryList={p => { void loadList(p); }} onOpen={openDialog} />}

      {section === "failover" && <FailoverRules />}

      {section === "legacy" && <section className="owner-panel ai-section">
        <label className="owner-field">Prompt hội thoại trước đây · chỉ đọc
          <textarea rows={7} value={config.system_prompt} readOnly />
          <small>Được giữ để tương thích cấu hình cũ. Luồng chọn buổi đã duyệt dùng quy tắc cố định ở server và không sử dụng prompt này.</small>
        </label>
      </section>}
    </div>

    {dialog?.kind === "noCap" && <NoCapDialog capMicro={budget.daily_cap_micro_usd} globalLimit={config.global_daily_limit} busy={busy} error={dialogError} onCancel={closeDialog} onConfirm={() => { void removeCap(); }} />}
    {dialog?.kind === "ack" && statusOf(dialog.provider) && <AckDialog status={statusOf(dialog.provider)!} ack={dialog.ack} textVersion={dialog.textVersion ?? null} busy={busy} error={dialogError} blocked={ackBlocked}
      onCancel={closeDialog} onReloadPage={reloadPage} onConfirm={() => { void sendAck(dialog.provider, dialog.ack, true, dialog.textVersion ?? null); }} />}
    {dialog?.kind === "withdraw" && <WithdrawDialog provider={dialog.provider} ack={dialog.ack} nextLabel={nextReadyLabel(dialog.provider)} busy={busy} error={dialogError} blocked={ackBlocked}
      onCancel={closeDialog} onConfirm={() => { void sendAck(dialog.provider, dialog.ack, false, null); }} />}
    {dialog?.kind === "freeTier" && gemini && <FreeTierDialog status={gemini} textVersion={dialog.textVersion ?? null} busy={busy} error={dialogError} blocked={ackBlocked}
      onCancel={closeDialog} onReloadPage={reloadPage} onConfirm={() => { void sendAck("gemini", "free_tier_test", true, dialog.textVersion ?? null); }} />}
    {dialog?.kind === "freeTierRenew" && gemini && <FreeTierRenewDialog status={gemini} textVersion={dialog.textVersion ?? null} row={freeTierRow(budget.acknowledgements, gemini.keyFingerprint)} now={now} busy={busy} error={dialogError} blocked={ackBlocked}
      onCancel={closeDialog} onReloadPage={reloadPage} onConfirm={() => { void sendAck("gemini", "free_tier_test", true, dialog.textVersion ?? null); }} />}
    {dialog?.kind === "freeTierOff" && <FreeTierOffDialog busy={busy} error={dialogError} blocked={ackBlocked}
      onCancel={closeDialog} onConfirm={() => { void sendAck("gemini", "free_tier_test", false, null); }} />}
    {dialog?.kind === "price" && <PriceDialog provider={dialog.provider} modelId={dialog.modelId} row={priceFor(budget.prices, dialog.provider, dialog.modelId)}
      freeTier={dialog.provider === "gemini" && gemini?.mode === "free_test"} reverify={dialog.reverify} submit={submitPrice}
      onSaved={id => priceSaved(dialog.provider, id)} onRemove={() => removeModel(dialog.provider, dialog.modelId)} onCancel={closeDialog} onReload={reloadAll} />}
    {dialog?.kind === "add" && <AddModelDialog provider={dialog.provider} list={lists[dialog.provider]} existing={modelsOf(order.models, dialog.provider).map(m => m.model_id)}
      prices={budget.prices} freeTier={dialog.provider === "gemini" && gemini?.mode === "free_test"} replace={dialog.replace} submit={submitPrice}
      onSaved={id => priceSaved(dialog.provider, id, dialog.replace)} onCancel={closeDialog} onReloadList={() => { void loadList(dialog.provider); }} onReload={reloadAll} />}
  </div>;
}

function FailoverRules() {
  return <section className="owner-panel ai-section ai-failover" aria-labelledby="ai-failover-title">
    <h2 id="ai-failover-title">Khi lỗi thì sao?</h2>
    <p className="ai-small">Quy tắc cố định trong mã. Bạn đổi được thứ tự, không đổi được quy tắc.</p>
    <div className="ai-warnbox"><p><b>Khi lỗi, lời nhắc có thể được gửi tới cổng kế tiếp trong danh sách.</b> Vì vậy chỉ cổng có khóa và xác nhận còn hiệu lực mới được thử.</p></div>
    <div className="ai-card">
      <h3>Trước khi gọi: bỏ qua ngay, không tốn tiền</h3>
      <p className="ai-chips">
        <span className="ai-chip">cổng chưa có khóa</span>
        <span className="ai-chip">cổng thiếu xác nhận (Gemini cần quyền riêng tư và một chế độ: gói trả phí hoặc thử nghiệm còn hạn)</span>
        <span className="ai-chip">cổng không có model nào</span>
        <span className="ai-chip">model có giá cũ hơn 30 ngày hoặc thiếu giá</span>
        <span className="ai-chip">model không còn trong danh sách của nhà cung cấp</span>
        <span className="ai-chip">model giá 0 khi Gemini không ở chế độ thử nghiệm</span>
      </p>
    </div>
    <div className="ai-card">
      <h3>Thứ tự thử (theo danh sách của bạn)</h3>
      <ol className="ai-steps">
        <li><b>Cổng 1 · model 1</b><small>Lượt bắt đầu ở đây.</small></li>
        <li><b>Cổng 1 · model 2</b><small>khi model 1 gặp lỗi tạm thời</small></li>
        <li><b>Cổng 2 · model 1</b><small>khi hết model của cổng 1, hoặc lỗi cả cổng</small></li>
        <li><b>Hết danh sách</b><small>Học viên nhận gợi ý cơ bản.</small></li>
      </ol>
      <div className="ai-two">
        <div>
          <h4>Lỗi tạm thời → model kế tiếp của cùng cổng</h4>
          <ul>
            <li>cổng không trả lời, quá tải, quá nhanh (lỗi 5xx, 529, 429), mất kết nối, hết giờ chờ</li>
            <li>Gemini gói miễn phí báo chờ vì hết giới hạn lượt của gói</li>
            <li>câu trả lời bị cắt giữa chừng</li>
            <li>câu trả lời sai khuôn MCY cần</li>
            <li>model không còn trong danh sách của cổng; giá thiếu hoặc cũ</li>
          </ul>
        </div>
        <div>
          <h4>Lỗi cả cổng → nhảy sang cổng kế tiếp</h4>
          <ul>
            <li>cổng báo hết hạn mức tiêu bạn đặt trên trang của cổng</li>
            <li>không đọc được danh sách model của cổng</li>
            <li>khóa bị cổng từ chối</li>
          </ul>
        </div>
      </div>
    </div>
    <div className="ai-card">
      <h3>Không bao giờ chuyển: dừng và dùng gợi ý cơ bản</h3>
      <ul>
        <li><b>Model từ chối</b> hoặc <b>bộ lọc an toàn chặn</b>: không đem câu hỏi đi hỏi model khác cho tới khi có câu “qua”.</li>
        <li><b>Hết trần tiền hôm nay</b>: dừng cho cả ngày, không thử cổng nào nữa.</li>
        <li><b>Cấu hình vừa đổi</b> ở nơi khác giữa chừng.</li>
        <li><b>Đồng ý hoặc trạng thái của học viên vừa đổi</b> (ví dụ vừa rút đồng ý AI).</li>
      </ul>
    </div>
    <div className="ai-two">
      <div className="ai-card"><h3>Tiền khi tự chuyển</h3><p>Mỗi lần thử giữ chỗ và tính tiền riêng. Lần thử đã gửi đi mà lỗi vẫn tính ở mức cao nhất có thể. Học viên chỉ bị trừ <b>một</b> lượt dù thử mấy cổng.</p></div>
      <div className="ai-card"><h3>Giới hạn chờ</h3><p>Mã có số lần thử tối đa và tổng thời gian chờ cho một lượt. Quá hạn thì học viên nhận gợi ý cơ bản.</p><p className="ai-small">Trong mã (Owner 6/12): tối đa {AI_TURN_LIMITS.maxAttempts} lần thử một lượt; tổng chờ tối đa {AI_TURN_LIMITS.turnDeadlineMs / 1000} giây; mỗi lần thử tối đa {AI_TURN_LIMITS.attemptTimeoutMs / 1000} giây.</p></div>
    </div>
  </section>;
}
