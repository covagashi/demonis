import type { ComponentProps, ReactElement, ReactNode } from "react";

import styles from "./RoundButton.module.css";

export interface RoundButtonProps
  extends Omit<ComponentProps<"button">, "children"> {
  /** `m` (46) en la columna de menú, `s` (40) en el grupo de sistema. */
  size?: "m" | "s";
  /** Tecla en la esquina inferior izquierda; sin ella no se pinta. */
  keyLabel?: string;
  /** Contador rojo en la esquina superior derecha; `null` o ausente = nada. */
  count?: number | string | null;
  /** Icono (`HudIcon`). */
  children: ReactNode;
}

/** Cuerpo de los iconos de trazo de los botones naranjas (maqueta v16b `.ob svg`). */
const ICON_PATHS = {
  plus: ["M12 5v14M5 12h14"],
  bag: ["M6 8h12l-1 12H7z", "M9 8a3 3 0 0 1 6 0"],
  star: ["M12 3l2.2 5.6L20 9l-4.5 3.8L17 19l-5-3.2L7 19l1.5-6.2L4 9l5.8-.4z"],
  person: ["M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0", "M4 21a8 8 0 0 1 16 0"],
  map: ["M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z", "M9 4v14M15 6v14"],
  bookmark: ["M7 3h10v18l-5-3-5 3z", "M10 8h4"],
  chat: ["M4 5h16v11H9l-5 4z"],
  wrench: [
    "M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8 6.2 21l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.5 2.5-2.8-.7-.7-2.8z",
  ],
  sound: ["M4 9h4l5-4v14l-5-4H4z", "M16.5 8.5a5 5 0 0 1 0 7"],
  soundOff: ["M4 9h4l5-4v14l-5-4H4z", "M17 9l5 6M22 9l-5 6"],
  power: ["M12 3v8", "M6.3 7a8 8 0 1 0 11.4 0"],
} as const;

export type HudIconName = keyof typeof ICON_PATHS;

/** Icono de trazo blanco de 24 de lado; el color lo da el botón (`currentcolor`). */
export function HudIcon({ name }: { name: HudIconName }): ReactElement {
  return (
    <svg
      className={styles.icon}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      {ICON_PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/**
 * Botón redondo naranja con borde blanco (sprint 54, maqueta v16b `.ob`): icono de trazo, tecla
 * opcional abajo a la izquierda y contador opcional arriba a la derecha. Admite las props de un
 * `<button>` (el globo de ayuda le pasa su ref y sus manejadores).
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
