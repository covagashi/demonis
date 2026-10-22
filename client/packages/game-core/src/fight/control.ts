/**
 * Cambio de control (sprint 17, T5; `docs/fight.md` sección 5): `AI`, `Aa`, `AB`, `XC`, `SLA`,
 * `SC` y `SLo`. Todo se ignora fuera de pelea.
 */

import type { ControlPacket } from "@dc/protocol";

import { selectPlayedId } from "../selectors/fight";
import type { SessionState } from "../state/types";
import { emptyCasts, setCasts, withFight } from "./util";

/** Enfriamiento explícito del luchador jugado (0 lo borra) y olvido del último lanzamiento. */
function setCooldown(
  state: SessionState,
  fighterId: number,
  spellId: number,
  cooldown: number,
): SessionState {
  if (state.fight === null || fighterId !== selectPlayedId(state)) return state;
  return withFight(state, (fight) => {
    const casts = fight.spellCasts.get(fighterId) ?? emptyCasts();
    const cooldowns = new Map(casts.cooldowns);
    if (cooldown > 0) cooldowns.set(spellId, cooldown);
    else cooldowns.delete(spellId);
    const lastCast = new Map(casts.lastCast);
    lastCast.delete(spellId);
    return setCasts(fight, fighterId, { ...casts, cooldowns, lastCast });
  });
}

export function reduceControl(
  state: SessionState,
  packet: ControlPacket,
  _now: number,
): SessionState {
  if (state.fight === null) return state;
  switch (packet.kind) {
    case "account.playedId": {
      const own = state.character?.id;
      if (packet.id !== own) {
        return withFight(state, (fight) => ({
          ...fight,
          controlledId: packet.id,
        }));
      }
      return withFight(state, (fight) =>
        fight.controlledId === null && fight.controlledInfo === null
          ? fight
          : { ...fight, controlledId: null, controlledInfo: null },
      );
    }
    case "account.leaderInfo":
      return withFight(state, (fight) => ({
        ...fight,
        controlledInfo: {
          id: packet.id,
          name: packet.name,
          level: packet.level,
          classId: packet.classId,
          gfx: packet.gfx,
        },
      }));
    case "demonis.controllableSummons":
      return withFight(state, (fight) => ({
        ...fight,
        summons: {
          count: packet.count,
          max: packet.max,
          controllable: packet.ids,
        },
      }));
    case "spell.launchedCooldown":
      return setCooldown(
        state,
        packet.fighterId,
        packet.spellId,
        packet.cooldown,
      );
    case "spell.cooldown": {
      if (packet.spellId === null || packet.turns === null) return state;
      const played = selectPlayedId(state);
      if (played === null) return state;
      return setCooldown(state, played, packet.spellId, packet.turns);
    }
    case "spell.option":
      return state;
  }
}
