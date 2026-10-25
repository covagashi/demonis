/**
 * Estado y reducer de Gladiatrool (sprint 29 T6). Fuente: `feature/gladiatrool/GladiaProtocol.java`
 * y `GladiaRuntime.java:136, 400-420, 528-545` (relativas a `02-game/src/`); formatos reales en
 * `sprints/reports/sprint-29-t1.md` y goldens `fixtures/golden/demonis/gladia-*`.
 *
 * - `YGS` reemplaza la vista, cierra la espera (`awaiting = null`, lo que abre la puerta de salida
 *   de la sesión, `session/outboundGate.ts`) y borra `lastError`.
 * - Un `cs` que empieza por «Gladiatrool : » (comparado sin etiquetas HTML) es un error sin
 *   transacción: se guarda en `lastCs` y también cierra la espera.
 * - Un `BN` que el cliente no esperaba, con partida en curso y la puerta abierta, indica una
 *   transacción pendiente del servidor que el cliente no conoce: deja una espera `unexpectedBn`
 *   (la sesión envía `YGA|view`, ver `autoReplies`).
 * - Revisión T6: el `cs` «Gladiatrool : Resultado SQL incierto…» (`GladiaStore.Uncertain`) no es
 *   un error sin transacción: el servidor deja la transacción pendiente
 *   (`GladiaRuntime.java:191`) y responde `BN` a todo salvo `YGA|view`. Abre (o mantiene) una
 *   espera `server-pending`. Mientras la espera la abrió el servidor (`unexpected-bn` o
 *   `server-pending`), solo un `YGS` la cierra: un `cs` de error es la vista que no logró
 *   confirmar.
 * - `char.selected` y la vuelta al login reinician el estado.
 */

import type { GladiaView, ServerPacket } from "@dc/protocol";

import type { SessionState } from "./types";

/** Transacción enviada que el servidor aún no ha confirmado con un `YGS`. */
export interface GladiatroolAwaiting {
  requestId: string;
  action: string;
  /** `now` del envío (o de la detección del `BN` inesperado). */
  sentAt: number;
}

export interface GladiatroolState {
  /** Última vista recibida (`YGS`); `null` hasta la primera. */
  view: GladiaView | null;
  awaiting: GladiatroolAwaiting | null;
  /** Fallo local: `"timeout"` si agotó los 5 reintentos de `YGA|view`. */
  lastError: string | null;
  /** Último `cs` «Gladiatrool : …» sin etiquetas HTML (texto del servidor, en francés). */
  lastCs: string | null;
}

export const GLADIATROOL_CS_PREFIX = "Gladiatrool : ";
/** `requestId` de la espera abierta por un `BN` inesperado (no es un id de petición real). */
export const UNEXPECTED_BN_REQUEST_ID = "unexpected-bn";
/** `requestId` de la espera abierta por un `cs` de resultado SQL incierto. */
export const SERVER_PENDING_REQUEST_ID = "server-pending";
/**
 * Un `BN` que llega hasta este tiempo después de un envío de chat lo explica el chat: los
 * comandos `.xxx` contestan `BN` (`game/handler/BasicsPackets.kt:116-118`).
 */
export const CHAT_BN_WINDOW_MS = 2000;
/** Fases con partida en curso (`GladiaState.Run.active()`); tras salir, `run` sigue en la vista. */
const ACTIVE_RUN_PHASES: readonly string[] = ["READY", "FIGHT", "SHOP"];
/** `GladiaStore.Uncertain`: `GladiaStore.java:27` (francés) y `GladiaStore.kt:38` (español). */
const UNCERTAIN_RE = /SQL (incierto|incertain)/i;

/** Esperas que abrió el servidor y no una acción del cliente: solo las cierra un `YGS`. */
export function isServerPendingAwaiting(
  awaiting: GladiatroolAwaiting | null,
): boolean {
  return (
    awaiting !== null &&
    (awaiting.requestId === UNEXPECTED_BN_REQUEST_ID ||
      awaiting.requestId === SERVER_PENDING_REQUEST_ID)
  );
}

export function createGladiatroolState(): GladiatroolState {
  return { view: null, awaiting: null, lastError: null, lastCs: null };
}

/** Quita etiquetas HTML (`<font color=...>`) y espacios de los extremos. */
export function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, "").trim();
}

/** `cs` de error de Gladiatrool: devuelve el texto sin etiquetas o `null` si es otro `cs`. */
export function gladiatroolErrorText(html: string): string | null {
  const text = stripHtml(html);
  return text.startsWith(GLADIATROOL_CS_PREFIX) ? text : null;
}

function withGladia(
  state: SessionState,
  gladiatrool: GladiatroolState,
): SessionState {
  return { ...state, demonis: { ...state.demonis, gladiatrool } };
}

/** Pone o quita la espera (usado por las intenciones y por el reloj de la sesión). */
export function setGladiaAwaiting(
  state: SessionState,
  awaiting: GladiatroolAwaiting | null,
  patch: Partial<Pick<GladiatroolState, "lastError" | "lastCs">> = {},
): SessionState {
  return withGladia(state, {
    ...state.demonis.gladiatrool,
    awaiting,
    ...patch,
  });
}

/** Tras agotar los reintentos: `lastError = "timeout"`; la espera (y la puerta) siguen. */
export function markGladiaTimeout(state: SessionState): SessionState {
  const current = state.demonis.gladiatrool;
  if (current.awaiting === null || current.lastError === "timeout") {
    return state;
  }
  return withGladia(state, { ...current, lastError: "timeout" });
}

/** Vuelve al estado inicial (sesión que se desconecta o cambia de personaje). */
export function resetGladiatrool(state: SessionState): SessionState {
  const current = state.demonis.gladiatrool;
  if (
    current.view === null &&
    current.awaiting === null &&
    current.lastError === null &&
    current.lastCs === null
  ) {
    return state;
  }
  return withGladia(state, createGladiatroolState());
}

/**
 * `BN` que el cliente no esperaba: hay partida en curso, no hay espera abierta y ningún `GKK`/`GKE`
 * ni movimiento propio lo explican (`pending.awaitingBn`, `move.status`). `prev` es el estado
 * anterior al paquete.
 */
export function isUnexpectedBn(
  prev: SessionState,
  packet: ServerPacket,
  now?: number,
): boolean {
  if (packet.kind !== "basic.noop") return false;
  const g = prev.demonis.gladiatrool;
  const run = g.view?.run;
  if (
    run === undefined ||
    !ACTIVE_RUN_PHASES.includes(run.phase) ||
    g.awaiting !== null ||
    prev.pending.awaitingBn !== 0 ||
    prev.pending.move.status === "transmitting"
  ) {
    return false;
  }
  if (now === undefined) return true;
  // Revisión T6: el `BN` de un comando de chat reciente no delata nada.
  const lastChat = Math.max(
    Number.NEGATIVE_INFINITY,
    ...Object.values(prev.chat.lastSendAt),
  );
  return now - lastChat > CHAT_BN_WINDOW_MS;
}

/** `action` de la espera abierta por un `BN` durante la entrada al mundo (ver `isEnteringBn`). */
export const ENTERING_BN_ACTION = "enteringBn";

/**
 * Revisión final del sprint 29: `BN` con el personaje ya elegido y antes de cargar el mapa. En la
 * entrada normal no llega ninguno (`ASK` a `GDK` en los goldens); el servidor solo lo manda a
 * `YSS1`/`GC1` si el personaje tiene una confirmación de Gladiatrool pendiente de una conexión
 * anterior (la espera vive en memoria y no se borra al desconectar, `GladiaRuntime.kt:243`;
 * `GameClient.java:190-194`). La sesión pide `YGA|view` y, con el `YGS`, repite la entrada.
 */
export function isEnteringBn(
  prev: SessionState,
  packet: ServerPacket,
): boolean {
  return (
    packet.kind === "basic.noop" &&
    prev.phase === "entering" &&
    prev.character !== null &&
    prev.demonis.gladiatrool.awaiting === null
  );
}

/**
 * Reducer de `YGS`, `cs` de error y `BN` inesperado. Se aplica después del reducer principal;
 * `prev` es el estado anterior al paquete (el reducer del movimiento descuenta `awaitingBn`).
 */
export function reduceGladiatrool(
  state: SessionState,
  prev: SessionState,
  packet: ServerPacket,
  now: number,
): SessionState {
  const current = state.demonis.gladiatrool;
  switch (packet.kind) {
    case "char.selected":
      return resetGladiatrool(state);
    case "demonis.gladiaState":
      return withGladia(state, {
        ...current,
        view: packet.state,
        awaiting: null,
        lastError: null,
      });
    case "chat.server": {
      const text = gladiatroolErrorText(packet.html);
      if (text === null) return state;
      if (UNCERTAIN_RE.test(text)) {
        return withGladia(state, {
          ...current,
          awaiting: {
            requestId: SERVER_PENDING_REQUEST_ID,
            action: current.awaiting?.action ?? "serverPending",
            sentAt: now,
          },
          lastCs: text,
        });
      }
      return withGladia(state, {
        ...current,
        awaiting: isServerPendingAwaiting(current.awaiting)
          ? current.awaiting
          : null,
        lastCs: text,
      });
    }
    case "basic.noop":
      if (isEnteringBn(prev, packet)) {
        return withGladia(state, {
          ...current,
          awaiting: {
            requestId: SERVER_PENDING_REQUEST_ID,
            action: ENTERING_BN_ACTION,
            sentAt: now,
          },
        });
      }
      if (!isUnexpectedBn(prev, packet, now)) return state;
      return withGladia(state, {
        ...current,
        awaiting: {
          requestId: UNEXPECTED_BN_REQUEST_ID,
          action: "unexpectedBn",
          sentAt: now,
        },
      });
    default:
      return state;
  }
}
