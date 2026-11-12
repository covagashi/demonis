import type { ReactElement } from "react";

import { Tooltip } from "../../components/Tooltip";
import { t } from "../../i18n";
import frigost from "../FrigostSearchButton/FrigostSearchButton.module.css";
import { HudTip } from "../HudTip";
import styles from "./MapFightsButton.module.css";

export interface MapFightsButtonProps {
  /** Hay espadas de alguna pelea en el mapa (`Gc+`). */
  visible: boolean;
  onOpen: () => void;
}

/**
 * Espadas del mapa (sprint 47, H19): botón redondo, como el de buscar de Frigost y a su izquierda,
 * que abre «Peleas del mapa» mientras haya peleas. Sustituye al clic en las espadas del Flash.
 */
export function MapFightsButton({
  visible,
  onOpen,
  fighting,
}: MapFightsButtonProps & { fighting: boolean }): ReactElement | null {
  if (!visible || fighting) return null;
  return (
    <div className={styles.root}>
      <Tooltip
        side="right"
        content={
          <HudTip title={t("fights.open")} detail={t("fights.openTip")} />
        }
      >
        <button
          type="button"
          className={frigost.button}
          aria-label={t("fights.open")}
          data-testid="map-fights"
          onClick={onOpen}
        >
          <svg
            viewBox="0 0 24 24"
            className={frigost.icon}
            aria-hidden="true"
            focusable="false"
          >
            <path d="m4 4 12 12M20 4 8 16M6 18l-2 2M18 18l2 2" />
          </svg>
        </button>
      </Tooltip>
    </div>
  );
}
