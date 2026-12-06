import { useEffect, useRef, useState, type ReactNode } from "react";
import "./owner-ai-catalog.css";

let nextId = 0;

/** The boards' "i" button and its card (aria-haspopup dialog, "Đóng"). Not modal: Escape or "Đóng" closes it and focus returns. */
export function InfoCard({ label, title, children, align }: { label: string; title: string; children: ReactNode; align?: "right" }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const id = useRef(`aic-info-${++nextId}`).current;
  useEffect(() => {
    if (!open) return;
    close.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); setOpen(false); button.current?.focus(); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  return <span className="aic-info">
    <button ref={button} type="button" className="aic-ib" aria-label={label} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(v => !v)}><i aria-hidden="true">i</i></button>
    {open && <div id={id} className={`aic-icard${align === "right" ? " is-right" : ""}`} role="dialog" aria-label={title}>
      <h3><span>{title}</span><button ref={close} type="button" className="aic-x" onClick={() => { setOpen(false); button.current?.focus(); }}>Đóng</button></h3>
      {children}
    </div>}
  </span>;
}
