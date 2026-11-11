import type { MinimapCell } from "@dc/game-core";
import { MINIMAP_COLUMNS, MINIMAP_ROWS } from "@dc/game-core";
import type { ReactElement } from "react";

import { t } from "../../i18n";
import styles from "./Minimap.module.css";

export interface MinimapProps {
  /** Sesión a la que pertenece (se refleja en `data-session`). */
  sessionId: string;
  /** Resultado de `selectMinimap`; `null` sin mapa conocido (rejilla vacía). */
  cells: readonly MinimapCell[] | null;
  className?: string;
  /**
   * Doble clic en una casilla del minimapa (sprint 29 T3): el host la cablea a `autopilotTo`
   * (`YAP`). Solo reaccionan las casillas que existen y no son la actual.
   */
  onCellDoubleClick?: (x: number, y: number) => void;
}

const EMPTY_KEYS = Array.from(
  { length: MINIMAP_COLUMNS * MINIMAP_ROWS },
  (_, i) => `empty-${i}`,
);

function describe(cell: MinimapCell): string {
  if (cell.marker === "flag")
    return t("hud.minimap.flag", { x: cell.x, y: cell.y });
  if (cell.marker === "group")
    return t("hud.minimap.group", {
      name: cell.markerLabel ?? "",
      x: cell.x,
      y: cell.y,
    });
  if (cell.marker === "hero")
    return t("hud.minimap.hero", { x: cell.x, y: cell.y });
  return t("hud.minimap.cell", { x: cell.x, y: cell.y });
}

/**
 * Minimapa básico del banner (sprint 16, T4): rejilla de 7 por 5 casillas, la actual en naranja,
 * marcadores como punto (héroes) o bandera, y las coordenadas en una pastilla abajo a la derecha.
 */
export function Minimap({
  sessionId,
  cells,
  className,
  onCellDoubleClick,
}: MinimapProps): ReactElement {
  const current = cells?.find((c) => c.current);
  return (
    // biome-ignore lint/a11y/useSemanticElements: un fieldset arrastraría estilos de formulario
    <div
      className={[styles.minimap, className].filter(Boolean).join(" ")}
      role="group"
      data-session={sessionId}
      aria-label={t("hud.minimap")}
    >
      <div className={styles.grid}>
        {cells === null
          ? EMPTY_KEYS.map((key) => <i key={key} className={styles.cell} />)
          : cells.map((cell) => (
              <i
                key={`${cell.x},${cell.y}`}
                className={styles.cell}
                data-exists={cell.exists || undefined}
                data-current={cell.current || undefined}
                data-marker={cell.marker}
                aria-current={cell.current ? "location" : undefined}
                title={describe(cell)}
                {...(onCellDoubleClick !== undefined &&
                cell.exists &&
                !cell.current
                  ? { onDoubleClick: () => onCellDoubleClick(cell.x, cell.y) }
                  : {})}
              />
            ))}
      </div>
      {current !== undefined && (
        <span className={styles.coords}>
          {current.x}, {current.y}
        </span>
      )}
    </div>
  );
}
