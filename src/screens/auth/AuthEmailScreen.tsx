import { useState } from "react";
import { Capacitor } from "@capacitor/core";
import { KeyboardInput, MobileScroll, useFlow, useKeyboard } from "../../mobile";
import { authRedirectUrl, backendConfigured, getSupabaseClient, syncAuthEmailLocale } from "../../backend/supabase";
import { learnerEmailLocale, learnerEmailLocaleToStore, rememberEmailLocale } from "../../backend/emailLocale";
import { EmailLanguageSelect } from "../../backend/EmailLanguageSelect";
import { passwordSignInMessage } from "../../backend/passwordAuth";
import { NATIVE_AUTH_PENDING_KEY } from "../../backend/nativeAuth";
import { AUTH_SIGN_IN_EVENT } from "../../app/events";
import { isCheckinAuthReturn } from "../../app/predicates";
import { authErrorMessage } from "../../app/auth";
import { useRoutes } from "../../app/navigation";
import { useDemo } from "../../app/state";
import { Action, DemoNote, Eyebrow } from "../../app/ui/controls";
import { PasswordField, readLastAuthMethod, rememberAuthMethod, type AuthMethod } from "./PasswordField";

export function AuthEmailScreen() {
  const flow = useFlow();
  const routes = useRoutes();
  const keyboard = useKeyboard();
  const { state, update } = useDemo();
  const [email, setEmail] = useState(state.accountEmail);
  const [emailLocale, setEmailLocale] = useState(() => learnerEmailLocale(state.locale));
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  // K1: the two sign-in methods sit side by side; the device remembers the last one used (never the email or password).
  const [method, setMethod] = useState<AuthMethod>(readLastAuthMethod);
  const [forgot, setForgot] = useState(false);
  const [password, setPassword] = useState("");
  const usePassword = state.authMode === "login" && method === "password";
  const submitPassword = async () => {
    keyboard.hide();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError("Kiểm tra lại địa chỉ email bạn vừa nhập."); return; }
    if (!password) { setError("Nhập mật khẩu để tiếp tục."); return; }
    if (!backendConfigured) { setError("Backend chưa được cấu hình cho môi trường này."); return; }
    setSending(true);
    setError("");
    try {
      const client = await getSupabaseClient();
      if (!client) { setError("Backend chưa được cấu hình cho môi trường này."); return; }
      const { data, error: authError } = await client.auth.signInWithPassword({ email: email.trim(), password });
      if (authError || !data.user) { setError(passwordSignInMessage(authError)); return; }
      setPassword("");
      rememberAuthMethod("password");
      update({ authCode: "", signedIn: true, userId: data.user.id, accountEmail: data.user.email ?? email.trim(), backendStatus: "loading", backendError: "" });
      window.dispatchEvent(new Event(AUTH_SIGN_IN_EVENT));
      if (data.session && !Capacitor.isNativePlatform()) {
        const emailLocaleToStore = learnerEmailLocaleToStore(state.locale, data.session.user.user_metadata?.locale);
        if (emailLocaleToStore) await syncAuthEmailLocale(data.session, emailLocaleToStore);
      }
    } catch (cause) {
      setError(passwordSignInMessage(cause));
    } finally {
      setSending(false);
    }
  };
  const submit = async () => {
    keyboard.hide();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError("Kiểm tra lại địa chỉ email bạn vừa nhập."); return; }
    if (!backendConfigured) { setError("Backend chưa được cấu hình cho môi trường này."); return; }
    setSending(true);
    setError("");
    // Signing in never creates an account, so say what to do if there is none, without saying whether there is.
    // Someone signed in (changing email) has no "Tạo tài khoản" to go back to.
    const notSent = state.authMode === "login" && !state.signedIn ? "Chưa gửi được mã. Nếu bạn chưa có tài khoản, hãy quay lại và chọn “Tạo tài khoản”. Nếu đã có, thử lại sau nhé." : "Chưa gửi được email xác minh. Hãy thử lại sau.";
    try {
      const native = Capacitor.isNativePlatform();
      if (native) window.localStorage.setItem(NATIVE_AUTH_PENDING_KEY, String(Date.now()));
      const client = await getSupabaseClient();
      if (!client) { setError("Backend chưa được cấu hình cho môi trường này."); return; }
      const { error: authError } = await client.auth.signInWithOtp({
        email: email.trim(),
        options: { shouldCreateUser: state.authMode === "create", emailRedirectTo: authRedirectUrl("learner", emailLocale), data: { locale: emailLocale } },
      });
      if (authError) {
        if (native) window.localStorage.removeItem(NATIVE_AUTH_PENDING_KEY);
        setError(authErrorMessage(authError, notSent));
        return;
      }
      if (state.authMode === "login") rememberAuthMethod("code");
      update({ accountEmail: email.trim(), authCode: "" });
      flow.replace(routes.authCode);
    } catch (cause) {
      if (Capacitor.isNativePlatform()) window.localStorage.removeItem(NATIVE_AUTH_PENDING_KEY);
      setError(authErrorMessage(cause, notSent));
    } finally {
      setSending(false);
    }
  };
  const chooseMethod = (next: AuthMethod) => { setMethod(next); setError(""); if (next === "password") setForgot(false); };
  const create = state.authMode === "create";
  return <MobileScroll className="mcy-scroll"><main className="mcy-page mcy-auth-page">
    {create && <p className="mcy-auth-step">Bước 1/3</p>}
    <Eyebrow>{create ? "TẠO TÀI KHOẢN" : "ĐĂNG NHẬP"}</Eyebrow>
    <h1>{create ? "Tạo tài khoản nhanh bằng email" : "Chào mừng bạn quay lại"}</h1>
    {create && <p className="mcy-lead">Một chút yoga gửi mã xác minh tới email của bạn. Sau đó bạn có thể đặt mật khẩu để lần sau đăng nhập nhanh hơn, hoặc bỏ qua.</p>}
    {!create && <div className="mcy-auth-tabs" role="tablist" aria-label="Cách đăng nhập">
      <button type="button" role="tab" aria-selected={!usePassword} className={usePassword ? "" : "selected"} disabled={sending} onClick={() => chooseMethod("code")}>Mã qua email</button>
      <button type="button" role="tab" aria-selected={usePassword} className={usePassword ? "selected" : ""} disabled={sending} onClick={() => chooseMethod("password")}>Mật khẩu</button>
    </div>}
    <label className="mcy-form-field">Email<KeyboardInput inputMode="email" autoComplete="email" aria-label="Địa chỉ email" placeholder="ban@example.com" value={email} onChange={event => { setEmail(event.target.value); setError(""); }} onBlur={() => keyboard.hide()} /></label>
    {usePassword && <PasswordField label="Mật khẩu" autoComplete="current-password" value={password} disabled={sending} onChange={value => { setPassword(value); setError(""); }} />}
    {!usePassword && state.locale === "en-US" && <EmailLanguageSelect value={emailLocale} disabled={sending} onChange={locale => { setEmailLocale(locale); rememberEmailLocale(locale); }} />}
    {error && <div className="mcy-form-error" role="alert">{error}</div>}
    {!backendConfigured && <div className="mcy-alert">Backend chưa kết nối ở môi trường hiện tại. Bạn vẫn có thể xem và thử luồng khách.</div>}
    <Action disabled={sending || !backendConfigured} onClick={usePassword ? submitPassword : submit}>{usePassword ? (sending ? "Đang đăng nhập…" : "Đăng nhập") : sending ? "Đang gửi…" : create ? "Gửi mã xác minh" : "Gửi mã"}</Action>
    {usePassword && <button className="mcy-quiet-link" disabled={sending} onClick={() => { keyboard.hide(); setMethod("code"); setForgot(true); setError(""); }}>{error ? "Nhận mã qua email thay vì mật khẩu" : "Quên mật khẩu? Nhận mã qua email"}</button>}
    {!create && !usePassword && (forgot
      ? <DemoNote>Đăng nhập bằng mã gửi tới email này. Sau khi vào được, đặt mật khẩu mới trong Cá nhân → Bảo mật tài khoản.</DemoNote>
      : <DemoNote>Email gửi tới bạn có cả mã và liên kết một lần: nhập mã trong ứng dụng hoặc mở liên kết, dùng cách nào thuận tiện hơn.</DemoNote>)}
    {create && isCheckinAuthReturn(state.authReturnTo) && <button className="mcy-quiet-link" onClick={() => { keyboard.hide(); flow.replace(routes.discover); }}>Xem bài học video miễn phí</button>}
    {create && <DemoNote>Email chỉ dùng để đăng nhập. Hãy hoàn tất trên cùng thiết bị để tiếp tục đúng phiên.</DemoNote>}
  </main></MobileScroll>;
}
