/**
 * Reducer de personaje: `ASK` (02-game/src/common/SocketManager.java:257-279). Tabla de la
 * máquina de fases del sprint 04.
 */

import { itemFromFields, type PacketOf } from "@dc/protocol";

import type {
  CharacterState,
  ItemInstance,
  SessionState,
} from "../state/types";

function toCharacter(
  packet: PacketOf<"char.selected">,
  restrictions: number,
): CharacterState {
  return {
    id: packet.id,
    name: packet.name,
    level: packet.level,
    classId: packet.classId,
    sex: packet.sex,
    gfx: packet.gfx,
    colors: [packet.colors[0], packet.colors[1], packet.colors[2]],
    itemsWire: packet.items.map((item) => ({ ...item })),
    restrictions,
  };
}

/** El campo 10 de `ASK` es el inventario completo (sprint 20 T4). */
function withInventory(
  state: SessionState,
  packet: PacketOf<"char.selected">,
): SessionState {
  const items = new Map(
    packet.items.map((wire) => {
      let item: ItemInstance;
      try {
        item = itemFromFields(wire);
      } catch {
        // Efectos que el protocolo no sabe leer: el objeto entra igual, sin efectos.
        item = itemFromFields({ ...wire, effects: "" });
      }
      return [item.guid, item] as const;
    }),
  );
  return { ...state, inventory: { ...state.inventory, items } };
}

export function reduceCharacter(
  state: SessionState,
  packet: PacketOf<"char.selected">,
): SessionState {
  // `AR` llega después de `ASK` en la misma entrada al mundo (Player.java:2428); un `ASK` en
  // el mundo (modo una ventana) conserva las restricciones que ya había.
  const character = toCharacter(packet, state.character?.restrictions ?? 0);
  switch (state.phase) {
    // `serverPick`: personaje aún en pelea, el game contesta `ASK` sin `ALK`
    // (02-game/src/game/GameClient.java:2103-2115).
    case "serverPick":
    case "charPick":
    case "entering":
      return withInventory({ ...state, phase: "entering", character }, packet);
    // Modo una ventana: el servidor devuelve la interfaz al maestro
    // (02-game/src/fight/Fight.java:1988-2013).
    case "world":
      return withInventory({ ...state, character }, packet);
    default:
      return state;
  }
}

/**
 * `AR`: restricciones del personaje (02-game/src/common/SocketManager.java:299-303). El servidor
 * manda `AR3K` antes de `ASK` a los transformados y `AR6bk` después de `ASK` siempre
 * (client/Player.java:2391,2428): sin personaje se ignora y gana el último, como en el cliente.
 */
export function reduceRestrictions(
  state: SessionState,
  packet: PacketOf<"account.restrictions">,
): SessionState {
  if (state.character === null) return state;
  if (state.character.restrictions === packet.value) return state;
  return {
    ...state,
    character: { ...state.character, restrictions: packet.value },
  };
}
