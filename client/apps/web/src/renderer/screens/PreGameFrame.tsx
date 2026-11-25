import { t, useActiveSession } from "@dc/ui";
import type { ReactElement, ReactNode } from "react";

import { useShell } from "../shell/ShellContext";
import styles from "./PreGameFrame.module.css";

export interface PreGameFrameProps {
  /** Texto de la pestaña de título («Conexión», «Elige servidor»…). */
  title: string;
  children: ReactNode;
  /** Botón de cerrar redondo de la esquina (la creación vuelve a personajes). */
  onClose?: () => void;
  closeLabel?: string;
  /** Nombre del estado para las pruebas y las capturas. */
  state?: string;
  /** Enlaces junto a la versión, al pie (los de privacidad y donaciones del login). */
  footer?: ReactNode;
}

/** Anillos concéntricos sutiles del fondo atmosférico moderno (sprint 64). */
const RINGS = [18, 30, 42] as const;

/**
 * Marco común de las pantallas previas al juego (modernizado en el sprint 64): fondo atmosférico
 * oscuro, cristal esmerilado con cabecera flotante limpia y versión al pie.
 */
export function PreGameFrame({
  title,
  children,
  onClose,
  closeLabel,
  state,
  footer,
}: PreGameFrameProps): ReactElement {
  const { version } = useShell();
  // H56: el apodo de la cuenta (`Ad<apodo>`), como `Basics.dofusPseudo` del Flash.
  const nickname = useActiveSession((st) => st?.account?.nickname ?? null);
  return (
    <div className={styles.screen} data-state={state}>
      <svg className={styles.gear} viewBox="-50 -50 100 100" aria-hidden="true">
        <g>
          {RINGS.map((r) => (
            <circle key={r} r={r} />
          ))}
        </g>
      </svg>
      <section className={styles.window} aria-label={title}>
        <h1 className={styles.tab}>{title}</h1>
        {nickname !== null && nickname !== "" && (
          <p
            className={styles.nickname}
            data-has-close={onClose !== undefined || undefined}
            data-testid="account-nickname"
          >
            {t("shell.nickname", { nickname })}
          </p>
        )}
        {onClose !== undefined && (
          <button
            type="button"
            className={styles.close}
            aria-label={closeLabel}
            onClick={onClose}
          >
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <path d="M2.5 2.5 9.5 9.5M9.5 2.5 2.5 9.5" />
            </svg>
          </button>
        )}
        {children}
      </section>
      <p className={styles.version}>
        {t("shell.version", { version })}
        {footer}
      </p>
    </div>
  );
}
