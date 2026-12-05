import { useEffect, useRef, type ReactNode } from "react";

// A modal for the Owner AI screen (AI5): focus starts on the safe button, Tab stays inside, Escape is the safe choice,
// and focus returns to the control that opened it. No <dialog>.showModal (iOS 15.0-15.3 lack it) and no `inert`.
// Keys are handled on the document while the dialog is open, so Tab and Escape still work after a click on dialog text
// (focus on the body) or after a stage swap. A dialog with several stages gives each stage its own `key` so this
// component mounts again and the first focus lands on the new stage's safe button.

const FOCUSABLE = "button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex=\"0\"]";

/** The control outside any dialog that had focus when the first stage opened; kept across stage swaps, cleared once no
 * dialog is open any more (a stage swap unmounts and mounts in the same commit, before the clearing timeout runs). */
let stageOpener: HTMLElement | null = null;
let openCount = 0;

export function AiDialog({ titleId, title, onCancel, children, tone, wide, lock }: {
  titleId: string;
  title: string;
  onCancel: () => void;
  children: ReactNode;
  tone?: "amber";
  wide?: boolean;
  /** While a request is in flight: Escape does nothing (the dialog's own buttons are disabled by its caller). */
  lock?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const cancel = useRef(onCancel);
  cancel.current = onCancel;
  const locked = useRef(Boolean(lock));
  locked.current = Boolean(lock);

  useEffect(() => {
    openCount += 1;
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (active && active !== document.body && !active.closest("[role=\"dialog\"]")) stageOpener = active;
    const opener = stageOpener;
    const node = box.current;
    const safe = node?.querySelector<HTMLElement>("[data-safe]:not([disabled])") ?? node?.querySelector<HTMLElement>(FOCUSABLE) ?? node;
    safe?.focus();

    const onKey = (event: KeyboardEvent) => {
      const root = box.current;
      if (!root) return;
      if (event.key === "Escape") {
        event.preventDefault();
        if (!locked.current) cancel.current();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = Array.prototype.slice.call(root.querySelectorAll<HTMLElement>(FOCUSABLE)) as HTMLElement[];
      if (!focusable.length) { event.preventDefault(); root.focus(); return; }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const current = document.activeElement;
      const inside = current instanceof Node && root.contains(current) && current !== root;
      if (!inside) { event.preventDefault(); (event.shiftKey ? last : first).focus(); return; }
      if (event.shiftKey && current === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && current === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      openCount -= 1;
      // Give focus back; a following stage (mounted right after) captures the same opener and keeps it for its close.
      if (opener && document.contains(opener)) opener.focus();
      window.setTimeout(() => { if (openCount === 0) stageOpener = null; }, 0);
    };
  }, []);

  return <div className="ai-dialog-backdrop">
    <div ref={box} tabIndex={-1} className={`ai-dialog${tone === "amber" ? " is-amber" : ""}${wide ? " is-wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <h3 id={titleId}>{title}</h3>
      {children}
    </div>
  </div>;
}
