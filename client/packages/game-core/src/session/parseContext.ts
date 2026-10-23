/**
 * Contexto de parseo (C3) de una sesión: lo que algunos parsers necesitan y no viaja en la línea.
 * `fighting` viene de `state.fight`; `exchangeType` (`EL` cambia de formato con el tipo) del
 * intercambio abierto (`ECK` recibido), no del `ER` enviado.
 */

import { DEFAULT_PARSE_CONTEXT, type ParseContext } from "@dc/protocol";

import type { SessionState } from "../state/types";

export function parseContextOf(state: SessionState): ParseContext {
  const fighting = state.fight !== null;
  const exchange = state.exchange;
  if (exchange !== null && exchange.phase === "open") {
    return { ...DEFAULT_PARSE_CONTEXT, fighting, exchangeType: exchange.type };
  }
  return { ...DEFAULT_PARSE_CONTEXT, fighting };
}
