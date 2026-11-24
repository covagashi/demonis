import { type MapInfo as MapInfoData, mapZoneTitle } from "@dc/game-core";
import type { ReactElement } from "react";

import { t } from "../../i18n";
import { useKeyHints } from "../../shortcuts/keyHints";
import styles from "./MapTitle.module.css";

export interface MapTitleProps {
  /** Sesión a la que pertenece (se refleja en `data-session`). */
  sessionId: string;
  /** Resultado de `selectMapInfo`; `null` si el lang no conoce el mapa. */
  info: MapInfoData | null;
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
 * ese sitio es de la línea de turnos (`FloatingHud` pasa `info = null`). La pastilla «En combate»
 * se quitó en el sprint 57: desde la T7 del 54 no se pedía. Sustituye a `MapInfo` (sprint 16).
 */
export function MapTitle({
  sessionId,
  info,
  showCoords = true,
  open = false,
  onToggle,
  keyLabel = "N",
  className,
}: MapTitleProps): ReactElement {
  const showName = info !== null && showCoords;
  // Sprint 63 (T4): la tecla, solo con `Alt` mantenida o el ajuste fijo; siempre en el `title`.
  const showKeys = useKeyHints();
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
            {showKeys && <kbd className={styles.key}>{keyLabel}</kbd>}
          </span>
          <span
            className={styles.coords}
            title={t("hud.mapInfo.coords", { x: info.x, y: info.y })}
          >
            {info.x}, {info.y}
          </span>
        </button>
      )}
    </div>
  );
}
