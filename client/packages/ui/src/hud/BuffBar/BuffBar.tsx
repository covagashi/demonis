import type { ReactElement } from "react";

import { ItemSlot } from "../../components/ItemSlot";
import { Tooltip } from "../../components/Tooltip";
import { t } from "../../i18n";
import { HudTip } from "../HudTip";
import styles from "./BuffBar.module.css";

/** Un objeto de bonificación activo (`selectBuffItems` de `@dc/game-core`). */
export interface BuffBarEntry {
  guid: number;
  name: string;
  /** Icono del objeto (atlas de objetos); `null` sin assets. */
  iconUrl: string | null;
  /** Posición del servidor (20 a 27, 66 a 74). */
  position: number;
  quantity: number;
}

export interface BuffBarProps {
  sessionId: string;
  entries: readonly BuffBarEntry[];
  /** Abre la ficha del objeto (`BuffInfos`, `Buff.as:114-117`). */
  onOpen: (guid: number) => void;
}

/**
 * Barra de objetos de bonificación (sprint 53, H76; `Buff.as`): un hueco por objeto activo
 * (mutación, bendición, maldición, caramelo, tónico...), con el nombre al pasar el ratón y la
 * ficha al pulsar. Sin objetos no se pinta.
 */
export function BuffBar({
  sessionId,
  entries,
  onOpen,
}: BuffBarProps): ReactElement | null {
  if (entries.length === 0) return null;
  return (
    <div
      className={styles.bar}
      {...{ role: "group", "aria-label": t("hud.buffBar") }}
      data-hud="buff-bar"
      data-session={sessionId}
    >
      {entries.map((entry) => (
        <Tooltip
          key={entry.guid}
          side="bottom"
          content={<HudTip title={entry.name} detail={t("hud.buffBar.open")} />}
        >
          <span className={styles.cell} data-position={entry.position}>
            <ItemSlot
              size="s"
              item={{
                icon: entry.iconUrl ?? "",
                marker: entry.name.slice(0, 2),
                name: entry.name,
                quantity: entry.quantity,
              }}
              ariaLabel={entry.name}
              onClick={() => onOpen(entry.guid)}
            />
          </span>
        </Tooltip>
      ))}
    </div>
  );
}
