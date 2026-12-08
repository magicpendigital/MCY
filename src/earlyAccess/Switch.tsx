import { useId } from "react";

/** A labelled on/off row (boards E0b, E0c): role switch, the whole row is the 44px+ touch target. */
export function SwitchRow({ title, detail, checked, disabled = false, onChange, testId }: {
  title: string; detail: string; checked: boolean; disabled?: boolean; onChange: (next: boolean) => void; testId?: string;
}) {
  const id = useId();
  return <button type="button" role="switch" aria-checked={checked} aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`}
    className={checked ? "mcy-ea-switch on" : "mcy-ea-switch"} disabled={disabled} data-testid={testId}
    onClick={() => onChange(!checked)}>
    <span className="mcy-ea-switch-text"><strong id={`${id}-t`}>{title}</strong><small id={`${id}-d`}>{detail}</small></span>
    <span className="mcy-ea-switch-track" aria-hidden="true"><i /></span>
  </button>;
}
