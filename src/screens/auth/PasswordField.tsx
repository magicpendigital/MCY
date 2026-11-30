import { useState } from "react";
import { KeyboardInput, useKeyboard } from "../../mobile";

// K1 (Owner 30/11): a password box with a "Hiện" toggle and its error written next to it, not colour alone.
export function PasswordField({ label, value, onChange, autoComplete, error, hint, disabled = false }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "new-password" | "current-password";
  error?: string;
  hint?: string;
  disabled?: boolean;
}) {
  const keyboard = useKeyboard();
  const [shown, setShown] = useState(false);
  return <div className="mcy-form-field mcy-password-field">
    <span>{label}</span>
    <div className="mcy-password-row">
      <KeyboardInput type={shown ? "text" : "password"} autoComplete={autoComplete} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label={label} aria-invalid={error ? true : undefined} disabled={disabled} value={value} onChange={event => onChange(event.target.value)} onBlur={() => keyboard.hide()} />
      <button type="button" className="mcy-password-toggle" aria-label={shown ? `Ẩn ${label.toLowerCase()}` : `Hiện ${label.toLowerCase()}`} aria-pressed={shown} onMouseDown={event => event.preventDefault()} onClick={() => setShown(value => !value)}>{shown ? "Ẩn" : "Hiện"}</button>
    </div>
    {hint && !error && <small className="mcy-password-hint">{hint}</small>}
    {error && <div className="mcy-form-error" role="alert"><strong>Lỗi:</strong> {error}</div>}
  </div>;
}

// The device remembers only how the learner signed in last time ("code" or "password"), never the email or the password.
const LAST_METHOD_KEY = "mcy.auth.last-method";
export type AuthMethod = "code" | "password";
export function readLastAuthMethod(): AuthMethod {
  try { return window.localStorage.getItem(LAST_METHOD_KEY) === "password" ? "password" : "code"; } catch { return "code"; }
}
export function rememberAuthMethod(method: AuthMethod) {
  try { window.localStorage.setItem(LAST_METHOD_KEY, method); } catch { /* storage blocked: the default (code) is fine */ }
}
