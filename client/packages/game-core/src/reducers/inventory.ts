/**
 * Reducers del inventario (sprint 20 T4, nombres del sprint 21): `OAKO`, `OCO`, `OR`, `OQ`, `OM`.
 * `Ow` es `inventory.pods` (`reducers/hud.ts`). El guid del mapa es el número del inventario:
 * hex en `ASK`/`OAKO`/`OCO` y decimal en `OR`/`OQ`/`OM`, ya convertidos por el protocolo.
 */

import type { PacketOf } from "@dc/protocol";

import type { ItemInstance, SessionState } from "../state/types";

function withItems(
  state: SessionState,
  items: ReadonlyMap<number, ItemInstance>,
): SessionState {
  return { ...state, inventory: { ...state.inventory, items } };
}

/** `OAKO` y `OCO`: el objeto entra (o sustituye al de su guid). */
export function reduceItemSet(
  state: SessionState,
  packet: PacketOf<"item.add"> | PacketOf<"item.change">,
): SessionState {
  const items = new Map(state.inventory.items);
  items.set(packet.item.guid, packet.item);
  return withItems(state, items);
}

export function reduceItemRemove(
  state: SessionState,
  packet: PacketOf<"item.remove">,
): SessionState {
  if (!state.inventory.items.has(packet.guid)) return state;
  const items = new Map(state.inventory.items);
  items.delete(packet.guid);
  return withItems(state, items);
}

export function reduceItemQuantity(
  state: SessionState,
  packet: PacketOf<"item.quantity">,
): SessionState {
  const item = state.inventory.items.get(packet.guid);
  if (item === undefined) return state;
  const items = new Map(state.inventory.items);
  items.set(packet.guid, { ...item, quantity: packet.quantity });
  return withItems(state, items);
}

export function reduceItemMove(
  state: SessionState,
  packet: PacketOf<"item.move">,
): SessionState {
  const item = state.inventory.items.get(packet.guid);
  if (item === undefined) return state;
  const items = new Map(state.inventory.items);
  items.set(packet.guid, { ...item, position: packet.position });
  return withItems(state, items);
}
