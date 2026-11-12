import type { ReactElement } from "react";

import { BuffBar, type BuffBarProps } from "../BuffBar";
import {
  FrigostSearchButton,
  type FrigostSearchButtonProps,
} from "../FrigostSearchButton";
import { MapFightsButton, type MapFightsButtonProps } from "../MapFightsButton";
import styles from "./StatusColumn.module.css";

export interface StatusColumnProps {
  /** Objetos de bonificación activos (sprint 53, H76); sin la prop no se pintan. */
  buffs?: BuffBarProps;
  /** Botón `.fouiller` (sprint 29, T4); sin la prop no se pinta. */
  frigostSearch?: Omit<FrigostSearchButtonProps, "fighting">;
  /** Botón «Peleas del mapa» (sprint 47, H18 y H19); sin él no se pinta. */
  mapFights?: MapFightsButtonProps;
  fighting: boolean;
}

/**
 * Columna de estado bajo el retrato (sprint 54, T2; maqueta v16b `.under`): bonificaciones y, de
 * momento, los botones de Frigost y de peleas del mapa. El Autopilot sigue en `ActiveHudLeft`; la T6
 * pasa estos botones a avisos en forma de chip.
 */
export function StatusColumn({
  buffs,
  frigostSearch,
  mapFights,
  fighting,
}: StatusColumnProps): ReactElement {
  return (
    <div className={styles.column} data-hud="status">
      {buffs !== undefined && <BuffBar {...buffs} />}
      {(frigostSearch !== undefined || mapFights !== undefined) && (
        <div className={styles.buttons}>
          {mapFights !== undefined && (
            <MapFightsButton {...mapFights} fighting={fighting} />
          )}
          {frigostSearch !== undefined && (
            <FrigostSearchButton {...frigostSearch} fighting={fighting} />
          )}
        </div>
      )}
    </div>
  );
}
