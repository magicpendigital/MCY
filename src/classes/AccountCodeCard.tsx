import { useState } from "react";
import { useDemo } from "../app/state";
import { msg } from "../i18n";
import { copyText } from "../share/shareActions";
import "./account-code.css";

// The Owner enrols a learner into an online class by this code (the account id). It is not a password and opens nothing by itself.
// Owner-chosen placement 2/1/2027 ("Phương án B"): on Cá nhân, in the classes group, while online classes are switched on.
export function AccountCodeCard({ code }: { code: string }) {
  const { state } = useDemo();
  const [outcome, setOutcome] = useState<"idle" | "copied" | "failed">("idle");
  const copy = () => { void copyText(code).then(done => setOutcome(done ? "copied" : "failed")); };
  return <div className="mcy-account-code" data-testid="account-code-card">
    <strong>{msg(state.locale, "lc.code.title")}</strong>
    <p>{msg(state.locale, "lc.code.hint")}</p>
    {/* Selectable by a long press when the browser refuses to copy. */}
    <code data-scroll-drag="ignore">{code}</code>
    <button type="button" className="mcy-action secondary" aria-live="polite" onClick={copy}>{msg(state.locale, outcome === "copied" ? "lc.code.copied" : "lc.code.copy")}</button>
    {outcome === "failed" && <p className="mcy-account-code-failed" role="alert">{msg(state.locale, "lc.code.failed")}</p>}
  </div>;
}
