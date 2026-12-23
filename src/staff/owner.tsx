import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { authRedirectUrl, backendConfigured, getSupabaseClient } from "../backend/supabase";
import { emailLinkErrorMessage } from "../backend/authRouting";
import { readEmailLocale, rememberEmailLocale } from "../backend/emailLocale";
import { EmailLanguageSelect } from "../backend/EmailLanguageSelect";
import type { AiConfig } from "./aiOwnerTypes";
import { announceStaffMfa, isStaffMfaCode } from "./staffMfa";
import { useWithdrawalSummary, WithdrawalBell, WithdrawalHomeLine, WithdrawalStrip } from "./OwnerWithdrawalNotices";
import { OWX } from "./ownerWithdrawalModel";
import "./owner.css";

const ContentReviewPanel = lazy(() => import("./ContentReviewPanel"));
const ContentHubPanel = lazy(() => import("./ContentHubPanel"));
const DisplayConfigPanel = lazy(() => import("./DisplayConfigPanel"));
const TeacherInvitePanel = lazy(() => import("./TeacherInvitePanel"));
const TeacherRosterPanel = lazy(() => import("./TeacherRosterPanel"));
const AiOwnerPanel = lazy(() => import("./AiOwnerPanel"));
const AiCatalogPanel = lazy(() => import("./AiCatalogPanel"));
const ChutPoolPanel = lazy(() => import("./ChutPoolPanel"));
const EarlyAccessOwnerPanel = lazy(() => import("./EarlyAccessOwnerPanel"));
const FeedbackOwnerPanel = lazy(() => import("./FeedbackOwnerPanel"));
const ContactCopyLogPanel = lazy(() => import("./ContactCopyLogPanel"));
const LiveClassesOwnerPanel = lazy(() => import("./LiveClassesOwnerPanel"));
// LC2 part 2 (board LC2-Tao-lop): teachers' class proposals + their switch, under the LC0 panel; own file so LC0/LC1 edits stay apart.
const LiveProposalsOwnerPanel = lazy(() => import("./LiveProposalsOwnerPanel"));
// LC1a: "Thông báo lớp" (the in-app switch and the Owner's own class notifications), below the live classes panel; own file.
const NotifySettingsPanel = lazy(() => import("./NotifySettingsPanel"));
// LC3 (board LC3b-Owner-hang-doi-xoa, Owner 11/12): teacher deletion requests sit above the teacher list in "Giảng viên".
const TeacherDeletionQueuePanel = lazy(() => import("./TeacherDeletionQueuePanel"));
// P1-1 (board P1b-Do-luong-man-Owner, Owner 18/12): "Đo lường" comes last; own file.
const MeasureOwnerPanel = lazy(() => import("./MeasureOwnerPanel"));
// B10 staff MFA (board 2026-12-19-staff-mfa-design.html, Owner 19/12): the gate before any panel reads, and "Xác minh 2 bước" in the
// top bar (own devices, the backup Owner's reset, the log). One lazy chunk; the Owner switch decides on the server.
const StaffMfaGate = lazy(() => import("./StaffMfaGate"));
const OwnerStaffMfaPanel = lazy(() => import("./StaffMfaGate").then(m => ({ default: m.OwnerStaffMfaPanel })));
const OWNER_BADGE = (n: number) => `${n} yêu cầu xóa đang mở`;
// TM8/TM9 (boards TM8-Owner-bao-tin-va-hang-doi, TM9-Owner-xem-bai-sau-khi-rut-A, Owner 21/12): the queue loads only when opened.
const OwnerWithdrawalPage = lazy(() => import("./OwnerWithdrawalQueue"));

// Board AI10 places "Cho AI chọn" beside the review lists; the existing review panel keeps its own pending/approved views.
type ReviewView = "review" | "catalog" | "chut";
const reviewViews: { id: ReviewView; label: string }[] = [{ id: "review", label: "Chờ duyệt · Đã duyệt" }, { id: "catalog", label: "Cho AI chọn" }, { id: "chut", label: "Kho bài cho Chút" }];

// W2 (Owner 28/11, Q5): the page opens on Nội dung; the invite box lives with the teacher list.
// E3 wave 2b (boards E0a, E0d, Owner 8/12): "Dùng thử sớm" and "Góp ý" come after "Cấu hình AI".
// Board E0f (Owner 10/12): "Nhật ký email" comes after "Góp ý".
// LC0 (boards LC0 Owner 3/12, LC2 5/12): "Lớp trực tuyến" comes last.
type OwnerTab = "content" | "teachers" | "display" | "review" | "ai" | "early" | "feedback" | "log" | "live" | "measure";
const ownerTabs: { id: OwnerTab; label: string }[] = [
  { id: "content", label: "Nội dung" }, { id: "teachers", label: "Giảng viên" }, { id: "display", label: "Hiển thị" },
  { id: "review", label: "Duyệt nội dung" }, { id: "ai", label: "Cấu hình AI" }, { id: "early", label: "Dùng thử sớm" }, { id: "feedback", label: "Góp ý" },
  { id: "log", label: "Nhật ký email" }, { id: "live", label: "Lớp trực tuyến" }, { id: "measure", label: "Đo lường" },
];

// read_ai stays the Owner gate: the workspace opens only after the server confirms the Owner and returns the configuration.
// Its legacy OpenRouter fields (models, key, gates) are no longer shown; the AI tab reads S4's read_ai_budget instead.
type OwnerPayload = { config: AiConfig; environment?: string };

function displayError(error: unknown) {
  const context = (error as { context?: unknown } | null)?.context;
  if (context instanceof Response) {
    return context.clone().json().then((body: { error?: unknown }) => {
      const code = typeof body.error === "string" ? body.error : "";
      announceStaffMfa(code);
      if (isStaffMfaCode(code)) return "Phiên này chưa xác minh bước 2. Hãy nhập mã để tiếp tục.";
      if (code === "owner_access_required") return "Tài khoản này chưa được cấp quyền Owner.";
      if (code === "gateway_key_required_before_enabling" || code === "ai_staging_gate_closed") return "Chưa mở gate AI staging. Cần cấu hình khóa dịch vụ và hoàn tất kiểm thử trước khi bật.";
      if (code === "unsupported_model") return "Model đã chọn không còn trong danh sách hỗ trợ. Hãy tải lại danh sách rồi chọn model khác.";
      if (code === "model_catalog_unavailable") return "Chưa tải được danh sách model hiện hành. Bạn vẫn có thể lưu cấu hình tắt hoặc thử lại sau.";
      if (code === "configuration_conflict") return "Cấu hình vừa được thay đổi ở nơi khác. Hãy tải lại trước khi lưu.";
      return "Chưa xác định kết quả thao tác. Hãy tải lại cấu hình để đối chiếu version trước khi lưu tiếp.";
    }).catch(() => "Chưa xác định kết quả thao tác. Hãy tải lại cấu hình trước khi lưu tiếp.");
  }
  return Promise.resolve("Chưa xác định cấu hình đã được lưu hay chưa. Hãy tải lại để đối chiếu version; không tự gửi lại thao tác lưu.");
}

export function OwnerWorkspace() {
  const [session, setSession] = useState<Session | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  // LC0 and LC2 share the live settings revision (R2 M1): each panel's write bumps the other's counter, which reads it again
  // without a remount (LC0 keeps its selected cohort). Opening a proposal also bumps LC0 so it lists the new cohort.
  const [liveRefresh, setLiveRefresh] = useState(0);
  const [proposalRefresh, setProposalRefresh] = useState(0);
  const [loadingConfig, setLoadingConfig] = useState(false);
  const [sendingLink, setSendingLink] = useState(false);
  const [email, setEmail] = useState("");
  const [emailLocale, setEmailLocale] = useState(readEmailLocale);
  const [linkSent, setLinkSent] = useState(false);
  const [config, setConfig] = useState<AiConfig | null>(null);
  const [environment, setEnvironment] = useState<string | undefined>(undefined);
  const [error, setError] = useState("");
  const [configUserId, setConfigUserId] = useState<string | null>(null);
  const [tab, setTab] = useState<OwnerTab>("content");
  // Open deletion requests, known after the "Giảng viên" tab has read its queue once (0 hides the badge).
  const [deletionOpen, setDeletionOpen] = useState(0);
  const [reviewView, setReviewView] = useState<ReviewView>("review");
  // "Mở chương trình" / "Mở góp ý" in the email log: the item to open in its own tab. Choosing a tab by hand clears it.
  const [focus, setFocus] = useState<{ program: string | null; feedback: string | null; n: number }>({ program: null, feedback: null, n: 0 });
  const chooseTab = (next: OwnerTab) => { setFocus(f => ({ program: null, feedback: null, n: f.n })); setTab(next); setWithdrawalView(null); };
  const openProgram = (id: string) => { setFocus(f => ({ program: id, feedback: null, n: f.n + 1 })); setTab("early"); };
  const openFeedback = (id: string) => { setFocus(f => ({ program: null, feedback: id, n: f.n + 1 })); setTab("feedback"); };
  const sessionUserId = session?.user.id ?? null;
  // B10: nothing is read until the MFA gate let this account through (switch off, already verified, or status unknown).
  const [mfaClearedFor, setMfaClearedFor] = useState<string | null>(null);
  const mfaCleared = sessionUserId !== null && mfaClearedFor === sessionUserId;
  const [configLoad, setConfigLoad] = useState(0);
  const [mfaPanel, setMfaPanel] = useState(false);
  const currentSessionUserId = useRef(sessionUserId);
  const requestGeneration = useRef(0);
  if (currentSessionUserId.current !== sessionUserId) {
    currentSessionUserId.current = sessionUserId;
    requestGeneration.current += 1;
  }
  const hasCurrentConfig = config !== null && configUserId === sessionUserId;
  const hasConfigRef = useRef(hasCurrentConfig); hasConfigRef.current = hasCurrentConfig;
  // TM8/TM9 (Owner 21/12): the queue after a teacher withdrew part A opens inside "Giảng viên"; its counts are read silently.
  const [withdrawalView, setWithdrawalView] = useState<{ caseId: string | null } | null>(null);
  const [withdrawalRefresh, setWithdrawalRefresh] = useState(0);
  const withdrawal = useWithdrawalSummary(sessionUserId, mfaCleared && hasCurrentConfig, withdrawalRefresh);
  const openWithdrawal = (caseId: string | null) => { setFocus(f => ({ program: null, feedback: null, n: f.n })); setTab("teachers"); setWithdrawalView({ caseId }); };
  const onMfaReady = useCallback(() => {
    setMfaClearedFor(sessionUserId);
    if (!hasConfigRef.current) setConfigLoad(v => v + 1);
  }, [sessionUserId]);

  useEffect(() => () => { requestGeneration.current += 1; }, []);

  useEffect(() => {
    document.title = "Workspace Owner · Một chút yoga";
    return () => { document.title = "Một chút yoga"; };
  }, []);

  useEffect(() => {
    if (!backendConfigured) {
      setLoadingSession(false);
      return;
    }
    let active = true;
    let unsubscribe: (() => void) | null = null;
    void (async () => {
      try {
        const client = await getSupabaseClient();
        if (!active) return;
        if (!client) {
          setLoadingSession(false);
          return;
        }
        const listener = client.auth.onAuthStateChange((_event, nextSession) => {
          if (!active) return;
          setSession(nextSession);
          setLinkSent(false);
        });
        unsubscribe = () => listener.data.subscription.unsubscribe();
        const { data, error: sessionError } = await client.auth.getSession();
        if (!active) return;
        if (sessionError) setError("Chưa xác thực được phiên Owner. Hãy thử tải lại.");
        else setSession(data.session);
        setLoadingSession(false);
      } catch {
        if (active) {
          setError("Chưa tải được kết nối Owner. Hãy thử tải lại.");
          setLoadingSession(false);
        }
      }
    })();
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  useEffect(() => {
    const generation = ++requestGeneration.current;
    const isCurrentRequest = () => requestGeneration.current === generation
      && currentSessionUserId.current === sessionUserId;
    setConfig(null);
    setConfigUserId(null);
    setEnvironment(undefined);
    setError("");
    if (!sessionUserId || !backendConfigured || !mfaCleared) {
      setLoadingConfig(false);
      return;
    }
    let active = true;
    setLoadingConfig(true);
    void (async () => {
      try {
        const client = await getSupabaseClient();
        if (!client) throw new Error("Backend is not configured");
        const { data, error: invokeError } = await client.functions.invoke("owner-control-plane", { body: { action: "read_ai" } });
        if (!active || !isCurrentRequest()) return;
        if (invokeError || !data?.config) {
          const message = await displayError(invokeError);
          if (active && isCurrentRequest()) setError(message);
          return;
        }
        const result = data as OwnerPayload;
        setConfig(result.config);
        setConfigUserId(sessionUserId);
        setEnvironment(typeof result.environment === "string" ? result.environment : undefined);
      } catch (cause) {
        const message = await displayError(cause);
        if (active && isCurrentRequest()) setError(message);
      } finally {
        if (active && isCurrentRequest()) setLoadingConfig(false);
      }
    })();
    return () => { active = false; };
  }, [sessionUserId, mfaCleared, configLoad]); // the account, not the session object: a token refresh must not reset the workspace (Owner 28/11)

  const signIn = async (event: FormEvent) => {
    event.preventDefault();
    if (!backendConfigured || !email.trim()) return;
    setSendingLink(true);
    setError("");
    try {
      const client = await getSupabaseClient();
      if (!client) throw new Error("Backend is not configured");
      const { error: authError } = await client.auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: authRedirectUrl("owner", emailLocale), shouldCreateUser: false },
      });
      if (authError) throw authError;
      setLinkSent(true);
    } catch (cause) {
      setError(emailLinkErrorMessage(cause));
    } finally {
      setSendingLink(false);
    }
  };

  const signOut = async () => {
    if (!backendConfigured) return;
    try {
      const client = await getSupabaseClient();
      if (!client) return;
      const { error: signOutError } = await client.auth.signOut();
      if (signOutError) throw signOutError;
      setConfig(null);
    } catch {
      setError("Chưa đăng xuất được. Hãy thử lại.");
    }
  };

  return <div className="owner-shell">
    <header className="owner-topbar">
      <a className="owner-brand" href="/" aria-label="Một chút yoga, mở ứng dụng học viên"><span className="owner-mark" aria-hidden="true"><svg viewBox="0 0 100 100" focusable="false"><path d="M67 19C53 12 36 15 25 26C13 38 12 56 21 70C29 82 44 87 58 82" /><circle cx="74" cy="34" r="3.5" /></svg></span><span>Một chút yoga<small>WORKSPACE OWNER</small></span></a>
      {session && <div className="owner-session"><span>{session.user.email}</span>{mfaCleared && <button type="button" aria-expanded={mfaPanel} onClick={() => setMfaPanel(open => !open)}>Xác minh 2 bước</button>}<button type="button" onClick={() => { void signOut(); }}>Đăng xuất</button></div>}
    </header>

    {!backendConfigured && <main className="owner-main"><section className="owner-state-card"><span className="owner-kicker">CẤU HÌNH CẦN THIẾT</span><h1>Workspace Owner chưa kết nối.</h1><p>Chưa có cấu hình Supabase cho môi trường này. Thông tin tài khoản và quyền Owner chưa được tải.</p></section></main>}
    {backendConfigured && loadingSession && <main className="owner-main"><section className="owner-state-card"><span className="owner-kicker">ĐANG KIỂM TRA PHIÊN</span><h1>Đang xác thực workspace…</h1></section></main>}
    {backendConfigured && !loadingSession && !session && <main className="owner-main owner-auth-main"><section className="owner-intro"><span className="owner-kicker">QUẢN TRỊ · CHỈ DÀNH CHO OWNER</span><h1>Tùy chỉnh trợ lý AI cho MCY.</h1><p>Workspace xác minh phiên đăng nhập và quyền Owner ở máy chủ cho từng thao tác. Vai trò không thể chọn hoặc tự cấp từ trình duyệt.</p></section><form className="owner-panel owner-auth-card" onSubmit={event => { void signIn(event); }}><h2>Đăng nhập Owner</h2><p>Dùng email đã được cấp quyền Owner. Liên kết xác minh sẽ không tự tạo tài khoản hay quyền mới.</p><label>Email Owner<input type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} /></label><EmailLanguageSelect value={emailLocale} disabled={sendingLink} onChange={locale => { setEmailLocale(locale); rememberEmailLocale(locale); }} /><button className="owner-primary" disabled={sendingLink}>{sendingLink ? "Đang gửi…" : "Gửi liên kết xác minh"}</button>{linkSent && <p className="owner-success" role="status">Hãy mở email mới nhất trong cùng trình duyệt này. Sau khi xác minh, bạn sẽ trở lại workspace Owner.</p>}{error && <p className="owner-error" role="alert">{error}</p>}</form></main>}
    {backendConfigured && session && <Suspense fallback={mfaCleared ? null : <main className="owner-main"><section className="owner-state-card" role="status"><h2>Đang kiểm tra xác minh 2 bước…</h2></section></main>}><StaffMfaGate key={session.user.id} userId={session.user.id} email={session.user.email ?? null} fn="owner-control-plane" onReady={onMfaReady} onSignOut={() => { void signOut(); }} /></Suspense>}
    {backendConfigured && session && mfaCleared && <main className="owner-main">
      {mfaPanel && <Suspense fallback={<p role="status">Đang mở xác minh 2 bước…</p>}><OwnerStaffMfaPanel key={session.user.id} userId={session.user.id} onClose={() => setMfaPanel(false)} /></Suspense>}
      <section className="owner-intro"><span className="owner-kicker">QUẢN TRỊ · STAGING</span><h1>AI và trải nghiệm học tập.</h1><p>Cấu hình AI chỉ có hiệu lực ở staging. Mọi thay đổi được kiểm tra role ở server và ghi audit; khóa dịch vụ chỉ tồn tại trong secret của Edge Function.</p><div className="owner-env-badge"><i />MCY STAGING · KHÔNG PHẢI PRODUCTION</div></section>
      {loadingConfig && <section className="owner-state-card"><h2>Đang tải cấu hình Owner…</h2></section>}
      {!loadingConfig && error && !hasCurrentConfig && <section className="owner-state-card"><span className="owner-kicker">KHÔNG CÓ QUYỀN HOẶC DỊCH VỤ</span><h2>Không thể mở cấu hình.</h2><p>{error}</p><p>Không hiển thị vai trò, cấu hình hay dữ liệu nếu server chưa xác nhận quyền Owner.</p></section>}
      {!loadingConfig && hasCurrentConfig && config && <>
        <WithdrawalHomeLine summary={withdrawal} onOpen={() => openWithdrawal(null)} />
        <nav className="owner-workspace-tabs" aria-label="Các phần quản trị">{ownerTabs.map(t => {
          const reviewCount = t.id === "teachers" && withdrawal ? withdrawal.pending_cases : 0;
          const extra = [t.id === "teachers" && deletionOpen > 0 ? OWNER_BADGE(deletionOpen) : "", reviewCount > 0 ? OWX.tabCount(reviewCount) : ""].filter(Boolean);
          return <button key={t.id} type="button" aria-pressed={tab === t.id} aria-label={extra.length ? `${t.label}, ${extra.join(", ")}` : undefined} onClick={() => chooseTab(t.id)}>{t.label}{t.id === "teachers" && deletionOpen > 0 && <span className="tdl-tab-badge" aria-hidden="true">{deletionOpen}</span>}{reviewCount > 0 && <span className="tdl-tab-badge owx-tab-count" aria-hidden="true">{reviewCount}</span>}</button>;
        })}</nav>
        {tab === "display" ? <Suspense fallback={<p role="status">Đang mở cấu hình hiển thị…</p>}><DisplayConfigPanel key={sessionUserId} userId={sessionUserId!} /></Suspense>
        : tab === "content" ? <Suspense fallback={<p role="status">Đang mở nội dung…</p>}><ContentHubPanel key={sessionUserId} userId={sessionUserId!} /></Suspense>
        : tab === "review" ? <>
          <nav className="owner-subnav" aria-label="Duyệt nội dung">{reviewViews.map(v => <button key={v.id} type="button" aria-pressed={reviewView === v.id} onClick={() => setReviewView(v.id)}>{v.label}</button>)}</nav>
          {reviewView === "catalog"
            ? <Suspense fallback={<p role="status">Đang mở danh sách cho AI chọn…</p>}><AiCatalogPanel key={sessionUserId} userId={sessionUserId!} /></Suspense>
            : reviewView === "chut"
            ? <Suspense fallback={<p role="status">Đang mở kho bài cho Chút…</p>}><ChutPoolPanel key={sessionUserId} userId={sessionUserId!} /></Suspense>
            : <Suspense fallback={<p role="status">Đang mở phiếu duyệt…</p>}><ContentReviewPanel key={sessionUserId} userId={sessionUserId!} /></Suspense>}
        </>
        : tab === "early" ? <Suspense fallback={<p role="status">Đang mở dùng thử sớm…</p>}><EarlyAccessOwnerPanel key={`${sessionUserId}:${focus.n}`} userId={sessionUserId!} initialProgramId={focus.program} /></Suspense>
        : tab === "feedback" ? <Suspense fallback={<p role="status">Đang mở hộp góp ý…</p>}><FeedbackOwnerPanel key={`${sessionUserId}:${focus.n}`} userId={sessionUserId!} initialFeedbackId={focus.feedback} /></Suspense>
        : tab === "live" ? <><Suspense fallback={<p role="status">Đang mở lớp trực tuyến…</p>}><LiveClassesOwnerPanel key={sessionUserId} userId={sessionUserId!} refresh={liveRefresh} onSettingsSaved={() => setProposalRefresh(v => v + 1)} /></Suspense><Suspense fallback={<p role="status">Đang mở đề xuất lớp…{/* NHÁP */}</p>}><LiveProposalsOwnerPanel key={`p-${sessionUserId}`} userId={sessionUserId!} refresh={proposalRefresh} onLiveChanged={() => setLiveRefresh(v => v + 1)} /></Suspense><Suspense fallback={null}><NotifySettingsPanel key={`n-${sessionUserId}`} userId={sessionUserId!} /></Suspense><WithdrawalBell userId={sessionUserId!} summary={withdrawal} refresh={withdrawalRefresh} onOpen={() => openWithdrawal(null)} /></>
        : tab === "measure" ? <Suspense fallback={<p role="status">Đang mở số đo…</p>}><MeasureOwnerPanel key={sessionUserId} userId={sessionUserId!} /></Suspense>
        : tab === "log" ? <Suspense fallback={<p role="status">Đang mở nhật ký email…</p>}><ContactCopyLogPanel key={sessionUserId} userId={sessionUserId!} onOpenProgram={openProgram} onOpenFeedback={openFeedback} /></Suspense>
        : tab === "teachers" && withdrawalView ? <Suspense fallback={<p role="status">{OWX.queueLoading}</p>}><OwnerWithdrawalPage key={`w-${sessionUserId}`} userId={sessionUserId!} initialCaseId={withdrawalView.caseId}
          onExit={() => setWithdrawalView(null)} onChanged={() => setWithdrawalRefresh(v => v + 1)} /></Suspense>
        : tab === "teachers" ? <Suspense fallback={<p role="status">Đang mở danh sách giảng viên…</p>}><WithdrawalStrip summary={withdrawal} onOpen={() => openWithdrawal(null)} /><TeacherDeletionQueuePanel key={`del:${sessionUserId}`} userId={sessionUserId!} onOpenLive={() => chooseTab("live")} onOpenCount={setDeletionOpen} /><TeacherInvitePanel /><TeacherRosterPanel key={sessionUserId} userId={sessionUserId!} onOpenWithdrawal={openWithdrawal} /></Suspense> : <>
        <Suspense fallback={<p role="status">Đang mở cổng và ngân sách AI…</p>}><AiOwnerPanel key={sessionUserId} userId={sessionUserId!} initialConfig={config} environment={environment} onConfigChange={setConfig} /></Suspense>
        </>}
      </>}
    </main>}
    <footer className="owner-footer"><span>Quyền thật ở server · không đọc dữ liệu học viên · không có thao tác publish</span><a href="/">Mở ứng dụng học viên</a></footer>
  </div>;
}
