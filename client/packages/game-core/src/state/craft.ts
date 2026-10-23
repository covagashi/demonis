/**
 * Estado y reducers del taller de artesanía y de la recolección (sprint 24 T3). Fuentes relativas a
 * `02-game/src/`; formatos reales en `sprints/reports/sprint-24-t1.md` (tabla de formatos).
 *
 * El taller es un intercambio de tipo 3 (`ECK3|<casillas>;<skill>`, `job/JobAction.java:176, 187`):
 * el estado genérico `exchange` (sprint 22) sigue ahí y lo cierra el `EV`; `world.craft` guarda lo
 * propio del taller. Los movimientos son los de `EMK`/`EmK` (`exchange.localMove` y
 * `exchange.distantMove`) y se distinguen por el estado:
 * - `EMKO+<guid>|<total en la mesa>|<rareza>` al poner (`EMO+`), `EMKO+<guid>|<resto>|<rareza>` o
 *   `EMKO-<guid>` al quitar, `EMKO+<guid>|<cantidad>` sin rareza al repetir con `EL`
 *   (`JobAction.java:784-828`).
 * - `EmKO+<guid>|1|<plantilla>|<efectos>` es el objeto creado (`JobAction.java:455, 553, 606`).
 * - Tras `EcK` la mesa queda vacía (el siguiente `EMKO+` trae el total desde 1); tras `EcEI` los
 *   ingredientes siguen en la mesa.
 * - Una serie (`EMR<n>`) llega de golpe: `EA0`, `n` fabricaciones (un `EmKO+` cada una), una sola
 *   `EcK` y `Ea1`; `EMr` da `Ea2` y `Ea1` (`JobCraft.java:39-63`).
 *
 * Recolección: `GA<id>;501;<jugador>;<celda>,<ms>` (`JobAction.java:169`), `IQ<jugador>|<cantidad>` y
 * `YHQ|<mapa>|<celda>|<acción>` al terminar (`JobAction.java:282, 299`).
 */

import type { PacketOf, ServerPacket } from "@dc/protocol";

import type { SessionState } from "./types";

/** Objeto creado en la casilla de resultado (`EmKO+`). */
export interface CraftResultItem {
  templateId: number;
  guid?: number;
}

export type CraftResult =
  | CraftResultItem
  | { failed: true; reason: "invalid" | "failed" }
  | null;

export interface CraftState {
  skillId: number;
  slots: number;
  /** Mesa: guid de la pila (decimal, el mismo que el inventario) -> cantidad en la mesa. */
  ingredients: ReadonlyMap<number, number>;
  /** Plantilla de cada pila de la mesa (el inventario ya no la tiene si la pila se agota). */
  templates: ReadonlyMap<number, number>;
  result: CraftResult;
  /** Serie en curso (`EA0` ... `Ea1`); `done` cuenta los `EmKO+` recibidos. */
  repeat: { total: number; done: number } | null;
  /** `n` pedido con `EMR<n>` que aún no ha confirmado el `EA0`. */
  pendingRepeat: number | null;
  /** Cómo acabó la última serie (`Ea1`, `Ea2` o `Ea4`); `null` si no ha acabado ninguna. */
  repeatEnd: "done" | "interrupted" | "broken" | null;
  /** Unidades fabricadas por el último `EK` o la última serie (cero tras tocar la mesa). */
  crafted: number;
  /** Receta (plantilla -> cantidad) del último `EcK`; la usa `EL`. */
  lastRecipe: ReadonlyMap<number, number> | null;
}

/** Recolección propia en curso o recién terminada. */
export interface HarvestState {
  cell: number;
  startedAt: number;
  durationMs: number;
  /** `now` del cierre (`IQ`, `YHQ` u otra acción); `null` mientras dura. */
  endedAt: number | null;
  /** Cantidad del último `IQ`; `null` si terminó sin él. */
  lastGain: number | null;
}

/** Parte de `WorldSystemsState` que pertenece a T3. */
export interface CraftSystemsState {
  craft: CraftState | null;
  harvest: HarvestState | null;
}

export function createCraftSystemsState(): CraftSystemsState {
  return { craft: null, harvest: null };
}

function withCraft(
  state: SessionState,
  craft: CraftState | null,
): SessionState {
  return { ...state, world: { ...state.world, craft } };
}

function withHarvest(
  state: SessionState,
  harvest: HarvestState | null,
): SessionState {
  return { ...state, world: { ...state.world, harvest } };
}

function parseOpen(
  data: string | null,
): { slots: number; skillId: number } | null {
  const m = /^(\d+);(\d+)$/.exec(data ?? "");
  if (m === null) return null;
  return { slots: Number(m[1]), skillId: Number(m[2]) };
}

function touched(craft: CraftState): CraftState {
  return { ...craft, result: null, crafted: 0, repeatEnd: null };
}

function emptyTable(craft: CraftState): CraftState {
  return { ...craft, ingredients: new Map(), templates: new Map() };
}

function recipeOf(craft: CraftState): Map<number, number> {
  const recipe = new Map<number, number>();
  for (const [guid, qty] of craft.ingredients) {
    const template = craft.templates.get(guid);
    if (template !== undefined) {
      recipe.set(template, (recipe.get(template) ?? 0) + qty);
    }
  }
  return recipe;
}

function reduceLocalMove(
  state: SessionState,
  craft: CraftState,
  packet: PacketOf<"exchange.localMove">,
): SessionState {
  if (packet.what === "kamas") return state;
  const ingredients = new Map(craft.ingredients);
  const templates = new Map(craft.templates);
  if (packet.op === "remove") {
    ingredients.delete(packet.guid);
    templates.delete(packet.guid);
  } else {
    // `add` (con rareza) y `qty` (sin ella, respuesta a `EL`) fijan el total de la pila en la mesa.
    ingredients.set(packet.guid, packet.quantity);
    const template =
      state.inventory.items.get(packet.guid)?.templateId ??
      craft.templates.get(packet.guid);
    if (template !== undefined) templates.set(packet.guid, template);
  }
  return withCraft(state, { ...touched(craft), ingredients, templates });
}

function reduceDistantMove(
  state: SessionState,
  craft: CraftState,
  packet: PacketOf<"exchange.distantMove">,
): SessionState {
  if (packet.what !== "item" || packet.op !== "add") return state;
  const repeat =
    craft.repeat === null
      ? null
      : { total: craft.repeat.total, done: craft.repeat.done + 1 };
  return withCraft(state, {
    ...craft,
    result: { templateId: packet.templateId, guid: packet.guid },
    repeat,
  });
}

function reduceCraftResult(
  state: SessionState,
  craft: CraftState,
  packet: PacketOf<"job.craftResult">,
): SessionState {
  if (!packet.ok) {
    // La receta no válida deja la mesa como estaba (`craft-fail.jsonl`).
    return withCraft(state, {
      ...craft,
      result: { failed: true, reason: packet.reason },
      crafted: 0,
    });
  }
  const crafted = craft.repeat === null ? 1 : craft.repeat.done;
  const guid =
    craft.result !== null && "templateId" in craft.result
      ? craft.result.guid
      : undefined;
  return withCraft(state, {
    ...emptyTable(craft),
    lastRecipe: recipeOf(craft),
    result:
      guid === undefined
        ? { templateId: packet.templateId }
        : { templateId: packet.templateId, guid },
    crafted,
  });
}

function reduceRepeat(
  state: SessionState,
  craft: CraftState,
  packet: PacketOf<"job.craftRepeat">,
): SessionState {
  if (packet.event === "start") {
    return withCraft(state, {
      ...craft,
      repeat: { total: craft.pendingRepeat ?? 0, done: 0 },
      pendingRepeat: null,
      repeatEnd: null,
    });
  }
  return withCraft(state, {
    ...craft,
    repeat: null,
    pendingRepeat: null,
    repeatEnd: packet.result,
  });
}

function reduceCraft(state: SessionState, packet: ServerPacket): SessionState {
  if (packet.kind === "exchange.create") {
    if (packet.type !== 3) {
      return state.world.craft === null ? state : withCraft(state, null);
    }
    const open = parseOpen(packet.data);
    if (open === null) return state;
    return withCraft(state, {
      ...open,
      ingredients: new Map(),
      templates: new Map(),
      result: null,
      repeat: null,
      pendingRepeat: null,
      repeatEnd: null,
      crafted: 0,
      lastRecipe: null,
    });
  }
  const craft = state.world.craft;
  if (craft === null) return state;
  switch (packet.kind) {
    case "exchange.leave":
      return withCraft(state, null);
    case "exchange.localMove":
      return reduceLocalMove(state, craft, packet);
    case "exchange.distantMove":
      return reduceDistantMove(state, craft, packet);
    case "job.craftResult":
      return reduceCraftResult(state, craft, packet);
    case "job.craftRepeat":
      return reduceRepeat(state, craft, packet);
    default:
      return state;
  }
}

function endHarvest(
  state: SessionState,
  now: number,
  gain: number | null,
): SessionState {
  const harvest = state.world.harvest;
  if (harvest === null) return state;
  if (harvest.endedAt !== null && gain === null) return state;
  return withHarvest(state, {
    ...harvest,
    endedAt: harvest.endedAt ?? now,
    lastGain: gain ?? harvest.lastGain,
  });
}

function reduceHarvest(
  state: SessionState,
  packet: ServerPacket,
  now: number,
): SessionState {
  const me = state.character?.id;
  switch (packet.kind) {
    case "move.action": {
      if (me === undefined || packet.actorId !== me) return state;
      if (packet.type === 501) {
        const m = /^(\d+),(\d+)/.exec(packet.params);
        if (m === null) return state;
        return withHarvest(state, {
          cell: Number(m[1]),
          startedAt: now,
          durationMs: Number(m[2]),
          endedAt: null,
          lastGain: null,
        });
      }
      // Otra acción propia (movimiento, cambio de mapa...) corta la recolección en curso.
      return packet.type === 0 || packet.type === 1 || packet.type === 2
        ? endHarvest(state, now, null)
        : state;
    }
    case "info.quantity":
      return packet.actorId === me
        ? endHarvest(state, now, packet.quantity)
        : state;
    case "job.harvestEnd":
      return endHarvest(state, now, null);
    case "map.data":
      return state.world.harvest === null ? state : withHarvest(state, null);
    default:
      return state;
  }
}

/**
 * Reducer del taller y de la recolección: se aplica después del reducer general de cada paquete
 * (el `exchange` genérico sigue su curso y lo cierra el `EV`).
 */
export function reduceCraftAndHarvest(
  state: SessionState,
  packet: ServerPacket,
  now: number,
): SessionState {
  return reduceHarvest(reduceCraft(state, packet), packet, now);
}
