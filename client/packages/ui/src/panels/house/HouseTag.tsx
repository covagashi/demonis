/**
 * Etiqueta sobre la puerta de una casa (sprint 24 T10; pregunta abierta 4: solo al pasar el ratón
 * por la puerta). Componente presentacional: quien tenga la posición de la puerta en pantalla (el
 * renderer del mundo) la coloca con `x` e `y` en píxeles lógicos del lienzo. Muestra el dueño, el
 * gremio o «En venta».
 */

import type { HouseRow } from "@dc/game-core";
import type { CSSProperties, ReactElement } from "react";

import { t } from "../../i18n";
import styles from "./House.module.css";

export interface HouseTagProps {
  house: HouseRow;
  /** Posición del centro de la puerta; sin ella la etiqueta sigue el flujo normal. */
  x?: number;
  y?: number;
}

export function houseTagText(house: HouseRow): string {
  if (house.forSale) return t("house.tag.forSale");
  if (house.ownerPseudo === null || house.ownerPseudo === "") {
    return t("house.tag.free");
  }
  return t("house.tag.owner", { name: house.ownerPseudo });
}

export function HouseTag({ house, x, y }: HouseTagProps): ReactElement {
  const style: CSSProperties | undefined =
    x === undefined || y === undefined
      ? undefined
      : {
          position: "absolute",
          left: `calc(${x} * var(--u))`,
          top: `calc(${y} * var(--u))`,
        };
  return (
    <div
      className={styles.tag}
      style={style}
      role="note"
      data-testid={`house-tag-${house.houseId}`}
      data-for-sale={house.forSale ? "" : undefined}
    >
      <b>{houseTagText(house)}</b>
      {house.guildName !== null && (
        <span>{t("house.tag.guild", { name: house.guildName })}</span>
      )}
    </div>
  );
}
