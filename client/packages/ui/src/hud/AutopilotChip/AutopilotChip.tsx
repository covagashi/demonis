import type { ReactElement } from "react";

import { t } from "../../i18n";
import chip from "../StatusColumn/StatusChip.module.css";

export interface AutopilotChipProps {
  /** `demonis.autopilot.active` de la sesión; sin Autopilot no se pinta. */
  active: boolean;
  /** Coordenadas pedidas con `YAP`; `null` con una salida de borde (`YED`). */
  target: { x: number; y: number } | null;
  /** Llama a la intención `autopilotCancel` (`YAC`). */
  onCancel: () => void;
}

/**
 * Aviso del Autopilot en curso (sprint 29, entregable `AutopilotChip`; sprint 54, T6: chip de la
 * columna de estado bajo el retrato) con el destino y una pastilla naranja «Cancelar» que manda
 * `YAC`. Se oculta en cuanto el núcleo da el Autopilot por parado (`state/navigation.ts`).
 */
export function AutopilotChip({
  active,
  target,
  onCancel,
}: AutopilotChipProps): ReactElement | null {
  if (!active) return null;
  return (
    <div className={chip.chip} role="status" data-testid="autopilot-chip">
      <span>
        {target === null
          ? t("hud.autopilot.edge")
          : t("hud.autopilot.to", { x: target.x, y: target.y })}
      </span>
      <button type="button" className={chip.cancel} onClick={onCancel}>
        {t("hud.autopilot.cancel")}
      </button>
    </div>
  );
}
