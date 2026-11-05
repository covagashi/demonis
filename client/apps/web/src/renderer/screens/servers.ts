/**
 * Datos de presentación de la elección de servidor (sprint 15 T6). Puros: los usa la pantalla y
 * los tests. Protocolo: `AH<id>;<estado>;<completitud>;<puedeEntrar>` (`login/object/Server.java:40-45`).
 */

import type { LangData, ServerListItem } from "@dc/game-core";

/** Población de la pastilla: 0 recomendado, 1 media, 2 elevada, 4 completo. */
export type Population = 0 | 1 | 2 | 4;

/**
 * La completitud del `AH` (provisional, pregunta 7 del sprint 15): Demonis manda siempre `110`, que
 * no es ninguno de los niveles del Flash; los valores 0 a 4 se toman tal cual (3 cuenta como
 * elevada) y cualquier otro valor es «Recomendado».
 */
export function populationOf(completion: number): Population {
  if (completion === 1) return 1;
  if (completion === 2 || completion === 3) return 2;
  if (completion === 4) return 4;
  return 0;
}

export type ServerLock = "offline" | "starting" | "full" | null;

export interface ServerCard extends ServerListItem {
  population: Population;
  /** Por qué no se puede elegir (franja sobre el arte y tooltip), o `null`. */
  lock: ServerLock;
  description: string;
}

export interface ServerOverride {
  name?: string;
  description?: string;
}

function record(value: unknown): Readonly<Record<string, unknown>> | null {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

/** Descripción del lang `servers` → `SR[id].d`, si existe. */
export function serverDescription(lang: LangData, id: number): string {
  const d = record(record(record(lang.servers)?.SR)?.[String(id)])?.d;
  return typeof d === "string" ? d : "";
}

export function toServerCards(
  items: readonly ServerListItem[],
  completions: ReadonlyMap<number, number>,
  lang: LangData,
  overrides: Readonly<Record<number, ServerOverride>>,
): ServerCard[] {
  return items.map((item) => {
    const population = populationOf(completions.get(item.id) ?? 0);
    const override = overrides[item.id];
    let lock: ServerLock = null;
    if (item.state === "offline") lock = "offline";
    else if (item.state === "starting") lock = "starting";
    else if (!item.canEnter || population === 4) lock = "full";
    return {
      ...item,
      name: override?.name ?? item.name,
      description: override?.description ?? serverDescription(lang, item.id),
      population,
      lock,
    };
  });
}

/**
 * Servidor elegido al abrir: el único en línea con personajes si solo hay uno; si no, Pippop (el 2)
 * si está en la lista, o el primero. No entra solo: el auto-avance de los héroes es del sprint 19.
 */
export function initialServer(
  cards: readonly ServerCard[],
  preferred = 2,
): number | null {
  const mine = cards.filter((c) => c.characters > 0 && c.lock === null);
  if (mine.length === 1) return mine[0]?.id ?? null;
  if (cards.some((c) => c.id === preferred)) return preferred;
  return cards[0]?.id ?? null;
}
