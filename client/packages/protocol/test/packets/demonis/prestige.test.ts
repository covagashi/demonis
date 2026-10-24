import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../../src/context";
import { out } from "../../../src/emit/index";
import { parseServer, type ServerPacket } from "../../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

// Línea real de `fixtures/golden/demonis/prestige-open.jsonl` (rango 0, nivel 200).
const S_REAL =
  "ZPR|S|38|Dcuno|200|0|10|0|3703616000|3703616000|0|1|0,0,0,0,0,0|100,10,0,0,0,0";
// Ejemplo calculado del sprint (rango 3, 25 %).
const S_RANK3 =
  "ZPR|S|7|Dcuno|200|3|10|1851808000|7407232000|5555424000|2500|1|200,30,5,0,0,0|250,40,5,0,0,0";
// Línea real de `prestige-open.jsonl` (10 rangos, clave cosmética vacía).
const C_REAL =
  "ZPR|C|38|1;3703616000;100,10,0,0,0,0;|2;4629520000;150,20,0,0,0,0;|3;5555424000;200,30,5,0,0,0;|4;7407232000;250,40,5,0,0,0;|5;9259040000;300,50,10,0,0,1;|6;11110848000;350,60,10,0,0,1;|7;14814464000;400,70,15,0,0,1;|8;18518080000;450,80,15,0,2,1;|9;25925312000;500,90,20,10,2,1;|10;37036160000;600,100,20,20,3,1;";

describe("ZPR parsers", () => {
  it("parses ZPR S with bonus and next", () => {
    expect(parse(S_REAL)).toEqual({
      kind: "demonis.prestigeState",
      charId: 38,
      name: "Dcuno",
      level: 200,
      rank: 0,
      max: 10,
      xp: 0,
      needed: 3703616000,
      remaining: 3703616000,
      percent: 0,
      enabled: true,
      bonus: {
        vitality: 0,
        attributes: 0,
        damage: 0,
        percentDamage: 0,
        resistancePercent: 0,
        range: 0,
      },
      next: {
        vitality: 100,
        attributes: 10,
        damage: 0,
        percentDamage: 0,
        resistancePercent: 0,
        range: 0,
      },
    });
    const p = parse(S_RANK3);
    if (p.kind !== "demonis.prestigeState") throw new Error(p.kind);
    expect(p.rank).toBe(3);
    expect(p.percent).toBe(2500);
    expect(p.bonus).toEqual({
      vitality: 200,
      attributes: 30,
      damage: 5,
      percentDamage: 0,
      resistancePercent: 0,
      range: 0,
    });
    expect(p.next.vitality).toBe(250);
  });

  it("decodes plus encoded names in ZPR S", () => {
    const p = parse(S_REAL.replace("|Dcuno|", "|Mi+H%C3%A9roe|"));
    if (p.kind !== "demonis.prestigeState") throw new Error(p.kind);
    expect(p.name).toBe("Mi Héroe");
  });

  it("parses ZPR C tiers with plus encoded key", () => {
    const real = parse(C_REAL);
    if (real.kind !== "demonis.prestigeCatalog") throw new Error(real.kind);
    expect(real.charId).toBe(38);
    expect(real.tiers).toHaveLength(10);
    expect(real.tiers[0]).toEqual({
      rank: 1,
      required: 3703616000,
      bonus: {
        vitality: 100,
        attributes: 10,
        damage: 0,
        percentDamage: 0,
        resistancePercent: 0,
        range: 0,
      },
      cosmeticKey: "",
    });
    expect(real.tiers[9]?.required).toBe(37036160000);
    expect(real.tiers[9]?.bonus.resistancePercent).toBe(3);
    // El servidor real manda la clave vacía: línea sintética derivada de la real con una clave
    // `Corona+de+oro` (los espacios van como `+`, `PrestigeRuntime.java:49`) y un `%2B` literal.
    const synthetic = parse(
      "ZPR|C|38|1;3703616000;100,10,0,0,0,0;Corona+de+oro%2B|2;4629520000;150,20,0,0,0,0;",
    );
    if (synthetic.kind !== "demonis.prestigeCatalog") {
      throw new Error(synthetic.kind);
    }
    expect(synthetic.tiers.map((t) => t.cosmeticKey)).toEqual([
      "Corona de oro+",
      "",
    ]);
  });

  it("rejects XP beyond the safe integer range", () => {
    const big = S_REAL.replace("|0|3703616000|", "|99999999999999999999|");
    expect(parse(big).kind).toBe("malformed");
    expect(
      parse(S_REAL.replace("|1|0,0,0,0,0,0|", "|2|0,0,0,0,0,0|")).kind,
    ).toBe("malformed");
    expect(parse("ZPR|S|38|Dcuno|200|0").kind).toBe("malformed");
    expect(parse("ZPR|C|38|1;2;3").kind).toBe("malformed");
  });
});

describe("prestige emitters", () => {
  it("builds YPR|OPEN and YPR|STATE", () => {
    expect(out.demonis.prestige(true)).toBe("YPR|OPEN");
    expect(out.demonis.prestige(false)).toBe("YPR|STATE");
  });
});
