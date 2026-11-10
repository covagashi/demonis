/**
 * Etiqueta del dueño sobre la puerta de una casa (sprint 49, T6; H49). Al pasar el ratón por una
 * celda de puerta (`H.d[mapa].c<celda>` del lang `houses`) fuera de pelea se pinta `HouseTag` con el
 * dueño, el gremio o «En venta» que dio `hP`, como el globo de `DofusBattlefield.as` sobre la puerta.
 * La posición es la del puntero (px CSS del lienzo, mismo origen que `.world-host`).
 */

import {
  type HouseRow,
  type LangData,
  type SessionState,
  selectHouseAtDoor,
} from "@dc/game-core";
import { HouseTag } from "@dc/ui";
import type { WorldView } from "@dc/world";
import { type ReactElement, useEffect, useRef, useState } from "react";

export interface HouseDoorLayerProps {
  state: SessionState | null;
  view: WorldView | null;
  lang: LangData;
}

/** Separación entre el puntero y la etiqueta (px CSS). */
const OFFSET_Y = 28;

export function HouseDoorLayer({
  state,
  view,
  lang,
}: HouseDoorLayerProps): ReactElement | null {
  const [hover, setHover] = useState<{
    cell: number;
    x: number;
    y: number;
  } | null>(null);
  const live = useRef({ state, lang });
  live.current = { state, lang };

  useEffect(() => {
    if (view === null) return;
    return view.on("cellHover", (e) => {
      const { state: s } = live.current;
      if (s === null || s.fight !== null || e.cellId === null) {
        setHover(null);
        return;
      }
      setHover({ cell: e.cellId, x: e.screen.x, y: e.screen.y });
    });
  }, [view]);

  if (hover === null || state === null || state.fight !== null) return null;
  const house: HouseRow | null = selectHouseAtDoor(state, lang, hover.cell);
  if (house === null) return null;
  return (
    <div
      className="world-house-tag"
      style={{ left: hover.x, top: hover.y - OFFSET_Y }}
    >
      <HouseTag house={house} />
    </div>
  );
}
