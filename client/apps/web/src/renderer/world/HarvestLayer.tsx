/**
 * Barra de recolección y «+N <recurso>» sobre el personaje (sprint 24, T8). Capa de UI sobre el
 * lienzo del mundo: el ancla es la posición de dibujo del actor propio (`view.debug.actorToCanvas`,
 * px CSS del lienzo, que comparte origen con `.world-host`); sin vista o sin actor, la barra se
 * centra en el mundo. El nombre del recurso sale de lo que ha subido en la bolsa desde que empezó
 * la recolección (`OAKO`/`OQ` llegan antes que el `IQ`).
 */

import {
  itemTemplateOf,
  type LangData,
  type SessionState,
} from "@dc/game-core";
import { HarvestBar } from "@dc/ui";
import type { WorldView } from "@dc/world";
import { type ReactElement, useCallback, useRef } from "react";

export interface HarvestLayerProps {
  state: SessionState | null;
  view: WorldView | null;
  lang: LangData;
  now: () => number;
}

/** Altura sobre los pies a la que se pinta la barra (px CSS). */
const HEAD_OFFSET = 92;

function totals(state: SessionState): Map<number, number> {
  const map = new Map<number, number>();
  for (const item of state.inventory.items.values()) {
    if (item.position === -1) {
      map.set(item.templateId, (map.get(item.templateId) ?? 0) + item.quantity);
    }
  }
  return map;
}

/** Plantilla cuya cantidad ha subido `gain` (o, si ninguna, la que más ha subido). */
export function gainedTemplate(
  before: ReadonlyMap<number, number>,
  after: ReadonlyMap<number, number>,
  gain: number,
): number | null {
  let best: number | null = null;
  let bestDelta = 0;
  for (const [template, qty] of after) {
    const delta = qty - (before.get(template) ?? 0);
    if (delta === gain) return template;
    if (delta > bestDelta) {
      best = template;
      bestDelta = delta;
    }
  }
  return best;
}

export function HarvestLayer({
  state,
  view,
  lang,
  now,
}: HarvestLayerProps): ReactElement | null {
  const snapshot = useRef<{
    startedAt: number;
    items: Map<number, number>;
  } | null>(null);
  const me = state?.character?.id ?? null;
  const harvest = state?.world.harvest ?? null;
  const anchor = useCallback(() => {
    const debug = view?.debug;
    if (debug === undefined || me === null) return null;
    const point = debug.actorToCanvas(me);
    // El punto de dibujo es el de los pies: la barra va sobre la cabeza.
    return point === null ? null : { x: point.x, y: point.y - HEAD_OFFSET };
  }, [view, me]);
  if (state === null || harvest === null) {
    snapshot.current = null;
    return null;
  }
  if (
    snapshot.current === null ||
    snapshot.current.startedAt !== harvest.startedAt
  ) {
    snapshot.current = { startedAt: harvest.startedAt, items: totals(state) };
  }
  let resourceName: string | null = null;
  if (harvest.lastGain !== null) {
    const template = gainedTemplate(
      snapshot.current.items,
      totals(state),
      harvest.lastGain,
    );
    const n = template === null ? undefined : itemTemplateOf(lang, template)?.n;
    resourceName = typeof n === "string" ? n : null;
  }
  return (
    <HarvestBar
      harvest={harvest}
      now={now}
      anchor={anchor}
      resourceName={resourceName}
    />
  );
}
