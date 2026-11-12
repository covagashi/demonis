/**
 * Aviso contextual sobre lo que señala el ratón (sprint 54, T5; `docs/hud-v16.md` §3): al pasar por
 * un jugador, PNJ, grupo de monstruos u objeto interactivo fuera de pelea, `ContextHint` enseña su
 * nombre, el detalle y las acciones del clic y del clic derecho. Se coloca sobre la cabeza del actor
 * (`actorHeadToScreen`, donde van los bocadillos) o sobre el puntero en un objeto, en px CSS del
 * lienzo (mismo origen que `.world-host`, como `HouseDoorLayer`). Sustituye al nombre al pasar el
 * ratón que pintaba el mundo (`hoverLabel`): el contenido es el mismo, con las acciones añadidas.
 */

import {
  type ActorLang,
  type ContextHintData,
  type LangData,
  type SessionState,
  selectActorHint,
  selectObjectHint,
} from "@dc/game-core";
import { ContextHint } from "@dc/ui";
import type { WorldView } from "@dc/world";
import { type ReactElement, useEffect, useState } from "react";

export interface ContextHintLayerProps {
  state: SessionState | null;
  view: WorldView | null;
  lang: LangData;
  actorLang: ActorLang;
  /** Ancho del área del juego en px CSS (para no sacar la tarjeta de ella). */
  getWidth: () => number;
}

type Target =
  | { kind: "actor"; id: number }
  | { kind: "object"; cell: number; x: number; y: number };

/** Mitad del ancho máximo de la tarjeta en px CSS, para pegarla a los bordes. */
const HALF_WIDTH = 130;
/** Separación sobre el puntero en un objeto (px CSS). */
const OBJECT_LIFT = 18;
const POLL_MS = 100;

export function ContextHintLayer({
  state,
  view,
  lang,
  actorLang,
  getWidth,
}: ContextHintLayerProps): ReactElement | null {
  const [target, setTarget] = useState<Target | null>(null);
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (view === null) return;
    const offs = [
      view.on("actorHover", (e) => {
        if (e.actorId !== undefined) {
          setTarget({ kind: "actor", id: e.actorId });
        } else setTarget((prev) => (prev?.kind === "actor" ? null : prev));
      }),
      view.on("objectHover", (e) => {
        if (e.cellId !== null) {
          setTarget({
            kind: "object",
            cell: e.cellId,
            x: e.screen.x,
            y: e.screen.y,
          });
        } else setTarget((prev) => (prev?.kind === "object" ? null : prev));
      }),
      // Un clic abre el menú o actúa: el aviso se retira hasta el siguiente hover.
      view.on("actorClick", () => setTarget(null)),
      view.on("objectClick", () => setTarget(null)),
    ];
    return () => {
      for (const off of offs) off();
    };
  }, [view]);

  // La cabeza de un actor se mueve: se vuelve a medir mientras está señalado.
  useEffect(() => {
    if (target === null || view === null) {
      setPoint(null);
      return;
    }
    if (target.kind === "object") {
      setPoint({ x: target.x, y: target.y - OBJECT_LIFT });
      return;
    }
    const measure = (): void => {
      const at = view.actorHeadToScreen?.(target.id) ?? null;
      setPoint((prev) =>
        at === null
          ? null
          : prev !== null &&
              Math.round(prev.x) === Math.round(at.x) &&
              Math.round(prev.y) === Math.round(at.y)
            ? prev
            : at,
      );
    };
    measure();
    const timer = setInterval(measure, POLL_MS);
    return () => clearInterval(timer);
  }, [target, view]);

  if (target === null || point === null || state === null) return null;
  const data: ContextHintData | null =
    target.kind === "actor"
      ? selectActorHint(state, lang, actorLang, target.id)
      : selectObjectHint(state, lang, target.cell);
  if (data === null) return null;
  const width = getWidth();
  const x =
    width > 0
      ? Math.max(HALF_WIDTH, Math.min(width - HALF_WIDTH, point.x))
      : point.x;
  return <ContextHint data={data} x={x} y={point.y} arrowShift={point.x - x} />;
}
