import type { ReactElement } from "react";

import { Tooltip } from "../../components/Tooltip";
import { t } from "../../i18n";
import { HudTip } from "../HudTip";
import chip from "../StatusColumn/StatusChip.module.css";

export interface FrigostSearchButtonProps {
  /** El botón se pinta solo en mapas de Frigost o con una misión de Frigost en curso. */
  visible: boolean;
  /** En combate el comando no se puede usar: el botón sale deshabilitado. */
  fighting: boolean;
  /** Llama a la intención `searchSpot` (`.fouiller`). */
  onSearch: () => void;
}

/**
 * Chip `.fouiller` de la columna de estado (sprint 29, T4; sprint 54, T6): solo en Frigost. Pide al
 * servidor que registre las muestras y citas de las misiones de Frigost del mapa actual
 * (`command/CommandPlayer.java:54`). Deshabilitado en combate.
 */
export function FrigostSearchButton({
  visible,
  fighting,
  onSearch,
}: FrigostSearchButtonProps): ReactElement | null {
  if (!visible) return null;
  return (
    <Tooltip
      side="right"
      content={
        <HudTip
          title={t("hud.frigost.search")}
          detail={t(
            fighting ? "hud.frigost.searchFight" : "hud.frigost.searchTip",
          )}
        />
      }
    >
      <button
        type="button"
        className={chip.chip}
        aria-disabled={fighting || undefined}
        data-testid="frigost-search"
        onClick={() => {
          if (!fighting) onSearch();
        }}
      >
        <span>{t("hud.frigost.search")}</span>
      </button>
    </Tooltip>
  );
}
