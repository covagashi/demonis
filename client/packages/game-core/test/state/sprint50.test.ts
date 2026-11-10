import { describe, expect, it } from "vitest";
import { handleIntent } from "../../src/intents/index";
import type { LangData } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import { buildActorMenu } from "../../src/selectors/actorMenu";
import {
  effectTurns,
  selectFighterInfo,
} from "../../src/selectors/fighterInfo";
import { fightFxCommands } from "../../src/selectors/fightFx";
import { fightLogLines } from "../../src/selectors/fightLog";
import type { FightState } from "../../src/state/fight";
import type { SessionState } from "../../src/state/types";
import { feed, makeFight, makeFighter } from "../helpers";
import { enterWorld, OWN_ID } from "../movement/harness";

const lines = (o: { effects: { type: string; line?: string }[] }): string[] =>
  o.effects.flatMap((e) => (e.type === "send" && e.line ? [e.line] : []));

const LANG = {
  lang: { PLAYER_SET_FLAG: "<b>%1</b> ha enseñado la celda <b>%2</b>." },
  effects: {
    E: {
      "111": { c: 1, d: "+#1{~1~2 a }#2 PA", o: "+" },
      "950": { c: 71, d: "Estado #3", o: "/" },
    },
  },
  states: {
    ST: {
      "1": { d: true, n: "Borracho", s: "" },
      "8": { d: false, n: "Oculto en el banner", s: "" },
      "2": { d: true, n: "Buscador de almas", s: "Buscador" },
    },
  },
  spells: { S: { "212": { n: "Pression" } } },
} as unknown as LangData;

/** Pelea activa: yo (equipo 0, celda 28) y un monstruo (equipo 1, celda 100). */
function fighting(over: Partial<FightState> = {}): SessionState {
  const base = enterWorld().session.getState();
  return {
    ...base,
    fight: makeFight({
      phase: "active",
      myTeam: 0,
      fighters: new Map([
        [OWN_ID, makeFighter(OWN_ID, { cell: 28, ap: 6, mp: 3 })],
        [-1, makeFighter(-1, { team: 1, cell: 100, hp: 30, hpMax: 40 })],
      ]),
      turnOrder: [OWN_ID, -1],
      ...over,
    }),
  };
}

describe("sprint 50: casilla enseñada (T2, Gf)", () => {
  it("in fight, every Gf adds a flag event that draws the flag and writes PLAYER_SET_FLAG", () => {
    // `Fight.java:2955-2968`: `Gf<id>|<celda>` llega a todo el equipo, también repetido.
    const s = feed(reduce, fighting(), ["Gf-1|284", "Gf-1|284"], 4000);
    const flags = s.fight?.events.filter((e) => e.action.t === "flag") ?? [];
    expect(flags).toHaveLength(2);
    expect(fightFxCommands(flags.slice(0, 1), s, LANG)).toEqual([
      { kind: "cellMark", actorId: -1, cell: 284, durationMs: 3675 },
    ]);
    expect(
      fightLogLines(flags.slice(0, 1), s, LANG).map((l) => l.parts[0]),
    ).toEqual([{ t: "text", v: "-1 ha enseñado la celda 284." }]);
    expect(s.world.mapScene.cellMarks.get(-1)).toBe(284);
  });

  it("out of fight Gf only keeps the mark (same mark: same state)", () => {
    const base = enterWorld().session.getState();
    const once = feed(reduce, base, ["Gf38|120"]);
    expect(once.world.mapScene.cellMarks.get(38)).toBe(120);
    expect(feed(reduce, once, ["Gf38|120"])).toBe(once);
  });

  it("fightShowCell sends Gf<cell>; refused out of fight and to a spectator", () => {
    expect(
      lines(
        handleIntent(fighting(), { type: "fightShowCell", cell: 284 }, 0, LANG),
      ),
    ).toEqual(["Gf284"]);
    expect(
      handleIntent(
        fighting({ spectator: true }),
        { type: "fightShowCell", cell: 284 },
        0,
        LANG,
      ).result,
    ).toMatchObject({ ok: false, reason: "phase" });
    expect(
      handleIntent(
        enterWorld().session.getState(),
        { type: "fightShowCell", cell: 284 },
        0,
        LANG,
      ).result,
    ).toMatchObject({ ok: false, reason: "phase" });
    expect(
      handleIntent(fighting(), { type: "fightShowCell", cell: -3 }, 0, LANG)
        .result,
    ).toMatchObject({ ok: false, reason: "invalid" });
  });
});

describe("sprint 50: objetivo del reto (T2, Gdi)", () => {
  const challenge = (over: Partial<FightState["challenges"][number]> = {}) => ({
    type: 3,
    targetId: -1,
    xpBonus: 30,
    dropBonus: 30,
    status: "running" as const,
    ...over,
  });

  it("asks the server for the target only while the challenge runs and has a target", () => {
    const run = (s: SessionState) =>
      handleIntent(
        s,
        { type: "fightChallengeTarget", challengeType: 3 },
        0,
        LANG,
      );
    expect(lines(run(fighting({ challenges: [challenge()] })))).toEqual([
      "Gdi3",
    ]);
    expect(
      run(fighting({ challenges: [challenge({ targetId: null })] })).result,
    ).toMatchObject({
      ok: false,
      reason: "invalid",
    });
    expect(
      run(fighting({ challenges: [challenge({ status: "ok" })] })).result,
    ).toMatchObject({
      ok: false,
      reason: "invalid",
    });
    expect(run(fighting()).result).toMatchObject({
      ok: false,
      reason: "notFound",
    });
  });

  it("the answer (Gf<target>|<cell>) is a flag like any other", () => {
    const s = feed(reduce, fighting({ challenges: [challenge()] }), [
      "Gf-1|100",
    ]);
    expect(s.fight?.events.at(-1)?.action).toEqual({
      t: "flag",
      id: -1,
      cell: 100,
    });
  });
});

describe("sprint 50: atacar un recaudador (T3, GA909)", () => {
  // `fixtures/golden/guild/collector-defense.jsonl`: recaudador del gremio Jajajaja en la 283.
  const COLLECTOR =
    "GM|+283;3;0;-10000;2o,z;-6;6000^100;10;Jajajaja;7,8w33x,b,0";

  it("sends GA909<id> out of fight; refused in fight or on another actor", () => {
    const s = feed(reduce, enterWorld().session.getState(), [COLLECTOR]);
    expect(
      lines(
        handleIntent(s, { type: "attackCollector", actorId: -10000 }, 0, LANG),
      ),
    ).toEqual(["GA909-10000"]);
    expect(
      handleIntent(s, { type: "attackCollector", actorId: OWN_ID }, 0, LANG)
        .result,
    ).toMatchObject({ ok: false, reason: "invalid" });
    expect(
      handleIntent(s, { type: "attackCollector", actorId: -1 }, 0, LANG).result,
    ).toMatchObject({ ok: false, reason: "notFound" });
    expect(
      handleIntent(
        { ...s, fight: makeFight() },
        { type: "attackCollector", actorId: -10000 },
        0,
        LANG,
      ).result,
    ).toMatchObject({ ok: false, reason: "fight" });
  });

  it("the collector menu offers «Atacar», disabled for a collector of the own guild", () => {
    const s = feed(reduce, enterWorld().session.getState(), [COLLECTOR]);
    const actor = s.actors.get(-10000);
    if (actor === undefined) throw new Error("sin recaudador");
    const ctx = {
      selfId: OWN_ID,
      lang: LANG,
      availableIntents: new Set(["collectorLoot", "attackCollector"]),
      inFight: false,
    };
    expect(buildActorMenu(actor, { ...ctx, guildName: "Otro" }).at(-1)).toEqual(
      {
        id: "attackCollector",
        label: "Atacar",
        intent: { type: "attackCollector", actorId: -10000 },
      },
    );
    expect(
      buildActorMenu(actor, { ...ctx, guildName: "Jajajaja" }).at(-1),
    ).toMatchObject({
      id: "attackCollector",
      disabledReason: "Es un recaudador de tu gremio",
    });
  });
});

describe("sprint 50: ficha del luchador (T1, PlayerInfos)", () => {
  it("turns like Effect.getTurnCountStr: negative or 63+ are infinite, 1 is the last", () => {
    expect(effectTurns(-1)).toEqual({ kind: "infinite" });
    expect(effectTurns(63)).toEqual({ kind: "infinite" });
    expect(effectTurns(1)).toEqual({ kind: "last" });
    expect(effectTurns(0)).toEqual({ kind: "none" });
    expect(effectTurns(3)).toEqual({ kind: "turns", turns: 3 });
  });

  it("lists the effects on the fighter with their spell, text and icon, and the banner states", () => {
    const s = fighting({
      fighters: new Map([
        [OWN_ID, makeFighter(OWN_ID, { cell: 28, ap: 6, mp: 3 })],
        [
          -1,
          makeFighter(-1, {
            team: 1,
            cell: 100,
            hp: 30,
            hpMax: 40,
            ap: 4,
            mp: 2,
            states: new Set([8, 2, 1]),
          }),
        ],
      ]),
      effects: [
        {
          effectId: 111,
          targetId: -1,
          values: ["2", "", "", ""],
          turns: 2,
          spellId: 212,
          casterId: OWN_ID,
        },
        {
          effectId: 950,
          targetId: -1,
          values: ["", "", "1", ""],
          turns: -1,
          spellId: 212,
          casterId: OWN_ID,
        },
        {
          effectId: 111,
          targetId: OWN_ID,
          values: ["1", "", "", ""],
          turns: 1,
          spellId: 212,
          casterId: OWN_ID,
        },
      ],
    });
    const info = selectFighterInfo(s, LANG, -1);
    expect(info).toMatchObject({
      id: -1,
      team: 1,
      hp: 30,
      hpMax: 40,
      ap: 4,
      mp: 2,
      states: [
        { id: 1, name: "Borracho", short: "Borracho" },
        { id: 2, name: "Buscador de almas", short: "Buscador" },
      ],
      effects: [
        {
          spellId: 212,
          spellName: "Pression",
          text: "+2 PA",
          turns: { kind: "turns", turns: 2 },
          characteristic: 1,
          operator: "+",
        },
        {
          text: "Estado Borracho",
          turns: { kind: "infinite" },
          characteristic: 71,
        },
      ],
    });
    expect(selectFighterInfo(s, LANG, 999)).toBeNull();
  });
});
