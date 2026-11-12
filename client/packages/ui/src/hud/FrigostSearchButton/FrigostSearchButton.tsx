import type { ReactElement } from "react";

import { Tooltip } from "../../components/Tooltip";
import { t } from "../../i18n";
import { HudTip } from "../HudTip";
import styles from "./FrigostSearchButton.module.css";

export interface FrigostSearchButtonProps {
  /** El botón se pinta solo en mapas de Frigost o con una misión de Frigost en curso. */
  visible: boolean;
  /** En combate el comando no se puede usar: el botón sale deshabilitado. */
  fighting: boolean;
  /** Llama a la intención `searchSpot` (`.fouiller`). */
  onSearch: () => void;
}

/**
 * Botón `.fouiller` del banner (sprint 29, T4): redondo de 40 con una lupa, junto al menú «+». Pide al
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
    <div className={styles.root}>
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
          className={styles.button}
          aria-label={t("hud.frigost.search")}
          aria-disabled={fighting || undefined}
          data-testid="frigost-search"
          onClick={() => {
            if (!fighting) onSearch();
          }}
        >
          <svg
            viewBox="0 0 24 24"
            className={styles.icon}
            aria-hidden="true"
            focusable="false"
          >
            <circle cx="10" cy="10" r="6" />
            <path d="m15 15 6 6" />
          </svg>
        </button>
      </Tooltip>
    </div>
  );
}
