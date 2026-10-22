/**
 * Intención `heroesEnable` (sprint 19): `YHQE1`, una vez por conexión y solo después de `ASK`.
 * El servidor ignora los `Y…` mientras no hay personaje (`game/GameClient.java:382-384`, en
 * `02-game/src`) y marca la conexión como cliente Héroes con `YHQE1` (`:406`); sin esa marca
 * ignora `YHT|` y `YHQ|` (`:407-408`) y replica los diálogos de PNJ del maestro a sus esclavos
 * (`:2841`). Invariante I7 de `docs/heroes.md`.
 */

import { out } from "@dc/protocol";

import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type { HeroesEnableIntent, IntentOutcome } from "./types";

/** Marca en `SessionState.demonis`; `login` crea un estado nuevo, así que dura una conexión. */
export const HEROES_ENABLED_FLAG = "heroesEnabled";

export function heroesEnableIntent(
  state: SessionState,
  _intent: HeroesEnableIntent,
  _now: number,
): IntentOutcome {
  if (
    state.character === null ||
    (state.phase !== "entering" && state.phase !== "world")
  ) {
    return refuse(state, "phase");
  }
  // Ya enviado en esta conexión: aceptada sin reenviar (I7).
  if (state.demonis[HEROES_ENABLED_FLAG] === true) {
    return { result: { ok: true }, state, effects: [] };
  }
  return {
    result: { ok: true },
    state: {
      ...state,
      demonis: { ...state.demonis, [HEROES_ENABLED_FLAG]: true },
    },
    effects: [{ type: "send", line: out.demonis.heroesEnable() }],
  };
}
