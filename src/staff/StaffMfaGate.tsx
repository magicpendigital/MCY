import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { getAccountBoundSupabaseClient, getSupabaseClient } from "../backend/supabase";
import {
  announceStaffMfa, classifyVerifyError, COMPROMISE_RESET_NOTE, DEVICE_LIST_CHANGED, DEVICE_LIST_FAILED, factorDay, gateStep, groupSecret,
  lostDeviceMessage, nextFactorName, normalizeCode, pickFactor, readResetLog, readStaffMfaStatus, resetConfirmed, resetConsequence,
  resetDoneMessage, resetErrorMessage, resetLogLine, resetReasons, RESET_CONFIRM_WORD, sameFactorIds, STAFF_MFA_EVENT, stepForCode,
  uiBackoffSeconds, verifiedTotpChoices, verifyMessages, WRONG_DEVICE_HINT, type FactorChoice, type GateStep, type ResetLogItem,
  type ResetReason, type StaffMfaCode, type StaffMfaRole, type StaffMfaStatus, type VerifyProblem,
} from "./staffMfa";
import "./staff-mfa.css";

// B10 staff MFA screens (board 2026-12-19-staff-mfa-design.html, Owner approved 19/12/2026): A1-A4 set-up, B1-B6 sign-in code and
// refusals, C1/C2 lost device, C4 after a reset, C6 devices, C3/C5 the Owner's reset. One lazy chunk of the staff workspace only;
// the learner app never loads it. The TOTP secret, QR and otpauth URI live in this component's state while the set-up screen is open
// and nowhere else: never logged, stored, sent to analytics or put in an error message. The server gate decides; this is comfort.

type ControlPlane = "owner-control-plane" | "teacher-control-plane";
type Enrollment = { factorId: string; qr: string; secret: string; uri: string };
type Screen =
  | { kind: "checking" } | { kind: "clear" }
  | { kind: "interrupted"; code: StaffMfaCode }
  | { kind: "intro"; reset: boolean } | { kind: "scan" } | { kind: "code" } | { kind: "done" }
  | { kind: "challenge" } | { kind: "lost" };

/** The shared client (the one holding the session): MFA calls must run on it so a verify upgrades the workspace's own session. */
async function sharedAuth(userId: string): Promise<NonNullable<Awaited<ReturnType<typeof getSupabaseClient>>>> {
  const client = await getSupabaseClient();
  if (!client) throw new Error("backend_unavailable");
  const { data } = await client.auth.getSession();
  if (data.session?.user.id !== userId) throw new Error("account_changed");
  return client;
}

/** `staff_mfa_status` through the workspace's own control plane; null when it cannot be read (then the server decides alone). */
export async function readStatus(userId: string, fn: ControlPlane): Promise<StaffMfaStatus | null> {
  try {
    const client = await getAccountBoundSupabaseClient(userId);
    const { data, error } = await client.functions.invoke(fn, { body: { action: "staff_mfa_status" } });
    return error ? null : readStaffMfaStatus(data);
  } catch { return null; }
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
  } catch { /* fall back */ }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.className = "smfa-offscreen";
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { ok = false; }
  document.body.removeChild(area);
  area.value = "";
  return ok;
}

function Steps({ at }: { at: 1 | 2 | 3 }) {
  return <ol className="smfa-steps" aria-label="Các bước thiết lập">{["Giới thiệu", "Quét mã", "Nhập mã"].map((label, index) =>
    <li key={label} aria-current={index + 1 === at ? "step" : undefined}><span aria-hidden="true">{index + 1}</span> {label}</li>)}</ol>;
}

/** The error of a code entry; `hint` (the wrong-device hint) is read out inside the same alert region (round-2 finding 5). */
function Problem({ problem, wait, hint }: { problem: VerifyProblem | null; wait: number; hint?: string | null }) {
  if (!problem) return null;
  return <div className="smfa-alert" role="alert"><span aria-hidden="true">!</span><div><p>{verifyMessages[problem]}</p>
    {hint && <p className="smfa-note">{hint}</p>}
    {problem === "locked" && <p className="smfa-note">Đây chỉ là tạm dừng để bảo vệ tài khoản; tài khoản không bị khóa.</p>}
    {wait > 0 && problem !== "locked" && <p className="smfa-note">Có thể nhập lại sau {wait} giây.</p>}</div></div>;
}

function CodeField({ value, onChange, label, disabled }: { value: string; onChange: (v: string) => void; label: string; disabled: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return <label className="smfa-field">{label}
    <input ref={ref} className="smfa-code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*"
      spellCheck={false} disabled={disabled} value={value} onFocus={event => event.currentTarget.select()}
      onChange={event => onChange(normalizeCode(event.target.value))} /></label>;
}

/** Counts consecutive wrong codes and the short on-screen pause after the third (board §6, layer 3). */
function useAttempts() {
  const [failures, setFailures] = useState(0);
  const [problem, setProblem] = useState<VerifyProblem | null>(null);
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait(w => Math.max(0, w - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);
  const fail = (error: unknown) => {
    const count = failures + 1;
    const kind = classifyVerifyError(error, count);
    if (kind === "wrong" || kind === "expired") { setFailures(count); setWait(uiBackoffSeconds(count)); }
    setProblem(kind);
  };
  const reset = () => { setFailures(0); setProblem(null); setWait(0); };
  return { problem, wait, fail, reset, setProblem };
}

/**
 * The set-up flow A1-A4 (and C4 after a reset). `required`: no "Để sau" on A1. `onFinished` runs after A4's "Vào workspace";
 * `onCancel` (optional flows only) after "Để sau" / leaving; an unfinished authenticator is removed on the way out.
 */
function Enroll({ userId, required, afterReset, startAt, onFinished, onCancel, onSignOut }: {
  userId: string; required: boolean; afterReset: boolean; startAt: "intro" | "scan"; onFinished: () => void; onCancel?: () => void; onSignOut?: () => void;
}) {
  const [step, setStep] = useState<"intro" | "scan" | "code" | "done">(startAt);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState("");
  const [startError, setStartError] = useState("");
  const attempts = useAttempts();
  const pending = useRef<string | null>(null);
  const alive = useRef(true);

  const discard = useCallback(async () => {
    const factorId = pending.current;
    pending.current = null;
    if (!factorId) return;
    try { await (await sharedAuth(userId)).auth.mfa.unenroll({ factorId }); } catch { /* the next start cleans it */ }
  }, [userId]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; void discard(); }; }, [discard]);

  const begin = useCallback(async () => {
    setBusy(true); setStartError(""); setCopied(""); attempts.reset(); setCode("");
    try {
      const client = await sharedAuth(userId);
      const listed = await client.auth.mfa.listFactors();
      const all = listed.data?.all ?? [];
      for (const factor of all) if (factor.factor_type === "totp" && factor.status !== "verified") await client.auth.mfa.unenroll({ factorId: factor.id });
      const { data, error } = await client.auth.mfa.enroll({
        factorType: "totp", issuer: "Một chút yoga",
        friendlyName: nextFactorName(all.filter(f => f.status === "verified").map(f => f.friendly_name)),
      });
      if (error || !data || data.type !== "totp") throw error ?? new Error("enroll_failed");
      if (!alive.current) { await client.auth.mfa.unenroll({ factorId: data.id }); return; }
      pending.current = data.id;
      setEnrollment({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri });
      setStep("scan");
    } catch (error) {
      if (alive.current) setStartError(classifyVerifyError(error, 0) === "network" ? verifyMessages.network : "Chưa tạo được mã thiết lập. Hãy thử lại; nếu vẫn lỗi, báo Owner.");
    } finally { if (alive.current) setBusy(false); }
  }, [userId, attempts]);
  const started = useRef(false);
  useEffect(() => { if (startAt === "scan" && !started.current) { started.current = true; void begin(); } }, [startAt, begin]);

  const verify = async (event: FormEvent) => {
    event.preventDefault();
    if (!enrollment || code.length !== 6 || busy || attempts.wait > 0) return;
    setBusy(true);
    try {
      const client = await sharedAuth(userId);
      const { error } = await client.auth.mfa.challengeAndVerify({ factorId: enrollment.factorId, code });
      if (error) throw error;
      pending.current = null;
      setEnrollment(null);
      setCode("");
      attempts.reset();
      setStep("done");
    } catch (error) {
      attempts.fail(error);
      setCode("");
    } finally { if (alive.current) setBusy(false); }
  };
  const leave = async () => { await discard(); setEnrollment(null); onCancel?.(); };

  if (step === "intro") return <section className="smfa-card" aria-labelledby="smfa-intro">
    {afterReset ? <>
      <p className="smfa-info" role="status"><span aria-hidden="true">i</span> Owner đã đặt lại xác minh 2 bước cho bạn.</p>
      <h2 id="smfa-intro">Thiết lập thiết bị mới</h2>
      <p>Để tiếp tục vào workspace, hãy thêm thiết bị xác thực mới. Thiết bị cũ không còn dùng được.</p>
    </> : <>
      {required && <span className="smfa-kicker">Bắt buộc với tài khoản làm việc</span>}
      <h2 id="smfa-intro">Bảo vệ tài khoản bằng mã xác minh</h2>
      <p>Ngoài liên kết gửi qua email, bạn sẽ nhập thêm mã 6 số từ một ứng dụng xác thực trên điện thoại hoặc máy tính bảng. Chỉ mất khoảng hai phút, làm một lần cho mỗi thiết bị.</p>
      <p className="smfa-note">Việc này chỉ áp dụng cho tài khoản làm việc (Owner, giáo viên). Học viên không cần xác minh 2 bước.</p>
    </>}
    {startError && <div className="smfa-alert" role="alert"><span aria-hidden="true">!</span><p>{startError}</p></div>}
    <div className="smfa-actions">
      <button type="button" className="smfa-primary" disabled={busy} onClick={() => { void begin(); }}>{busy ? "Đang chuẩn bị…" : afterReset ? "Thiết lập thiết bị mới" : "Bắt đầu thiết lập"}</button>
      {!required && onCancel && <button type="button" className="smfa-quiet" onClick={() => { void leave(); }}>Để sau</button>}
      {required && onSignOut && <button type="button" className="smfa-quiet" onClick={onSignOut}>Đăng xuất</button>}
    </div>
  </section>;

  if (step === "scan" || (step === "code" && enrollment)) {
    if (!enrollment) return <section className="smfa-card" aria-busy="true"><p role="status">Đang chuẩn bị mã thiết lập…</p>
      {startError && <><div className="smfa-alert" role="alert"><span aria-hidden="true">!</span><p>{startError}</p></div>
        <div className="smfa-actions"><button type="button" className="smfa-primary" onClick={() => { void begin(); }}>Thử lại</button>
          {onCancel && <button type="button" className="smfa-quiet" onClick={() => { void leave(); }}>Hủy</button>}</div></>}</section>;
    if (step === "scan") return <section className="smfa-card" aria-labelledby="smfa-scan">
      <Steps at={2} />
      <h2 id="smfa-scan">Thêm tài khoản vào ứng dụng xác thực</h2>
      <p>Mở ứng dụng xác thực bạn đang dùng (ví dụ Google Authenticator, Microsoft Authenticator hoặc ứng dụng tương tự), chọn thêm tài khoản rồi quét mã này.</p>
      <img className="smfa-qr" src={enrollment.qr} alt="Mã QR để thêm tài khoản Một chút yoga vào ứng dụng xác thực" width={184} height={184} draggable={false} />
      <details className="smfa-manual">
        <summary>Không quét được? Nhập khóa thủ công</summary>
        <p className="smfa-secret" aria-label={`Khóa thủ công: ${groupSecret(enrollment.secret).split("").join(" ")}`}>{groupSecret(enrollment.secret)}</p>
        <div className="smfa-actions">
          <button type="button" onClick={() => { void copyText(enrollment.secret).then(ok => setCopied(ok ? "Đã sao chép khóa." : "Chưa sao chép được; hãy gõ khóa bằng tay.")); }}>Sao chép khóa</button>
          <a className="smfa-link-button" href={enrollment.uri}>Mở ứng dụng xác thực</a>
        </div>
        {copied && <p className="smfa-note" role="status">{copied}</p>}
        <p className="smfa-note">Đang dùng chính điện thoại này để đăng nhập? Hãy chọn "Mở ứng dụng xác thực" hoặc sao chép khóa.</p>
      </details>
      <p className="smfa-warning"><span aria-hidden="true">!</span> Khóa này chỉ hiện ở màn này. Đừng chụp màn hình, đừng gửi cho ai, kể cả người tự nhận là Owner hay hỗ trợ.</p>
      <div className="smfa-actions">
        <button type="button" className="smfa-primary" onClick={() => { attempts.reset(); setStep("code"); }}>Tôi đã thêm, nhập mã</button>
        {onCancel && <button type="button" className="smfa-quiet" onClick={() => { void leave(); }}>Hủy</button>}
      </div>
    </section>;
    return <form className="smfa-card" aria-labelledby="smfa-code" onSubmit={event => { void verify(event); }}>
      <Steps at={3} />
      <h2 id="smfa-code">Nhập mã 6 số</h2>
      <CodeField label="Mã trong ứng dụng xác thực" value={code} onChange={setCode} disabled={busy || attempts.problem === "locked"} />
      <p className="smfa-note">Mã đổi sau mỗi 30 giây. Nhập mã đang hiện.</p>
      <Problem problem={attempts.problem} wait={attempts.wait} />
      <div className="smfa-actions">
        <button className="smfa-primary" disabled={busy || code.length !== 6 || attempts.wait > 0 || attempts.problem === "locked"}>{busy ? "Đang kiểm tra…" : "Xác nhận và bật"}</button>
        <button type="button" className="smfa-quiet" onClick={() => setStep("scan")}>Quay lại xem mã QR</button>
      </div>
    </form>;
  }

  return <section className="smfa-card" aria-labelledby="smfa-done">
    <p className="smfa-success" role="status"><span aria-hidden="true">✓</span> Đã bật xác minh 2 bước. Từ lần đăng nhập sau, bạn sẽ nhập mã sau khi mở liên kết email.</p>
    <h2 id="smfa-done">Nên thêm một thiết bị thứ hai</h2>
    <p>Nếu bạn làm mất điện thoại, thiết bị thứ hai (máy tính bảng, hoặc ứng dụng xác thực thứ hai) giúp bạn vẫn vào được mà không phải chờ ai đặt lại.</p>
    <div className="smfa-actions">
      <button type="button" className="smfa-primary" onClick={onFinished}>Vào workspace</button>
      <button type="button" onClick={() => { void begin(); }} disabled={busy}>Thêm thiết bị thứ hai</button>
    </div>
  </section>;
}

/** B1-B5: the code after the email link, for an account that already has an authenticator. */
function Challenge({ userId, email, onVerified, onLost, onSignOut }: { userId: string; email: string | null; onVerified: () => void; onLost: () => void; onSignOut: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  // B11: with more than one verified authenticator the person chooses which one shows the code (a code from one never verifies
  // against another); with one, nothing extra is shown. The list is read on open and again on submit. Round-2 finding 5: until the
  // list has been read the code is not sent (no guessing the oldest device), and a list that changed asks the person to choose again.
  const [choices, setChoices] = useState<FactorChoice[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [list, setList] = useState<"loading" | "ready" | "failed">("loading");
  const [listRead, setListRead] = useState(0);
  const [changed, setChanged] = useState(false);
  const attempts = useAttempts();
  useEffect(() => {
    let alive = true;
    setList("loading");
    void (async () => {
      try {
        const listed = await (await sharedAuth(userId)).auth.mfa.listFactors();
        if (listed.error) throw listed.error;
        const found = verifiedTotpChoices(listed.data?.all);
        if (alive) { setChoices(found); setChosen(current => current ?? found[0]?.id ?? null); setList("ready"); }
      } catch { if (alive) setList("failed"); }
    })();
    return () => { alive = false; };
  }, [userId, listRead]);
  const verify = async (event: FormEvent) => {
    event.preventDefault();
    if (code.length !== 6 || busy || attempts.wait > 0 || list !== "ready") return;
    setBusy(true);
    try {
      const client = await sharedAuth(userId);
      const listed = await client.auth.mfa.listFactors();
      if (listed.error) throw listed.error;
      const found = verifiedTotpChoices(listed.data?.all);
      if (!sameFactorIds(found, choices)) setChoices(found);
      const picked = pickFactor(found, chosen);
      if ("problem" in picked) {
        if (picked.problem === "none") throw Object.assign(new Error("no_factor"), { status: 500 });
        setChosen(null);
        attempts.setProblem(null);
        setChanged(true);
        return;
      }
      if (picked.id !== chosen) setChosen(picked.id);
      setChanged(false);
      const { error } = await client.auth.mfa.challengeAndVerify({ factorId: picked.id, code });
      if (error) throw error;
      setCode("");
      attempts.reset();
      onVerified();
    } catch (error) {
      attempts.fail(error);
      setCode("");
    } finally { setBusy(false); }
  };
  const locked = attempts.problem === "locked";
  const several = choices.length > 1;
  const notReady = list !== "ready";
  return <form className="smfa-card" aria-labelledby="smfa-challenge" onSubmit={event => { void verify(event); }}>
    <h2 id="smfa-challenge">Xác minh bước 2</h2>
    <p>Nhập mã 6 số từ ứng dụng xác thực của bạn để vào workspace.</p>
    {email && <p className="smfa-note">Đang đăng nhập: {email}</p>}
    {several && <fieldset className="smfa-reasons smfa-choose-device">
      <legend>Bạn lấy mã từ thiết bị nào?</legend>
      {choices.map(choice => <label key={choice.id}>
        <input type="radio" name="smfa-device" value={choice.id} checked={chosen === choice.id} disabled={busy || locked}
          onChange={() => { setChosen(choice.id); attempts.setProblem(null); setChanged(false); }} />
        <span>{choice.label} · Thêm ngày {choice.day}</span>
      </label>)}
    </fieldset>}
    <CodeField label="Mã 6 số" value={code} onChange={setCode} disabled={busy || locked} />
    {list === "failed" && <div className="smfa-alert" role="alert"><span aria-hidden="true">!</span><div><p>{DEVICE_LIST_FAILED}</p>
      <button type="button" onClick={() => setListRead(v => v + 1)}>Đọc lại danh sách thiết bị</button></div></div>}
    {changed && !attempts.problem && <div className="smfa-alert" role="alert"><span aria-hidden="true">!</span><div><p>{DEVICE_LIST_CHANGED}</p></div></div>}
    <Problem problem={attempts.problem} wait={attempts.wait} hint={several && (attempts.problem === "wrong" || attempts.problem === "expired") ? WRONG_DEVICE_HINT : null} />
    <div className="smfa-actions">
      <button className="smfa-primary" disabled={busy || notReady || code.length !== 6 || attempts.wait > 0 || locked}>{busy ? "Đang kiểm tra…" : attempts.problem === "wrong" || attempts.problem === "network" ? "Thử lại" : "Xác minh"}</button>
      <button type="button" className="smfa-quiet" onClick={onLost}>Mất thiết bị hoặc không có mã?</button>
      <button type="button" className="smfa-quiet" onClick={onSignOut}>Đăng xuất</button>
    </div>
  </form>;
}

/** C1 (teacher) / C2 (Owner): no self-service recovery in M1; say who resets and copy a message without any code or key. */
function Lost({ role, userId, onBack }: { role: StaffMfaRole | null; userId: string; onBack: () => void }) {
  const [copied, setCopied] = useState("");
  const owner = role === "owner";
  return <section className="smfa-card" aria-labelledby="smfa-lost">
    <h2 id="smfa-lost">Mất thiết bị xác thực?</h2>
    {owner ? <>
      <p>Hãy nhờ Owner dự phòng đặt lại xác minh cho bạn. Họ sẽ xác nhận đúng người ngoài ứng dụng trước khi làm.</p>
      <p className="smfa-note">Owner dự phòng cần mã tài khoản này để đặt lại: <code className="smfa-id">{userId}</code></p>
      <p className="smfa-note">Nếu cả hai tài khoản Owner đều không vào được, chủ dự án Supabase có thể gỡ thiết bị trong bảng điều khiển. Hướng dẫn nằm trong tài liệu vận hành, không nằm trong app.</p>
    </> : <>
      <p>Hệ thống không có mã dự phòng tự động. Owner sẽ đặt lại xác minh cho bạn sau khi xác nhận đúng người ngoài ứng dụng (gọi điện hoặc nhắn qua kênh hai bên vẫn dùng).</p>
      <ol className="smfa-list"><li>Liên hệ Owner và nói bạn cần đặt lại xác minh 2 bước.</li><li>Khi Owner báo xong, đăng nhập lại bằng liên kết email.</li><li>Thiết lập thiết bị mới (3 bước như lần đầu).</li></ol>
    </>}
    {copied && <p className="smfa-note" role="status">{copied}</p>}
    <div className="smfa-actions">
      <button type="button" className="smfa-primary" onClick={() => { void copyText(owner ? `${lostDeviceMessage(role)} Mã tài khoản: ${userId}` : lostDeviceMessage(role)).then(ok => setCopied(ok ? "Đã sao chép lời nhắn." : "Chưa sao chép được; hãy gõ lời nhắn bằng tay.")); }}>
        {owner ? "Sao chép lời nhắn gửi Owner dự phòng" : "Sao chép lời nhắn gửi Owner"}</button>
      <button type="button" className="smfa-quiet" onClick={onBack}>Quay lại</button>
    </div>
  </section>;
}

/**
 * The gate of a staff workspace. Reads `staff_mfa_status` once per account and calls `onReady` once the session may go on (not
 * required, already aal2, or the status could not be read: the server stays the judge). Afterwards it listens for the server's
 * `mfa_required` refusals (announced by the workspace's invoke helpers) and shows B6 over the open screen without unmounting it,
 * so a half-written form stays. `onReady` runs again after each successful verification.
 */
export default function StaffMfaGate({ userId, email, fn, onReady, onSignOut }: {
  userId: string; email: string | null; fn: ControlPlane; onReady: () => void; onSignOut: () => void;
}) {
  const [screen, setScreen] = useState<Screen>({ kind: "checking" });
  const [status, setStatus] = useState<StaffMfaStatus | null>(null);
  const [overlay, setOverlay] = useState(false);
  const ready = useRef(onReady); ready.current = onReady;

  useEffect(() => {
    let active = true;
    setScreen({ kind: "checking" });
    setOverlay(false);
    void readStatus(userId, fn).then(next => {
      if (!active) return;
      setStatus(next);
      const step: GateStep = gateStep(next);
      if (step === "clear") { setScreen({ kind: "clear" }); ready.current(); }
      else if (step === "challenge") setScreen({ kind: "challenge" });
      else setScreen({ kind: "intro", reset: step === "reset-enroll" });
    });
    return () => { active = false; };
  }, [userId, fn]);

  useEffect(() => {
    const listener = (event: Event) => {
      const code = (event as CustomEvent<{ code?: unknown }>).detail?.code;
      if (code !== "mfa_required" && code !== "mfa_enrollment_required") return;
      setScreen(current => current.kind === "clear" || current.kind === "checking" ? { kind: "interrupted", code } : current);
      setOverlay(true);
    };
    window.addEventListener(STAFF_MFA_EVENT, listener);
    return () => window.removeEventListener(STAFF_MFA_EVENT, listener);
  }, []);

  const passed = () => { setScreen({ kind: "clear" }); setOverlay(false); ready.current(); };
  if (screen.kind === "clear") return null;
  if (screen.kind === "checking") return <section className="smfa-card smfa-checking" aria-busy="true"><p role="status">Đang kiểm tra xác minh 2 bước…</p></section>;

  const required = status?.required ?? true;
  const role = status?.role ?? null;
  let body;
  if (screen.kind === "interrupted") {
    const next = stepForCode(screen.code);
    body = <section className="smfa-card" aria-labelledby="smfa-b6">
      <h2 id="smfa-b6">Phiên này chưa xác minh bước 2</h2>
      <p>Để tiếp tục, hãy nhập mã từ ứng dụng xác thực. Nội dung bạn đang soạn và chưa lưu vẫn được giữ trên máy này.</p>
      <div className="smfa-actions"><button type="button" className="smfa-primary" onClick={() => setScreen(next === "challenge" ? { kind: "challenge" } : { kind: "intro", reset: false })}>{next === "challenge" ? "Nhập mã" : "Thiết lập"}</button>
        <button type="button" className="smfa-quiet" onClick={onSignOut}>Đăng xuất</button></div>
    </section>;
  } else if (screen.kind === "challenge") {
    body = <Challenge userId={userId} email={email} onVerified={passed} onLost={() => setScreen({ kind: "lost" })} onSignOut={onSignOut} />;
  } else if (screen.kind === "lost") {
    body = <Lost role={role} userId={userId} onBack={() => setScreen({ kind: "challenge" })} />;
  } else {
    body = <Enroll userId={userId} required={required} afterReset={screen.kind === "intro" && screen.reset} startAt="intro" onFinished={passed} onSignOut={onSignOut}
      onCancel={required ? undefined : passed} />;
  }
  return overlay
    ? <div className="smfa-overlay"><div className="smfa-dialog" role="dialog" aria-modal="true" aria-label="Xác minh 2 bước">{body}</div></div>
    : <div className="smfa-page">{body}</div>;
}

type Factor = { id: string; friendly_name?: string; created_at: string; status: string };

/** C6: the account's authenticators. Add one (A2-A4 inline); remove one with an aal2 session; never the last one while required. */
export function StaffMfaDevices({ userId, fn }: { userId: string; fn: ControlPlane }) {
  const [factors, setFactors] = useState<Factor[] | null>(null);
  const [status, setStatus] = useState<StaffMfaStatus | null>(null);
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [next, client] = await Promise.all([readStatus(userId, fn), sharedAuth(userId)]);
        const listed = await client.auth.mfa.listFactors();
        if (!active) return;
        setStatus(next);
        setFactors(listed.error ? [] : (listed.data?.totp ?? []) as Factor[]);
        if (listed.error) setMessage("Chưa đọc được danh sách thiết bị. Hãy tải lại.");
      } catch { if (active) { setFactors([]); setMessage("Chưa đọc được danh sách thiết bị. Hãy tải lại."); } }
    })();
    return () => { active = false; };
  }, [userId, fn, reload]);

  const remove = async (factor: Factor) => {
    if (busy) return;
    setBusy(factor.id); setMessage("");
    try {
      const client = await sharedAuth(userId);
      const level = await client.auth.mfa.getAuthenticatorAssuranceLevel();
      if (level.data?.currentLevel !== "aal2") { announceStaffMfa("mfa_required"); return; }
      const { error } = await client.auth.mfa.unenroll({ factorId: factor.id });
      if (error) throw error;
      setMessage(`Đã gỡ ${factor.friendly_name ?? "thiết bị"}.`);
      setReload(v => v + 1);
    } catch { setMessage("Chưa gỡ được thiết bị. Hãy nhập mã xác minh rồi thử lại."); }
    finally { setBusy(""); }
  };

  const lastLocked = (status?.required ?? false) && (factors?.length ?? 0) <= 1;
  return <section className="owner-panel smfa-devices" aria-labelledby="smfa-devices">
    <h2 id="smfa-devices">Xác minh 2 bước</h2>
    {factors === null ? <p role="status">Đang đọc thiết bị…</p> : factors.length === 0
      ? <p>Chưa có thiết bị xác thực nào.</p>
      : <ul className="smfa-device-list">{factors.map(factor => <li key={factor.id}>
        <span><strong>{factor.friendly_name ?? "Ứng dụng xác thực"}</strong><small>Thêm ngày {factorDay(factor.created_at)}</small></span>
        <button type="button" disabled={!!busy || lastLocked} onClick={() => { void remove(factor); }}>{busy === factor.id ? "Đang gỡ…" : "Gỡ"}</button>
      </li>)}</ul>}
    {message && <p className="smfa-note" role="status">{message}</p>}
    {adding
      ? <Enroll userId={userId} required={false} afterReset={false} startAt="scan" onFinished={() => { setAdding(false); setReload(v => v + 1); }} onCancel={() => setAdding(false)} />
      : <div className="smfa-actions"><button type="button" className="smfa-primary" onClick={() => { setMessage(""); setAdding(true); }}>Thêm thiết bị</button></div>}
    <p className="smfa-note">Khi xác minh đang bắt buộc, bạn không thể gỡ thiết bị cuối cùng. Nên giữ ít nhất hai thiết bị.</p>
  </section>;
}

async function ownerCall(userId: string, body: Record<string, unknown>): Promise<{ data: Record<string, unknown> | null; code: string }> {
  try {
    const client = await getAccountBoundSupabaseClient(userId);
    const { data, error } = await client.functions.invoke("owner-control-plane", { body });
    if (!error) return { data: data && typeof data === "object" ? data as Record<string, unknown> : null, code: "" };
    let code = "";
    const response = (error as { context?: unknown }).context;
    if (response instanceof Response) { try { const parsed = await response.clone().json(); code = typeof parsed?.error === "string" ? parsed.error : ""; } catch { /* unknown */ } }
    announceStaffMfa(code);
    return { data: null, code: code || "unavailable" };
  } catch { return { data: null, code: "network" }; }
}

/** C3 / C5: the Owner resets another staff member's authenticators, after a typed confirmation and a reason; the result is logged. */
export function StaffMfaResetDialog({ userId, targetId, targetName, who = "teacher", onClose, onDone }: {
  userId: string; targetId: string; targetName: string; who?: "teacher" | "owner"; onClose: () => void; onDone?: () => void;
}) {
  const [reason, setReason] = useState<ResetReason | "">("");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  if (targetId.toLowerCase() === userId.toLowerCase()) return <div className="smfa-inline" role="dialog" aria-labelledby="smfa-self">
    <h3 id="smfa-self">Đặt lại xác minh</h3>
    <p>{resetErrorMessage("staff_mfa_self_reset")}</p>
    <div className="smfa-actions"><button type="button" className="smfa-primary" onClick={onClose}>Đã hiểu</button></div>
  </div>;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!reason || !resetConfirmed(typed) || busy) return;
    setBusy(true); setResult(null);
    const answer = await ownerCall(userId, { action: "staff_mfa_reset", target_id: targetId, reason });
    setBusy(false);
    const reset = answer.data?.reset as { finished_at?: unknown; late_factors_removed?: unknown } | undefined;
    if (reset) {
      const late = typeof reset.late_factors_removed === "number" ? reset.late_factors_removed : 0;
      setResult({ ok: true, text: resetDoneMessage(reset.finished_at, late) }); setTyped(""); onDone?.();
    }
    else setResult({ ok: false, text: resetErrorMessage(answer.code) });
  };
  return <form className="smfa-inline" role="dialog" aria-labelledby="smfa-reset" onSubmit={event => { void submit(event); }}>
    <h3 id="smfa-reset">Đặt lại xác minh 2 bước cho {targetName}?</h3>
    <p>{resetConsequence(who)} Chỉ làm khi bạn đã xác nhận đúng người ngoài ứng dụng. Việc này được ghi vào nhật ký.</p>
    <fieldset className="smfa-reasons"><legend>Lý do</legend>
      {resetReasons.map(r => <label key={r.id}><input type="radio" name={`smfa-reason-${targetId}`} value={r.id} checked={reason === r.id} onChange={() => setReason(r.id)} /> {r.label}</label>)}
    </fieldset>
    {reason === "suspected_compromise" && <p className="smfa-warning"><span aria-hidden="true">!</span> {COMPROMISE_RESET_NOTE}</p>}
    <label className="smfa-field">Gõ {RESET_CONFIRM_WORD} để xác nhận
      <input type="text" autoComplete="off" spellCheck={false} value={typed} onChange={event => setTyped(event.target.value)} /></label>
    {result && <p className={result.ok ? "smfa-success" : "smfa-alert"} role={result.ok ? "status" : "alert"}><span aria-hidden="true">{result.ok ? "✓" : "!"}</span> {result.text}</p>}
    <div className="smfa-actions">
      <button className="smfa-danger" disabled={busy || !reason || !resetConfirmed(typed) || result?.ok === true}>{busy ? "Đang đặt lại…" : "Đặt lại"}</button>
      <button type="button" className="smfa-quiet" onClick={onClose}>{result?.ok ? "Đóng" : "Hủy"}</button>
    </div>
  </form>;
}

/** The Owner's recent resets, names from the roster (an id the roster does not know reads "một tài khoản nhân sự"). */
export function StaffMfaResetLog({ userId, names, refresh }: { userId: string; names: Record<string, string>; refresh: number }) {
  const [items, setItems] = useState<ResetLogItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void ownerCall(userId, { action: "staff_mfa_reset_log" }).then(answer => {
      if (!active) return;
      const list = readResetLog(answer.data);
      setItems(list ?? []);
      setFailed(list === null);
    });
    return () => { active = false; };
  }, [userId, refresh]);
  if (items === null) return null;
  if (failed) return null; // a server without the B10 migration: no log, no noise
  return <div className="smfa-log"><h3>Nhật ký xác minh (gần nhất)</h3>
    {items.length === 0 ? <p className="smfa-note">Chưa có lần đặt lại nào.</p>
      : <ul>{items.map(item => <li key={item.id}>{resetLogLine(item, id => (id && names[id]) || "một tài khoản nhân sự")}</li>)}</ul>}</div>;
}

/** Owner top bar "Xác minh 2 bước": own devices (C6), reset another Owner by account id (backup Owner path), recent log. */
export function OwnerStaffMfaPanel({ userId, onClose }: { userId: string; onClose: () => void }) {
  const [target, setTarget] = useState("");
  const [open, setOpen] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const valid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(target.trim());
  return <div className="smfa-owner">
    <StaffMfaDevices userId={userId} fn="owner-control-plane" />
    <section className="owner-panel" aria-labelledby="smfa-other-owner">
      <h2 id="smfa-other-owner">Đặt lại cho Owner còn lại</h2>
      <p className="smfa-note">Dành cho Owner dự phòng khi Owner kia mất thiết bị. Người đó gửi bạn mã tài khoản hiện ở màn "Mất thiết bị xác thực?". Giáo viên thì đặt lại ở tab Giảng viên.</p>
      <label className="smfa-field">Mã tài khoản của Owner cần đặt lại
        <input type="text" autoComplete="off" spellCheck={false} value={target} onChange={event => { setTarget(event.target.value); setOpen(false); }} /></label>
      {open && valid ? <StaffMfaResetDialog userId={userId} targetId={target.trim()} targetName="Owner này" who="owner" onClose={() => setOpen(false)} onDone={() => setRefresh(v => v + 1)} />
        : <div className="smfa-actions"><button type="button" disabled={!valid} onClick={() => setOpen(true)}>Đặt lại xác minh</button></div>}
      <StaffMfaResetLog userId={userId} names={{}} refresh={refresh} />
    </section>
    <div className="smfa-actions"><button type="button" className="smfa-quiet" onClick={onClose}>Đóng</button></div>
  </div>;
}
