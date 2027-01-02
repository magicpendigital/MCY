import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRightIcon } from "@radix-ui/react-icons";
import { MobileScroll } from "../mobile";
import { readClassFeedback, readClassList, type ClassEnrollment, type ClassFeedback, type ClassList, type FeedbackRead } from "./classApi";
import type { LiveEntitlement, LiveOverviewRead } from "../backend/liveClassesClient";
import { liveClassesOnThisDevice, readLiveClasses } from "./liveApi";
import { visibleLiveEntitlements } from "./liveView";
import { LiveClassCard, LiveClassDetail, useLiveText, useNow } from "./LiveClasses";
import { ClassTwoStepNotice } from "./ClassTwoStepNotice";
import "./my-classes.css";

const kindLabel = { session: "SAU MỘT BUỔI TẬP", course: "KẾT THÚC KHÓA" } as const;
const sourceLabel = { human: "Giảng viên viết", ai_assisted_teacher_confirmed: "AI hỗ trợ · giảng viên đã kiểm tra và xác nhận" } as const;
const sentDate = (iso: string) => { const date = new Date(iso); return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("vi-VN", { day: "numeric", month: "numeric", year: "numeric" }); };

function FeedbackCard({ item }: { item: ClassFeedback }) {
  return <article className="mcy-mc-feedback" data-source={item.provenance}>
    <div className="mcy-mc-feedback-head"><span className="mcy-tag">{kindLabel[item.kind]}</span><span className="mcy-mc-source">{sourceLabel[item.provenance]}</span></div>
    <p className="mcy-mc-body">{item.body}</p>
    <small>Giảng viên gửi {sentDate(item.sentAt)}{item.revision > 1 ? ` · bản cập nhật ${item.revision}` : ""}</small>
  </article>;
}

// Learners only see feedback a teacher has sent. This screen never creates anything.
// LC0 (web only): online classes the server confirms for this account come first (board "Lớp của tôi", stop 6); with the feature
// off, for other accounts and in the Android/iOS apps the screen stays exactly as before.
export default function MyClassesScreen({ userId, active = true }: { userId: string; active?: boolean }) {
  const t = useLiveText();
  const now = useNow();
  const [list, setList] = useState<ClassList | null>(null);
  const [live, setLive] = useState<LiveOverviewRead | null>(() => liveClassesOnThisDevice() ? null : { status: "off" });
  const [liveSelectedId, setLiveSelectedId] = useState<string | null>(null);
  // The latest background refresh of the schedule failed: what is shown may be old.
  const [stale, setStale] = useState(false);
  const [version, setVersion] = useState(0);
  const liveRequest = useRef(0);
  const [selected, setSelected] = useState<{ enrollment: ClassEnrollment; index: number } | null>(null);
  const [detail, setDetail] = useState<FeedbackRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const main = useRef<HTMLElement | null>(null);
  const account = useRef(userId);
  account.current = userId;

  // The schedule is asked for again each time: a moved or cancelled session must show without reloading the app. A refresh that
  // fails keeps what is on screen and says so. Only the newest request may answer.
  const answerFor = useCallback((actor: string) => {
    const request = ++liveRequest.current;
    return (result: LiveOverviewRead) => {
      if (account.current !== actor || liveRequest.current !== request) return;
      const failedNow = result.status === "unavailable";
      setStale(failedNow);
      setLive(previous => failedNow && previous?.status === "ok" ? previous : result);
      if (!failedNow) setVersion(value => value + 1);
    };
  }, []);
  const refreshLive = useCallback(() => {
    if (liveClassesOnThisDevice()) void readLiveClasses(userId, true).then(answerFor(userId));
  }, [userId, answerFor]);

  useEffect(() => {
    let current = true;
    setList(null);
    void readClassList(userId, attempt > 0).then(result => { if (current && account.current === userId) setList(result); });
    if (liveClassesOnThisDevice()) {
      setLive(null);
      void readLiveClasses(userId, true).then(answerFor(userId));
    }
    return () => { current = false; };
  }, [userId, attempt, answerFor]);
  useEffect(() => { setLiveSelectedId(null); }, [userId]);
  // Coming back to this screen (from another one) or to the app (from the meeting tab, another app).
  const wasActive = useRef(active);
  useEffect(() => {
    if (active && !wasActive.current) refreshLive();
    wasActive.current = active;
  }, [active, refreshLive]);
  useEffect(() => {
    if (!active) return;
    const onVisible = () => { if (document.visibilityState === "visible") refreshLive(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [active, refreshLive]);

  // With a schedule already on screen, retrying must not blank it: only what failed is read again.
  const retry = () => {
    if (live?.status !== "ok") { setAttempt(value => value + 1); return; }
    refreshLive();
    if (list?.status !== "unavailable") return;
    const actor = userId;
    setList(null);
    void readClassList(actor, true).then(result => { if (account.current === actor) setList(result); });
  };
  const toTop = () => main.current?.closest(".mobile-page")?.querySelector<HTMLElement>(".mobile-scroll")?.scrollTo({ top: 0 });
  const openLive = (choice: LiveEntitlement | null) => { setLiveSelectedId(choice?.id ?? null); toTop(); };
  const open = useCallback((choice: { enrollment: ClassEnrollment; index: number } | null) => {
    setSelected(choice);
    setDetail(null);
    main.current?.closest(".mobile-page")?.querySelector<HTMLElement>(".mobile-scroll")?.scrollTo({ top: 0 });
    if (!choice) return;
    const actor = userId;
    void readClassFeedback(actor, choice.enrollment.id).then(result => { if (account.current === actor) setDetail(result); });
  }, [userId]);

  const liveItems = live?.status === "ok" ? visibleLiveEntitlements(live.entitlements) : [];
  const liveWindow = live?.status === "ok" ? live.window : null;
  const hasLive = liveItems.length > 0;
  // Always the freshly read right; one that is revoked or has expired (no class attached) closes back to the list.
  const liveSelected = liveSelectedId ? liveItems.find(item => item.id === liveSelectedId && item.cohort) ?? null : null;
  const loaded = list !== null && live !== null;
  const failed = list?.status === "unavailable" || live?.status === "unavailable" || stale;
  const hasFeedback = list?.status === "allowed" && list.enrollments.length > 0;

  return <MobileScroll className="mcy-scroll"><main className="mcy-page mcy-mc-page" ref={main}>
    {liveSelected && liveWindow ? <>
      {stale && <div className="mcy-form-error" role="alert">Chưa tải được danh sách. Hãy kiểm tra kết nối.<button className="mcy-quiet-link" onClick={refreshLive}>Thử lại</button></div>}
      <LiveClassDetail userId={userId} entitlement={liveSelected} window={liveWindow} version={version} onBack={() => openLive(null)} />
    </>
      : selected ? <>
      <button className="mcy-mc-back" onClick={() => open(null)}>← Tất cả lớp</button>
      <div className="mcy-eyebrow">NHẬN XÉT TỪ GIẢNG VIÊN</div>
      <h1>Lớp {selected.index + 1}</h1>
      <p className="mcy-lead">{selected.enrollment.sessions} buổi đã ghi nhận · {selected.enrollment.completed ? "đã kết thúc khóa" : "đang học"}</p>
      {!detail && <p className="mcy-inline-note" role="status">Đang mở nhận xét…</p>}
      {detail?.status === "unavailable" && <div className="mcy-form-error" role="alert">Chưa tải được nhận xét. Hãy kiểm tra kết nối.<button className="mcy-quiet-link" onClick={() => open(selected)}>Thử lại</button></div>}
      {detail?.status === "denied" && <p className="mcy-inline-note" role="status">Máy chủ không còn xác nhận lớp này cho tài khoản của bạn.</p>}
      {detail?.status === "ok" && (detail.feedback.length === 0
        ? <p className="mcy-inline-note" role="status">Giảng viên chưa gửi nhận xét nào cho lớp này.</p>
        : <div className="mcy-mc-list">{detail.feedback.map(item => <FeedbackCard key={item.id} item={item} />)}</div>)}
      <p className="mcy-mc-footnote">Nhận xét chỉ để tham khảo, không thay lời khuyên y tế. Nếu đau, tê hoặc chóng mặt, hãy dừng và hỏi người có chuyên môn. Bạn có thể đối chiếu với cảm nhận của chính mình trong Hành trình.</p>
    </> : <>
      <div className="mcy-eyebrow">LỚP CỦA TÔI</div>
      <h1>{hasLive ? t("lc.title") : "Nhận xét từ giảng viên"}</h1>
      {!hasLive && <p className="mcy-lead">Chỉ hiện những nhận xét giảng viên đã gửi cho bạn.</p>}
      {!loaded && <p className="mcy-inline-note" role="status">Đang tải danh sách…</p>}
      {loaded && failed && <div className="mcy-form-error" role="alert">Chưa tải được danh sách. Hãy kiểm tra kết nối.<button className="mcy-quiet-link" onClick={retry}>Thử lại</button></div>}
      {hasLive && liveWindow && <>
        <span className="mcy-section-label">{t("lc.section.live")}</span>
        <div className="mcy-mc-list">{liveItems.map(item => <LiveClassCard key={item.id} entitlement={item} window={liveWindow} now={now} onOpen={() => openLive(item)} />)}</div>
      </>}
      {list?.status === "mfa_required" && <ClassTwoStepNotice />}
      {loaded && !hasLive && list?.status === "denied" && <p className="mcy-inline-note" role="status">Tài khoản này chưa có lớp nào được kết nối.</p>}
      {hasLive && hasFeedback && <span className="mcy-section-label">{t("lc.section.feedback")}</span>}
      {list?.status === "allowed" && <div className="mcy-mc-list">{list.enrollments.map((enrollment, index) => <button key={enrollment.id} className="mcy-account-row mcy-mc-row" onClick={() => open({ enrollment, index })}>
        <span><strong>Lớp {index + 1}</strong><small>{enrollment.sessions} buổi đã ghi nhận · {enrollment.completed ? "đã kết thúc khóa" : "đang học"}</small></span><ArrowRightIcon />
      </button>)}</div>}
    </>}
  </main></MobileScroll>;
}
