/**
 * Intenciones del taller de artesanía (sprint 24 T3). Fuentes relativas a `02-game/src/`:
 * `EMO+`/`EMO-` (`game/GameClient.java:4846-4886`), `EK` (`:3744-3756`), `EMR`/`EMr`
 * (`:4870-4882`) y `EL` (`:4006-4010`). Los guids van en decimal en el cable; el inventario ya
 * guarda el guid como número. Demonis no exige herramienta (`DemonisJobs.TOOLLESS`).
 */

import { out } from "@dc/protocol";

import { matchRecipe } from "../craft/recipes";
import { EMPTY_LANG, type LangData } from "../lang/types";
import type { CraftState } from "../state/craft";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  AddIngredientIntent,
  CraftNowIntent,
  CraftRepeatIntent,
  DecraftIntent,
  IntentOutcome,
  RemoveIngredientIntent,
  ReplayLastCraftIntent,
  StopRepeatIntent,
} from "./types";

/** Serie máxima de `EMR<n>` (sprint 24 T3). */
export const CRAFT_REPEAT_MAX = 999;

function send(state: SessionState, line: string): IntentOutcome {
  return { result: { ok: true }, state, effects: [{ type: "send", line }] };
}

/** Taller abierto y utilizable, o el motivo de rechazo. */
function open(
  state: SessionState,
): CraftState | "phase" | "fight" | "notFound" {
  if (state.phase !== "world" || state.character === null) return "phase";
  if (state.fight !== null) return "fight";
  return state.world.craft ?? "notFound";
}

const isCount = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 1;

export function addIngredientIntent(
  state: SessionState,
  intent: AddIngredientIntent,
  _now: number,
): IntentOutcome {
  const craft = open(state);
  if (typeof craft === "string") return refuse(state, craft);
  if (craft.repeat !== null) return refuse(state, "busy");
  const item = state.inventory.items.get(intent.guid);
  if (item === undefined) return refuse(state, "notFound");
  if (item.position !== -1) return refuse(state, "invalid");
  const onTable = craft.ingredients.get(intent.guid) ?? 0;
  if (!isCount(intent.quantity) || intent.quantity > item.quantity - onTable) {
    return refuse(state, "invalid");
  }
  // Más pilas distintas que casillas: el servidor lo ignora, se rechaza antes.
  if (
    !craft.ingredients.has(intent.guid) &&
    craft.ingredients.size >= craft.slots
  ) {
    return refuse(state, "limit");
  }
  return send(state, out.exchange.addItem(intent.guid, intent.quantity));
}

export function removeIngredientIntent(
  state: SessionState,
  intent: RemoveIngredientIntent,
  _now: number,
): IntentOutcome {
  const craft = open(state);
  if (typeof craft === "string") return refuse(state, craft);
  if (craft.repeat !== null) return refuse(state, "busy");
  const onTable = craft.ingredients.get(intent.guid);
  if (onTable === undefined) return refuse(state, "notFound");
  if (!isCount(intent.quantity) || intent.quantity > onTable) {
    return refuse(state, "invalid");
  }
  return send(state, out.exchange.removeItem(intent.guid, intent.quantity));
}

/** Si la mesa no coincide con ninguna receta del lang (sin lang, siempre). Ver `reduceCraftResult`. */
function tableHasNoRecipe(craft: CraftState, lang: LangData): boolean {
  const byTemplate = new Map<number, number>();
  for (const [guid, qty] of craft.ingredients) {
    const template = craft.templates.get(guid);
    if (template === undefined) return true;
    byTemplate.set(template, (byTemplate.get(template) ?? 0) + qty);
  }
  return matchRecipe(byTemplate, lang, craft.skillId) === null;
}

function withNoRecipe(
  outcome: IntentOutcome,
  craft: CraftState,
  lang: LangData,
): IntentOutcome {
  return {
    ...outcome,
    state: {
      ...outcome.state,
      world: {
        ...outcome.state.world,
        craft: { ...craft, noRecipe: tableHasNoRecipe(craft, lang) },
      },
    },
  };
}

/** `EK`: sin ingredientes se rechaza en local. */
export function craftIntent(
  state: SessionState,
  _intent: CraftNowIntent,
  _now: number,
  lang: LangData = EMPTY_LANG,
): IntentOutcome {
  const craft = open(state);
  if (typeof craft === "string") return refuse(state, craft);
  if (craft.ingredients.size === 0) return refuse(state, "invalid");
  if (craft.repeat !== null) return refuse(state, "busy");
  return withNoRecipe(send(state, out.exchange.ready()), craft, lang);
}

export function craftRepeatIntent(
  state: SessionState,
  intent: CraftRepeatIntent,
  _now: number,
  lang: LangData = EMPTY_LANG,
): IntentOutcome {
  const craft = open(state);
  if (typeof craft === "string") return refuse(state, craft);
  if (craft.ingredients.size === 0) return refuse(state, "invalid");
  if (!isCount(intent.times) || intent.times > CRAFT_REPEAT_MAX) {
    return refuse(state, "invalid");
  }
  if (craft.repeat !== null) return refuse(state, "busy");
  const sent = send(state, out.job.craftRepeat(intent.times));
  return {
    ...sent,
    state: {
      ...state,
      world: {
        ...state.world,
        craft: {
          ...craft,
          pendingRepeat: intent.times,
          noRecipe: tableHasNoRecipe(craft, lang),
        },
      },
    },
  };
}

export function stopRepeatIntent(
  state: SessionState,
  _intent: StopRepeatIntent,
  _now: number,
): IntentOutcome {
  const craft = open(state);
  if (typeof craft === "string") return refuse(state, craft);
  if (craft.repeat === null && craft.pendingRepeat === null) {
    return refuse(state, "invalid");
  }
  return send(state, out.job.stopRepeat());
}

/** `EL`: solo si ya hubo una fabricación correcta en este taller. */
export function replayLastCraftIntent(
  state: SessionState,
  _intent: ReplayLastCraftIntent,
  _now: number,
): IntentOutcome {
  const craft = open(state);
  if (typeof craft === "string") return refuse(state, craft);
  if (craft.lastRecipe === null) return refuse(state, "invalid");
  if (craft.repeat !== null) return refuse(state, "busy");
  return send(state, out.job.replay());
}

/** Skill del triturador (`area/map/GameCase.java:1295-1299`). */
const DECRAFT_SKILL = 181;

/**
 * Triturador (sprint 48, H48): `EMO+<guid>|<n>` por cada objeto y `EK` en la misma tanda, como
 * `Decraft.doRecycle` del Flash (`movementItems` y `ready`). Solo con el taller de la skill 181 vacío;
 * cada objeto, de la bolsa y sin pasar de sus unidades; como mucho tantos objetos como casillas.
 */
export function decraftIntent(
  state: SessionState,
  intent: DecraftIntent,
  _now: number,
): IntentOutcome {
  const craft = open(state);
  if (typeof craft === "string") return refuse(state, craft);
  if (craft.skillId !== DECRAFT_SKILL) return refuse(state, "invalid");
  if (craft.ingredients.size > 0 || craft.repeat !== null) {
    return refuse(state, "busy");
  }
  const { items } = intent;
  if (items.length === 0 || items.length > craft.slots) {
    return refuse(state, "invalid");
  }
  const seen = new Set<number>();
  for (const { guid, quantity } of items) {
    const item = state.inventory.items.get(guid);
    if (item === undefined) return refuse(state, "notFound");
    if (
      seen.has(guid) ||
      item.position !== -1 ||
      !isCount(quantity) ||
      quantity > item.quantity
    ) {
      return refuse(state, "invalid");
    }
    seen.add(guid);
  }
  return {
    result: { ok: true },
    state,
    effects: [
      ...items.map(({ guid, quantity }) => ({
        type: "send" as const,
        line: out.exchange.addItem(guid, quantity),
      })),
      { type: "send" as const, line: out.exchange.ready() },
    ],
  };
}
