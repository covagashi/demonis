import { type ReactElement, type ReactNode, useId, useState } from "react";

import styles from "./Switch.module.css";

export interface SwitchProps {
  label: ReactNode;
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  name?: string;
  className?: string;
}

/** Interruptor estilo iOS (`role="switch"`, sprint 65 T1). */
export function Switch({
  label,
  checked,
  defaultChecked = false,
  onCheckedChange,
  disabled = false,
  name,
  className,
}: SwitchProps): ReactElement {
  const id = useId();
  const [uncontrolled, setUncontrolled] = useState(defaultChecked);
  const isChecked = checked ?? uncontrolled;

  const toggle = (): void => {
    if (disabled) return;
    const next = !isChecked;
    if (checked === undefined) setUncontrolled(next);
    onCheckedChange?.(next);
  };

  return (
    <label
      htmlFor={id}
      className={[styles.root, className].filter(Boolean).join(" ")}
      data-disabled={disabled || undefined}
    >
      <span className={styles.label}>{label}</span>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={isChecked}
        disabled={disabled}
        name={name}
        className={styles.track}
        onClick={toggle}
      >
        <span className={styles.knob} aria-hidden="true" />
      </button>
    </label>
  );
}
