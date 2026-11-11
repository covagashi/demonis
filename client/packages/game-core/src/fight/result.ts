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
    resultChallenges: fight.challenges,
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
    lastFightEnergyLost: state.fight.energyLost,
    lastFightChallenges: state.fight.resultChallenges,
    actors: NO_ACTORS,
  };
}

/**
 * `Im034;<energía>` en pelea (revisión final del sprint 18): se guarda en `FightState.energyLost`
 * para la ventana de derrota. Demonis lo manda antes del `GE` (`Fight.java:5172` dentro de
 * `onPlayerLoose`, llamado antes del `player.send(packet)` del `GE`, `:4917`), así que se asocia a la
 * pelea en curso; fuera de pelea no se asocia a nada. La línea de chat sale igual (`reduceChat`).
 */
export function noteFightEnergy(
  state: SessionState,
  packet: PacketOf<"info.message">,
): SessionState {
  if (state.fight === null) return state;
  let energy: number | null = null;
  for (const e of packet.entries) {
    if (e.type !== 0 || e.id !== 34) continue;
    const n = Number(e.params[0]);
    if (Number.isInteger(n) && n >= 0) energy = n;
  }
  if (energy === null) return state;
  const value = energy;
  return withFight(state, (fight) => ({ ...fight, energyLost: value }));
}
