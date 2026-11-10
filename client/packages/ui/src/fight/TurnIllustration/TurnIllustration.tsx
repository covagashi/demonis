import { type ReactElement, useState } from "react";

import { t } from "../../i18n";
import styles from "./TurnIllustration.module.css";

/** Lo que dura en pantalla (entra, se queda y se va; `UI_StringCourse` del Flash). */
export const TURN_ILLUSTRATION_MS = 2400;

export interface TurnIllustrationProps {
  name: string;
  level: number;
  /** Artwork grande (`artworks/big/<gfx>.webp`); `null` = el retrato pequeño o las iniciales. */
  artwork: string | null;
  /** Retrato de la línea de turnos, si el artwork falta o falla. */
  portrait?: string | null;
  /** Equipo del luchador, para el color de la cinta. */
  team: 0 | 1;
}

/**
 * Ilustración de quien empieza turno (sprint 51, resto de H50; `StringCourse`,
 * `dofus/aks/Game.as:383-390`): artwork, nombre y nivel en una cinta arriba del mundo. Solo la
 * pinta el anfitrión en los turnos no pasivos y con `combat.turnIllustration`; no recibe clics.
 */
export function TurnIllustration({
  name,
  level,
  artwork,
  portrait = null,
  team,
}: TurnIllustrationProps): ReactElement {
  const [failed, setFailed] = useState(false);
  const src = !failed && artwork !== null ? artwork : portrait;
  return (
    <div
      className={styles.root}
      data-team={team}
      data-hud="turn-illustration"
      role="status"
      aria-label={t("fight.turnIllustration", { name })}
      style={{ animationDuration: `${TURN_ILLUSTRATION_MS}ms` }}
    >
      <div className={styles.art}>
        {src !== null ? (
          <img
            src={src}
            alt=""
            draggable={false}
            onError={() => setFailed(true)}
          />
        ) : (
          <span className={styles.initials}>{name.slice(0, 2)}</span>
        )}
      </div>
      <div className={styles.band}>
        <strong className={styles.name}>{name}</strong>
        <span className={styles.level}>
          {t("fight.turnIllustration.level", { level })}
        </span>
      </div>
    </div>
  );
}
