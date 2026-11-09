/**
 * Máquina de pelea (sprint 17, T5): fases, colocación, listos, turnos, `GTM` y avisos de la
 * pelea. Contrato: `docs/fight.md` secciones 2 a 4 y 6; las acciones `GA` están en
 * `fight/actions.ts`, el cambio de control en `fight/control.ts` y el fin en `fight/result.ts`.
 */

import type { ActorWire, FightPacket, GmEntry, PacketOf } from "@dc/protocol";

import { NO_ACTORS } from "../actors/reducer";
import { pushFightChatLine } from "../chat/reducer";
import type {
  FighterKind,
  FighterState,
  FightState,
  FightTeam,
} from "../state/fight";
import { createFightState } from "../state/initial";
import type { SessionState } from "../state/types";
import {
  emptyCasts,
  patchFighter,
  placeFighter,
  pushEvent,
  setCasts,
  withFight,
  withPendingFight,
} from "./util";

/** `fighterPlayer` con id < 0 es un doble; el monstruo con gfx 8100/8101, un prisma. */
export function fighterKindOf(wire: ActorWire): FighterKind | null {
  switch (wire.type) {
    case "fighterPlayer":
      return wire.id < 0 ? "double" : "player";
    case "fighterMonster": {
      const gfx = wire.gfx.main.gfxId;
      return gfx === 8100 || gfx === 8101 ? "prism" : "monster";
    }
    case "fighterCollector":
      return "collector";
    default:
      return null;
  }
}

function asTeam(team: number): FightTeam | null {
  return team === 0 || team === 1 ? team : null;
}

function wireStats(wire: ActorWire): {
  team: number;
  hp: number;
  hpMax: number | null;
  ap: number;
  mp: number;
} | null {
  switch (wire.type) {
    case "fighterPlayer":
    case "fighterMonster":
      return {
        team: wire.team,
        hp: wire.lp,
        hpMax: wire.lpMax,
        ap: wire.ap,
        mp: wire.mp,
      };
    case "fighterCollector":
      return {
        team: wire.team,
        hp: wire.lp,
        hpMax: null,
        ap: wire.ap,
        mp: wire.mp,
      };
    default:
      return null;
  }
}

/** I1: tras `reduceActorList`, altas y bajas en `fighters`. */
export function syncFightersFromActorList(
  state: SessionState,
  packet: PacketOf<"actor.list">,
): SessionState {
  if (state.fight === null) return state;
  return withFight(state, (fight) => {
    let fighters: Map<number, FighterState> | null = null;
    let turnOrder = fight.turnOrder;
    const entries: readonly GmEntry[] = packet.entries;
    // Como `reduceActorList`: de la última a la primera.
    for (let i = entries.length - 1; i >= 0; i--) {
      const entry = entries[i];
      if (entry === undefined) continue;
      if (entry.op === "remove") {
        if ((fighters ?? fight.fighters).has(entry.id)) {
          fighters ??= new Map(fight.fighters);
          fighters.delete(entry.id);
        }
        if (turnOrder.includes(entry.id)) {
          turnOrder = turnOrder.filter((id) => id !== entry.id);
        }
        continue;
      }
      const wire = entry.actor;
      const kind = fighterKindOf(wire);
      const stats = wireStats(wire);
      if (kind === null || stats === null) continue;
      const team = asTeam(stats.team);
      if (team === null) continue;
      fighters ??= new Map(fight.fighters);
      // Demonis reenvía `GM|+<luchador>` en plena pelea al cambiar de control: un alta sobre un
      // luchador conocido conserva lo que el cable no trae (desviación de I1, `docs/fight.md` 11).
      const prev = fighters.get(wire.id);
      fighters.set(wire.id, {
        id: wire.id,
        team,
        cell: state.actors.get(wire.id)?.cell ?? wire.cell,
        dir: wire.dir,
        hp: stats.hp,
        hpMax: stats.hpMax ?? prev?.hpMax ?? null,
        ap: stats.ap,
        mp: stats.mp,
        kind,
        dead: false,
        hidden: prev?.hidden ?? false,
        ready: prev?.ready ?? false,
        states: prev?.states ?? new Set(),
        summonedBy: prev?.summonedBy ?? null,
        carriedBy: prev?.carriedBy ?? null,
      });
    }
    if (fighters === null && turnOrder === fight.turnOrder) return fight;
    return { ...fight, fighters: fighters ?? fight.fighters, turnOrder };
  });
}

function reduceJoin(
  state: SessionState,
  packet: PacketOf<"fight.join">,
  now: number,
): SessionState {
  const n = state.pending.fight.fightCount + 1;
  const fight: FightState = {
    ...createFightState(`${state.sessionId}:${state.map?.id ?? 0}:${n}`),
    phase: packet.state === 3 ? "active" : "placement",
    type: packet.fightType,
    duel: packet.duel,
    spectator: packet.spectator,
    canCancel: packet.canCancel,
    placementEndsAt: packet.placementMs > 0 ? now + packet.placementMs : null,
  };
  return {
    ...state,
    fight,
    actors: NO_ACTORS,
    pending: {
      ...state.pending,
      acks: [],
      move: { ...state.pending.move, status: "idle", gaId: null },
      fight: {
        passQueued: false,
        castOpenSince: null,
        gameCreateDue: false,
        lastReadyAt: null,
        fightCount: n,
      },
    },
  };
}

/** `GTS`: turno, serial y enfriamientos del luchador (sección 6). */
function reduceTurnStart(
  state: SessionState,
  packet: PacketOf<"fight.turnStart">,
  now: number,
): SessionState {
  const started = withFight(state, (fight) => {
    let next: FightState = {
      ...fight,
      turn: {
        actorId: packet.id,
        total: packet.total,
        startedAt: now,
        durationMs: packet.durationMs,
        passive: packet.passive,
      },
      turnSerial: fight.turnSerial + 1,
    };
    const casts = fight.spellCasts.get(packet.id);
    if (casts !== undefined && !packet.passive) {
      const cooldowns = new Map<number, number>();
      for (const [spellId, turns] of casts.cooldowns) {
        if (turns > 1) cooldowns.set(spellId, turns - 1);
      }
      next = setCasts(next, packet.id, {
        ...emptyCasts(),
        lastCast: casts.lastCast,
        cooldowns,
        ownTurns: casts.ownTurns + 1,
      });
    }
    return next;
  });
  const serial = started.fight?.turnSerial ?? 0;
  return pushEvent(
    withPendingFight(started, { passQueued: false }),
    packet.id,
    { t: "turnStart", id: packet.id, serial },
    now,
  );
}

/** F4: `GTM` manda sobre los deltas y quita a los que no aparecen. */
function reduceTurnStats(
  state: SessionState,
  packet: PacketOf<"fight.turnStats">,
): SessionState {
  if (state.fight === null) return state;
  const listed = new Set(packet.entries.map((e) => e.id));
  let next = state;
  for (const entry of packet.entries) {
    if (entry.dead) {
      next = patchFighter(next, entry.id, { dead: true });
      // Como `GA;103`: el llevado se suelta, y el muerto sale del orden de turnos.
      next = withFight(next, (fight) => {
        const fighters = new Map(fight.fighters);
        for (const [id, f] of fighters) {
          if (f.carriedBy === entry.id)
            fighters.set(id, { ...f, carriedBy: null });
        }
        return {
          ...fight,
          fighters,
          turnOrder: fight.turnOrder.filter((id) => id !== entry.id),
        };
      });
      continue;
    }
    next = patchFighter(next, entry.id, {
      hp: entry.hp,
      hpMax: entry.hpMax,
      ap: entry.ap,
      mp: entry.mp,
      dead: false,
      hidden: entry.cell === null,
    });
    if (entry.cell !== null) {
      const f = next.fight?.fighters.get(entry.id);
      if (f !== undefined && f.cell !== entry.cell) {
        next = placeFighter(next, entry.id, entry.cell);
      }
    }
  }
  if (next.fight === null) return next;
  const fighters = new Map(next.fight.fighters);
  const actors = new Map(next.actors);
  let removed = false;
  for (const id of next.fight.fighters.keys()) {
    if (listed.has(id)) continue;
    fighters.delete(id);
    actors.delete(id);
    removed = true;
  }
  if (!removed) return next;
  return {
    ...next,
    actors,
    fight: { ...next.fight, fighters },
  };
}

export function reduceFightPacket(
  state: SessionState,
  packet: Exclude<
    FightPacket,
    PacketOf<"fight.end" | "fight.list" | "fight.details">
  >,
  now: number,
): SessionState {
  if (packet.kind === "fight.join") return reduceJoin(state, packet, now);
  if (packet.kind === "fight.leave") {
    if (state.fight === null) return state;
    // El Flash hace `cleanMap` en `GCK`: los luchadores no son del mapa al que se vuelve.
    return withPendingFight(
      { ...state, fight: null, actors: NO_ACTORS },
      { gameCreateDue: state.fight.phase !== "ended" },
    );
  }
  if (state.fight === null) return state;
  switch (packet.kind) {
    case "fight.option": {
      // `Go` llega a todo el mapa: cuenta si lo lanzó alguien de mi equipo (o de la pelea, en `S`).
      const fight = state.fight;
      const leader = fight.fighters.get(packet.leaderId);
      if (leader === undefined) return state;
      if (packet.option !== "spectators" && leader.team !== fight.myTeam) {
        return state;
      }
      if (fight.options[packet.option] === packet.on) return state;
      return withFight(state, (f) => ({
        ...f,
        options: { ...f.options, [packet.option]: packet.on },
      }));
    }
    case "fight.places":
      return withFight(state, (fight) => ({
        ...fight,
        myTeam: asTeam(packet.myTeam),
        placementCells: packet.teams,
      }));
    case "fight.positions": {
      let next = state;
      for (const e of packet.entries) next = placeFighter(next, e.id, e.cell);
      return next;
    }
    case "fight.ready":
      return pushEvent(
        patchFighter(state, packet.id, { ready: packet.ready }),
        packet.id,
        { t: "ready", id: packet.id, ready: packet.ready },
        now,
      );
    case "fight.start":
      return pushEvent(
        withFight(state, (fight) => ({ ...fight, phase: "active" })),
        null,
        { t: "start" },
        now,
      );
    case "fight.turnList":
      return withFight(state, (fight) => ({ ...fight, turnOrder: packet.ids }));
    case "fight.turnStart":
      return reduceTurnStart(state, packet, now);
    case "fight.turnEnd":
      return pushEvent(
        withPendingFight(
          withFight(state, (fight) => ({ ...fight, turn: null })),
          { passQueued: false },
        ),
        packet.id,
        { t: "turnEnd", id: packet.id },
        now,
      );
    case "fight.turnStats":
      return reduceTurnStats(state, packet);
    case "fight.effect":
      return withFight(state, (fight) => ({
        ...fight,
        effects: [
          ...fight.effects,
          {
            effectId: packet.effectId,
            targetId: packet.targetId,
            values: packet.values,
            turns: packet.turns,
            spellId: packet.spellId,
            casterId: packet.casterId,
          },
        ],
      }));
    case "fight.challenge":
      return withFight(state, (fight) => ({
        ...fight,
        challenges: [
          ...fight.challenges.filter((c) => c.type !== packet.type),
          {
            type: packet.type,
            targetId: packet.targetId,
            xpBonus: packet.xpBonus,
            dropBonus: packet.dropBonus,
            status: "running",
          },
        ],
      }));
    case "fight.challengeResult":
      return withFight(state, (fight) => {
        const status = packet.success ? "ok" : "ko";
        const known = fight.challenges.some((c) => c.type === packet.type);
        return {
          ...fight,
          challenges: known
            ? fight.challenges.map((c) =>
                c.type === packet.type ? { ...c, status } : c,
              )
            : [
                ...fight.challenges,
                {
                  type: packet.type,
                  targetId: null,
                  xpBonus: 0,
                  dropBonus: 0,
                  status,
                },
              ],
        };
      });
    case "fight.zone":
      return withFight(state, (fight) => {
        const zones = new Map(fight.zones);
        for (const e of packet.entries) {
          if (e.add) zones.set(e.cell, { size: e.size, color: e.color });
          else zones.delete(e.cell);
        }
        return { ...fight, zones };
      });
    case "map.cellOverride":
      return withFight(state, (fight) => {
        const cellOverrides = new Map(fight.cellOverrides);
        for (const e of packet.entries) {
          if (e.data === null) cellOverrides.delete(e.cell);
          else cellOverrides.set(e.cell, e.data);
        }
        return { ...fight, cellOverrides };
      });
    case "fight.positionError":
      // `GICe` (`SocketManager.java:629-638`): colocación rechazada. El Flash suena y parpadea la
      // casilla; aquí queda una línea de pelea (el parpadeo, `docs/backlog.md`).
      return pushFightChatLine(state, "No puedes colocarte ahí", now);
    case "fight.actionsStart":
    case "fight.actionsEnd":
    case "fight.turnReady":
    case "fight.closedNotice":
      return state;
  }
}
