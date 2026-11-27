import type {
  ButtonHTMLAttributes,
  MouseEvent,
  ReactElement,
  ReactNode,
  Ref,
} from "react";

import { t } from "../../i18n";
import styles from "./Button.module.css";

export type ButtonVariant =
  | "filled"
  | "tinted"
  | "plain"
  | "primary"
  | "confirm"
  | "secondary"
  | "ghost"
  | "danger";
export type ButtonSize = "s" | "m" | "l";

export interface ButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "disabled"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Icono a la izquierda del texto. */
  icon?: ReactNode;
  /** Muestra un indicador y bloquea los clics. */
  loading?: boolean;
  /** Opacidad 0,5 y `aria-disabled`; el botón sigue en el orden de foco. */
  disabled?: boolean;
  /** Ocupa todo el ancho del contenedor. */
  block?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

/** Botón del sistema de diseño (sprint 15, T2). */
export function Button({
  variant = "secondary",
  size = "m",
  icon,
  loading = false,
  disabled = false,
  block = false,
  type = "button",
  className,
  children,
  onClick,
  ref,
  ...rest
}: ButtonProps): ReactElement {
  const inert = disabled || loading;
  const handleClick = (event: MouseEvent<HTMLButtonElement>): void => {
    if (inert) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };
  const classes = [
    styles.button,
    styles[variant],
    styles[size],
    block ? styles.block : undefined,
    loading ? styles.loading : undefined,
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <button
      {...rest}
      ref={ref}
      type={type}
      className={classes}
      aria-disabled={inert || undefined}
      aria-busy={loading || undefined}
      data-variant={variant}
      onClick={handleClick}
    >
      {loading ? (
        <span
          className={styles.spinner}
          role="status"
          aria-label={t("ui.button.loading")}
        />
      ) : (
        icon !== undefined && (
          <span className={styles.icon} aria-hidden="true">
            {icon}
          </span>
        )
      )}
      {children !== undefined && (
        <span className={styles.label}>{children}</span>
      )}
    </button>
  );
}
