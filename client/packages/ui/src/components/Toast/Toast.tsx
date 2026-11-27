import { type ReactElement, type ReactNode, useEffect } from "react";

import { HudIcon, type HudIconName } from "../../icons";
import styles from "./Toast.module.css";

export type ToastTone = "info" | "ok" | "danger";

export interface ToastProps {
  open: boolean;
  message: ReactNode;
  tone?: ToastTone;
  icon?: HudIconName;
  actionLabel?: string;
  onAction?: () => void;
  /** Tiempo hasta cerrarse solo en ms; `0` o `null` desactiva el autocierre. Por defecto 6000. */
  durationMs?: number | null;
  onClose?: () => void;
  className?: string;
}

const DEFAULT_ICON: Record<ToastTone, HudIconName> = {
  info: "info",
  ok: "check",
  danger: "alert",
};

/** Aviso flotante estilo Cupertino bajo el raíl superior (sprint 65 T8). */
export function Toast({
  open,
  message,
  tone = "info",
  icon,
  actionLabel,
  onAction,
  durationMs = 6000,
  onClose,
  className,
}: ToastProps): ReactElement | null {
  useEffect(() => {
    if (
      !open ||
      onClose === undefined ||
      durationMs === null ||
      durationMs <= 0
    )
      return;
    const timer = setTimeout(onClose, durationMs);
    return () => clearTimeout(timer);
  }, [open, durationMs, onClose]);

  if (!open) return null;

  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      data-tone={tone}
      className={[styles.toast, className].filter(Boolean).join(" ")}
    >
      <HudIcon name={icon ?? DEFAULT_ICON[tone]} className={styles.icon} />
      <span className={styles.text}>{message}</span>
      {actionLabel !== undefined && onAction !== undefined && (
        <button type="button" className={styles.action} onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}
