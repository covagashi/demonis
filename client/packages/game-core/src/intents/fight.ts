/**
 * Intenciones de pelea (sprint 17, T6). Cada una valida en local con las reglas del servidor
 * antes de enviar (F5 de `docs/fight.md`: ninguna bloquea lo que el servidor permitiría, salvo
 * `freeCell` y `walkable` del Flash y la guarda de 500 ms tras `GR`). Un rechazo no cambia el
 * estado ni envía nada. Nada de temporizadores aquí: el `Gt` diferido y el `GC1` los envía el
 * programador (`movement/scheduler.ts`).
 *
 * Líneas: `Gp`, `Gm`, `GR`, `GA001`, `GA300`, `GA303`, `Gt`, `GQ`, `GA900` a `GA902`
 * (`game/GameClient.java:6407-6415, 6403-6421, 6809-6877, 6925-7003, 7432-7546`;
 * `fight/Fight.java:3233-3257, 3665-3722, 4145-4257`).
 */

import { out } from "@dc/protocol";
import type { LangData } from "../lang/types";
import { reduceLocal } from "../movement/local";
import { encodePath } from "../rules";
import {
  selectFightPath,
  selectIsMyTurn,
  selectOccupiedCells,
  selectPlayedFighter,
  selectSpellCast,
} from "../selectors/fight";
import type { Effect } from "../session/autoReplies";
import {
  FIGHT_CAST_CLOSE_MS,
  FIGHT_READY_CAST_GUARD_MS,
  type FightState,
} from "../state/fight";
import { selectMapGrid } from "../state/selectors";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  AcceptChallengeIntent,
  AttackCollectorIntent,
  CastSpellIntent,
  ChallengePlayerIntent,
  FightChallengeTargetIntent,
  FightDetailsIntent,
  FightMoveControlledIntent,
  FightMoveIntent,
  FightOptionIntent,
  FightPlaceIntent,
  FightReadyIntent,
  FightShowCellIntent,
  FightSwapIntent,
  IntentOutcome,
  JoinFightIntent,
  KickFromFightIntent,
  LeaveFightIntent,
  ListFightsIntent,
  PassTurnIntent,
  RefuseChallengeIntent,
  WeaponAttackIntent,
} from "./types";

const send = (line: string): Effect[] => [{ type: "send", line }];

const ok = (
  state: SessionState,
  line: string | null,
  extra: { queued?: boolean } = {},
): IntentOutcome => ({
  result: { ok: true, ...extra },
  state,
  effects: line === null ? [] : send(line),
});

const safeInt = (n: number): boolean => Number.isSafeInteger(n);

/** Comprobaciones comunes: mundo con personaje, enteros válidos y pelea en la fase pedida. */
function gate(
  state: SessionState,
  ints: readonly number[],
  phase: FightState["phase"] | null,
): IntentOutcome | FightState {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (!ints.every(safeInt)) return refuse(state, "invalid");
  const { fight } = state;
  if (fight === null || (phase !== null && fight.phase !== phase)) {
    return refuse(state, "phase");
  }
  return fight;
}

const isOutcome = (v: IntentOutcome | FightState): v is IntentOutcome =>
  "state" in v;

function withPending(
  state: SessionState,
  patch: Partial<SessionState["pending"]["fight"]>,
): SessionState {
  return {
    ...state,
    pending: { ...state.pending, fight: { ...state.pending.fight, ...patch } },
  };
}

/** `Gp<celda>`: colocación en una celda libre de las de mi equipo. */
export function fightPlaceIntent(
  state: SessionState,
  intent: FightPlaceIntent,
  _now: number,
): IntentOutcome {
  const fight = gate(state, [intent.cell], "placement");
  if (isOutcome(fight)) return fight;
  const cells = fight.myTeam === null ? [] : fight.placementCells[fight.myTeam];
  if (!cells.includes(intent.cell)) return refuse(state, "notMyPlace");
  if (selectOccupiedCells(state).has(intent.cell)) {
    return refuse(state, "occupied");
  }
  if (selectPlayedFighter(state)?.ready === true) return refuse(state, "ready");
  return ok(state, out.fight.place(intent.cell));
}

/** Luchador del mismo equipo que el jugado (puede ser él mismo), o `null`. */
function allyOf(state: SessionState, id: number) {
  const me = selectPlayedFighter(state);
  const other = state.fight?.fighters.get(id);
  if (me === null || other === undefined || other.team !== me.team) return null;
  return other;
}

/** `Gm<id>`: intercambia sitio con un aliado en colocación. */
export function fightSwapIntent(
  state: SessionState,
  intent: FightSwapIntent,
  _now: number,
): IntentOutcome {
  const fight = gate(state, [intent.fighterId], "placement");
  if (isOutcome(fight)) return fight;
  const other = fight.fighters.get(intent.fighterId);
  if (selectPlayedFighter(state)?.ready === true || other?.ready === true) {
    return refuse(state, "ready");
  }
  // Intercambiar con uno mismo no tiene sentido: se trata como no aliado.
  if (
    intent.fighterId === selectPlayedFighter(state)?.id ||
    allyOf(state, intent.fighterId) === null
  ) {
    return refuse(state, "notAlly");
  }
  return ok(state, out.fight.swap(intent.fighterId));
}

/** `Gm<id>;<celda>`: coloca a un personaje propio (esclavo o del grupo) en colocación. */
export function fightMoveControlledIntent(
  state: SessionState,
  intent: FightMoveControlledIntent,
  _now: number,
): IntentOutcome {
  const fight = gate(state, [intent.fighterId, intent.cell], "placement");
  if (isOutcome(fight)) return fight;
  const other = fight.fighters.get(intent.fighterId);
  if (selectPlayedFighter(state)?.ready === true || other?.ready === true) {
    return refuse(state, "ready");
  }
  if (allyOf(state, intent.fighterId) === null) return refuse(state, "notAlly");
  const cells = fight.myTeam === null ? [] : fight.placementCells[fight.myTeam];
  if (!cells.includes(intent.cell)) return refuse(state, "notMyPlace");
  return ok(state, out.fight.moveControlled(intent.fighterId, intent.cell));
}

/** `GR1`/`GR0`; guarda `lastReadyAt` para la guarda de 500 ms de `castSpell`. */
export function fightReadyIntent(
  state: SessionState,
  intent: FightReadyIntent,
  now: number,
): IntentOutcome {
  const fight = gate(state, [], "placement");
  if (isOutcome(fight)) return fight;
  return ok(
    withPending(state, { lastReadyAt: now }),
    out.fight.ready(intent.ready),
  );
}

/** `GA001<camino>`: camino de 4 direcciones limitado por los PM de la entidad jugada. */
export function fightMoveIntent(
  state: SessionState,
  intent: FightMoveIntent,
  now: number,
): IntentOutcome {
  const fight = gate(state, [intent.cell], "active");
  if (isOutcome(fight)) return fight;
  if (!selectIsMyTurn(state)) return refuse(state, "notMyTurn");
  if (state.pending.move.status !== "idle") return refuse(state, "busy");
  const me = selectPlayedFighter(state);
  if (me === null) return refuse(state, "notMyTurn");
  if ((me.mp ?? 0) <= 0) return refuse(state, "noMp");
  const grid = selectMapGrid(state);
  const path = selectFightPath(state, intent.cell);
  if (grid === null || path === null || path.length === 0) {
    return refuse(state, "noPath");
  }
  return ok(
    reduceLocal(state, { type: "move.requested", at: now }, now),
    out.move.request(encodePath([me.cell, ...path], grid.width)),
  );
}

/** `GA300<hechizo>;<celda>` tras `checkSpellCast` y la guarda de 500 ms tras `GR`. */
export function castSpellIntent(
  state: SessionState,
  intent: CastSpellIntent,
  now: number,
  lang: LangData,
): IntentOutcome {
  const fight = gate(state, [intent.spellId, intent.cell], "active");
  if (isOutcome(fight)) return fight;
  const readyAt = state.pending.fight.lastReadyAt;
  if (readyAt !== null && now - readyAt < FIGHT_READY_CAST_GUARD_MS) {
    return refuse(state, "tooSoonAfterReady");
  }
  const check = selectSpellCast(state, lang, intent.spellId, intent.cell);
  if (!check.ok) return refuse(state, check.reason);
  return ok(state, out.fight.castSpell(intent.spellId, intent.cell));
}

/** `GA303<celda>`: solo en mi turno y sin lanzamiento abierto ni acuses pendientes. */
export function weaponAttackIntent(
  state: SessionState,
  intent: WeaponAttackIntent,
  _now: number,
): IntentOutcome {
  const fight = gate(state, [intent.cell], "active");
  if (isOutcome(fight)) return fight;
  if (!selectIsMyTurn(state)) return refuse(state, "notMyTurn");
  // Solo el movimiento abre `curAction` en el servidor (`Fight.java:3696, 3805`) y `gameTryCac`
  // sale si no está vacía (`GameClient.java:6944`): `transmitting` también cuenta como ocupado.
  if (
    state.pending.fight.castOpenSince !== null ||
    state.pending.acks.length > 0 ||
    state.pending.move.status !== "idle"
  ) {
    return refuse(state, "busy");
  }
  return ok(state, out.fight.weaponAttack(intent.cell));
}

/**
 * `Gt`. Con acuses propios pendientes o un lanzamiento abierto hace menos de 1500 ms no envía:
 * deja `passQueued` y el programador lo envía cuando se cumple (F3).
 */
export function passTurnIntent(
  state: SessionState,
  _intent: PassTurnIntent,
  now: number,
): IntentOutcome {
  const fight = gate(state, [], "active");
  if (isOutcome(fight)) return fight;
  if (!selectIsMyTurn(state)) return refuse(state, "notMyTurn");
  const { castOpenSince } = state.pending.fight;
  const castOpen =
    castOpenSince !== null && now - castOpenSince < FIGHT_CAST_CLOSE_MS;
  // `playerPass` ignora el `Gt` sin responder con `curAction` abierta (`Fight.java:2547-2551`).
  if (
    state.pending.acks.length > 0 ||
    state.pending.move.status !== "idle" ||
    castOpen
  ) {
    return ok(withPending(state, { passQueued: true }), null, { queued: true });
  }
  return ok(withPending(state, { passQueued: false }), out.fight.pass());
}

/** `GQ`: abandonar (o cancelar en colocación); siempre se envía si hay pelea. */
export function leaveFightIntent(
  state: SessionState,
  _intent: LeaveFightIntent,
  _now: number,
): IntentOutcome {
  const fight = gate(state, [], null);
  if (isOutcome(fight)) return fight;
  return ok(state, out.fight.leave());
}

/** `GQ<id>`: expulsar de la colocación. */
export function kickFromFightIntent(
  state: SessionState,
  intent: KickFromFightIntent,
  _now: number,
): IntentOutcome {
  const fight = gate(state, [intent.playerId], "placement");
  if (isOutcome(fight)) return fight;
  return ok(state, out.fight.kick(intent.playerId));
}

/**
 * `f<N|P|H|S>`: el servidor alterna la opción y contesta `Go` a todo el mapa
 * (`game/GameClient.java:6337-6380`). Solo con pelea y sin ser espectador; «solo grupo» pide grupo.
 */
export function fightOptionIntent(
  state: SessionState,
  intent: FightOptionIntent,
  _now: number,
): IntentOutcome {
  const fight = state.fight;
  if (state.phase !== "world" || fight === null) return refuse(state, "phase");
  if (fight.spectator) return refuse(state, "phase");
  if (intent.option === "partyOnly" && state.party === null) {
    return refuse(state, "invalid");
  }
  return ok(state, out.fight.toggleOption(intent.option));
}

/**
 * `Gf<celda>`: enseña la celda al equipo en cualquier fase de la pelea; el espectador no
 * (`fight/Fight.java:2955-2958`). La respuesta `Gf<id>|<celda>` la pinta `fightFx` (H43).
 */
export function fightShowCellIntent(
  state: SessionState,
  intent: FightShowCellIntent,
  _now: number,
): IntentOutcome {
  const fight = gate(state, [intent.cell], null);
  if (isOutcome(fight)) return fight;
  if (fight.spectator) return refuse(state, "phase");
  if (intent.cell < 0) return refuse(state, "invalid");
  return ok(state, out.fight.showCell(intent.cell));
}

/**
 * `Gdi<reto>`: el servidor contesta `Gf<objetivo>|<celda>` solo si el reto sigue vivo y tiene
 * objetivo (`fight/Challenge.java:116-123`); sin objetivo conocido no se pide.
 */
export function fightChallengeTargetIntent(
  state: SessionState,
  intent: FightChallengeTargetIntent,
  _now: number,
): IntentOutcome {
  const fight = gate(state, [intent.challengeType], null);
  if (isOutcome(fight)) return fight;
  const challenge = fight.challenges.find(
    (c) => c.type === intent.challengeType,
  );
  if (challenge === undefined) return refuse(state, "notFound");
  if (challenge.targetId === null || challenge.status !== "running") {
    return refuse(state, "invalid");
  }
  return ok(state, out.fight.showChallengeTarget(intent.challengeType));
}

/**
 * `GA909<id>`: atacar al recaudador del mapa, fuera de pelea (`game/GameClient.java:7240-7266`; el
 * servidor no pide distancia). El Flash no confirma (`DofusBattlefield.as:1906`): el menú basta.
 */
export function attackCollectorIntent(
  state: SessionState,
  intent: AttackCollectorIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (state.fight !== null) return refuse(state, "fight");
  if (!safeInt(intent.actorId)) return refuse(state, "invalid");
  const actor = state.actors.get(intent.actorId);
  if (actor === undefined) return refuse(state, "notFound");
  if (actor.kind !== "collector") return refuse(state, "invalid");
  return ok(state, out.fight.attackCollector(intent.actorId));
}

/** `fL`: en el mundo y fuera de pelea (`game/GameClient.java:6358-6360`). */
export function listFightsIntent(
  state: SessionState,
  _intent: ListFightsIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (state.fight !== null) return refuse(state, "fight");
  return ok(state, out.fight.listFights());
}

/** `fD<id>`: solo una pelea del mapa (`game/GameClient.java:6340-6351`). */
export function fightDetailsIntent(
  state: SessionState,
  intent: FightDetailsIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (!safeInt(intent.fightId)) return refuse(state, "invalid");
  return ok(state, out.fight.fightDetails(intent.fightId));
}

/**
 * `GA903`: fuera de pelea y con la pelea en el mapa (lista `fL` o espadas `Gc+`). El servidor
 * comprueba bloqueo, solo grupo, plazas y espectadores (`game/GameClient.java:7085-7140`).
 */
export function joinFightIntent(
  state: SessionState,
  intent: JoinFightIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (state.fight !== null) return refuse(state, "fight");
  if (!safeInt(intent.fightId)) return refuse(state, "invalid");
  if (intent.leaderId !== undefined && !safeInt(intent.leaderId)) {
    return refuse(state, "invalid");
  }
  const scene = state.world.mapScene;
  const known =
    scene.fightFlags.has(intent.fightId) ||
    (scene.fightList ?? []).some((f) => f.id === intent.fightId);
  if (!known) return refuse(state, "notFound");
  return ok(state, out.fight.joinFight(intent.fightId, intent.leaderId));
}

/** Comprobaciones de los retos: mundo con personaje y enteros válidos. */
function duelGate(state: SessionState, id: number): IntentOutcome | null {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  return safeInt(id) ? null : refuse(state, "invalid");
}

/** `GA900<id>`: retar a un jugador del mapa. */
export function challengePlayerIntent(
  state: SessionState,
  intent: ChallengePlayerIntent,
  _now: number,
): IntentOutcome {
  const bad = duelGate(state, intent.playerId);
  if (bad !== null) return bad;
  if (state.fight !== null) return refuse(state, "fight");
  if (!state.actors.has(intent.playerId)) return refuse(state, "sameMap");
  return ok(state, out.fight.challenge(intent.playerId));
}

const inDuel = (state: SessionState, id: number): boolean =>
  state.duel !== null && (state.duel.from === id || state.duel.to === id);

/** `GA901<id>`: aceptar el reto de `playerId`. */
export function acceptChallengeIntent(
  state: SessionState,
  intent: AcceptChallengeIntent,
  _now: number,
): IntentOutcome {
  const bad = duelGate(state, intent.playerId);
  if (bad !== null) return bad;
  if (!inDuel(state, intent.playerId)) return refuse(state, "noDuel");
  return ok(state, out.fight.acceptChallenge(intent.playerId));
}

/** `GA902<id>`: rechazar el reto de `playerId`. */
export function refuseChallengeIntent(
  state: SessionState,
  intent: RefuseChallengeIntent,
  _now: number,
): IntentOutcome {
  const bad = duelGate(state, intent.playerId);
  if (bad !== null) return bad;
  if (!inDuel(state, intent.playerId)) return refuse(state, "noDuel");
  return ok(state, out.fight.refuseChallenge(intent.playerId));
}
