/**
 * Hora del servidor (sprint 30, T8; `docs/daynight.md`). Demonis manda `BT<ms>` solo como respuesta
 * a `BD` (`02-game/src/game/GameClient.java:2255-2261`); el Flash lo guarda en
 * `Basics.onReferenceTime` (`dofus/aks/Basics.as:465-469`). Aquí se guarda el desfase respecto al
 * `Clock` de la sesión, para saber la hora del servidor en cualquier momento. El `BD` lo pide la
 * intención `requestServerTime` (la manda el mundo de la app, no la sesión sola: el bot y las
 * réplicas no cambian lo que envían).
 */

import type { ServerPacket } from "@dc/protocol";

import type { SessionState } from "./types";

/** Plazo para repetir un `BD` sin respuesta (`getTimer() - lastDateUpdate > 60000`, `Account.as:1146`). */
export const DATE_REQUEST_INTERVAL_MS = 60_000;

export interface ServerTimeState {
  /** `BT - Clock.now()` al recibirlo; `null` hasta el primer `BT`. */
  offsetMs: number | null;
  /** `Clock.now()` del último `BD` pedido; `null` si ninguno. */
  requestedAt: number | null;
}

export function createServerTimeState(): ServerTimeState {
  return { offsetMs: null, requestedAt: null };
}

/** Hora del servidor (la escala de `BT`) en el instante `clockNow` del `Clock`; `null` sin `BT`. */
export function serverNow(
  state: SessionState,
  clockNow: number,
): number | null {
  const offset = state.world.serverTime.offsetMs;
  return offset === null ? null : clockNow + offset;
}

/** Hace falta pedir `BD`: sin `BT` y sin otra petición de menos de 60 s. */
export function serverTimeRequestDue(
  state: SessionState,
  now: number,
): boolean {
  const { offsetMs, requestedAt } = state.world.serverTime;
  return (
    offsetMs === null &&
    (requestedAt === null || now - requestedAt > DATE_REQUEST_INTERVAL_MS)
  );
}

export function withServerTime(
  state: SessionState,
  serverTime: ServerTimeState,
): SessionState {
  return { ...state, world: { ...state.world, serverTime } };
}

/** `BT` guarda el desfase con el `Clock` (un `BT` nuevo sustituye al anterior). */
export function reduceServerTime(
  state: SessionState,
  packet: ServerPacket,
  now: number,
): SessionState {
  if (packet.kind !== "basic.serverTime") return state;
  return withServerTime(state, {
    ...state.world.serverTime,
    offsetMs: packet.ms - now,
  });
}
