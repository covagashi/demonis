/**
 * Eventos de héroe fuera de pelea y datos de tarjeta (sprint 19, T3).
 */

import { parseRecord } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { createFakeClock } from "../../src/clock";
import { selectHeroCard } from "../../src/heroes/card";
import { deriveHeroEvents } from "../../src/heroes/events";
import type { HeroEvent } from "../../src/heroes/types";
import { reduce } from "../../src/reduce";
import { createSession } from "../../src/session/createSession";
import { createInitialState, EMPTY_STATS_SHEET } from "../../src/state/initial";
import type { PrestigeState } from "../../src/state/prestige";
import type { SessionState } from "../../src/state/types";
import { createReplayTransport } from "../../src/transport/replay";
import { packet } from "../helpers";
import { HUD_LANG } from "../selectors/hudLang";

const raw = import.meta.glob(
  "../../../../fixtures/scenarios/ui-pregame.jsonl",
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

const ZERO = {
  vitality: 0,
  attributes: 0,
  damage: 0,
  percentDamage: 0,
  resistancePercent: 0,
  range: 0,
};

function prestigeAt(rank: number): PrestigeState {
  return {
    rank,
    max: 10,
    xp: 0,
    needed: 1,
    remaining: 1,
    percent: 0,
    enabled: true,
    bonus: ZERO,
    next: ZERO,
    tiers: null,
  };
}

function withState(patch: Partial<SessionState>): SessionState {
  return { ...createInitialState("h1"), ...patch };
}

const MAP = (id: number): SessionState["map"] =>
  ({ id }) as unknown as SessionState["map"];

describe("deriveHeroEvents", () => {
  it("emits character after ASK", () => {
    const prev = withState({ phase: "charPick" });
    const next = withState({
      phase: "entering",
      character: CHARACTER,
      map: MAP(10298),
    });
    expect(deriveHeroEvents(prev, next, counter())).toEqual([
      {
        type: "character",
        sequence: 1,
        characterId: "38",
        name: "Dcuno",
        classId: 8,
        level: 80,
        portraitId: null,
        map: "10298",
      },
    ]);
    // Sin cambio de id no vuelve a emitir.
    expect(deriveHeroEvents(next, { ...next }, counter())).toEqual([]);
    // Cambio de id: sí.
    const other = { ...next, character: { ...CHARACTER, id: 39 } };
    expect(deriveHeroEvents(next, other, counter())).toHaveLength(1);
  });

  it("emits world on map change only", () => {
    const a = withState({
      phase: "world",
      character: CHARACTER,
      map: MAP(10298),
    });
    const first = deriveHeroEvents(
      withState({ phase: "entering", character: CHARACTER }),
      a,
      counter(),
    );
    expect(first).toEqual([{ type: "world", sequence: 1, map: "10298" }]);
    expect(deriveHeroEvents(a, { ...a }, counter())).toEqual([]);
    const b = { ...a, map: MAP(10299) };
    expect(deriveHeroEvents(a, b, counter())).toEqual([
      { type: "world", sequence: 1, map: "10299" },
    ]);
    // Fuera de `world` no emite aunque cambie el mapa.
    const c = { ...a, phase: "entering" as const, map: MAP(7) };
    expect(deriveHeroEvents(a, c, counter())).toEqual([]);
  });

  it("emits disconnect on closed", () => {
    const prev = withState({ phase: "world", character: CHARACTER });
    const next = { ...prev, phase: "closed" as const };
    expect(deriveHeroEvents(prev, next, counter())).toEqual([
      { type: "disconnect", sequence: 1 },
    ]);
    expect(deriveHeroEvents(next, { ...next }, counter())).toEqual([]);
  });

  it("morph class -1 becomes null", () => {
    const prev = withState({ phase: "charPick" });
    const next = withState({
      phase: "entering",
      character: { ...CHARACTER, classId: -1 },
    });
    const [event] = deriveHeroEvents(prev, next, counter());
    expect(event).toMatchObject({
      type: "character",
      classId: null,
      map: "",
    });
  });

  it("derives prestige hero event on rank change", () => {
    const base = withState({ phase: "world", character: CHARACTER });
    expect(deriveHeroEvents(base, { ...base }, counter())).toEqual([]);
    const next = {
      ...base,
      demonis: { ...base.demonis, prestige: prestigeAt(3) },
    };
    expect(deriveHeroEvents(base, next, counter())).toEqual([
      { type: "prestige", sequence: 1, characterId: "38", prestige: 3 },
    ]);
    expect(deriveHeroEvents(next, { ...next }, counter())).toEqual([]);
    // Un ZPR|S con el mismo rango (llega tras cada As) no emite; subir de rango, sí.
    const zpr = (rank: number): string =>
      `ZPR|S|38|Dcuno|200|${rank}|10|0|3703616000|3703616000|0|1|0,0,0,0,0,0|100,10,0,0,0,0`;
    const first = reduce(base, packet(zpr(0)), 0);
    expect(deriveHeroEvents(base, first, counter())).toEqual([
      { type: "prestige", sequence: 1, characterId: "38", prestige: 0 },
    ]);
    const same = reduce(first, packet(zpr(0)), 1);
    expect(deriveHeroEvents(first, same, counter())).toEqual([]);
    const up = reduce(same, packet(zpr(1)), 2);
    expect(deriveHeroEvents(same, up, counter())).toEqual([
      { type: "prestige", sequence: 1, characterId: "38", prestige: 1 },
    ]);
  });

  it("sequence strictly increases", () => {
    const seq = counter();
    const prev = withState({ phase: "charPick" });
    const next = withState({
      phase: "world",
      character: CHARACTER,
      map: MAP(1),
      demonis: { ...prev.demonis, prestige: prestigeAt(2) },
    });
    const events = deriveHeroEvents(prev, next, seq);
    expect(events.map((e) => e.type)).toEqual([
      "character",
      "world",
      "prestige",
    ]);
    const closed = { ...next, phase: "closed" as const };
    events.push(...deriveHeroEvents(next, closed, seq));
    expect(events.map((e) => e.sequence)).toEqual([1, 2, 3, 4]);
  });
});

describe("selectHeroCard", () => {
  it("reads energy kamas and pods", () => {
    const base = createInitialState("h1");
    const state: SessionState = {
      ...base,
      phase: "world",
      account: {
        selectedServerId: 2,
      } as unknown as SessionState["account"],
      character: CHARACTER,
      map: MAP(10273),
      stats: {
        xp: { current: 0, min: 0, max: 100 },
        hp: { current: 1100, max: 1176 },
        energy: { current: 7466, max: 10000 },
        ap: 6,
        mp: 3,
        range: 0,
        regen: null,
        ...EMPTY_STATS_SHEET,
      },
      inventory: {
        ...base.inventory,
        kamas: 3042378,
        pods: { used: 10235, max: 11191 },
      },
    };
    const lang = {
      ...HUD_LANG,
      servers: { SR: { "2": { n: "Demonis" } } },
    };
    const card = selectHeroCard(state, { lang, now: 0 });
    expect(card).toEqual({
      phase: "world",
      name: "Dcuno",
      className: "Yopuka",
      level: 80,
      serverName: "Demonis",
      mapId: 10273,
      coords: { x: -2, y: 3 },
      hp: { value: 1100, max: 1176 },
      energy: { value: 7466, max: 10000 },
      pods: { value: 10235, max: 11191 },
      kamas: 3042378,
      inFight: false,
    });
  });

  it("missing data yields nulls", () => {
    const card = selectHeroCard(createInitialState("h1"), {
      lang: HUD_LANG,
      now: 0,
    });
    expect(card).toEqual({
      phase: "idle",
      name: null,
      className: null,
      level: null,
      serverName: null,
      mapId: null,
      coords: null,
      hp: null,
      energy: null,
      pods: null,
      kamas: null,
      inFight: false,
    });
  });
});

describe("scenario ui-pregame", () => {
  it("ui-pregame emits character then world", async () => {
    const text = Object.values(raw)[0];
    expect(typeof text, "falta fixtures/scenarios/ui-pregame.jsonl").toBe(
      "string",
    );
    const records = String(text)
      .split("\n")
      .filter((l) => l.trim() !== "")
      .map(parseRecord);
    const clock = createFakeClock();
    const replay = createReplayTransport(records, {
      clock,
      speed: 0,
      gate: true,
    });
    const session = createSession({
      id: "h1",
      transport: replay,
      lang: HUD_LANG,
      clock,
    });
    const seq = counter();
    const events: HeroEvent[] = [];
    let prev = session.getState();
    session.subscribe((next) => {
      events.push(...deriveHeroEvents(prev, next, seq));
      prev = next;
    });
    const result = session.do({
      type: "login",
      account: "dctest1",
      password: "xxx",
      serverId: 2,
      characterId: 38,
    });
    expect(result.ok).toBe(true);
    await clock.runUntilIdle();
    session.dispose();
    // `ZPR|S` llega en la ráfaga de entrada, antes de `GDM`: el rango 0 también es un evento.
    expect(events.map((e) => e.type)).toEqual([
      "character",
      "prestige",
      "world",
    ]);
    expect(events[0]).toMatchObject({
      characterId: "38",
      name: "Dcuno",
      classId: 8,
      level: 1,
    });
    expect(events[1]).toEqual({
      type: "prestige",
      sequence: 2,
      characterId: "38",
      prestige: 0,
    });
    expect(events[2]).toEqual({ type: "world", sequence: 3, map: "10298" });
  });
});
