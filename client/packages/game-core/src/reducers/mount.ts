/**
 * Reducers de montura y cercado (sprint 24 T4): `Re`, `Rd`, `Rr`, `Rx`, `Rn`, `Rp`, `RD`, `Rv`,
 * `ECK16`, `Ee` y `Ef`. Fuentes relativas a `02-game/src/`: `common/SocketManager.java:247-255,
 * 676-680,1983-2003,2068-2100`, `client/Player.java:4804-4870`.
 */

import type { Mount, PacketOf } from "@dc/protocol";

import type { ParkInfo } from "../state/mount";
import type { SessionState } from "../state/types";

function withMount(
  state: SessionState,
  patch: Partial<SessionState["world"]["mount"]>,
): SessionState {
  return {
    ...state,
    world: { ...state.world, mount: { ...state.world.mount, ...patch } },
  };
}

function withPark(state: SessionState, park: ParkInfo | null): SessionState {
  return { ...state, world: { ...state.world, park } };
}

/** Cercado vacío del mapa actual para cuando llega `ECK16`/`RD` sin `Rp` previo. */
function blankPark(state: SessionState, mapId?: number): ParkInfo {
  return {
    mapId: mapId ?? state.map?.id ?? -1,
    owner: 0,
    price: 0,
    size: 0,
    maxObjects: 0,
    guild: null,
    stable: [],
    paddock: [],
    saleDialog: null,
  };
}

export function reduceMountEquipped(
  state: SessionState,
  packet: PacketOf<"mount.equipped">,
): SessionState {
  if (packet.error) return state;
  return packet.mount === null
    ? withMount(state, { equipped: null, riding: false })
    : withMount(state, { equipped: packet.mount });
}

export function reduceMountDescription(
  state: SessionState,
  packet: PacketOf<"mount.description">,
): SessionState {
  return withMount(state, { lastDescription: packet.mount });
}

export function reduceMountRide(
  state: SessionState,
  packet: PacketOf<"mount.ride">,
): SessionState {
  return withMount(state, { riding: packet.riding });
}

export function reduceMountXp(
  state: SessionState,
  packet: PacketOf<"mount.xp">,
): SessionState {
  return withMount(state, { xpShare: packet.percent });
}

export function reduceMountName(
  state: SessionState,
  packet: PacketOf<"mount.name">,
): SessionState {
  const equipped = state.world.mount.equipped;
  return equipped === null
    ? state
    : withMount(state, { equipped: { ...equipped, name: packet.name } });
}

export function reduceMountPark(
  state: SessionState,
  packet: PacketOf<"mount.park">,
): SessionState {
  const previous = state.world.park;
  const keep = previous !== null && previous.mapId === packet.mapId;
  return withPark(state, {
    mapId: packet.mapId,
    owner: packet.owner,
    price: packet.price,
    size: packet.size,
    maxObjects: packet.maxObjects,
    guild: packet.guild,
    stable: keep ? previous.stable : [],
    paddock: keep ? previous.paddock : [],
    saleDialog: keep ? previous.saleDialog : null,
  });
}

export function reduceMountParkSale(
  state: SessionState,
  packet: PacketOf<"mount.parkSale">,
): SessionState {
  const park = state.world.park ?? blankPark(state, packet.mapId);
  return withPark(state, {
    ...park,
    saleDialog: { mapId: packet.mapId, price: packet.price },
  });
}

export function reduceMountParkClose(state: SessionState): SessionState {
  const park = state.world.park;
  return park === null || park.saleDialog === null
    ? state
    : withPark(state, { ...park, saleDialog: null });
}

/** `ECK16|<establo>~<cercado>`: sustituye las dos listas. */
export function reduceParkCreate(
  state: SessionState,
  packet: PacketOf<"exchange.create">,
): SessionState {
  if (packet.mounts === undefined) return state;
  const park = state.world.park ?? blankPark(state);
  return withPark(state, {
    ...park,
    stable: packet.mounts.stable,
    paddock: packet.mounts.paddock,
  });
}

function without(list: readonly Mount[], id: number): Mount[] {
  return list.filter((m) => m.id !== id);
}

function upsert(list: readonly Mount[], mount: Mount): Mount[] {
  const index = list.findIndex((m) => m.id === mount.id);
  if (index < 0) return [...list, mount];
  return list.map((m, i) => (i === index ? mount : m));
}

/** `Ee+` y `Ee~` añaden (o actualizan) en el establo; `Ee-<id>` quita. */
export function reduceStableMove(
  state: SessionState,
  packet: PacketOf<"exchange.stableMove">,
): SessionState {
  const park = state.world.park ?? blankPark(state);
  const stable =
    packet.op === "remove"
      ? without(park.stable, packet.id)
      : upsert(park.stable, packet.mount);
  return withPark(state, { ...park, stable });
}

/** `Ef+<montura>` entra en el cercado; `Ef-<id>` sale. */
export function reduceParkMove(
  state: SessionState,
  packet: PacketOf<"exchange.parkMove">,
): SessionState {
  const park = state.world.park ?? blankPark(state);
  const paddock =
    packet.op === "remove"
      ? without(park.paddock, packet.id)
      : upsert(park.paddock, packet.mount);
  return withPark(state, { ...park, paddock });
}

/** Cada `GDM` vacía el cercado: el `Rp` del mapa nuevo llega después. */
export function clearParkOnNewMap(state: SessionState): SessionState {
  return state.world.park === null ? state : withPark(state, null);
}
