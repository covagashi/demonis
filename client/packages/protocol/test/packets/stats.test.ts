import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { parseRecord } from "../../src/fixtures/c9";
import { STATS_EFFECT_ORDER } from "../../src/packets/stats";
import { parseServer, type ServerPacket } from "../../src/registry";
import { goldenFiles } from "../golden/files";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

const HEADER =
  "As1000,500,2000|12345|5|3|1~1,20,4,1500,10,1|80,120|9000,10000|75|110|";

/** Bloque sintético distinto para cada efecto: base=e, equipo=e+1, ..., total=e+4. */
function block(effectId: number): string {
  return [0, 1, 2, 3, 4].map((d) => effectId + d).join(",");
}

function statsLine(count: number = STATS_EFFECT_ORDER.length): string {
  const blocks = STATS_EFFECT_ORDER.slice(0, count).map(block);
  return `${HEADER}${blocks.join("|")}|`;
}

describe("stats packets", () => {
  it("parses As header fields", () => {
    expect(parse(statsLine())).toMatchObject({
      kind: "stats.full",
      xp: { current: 1000, min: 500, max: 2000 },
      kamas: 12345,
      capital: 5,
      spellPoints: 3,
      alignment: {
        id: 1,
        displayedId: 1,
        level: 20,
        grade: 4,
        honor: 1500,
        dishonor: 10,
        wings: true,
      },
      hp: { current: 80, max: 120 },
      energy: { current: 9000, max: 10000 },
      initiative: 75,
      prospecting: 110,
    });
  });

  it("parses As 42 stat blocks in server order", () => {
    const p = parse(statsLine());
    expect(p.kind).toBe("stats.full");
    if (p.kind !== "stats.full") return;
    expect(STATS_EFFECT_ORDER).toHaveLength(42);
    expect(Object.keys(p.stats)).toHaveLength(42);
    for (const effectId of STATS_EFFECT_ORDER) {
      expect(p.stats[effectId]).toEqual({
        base: effectId,
        equipment: effectId + 1,
        gifts: effectId + 2,
        buff: effectId + 3,
        total: effectId + 4,
      });
    }
    // Orden del servidor: PA (111) primero, resistencias PvP (253) la última.
    expect(STATS_EFFECT_ORDER[0]).toBe(111);
    expect(STATS_EFFECT_ORDER.at(-1)).toBe(253);
    // Sobrevive a JSON (regla 4 del registro).
    expect(JSON.parse(JSON.stringify(p))).toEqual(p);
  });

  it("parses neutral alignment and zero wings", () => {
    const line = statsLine().replace("1~1,20,4,1500,10,1", "-1~-1,0,0,0,0,0");
    expect(parse(line)).toMatchObject({
      alignment: { id: -1, displayedId: -1, wings: false },
    });
  });

  it("As with 40 blocks is malformed", () => {
    expect(parse(statsLine(40)).kind).toBe("malformed");
    expect(parse("As1,2,3|4").kind).toBe("malformed");
  });

  it("As ignores extra trailing chunks", () => {
    expect(parse(`${statsLine()}9,9,9,9,9|`).kind).toBe("stats.full");
  });

  // PENDIENTE-USUARIO: sin fixtures/golden/char/select-and-enter.jsonl (sprint 01 parcial) el
  // test solo comprueba que el fichero aun no existe; con la captura parsea cada `As` real.
  it("parses As from the golden select-and-enter", () => {
    const entry = Object.entries(goldenFiles).find(([path]) =>
      path.endsWith("char/select-and-enter.jsonl"),
    );
    if (entry === undefined) {
      expect(Object.keys(goldenFiles)).not.toContain(
        "char/select-and-enter.jsonl",
      );
      return;
    }
    const lines = entry[1]
      .split("\n")
      .filter((l) => l.trim() !== "")
      .map(parseRecord)
      .filter((r) => r.dir === "in" && r.line.startsWith("As"))
      .map((r) => r.line);
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      const p = parse(line);
      expect(p.kind, line).toBe("stats.full");
      if (p.kind === "stats.full") {
        expect(Object.keys(p.stats)).toHaveLength(42);
      }
    }
  });

  it("parses As with 42 effect blocks", () => {
    // Entrada al mundo de fixtures/golden/hud/enter.jsonl (nivel 1, sin equipo): 42 bloques.
    const blocks = [
      "6,0,0,0,6",
      "3,0,0,0,3",
      ...Array.from({ length: 40 }, () => "0,0,0,0,0"),
    ];
    const p = parse(
      `As0,0,110|0|0|0|0~0,0,1,0,0,0|50,50|10000,10000|0|100|${blocks.join("|")}|`,
    );
    expect(p).toMatchObject({
      kind: "stats.full",
      xp: { current: 0, min: 0, max: 110 },
      capital: 0,
      spellPoints: 0,
      hp: { current: 50, max: 50 },
      initiative: 0,
      prospecting: 100,
    });
    if (p.kind !== "stats.full") return;
    expect(Object.keys(p.stats)).toHaveLength(42);
    expect(p.stats[111]).toEqual({
      base: 6,
      equipment: 0,
      gifts: 0,
      buff: 0,
      total: 6,
    });
    expect(p.stats[128]?.total).toBe(3);
    expect(p.stats[253]).toEqual({
      base: 0,
      equipment: 0,
      gifts: 0,
      buff: 0,
      total: 0,
    });
    expect(
      parse(
        `As0,0,110|0|0|0|0~0,0,1,0,0,0|50,50|10000,10000|0|100|${blocks.slice(0, 41).join("|")}|`,
      ).kind,
    ).toBe("malformed");
  });

  it("parses AN level up", () => {
    expect(parse("AN12")).toEqual({ kind: "stats.levelUp", level: 12 });
    expect(parse("ANx").kind).toBe("malformed");
  });

  it("As is distinct from ASK and ASE", () => {
    expect(parse("ASE").kind).toBe("char.selectError");
    expect(parse("ASK|1|a|1|1|0|1|-1|-1|-1|").kind).toBe("char.selected");
    expect(parse(statsLine()).kind).toBe("stats.full");
  });
});
