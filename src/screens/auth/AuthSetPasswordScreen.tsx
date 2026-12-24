import { useEffect, useRef, useState } from "react";
import { MobileScroll, useKeyboard } from "../../mobile";
import { getSupabaseClient } from "../../backend/supabase";
import { checkNewPassword, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, PASSWORD_CHECK_MESSAGES, passwordChangeMessage } from "../../backend/passwordAuth";
import { useDemo } from "../../app/state";
import { registerPasswordStep } from "../../app/backButton";
import { Action, Eyebrow } from "../../app/ui/controls";
import { PasswordField, rememberAuthMethod } from "./PasswordField";

// K1 board 2–3 (Owner approved 30/11): optional password right after the email code was verified, so only a
// verified account (with a session) can ever carry a password. Saving or skipping hands back to the session
// router (consent, onboarding, destination); "Để sau" is not asked again.
export function AuthSetPasswordScreen() {
  const keyboard = useKeyboard();
  const { state, update } = useDemo();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [fieldError, setFieldError] = useState<{ first?: string; second?: string }>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const finish = () => { keyboard.hide(); update({ authPasswordStep: false }); };
  // Android's Back is "Để sau" here (D1-2): this screen has no arrow.
  const backStep = useRef({ saving, finish }); backStep.current = { saving, finish };
  useEffect(() => registerPasswordStep({ saving: () => backStep.current.saving, skip: () => backStep.current.finish() }), []);
  const save = async () => {
    keyboard.hide();
    if (saving) return;
    const check = checkNewPassword(password, confirmation);
    if (check === "mismatch") { setFieldError({ second: PASSWORD_CHECK_MESSAGES.mismatch }); return; }
    if (check !== "ok") { setFieldError({ first: PASSWORD_CHECK_MESSAGES[check] }); return; }
    setFieldError({});
    setError("");
    setSaving(true);
    const unsaved = "Chưa lưu được mật khẩu. Tài khoản của bạn vẫn dùng được bằng mã qua email.";
    try {
      const client = await getSupabaseClient();
      const { data: current } = (await client?.auth.getSession()) ?? { data: { session: null } };
      // Only the account that just verified its email may set a password here.
      if (!client || !state.userId || current.session?.user.id !== state.userId) { setError(unsaved); return; }
      const { error: updateError } = await client.auth.updateUser({ password });
      if (updateError) { setError(passwordChangeMessage(updateError, unsaved)); return; }
      setPassword("");
      setConfirmation("");
      rememberAuthMethod("password");
      finish();
    } catch (cause) {
      setError(passwordChangeMessage(cause, unsaved));
    } finally {
      setSaving(false);
    }
  };
  return <MobileScroll className="mcy-scroll"><main className="mcy-page mcy-auth-page">
    <p className="mcy-auth-step">Bước 2/3</p>
    <Eyebrow>TẠO TÀI KHOẢN</Eyebrow>
    <h1>Đặt mật khẩu?</h1>
    {state.accountEmail && <p className="mcy-auth-verified">Đã xác minh <strong>{state.accountEmail}</strong></p>}
    <p className="mcy-lead">Có mật khẩu, lần sau bạn đăng nhập ngay, không cần chờ email. Không đặt cũng được: bạn vẫn đăng nhập bằng mã gửi qua email.</p>
    <PasswordField label="Mật khẩu mới" autoComplete="new-password" value={password} disabled={saving} hint={`Từ ${MIN_PASSWORD_LENGTH} đến ${MAX_PASSWORD_LENGTH} ký tự. Nên dùng một câu ngắn dễ nhớ.`} error={fieldError.first} onChange={value => { setPassword(value); setFieldError({}); setError(""); }} />
    <PasswordField label="Nhập lại mật khẩu" autoComplete="new-password" value={confirmation} disabled={saving} error={fieldError.second} onChange={value => { setConfirmation(value); setFieldError({}); setError(""); }} />
    {error && <div className="mcy-form-error" role="alert"><strong>Lỗi:</strong> {error}</div>}
    <Action disabled={saving} onClick={() => { void save(); }}>{saving ? "Đang lưu…" : "Lưu mật khẩu"}</Action>
    <button className="mcy-quiet-link" disabled={saving} onClick={finish}>Để sau, dùng mã qua email</button>
  </main></MobileScroll>;
}
