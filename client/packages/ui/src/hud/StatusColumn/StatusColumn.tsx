import type { ReactElement, ReactNode } from "react";

import { AutopilotChip, type AutopilotChipProps } from "../AutopilotChip";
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
  /** Autopilot en curso (sprint 29); sin la prop no se pinta. */
  autopilot?: AutopilotChipProps;
  /** Chip `.fouiller` (sprint 29, T4); sin la prop no se pinta. */
  frigostSearch?: Omit<FrigostSearchButtonProps, "fighting">;
  /** Chip «Peleas del mapa» (sprint 47, H18 y H19); sin él no se pinta. */
  mapFights?: MapFightsButtonProps;
  fighting: boolean;
  /** Sprint 54 (T7): retos y efectos del jugado en pelea (`FightStatus`), primero de la columna. */
  fight?: ReactNode;
}

/**
 * Columna de estado bajo el retrato (sprint 54, T2 y T6; maqueta v16b `.under`): bonificaciones y,
 * debajo, los avisos en forma de chip: Autopilot con «Cancelar», peleas del mapa con su contador y
 * `.fouiller` (solo en Frigost). En pelea, primero los retos y los efectos del jugado (`fight`, T7).
 */
export function StatusColumn({
  buffs,
  autopilot,
  frigostSearch,
  mapFights,
  fighting,
  fight,
}: StatusColumnProps): ReactElement {
  return (
    <div className={styles.column} data-hud="status">
      {fighting && fight}
      {buffs !== undefined && <BuffBar {...buffs} />}
      {autopilot !== undefined && <AutopilotChip {...autopilot} />}
      {mapFights !== undefined && (
        <MapFightsButton {...mapFights} fighting={fighting} />
      )}
      {frigostSearch !== undefined && (
        <FrigostSearchButton {...frigostSearch} fighting={fighting} />
      )}
    </div>
  );
}
