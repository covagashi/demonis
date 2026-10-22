import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit/index";
import { parseFightAction } from "../../src/packets/fightActions";
import { parseServer, type ServerPacket } from "../../src/registry";

/**
 * Parsers de pelea y de cambio de control (sprint 17, T2). Las líneas marcadas SINTÉTICO se
 * construyen con los formatos verificados en el Java de Demonis; los goldens
 * `fixtures/golden/fight/*.jsonl` los graba T7 contra el Docker.
 */

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

describe("fight packets", () => {
  it("parses GJK placement and duel", () => {
    expect(parse("GJK2|0|1|0|45000|4")).toEqual({
      kind: "fight.join",
      state: 2,
      canCancel: false,
      duel: true,
      spectator: false,
      placementMs: 45000,
      fightType: 4,
    });
    expect(parse("GJK2|1|1|0|0|0")).toMatchObject({
      canCancel: true,
      duel: true,
      placementMs: 0,
      fightType: 0,
    });
    expect(parse("GJK3|0|0|0|0|4")).toMatchObject({ state: 3 });
    expect(parse("GJK2|2|1|0|0|0").kind).toBe("malformed");
    expect(parse("GJK2|0|1|0|45000").kind).toBe("malformed");
  });

  it("parses GP places with my team", () => {
    // `a` = 0, `O` = 40, `b` = 1, `s` = 18: (hi & 15) << 6 | lo.
    expect(parse("GPaObs|ba|1")).toEqual({
      kind: "fight.places",
      teams: [[40, 82], [64]],
      myTeam: 1,
    });
    const real = parse("GPaObscjc2e4fKgjgugOgT|aPa1cOc1dHeeene3gmgW|0");
    expect(real).toMatchObject({ kind: "fight.places", myTeam: 0 });
    if (real.kind === "fight.places") {
      expect(real.teams[0]).toHaveLength(10);
      expect(real.teams[1]).toHaveLength(10);
    }
    expect(parse("GPaOb|ba|0").kind).toBe("malformed");
    expect(parse("GP|a!|0").kind).toBe("malformed");
    expect(parse("GP||0")).toEqual({
      kind: "fight.places",
      teams: [[], []],
      myTeam: 0,
    });
  });

  it("parses GIC list with trailing pipe", () => {
    expect(parse("GIC|12345;312;1|-1;311;1|")).toEqual({
      kind: "fight.positions",
      entries: [
        { id: 12345, cell: 312 },
        { id: -1, cell: 311 },
      ],
    });
    expect(parse("GIC|12345;312;1")).toEqual({
      kind: "fight.positions",
      entries: [{ id: 12345, cell: 312 }],
    });
    expect(parse("GICe")).toEqual({ kind: "fight.positionError" });
  });

  it("parses GR GS GTL GTF GTR GAS GV FC", () => {
    expect(parse("GR112345")).toEqual({
      kind: "fight.ready",
      ready: true,
      id: 12345,
    });
    expect(parse("GR0-2")).toEqual({
      kind: "fight.ready",
      ready: false,
      id: -2,
    });
    expect(parse("GS")).toEqual({ kind: "fight.start" });
    expect(parse("GTL|12345|-1")).toEqual({
      kind: "fight.turnList",
      ids: [12345, -1],
    });
    expect(parse("GTL|12345|-1\0")).toEqual({
      kind: "fight.turnList",
      ids: [12345, -1],
    });
    expect(parse("GTF12345")).toEqual({ kind: "fight.turnEnd", id: 12345 });
    expect(parse("GTR12345")).toEqual({ kind: "fight.turnReady", id: 12345 });
    expect(parse("GAS12345")).toEqual({
      kind: "fight.actionsStart",
      id: 12345,
    });
    expect(parse("GV")).toEqual({ kind: "fight.leave" });
    expect(parse("FC")).toEqual({ kind: "fight.closedNotice" });
  });

  it("parses GTS with and without total", () => {
    expect(parse("GTS12345|60000|1")).toEqual({
      kind: "fight.turnStart",
      id: 12345,
      durationMs: 60000,
      total: 1,
      passive: false,
    });
    expect(parse("GTS12345|60000")).toEqual({
      kind: "fight.turnStart",
      id: 12345,
      durationMs: 60000,
      total: null,
      passive: false,
    });
    expect(parse("GTS-1|30000|4|1")).toMatchObject({
      id: -1,
      total: 4,
      passive: true,
    });
    expect(parse("GTS12345").kind).toBe("malformed");
  });

  it("parses GTM dead and invisible", () => {
    expect(parse("GTM|12345;0;55;6;3;312;;55|-1;1")).toEqual({
      kind: "fight.turnStats",
      entries: [
        {
          id: 12345,
          dead: false,
          hp: 55,
          ap: 6,
          mp: 3,
          cell: 312,
          hpMax: 55,
        },
        { id: -1, dead: true },
      ],
    });
    expect(parse("GTM|7;0;20;6;3;-1;;30")).toMatchObject({
      entries: [{ id: 7, dead: false, cell: null, hp: 20, hpMax: 30 }],
    });
    expect(parse("GTM|7;0;20;6")).toMatchObject({ kind: "malformed" });
  });

  it("parses GAF n and id", () => {
    expect(parse("GAF0|12345")).toEqual({
      kind: "fight.actionsEnd",
      n: 0,
      id: 12345,
    });
    expect(parse("GAF2|-1")).toEqual({
      kind: "fight.actionsEnd",
      n: 2,
      id: -1,
    });
    expect(parse("GAF2").kind).toBe("malformed");
  });

  it("parses GIE with empty values", () => {
    expect(parse("GIE111;12345;2;;;;1;143;12345")).toEqual({
      kind: "fight.effect",
      effectId: 111,
      targetId: 12345,
      values: ["2", "", "", ""],
      turns: 1,
      spellId: 143,
      casterId: 12345,
    });
    expect(parse("GIE168;12345;1;2;3;4;2;99")).toMatchObject({
      values: ["1", "2", "3", "4"],
      casterId: null,
    });
    expect(parse("GIE111;12345;2").kind).toBe("malformed");
  });

  it("parses Gd and GdOK GdKO", () => {
    expect(parse("Gd2;0;;15;0;15;0;")).toEqual({
      kind: "fight.challenge",
      type: 2,
      targetId: null,
      xpBonus: 15,
      dropBonus: 15,
    });
    expect(parse("Gd5;1;-12;10;0;20;0;extra")).toMatchObject({
      type: 5,
      targetId: -12,
      xpBonus: 10,
      dropBonus: 20,
    });
    expect(parse("GdOK2")).toEqual({
      kind: "fight.challengeResult",
      type: 2,
      success: true,
      culprit: null,
      failedTurn: null,
    });
    expect(parse("GdKO2")).toMatchObject({ success: false, culprit: null });
    expect(parse("GdKO2;D%C3%A9j%C3%A0%20vu;3")).toEqual({
      kind: "fight.challengeResult",
      type: 2,
      success: false,
      culprit: "Déjà vu",
      failedTurn: 3,
    });
    // `%` mal formado: se deja el texto tal cual.
    expect(parse("GdKO7;50%;1")).toMatchObject({
      culprit: "50%",
      failedTurn: 1,
    });
  });

  it("parses GDZ and GDC with several entries", () => {
    expect(parse("GDZ+250;1;7")).toEqual({
      kind: "fight.zone",
      entries: [{ add: true, cell: 250, size: 1, color: 7 }],
    });
    expect(parse("GDZ+250;0;3|-251;0;3")).toEqual({
      kind: "fight.zone",
      entries: [
        { add: true, cell: 250, size: 0, color: 3 },
        { add: false, cell: 251, size: 0, color: 3 },
      ],
    });
    expect(parse("GDZ250;1;7").kind).toBe("malformed");
    expect(parse("GDC250;Haaaaaaaaz3005;")).toEqual({
      kind: "map.cellOverride",
      entries: [{ cell: 250, data: "Haaaaaaaaz3005" }],
    });
    expect(parse("GDC199;Haaaaaaaaa3005;|201;Haaaaaaaaa3005;")).toMatchObject({
      entries: [
        { cell: 199, data: "Haaaaaaaaa3005" },
        { cell: 201, data: "Haaaaaaaaa3005" },
      ],
    });
    expect(parse("GDC199|201")).toEqual({
      kind: "map.cellOverride",
      entries: [
        { cell: 199, data: null },
        { cell: 201, data: null },
      ],
    });
    // `GDC` sin datos ni coma no es `GDK` ni `GDM`.
    expect(parse("GDC250")).toMatchObject({
      entries: [{ cell: 250, data: null }],
    });
  });

  it("parses GE pvm winner loser and drops with rarity", () => {
    // SINTÉTICO con el formato verificado (`Fight.java:6562-6572`, 14 campos por línea). El
    // ejemplo del sprint lleva un `;` de más antes de los botines: aquí va corregido.
    const line =
      "GE52130;20|-1|0|2;12345;Dcuno;12;0;0;0;5000;5132;6000;132;;286~2,8063~1~3;54|0;-1;31;2;0;1;0;0;0;;;;|";
    expect(parse(line)).toEqual({
      kind: "fight.end",
      durationMs: 52130,
      stars: 20,
      initiatorId: -1,
      type: 0,
      lines: [
        {
          kind: "xp",
          result: 2,
          id: 12345,
          name: "Dcuno",
          level: 12,
          bonus: 0,
          dead: false,
          xpMin: 0,
          xp: 5000,
          xpMax: 5132,
          xpWon: 6000,
          xpGuild: 132,
          xpMount: 0,
          drops: [
            { templateId: 286, quantity: 2, rarity: null },
            { templateId: 8063, quantity: 1, rarity: 3 },
          ],
          kamas: 54,
        },
        {
          kind: "xp",
          result: 0,
          id: -1,
          name: "31",
          level: 2,
          bonus: 0,
          dead: true,
          xpMin: 0,
          xp: 0,
          xpMax: 0,
          xpWon: 0,
          xpGuild: 0,
          xpMount: 0,
          drops: [],
          kamas: 0,
        },
      ],
    });
    // Sin estrellas ni `|` final; recaudador y cofre.
    expect(parse("GE1000|5|0|6;286~1;40|")).toMatchObject({
      stars: null,
      lines: [{ kind: "chest", drops: [{ templateId: 286 }], kamas: 40 }],
    });
    expect(parse("GE1000|5|0|5;9;Rec;7;0;0;1;2;3;;4;;;5")).toMatchObject({
      lines: [{ kind: "xp", result: 5, xpGuild: 4, kamas: 5 }],
    });
    expect(parse("GE1000|5|2|0;1;a;1;0;0").kind).toBe("malformed");
    expect(parse("GE1000|5|0|9;1;a").kind).toBe("malformed");
  });

  it("parses GE aggression line by client indexes", () => {
    // Conquista (Fight.java:6641-6648): `...;<winD>;;0;0;0;0;0|`.
    const line =
      "GE90000|77|1|2;77;Dcuno;50;0;0;1000;1500;2000;120;4;0;0;;0;0;0;0;0;0|0;78;Otro;50;0;1;1000;1100;2000;0;4;3;0;;0;0;0;0;0|";
    const packet = parse(line);
    expect(packet).toMatchObject({
      kind: "fight.end",
      type: 1,
      initiatorId: 77,
      stars: null,
    });
    if (packet.kind !== "fight.end") throw new Error("se esperaba fight.end");
    expect(packet.lines).toEqual([
      {
        kind: "honor",
        result: 2,
        id: 77,
        name: "Dcuno",
        level: 50,
        bonus: 0,
        dead: false,
        honorMin: 1000,
        honor: 1500,
        honorMax: 2000,
        honorWon: 120,
        grade: 4,
        dishonor: 0,
        dishonorWon: 0,
        alignment: null,
        drops: [],
        kamas: 0,
        xpMin: 0,
        xp: 0,
        xpMax: 0,
        xpWon: 0,
      },
      expect.objectContaining({
        kind: "honor",
        result: 0,
        id: 78,
        dead: true,
        dishonor: 3,
      }),
    ]);
    // Agresión: la línea suelta `;;0;0;0;0;0|` (Fight.java:6624) no da línea.
    const loose = parse(
      "GE1|1|1|2;1;A;5;0;0;1;2;3;4;5;6;7;;;9;0;0;0;0|;;0;0;0;0;0|",
    );
    if (loose.kind !== "fight.end") throw new Error("se esperaba fight.end");
    expect(loose.lines).toHaveLength(1);
    expect(loose.lines[0]).toMatchObject({
      kind: "honor",
      kamas: 9,
      dishonorWon: 7,
    });
  });

  it("parses AI Aa AB XC SC SLA", () => {
    expect(parse("AI12345")).toEqual({
      kind: "account.playedId",
      id: 12345,
      source: "AI",
    });
    expect(parse("Aa-3")).toEqual({
      kind: "account.playedId",
      id: -3,
      source: "Aa",
    });
    expect(
      parse("AB12345|Dcuno|12|8|0|80|ffebcd|-1|1a2b|2a,3b~2~1;2c,3c~1~2"),
    ).toEqual({
      kind: "account.leaderInfo",
      id: 12345,
      name: "Dcuno",
      level: 12,
      classId: 8,
      sex: 0,
      gfx: 80,
      colors: [0xffebcd, null, 0x1a2b],
      items: "2a,3b~2~1;2c,3c~1~2",
    });
    expect(parse("AB1|N|1|1|0|10|-1|-1|-1|")).toMatchObject({
      colors: [null, null, null],
      items: "",
    });
    expect(parse("XC1,3|-7;-8;")).toEqual({
      kind: "demonis.controllableSummons",
      count: 1,
      max: 3,
      ids: [-7, -8],
    });
    expect(parse("XC0,1|")).toMatchObject({ ids: [] });
    expect(parse("SC")).toEqual({
      kind: "spell.cooldown",
      spellId: null,
      turns: null,
    });
    expect(parse("SC141;3")).toEqual({
      kind: "spell.cooldown",
      spellId: 141,
      turns: 3,
    });
    expect(parse("SLA12345,141,312,2")).toEqual({
      kind: "spell.launchedCooldown",
      fighterId: 12345,
      spellId: 141,
      cell: 312,
      cooldown: 2,
    });
    expect(parse("SLA12345,141,312").kind).toBe("malformed");
    expect(parse("SLA12345,141,312,-1").kind).toBe("malformed");
    expect(parse("SLo-")).toEqual({ kind: "spell.option", canSeeAll: false });
    expect(parse("SLo+")).toEqual({ kind: "spell.option", canSeeAll: true });
    expect(parse("SLo?").kind).toBe("malformed");
  });
});

/** Una fila por tipo de la tabla «Acciones `GA` en pelea». */
const TABLE: readonly (readonly [number, string, object])[] = [
  [1, "aabcde", { t: "move", path: "aabcde" }],
  [
    100,
    "-1,-12,2",
    { t: "lp", type: 100, targetId: -1, delta: -12, element: 2 },
  ],
  [108, "5,+8", { t: "lp", type: 108, targetId: 5, delta: 8, element: null }],
  [110, "5,-3,1", { t: "lp", type: 110, targetId: 5, delta: -3, element: 1 }],
  [101, "5,-2", { t: "ap", type: 101, targetId: 5, delta: -2 }],
  [102, "5,-0", { t: "ap", type: 102, targetId: 5, delta: 0 }],
  [111, "5,+1", { t: "ap", type: 111, targetId: 5, delta: 1 }],
  [120, "5,-1", { t: "ap", type: 120, targetId: 5, delta: -1 }],
  [168, "5,-1", { t: "ap", type: 168, targetId: 5, delta: -1 }],
  [127, "5,-1", { t: "mp", type: 127, targetId: 5, delta: -1 }],
  [128, "5,+2", { t: "mp", type: 128, targetId: 5, delta: 2 }],
  [129, "5,-3", { t: "mp", type: 129, targetId: 5, delta: -3 }],
  [78, "5,+1", { t: "mp", type: 78, targetId: 5, delta: 1 }],
  [169, "5,-1", { t: "mp", type: 169, targetId: 5, delta: -1 }],
  [103, "12345", { t: "die", targetId: 12345 }],
  [104, "", { t: "tackle" }],
  [4, "5,312", { t: "teleport", targetId: 5, cell: 312 }],
  [5, "5,313", { t: "slide", targetId: 5, cell: 313 }],
  [11, "5,3", { t: "direction", targetId: 5, dir: 3 }],
  [50, "9", { t: "carry", carriedId: 9 }],
  [51, "340", { t: "throw", cell: 340 }],
  [52, "9,341", { t: "uncarry", carriedId: 9, cell: 341 }],
  [950, "5,17,1", { t: "state", targetId: 5, stateId: 17, on: true }],
  [950, "5,17,0", { t: "state", targetId: 5, stateId: 17, on: false }],
  [150, "5,2,1", { t: "invisible", targetId: 5, turns: 2 }],
  [150, "5,0", { t: "invisible", targetId: 5, turns: 0 }],
  [
    300,
    "141,311,1500,5,0,-1,0",
    {
      t: "spell",
      spellId: 141,
      cell: 311,
      gfx: 1500,
      level: 5,
      visualType: 0,
      anim: { kind: "none" },
      front: false,
    },
  ],
  [301, "0", { t: "critical", weapon: true, raw: "0" }],
  [302, "141", { t: "criticalFail", spellId: 141 }],
  [303, "311", { t: "weapon", cell: 311 }],
  [305, "", { t: "weaponFail" }],
  [
    306,
    "73,250,1,2,1,-1",
    { t: "trap", spellId: 73, cell: 250, gfx: 1, level: 2, casterId: -1 },
  ],
  [
    307,
    "73,250, 0, 1, 1,-1",
    { t: "glyph", spellId: 73, cell: 250, gfx: 0, level: 1, casterId: -1 },
  ],
  [308, "5,2", { t: "dodgeAp", targetId: 5, value: 2 }],
  [309, "5,1", { t: "dodgeMp", targetId: 5, value: 1 }],
  [112, "5,10,3", { t: "buff", type: 112, targetId: 5, value: 10, turns: 3 }],
  [118, "5,-10,2", { t: "buff", type: 118, targetId: 5, value: -10, turns: 2 }],
  [2114, "5,4,-1", { t: "buff", type: 2114, targetId: 5, value: 4, turns: -1 }],
  [200, "312,2", { t: "objectFrame", cell: 312, frame: 2 }],
  [
    208,
    "312,100,0,-1,3",
    {
      t: "visual",
      type: 208,
      cell: 312,
      gfx: 100,
      visualType: 0,
      anim: "-1",
      level: 3,
    },
  ],
  [
    228,
    "312,100,0,-1,3",
    {
      t: "visual",
      type: 228,
      cell: 312,
      gfx: 100,
      visualType: 0,
      anim: "-1",
      level: 3,
    },
  ],
  [999, "GDZ+250;1;7", { t: "command", line: "GDZ+250;1;7" }],
  [105, "5,12", { t: "message", type: 105, targetId: 5, values: ["12"] }],
  [
    164,
    "5,12,3",
    { t: "message", type: 164, targetId: 5, values: ["12", "3"] },
  ],
  [106, "5,1", { t: "message", type: 106, targetId: 5, values: ["1"] }],
  [107, "5", { t: "message", type: 107, targetId: 5, values: [] }],
  [130, "5,40", { t: "message", type: 130, targetId: 5, values: ["40"] }],
  [132, "5", { t: "message", type: 132, targetId: 5, values: [] }],
  [140, "5", { t: "message", type: 140, targetId: 5, values: [] }],
  [151, "5,9", { t: "message", type: 151, targetId: 5, values: ["9"] }],
  [166, "5,9", { t: "message", type: 166, targetId: 5, values: ["9"] }],
  [149, "5,9,1", { t: "message", type: 149, targetId: 5, values: ["9", "1"] }],
  [165, "5,9", { t: "message", type: 165, targetId: 5, values: ["9"] }],
  [2011, "5,9", { t: "message", type: 2011, targetId: 5, values: ["9"] }],
  [0, "", { t: "reject" }],
  [900, "7", { t: "duel", type: 900, otherId: 7, error: null }],
  [901, "7", { t: "duel", type: 901, otherId: 7, error: null }],
  [902, "7", { t: "duel", type: 902, otherId: 7, error: null }],
  [903, "o", { t: "duel", type: 903, otherId: null, error: "o" }],
];

describe("parseFightAction", () => {
  it("parseFightAction: table", () => {
    for (const [type, params, expected] of TABLE) {
      expect(parseFightAction(type, params), `${type} ${params}`).toEqual(
        expected,
      );
    }
    // Todos los tipos de la tabla del sprint tienen al menos una fila.
    const covered = new Set(TABLE.map(([type]) => type));
    for (const type of [
      1, 100, 108, 110, 101, 102, 111, 120, 168, 127, 128, 129, 78, 169, 103,
      104, 4, 5, 11, 50, 51, 52, 950, 150, 300, 301, 302, 303, 305, 306, 307,
      308, 309, 200, 208, 228, 999, 105, 164, 106, 107, 130, 132, 140, 151, 166,
      149, 165, 2011, 0, 900, 901, 902, 903,
    ]) {
      expect(covered.has(type), `tipo ${type}`).toBe(true);
    }
  });

  it("parseFightAction: spell anim variants and unknown", () => {
    expect(parseFightAction(300, "141,311,1500,5,0,-2,1")).toMatchObject({
      anim: { kind: "noneWithEffect" },
      front: true,
    });
    expect(parseFightAction(300, "141,311,1500,5,0,3,0")).toMatchObject({
      anim: { kind: "names", names: ["anim3"] },
    });
    expect(parseFightAction(300, "141,311,1500,5,0,3~4~hit,0")).toMatchObject({
      anim: { kind: "names", names: ["anim3", "anim4", "hit"] },
    });
    expect(parseFightAction(9999, "x")).toEqual({
      t: "unknown",
      type: 9999,
      params: "x",
      error: null,
    });
    const bad = parseFightAction(129, "5");
    expect(bad).toMatchObject({ t: "unknown", type: 129, params: "5" });
    expect(bad.t === "unknown" && bad.error).toEqual(expect.any(String));
    expect(parseFightAction(1, "")).toMatchObject({ t: "unknown" });
    expect(parseFightAction(103, "abc")).toMatchObject({ t: "unknown" });
    expect(parseFightAction(999, "")).toMatchObject({ t: "unknown" });
    // Buff sin duración: 0.
    expect(parseFightAction(112, "5,10")).toMatchObject({ turns: 0 });
  });

  it("parseFightAction: 999 wraps GDZ", () => {
    const action = parseFightAction(999, "GDZ+250;1;7");
    expect(action).toEqual({ t: "command", line: "GDZ+250;1;7" });
    // La línea envuelta se procesa como si llegara sola.
    if (action.t !== "command") throw new Error("se esperaba command");
    expect(parse(action.line)).toEqual({
      kind: "fight.zone",
      entries: [{ add: true, cell: 250, size: 1, color: 7 }],
    });
    expect(parseFightAction(999, "GDC250;Haaaaaaaaz3005;")).toEqual({
      t: "command",
      line: "GDC250;Haaaaaaaaz3005;",
    });
  });

  it("parseFightAction: summon entry is a fighter GM", () => {
    const params = "+150;1;0;-1;31;-2;1563^100;2;-1;-1;-1;0,0,0,0;30;4;3;1";
    for (const type of [180, 181, 780, 147, 185, 2144]) {
      const action = parseFightAction(type, params);
      expect(action, String(type)).toMatchObject({
        t: "summon",
        type,
        entry: {
          op: "add",
          actor: { type: "fighterMonster", cell: 150, id: -1, team: 1 },
        },
      });
    }
    // Sin `+` o con una entrada que no cuadra: unknown con error.
    expect(parseFightAction(180, "150;1;0;-1;31;-2")).toMatchObject({
      t: "unknown",
      type: 180,
    });
    expect(parseFightAction(180, "+150;1")).toMatchObject({
      t: "unknown",
      type: 180,
    });
  });
});

describe("fight emitters", () => {
  it("emits fight lines", () => {
    expect(out.fight.place(312)).toBe("Gp312");
    expect(out.fight.swap(5)).toBe("Gm5");
    expect(out.fight.moveControlled(5, 311)).toBe("Gm5;311");
    expect(out.fight.ready(true)).toBe("GR1");
    expect(out.fight.ready(false)).toBe("GR0");
    expect(out.fight.castSpell(141, 311)).toBe("GA300141;311");
    expect(out.fight.weaponAttack(311)).toBe("GA303311");
    expect(out.fight.pass()).toBe("Gt");
    expect(out.fight.leave()).toBe("GQ");
    expect(out.fight.kick(7)).toBe("GQ7");
    expect(out.fight.challenge(7)).toBe("GA9007");
    expect(out.fight.acceptChallenge(7)).toBe("GA9017");
    expect(out.fight.refuseChallenge(7)).toBe("GA9027");
    expect(() => out.fight.place(1.5)).toThrow(RangeError);
    expect(Object.isFrozen(out.fight)).toBe(true);
  });
});
