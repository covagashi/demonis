/**
 * Regla de apertura de la ventana Gladiatrool (sprint 29 T10, pregunta abierta 4, INFERIDA: no
 * hay captura del loader Flash). Un `YGS` abre la ventana si:
 *
 * 1. en los 5 s anteriores la sesión envió `DR<pregunta>|53000` (respuesta «ver» que el servidor
 *    añade a los PNJ 1455 y 405, `GladiaDialogs.java:11-24`) o cualquier `YGA|…`, o
 * 2. llega con una partida activa (`run.phase` READY, FIGHT o SHOP) y el jugador no cerró la
 *    ventana a mano durante esa partida (`run.id`).
 *
 * El núcleo guarda el instante del último envío que cuenta (`triggerAt`, lo anota la sesión con
 * `noteGladiaOpenTriggers` tras cada intención aceptada) y, con cada `YGS`, sube `seq` y decide
 * `requested` con el reloj del paquete. El cierre a mano es estado de interfaz: lo guarda el host
 * de la ventana y se lo pasa a `shouldOpenGladiatrool`.
 */

import type { GladiaPhase, GladiaRun, ServerPacket } from "@dc/protocol";

import type { SessionState } from "./types";

/** Ventana de tiempo entre el envío y el `YGS` que abre la ventana. */
export const GLADIA_OPEN_TRIGGER_MS = 5000;

/** Fases en las que la partida sigue viva (`GladiaState.Phase`). */
const ACTIVE_PHASES: ReadonlySet<GladiaPhase> = new Set<GladiaPhase>([
  "READY",
  "FIGHT",
  "SHOP",
]);

export interface GladiatroolOpenState {
  /** `now` del último `DR…|53000` o `YGA|…` enviado; `null` si no hubo ninguno. */
  readonly triggerAt: number | null;
  /** Cuenta de `YGS` recibidos por la sesión (0 antes del primero; no se reinicia). */
  readonly seq: number;
  /** El último `YGS` llegó como máximo 5 s después de un envío que cuenta. */
  readonly requested: boolean;
}

export function createGladiatroolOpenState(): GladiatroolOpenState {
  return { triggerAt: null, seq: 0, requested: false };
}

const DR_VIEW = /^DR\d+\|53000$/;

/** `true` para las líneas C→S que piden abrir la ventana con el siguiente `YGS`. */
export function isGladiaOpenTrigger(line: string): boolean {
  return line.startsWith("YGA|") || DR_VIEW.test(line);
}

function withOpen(
  state: SessionState,
  gladiatroolOpen: GladiatroolOpenState,
): SessionState {
  return { ...state, demonis: { ...state.demonis, gladiatroolOpen } };
}

/** Anota `now` si alguna de las líneas enviadas cuenta para la regla; si no, devuelve `state`. */
export function noteGladiaOpenTriggers(
  state: SessionState,
  lines: readonly string[],
  now: number,
): SessionState {
  if (!lines.some(isGladiaOpenTrigger)) return state;
  return withOpen(state, { ...state.demonis.gladiatroolOpen, triggerAt: now });
}

/** `YGS` sube `seq` y fija `requested`; `char.selected` olvida el envío pendiente. */
export function reduceGladiatroolOpen(
  state: SessionState,
  packet: ServerPacket,
  now: number,
): SessionState {
  const current = state.demonis.gladiatroolOpen;
  switch (packet.kind) {
    case "char.selected":
      // `seq` no vuelve a 0: el host distingue cada `YGS` de la sesión por su número.
      return current.triggerAt === null && !current.requested
        ? state
        : withOpen(state, { ...current, triggerAt: null, requested: false });
    case "demonis.gladiaState": {
      const at = current.triggerAt;
      const requested =
        at !== null && now >= at && now - at <= GLADIA_OPEN_TRIGGER_MS;
      return withOpen(state, { ...current, seq: current.seq + 1, requested });
    }
    default:
      return state;
  }
}

/** Partida viva (READY, FIGHT o SHOP). */
export function isGladiaRunActive(run: GladiaRun | null | undefined): boolean {
  return run != null && ACTIVE_PHASES.has(run.phase);
}

/**
 * Decisión para el último `YGS` (`open.seq > 0`). `closedRunId` es el `run.id` de la partida en
 * la que el jugador cerró la ventana a mano (o `null`).
 */
export function shouldOpenGladiatrool(
  open: GladiatroolOpenState,
  run: GladiaRun | null | undefined,
  closedRunId: string | null,
): boolean {
  if (open.seq === 0) return false;
  if (open.requested) return true;
  return isGladiaRunActive(run) && run?.id !== closedRunId;
}
