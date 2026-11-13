import type { ComponentProps, ReactElement, ReactNode } from "react";

import styles from "./RoundButton.module.css";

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
  // Sprint 55 (maqueta v17, menú del móvil).
  menu: ["M4 7h16M4 12h16M4 17h16"],
  potion: ["M9 3h6v4l3 3v10H6V10l3-3z"],
  friends: [
    "M6 8a3 3 0 1 0 6 0a3 3 0 1 0-6 0",
    "M14.5 9a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0",
    "M3 20a6 6 0 0 1 12 0M14 20a4 4 0 0 1 7 0",
  ],
  shield: ["M5 3h14v8c0 5-4 8-7 10-3-2-7-5-7-10z"],
  mount: ["M4 18c2-6 6-9 11-9l3-4 1 5c1 2 1 5-1 8", "M8 18v3M16 18v3"],
  hero: ["M12 3l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6L3 10l6-1z"],
  trophy: [
    "M8 4h8v5a4 4 0 0 1-8 0z",
    "M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8",
  ],
  book: ["M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z", "M4 19a2 2 0 0 1 2-2h13"],
  swap: ["M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"],
  arena: ["M5 19L19 5M15 5h4v4M9 5H5v4M19 15v4h-4M5 15v4h4"],
  shop: ["M4 9l2-5h12l2 5M4 9h16v11H4zM9 20v-6h6v6"],
  heart: [
    "M12 20C5 15 3 11 3 8a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1c0 3-2 7-9 12z",
  ],
  console: ["M4 5h16v14H4z", "M7 10l3 2-3 2M12 15h5"],
  gear: [
    "M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0",
    "M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1",
  ],
  fullscreen: ["M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"],
  close: ["M6 6l12 12M18 6L6 18"],
  flag: ["M5 21V4h11l-2 4 2 4H5"],
  tactic: ["M4 18l8-4 8 4M4 12l8-4 8 4M4 6l8-4 8 4"],
  grid: ["M12 3l9 9-9 9-9-9z", "M7.5 7.5l9 9M16.5 7.5l-9 9"],
  info: ["M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0", "M12 11v6M12 7.5v.5"],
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
