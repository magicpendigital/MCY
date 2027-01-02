import { lazy, Suspense, useEffect, useState } from "react";
import { BottomSheet, MobileScroll, useFlow } from "../../mobile";
import { backendConfigured, getSupabaseClient } from "../../backend/supabase";
import { rememberedPace } from "../../practice/feedbackMemory";
import { useDemo } from "../../app/state";
import { msg } from "../../i18n";
import { useRoutes } from "../../app/navigation";
import { DemoNote, Eyebrow } from "../../app/ui/controls";
import { AccountRow } from "../../app/ui/AccountRow";
import { AccountCodeCard } from "../../classes/AccountCodeCard";
import { ClassTwoStepNotice } from "../../classes/ClassTwoStepNotice";
import { EarlyAccessProfileRow } from "../../earlyAccess/EarlyAccessEntry";
import { FeedbackProfileRow } from "../../feedback/FeedbackEntry";
import { ReminderRow } from "../../reminder/ReminderRow";

// LC1a: the bell loads only for a signed-in account; it renders nothing on Android/iOS or while the Owner switch is off.
const NotificationBell = lazy(() => import("../../notifications/NotificationBell"));

export function ProfileScreen() {
  const flow = useFlow();
  const routes = useRoutes();
  const { state, setState, update } = useDemo();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [error, setError] = useState("");
  const feedback = rememberedPace(state.history, state.saveFeedbackConsent && state.rememberPace);
  // Owner/reviewer accounts get an extra entry when the server reports unpublished reading units for them.
  const [previewUnits, setPreviewUnits] = useState(0);
  const previewUserId = state.signedIn ? state.userId : null;
  useEffect(() => {
    setPreviewUnits(0);
    if (!backendConfigured || !previewUserId) return;
    let current = true;
    void import("../../library/readingPreviewApi").then(({ readPreviewList }) => readPreviewList(previewUserId)).then(result => {
      if (current) setPreviewUnits(result.status === "allowed" ? result.units.length : 0);
    }).catch(() => undefined);
    return () => { current = false; };
  }, [previewUserId]);
  // A learner enrolled in a teacher's class gets "Lớp của tôi" when the server confirms it; everyone else sees nothing new.
  const [classCount, setClassCount] = useState(0);
  const [classMfa, setClassMfa] = useState(false);
  useEffect(() => {
    setClassCount(0);
    setClassMfa(false);
    if (!backendConfigured || !previewUserId) return;
    let current = true;
    void import("../../classes/classApi").then(({ readClassList }) => readClassList(previewUserId)).then(result => {
      if (!current) return;
      setClassCount(result.status === "allowed" ? result.enrollments.length : 0);
      setClassMfa(result.status === "mfa_required");
    }).catch(() => undefined);
    return () => { current = false; };
  }, [previewUserId]);
  // LC0 (web only, board "Lớp của tôi"): online classes the server confirms for this account also open "Lớp của tôi". Off, guest
  // and the Android/iOS apps make no call and show nothing new.
  const [liveCount, setLiveCount] = useState(0);
  // The server answered that online classes are on for this account: show the code the Owner enrols by.
  const [liveOn, setLiveOn] = useState(false);
  useEffect(() => {
    setLiveCount(0);
    setLiveOn(false);
    if (!backendConfigured || !previewUserId) return;
    let current = true;
    void import("../../classes/liveApi").then(async ({ liveClassesOnThisDevice, readLiveClasses }) => {
      if (!liveClassesOnThisDevice()) return;
      const [result, { visibleLiveEntitlements }] = await Promise.all([readLiveClasses(previewUserId), import("../../classes/liveView")]);
      if (!current) return;
      setLiveCount(result.status === "ok" ? visibleLiveEntitlements(result.entitlements).length : 0);
      setLiveOn(result.status === "ok");
    }).catch(() => undefined);
    return () => { current = false; };
  }, [previewUserId]);
  const signOut = async () => {
    if (!backendConfigured) return;
    setSigningOut(true);
    setError("");
    try {
      const client = await getSupabaseClient();
      if (!client) return;
      const { error: signOutError } = await client.auth.signOut({ scope: "local" });
      // The cause is a code or a server message, not something for the learner.
      if (signOutError) setError("Chưa đăng xuất được. Hãy thử lại.");
    } catch {
      setError("Chưa đăng xuất được. Hãy thử lại.");
    } finally {
      setSigningOut(false);
    }
  };
  return <MobileScroll className="mcy-scroll"><main className="mcy-page mcy-account-home">
    {backendConfigured && previewUserId && <Suspense fallback={null}><NotificationBell key={previewUserId} userId={previewUserId} /></Suspense>}
    <Eyebrow>CÁ NHÂN · {state.signedIn ? "TÀI KHOẢN HỌC VIÊN" : "KHÁCH"}</Eyebrow><h1>{state.signedIn ? `Chào${state.displayName ? `, ${state.displayName}` : " bạn"}.` : "Bạn kiểm soát tài khoản và dữ liệu."}</h1>
    <p className="mcy-lead">{state.signedIn ? `${state.accountEmail} · Email đã xác minh.` : "Bạn có thể xem nội dung mà không cần tài khoản."}</p>
    {!state.signedIn ? <div className="mcy-profile-card"><span className="mcy-tag">TÀI KHOẢN</span><strong>Lưu hành trình trên tài khoản của bạn</strong><p>Có tài khoản, bạn xem lại được check-in đã đồng ý lưu khi đổi sang máy khác.</p><button className="mcy-action" onClick={() => { update({ authMode: "create", authReturnTo: "profile" }); flow.push(routes.authEmail); }}>Tạo tài khoản</button><button className="mcy-quiet-link" onClick={() => { update({ authMode: "login", authReturnTo: "profile" }); flow.push(routes.authEmail); }}>Đăng nhập</button></div> : <div className="mcy-profile-card"><span className="mcy-tag">TRẠNG THÁI</span><strong>Đang dùng tài khoản học viên</strong><p>Hồ sơ, quyền riêng tư và check-in được lưu theo lựa chọn của bạn.</p><button disabled={signingOut} onClick={() => setSignOutOpen(true)}>{signingOut ? "Đang đăng xuất…" : "Đăng xuất thiết bị này"}</button></div>}
    {/* Board R2c (Owner 1/12, Q2): signing out takes the account's saved lessons off this device; they stay in the account. */}
    <BottomSheet open={signOutOpen} onOpenChange={setSignOutOpen} title="Đăng xuất?" description="Bài đã lưu vẫn ở trong tài khoản. Máy này sẽ không hiện chúng nữa cho tới khi bạn đăng nhập lại." snap={0.4}><div className="mcy-sheet-actions" data-testid="sign-out-sheet"><button className="mcy-action" disabled={signingOut} onClick={() => { setSignOutOpen(false); void signOut(); }}>Đăng xuất</button><button className="mcy-quiet-link" onClick={() => setSignOutOpen(false)}>Thôi</button></div></BottomSheet>
    {error && <div className="mcy-form-error" role="alert">{error}</div>}
    {/* K0 HV-09 (board R2-4, Owner 30/11): rows for features that do not work yet (paid access, teacher sharing) stay hidden until they do.
        "Nhắc tập" works in the installed app only, so the web never shows it (board 28/12). */}
    <div className="mcy-account-group"><span className="mcy-section-label">HỒ SƠ VÀ QUYỀN DỮ LIỆU</span>
      <AccountRow title="Thông tin cá nhân" detail={state.displayName || "Tên tùy chọn · ngôn ngữ · hình minh họa"} onClick={() => flow.push(routes.editProfile)} />
      <ReminderRow onOpen={() => flow.push(routes.reminder)} />
      <AccountRow title={state.aiCapability === "ready" ? "AI và điều được nhớ" : "Điều được nhớ"} detail={feedback ? "Có phản hồi để xem nguồn và cách rút lại" : "Chưa có thông tin được nhớ"} onClick={() => flow.push(routes.memory)} />
      <AccountRow title="Quyền riêng tư và đồng ý" detail="Mỗi mục đích, phiên bản và cách thay đổi" onClick={() => flow.push(routes.privacy)} />
      <AccountRow title="Bảo mật tài khoản" detail="Email và phiên đăng nhập" onClick={() => flow.push(routes.security)} />
    </div>
    {(classCount + liveCount > 0 || classMfa || liveOn) && <div className="mcy-account-group"><span className="mcy-section-label">LỚP VÀ NHẬN XÉT</span>
      {classCount + liveCount > 0 && <AccountRow title="Lớp của tôi" detail={liveCount > 0 ? msg(state.locale, "lc.profile.detail").replace("{count}", String(classCount + liveCount)) : `${classCount} lớp · nhận xét giảng viên đã gửi cho bạn`} onClick={() => flow.push(routes.myClasses)} />}
      {classMfa && <ClassTwoStepNotice />}
      {liveOn && previewUserId && <AccountCodeCard key={previewUserId} code={previewUserId} />}
    </div>}
    {previewUnits > 0 && <div className="mcy-account-group"><span className="mcy-section-label">DÀNH CHO BIÊN TẬP</span>
      <AccountRow title="Xem trước nội dung" detail={`${previewUnits} bài đọc có hình · chỉ Owner hoặc người được giao thấy`} onClick={() => flow.push(routes.readingPreview)} />
      <AccountRow title="Hiển thị cho học viên" detail="Bật hoặc tắt từng bài đã duyệt · mặc định tắt" onClick={() => flow.push(routes.readingPublish)} />
    </div>}
    <div className="mcy-account-group"><span className="mcy-section-label">TRỢ GIÚP VÀ YÊU CẦU</span>
      <AccountRow title="Hướng dẫn và liên hệ" detail="Đọc hướng dẫn và cách liên hệ MCY" onClick={() => flow.push(routes.help)} />
      <FeedbackProfileRow />
      <EarlyAccessProfileRow />
      <AccountRow title="Xem lại màn chào" detail="Màn giới thiệu lúc mới mở ứng dụng" onClick={() => flow.push(routes.welcome)} />
      {state.signedIn && <AccountRow title="Xóa tài khoản và dữ liệu" detail="Xóa vĩnh viễn, không hoàn tác được" onClick={() => flow.push(routes.security)} />}
    </div>
    <DemoNote>Hồ sơ, lựa chọn quyền và check-in được lưu theo trạng thái tài khoản. Nếu một tính năng chưa có kết nối, ứng dụng sẽ nói rõ trước khi bạn gửi dữ liệu.</DemoNote>
  </main></MobileScroll>;
}
