/**
 * Intenciones del inventario (sprint 21 T3): `equipItem` y `unequipItem` y `moveItem` -> `OM`,
 * `destroyItem` -> `Od`, `dropItem` -> `OD`, `useItem` -> `OU`
 * (`02-game/src/game/GameClient.java:8556-8610,8672,8713,8772,9332`). Reglas locales: posición
 * permitida por `lang.items.I.ss`, nivel del personaje, nada en pelea salvo `useItem` y cantidad
 * entre 1 y la del objeto. Si fallan no se envía nada.
 */

import { out } from "@dc/protocol";

import type { LangData } from "../lang/types";
import { checkEquip } from "../rules/equipment";
import type { ItemInstance, SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  DestroyItemIntent,
  DropItemIntent,
  EquipItemIntent,
  IntentFailure,
  IntentOutcome,
  MoveItemIntent,
  ObviIntent,
  UnequipItemIntent,
  UseItemIntent,
} from "./types";

function gate(state: SessionState, allowFight: boolean): IntentFailure | null {
  if (state.phase !== "world" || state.character === null) return "phase";
  if (!allowFight && state.fight !== null) return "fight";
  return null;
}

function send(state: SessionState, line: string): IntentOutcome {
  return { result: { ok: true }, state, effects: [{ type: "send", line }] };
}

function validQuantity(item: ItemInstance, quantity: number): boolean {
  return (
    Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= item.quantity
  );
}

function move(
  state: SessionState,
  guid: number,
  position: number,
  quantity: number | undefined,
  lang: LangData,
): IntentOutcome {
  const blocked = gate(state, false);
  if (blocked !== null) return refuse(state, blocked);
  const item = state.inventory.items.get(guid);
  if (item === undefined) return refuse(state, "notFound");
  if (!Number.isSafeInteger(position) || position < -1) {
    return refuse(state, "slot");
  }
  if (quantity !== undefined && !validQuantity(item, quantity)) {
    return refuse(state, "invalid");
  }
  const check = checkEquip(
    lang,
    item.templateId,
    position,
    state.character?.level ?? 0,
  );
  if (!check.ok) return refuse(state, check.reason);
  return send(state, out.item.move(guid, position, quantity));
}

export function equipItemIntent(
  state: SessionState,
  intent: EquipItemIntent,
  _now: number,
  lang: LangData,
): IntentOutcome {
  if (intent.position < 0) return refuse(state, "slot");
  return move(state, intent.guid, intent.position, undefined, lang);
}

export function unequipItemIntent(
  state: SessionState,
  intent: UnequipItemIntent,
  _now: number,
  lang: LangData,
): IntentOutcome {
  const item = state.inventory.items.get(intent.guid);
  if (item !== undefined && item.position === -1) {
    return refuse(state, "invalid");
  }
  return move(state, intent.guid, -1, undefined, lang);
}

export function moveItemIntent(
  state: SessionState,
  intent: MoveItemIntent,
  _now: number,
  lang: LangData,
): IntentOutcome {
  return move(state, intent.guid, intent.position, intent.quantity, lang);
}

export function destroyItemIntent(
  state: SessionState,
  intent: DestroyItemIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state, false);
  if (blocked !== null) return refuse(state, blocked);
  const item = state.inventory.items.get(intent.guid);
  if (item === undefined) return refuse(state, "notFound");
  if (!validQuantity(item, intent.quantity)) return refuse(state, "invalid");
  return send(state, out.item.destroy(intent.guid, intent.quantity));
}

export function dropItemIntent(
  state: SessionState,
  intent: DropItemIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state, false);
  if (blocked !== null) return refuse(state, blocked);
  const item = state.inventory.items.get(intent.guid);
  if (item === undefined) return refuse(state, "notFound");
  if (!validQuantity(item, intent.quantity)) return refuse(state, "invalid");
  return send(state, out.item.drop(intent.guid, intent.quantity));
}

export function useItemIntent(
  state: SessionState,
  intent: UseItemIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state, true);
  if (blocked !== null) return refuse(state, blocked);
  const item = state.inventory.items.get(intent.guid);
  if (item === undefined) return refuse(state, "notFound");
  if (!validQuantity(item, intent.quantity)) return refuse(state, "invalid");
  return send(
    state,
    out.item.use(intent.guid, intent.targetId, intent.cell, intent.quantity),
  );
}

/** Efecto 970: el objeto lleva un objeto vivo asociado (`objects/GameObject.java`). */
export function isLivingItem(item: {
  effects: readonly { id: number }[];
}): boolean {
  return item.effects.some((e) => e.id === 970);
}

/**
 * `Ox`/`Of`/`Os` (sprint 47, H38): solo con objetos vivos, fuera de pelea. `Ol` (sprint 53) sirve
 * para cualquier objeto de la bolsa o equipado (`game/GameClient.java:816-834`).
 */
export function obviIntent(
  state: SessionState,
  intent: ObviIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state, false);
  if (blocked !== null) return refuse(state, blocked);
  if (state.fight !== null) return refuse(state, "fight");
  const item = state.inventory.items.get(intent.guid);
  if (item === undefined) return refuse(state, "notFound");
  if (intent.action === "link") return send(state, out.item.link(item.guid));
  if (!isLivingItem(item)) return refuse(state, "invalid");
  const pos = item.position;
  if (intent.action === "dissociate") {
    return send(state, out.item.obviDissociate(item.guid, pos));
  }
  if (intent.action === "feed") {
    const victim =
      intent.victimGuid === undefined
        ? undefined
        : state.inventory.items.get(intent.victimGuid);
    if (victim === undefined || victim.guid === item.guid) {
      return refuse(state, "invalid");
    }
    return send(state, out.item.obviFeed(item.guid, pos, victim.guid));
  }
  const skin = intent.skin ?? 0;
  if (!Number.isSafeInteger(skin) || skin < 1) return refuse(state, "invalid");
  return send(state, out.item.obviSkin(item.guid, pos, skin));
}
