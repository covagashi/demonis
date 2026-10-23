/**
 * Reducers de zaap y zaapi (sprint 24 T2): `WC`, `Wc`, `WV`, `Wv`, `WUE`, el `GDM` que cierra
 * un viaje pendiente y el tiempo de espera de `WU`/`Wu`. Fuentes relativas a `02-game/src/`:
 * `common/SocketManager.java:2243-2273`, `client/Player.java:5345-5368,5637-5690,5765-5830`.
 */

import type { PacketOf } from "@dc/protocol";

import type { SessionState } from "../state/types";
import {
  ZAAP_TIMEOUT_ERROR,
  ZAAP_UNAVAILABLE_ERROR,
  type ZaapState,
} from "../state/zaap";

export function withZaap(state: SessionState, zaap: ZaapState): SessionState {
  return { ...state, world: { ...state.world, zaap } };
}

export function reduceZaapList(
  state: SessionState,
  packet: PacketOf<"zaap.list">,
): SessionState {
  // `WC` no trae el mapa actual: es el de la sesión o, si falta, el único destino de coste 0.
  const currentMapId =
    state.map?.id ?? packet.entries.find((e) => e.cost === 0)?.mapId ?? -1;
  return withZaap(state, {
    kind: "zaap",
    saveMapId: packet.saveMapId,
    currentMapId,
    entries: packet.entries.map((e) => ({ mapId: e.mapId, cost: e.cost })),
    pending: null,
    pendingAt: null,
    error: null,
  });
}

export function reduceZaapiList(
  state: SessionState,
  packet: PacketOf<"zaap.zaapiList">,
): SessionState {
  return withZaap(state, {
    kind: "zaapi",
    currentMapId: packet.currentMapId,
    entries: packet.entries.map((e) => ({ mapId: e.mapId, cost: e.price })),
    pending: null,
    pendingAt: null,
    error: null,
  });
}

/** `WV` cierra el zaap y `Wv` el zaapi; cada uno solo cierra su ventana. */
export function reduceZaapClose(
  state: SessionState,
  kind: "zaap" | "zaapi",
): SessionState {
  return state.world.zaap?.kind === kind ? withZaap(state, null) : state;
}

export function reduceZaapError(state: SessionState): SessionState {
  const zaap = state.world.zaap;
  if (zaap === null) return state;
  return withZaap(state, {
    ...zaap,
    pending: null,
    pendingAt: null,
    error: ZAAP_UNAVAILABLE_ERROR,
  });
}

/** Un `GDM` con un viaje pendiente es la respuesta del servidor: la ventana se cierra. */
export function reduceZaapMapChange(state: SessionState): SessionState {
  const zaap = state.world.zaap;
  return zaap !== null && zaap.pending !== null ? withZaap(state, null) : state;
}

/** Evento local `zaap.timeout`: solo vale si el envío que lo programó sigue pendiente. */
export function reduceZaapTimeout(
  state: SessionState,
  pendingAt: number,
): SessionState {
  const zaap = state.world.zaap;
  if (zaap === null || zaap.pending === null || zaap.pendingAt !== pendingAt) {
    return state;
  }
  return withZaap(state, {
    ...zaap,
    pending: null,
    pendingAt: null,
    error: ZAAP_TIMEOUT_ERROR,
  });
}
