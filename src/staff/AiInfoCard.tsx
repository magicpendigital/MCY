import { useEffect, useRef, useState, type ReactNode } from "react";
import "./owner-ai-catalog.css";

let nextId = 0;

/**
 * The boards' "i" button and its card (aria-haspopup dialog, "Đóng"). Not modal: Escape or "Đóng" closes it and focus returns to
 * the button; a tap or click outside the card closes it without moving focus. The button looks 28 px but its touch target is 44 px.
 */
export function InfoCard({ label, title, children, align }: { label: string; title: string; children: ReactNode; align?: "right" }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const id = useRef(`aic-info-${++nextId}`).current;
  useEffect(() => {
    if (!open) return;
    close.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); setOpen(false); button.current?.focus(); } };
    const onPointer = (event: Event) => { if (root.current && event.target instanceof Node && !root.current.contains(event.target)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("touchstart", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("touchstart", onPointer);
    };
  }, [open]);
  return <span ref={root} className="aic-info">
    <button ref={button} type="button" className="aic-ib" aria-label={label} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(v => !v)}><i aria-hidden="true">i</i></button>
    {open && <div id={id} className={`aic-icard${align === "right" ? " is-right" : ""}`} role="dialog" aria-label={title}>
      <div className="aic-ihead"><h3>{title}</h3><button ref={close} type="button" className="aic-x" onClick={() => { setOpen(false); button.current?.focus(); }}>Đóng</button></div>
      {children}
    </div>}
  </span>;
}
