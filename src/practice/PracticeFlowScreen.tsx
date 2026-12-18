import { newId } from "../compat";
import { useEffect, useMemo, useRef, useState } from "react";
import { MobileScroll } from "../mobile";
import { getAccountBoundSupabaseClient } from "../backend/supabase";
import { eligibleSessions, isReviewedSession, type PracticeContext, type PracticeResult, type PracticeSession } from "../../supabase/functions/_shared/practiceContract";
import { LessonReader } from "./LessonReader";
import { InfoButton } from "../app/ui/InfoSheet";
import { formatMessage, msg, type AppLocale, type MessageKey } from "../i18n";
import { areasForRegions, findLessons, LESSON_AREAS, type FoundLesson } from "../courses/lessonFinder";
import type { FreeCourse } from "../courses/freeCourses";
import { CLIENT_TURN_TIMEOUT_MS, startTurnGuard } from "./turnGuard";
import { autoSelectAllowed, autoSelectKey, createAutoSelect, LAYER2_SILENT_ERRORS, PRACTICE_CONTRACT_V2, readLayer2Answer, resolveLayer2Choice, selectPlanBody, type Layer2Selected, type Layer2Target, type PracticeContractVersion } from "./layer2Client";
import type { ChutRegionId } from "../chut/sequences";
import { AI_CLIENT_ENABLED } from "../app/aiClientGate";

export { CLIENT_TURN_TIMEOUT_MS };

type Props = {
  context: Omit<PracticeContext, "revision" | "pace" | "guidance" | "floor">;
  userId: string | null;
  consentCurrent: boolean;
  active: boolean;
  previousWasTooFast: boolean;
  onBrowse(): void;
  onConsent(): void;
  onAdjust(): void;
  onReflect(title: string, endedEarly: boolean): void;
  /** Board AI11: "Bắt đầu" on a rule-based suggestion opens the reviewed lesson in the existing lesson page. */
  onOpenLesson(courseId: string, lessonId: string): void;
  /** Board AI11: "Tôi đang đau hoặc khó chịu" opens the fixed stop screen. */
  onPain(): void;
  /** AI6: result line after the free-tier test invite, or the trial-ended note. */
  notice?: React.ReactNode;
  /** U4: the contract the capability answer confirmed; v2 sends layer-2 requests, anything else keeps the v1 flow. */
  contract?: PracticeContractVersion | null;
  /** U4 (board AI11): "Bắt đầu" on a layer-2 Chút pick opens the existing Chút flow for that area. */
  onOpenChut?(regionId: ChutRegionId): void;
  /** U5 (board AI11 stop 1): the practice capability answered "ready"; with a v2 contract the screen asks layer 2 on its own once. */
  capabilityReady?: boolean;
};

type RuleSuggestion = { items: FoundLesson[]; area: string | null; matched: boolean };

/** Board AI11 slot 1: a rule-based suggestion that shows at once, from the reviewed catalogue only. Areas come from the
 * check-in regions; nothing is sent anywhere. */
export function ruleSuggestion(courses: readonly FreeCourse[], regions: readonly string[], minutes: number): RuleSuggestion {
  const visible = courses.map(course => ({ ...course, lessons: course.lessons.filter(lesson => lesson.visibility === "public" || lesson.visibility === "unlisted") }));
  const fits = (item: FoundLesson) => Number.isFinite(item.seconds) && item.seconds <= minutes * 60;
  const area = areasForRegions(regions)[0] ?? null;
  const matches = findLessons(visible, { area: area ?? "whole-body" }).filter(fits);
  if (matches.length) return { items: matches.slice(0, 3), area, matched: true };
  const nearest = findLessons(visible, {}).filter(fits).sort((a, b) => a.seconds - b.seconds);
  return { items: nearest.slice(0, 3), area, matched: false };
}

function useRuleSuggestion(regions: readonly string[], minutes: number): { rule: RuleSuggestion | null; courses: readonly FreeCourse[] | null } {
  const [courses, setCourses] = useState<readonly FreeCourse[] | null>(null);
  useEffect(() => {
    let active = true;
    void import("../courses/contentSnapshot").then(snapshot => snapshot.loadCatalog()).then(({ courses: loaded }) => { if (active) setCourses(loaded); }).catch(() => { if (active) setCourses([]); });
    return () => { active = false; };
  }, []);
  const key = regions.join(",");
  const rule = useMemo(() => courses ? ruleSuggestion(courses, key ? key.split(",") : [], minutes) : null, [courses, key, minutes]);
  return { rule, courses };
}

/** Area name in the learner's language (English strings must not embed the Vietnamese catalogue label). */
function areaLabel(area: string | null, locale: AppLocale): string {
  const known = LESSON_AREAS.find(item => item.id === area);
  return known ? msg(locale, `result.area.${known.id}` as MessageKey) : "";
}

export default function PracticeFlowScreen(p: Props) {
  const [pace, setPace] = useState<PracticeContext["pace"]>(null);
  const [guidance, setGuidance] = useState<PracticeContext["guidance"]>(null);
  const [floor, setFloor] = useState<PracticeContext["floor"]>("allowed");
  const [result, setResult] = useState<PracticeResult | null>(null);
  /** U4: a layer-2 pick (an id + version only); it is shown only if it resolves in the loaded catalogue. */
  const [pick, setPick] = useState<Layer2Selected | null>(null);
  const [pending, setPending] = useState<"select_plan" | "start_plan" | null>(null);
  /** Counts clarification answers; each answer asks the assistant again once, with the answered context. */
  const [reask, setReask] = useState(0);
  const [error, setError] = useState("");
  const [practising, setPractising] = useState(false);
  const [stopped, setStopped] = useState(false);
  const base = JSON.stringify(p.context);
  const context = useMemo((): PracticeContext => ({ ...JSON.parse(base), revision: newId(), pace, guidance, floor }), [base, pace, guidance, floor]);
  const signature = `${p.userId}:${p.consentCurrent}:${p.active}:${context.revision}`;
  const current = useRef(signature); current.current = signature;
  const generation = useRef(0);
  const abort = useRef<AbortController | null>(null);
  /** U5: the in-flight guard; a second request (automatic or tapped) never leaves while one is open. */
  const busy = useRef(false);
  const cancel = () => { generation.current++; abort.current?.abort(); busy.current = false; };
  useEffect(() => { cancel(); setPace(null); setGuidance(null); setFloor("allowed"); setStopped(false); }, [p.userId]);
  useEffect(() => { cancel(); setPending(null); setResult(null); setPick(null); setPractising(false); setError(""); return cancel; }, [signature]);
  const plan = result?.status === "selected" && result.contextRevision === context.revision ? result.plan : null;
  /** `auto` (U5): the request the screen sends on its own; every failure of it is silent and the rule suggestion stays. */
  const invoke = async (action: "select_plan" | "start_plan", auto = false) => {
    // B12 (Owner 19/12): never a request to the assistant while the AI client is off (the route is not offered either).
    if (!AI_CLIENT_ENABLED) return;
    if (busy.current || pending || stopped || !p.userId || !p.consentCurrent || !p.active) return;
    if (auto && typeof navigator !== "undefined" && navigator.onLine === false) return;
    busy.current = true;
    const requestSignature = signature;
    const token = ++generation.current;
    const controller = new AbortController(); abort.current = controller;
    const valid = () => token === generation.current && current.current === requestSignature && !controller.signal.aborted;
    // Past the Edge deadline: stop waiting without a message; the rule-based suggestion stays (board AI11 slot 3).
    const stopGuard = startTurnGuard(() => { if (token === generation.current) { cancel(); setPending(null); } });
    setPending(action); setError("");
    // U4: layer 2 only when the capability answer confirmed v2; otherwise the v1 request is unchanged.
    const layer2 = action === "select_plan" && p.contract === PRACTICE_CONTRACT_V2;
    const requestId = newId();
    try {
      const client = await getAccountBoundSupabaseClient(p.userId);
      if (!valid()) return;
      const { data, error: failure } = await client.functions.invoke("mcy-ai-assistant", {
        signal: controller.signal,
        body: action === "select_plan" ? selectPlanBody(p.contract ?? null, requestId, context) : { action, sessionId: plan?.id, contentVersion: plan?.version, context },
      });
      if (!valid()) return;
      if (failure) {
        let code = "";
        const response = (failure as { context?: unknown }).context;
        if (response instanceof Response) { try { code = (await response.clone().json()).error ?? ""; } catch { /* sanitized */ } }
        if (!valid()) return;
        if (code === "current_ai_consent_required") throw new Error("Đồng ý AI cần được xác nhận lại trong Quyền riêng tư.");
        if (code === "ai_usage_limit_reached") throw new Error("Đã chạm giới hạn lượt trong ngày. Bạn vẫn có thể tự chọn bài học.");
        if (code === "plan_no_longer_available" || code === "ai_context_changed") { setResult(null); throw new Error("Lựa chọn hoặc cấu hình đã thay đổi. Hãy xem lại trước khi chọn buổi mới."); }
        // Board AI11: layer 2 unavailable or unreachable is silent; the rule-based suggestion stays as it is.
        if (layer2 && (auto || !code || LAYER2_SILENT_ERRORS.includes(code))) return;
        throw new Error("Chưa nhận được xác nhận từ trợ lý. Không tự gửi lại; hãy kiểm tra lựa chọn hoặc tự chọn bài học.");
      }
      if (layer2) {
        // Board AI11: a v2 answer that is not a valid pick or a known answer for this revision is dropped silently.
        const answer = readLayer2Answer(data, requestId, context.revision);
        if (answer.kind === "pick") { setResult(null); setPick(answer.selected); }
        else if (answer.kind === "result") setResult(answer.result as PracticeResult);
        return;
      }
      if (!data || data.contextRevision !== context.revision) throw new Error("Kết quả không thuộc lựa chọn hiện tại.");
      if (data.status === "selected") {
        if (!isReviewedSession(data.plan) || !eligibleSessions([data.plan], context).length || typeof data.reason !== "string") throw new Error("Buổi học chưa có xác nhận hợp lệ.");
        if (action === "start_plan" && (data.plan.id !== plan?.id || data.plan.version !== plan?.version)) throw new Error("Phiên bản buổi học đã thay đổi.");
        setResult(data as PracticeResult);
        if (action === "start_plan") setPractising(true);
      } else if (action === "select_plan" && (data.status === "no_match" || data.status === "safety_stop" || (data.status === "clarification" && ["pace", "guidance"].includes(data.question)))) setResult(data as PracticeResult);
      else throw new Error("Chưa có kế hoạch hợp lệ.");
    } catch (cause) { if (valid() && !auto) setError(cause instanceof Error ? cause.message : "Chưa mở được trợ lý."); }
    finally { stopGuard(); if (valid()) setPending(null); if (token === generation.current) busy.current = false; }
  };
  // A clarification answer changes the context revision, and the reset effect above clears the question. Ask again
  // once with the answer so the flow continues (pace, then guidance if the assistant still needs it). The question
  // disappears on the first answer, so one answer can only start one request. Declared after the reset effect.
  useEffect(() => { if (reask) void invoke("select_plan"); }, [reask]); // eslint-disable-line react-hooks/exhaustive-deps
  const answer = (apply: () => void) => { apply(); setReask(n => n + 1); };
  // U5 (board AI11 stop 1): the rule suggestion shows at once and layer 2 runs on its own, once per screen open and context
  // revision (createAutoSelect). Declared after the reset effect, so a new revision is cleared before it is asked.
  const auto = useRef<ReturnType<typeof createAutoSelect> | null>(null);
  if (!auto.current) auto.current = createAutoSelect();
  const autoAllowed = autoSelectAllowed({
    contract: p.contract, capabilityReady: Boolean(p.capabilityReady), signedIn: Boolean(p.userId), consentCurrent: p.consentCurrent, active: p.active,
    online: typeof navigator === "undefined" || navigator.onLine !== false, stopped, answered: Boolean(result || pick),
  });
  // The key names the account as well: an account switch inside the pause cancels the timer (the cleanup runs) and the
  // old account's closure never sends; the new account is evaluated on its own gate (review of U5).
  useEffect(() => {
    const controller = auto.current;
    controller?.sync(autoSelectKey(p.userId, context.revision), autoAllowed, () => { void invoke("select_plan", true); });
    return () => controller?.cancel();
  }, [autoAllowed, context.revision, p.userId]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Board AI11 "Dừng": stop waiting for the assistant and keep the rule-based suggestion, silently. */
  const stopWaiting = () => { cancel(); setPending(null); };
  const stop = () => { cancel(); setPending(null); setPractising(false); setStopped(true); };
  const locale = context.locale as AppLocale;
  const en = locale === "en-US";
  const { rule, courses } = useRuleSuggestion(p.context.regions, p.context.minutes);
  if (stopped || result?.status === "safety_stop") return <MobileScroll className="mcy-scroll"><main className="mcy-page mcy-practice-page"><h1>{en ? "You can stop here." : "Bạn có thể dừng tại đây."}</h1><p className="mcy-lead">{en ? "No need to continue or send another request." : "Bạn không cần tiếp tục hoặc gửi thêm yêu cầu."}</p><p>Hãy dừng nếu nội dung không phù hợp với bạn. Nếu có triệu chứng nghiêm trọng hoặc đột ngột, tìm trợ giúp chuyên môn phù hợp. Nội dung an toàn này luôn hiện được khi mất mạng.</p>{plan && <button className="mcy-action" onClick={() => p.onReflect(plan.title, true)}>Tôi đã thực hành một phần · ghi cảm nhận</button>}<button className="mcy-quiet-link" onClick={p.onAdjust}>Trở lại check-in</button></main></MobileScroll>;
  if (practising && plan) return <MobileScroll className="mcy-scroll"><main className="mcy-page mcy-practice-page">
    <h1>{plan.title}</h1>
    <p className="mcy-practice-source">{plan.durationSeconds / 60} phút · phiên bản {plan.version.slice(0, 8)} · {plan.review.reviewerLabel}</p><LessonReader sections={plan.sections} active={p.active && p.consentCurrent} /><button className="mcy-action" onClick={() => p.onReflect(plan.title, false)}>Tôi đã thực hành · ghi cảm nhận</button><p>MCY không tự xác nhận bạn đã hoàn thành bài học. Phản hồi là tùy chọn.</p>
    {error && <p className="mcy-form-error" role="alert">{error}</p>}
    <div className="mcy-practice-actions"><button className="mcy-quiet-link" onClick={stop}>Dừng tại đây</button></div>
  </main></MobileScroll>;

  const area = areaLabel(rule?.area ?? null, locale);
  const picked = [formatMessage(locale, "result.minutes", { minutes: p.context.minutes }), p.context.energy, area].filter(Boolean).join(" · ");
  const ruleWhy = rule?.area ? formatMessage(locale, "result.whyArea", { area, minutes: p.context.minutes }) : formatMessage(locale, "result.whyMinutes", { minutes: p.context.minutes });
  // U4 (board AI11): a layer-2 pick takes the top slot only if it resolves to something this app can open.
  // The duration is checked on the device, so the card's only claim ("Hợp {minutes} phút bạn chọn.") is true of the pick itself.
  const resolved = pick && courses ? resolveLayer2Choice(pick.choice, courses, p.context.minutes * 60) : null;
  // U5 (board AI11 stop 5): the server ranks by rule only when exactly one approved entry fits, and says so.
  const pickWhy = pick?.ranker === "rule" ? msg(locale, "result.whyOnlyOne") : formatMessage(locale, "result.whyMinutes", { minutes: p.context.minutes });
  const target: Layer2Target | null = resolved && (resolved.kind === "lesson" || p.onOpenChut) ? resolved : null;
  const same = (item: FoundLesson) => target?.kind === "lesson" && item.courseId === target.courseId && item.lesson.id === target.lessonId;
  const top = !plan && !target && rule?.matched ? rule.items[0] : null;
  const list = rule ? rule.items.filter(item => item !== top && !same(item)) : [];
  const open = (item: FoundLesson) => p.onOpenLesson(item.courseId, item.lesson.id);
  const openTarget = (t: Layer2Target) => { if (t.kind === "lesson") p.onOpenLesson(t.courseId, t.lessonId); else p.onOpenChut?.(t.regionId); };
  const pickTag = pick?.ranker === "ai" ? "result.tagAi" : "result.tagRule";
  const noMatch = !target && (result?.status === "no_match" || (rule !== null && !rule.matched));
  return <MobileScroll className="mcy-scroll"><main className="mcy-page mcy-practice-page mcy-result-page" data-testid="practice-result">
    <h1>{msg(locale, "result.title")}</h1>
    <p className="mcy-result-picked">{formatMessage(locale, "result.picked", { summary: picked })}</p>
    {p.notice}
    {plan && <PlanCard plan={plan} reason={result?.status === "selected" ? result.reason : ""} locale={locale}>
      <button className="mcy-action" disabled={pending !== null} onClick={() => { void invoke("start_plan"); }}>{pending === "start_plan" ? msg(locale, "result.preparing") : msg(locale, "result.start")}</button>
    </PlanCard>}
    {target && pick && <section className="mcy-result-card" aria-label={msg(locale, pickTag)} data-testid="practice-ai-pick-card">
      <span className="mcy-tag">{msg(locale, pickTag)}</span>
      <h2>{target.title}</h2>
      <div className="mcy-result-chips"><span>{target.duration}</span>{target.kind === "chut" && <span>{formatMessage(locale, "result.moves", { count: target.moves })}</span>}{floor === "avoid" && <span>{msg(locale, "result.noFloor")}</span>}</div>
      <div className="mcy-result-why"><p>{pickWhy}</p><InfoButton locale={locale} label={msg(locale, "result.whyLabel")} title={msg(locale, "result.whyLabel")} testId="practice-ai-pick-why">
        {pick.ranker === "ai" ? <><p>{msg(locale, "result.whyRule")}</p><p>{msg(locale, "result.whyPolicy")}</p></> : <p>{msg(locale, "result.whyRuleOnly")}</p>}
      </InfoButton></div>
      <button className="mcy-action" onClick={() => openTarget(target)}>{msg(locale, "result.start")}</button>
    </section>}
    {top && <section className="mcy-result-card" aria-label={msg(locale, "result.tagRule")} data-testid="practice-rule-card">
      <span className="mcy-tag">{msg(locale, "result.tagRule")}</span>
      <h2>{top.lesson.title}</h2>
      <div className="mcy-result-chips"><span>{top.lesson.duration}</span></div>
      <div className="mcy-result-why"><p>{ruleWhy}</p><InfoButton locale={locale} label={msg(locale, "result.whyLabel")} title={msg(locale, "result.whyLabel")} testId="practice-rule-why"><p>{msg(locale, "result.whyRuleOnly")}</p></InfoButton></div>
      <button className="mcy-action" onClick={() => open(top)}>{msg(locale, "result.start")}</button>
    </section>}
    {pending === "select_plan" && <div className="mcy-result-wait" role="status" aria-live="polite"><span className="mcy-result-dots" aria-hidden="true"><i /><i /><i /></span><span>{msg(locale, "result.waiting")}</span>
      <button type="button" aria-label={msg(locale, "result.stopWaitLabel")} onClick={stopWaiting}>{msg(locale, "result.stopWait")}</button></div>}
    {noMatch && <p className="mcy-result-nomatch" role="status">{msg(locale, "result.noMatch")}</p>}
    {result?.status === "clarification" && <fieldset className="mcy-result-ask"><legend>{result.question === "pace" ? "Bạn muốn nhịp chậm hay nhịp vừa?" : "Bạn muốn nhiều hướng dẫn hay ít lời?"}</legend><div>
      {result.question === "pace"
        ? (["slow", "steady"] as const).map(v => <button key={v} aria-pressed={pace === v} onClick={() => answer(() => setPace(v))}>{v === "slow" ? "Nhịp chậm" : "Nhịp vừa"}</button>)
        : (["more", "less"] as const).map(v => <button key={v} aria-pressed={guidance === v} onClick={() => answer(() => setGuidance(v))}>{v === "more" ? "Nhiều hướng dẫn" : "Ít lời"}</button>)}
    </div></fieldset>}
    {list.length > 0 && <section className="mcy-result-list" aria-label={msg(locale, "result.ruleList")}>
      <h2 className="mcy-result-head">{msg(locale, "result.ruleList")}</h2>
      {list.map(item => <button type="button" key={`${item.courseId}:${item.lesson.id}`} className="mcy-result-row" onClick={() => open(item)}><strong>{item.lesson.title}</strong><small>{item.lesson.duration}</small></button>)}
    </section>}
    {!plan && !target && <section className="mcy-result-ai">
      <button type="button" className="mcy-result-floor" aria-pressed={floor === "avoid"} onClick={() => setFloor(floor === "avoid" ? "allowed" : "avoid")}>{msg(locale, "result.noFloor")}</button>
      {p.previousWasTooFast && <p>Lần trước bạn ghi nhịp hơi nhanh. <button className="mcy-quiet-link" onClick={() => setPace("slow")}>Chọn nhịp chậm hôm nay</button></p>}
      <div className="mcy-result-ai-row">
        {!p.consentCurrent ? <div className="mcy-account-panel"><p>Cần đồng ý AI hiện hành trước khi gửi lựa chọn.</p><button className="mcy-action" onClick={p.onConsent}>Xem Quyền riêng tư</button></div>
          : <button className="mcy-secondary-action" disabled={pending !== null} onClick={() => { void invoke("select_plan"); }}>Chọn buổi từ danh mục đã duyệt</button>}
        <InfoButton locale={locale} label={msg(locale, "result.aiInfoLabel")} title={msg(locale, "result.aiInfoLabel")} testId="practice-ai-info">
          <p>{en ? "AI can only choose reviewed content." : "AI chỉ chọn trong nội dung đã được duyệt."}</p>
          <p className="mcy-ai-privacy-note">AI nhận các lựa chọn đang xác nhận: thời lượng, năng lượng, mục tiêu, mã vùng và sở thích ở trên. Không gửi hội thoại trước đó, tên/email, ghi chú tự do hoặc feedback lịch sử. Bạn có thể rút đồng ý AI trong Quyền riêng tư.</p>
          <p>{msg(locale, "result.whyPolicy")}</p>
        </InfoButton>
      </div>
    </section>}
    {error && <p className="mcy-form-error" role="alert">{error}</p>}
    <button type="button" className="mcy-quiet-link mcy-result-pain" onClick={p.onPain}>{msg(locale, "result.painLink")}</button>
    <div className="mcy-practice-actions"><button className="mcy-quiet-link" onClick={stop}>Dừng tại đây</button><button className="mcy-quiet-link" onClick={p.onAdjust}>Sửa check-in hôm nay</button><button className="mcy-quiet-link" onClick={p.onBrowse}>Tự chọn trong thư viện</button></div>
  </main></MobileScroll>;
}
function PlanCard({ plan, reason, locale, children }: { plan: PracticeSession; reason: string; locale: AppLocale; children: React.ReactNode }) {
  return <section className="mcy-result-card mcy-practice-summary" aria-label="Kế hoạch hôm nay">
    <span className="mcy-tag">{msg(locale, "result.tagAi")}</span>
    <h2>{plan.title}</h2>
    <div className="mcy-result-chips"><span>{formatMessage(locale, "result.minutes", { minutes: Number((plan.durationSeconds / 60).toFixed(1)) })}</span>{!plan.floorContact && <span>{msg(locale, "result.noFloor")}</span>}</div>
    <div className="mcy-result-why"><p>{reason}</p><InfoButton locale={locale} label={msg(locale, "result.whyLabel")} title={msg(locale, "result.whyLabel")} testId="practice-ai-why">
      <p>{msg(locale, "result.whyRule")}</p><p>{msg(locale, "result.whyPolicy")}</p>
      <p>{plan.preparation}</p>
      <p className="mcy-practice-source">{plan.source === "ai_assisted" ? "AI hỗ trợ soạn · đã duyệt" : "Nội dung giảng viên · đã duyệt"}<br />{plan.review.reviewerLabel} · {plan.review.reviewedAt.slice(0, 10)} · phiên bản {plan.version.slice(0, 8)}</p>
    </InfoButton></div>
    {children}
  </section>;
}
