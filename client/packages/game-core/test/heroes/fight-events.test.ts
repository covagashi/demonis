/**
 * Eventos de pelea del modo Héroes y aviso de turno (sprint 20, T5). Tabla de `prev`/`next`
 * sintéticos, escenario de tres sesiones con un `HeroesManager` real y `turnAttention`.
 */

import { parseRecord } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { createFakeClock } from "../../src/clock";
import { deriveHeroEvents } from "../../src/heroes/events";
import {
  deriveHeroFightEvents,
  turnAttention,
} from "../../src/heroes/fight-events";
import { createHeroesManager } from "../../src/heroes/manager";
import type { HeroEvent } from "../../src/heroes/types";
import { createSession } from "../../src/session/createSession";
import type { FightState } from "../../src/state/fight";
import { createFightState, createInitialState } from "../../src/state/initial";
import type { SessionState } from "../../src/state/types";
import { createReplayTransport } from "../../src/transport/replay";
import { HUD_LANG } from "../selectors/hudLang";

const raw = import.meta.glob(
  "../../../../fixtures/scenarios/sprint20-fight-3.jsonl",
  { query: "?raw", import: "default", eager: true },
);

function counter(): () => number {
  let n = 0;
  return () => ++n;
}

const CHARACTER = {
  id: 38,
  name: "Dcuno",
  level: 80,
  classId: 8,
  sex: 0,
  gfx: 80,
  colors: [-1, -1, -1] as const,
  itemsWire: [],
  restrictions: 0,
};

function state(fight: FightState | null): SessionState {
  return { ...createInitialState("h1"), character: CHARACTER, fight };
}

interface FightOpts {
  readonly phase?: FightState["phase"];
  readonly actor?: number | null;
  readonly serial?: number;
  readonly controlled?: number | null;
  readonly spectator?: boolean;
}

function fightState(o: FightOpts = {}): FightState {
  const actor = o.actor ?? null;
  return {
    ...createFightState("h1:100:1"),
    phase: o.phase ?? "active",
    turn:
      actor === null
        ? null
        : {
            actorId: actor,
            total: 1,
            startedAt: 0,
            durationMs: 60000,
            passive: false,
          },
    turnSerial: o.serial ?? 0,
    controlledId: o.controlled ?? null,
    spectator: o.spectator ?? false,
  };
}

const types = (events: readonly HeroEvent[]): string[] =>
  events.map((e) => e.type);

describe("deriveHeroFightEvents", () => {
  it("deriveHeroFightEvents: GJK emits fight-start", () => {
    const prev = state(null);
    const next = state(fightState({ phase: "placement" }));
    expect(deriveHeroFightEvents(prev, next, counter())).toEqual([
      { type: "fight-start", sequence: 1 },
    ]);
    // Sin cambio no vuelve a emitir.
    expect(deriveHeroFightEvents(next, { ...next }, counter())).toEqual([]);
  });

  it("deriveHeroFightEvents: own GTS is controllable", () => {
    const prev = state(fightState({ serial: 1, actor: -1 }));
    const next = state(fightState({ serial: 2, actor: 38 }));
    expect(deriveHeroFightEvents(prev, next, counter())).toEqual([
      { type: "turn-end", sequence: 1, actorId: "-1" },
      { type: "turn-start", sequence: 2, actorId: "38", controllable: true },
    ]);
  });

  it("deriveHeroFightEvents: other actor GTS is not controllable", () => {
    const prev = state(fightState({ serial: 0 }));
    const next = state(fightState({ serial: 1, actor: -1 }));
    expect(deriveHeroFightEvents(prev, next, counter())).toEqual([
      { type: "turn-start", sequence: 1, actorId: "-1", controllable: false },
    ]);
    const other = state(fightState({ serial: 2, actor: 39 }));
    const [, start] = deriveHeroFightEvents(next, other, counter());
    expect(start).toMatchObject({ actorId: "39", controllable: false });
  });

  it("deriveHeroFightEvents: controlled actor (AI) counts as controllable", () => {
    const prev = state(fightState({ serial: 1, actor: -1 }));
    // `GTS` de la invocación y `AI` ya aplicado.
    const next = state(fightState({ serial: 2, actor: -2, controlled: -2 }));
    const [, start] = deriveHeroFightEvents(prev, next, counter());
    expect(start).toMatchObject({ actorId: "-2", controllable: true });
    // `AI-2` llega después del `GTS-2` (controlinvo.jsonl): vuelve a salir `turn-start`.
    const early = state(fightState({ serial: 2, actor: -2 }));
    expect(deriveHeroFightEvents(early, next, counter())).toEqual([
      { type: "turn-start", sequence: 1, actorId: "-2", controllable: true },
    ]);
  });

  it("deriveHeroFightEvents: spectator never controllable", () => {
    const prev = state(fightState({ serial: 0, spectator: true }));
    const next = state(
      fightState({ serial: 1, actor: 38, controlled: 38, spectator: true }),
    );
    expect(deriveHeroFightEvents(prev, next, counter())).toEqual([
      { type: "turn-start", sequence: 1, actorId: "38", controllable: false },
    ]);
  });

  it("deriveHeroFightEvents: repeated actor still emits turn-start", () => {
    const prev = state(fightState({ serial: 3, actor: 38 }));
    const next = state(fightState({ serial: 4, actor: 38 }));
    expect(deriveHeroFightEvents(prev, next, counter())).toEqual([
      { type: "turn-end", sequence: 1, actorId: "38" },
      { type: "turn-start", sequence: 2, actorId: "38", controllable: true },
    ]);
  });

  it("deriveHeroFightEvents: turn-end before turn-start", () => {
    const open = state(fightState({ serial: 1, actor: 38 }));
    // GTF: turno cerrado.
    const closed = state(fightState({ serial: 1, actor: null }));
    expect(deriveHeroFightEvents(open, closed, counter())).toEqual([
      { type: "turn-end", sequence: 1, actorId: "38" },
    ]);
    // GTF y GTS en el mismo cambio: orden turn-end, turn-start.
    const next = state(fightState({ serial: 2, actor: 39 }));
    const events = deriveHeroFightEvents(open, next, counter());
    expect(types(events)).toEqual(["turn-end", "turn-start"]);
    expect(events.map((e) => e.sequence)).toEqual([1, 2]);
    // Un cambio sin turno nuevo no abre otro turno.
    expect(deriveHeroFightEvents(closed, { ...closed }, counter())).toEqual([]);
  });

  it("deriveHeroFightEvents: GE emits fight-end last", () => {
    const open = state(fightState({ serial: 2, actor: 38 }));
    const ended = state(fightState({ phase: "ended", serial: 2, actor: 38 }));
    expect(types(deriveHeroFightEvents(open, ended, counter()))).toEqual([
      "turn-end",
      "fight-end",
    ]);
    // Pelea vaciada: también fight-end, siempre el último.
    const gone = state(null);
    const events = deriveHeroFightEvents(open, gone, counter());
    expect(types(events)).toEqual(["turn-end", "fight-end"]);
    expect(events.map((e) => e.sequence)).toEqual([1, 2]);
    // Pasar de `ended` a `null` no repite el fin.
    expect(deriveHeroFightEvents(ended, gone, counter())).toEqual([]);
    // Fuera de pelea no hay eventos.
    expect(deriveHeroFightEvents(gone, { ...gone }, counter())).toEqual([]);
  });
});

describe("scenario fight-3", () => {
  it("scenario fight-3 switches to playing hero and back to primary", async () => {
    const text = Object.values(raw)[0];
    expect(typeof text, "falta sprint20-fight-3.jsonl").toBe("string");
    const records = String(text)
      .split("\n")
      .filter((l) => l.trim() !== "")
      .map(parseRecord);
    const clock = createFakeClock();
    const replay = createReplayTransport(records, {
      clock,
      speed: 1,
      gate: false,
    });
    const manager = createHeroesManager({
      clock,
      opener: () => Promise.resolve(),
      closer: () => Promise.resolve(),
    });
    manager.attachPrimary();
    manager.enable();
    for (const label of ["Cuenta 2", "Cuenta 3"]) {
      const id = manager.add(label);
      await manager.connect(id, { background: true });
    }

    const accounts = [
      ["h1", "dctest1", 38],
      ["h2", "dctest2", 39],
      ["h3", "dctest3", 40],
    ] as const;
    const sessions = accounts.map(([id]) =>
      createSession({ id, transport: replay, lang: HUD_LANG, clock }),
    );
    /** `activeId` tras cada turno controlable y tras cada `fight-end`. */
    const trace: Array<{ id: string; type: string; active: string | null }> =
      [];
    const turns: string[] = [];
    sessions.forEach((session, i) => {
      const id = accounts[i]?.[0] ?? "";
      const epoch =
        manager.snapshot().sessions.find((r) => r.id === id)?.epoch ?? 0;
      const seq = counter();
      let prev = session.getState();
      session.subscribe((next) => {
        const events = [
          ...deriveHeroEvents(prev, next, seq),
          ...deriveHeroFightEvents(prev, next, seq),
        ];
        prev = next;
        for (const ev of events) {
          manager.receive(id, epoch, ev);
          if (ev.type === "turn-start" && ev.controllable) {
            turns.push(`${id}:${ev.actorId}`);
          }
          if (
            (ev.type === "turn-start" && ev.controllable) ||
            ev.type === "fight-end"
          ) {
            trace.push({
              id,
              type: ev.type,
              active: manager.snapshot().activeId,
            });
          }
        }
      });
    });
    for (const [i, [, account, characterId]] of accounts.entries()) {
      const result = sessions[i]?.do({
        type: "login",
        account,
        password: "xxx",
        serverId: 2,
        characterId,
      });
      expect(result?.ok).toBe(true);
    }
    await clock.runUntilIdle();
    for (const s of sessions) s.dispose();

    // Cada héroe juega su turno (cada uno su propio personaje como actor controlable). El orden
    // entre sesiones depende de la cadencia de la réplica, no de la pelea grabada.
    expect([...turns].sort()).toEqual(["h1:38", "h2:39", "h3:40"]);
    const starts = trace.filter((t) => t.type === "turn-start");
    expect(starts).toHaveLength(3);
    // La vista salta a la sesión cuyo turno empieza.
    for (const t of starts) expect(t.active).toBe(t.id);
    // Y tras `GE` en las tres, vuelve a la principal.
    // Al terminar la pelea en las tres, vuelve a la principal.
    expect(manager.snapshot().activeId).toBe("h1");
    expect(manager.snapshot().servingId).toBeNull();
  });
});

describe("turnAttention", () => {
  it("turnAttention: flashes only when unfocused", () => {
    expect(
      turnAttention({ notice: "turn-active", focused: false, name: "Dcdos" }),
    ).toEqual({ title: "Te toca: Dcdos · Demonis", flash: true });
    // Con foco: el título vuelve a «Demonis» y no parpadea.
    expect(
      turnAttention({ notice: "turn-active", focused: true, name: "Dcdos" }),
    ).toEqual({ title: "Demonis", flash: false });
    // Fin de turno, con o sin foco.
    for (const focused of [true, false]) {
      expect(
        turnAttention({ notice: "turn-end", focused, name: "Dcdos" }),
      ).toEqual({ title: "Demonis", flash: false });
    }
    // Sin aviso: no se toca el título.
    expect(
      turnAttention({ notice: null, focused: false, name: "Dcdos" }),
    ).toEqual({ title: null, flash: false });
  });
});
