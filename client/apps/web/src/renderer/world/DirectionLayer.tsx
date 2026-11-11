/**
 * Flechas de orientación alrededor del personaje (sprint 52, H51; `DirectionChooser.as`): ocho, o
 * solo las cuatro diagonales si el personaje no se mueve en todas las direcciones
 * (`DirectionChooser.as:40-50`). Cada flecha manda `setDirection` (`eD<dir>`) y cierra; `Esc` o un
 * clic fuera también cierran.
 */

import {
  type Intent,
  type IntentResult,
  type SessionState,
  selectCanMoveAllDirections,
} from "@dc/game-core";
import { t } from "@dc/ui";
import type { WorldView } from "@dc/world";
import { type ReactElement, useEffect } from "react";

import { setDirectionChooser, useDirectionChooser } from "./directionStore";

/** Flechas en el orden del Flash (`click`): 0 derecha, 1 abajo derecha... 7 arriba derecha. */
const ARROWS: readonly { dir: number; x: number; y: number; glyph: string }[] =
  [
    { dir: 0, x: 1, y: 0, glyph: "→" },
    { dir: 1, x: 0.7, y: 0.7, glyph: "↘" },
    { dir: 2, x: 0, y: 1, glyph: "↓" },
    { dir: 3, x: -0.7, y: 0.7, glyph: "↙" },
    { dir: 4, x: -1, y: 0, glyph: "←" },
    { dir: 5, x: -0.7, y: -0.7, glyph: "↖" },
    { dir: 6, x: 0, y: -1, glyph: "↑" },
    { dir: 7, x: 0.7, y: -0.7, glyph: "↗" },
  ];

/** Radio del círculo de flechas (px CSS) y altura del centro sobre los pies. */
const RADIUS = 44;
const LIFT = 34;

export interface DirectionLayerProps {
  state: SessionState | null;
  view: WorldView | null;
  onIntent?: ((intent: Intent) => IntentResult) | undefined;
}

export function DirectionLayer({
  state,
  view,
  onIntent,
}: DirectionLayerProps): ReactElement | null {
  const openFor = useDirectionChooser();
  const open =
    state !== null && openFor === state.sessionId && state.fight === null;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") setDirectionChooser(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  if (!open || view === null || state?.character == null) return null;
  const at = view.actorToScreen?.(state.character.id) ?? null;
  if (at === null) return null;
  const all = selectCanMoveAllDirections(state);
  return (
    <div
      className="world-direction"
      data-testid="direction-chooser"
      role="presentation"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) setDirectionChooser(null);
      }}
    >
      <div
        className="world-direction-ring"
        style={{ left: at.x, top: at.y - LIFT }}
      >
        {ARROWS.filter((a) => all || a.dir % 2 === 1).map((a) => (
          <button
            key={a.dir}
            type="button"
            className="world-direction-arrow"
            data-dir={a.dir}
            aria-label={t("world.direction", { dir: a.dir })}
            style={{ left: a.x * RADIUS, top: a.y * RADIUS }}
            onClick={() => {
              onIntent?.({ type: "setDirection", dir: a.dir });
              setDirectionChooser(null);
            }}
          >
            {a.glyph}
          </button>
        ))}
      </div>
    </div>
  );
}
