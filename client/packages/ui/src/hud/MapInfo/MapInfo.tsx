import { type MapInfo as MapInfoData, mapZoneTitle } from "@dc/game-core";
import type { ReactElement } from "react";

import { t } from "../../i18n";
import styles from "./MapInfo.module.css";

export interface MapInfoProps {
  /** Sesión a la que pertenece (se refleja en `data-session`). */
  sessionId: string;
  /** Resultado de `selectMapInfo`; `null` si el lang no conoce el mapa. */
  info: MapInfoData | null;
  /** En pelea: `turn` si es tu turno, `wait` en el resto. Ausente fuera de pelea. */
  fight?: "turn" | "wait";
  /** `display.showCoords` (sprint 30): `false` oculta la zona y las coordenadas. Por defecto `true`. */
  showCoords?: boolean;
  className?: string;
}

/**
 * Zona y coordenadas sobre el mundo, arriba a la izquierda, y la pastilla de combate a la derecha
 * (sprint 16, T4). Se posiciona dentro de la capa del mundo que lo contiene.
 */
export function MapInfo({
  sessionId,
  info,
  fight,
  showCoords = true,
  className,
}: MapInfoProps): ReactElement {
  return (
    <div
      className={[styles.mapInfo, className].filter(Boolean).join(" ")}
      data-session={sessionId}
    >
      {info !== null && showCoords && (
        <div className={styles.zone}>
          <b className={styles.area}>{mapZoneTitle(info)}</b>
          <span className={styles.coords}>
            {t("hud.mapInfo.coords", { x: info.x, y: info.y })}
          </span>
        </div>
      )}
      {fight !== undefined && (
        <span className={styles.fight} role="status">
          {t(fight === "turn" ? "hud.mapInfo.fightTurn" : "hud.mapInfo.fight")}
        </span>
      )}
    </div>
  );
}
