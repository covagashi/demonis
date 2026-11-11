import { describe, expect, it } from "vitest";
import { selectChatLines } from "../../src/chat/model";
import { handleIntent } from "../../src/intents/index";
import { EMPTY_LANG, type LangData } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import {
  selectHouseAtDoor,
  selectIndoorHouse,
} from "../../src/selectors/house";
import { buildMountView, selectParkObjectAt } from "../../src/selectors/mount";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";

const lines = (effects: { type: string; line?: string }[]) =>
  effects.filter((e) => e.type === "send").map((e) => e.line);

// Líneas reales de fixtures/golden/guild/*.jsonl del sprint 49.
const STATS = "gSJajajaja|7|8w33x|b|0|1";
const COLLECTORS_WAITING =
  "gITM+1;1;1100|-10000;o,5,Dcuno,1794322576502,,-1,1794328576502;7y2,-1,2;1;45000;45000;7;";
const COLLECTORS_IDLE =
  "gITM+1;1;1100|-10000;o,5,Dcuno,1794322576502,,-1,1794328576502;7y2,-1,2;0;0;45000;7;";

const LANG = {
  lang: {
    TAX_ATTACKED: "<b><u>El recaudador %1</u> está siendo atacado en %2</b>",
  },
  names: { NF: { f: { 24: "Ruti" }, n: { 5: "Malo" } } },
  houses: {
    H: {
      h: { 641: { n: "Casa pequeña de Astrub" } },
      m: { 7622: 641 },
      d: { 7444: { c163: 641 } },
    },
  },
} as unknown as LangData;

function inGuild(): SessionState {
  return feed(reduce, worldState(), [STATS]);
}

describe("sprint 49: recaudadores (T2)", () => {
  it("posts the attack in the guild chat as a link, with the collector name from the lang", () => {
    const s = feed(reduce, inGuild(), ["gAAo,5|.|-1|2"], 1000);
    const last = s.chat.lines[s.chat.lines.length - 1];
    expect(last?.kind).toBe("guild");
    expect(last?.parts[0]?.t).toBe("guildCollectors");
    const resolved = selectChatLines(s, LANG);
    expect(resolved[resolved.length - 1]?.parts).toEqual([
      {
        t: "guildCollectors",
        v: "El recaudador Ruti Malo está siendo atacado en (-1, 2)",
      },
    ]);
    // Sin lang: la plantilla en español y los ids.
    expect(selectChatLines(s, EMPTY_LANG).at(-1)?.parts[0]).toMatchObject({
      v: "El recaudador 24,5 está siendo atacado en (-1, 2)",
    });
  });

  it("posts placement and removal notices and keeps the countdown base", () => {
    const s = feed(
      reduce,
      inGuild(),
      [COLLECTORS_IDLE, "gTSo,5|10298|-1|2|Dcuno", "gTRo,5|10298|-1|2|Dcuno"],
      5000,
    );
    expect(s.social.guild?.collectors?.receivedAt).toBe(5000);
    const texts = selectChatLines(s, EMPTY_LANG)
      .slice(-2)
      .map((l) => l.parts[0]);
    expect(texts).toEqual([
      {
        t: "text",
        v: "El recaudador 24,5 ha sido posicionado en (-1, 2) por Dcuno.",
      },
      {
        t: "text",
        v: "El recaudador 24,5 en (-1, 2) ha sido retirado por Dcuno.",
      },
    ]);
  });

  it("defends only a waiting collector and leaves only when defending", () => {
    let s = feed(reduce, inGuild(), [COLLECTORS_IDLE]);
    expect(
      handleIntent(
        s,
        { type: "defendCollector", collectorId: -10000, join: true },
        0,
      ).result,
    ).toEqual({ ok: false, reason: "unavailable" });
    s = feed(reduce, s, [COLLECTORS_WAITING]);
    const join = handleIntent(
      s,
      { type: "defendCollector", collectorId: -10000, join: true },
      0,
    );
    expect(lines(join.effects)).toEqual(["gTJ-10000"]);
    expect(
      handleIntent(
        s,
        { type: "defendCollector", collectorId: -10000, join: false },
        0,
      ).result,
    ).toEqual({ ok: false, reason: "invalid" });
    const me = (s.character?.id ?? 0).toString(36);
    s = feed(reduce, s, [`gITP+-10000|${me};Dcuno;83;200;-1;-1;-1;`]);
    const leave = handleIntent(
      s,
      { type: "defendCollector", collectorId: -10000, join: false },
      0,
    );
    expect(lines(leave.effects)).toEqual(["gTV-10000"]);
    s = feed(reduce, s, [`gITP--10000|${me}`]);
    expect(s.social.guild?.collectorFights.get(-10000)?.defenders).toEqual([]);
  });

  it("removes an idle collector with POSPERCO and refuses one in a fight", () => {
    const idle = feed(reduce, inGuild(), [COLLECTORS_IDLE]);
    expect(
      lines(
        handleIntent(idle, { type: "removeCollector", collectorId: -10000 }, 0)
          .effects,
      ),
    ).toEqual(["gF-10000"]);
    const waiting = feed(reduce, idle, [COLLECTORS_WAITING]);
    expect(
      handleIntent(waiting, { type: "removeCollector", collectorId: -10000 }, 0)
        .result,
    ).toEqual({ ok: false, reason: "busy" });
    // Sin el derecho (derechos 2, solo mejoras).
    const noRight = feed(reduce, worldState(), [
      "gSJajajaja|7|8w33x|b|0|2",
      COLLECTORS_IDLE,
    ]);
    expect(
      handleIntent(noRight, { type: "removeCollector", collectorId: -10000 }, 0)
        .result,
    ).toEqual({ ok: false, reason: "noRights" });
  });
});

describe("sprint 53 (H84): poner un recaudador", () => {
  const free = "gITM+0;2;1100";
  it("sends gH with POSPERCO and a free slot, and refuses without them", () => {
    const s = feed(reduce, inGuild(), [free]);
    const placed = handleIntent(s, { type: "placeCollector" }, 0);
    expect(lines(placed.effects)).toEqual(["gH"]);
    // Cupo lleno (`gITM+1;1;...`).
    const full = feed(reduce, inGuild(), [COLLECTORS_IDLE]);
    expect(handleIntent(full, { type: "placeCollector" }, 0).result).toEqual({
      ok: false,
      reason: "limit",
    });
    // Sin el derecho (derechos 2, solo mejoras).
    const noRight = feed(reduce, worldState(), [
      "gSJajajaja|7|8w33x|b|0|2",
      free,
    ]);
    expect(handleIntent(noRight, { type: "placeCollector" }, 0).result).toEqual(
      { ok: false, reason: "noRights" },
    );
    // Sin la lista de recaudadores aún (`gITM`) no se sabe el cupo.
    expect(
      handleIntent(inGuild(), { type: "placeCollector" }, 0).result,
    ).toEqual({ ok: false, reason: "unavailable" });
  });
});

describe("sprint 49: cercados y casas del gremio (T1)", () => {
  it("teleports to a listed farm and to a house with the teleport right", () => {
    const s = feed(reduce, inGuild(), [
      "gIF1|4216;3;3",
      "gIH+641;Dctest1;6,-18;0;426|642;Otro;1,1;0;2",
    ]);
    expect(
      lines(
        handleIntent(s, { type: "teleportGuildFarm", mapId: 4216 }, 0).effects,
      ),
    ).toEqual(["gf4216"]);
    expect(
      handleIntent(s, { type: "teleportGuildFarm", mapId: 1 }, 0).result,
    ).toEqual({ ok: false, reason: "notFound" });
    expect(
      lines(
        handleIntent(s, { type: "teleportGuildHouse", houseId: 641 }, 0)
          .effects,
      ),
    ).toEqual(["gh641"]);
    expect(
      handleIntent(s, { type: "teleportGuildHouse", houseId: 642 }, 0).result,
    ).toEqual({ ok: false, reason: "noRights" });
  });

  it("opens the guild window on a tab with gU and with the chat link", () => {
    let s = feed(reduce, inGuild(), ["gUT"]);
    expect(s.social.guildTab).toEqual({ tab: "houses", seq: 1 });
    s = feed(reduce, s, ["gUF"]);
    expect(s.social.guildTab).toEqual({ tab: "farms", seq: 2 });
    const out = handleIntent(s, { type: "openGuildTab", tab: "collectors" }, 0);
    expect(out.effects).toEqual([]);
    expect(out.state.social.guildTab).toEqual({ tab: "collectors", seq: 3 });
  });

  it("shares the own house from inside and sends the rights", () => {
    // Puerta de la 641: `hP` y `hL+` en el mapa 7444; luego el interior 7622 (sin `hP`).
    let s = feed(reduce, inGuild(), [
      "GDM|7444|0|x",
      "hP641|Dctest1;0",
      "hL+|641;0;0;0",
    ]);
    expect(selectHouseAtDoor(s, LANG, 163)?.ownerPseudo).toBe("Dctest1");
    expect(selectHouseAtDoor(s, LANG, 164)).toBeNull();
    s = feed(reduce, s, ["GDM|7622|0|x"]);
    expect(selectIndoorHouse(s, LANG)).toEqual({
      houseId: 641,
      name: "Casa pequeña de Astrub",
      own: true,
      share: null,
    });
    expect(
      handleIntent(s, { type: "houseGuild", op: "share" }, 0).result,
    ).toEqual({ ok: false, reason: "unavailable" });
    expect(
      lines(handleIntent(s, { type: "houseGuild", op: "state" }, 0).effects),
    ).toEqual(["hG"]);
    s = feed(reduce, s, ["hG641"]);
    expect(
      lines(handleIntent(s, { type: "houseGuild", op: "share" }, 0).effects),
    ).toEqual(["hG+"]);
    s = feed(reduce, s, ["hG641;Jajajaja;7,8w33x,b,0;0"]);
    expect(selectIndoorHouse(s, LANG)?.share?.guild?.rights).toBe(0);
    expect(
      lines(
        handleIntent(s, { type: "houseGuild", op: "rights", rights: 426 }, 0)
          .effects,
      ),
    ).toEqual(["hG426"]);
    expect(
      handleIntent(s, { type: "houseGuild", op: "rights", rights: 1 }, 0)
        .result,
    ).toEqual({ ok: false, reason: "invalid" });
  });
});

describe("sprint 49: monturas (T5)", () => {
  it("removes a breeding object from the guild park and forgets it with a zero template", () => {
    let s = feed(reduce, inGuild(), [
      "GDM|4216|0|x",
      "Rp4216|38;0;3;3;Jajajaja;7,8w33x,b,0;0",
      "GDO+169;7590;1;100;100",
    ]);
    expect(selectParkObjectAt(s, 169)).toMatchObject({ templateId: 7590 });
    expect(selectParkObjectAt(s, 170)).toBeNull();
    expect(
      lines(
        handleIntent(s, { type: "removeParkObject", cell: 169 }, 0).effects,
      ),
    ).toEqual(["Ro169"]);
    s = feed(reduce, s, ["GDO+169;0;0"]);
    expect(s.world.mapScene.groundObjects.has(169)).toBe(false);
    expect(
      handleIntent(s, { type: "removeParkObject", cell: 169 }, 0).result,
    ).toEqual({ ok: false, reason: "notFound" });
  });

  it("builds the 14 ancestors with unknown slots", () => {
    const view = buildMountView(
      {
        ...BASE_MOUNT,
        ancestors: [
          "10",
          "18",
          "?",
          "?",
          "?",
          "?",
          "?",
          "?",
          "?",
          "?",
          "?",
          "?",
          "?",
          "?",
        ],
      },
      {
        rides: {
          RI: { 10: { n: "Dragopavo almendrado", c1: "1", c2: "2", c3: "3" } },
        },
      } as unknown as LangData,
    );
    expect(view.ancestors).toHaveLength(14);
    expect(view.ancestors[0]).toEqual({
      model: 10,
      raceName: "Dragopavo almendrado",
      raceColors: [1, 2, 3],
    });
    expect(view.ancestors[1]).toEqual({
      model: 18,
      raceName: null,
      raceColors: null,
    });
    expect(view.ancestors[2]).toEqual({
      model: null,
      raceName: null,
      raceColors: null,
    });
  });
});

const BASE_MOUNT = {
  id: -7037,
  color: 10,
  ancestors: [],
  capacities: [],
  name: "Pony",
  sex: 0,
  xp: { cur: 0, min: 0, max: 100 },
  level: 1,
  mountable: true,
  podsMax: 524,
  wild: false,
  stamina: { cur: 0, max: 10000 },
  maturity: { cur: 0, max: 1000 },
  energy: { cur: 0, max: 1000 },
  serenity: { cur: 0, min: -10000, max: 10000 },
  love: { cur: 0, max: 10000 },
  fecundHours: -1,
  fecund: false,
  effects: [],
  tiredness: { cur: 0, max: 240 },
  reproductions: { cur: 0, max: 20 },
} as unknown as Parameters<typeof buildMountView>[0];
