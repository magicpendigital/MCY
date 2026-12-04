import { useEffect, useRef, type ReactNode } from "react";

// A modal for the Owner AI screen (AI5): focus starts on the safe button, Tab stays inside, Escape is the safe choice,
// and focus returns to the control that opened it. No <dialog>.showModal (iOS 15.0-15.3 lack it) and no `inert`.
export function AiDialog({ titleId, title, onCancel, children, tone, wide }: {
  titleId: string;
  title: string;
  onCancel: () => void;
  children: ReactNode;
  tone?: "amber";
  wide?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const cancel = useRef(onCancel);
  cancel.current = onCancel;

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const node = box.current;
    const safe = node?.querySelector<HTMLElement>("[data-safe]") ?? node?.querySelector<HTMLElement>("button");
    safe?.focus();
    return () => { if (opener && document.contains(opener)) opener.focus(); };
  }, []);

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") { event.stopPropagation(); cancel.current(); return; }
    if (event.key !== "Tab" || !box.current) return;
    const focusable = Array.prototype.slice.call(box.current.querySelectorAll<HTMLElement>(
      "button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]",
    )) as HTMLElement[];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };

  return <div className="ai-dialog-backdrop">
    <div ref={box} className={`ai-dialog${tone === "amber" ? " is-amber" : ""}${wide ? " is-wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={onKeyDown}>
      <h3 id={titleId}>{title}</h3>
      {children}
    </div>
  </div>;
}
