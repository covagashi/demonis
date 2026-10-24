/**
 * Estado y reducer de la doble clase de Demonis (sprint 28 T2). Fuente: `game/GameClient.java:482-535`
 * y `feature/dualclass/DualClassManager.java` (relativas a `02-game/src/`); formatos reales en
 * `sprints/reports/sprint-28-t1.md` y goldens en `fixtures/golden/demonis/dualclass-*`.
 *
 * `DemonisState.dualClass` es `null` hasta el primer `YDC` (el servidor solo lo manda como
 * respuesta a `YDQ`, `YDS` y `YDR`; lo pide la UI con la intención `dualClassQuery`). `YDC` llega
 * siempre el último de cada petición, también tras un rechazo, así que limpia `pending`.
 *
 * Los rechazos del servidor llegan como `cs` justo antes de ese `YDC`
 * (`DualClassManager.kt:44,49,73,79`, en español y francés mezclados): mientras haya una petición
 * pendiente, un `cs` que empiece por «Doble clase», «Clase doble» o «Double classe» y que no sea
 * la confirmación de éxito («Double classe active» / «Double classe supprimee») se guarda como
 * `error`. `error` se limpia al enviar una petición, con una confirmación y con el siguiente
 * `YDC` que cambie algo (principal, secundaria o lista permitida).
 */

import type { ServerPacket } from "@dc/protocol";

import type { SessionState } from "./types";

export interface DualClassState {
  /** Clase principal del personaje. */
  primary: number;
  /** Clase secundaria; 0 = ninguna. */
  secondary: number;
  /** Clases que se pueden elegir como secundaria (vacía si la función está desactivada). */
  allowed: readonly number[];
  /** Petición enviada y sin su `YDC` todavía. */
  pending: "choose" | "remove" | null;
  /** Último rechazo del servidor por `cs` (texto sin etiquetas), `null` si no hay. */
  error: string | null;
}

const SUCCESS_RE = /^Double classe (active|supprimee)\b/;
const DUAL_RE = /^(Doble clase|Clase doble|Double classe)\b/;

function plainText(html: string): string {
  return html.replace(/<[^>]*>/g, "").trim();
}

/** Texto de rechazo de doble clase dentro de un `cs`, o `null` si no lo es. */
function rejection(html: string): string | null {
  const text = plainText(html);
  return DUAL_RE.test(text) && !SUCCESS_RE.test(text) ? text : null;
}

function withDualClass(
  state: SessionState,
  dualClass: DualClassState | null,
): SessionState {
  return { ...state, demonis: { ...state.demonis, dualClass } };
}

const sameList = (a: readonly number[], b: readonly number[]): boolean =>
  a.length === b.length && a.every((id, i) => id === b[i]);

/** Reducer de `YDC` y de los `cs` de rechazo. Se aplica después del reducer principal. */
export function reduceDualClass(
  state: SessionState,
  packet: ServerPacket,
): SessionState {
  const current = state.demonis.dualClass;
  switch (packet.kind) {
    case "char.selected":
      return current === null ? state : withDualClass(state, null);
    case "chat.server": {
      if (current === null || current.pending === null) return state;
      if (SUCCESS_RE.test(plainText(packet.html))) {
        return current.error === null
          ? state
          : withDualClass(state, { ...current, error: null });
      }
      const error = rejection(packet.html);
      return error === null || error === current.error
        ? state
        : withDualClass(state, { ...current, error });
    }
    case "demonis.dualClass": {
      const changed =
        current === null ||
        current.primary !== packet.primary ||
        current.secondary !== packet.secondary ||
        !sameList(current.allowed, packet.allowed);
      return withDualClass(state, {
        primary: packet.primary,
        secondary: packet.secondary,
        allowed: packet.allowed,
        pending: null,
        error: changed ? null : (current?.error ?? null),
      });
    }
    default:
      return state;
  }
}
