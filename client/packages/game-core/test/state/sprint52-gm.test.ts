import { describe, expect, it } from "vitest";

import { parseChatInput } from "../../src/chat/commands";
import { selectChatLines } from "../../src/chat/model";
import {
  gmCommands,
  selectGmItems,
  selectGmMonsters,
} from "../../src/selectors/gmTools";
import { GM_CONSOLE_MAX } from "../../src/state/world";
import { enterWorld } from "../movement/harness";

const LANG = {
  lang: {
    IS_IN_SINGLE_GAME: "<b>%1</b> (%2) está en <b>%3</b>.",
    UNKNOWN_AREA: "Zona desconocida",
  },
  maps: { MA: { a: { "0": { n: "Amakna" } } } },
  items: {
    I: {
      t: { "9": { n: "Anillo" } },
      u: {
        "286": { n: "Poción de vida", t: 12, l: 1 },
        "2469": { n: "Anillo de Ámbar", t: 9, l: 20 },
      },
    },
  },
  monsters: {
    M: {
      "31": { n: "Larva Azul", g: 1563, g1: { l: 1 }, g2: { l: 2 } },
      "101": { n: "Jalató", g: 1001, g1: { l: 5 } },
    },
  },
};

describe("sprint 52: herramientas de MJ (T5, H30)", () => {
  it("BAT goes to the GM console, capped", () => {
    const w = enterWorld();
    w.emit("BAT0|0||Hay 2 jugadores conectados");
    w.emit("BAT1|0||Comando desconocido");
    expect(
      w.session.getState().world.gmConsole.map((l) => [l.seq, l.level, l.text]),
    ).toEqual([
      [1, 0, "Hay 2 jugadores conectados"],
      [2, 1, "Comando desconocido"],
    ]);
    for (let i = 0; i < GM_CONSOLE_MAX + 3; i++) w.emit(`BAT0|0||l${i}`);
    expect(w.session.getState().world.gmConsole).toHaveLength(GM_CONSOLE_MAX);
  });

  it("BWK writes the whois line with the area name from the lang", () => {
    const w = enterWorld();
    w.emit("BWKDcdos|1|Dcdos|0");
    w.emit("BWKotro|1|Otro|-1");
    const lines = selectChatLines(w.session.getState(), LANG).slice(-2);
    expect(lines.map((l) => l.parts)).toEqual([
      [{ t: "text", v: "Dcdos (Dcdos) está en Amakna." }],
      [{ t: "text", v: "Otro (otro) está en Zona desconocida." }],
    ]);
  });

  it("chat commands /whois, /whoami, /away and /invisible become intents", () => {
    expect(parseChatInput("/whois Dcdos", "*")).toEqual({
      kind: "command",
      command: "whois",
      name: "Dcdos",
    });
    expect(parseChatInput("/whois", "*")).toEqual({
      kind: "error",
      reason: "missingName",
    });
    expect(parseChatInput("/whoami", "*")).toMatchObject({ name: "" });
    expect(parseChatInput("/away", "*")).toEqual({
      kind: "command",
      command: "away",
    });
    const w = enterWorld();
    w.session.do({ type: "whoIs", name: "Dcdos" });
    w.session.do({ type: "whoIs", name: "" });
    w.session.do({ type: "playerState", state: "away" });
    w.session.do({ type: "playerState", state: "invisible" });
    expect(w.sent()).toEqual(["BWDcdos", "BW", "BYA", "BYI"]);
  });

  it("gmMove sends BaM only for a GM account", () => {
    const w = enterWorld();
    // La cuenta de pruebas es MJ (`AlK1`).
    expect(w.session.do({ type: "gmMove", x: 4, y: -18 }).ok).toBe(true);
    expect(w.sent()).toEqual(["BaM4,-18"]);
  });

  it("item and monster lists search by name without accents or by id", () => {
    expect(selectGmItems(LANG, "ambar").map((r) => r.id)).toEqual([2469]);
    expect(selectGmItems(LANG, "286")).toMatchObject([
      { id: 286, name: "Poción de vida", typeName: "", level: 1 },
    ]);
    expect(selectGmItems(LANG, "").map((r) => r.name)).toEqual([
      "Anillo de Ámbar",
      "Poción de vida",
    ]);
    expect(selectGmMonsters(LANG, "larva")).toEqual([
      {
        id: 31,
        name: "Larva Azul",
        gfx: 1563,
        grades: [
          { grade: 1, level: 1 },
          { grade: 2, level: 2 },
        ],
      },
    ]);
    expect(gmCommands.item(286, 10)).toBe("ITEM 286 10");
    expect(gmCommands.spawn(31, 2)).toBe("SPAWN 31,2,2");
    expect(gmCommands.morph(1563)).toBe("MORPH 1563");
  });
});
