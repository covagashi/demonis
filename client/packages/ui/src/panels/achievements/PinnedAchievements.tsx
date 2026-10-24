/**
 * Logros seguidos (sprint 27, T6): panel flotante de 260 de ancho sobre el mundo, arriba a la
 * derecha bajo `MapInfo`, con un bloque por seguido (nombre y líneas `label: v / n` de `ZHA|P`).
 * Se oculta en combate y cuando no hay nada que enseñar. Los seguidos (hasta 3) los guarda el
 * host con `pinnedStore`; esta pieza solo pinta.
 */

import type { AchievementPinned } from "@dc/game-core";
import type { ReactElement } from "react";

import { t } from "../../i18n";
import styles from "./PinnedAchievements.module.css";

export interface PinnedAchievementsProps {
  /** `state.demonis.achievements.pinned`; `null` hasta la primera respuesta. */
  pinned: AchievementPinned | null;
  /** Ids seguidos ahora; los bloques de `pinned` que ya no estén aquí se ocultan. */
  ids: readonly number[];
  /** En combate el panel no se pinta. */
  fighting?: boolean;
  /** El usuario lo ocultó con el botón «Seguidos» de la ventana. */
  visible?: boolean;
  /** «x» de un bloque: deja de seguir ese logro. */
  onUnpin?: (id: number) => void;
}

export function PinnedAchievements({
  pinned,
  ids,
  fighting = false,
  visible = true,
  onUnpin,
}: PinnedAchievementsProps): ReactElement | null {
  if (fighting || !visible || pinned === null) return null;
  const entries = pinned.entries.filter((e) => ids.includes(e.id));
  if (entries.length === 0) return null;
  return (
    <aside
      className={styles.panel}
      aria-label={t("panels.achievements.pinnedPanel.title")}
      data-testid="ach-pinned"
    >
      {entries.map((entry) => (
        <section
          key={entry.id}
          className={styles.block}
          data-state={entry.state}
          data-testid="ach-pinned-entry"
        >
          <header className={styles.head}>
            <b>{entry.name}</b>
            {onUnpin !== undefined && (
              <button
                type="button"
                className={styles.unpin}
                aria-label={t("panels.achievements.pinnedPanel.unpin", {
                  name: entry.name,
                })}
                onClick={() => onUnpin(entry.id)}
              >
                {"×"}
              </button>
            )}
          </header>
          <ul className={styles.lines}>
            {entry.lines.map((line) => (
              <li key={`${line.label}|${line.value}|${line.count}`}>
                {line.count > 0 ? (
                  <>
                    <span>{line.label}:</span>
                    <b>
                      {line.value} / {line.count}
                    </b>
                  </>
                ) : (
                  <span>{line.label}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </aside>
  );
}
