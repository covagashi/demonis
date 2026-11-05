import { t } from "@dc/ui";
import type { ReactElement } from "react";

import type { WorldStatus } from "./worldStatus";

export interface WorldOverlayProps {
  status: WorldStatus;
  /** La escena del mapa aún se está construyendo (texturas en camino). */
  building: boolean;
  onRetry(): void;
}

/**
 * Capa sobre el lienzo para los estados vacío, cargando y error. En el estado normal solo
 * aparece la rueda mientras se construye la escena, sin tapar el lienzo.
 */
export function WorldOverlay({
  status,
  building,
  onRetry,
}: WorldOverlayProps): ReactElement | null {
  switch (status.kind) {
    case "empty":
      return (
        <div className="world-overlay world-overlay--solid">
          <p className="world-message">{t("world.overlay.empty")}</p>
        </div>
      );
    case "loading":
      return (
        <div className="world-overlay world-overlay--solid">
          <div
            className="world-spinner"
            role="status"
            aria-label={t("world.overlay.loading")}
          />
        </div>
      );
    case "error":
      return (
        <div className="world-overlay world-overlay--solid">
          <p className="world-message">
            {t("world.overlay.error", { mapId: status.mapId })}
          </p>
          <p className="world-detail">{status.detail}</p>
          <button type="button" className="world-retry" onClick={onRetry}>
            {t("world.overlay.retry")}
          </button>
        </div>
      );
    case "ready":
      return building ? (
        <div className="world-overlay">
          <div
            className="world-spinner"
            role="status"
            aria-label={t("world.overlay.loading")}
          />
        </div>
      ) : null;
  }
}
