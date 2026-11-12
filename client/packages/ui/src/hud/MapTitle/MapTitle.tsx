import { type MapInfo as MapInfoData, mapZoneTitle } from "@dc/game-core";
import type { ReactElement } from "react";

import { t } from "../../i18n";
import styles from "./MapTitle.module.css";

export interface MapTitleProps {
  /** Sesión a la que pertenece (se refleja en `data-session`). */
  sessionId: string;
  /** Resultado de `selectMapInfo`; `null` si el lang no conoce el mapa. */
  info: MapInfoData | null;
  /** En pelea: `turn` si es tu turno, `wait` en el resto. Ausente fuera de pelea. */
  fight?: "turn" | "wait";
  /** `display.showCoords` (sprint 30): `false` oculta la zona y las coordenadas. Por defecto `true`. */
  showCoords?: boolean;
  /** Minimapa abierto (`display.minimapOpen`). */
  open?: boolean;
  /** Clic en el nombre: abre o cierra el minimapa. */
  onToggle?: () => void;
  /** Tecla del atajo `toggleMinimap`, tal como se enseña; `N` por defecto. */
  keyLabel?: string;
  className?: string;
}

/**
 * Nombre del mapa y coordenadas arriba en el centro (sprint 54, T6; maqueta v16b `.maptitle`): texto
 * blanco con sombra, sin caja, y un clic abre o cierra el minimapa. Fuera de pelea lleva la zona
 * (con la subárea entre paréntesis) y debajo las coordenadas; en pelea el nombre se oculta, porque
 * ese sitio es de la línea de turnos. La pastilla «En combate» (`fight`) sigue aquí, pero desde la
 * T7 `FloatingHud` no la pide: la línea de turnos ya dice que estás en pelea. Sustituye a `MapInfo`
 * (sprint 16).
 */
export function MapTitle({
  sessionId,
  info,
  fight,
  showCoords = true,
  open = false,
  onToggle,
  keyLabel = "N",
  className,
}: MapTitleProps): ReactElement {
  const showName = fight === undefined && info !== null && showCoords;
  return (
    <div
      className={[styles.root, className].filter(Boolean).join(" ")}
      data-hud="map-title"
      data-session={sessionId}
    >
      {showName && (
        <button
          type="button"
          className={styles.title}
          aria-expanded={open}
          aria-keyshortcuts={keyLabel}
          title={`${t("hud.minimap.toggle")} (${keyLabel})`}
          onClick={onToggle}
        >
          <span className={styles.nameRow}>
            <b className={styles.name}>{mapZoneTitle(info)}</b>
            <kbd className={styles.key}>{keyLabel}</kbd>
          </span>
          <span
            className={styles.coords}
            title={t("hud.mapInfo.coords", { x: info.x, y: info.y })}
          >
            {info.x}, {info.y}
          </span>
        </button>
      )}
      {fight !== undefined && (
        <span className={styles.fight} role="status">
          {t(fight === "turn" ? "hud.mapInfo.fightTurn" : "hud.mapInfo.fight")}
        </span>
      )}
    </div>
  );
}
