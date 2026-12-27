import { lastOf } from "./compat";
import { installFocusGuard } from "./compat/focusGuard";
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "@fontsource/roboto/latin-400.css";
import "@fontsource/roboto/latin-700.css";
import "@fontsource/roboto/vietnamese-400.css";
import "@fontsource/roboto/vietnamese-500.css";
import "@fontsource/roboto/vietnamese-700.css";
import "@fontsource/source-serif-4/latin-400.css";
import "@fontsource/source-serif-4/latin-400-italic.css";
import "@fontsource/source-serif-4/latin-700.css";
import "@fontsource/source-serif-4/vietnamese-400.css";
import "@fontsource/source-serif-4/vietnamese-400-italic.css";
import { App as CapacitorApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { msg } from "./i18n";
import {
  ArrowLeftIcon, CheckIcon,
} from "@radix-ui/react-icons";
import { Carousel, FlowStack, type FlowScreen, useFlow } from "./mobile";
import { backendConfigured, getSupabaseClient, hasStoredAuthSession, publicFunctionUrl, shouldInitializeAuthForCurrentLaunch } from "./backend/supabase";
import { hasSeenWelcome } from "./app/welcomeSeen";
import { observeLearnerSession } from "./backend/learnerSession";
import { rememberNativeAuthUrl } from "./backend/nativeAuth";
import { isWebAuthCallback } from "./backend/authRouting";
import {
  deleteLearnerCheckin,
  CONSENT_POLICY_VERSIONS,
  emptyConsentState,
  hasCurrentConsentForPurpose,
  loadLearnerSnapshot,
  hasCurrentRequiredConsent,
  REQUIRED_CONSENT_POLICY_VERSIONS,
} from "./backend/learnerData";
import type { DemoState } from "./app/model";
import { clearAccountScopedState, DemoContext, initialState, useDemo } from "./app/state";
import { AUTH_SIGN_IN_EVENT, SESSION_RESTORE_RETRY_EVENT } from "./app/events";
import { latestFeedback, normalizeAuthDestination } from "./app/predicates";
import { useLearnerContinuation } from "./app/useLearnerContinuation";
import { snapshotFromDatabase } from "./app/snapshots";
import { consentStateForDemo, toLearnerCheckinPayload } from "./app/persistence";
import { isSavedGuestDraft } from "./app/checkinRecord";
import { loadGuestJournal, writeGuestJournal } from "./app/guestJournal";
import { BODY_REGIONS } from "./bodyRegions";
import { handleNativeAuthUrl } from "./app/auth";
import { Header } from "./app/ui/Header";
import { finishAtAuthDestination, HelpRoutesContext, RoutesContext } from "./app/navigation";
import { AndroidBackButton } from "./app/AndroidBackButton";
import { AppStartTasks } from "./app/AppStartTasks";
import { FlowRouteFocusManager, withFlowScreenAccessibility } from "./app/accessibility";
import { BottomNav } from "./app/BottomNav";
import { WelcomeScreen } from "./screens/welcome/WelcomeScreen";
import { WelcomeFooter } from "./screens/welcome/WelcomeFooter";
import { ConsentScreen } from "./screens/consent/ConsentScreen";
import { ConsentFooter } from "./screens/consent/ConsentFooter";
import { OnboardingScreen } from "./screens/onboarding/OnboardingScreen";
import { HomeScreen } from "./screens/home/HomeScreen";
import { CheckinScreen } from "./screens/checkin/CheckinScreen";
import { CheckinFooter } from "./screens/checkin/CheckinFooter";
import { ReflectionScreen } from "./screens/reflection/ReflectionScreen";
import { ReflectionFooter } from "./screens/reflection/ReflectionFooter";
import { SyncScreen } from "./screens/reflection/SyncScreen";
import { AuthEmailScreen } from "./screens/auth/AuthEmailScreen";
import { AuthCodeScreen } from "./screens/auth/AuthCodeScreen";
import { AuthSetPasswordScreen } from "./screens/auth/AuthSetPasswordScreen";
import { PrivacyToggle } from "./screens/account/PrivacyToggle";
import type { HelpArticleId } from "./screens/help/articles";
import { ProfileScreen } from "./screens/account/ProfileScreen";
import { AccountDetailScreen } from "./screens/account/AccountDetailScreen";
import { AiFreeTierInviteScreen } from "./screens/account/FreeTierConsentScreens";
import { HelpArticleScreen } from "./screens/help/HelpArticleScreen";
import { DiscoverDetailScreen } from "./screens/discover/DiscoverDetailScreen";
import { ReadingLessonRoute, ReadingLibraryRoute, ReadingPreviewRoute, ReadingPublishRoute } from "./screens/reading/routes";
import { MyClassesRoute } from "./screens/classes/MyClassesRoute";
import { NotificationCenterRoute } from "./screens/classes/NotificationCenterRoute";
import { EarlyAccessRoute } from "./earlyAccess/EarlyAccessEntry";
import { FeedbackRoute } from "./feedback/FeedbackEntry";
import { ReminderRoute } from "./reminder/ReminderRoute";
import { CourseDetailRoute } from "./screens/discover/CourseDetailRoute";
import { TeacherRoute } from "./screens/discover/TeacherRoute";
import { DiscoverRoute } from "./screens/discover/DiscoverRoute";
import { SavedLessonsRoute } from "./screens/discover/SavedLessonsRoute";
import { SavedLessonsSync } from "./sync/SavedLessonsSync";
import { JourneyRoute } from "./screens/journey/JourneyRoute";
import { PracticeRoute } from "./screens/practice/PracticeRoute";
import { ChutSequenceHeader, ChutSequenceScreen } from "./screens/chut/ChutSequenceScreen";
import { ChutEndScreen } from "./screens/chut/ChutEndScreen";
import { startChutRun } from "./chut/chutRun";
import { inviteOpenBody, readInviteParams, withoutInviteParams, type InviteParams } from "./share/inviteLink";
import { recordInviteOpen } from "./share/inviteOpen";
import { MeasureLifecycle } from "./measure/MeasureLifecycle";
import { ChutPainScreen } from "./screens/chut/ChutPainScreen";
import { ProgrammeScreen } from "./screens/programme/ProgrammeScreen";
import { PracticeCapabilityObserver } from "./app/PracticeCapabilityObserver";
import { ChutTextCapabilityObserver } from "./app/ChutTextCapabilityObserver";

const OwnerWorkspace = lazy(() => import("./staff/owner").then(module => ({ default: module.OwnerWorkspace })));
const TeacherWorkspace = lazy(() => import("./staff/teacher").then(module => ({ default: module.TeacherWorkspace })));
const ReadingLessonFooter = lazy(() => import("./library/ReadingLearnerScreens").then(module => ({ default: module.ReadingLessonFooter })));
const ContentReviewWorkspace = lazy(() => import("./practice/ContentReviewWorkspace"));
const WebAuthCallback = lazy(() => import("./backend/AuthCallback"));

const HELP_ARTICLE_ROUTES: Record<HelpArticleId, FlowScreen> = withFlowScreenAccessibility({
  "body-map": { id: "help-body-map", header: () => <Header title="Hướng dẫn check-in" back />, headerHeight: 55, render: () => <HelpArticleScreen articleId="body-map" /> },
  "pause-video": { id: "help-pause-video", header: () => <Header title="Dừng giữa buổi" back />, headerHeight: 55, render: () => <HelpArticleScreen articleId="pause-video" /> },
  "journey-record": { id: "help-journey-record", header: () => <Header title="Quản lý bản ghi" back />, headerHeight: 55, render: () => <HelpArticleScreen articleId="journey-record" /> },
  "ai-scope": { id: "help-ai-scope", header: () => <Header title="AI và quyền riêng tư" back />, headerHeight: 55, render: () => <HelpArticleScreen articleId="ai-scope" /> },
});

const ROUTES: Record<string, FlowScreen> = withFlowScreenAccessibility({
  welcome: { id: "welcome", footer: () => <WelcomeFooter />, footerHeight: 184, render: () => <WelcomeScreen /> },
  home: { id: "home", header: () => <Header />, headerHeight: 55, footer: () => <BottomNav />, footerHeight: 68, render: () => <HomeScreen /> },
  checkin: { id: "checkin", header: () => <Header title="Check-in hôm nay" back />, headerHeight: 55, footer: () => <CheckinFooter />, footerHeight: 124, render: () => <CheckinScreen /> },
  dailyPractice: { id: "daily-practice", header: () => <Header title="Buổi học hôm nay" back />, headerHeight: 55, render: () => <PracticeRoute /> },
  reflection: { id: "reflection", header: () => <Header title="Phản hồi của bạn" back />, headerHeight: 55, footer: () => <ReflectionFooter />, footerHeight: 104, render: () => <ReflectionScreen /> },
  journey: { id: "journey", header: () => <Header />, headerHeight: 55, footer: () => <BottomNav />, footerHeight: 68, render: () => <JourneyRoute /> },
  discover: { id: "discover", header: () => <Header />, headerHeight: 55, footer: () => <BottomNav />, footerHeight: 68, render: () => <DiscoverRoute /> },
  profile: { id: "profile", header: () => <Header />, headerHeight: 55, footer: () => <BottomNav />, footerHeight: 68, render: () => <ProfileScreen /> },
  authEmail: { id: "auth-email", header: () => <Header title="Tài khoản" back />, headerHeight: 55, render: () => <AuthEmailScreen /> },
  authCode: { id: "auth-code", header: () => <Header title="Xác minh email" back />, headerHeight: 55, render: () => <AuthCodeScreen /> },
  authPassword: { id: "auth-password", header: () => <Header title="Tạo tài khoản" />, headerHeight: 55, render: () => <AuthSetPasswordScreen /> },
  consent: { id: "consent", header: () => <Header title="Quyền dữ liệu" back />, headerHeight: 55, footer: () => <ConsentFooter />, footerHeight: 164, render: () => <ConsentScreen /> },
  onboarding: { id: "onboarding", header: () => <Header title="Bắt đầu vừa đủ" back />, headerHeight: 55, render: () => <OnboardingScreen /> },
  editProfile: { id: "edit-profile", header: () => <Header title="Hồ sơ của bạn" back />, headerHeight: 55, render: () => <AccountDetailScreen panel="edit" /> },
  privacy: { id: "privacy", header: () => <Header title="Quyền riêng tư" back />, headerHeight: 55, render: () => <AccountDetailScreen panel="privacy" /> },
  aiFreeTierInvite: { id: "ai-free-tier-invite", header: () => <Header title="Gợi ý riêng" back />, headerHeight: 55, render: () => <AiFreeTierInviteScreen /> },
  memory: { id: "memory", header: () => <Header title="AI và điều được nhớ" back />, headerHeight: 55, render: () => <AccountDetailScreen panel="memory" /> },
  sharing: { id: "sharing", header: () => <Header title="Chia sẻ với giáo viên" back />, headerHeight: 55, render: () => <AccountDetailScreen panel="sharing" /> },
  security: { id: "security", header: () => <Header title="Bảo mật tài khoản" back />, headerHeight: 55, render: () => <AccountDetailScreen panel="security" /> },
  notifications: { id: "notifications", header: () => <Header title="Nhắc tập" back />, headerHeight: 55, render: () => <AccountDetailScreen panel="notifications" /> },
  access: { id: "access", header: () => <Header title="Nội dung và quyền" back />, headerHeight: 55, render: () => <AccountDetailScreen panel="access" /> },
  help: { id: "help", header: () => <Header title="Hướng dẫn và hỗ trợ" back />, headerHeight: 55, render: () => <AccountDetailScreen panel="help" /> },
  sync: { id: "sync", header: () => <Header title="Phản hồi sau tập" back />, headerHeight: 55, render: () => <SyncScreen /> },
  discoverDetail: { id: "discover-detail", header: () => <Header title="Chi tiết nội dung" back />, headerHeight: 55, render: () => <DiscoverDetailScreen /> },
  chutSequence: { id: "chut-sequence", header: () => <ChutSequenceHeader />, headerHeight: 55, render: () => <ChutSequenceScreen /> },
  chutEnd: { id: "chut-end", header: () => <Header />, headerHeight: 55, render: () => <ChutEndScreen /> },
  chutPain: { id: "chut-pain", header: () => <Header back />, headerHeight: 55, render: () => <ChutPainScreen /> },
  chutPainAfterReflection: { id: "chut-pain", header: () => <Header back />, headerHeight: 55, render: () => <ChutPainScreen afterReflection /> },
  // U3 (board AI9 screen 3): a sentence about self-harm, found on the device or by the server, opens the stop screen's self-harm branch.
  chutPainSelfHarm: { id: "chut-pain-self-harm", header: () => <Header back />, headerHeight: 55, render: () => <ChutPainScreen stopKind="self_harm" /> },
  programme: { id: "programme", header: () => <Header back />, headerHeight: 55, render: () => <ProgrammeScreen /> },
  courseDetail: { id: "course-detail", header: () => <Header title="Khóa học" back />, headerHeight: 55, render: () => <CourseDetailRoute /> },
  teacherPage: { id: "teacher-page", header: () => <Header title="Giảng viên" back />, headerHeight: 55, render: () => <TeacherRoute /> },
  readingPreview: { id: "reading-preview", header: () => <Header title="Xem trước nội dung" back />, headerHeight: 55, render: () => <ReadingPreviewRoute /> },
  readingLibrary: { id: "reading-library", header: () => <Header title="Bài đọc có hình" back />, headerHeight: 55, render: () => <ReadingLibraryRoute /> },
  readingLesson: { id: "reading-lesson", header: () => <Header title="Bài đọc" back />, headerHeight: 55, footer: flow => <Suspense fallback={null}><ReadingLessonFooter onBack={() => flow.pop()} /></Suspense>, footerHeight: 88, render: () => <ReadingLessonRoute /> },
  readingPublish: { id: "reading-publish", header: () => <Header title="Hiển thị cho học viên" back />, headerHeight: 55, render: () => <ReadingPublishRoute /> },
  savedLessons: { id: "saved-lessons", header: () => <Header title="Bài đã lưu" back />, headerHeight: 55, render: () => <SavedLessonsRoute /> },
  myClasses: { id: "my-classes", header: () => <Header title="Lớp của tôi" back />, headerHeight: 55, render: () => <MyClassesRoute /> },
  notificationCenter: { id: "notification-center", header: () => <Header title="Thông báo" back />, headerHeight: 55, render: () => <NotificationCenterRoute /> },
  earlyAccess: { id: "early-access", header: () => <Header title="Dùng thử sớm" back />, headerHeight: 55, render: () => <EarlyAccessRoute /> },
  feedback: { id: "feedback", header: () => <Header title="Gửi góp ý" back />, headerHeight: 55, render: () => <FeedbackRoute /> },
  reminder: { id: "reminder", header: () => <Header title="Nhắc tập" back />, headerHeight: 55, render: () => <ReminderRoute /> },
});

export default function Prototype() {
  const workspace = new URLSearchParams(window.location.search).get("workspace");
  const ownerWorkspace = workspace === "owner";
  const teacherWorkspace = workspace === "teacher";
  const contentReviewWorkspace = workspace === "content-review";
  const webAuthCallback = !Capacitor.isNativePlatform() && isWebAuthCallback(window.location.pathname, window.location.search, window.location.hash);
  const staffWorkspace = ownerWorkspace || teacherWorkspace || contentReviewWorkspace || webAuthCallback;
  useLayoutEffect(() => {
    if (!staffWorkspace) return;
    const learnerRoot = document.getElementById("root");
    if (!learnerRoot) return;
    const previousAriaHidden = learnerRoot.getAttribute("aria-hidden");
    const previousInert = learnerRoot.inert;
    learnerRoot.setAttribute("aria-hidden", "true");
    learnerRoot.inert = true;
    return () => {
      learnerRoot.inert = previousInert;
      if (previousAriaHidden === null) learnerRoot.removeAttribute("aria-hidden");
      else learnerRoot.setAttribute("aria-hidden", previousAriaHidden);
    };
  }, [staffWorkspace]);
  // INC-005: put stray scroll back after a text field loses focus; `?debug=viewport` shows what iOS reports (zoom, pan, scroll) for a screenshot.
  useEffect(() => {
    const stopGuard = installFocusGuard();
    let stopProbe: (() => void) | undefined, cancelled = false;
    if (new URLSearchParams(window.location.search).get("debug") === "viewport") void import("./compat/viewportProbe").then(module => { if (!cancelled) stopProbe = module.installViewportProbe(); });
    return () => { cancelled = true; stopGuard(); stopProbe?.(); };
  }, []);

  if (webAuthCallback) return createPortal(<Suspense fallback={<p role="status">Đang xác minh đăng nhập…</p>}><WebAuthCallback /></Suspense>, document.body);
  if (ownerWorkspace) {
    return <Suspense fallback={<div className="owner-loading" role="status">Đang mở workspace…</div>}><OwnerWorkspacePortal /></Suspense>;
  }
  if (teacherWorkspace) {
    return <Suspense fallback={<div className="mcy-teacher-loading" role="status">Đang mở workspace…</div>}><TeacherWorkspacePortal /></Suspense>;
  }
  if (contentReviewWorkspace) return createPortal(<Suspense fallback={<p role="status">Đang mở bài mẫu…</p>}><ContentReviewWorkspace /></Suspense>, document.body);
  return <LearnerPrototype />;
}

function OwnerWorkspacePortal() {
  return createPortal(<OwnerWorkspace />, document.body);
}

function TeacherWorkspacePortal() {
  return createPortal(<TeacherWorkspace />, document.body);
}

function LearnerPrototype() {
  const reviewConsentScreen = import.meta.env.DEV && new URLSearchParams(window.location.search).get("review-screen") === "consent";
  // X2: `?chuoi=<topic>` (from /tap/<topic>) opens that Chút sequence straight away, as a guest or with the current account.
  const [invite] = useState<InviteParams | null>(() => reviewConsentScreen ? null : readInviteParams(window.location.search));
  // K0 HV-07: a returning guest starts on Hôm nay. A stored session still starts on the welcome screen, which shows the
  // restore status and then forwards (AuthSessionRouter), so consent re-asks and onboarding keep working.
  const [returningGuest] = useState(() => !reviewConsentScreen && hasSeenWelcome() && !hasStoredAuthSession());
  const [state, setState] = useState<DemoState>(() => {
    if (reviewConsentScreen) return {
      ...initialState,
      signedIn: true,
      onboardingComplete: true,
      termsAccepted: true,
      privacyAccepted: true,
      consentBaseline: { ...emptyConsentState, terms: true, privacy: true },
      consentPolicyVersions: REQUIRED_CONSENT_POLICY_VERSIONS,
    };
    // Guest check-ins saved on this device earlier; shown only in guest mode (showsGuestJournal).
    const guest = loadGuestJournal(BODY_REGIONS);
    return { ...initialState, guestJournal: guest.entries, guestJournalPersistent: guest.persistent };
  });
  // Every change to the guest journal (save, edit, delete one, delete all) is written back to this device only.
  const loadedGuestJournal = useRef(state.guestJournal);
  useEffect(() => {
    if (state.guestJournal === loadedGuestJournal.current) return;
    loadedGuestJournal.current = state.guestJournal;
    if (!writeGuestJournal(state.guestJournal)) setState(previous => previous.guestJournalPersistent ? { ...previous, guestJournalPersistent: false } : previous);
  }, [state.guestJournal]);
  // D1-1: a check-in the guest already saved on this device does not follow into an account (maybe another person's).
  useEffect(() => {
    if (!state.signedIn) return;
    setState(previous => isSavedGuestDraft(previous.savedCheckin?.key, toLearnerCheckinPayload(previous, "standalone", "draft"))
      ? { ...previous, preObservations: [], regions: [], bodyStatus: null, energy: null, checkinBaselineReady: false, savedCheckin: null }
      : previous);
  }, [state.signedIn]);
  const [authInitNonce, setAuthInitNonce] = useState(0);
  const authStarted = useRef(false);
  useEffect(() => {
    const start = () => { if (!authStarted.current) setAuthInitNonce(value => value + 1); };
    window.addEventListener(AUTH_SIGN_IN_EVENT, start);
    return () => window.removeEventListener(AUTH_SIGN_IN_EVENT, start);
  }, []);
  useLayoutEffect(() => {
    // Same Vietnamese title as index.html (Owner 24/12, D1-9 H2): search engines read the title after the app has drawn.
    document.title = state.locale === "en-US" ? "A Little Yoga" : "Một chút yoga: bài yoga ngắn, miễn phí, tập tại nhà";
    document.documentElement.lang = state.locale === "en-US" ? "en" : "vi";
  }, [state.locale]);
  useLayoutEffect(() => {
    const screen = document.querySelector<HTMLElement>("[data-phone-screen]");
    if (!screen) return;
    const keepChromeFixed = () => {
      if (screen.scrollTop !== 0) screen.scrollTop = 0;
      if (screen.scrollLeft !== 0) screen.scrollLeft = 0;
    };
    screen.addEventListener("scroll", keepChromeFixed);
    keepChromeFixed();
    return () => screen.removeEventListener("scroll", keepChromeFixed);
  }, []);
  useEffect(() => {
    if (reviewConsentScreen) return;
    if (!backendConfigured) {
      setState(previous => ({ ...previous, backendStatus: "ready" }));
      return;
    }
    if (authInitNonce === 0 && !shouldInitializeAuthForCurrentLaunch()) {
      setState(previous => ({ ...previous, backendStatus: "ready", backendError: "" }));
      return;
    }
    authStarted.current = true;
    let active = true;
    let hydrationGeneration = 0;
    let lastHydratedUserId: string | null = null;
    let client: Awaited<ReturnType<typeof getSupabaseClient>> = null;
    let subscription: { unsubscribe: () => void } | null = null;
    let appUrlListener: { remove: () => Promise<void> } | null = null;
    const handledAuthUrls = new Set<string>();
    const receiveNativeAuthUrl = async (url: string) => {
      if (!rememberNativeAuthUrl(handledAuthUrls, url)) return;
      try {
        await handleNativeAuthUrl(url);
      } catch (error) {
        if (active) setState(previous => ({ ...previous, backendStatus: "error", backendError: "Liên kết xác minh không hợp lệ hoặc đã hết hạn. Hãy yêu cầu email mới." }));
      }
    };
    // A cold start or Recent/icon reopen can run before the radio is usable. A stored session must
    // not look like a sign-out because one request failed: retry a few times, then offer a retry.
    const RESTORE_RETRY_DELAYS_MS = [1500, 4000, 10000];
    let retryTimer = 0;
    let retryAttempt = 0;
    let restoreFailed = false;
    const isTransientAuthError = (error: { name?: string }) => error.name === "AuthRetryableFetchError";
    const scheduleRestoreRetry = () => {
      if (!active || retryAttempt >= RESTORE_RETRY_DELAYS_MS.length) return false;
      window.clearTimeout(retryTimer);
      retryTimer = window.setTimeout(() => { retryAttempt += 1; void restore(); }, RESTORE_RETRY_DELAYS_MS[retryAttempt]);
      return true;
    };
    const restore = async () => {
      if (!active || !client) return;
      restoreFailed = false;
      const { data, error } = await client.auth.getSession();
      if (!active) return;
      if (error) {
        const transient = isTransientAuthError(error);
        if (transient && scheduleRestoreRetry()) {
          setState(previous => ({ ...previous, backendStatus: "loading", backendError: "" }));
          return;
        }
        restoreFailed = transient;
        setState(previous => ({ ...previous, backendStatus: "error", backendError: error.message }));
        return;
      }
      observeLearnerSession(data.session?.user.id ?? null);
      void hydrate(data.session);
    };
    const retryNow = () => {
      if (!active || !client) return;
      retryAttempt = 0;
      window.clearTimeout(retryTimer);
      setState(previous => ({ ...previous, backendStatus: "loading", backendError: "" }));
      void restore();
    };
    const retryWhenBackOnline = () => { if (restoreFailed && document.visibilityState === "visible") retryNow(); };
    window.addEventListener(SESSION_RESTORE_RETRY_EVENT, retryNow);
    window.addEventListener("online", retryWhenBackOnline);
    document.addEventListener("visibilitychange", retryWhenBackOnline);
    const hydrate = async (session: import("@supabase/supabase-js").Session | null) => {
      if (!active) return;
      const generation = ++hydrationGeneration;
      if (!session) {
        lastHydratedUserId = null;
        setState(previous => ({ ...clearAccountScopedState(previous), backendStatus: "ready", backendError: "" }));
        return;
      }
      const switchedAccount = lastHydratedUserId !== null && lastHydratedUserId !== session.user.id;
      lastHydratedUserId = session.user.id;
      setState(previous => ({ ...(switchedAccount ? clearAccountScopedState(previous) : previous), backendStatus: "loading", backendError: "" }));
      try {
        if (!client) throw new Error("Chưa tải được kết nối tài khoản. Hãy thử tải lại.");
        const data = await loadLearnerSnapshot(client);
        if (!active || generation !== hydrationGeneration) return;
        const remoteCheckins = data.checkins.map(row => snapshotFromDatabase(row, data.observations));
        const bodyStyle = data.profile?.body_display_preference;
        setState(previous => ({
          ...previous,
          signedIn: true,
          userId: session.user.id,
          accountEmail: session.user.email ?? previous.accountEmail,
          displayName: data.profile?.display_name ?? previous.displayName,
          locale: import.meta.env.DEV && data.profile?.locale === "en-US" ? "en-US" : "vi-VN",
          bodyStyle: bodyStyle === "neutral" || bodyStyle === "masculine" || bodyStyle === "feminine" ? bodyStyle : "feminine",
          termsAccepted: data.consents.terms && data.consentPolicyVersions.terms === REQUIRED_CONSENT_POLICY_VERSIONS.terms,
          privacyAccepted: data.consents.privacy && data.consentPolicyVersions.privacy === REQUIRED_CONSENT_POLICY_VERSIONS.privacy,
          aiConsent: data.consents.ai_processing && data.consentPolicyVersions.ai_processing === CONSENT_POLICY_VERSIONS.ai_processing,
          saveFeedbackConsent: hasCurrentConsentForPurpose("wellbeing_data", data.consents, data.consentPolicyVersions),
          teacherShareConsent: data.consents.teacher_sharing,
          marketingConsent: data.consents.marketing,
          notificationEnabled: hasCurrentConsentForPurpose("notifications", data.consents, data.consentPolicyVersions),
          consentBaseline: { ...data.consents, ai_processing: data.consents.ai_processing && data.consentPolicyVersions.ai_processing === CONSENT_POLICY_VERSIONS.ai_processing, notifications: hasCurrentConsentForPurpose("notifications", data.consents, data.consentPolicyVersions) },
          consentPolicyVersions: data.consentPolicyVersions,
          onboardingComplete: Boolean(data.profile),
          remoteCheckins,
          currentRemoteCheckinId: previous.currentRemoteCheckinId ?? lastOf(remoteCheckins)?.remoteId ?? null,
          backendStatus: "ready",
          backendError: "",
        }));
        retryAttempt = 0;
        restoreFailed = false;
      } catch (error) {
        if (!active || generation !== hydrationGeneration) return;
        if (scheduleRestoreRetry()) {
          setState(previous => ({ ...(switchedAccount ? clearAccountScopedState(previous) : previous), backendStatus: "loading", backendError: "" }));
          return;
        }
        restoreFailed = true;
        setState(previous => ({
          ...(switchedAccount ? clearAccountScopedState(previous) : previous),
          signedIn: true,
          userId: session.user.id,
          accountEmail: session.user.email ?? previous.accountEmail,
          backendStatus: "error",
          backendError: error instanceof Error ? error.message : "Chưa đọc được dữ liệu tài khoản.",
        }));
      }
    };
    void (async () => {
      try {
        client = await getSupabaseClient();
        if (!active) return;
        if (!client) {
          setState(previous => ({ ...previous, backendStatus: "ready" }));
          return;
        }
        const authClient = client;
        const authSubscription = authClient.auth.onAuthStateChange((_event, session) => {
          observeLearnerSession(session?.user.id ?? null);
          window.setTimeout(() => { void hydrate(session); }, 0);
        });
        subscription = authSubscription.data.subscription;
        await restore();
        if (Capacitor.isNativePlatform()) {
          void CapacitorApp.addListener("appUrlOpen", ({ url }) => { void receiveNativeAuthUrl(url); }).then(listener => {
            if (active) appUrlListener = listener;
            else void listener.remove();
          }).catch(error => {
            if (active) setState(previous => ({ ...previous, backendStatus: "error", backendError: error instanceof Error ? error.message : "Chưa bật được liên kết đăng nhập trên thiết bị." }));
          });
          void CapacitorApp.getLaunchUrl().then(launch => {
            if (launch?.url) void receiveNativeAuthUrl(launch.url);
          }).catch(() => undefined);
        }
      } catch (error) {
        if (active) setState(previous => ({
          ...previous,
          backendStatus: "error",
          backendError: error instanceof Error ? error.message : "Chưa tải được kết nối tài khoản. Hãy thử lại.",
        }));
      }
    })();
    return () => {
      active = false;
      window.clearTimeout(retryTimer);
      window.removeEventListener(SESSION_RESTORE_RETRY_EVENT, retryNow);
      window.removeEventListener("online", retryWhenBackOnline);
      document.removeEventListener("visibilitychange", retryWhenBackOnline);
      subscription?.unsubscribe();
      void appUrlListener?.remove();
    };
  }, [reviewConsentScreen, authInitNonce]);
  return <DemoContext.Provider value={{ state, setState }}><RoutesContext.Provider value={ROUTES}><HelpRoutesContext.Provider value={HELP_ARTICLE_ROUTES}><FlowStack initial={reviewConsentScreen ? ROUTES.consent : invite || returningGuest ? ROUTES.home : ROUTES.welcome}><InviteLinkRouter invite={invite} /><AuthSessionRouter invited={Boolean(invite)} /><AndroidBackButton /><AppStartTasks /><FlowRouteFocusManager /><PracticeCapabilityObserver /><ChutTextCapabilityObserver /><SavedLessonsSync /><MeasureLifecycle /></FlowStack></HelpRoutesContext.Provider></RoutesContext.Provider></DemoContext.Provider>;
}

// X2: Hôm nay sits under the sequence, so "Quay lại" lands there. The parameters leave the address bar at once, so a reload
// opens Hôm nay and the greeting shows only for the opening from the link.
function InviteLinkRouter({ invite }: { invite: InviteParams | null }) {
  const flow = useFlow();
  const opened = useRef(false);
  useEffect(() => {
    if (!invite || opened.current) return;
    opened.current = true;
    try {
      const { pathname, search, hash } = window.location;
      window.history.replaceState(window.history.state, "", `${pathname}${withoutInviteParams(search)}${hash}`);
    } catch {
      // The address keeps the parameters; the sequence still opens.
    }
    startChutRun(invite.regionId, { invited: true });
    flow.push(ROUTES.chutSequence);
    // X2b: anonymous count of this opening, once per device and link; never awaited.
    let storage: Storage | null = null;
    try { storage = window.localStorage; } catch { storage = null; }
    recordInviteOpen(inviteOpenBody(invite), publicFunctionUrl("invite-open"), storage, typeof window.fetch === "function" ? (input, init) => window.fetch(input, init) : null);
  }, [flow, invite]);
  return null;
}

function AuthSessionRouter({ invited = false }: { invited?: boolean }) {
  const { state } = useDemo();
  const flow = useFlow();
  useEffect(() => {
    if (!state.signedIn || state.backendStatus !== "ready") return;
    // X2: an invite link starts on Hôm nay → chuỗi. A restored session still owes the consent re-ask and onboarding.
    const invitedRoute = invited && [ROUTES.home.id, ROUTES.chutSequence.id].includes(flow.current.id);
    // K1: the optional "Đặt mật khẩu?" step holds the session here until the learner saves or skips it.
    const authRoutes = [ROUTES.welcome.id, ROUTES.authEmail.id, ROUTES.authCode.id, ...(state.authPasswordStep ? [] : [ROUTES.authPassword.id])];
    if (!invitedRoute && !authRoutes.includes(flow.current.id)) return;
    if (!hasCurrentRequiredConsent(consentStateForDemo(state), state.consentPolicyVersions)) flow.replace(ROUTES.consent);
    else if (!state.onboardingComplete) flow.replace(ROUTES.onboarding);
    else if (!invitedRoute) finishAtAuthDestination(flow, ROUTES, normalizeAuthDestination(state.authReturnTo));
  }, [flow, invited, state.authPasswordStep, state.authReturnTo, state.backendStatus, state.consentPolicyVersions, state.onboardingComplete, state.privacyAccepted, state.signedIn, state.termsAccepted]);
  return null;
}
