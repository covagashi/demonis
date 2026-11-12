import type { ReactElement, ReactNode } from "react";

import styles from "./FightActions.module.css";

/** Iconos de los botones cuadrados de la pelea (maqueta v16b, `ICON`). */
export type FightIconName =
  | "tactic"
  | "grid"
  | "info"
  | "lock"
  | "party"
  | "help"
  | "eye"
  | "flag"
  | "more"
  | "pass"
  | "check";

const PATHS: Record<FightIconName, ReactElement> = {
  tactic: <path d="M4 18l8-4 8 4M4 12l8-4 8 4M4 6l8-4 8 4" />,
  grid: (
    <>
      <path d="M12 3l9 9-9 9-9-9z" />
      <path d="M7.5 7.5l9 9M16.5 7.5l-9 9" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.5v.5" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  party: (
    <>
      <circle cx="9" cy="8" r="3" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M3 20a6 6 0 0 1 12 0M14 20a4 4 0 0 1 7 0" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17v.5" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  flag: <path d="M6 21V4M6 5h11l-2.5 4L17 13H6" />,
  more: (
    <>
      <circle cx="5.5" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="18.5" cy="12" r="1" />
    </>
  ),
  pass: (
    <>
      <path d="M5 17a8 8 0 0 1 13-8" />
      <path d="M18 4v5h-5" />
    </>
  ),
  check: <path d="M5 12l5 5 9-10" />,
};

/** Icono de trazo blanco de la maqueta v16b (24 × 24); `className` sustituye al estilo de 20 de los botones. */
export function FightIcon({
  name,
  className,
}: {
  name: FightIconName;
  className?: string | undefined;
}): ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className ?? styles.icon}
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}

export interface FightSquareButtonProps {
  icon: FightIconName;
  /** Nombre accesible y etiqueta que sale al pasar el ratón. */
  label: string;
  /** Segunda línea de la etiqueta (la ayuda del Flash, como «Enseñar una celda»). */
  detail?: string;
  /** Interruptor encendido (`--c-accent`) con `aria-pressed`; ausente = botón normal. */
  pressed?: boolean;
  /** No disponible: `aria-disabled`, sin efecto al pulsar. */
  disabled?: boolean;
  /** Abre un desplegable (`aria-expanded`). */
  expanded?: boolean;
  onClick: () => void;
  /** Atributos `data-*` para los tests (`data-fight-option`, `data-fight`...). */
  data?: Readonly<Record<`data-${string}`, string>>;
}

/**
 * Botón cuadrado de 36 de la pelea (sprint 54, maqueta v16b `.sq`): madera translúcida, icono
 * blanco, naranja si está encendido y el nombre en una etiqueta clara al pasar el ratón.
 */
export function FightSquareButton({
  icon,
  label,
  detail,
  pressed,
  disabled = false,
  expanded,
  onClick,
  data,
}: FightSquareButtonProps): ReactElement {
  return (
    <button
      type="button"
      className={styles.square}
      aria-label={label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (!disabled) onClick();
      }}
      {...data}
    >
      <FightIcon name={icon} />
      <span className={styles.label} aria-hidden="true">
        {label}
        {detail !== undefined && (
          <small className={styles.detail}>{detail}</small>
        )}
      </span>
    </button>
  );
}

/**
 * Fila de acciones de la pelea abajo a la izquierda, sobre la barra de hechizos (sprint 54, maqueta
 * v16b `.fx`, `left 12, bottom 86`): «Abandonar» y los botones cuadrados.
 */
export function FightActionRow({
  children,
}: {
  children: ReactNode;
}): ReactElement {
  return (
    <div className={styles.row} data-fight="actions">
      {children}
    </div>
  );
}
