import type { ComponentProps, ReactElement, ReactNode } from "react";

import styles from "./RoundButton.module.css";

export type { HudIconName } from "../../icons";
export { HudIcon } from "../../icons";

export interface RoundButtonProps
  extends Omit<ComponentProps<"button">, "children"> {
  /**
   * `m` (46) en la columna de menú, `s` (40) en el grupo de sistema y `xs` (44) arriba a la derecha
   * del móvil (sprint 55). En la tableta `m` pasa a 52 y `s` a 48 (CSS por `data-device`).
   */
  size?: "m" | "s" | "xs";
  /** Tecla en la esquina inferior izquierda; sin ella no se pinta. */
  keyLabel?: string;
  /** Contador rojo en la esquina superior derecha; `null` o ausente = nada. */
  count?: number | string | null;
  /** Icono (`HudIcon`). */
  children: ReactNode;
}

/**
 * Botón redondo con icono de trazo, tecla opcional abajo a la izquierda y contador opcional
 * arriba a la derecha. Admite las props de un `<button>` (el globo de ayuda le pasa su ref y sus
 * manejadores).
 */
export function RoundButton({
  size = "m",
  keyLabel,
  count = null,
  children,
  className,
  ...rest
}: RoundButtonProps): ReactElement {
  return (
    <button
      type="button"
      {...rest}
      className={[styles.button, className].filter(Boolean).join(" ")}
      data-size={size}
    >
      {children}
      {keyLabel !== undefined && (
        <span className={styles.key} aria-hidden="true">
          {keyLabel}
        </span>
      )}
      {count !== null && (
        <span className={styles.count} data-part="count">
          {count}
        </span>
      )}
    </button>
  );
}
