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
 *   ingredientes siguen en la mesa salvo receta inexistente (ver `reduceCraftResult`).
 * - Una serie (`EMR<n>`) llega de golpe: `EA0`, `n` fabricaciones (un `EmKO+` cada una), una sola
 *   `EcK` y `Ea1`; `EMr` da `Ea2` y `Ea1` (`JobCraft.java:39-63`).
 *
 * Recolección: `GA<id>;501;<jugador>;<celda>,<ms>` (`JobAction.java:169`), `IQ<jugador>|<cantidad>` y
 * `YHQ|<mapa>|<celda>|<acción>` al terminar (`JobAction.java:282, 299`).
 */

import type { PacketOf, ServerPacket } from "@dc/protocol";

import {
  type BankCraftState,
  bankCraftSkill,
  createBankCraftState,
  reduceBankCraft,
} from "./bankCraft";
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
  /**
   * La mesa de la última orden `EK`/`EMR` no coincidía con ninguna receta del lang (o no había lang).
   * Lo fija el intent (el reducer no tiene el lang); lo lee `reduceCraftResult`. Empieza en `true`.
   */
  noRecipe: boolean;
  /** Unidades fabricadas por el último `EK` o la última serie (cero tras tocar la mesa). */
  crafted: number;
  /** Receta (plantilla -> cantidad) del último `EcK`; la usa `EL`. */
  lastRecipe: ReadonlyMap<number, number> | null;
  /**
   * Fabricación con bolsa y banco (sprint 48, H58; `state/bankCraft.ts`); `null` en los talleres que
   * no la admiten (forjamagia y rotura).
   */
  bank: BankCraftState | null;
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
    // El paquete `EcEI` no dice la causa. En `job/JobAction.java:364-368` y `:482-486` (receta
    // inexistente o no apta para el oficio) el servidor hace `this.ingredients.clear()`: su mesa
    // queda vacía. Las otras causas de `EI` (`:341` ingrediente que ya no se tiene, `:376-395`
    // objeto desaparecido o faltan existencias) no la vacían. Heurística: si la mesa que se envió
    // no coincidía con ninguna receta (`noRecipe`, calculado en el intent con el lang, o sin lang)
    // es «receta inexistente» y se vacía la mesa; si coincidía, se conserva.
    // Una serie que no arranca (`EcEI` sin `EA0`) libera también `pendingRepeat`.
    const table = craft.noRecipe ? emptyTable(craft) : craft;
    return withCraft(state, {
      ...table,
      result: { failed: true, reason: packet.reason },
      pendingRepeat: null,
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
    pendingRepeat: null,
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
    // `Ea1` tras `Ea2` no pisa «interrumpida».
    repeatEnd:
      packet.result === "done" && craft.repeatEnd === "interrupted"
        ? "interrupted"
        : packet.result,
  });
}

/**
 * Con el taller moderno de forjamagia en uso (`demonis.fm`, sprint 26), la secuencia nativa que
 * precede a cada `YFM|confirmed` (`EmKO+`, `EcK`, `EcEF`...) no debe abrir el resultado del taller
 * nativo: el `CraftState` se crea con el `ECK3` y su ventana no se ve hasta que el jugador pasa al
 * taller nativo (`phase === "native"`). La mesa (`EMKO+`/`EMKO-`, `exchange.localMove`) sí se
 * sigue: tras cada intento el servidor vuelve a poner el objeto en ella (`modifIngredient2`,
 * `job/JobAction.java:1807`), y el nativo y la comprobación `nativeBusy` de `fmToModern` deben ver
 * la mesa real (revisión final del sprint 26, e2e `sprint26 fm native round trip`).
 */
function isModernFmNoise(state: SessionState, packet: ServerPacket): boolean {
  const fm = state.demonis.fm;
  if (fm === null || fm.phase === "native") return false;
  switch (packet.kind) {
    case "exchange.distantMove":
    case "job.craftResult":
    case "job.craftRepeat":
      return true;
    default:
      return false;
  }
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
      noRecipe: true,
      crafted: 0,
      lastRecipe: null,
      bank: bankCraftSkill(open.skillId) ? createBankCraftState() : null,
    });
  }
  const craft = state.world.craft;
  if (craft === null) return state;
  if (isModernFmNoise(state, packet)) return state;
  switch (packet.kind) {
    case "demonis.bankCraft":
      return reduceBankCraft(state, packet);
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
      return endHarvest(state, now, null);
    }
    case "info.quantity":
      return packet.actorId === me
        ? endHarvest(state, now, packet.quantity)
        : state;
    case "job.harvestEnd":
      return endHarvest(state, now, null);
    case "fight.join":
    case "fight.start":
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
