/**
 * Fin de pelea (sprint 17, T5; decisión 7 y `docs/fight.md` sección 2). `fight` no pasa a `null`
 * en `GE`: lo hace el `GDM` siguiente (`clearEndedFight`).
 */

import type { PacketOf } from "@dc/protocol";

import { NO_ACTORS } from "../actors/reducer";
import type { SessionState } from "../state/types";
import { pushEvent, withFight, withPendingFight } from "./util";

export function reduceFightEnd(
  state: SessionState,
  packet: PacketOf<"fight.end">,
  now: number,
): SessionState {
  if (state.fight === null) return state;
  const result = {
    durationMs: packet.durationMs,
    stars: packet.stars,
    initiatorId: packet.initiatorId,
    type: packet.type,
    lines: packet.lines,
  };
  const ended = withFight(state, (fight) => ({
    ...fight,
    phase: "ended",
    result,
    turn: null,
  }));
  return pushEvent(
    withPendingFight(ended, { gameCreateDue: true, passQueued: false }),
    null,
    { t: "end" },
    now,
  );
}

/**
 * `map.data` con la pelea terminada: `fight = null` y `lastFightResult = result`. Los actores de
 * pelea no son del mapa al que se vuelve (el Flash hace `cleanMap`), así que también se vacían.
 */
export function clearEndedFight(state: SessionState): SessionState {
  if (state.fight === null || state.fight.phase !== "ended") return state;
  return {
    ...state,
    fight: null,
    lastFightResult: state.fight.result,
    actors: NO_ACTORS,
  };
}
