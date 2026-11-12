import type { ReactElement } from "react";

import { Tooltip } from "../../components/Tooltip";
import { t } from "../../i18n";
import { HudTip } from "../HudTip";
import chip from "../StatusColumn/StatusChip.module.css";

export interface MapFightsButtonProps {
  /** Hay espadas de alguna pelea en el mapa (`Gc+`). */
  visible: boolean;
  /** Peleas en el mapa (espadas de `state.world.mapScene.fightFlags`), para el contador rojo. */
  count?: number;
  onOpen: () => void;
}

/**
 * Peleas del mapa (sprint 47, H19; sprint 54, T6: chip de la columna de estado): «Peleas del mapa» con
 * el contador rojo, que abre la ventana mientras haya peleas. Sustituye al clic en las espadas del
 * Flash.
 */
export function MapFightsButton({
  visible,
  count,
  onOpen,
  fighting,
}: MapFightsButtonProps & { fighting: boolean }): ReactElement | null {
  if (!visible || fighting) return null;
  return (
    <Tooltip
      side="right"
      content={<HudTip title={t("fights.open")} detail={t("fights.openTip")} />}
    >
      <button
        type="button"
        className={chip.chip}
        data-testid="map-fights"
        onClick={onOpen}
      >
        <span>{t("fights.open")}</span>
        {count !== undefined && count > 0 && (
          <span className={chip.count}>{count}</span>
        )}
      </button>
    </Tooltip>
  );
}
