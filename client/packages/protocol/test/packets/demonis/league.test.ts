import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../../src/context";
import { out } from "../../../src/emit/index";
import { parseServer, type ServerPacket } from "../../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

// Líneas de `fixtures/golden/demonis/league.jsonl` (escritas desde `docs/pvp-fantasma.md`,
// «Protocolo», sin captura real: el servidor de la liga es de Pippop).
describe("YKZ|R (mi puntuación)", () => {
  it("parses the season score", () => {
    expect(parse("YKZ|R|2026-11|1014|0|1|0|1|20|37")).toEqual({
      kind: "league.score",
      season: "2026-11",
      rating: 1014,
      division: 0,
      wins: 1,
      losses: 0,
      attacksToday: 1,
      attacksMax: 20,
      position: 37,
    });
  });

  it("rejects a bad season, division or field count", () => {
    expect(parse("YKZ|R|2026-13|1000|0|0|0|0|20|0").kind).toBe("malformed");
    expect(parse("YKZ|R|2026-11|1000|6|0|0|0|20|0").kind).toBe("malformed");
    expect(parse("YKZ|R|2026-11|1000|0|0|0|0|20").kind).toBe("malformed");
    expect(parse("YKZ|R|2026-11|x|0|0|0|0|20|0").kind).toBe("malformed");
  });
});

describe("YKZ|C (configuración del fantasma)", () => {
  it("parses a profile with and without spells", () => {
    expect(parse("YKZ|C|a|")).toEqual({
      kind: "league.ghostConfig",
      profile: "a",
      spells: [],
    });
    expect(parse("YKZ|C|r|141,161,3")).toEqual({
      kind: "league.ghostConfig",
      profile: "r",
      spells: [141, 161, 3],
    });
  });

  it("rejects an unknown profile and more than 3 spells", () => {
    expect(parse("YKZ|C|x|").kind).toBe("malformed");
    expect(parse("YKZ|C|a|1,2,3,4").kind).toBe("malformed");
    expect(parse("YKZ|C|a|1,,2").kind).toBe("malformed");
    expect(parse("YKZ|C|a").kind).toBe("malformed");
  });
});

describe("YKZ|S (cola)", () => {
  it("parses the three states", () => {
    expect(parse("YKZ|S|idle|0")).toEqual({
      kind: "league.queue",
      status: "idle",
      seconds: 0,
    });
    expect(parse("YKZ|S|live|12")).toMatchObject({
      status: "live",
      seconds: 12,
    });
    expect(parse("YKZ|S|ghost|31")).toMatchObject({
      status: "ghost",
      seconds: 31,
    });
  });

  it("rejects unknown states", () => {
    expect(parse("YKZ|S|wait|1").kind).toBe("malformed");
    expect(parse("YKZ|S|live|-1").kind).toBe("malformed");
  });
});

describe("YKZ|M (rival encontrado)", () => {
  it("parses ghost and live opponents", () => {
    expect(parse("YKZ|M|ghost|412|Dcuno|2|34|1080|0")).toEqual({
      kind: "league.match",
      mode: "ghost",
      opponentId: 412,
      name: "Dcuno",
      classId: 2,
      level: 34,
      rating: 1080,
      division: 0,
    });
    expect(parse("YKZ|M|live|518|Dcdos|7|33|1121|1")).toMatchObject({
      mode: "live",
      division: 1,
    });
  });

  it("rejects an unknown mode, an empty name or a wrong field count", () => {
    expect(parse("YKZ|M|bot|1|A|1|1|1|0").kind).toBe("malformed");
    expect(parse("YKZ|M|live|1||1|1|1|0").kind).toBe("malformed");
    expect(parse("YKZ|M|live|1|A|1|1|1").kind).toBe("malformed");
  });
});

describe("YKZ|E (resultado)", () => {
  it("parses a signed change", () => {
    expect(parse("YKZ|E|ghost|1|+14|1014|0")).toEqual({
      kind: "league.result",
      mode: "ghost",
      won: true,
      change: 14,
      rating: 1014,
      division: 0,
    });
    expect(parse("YKZ|E|live|0|-9|1005|0")).toMatchObject({
      won: false,
      change: -9,
    });
  });

  it("requires an explicit sign and a 0/1 flag", () => {
    expect(parse("YKZ|E|live|0|9|1005|0").kind).toBe("malformed");
    expect(parse("YKZ|E|live|2|-9|1005|0").kind).toBe("malformed");
  });
});

describe("YKZ|D (defensa de mi fantasma)", () => {
  it("parses a finished defense", () => {
    expect(parse("YKZ|D|Dcdos|7|33|1|+12|1100|1")).toEqual({
      kind: "league.defense",
      attacker: "Dcdos",
      classId: 7,
      level: 33,
      won: true,
      change: 12,
      rating: 1100,
      division: 1,
    });
  });

  it("rejects a wrong field count", () => {
    expect(parse("YKZ|D|Dcdos|7|33|1|+12|1100").kind).toBe("malformed");
  });
});

describe("YKZ|L (defensas no vistas)", () => {
  it("parses several defenses", () => {
    const p = parse(
      "YKZ|L|1794823411;Dcuno;2;34;0;-9~1794820002;Dcdos;7;31;1;+12",
    );
    if (p.kind !== "league.defenses") throw new Error(p.kind);
    expect(p.entries).toEqual([
      {
        at: 1794823411,
        attacker: "Dcuno",
        classId: 2,
        level: 34,
        won: false,
        change: -9,
      },
      {
        at: 1794820002,
        attacker: "Dcdos",
        classId: 7,
        level: 31,
        won: true,
        change: 12,
      },
    ]);
  });

  it("accepts an empty list with or without the trailing pipe", () => {
    expect(parse("YKZ|L|")).toEqual({ kind: "league.defenses", entries: [] });
    expect(parse("YKZ|L")).toEqual({ kind: "league.defenses", entries: [] });
  });

  it("rejects entries with a wrong number of fields", () => {
    expect(parse("YKZ|L|1;A;2;3;1").kind).toBe("malformed");
  });
});

describe("YKZ|T (clasificación)", () => {
  it("parses a general page", () => {
    const p = parse(
      "YKZ|T|g||0|2|1;518;Dcdos;7;33;1721;5;12;3~2;412;Dcuno;2;34;1088;0;9;6",
    );
    if (p.kind !== "league.ranking") throw new Error(p.kind);
    expect(p.scope).toBe("g");
    expect(p.filter).toBeNull();
    expect(p.page).toBe(0);
    expect(p.total).toBe(2);
    expect(p.rows).toHaveLength(2);
    expect(p.rows[0]).toEqual({
      position: 1,
      playerId: 518,
      name: "Dcdos",
      classId: 7,
      level: 33,
      rating: 1721,
      division: 5,
      wins: 12,
      losses: 3,
    });
  });

  it("parses a division page and an empty page", () => {
    expect(parse("YKZ|T|d|1|0|0|")).toEqual({
      kind: "league.ranking",
      scope: "d",
      filter: 1,
      page: 0,
      total: 0,
      rows: [],
    });
  });

  it("requires a filter outside the general scope", () => {
    expect(parse("YKZ|T|d||0|0|").kind).toBe("malformed");
    expect(parse("YKZ|T|g|3|0|0|").kind).toBe("malformed");
    expect(parse("YKZ|T|x||0|0|").kind).toBe("malformed");
    expect(parse("YKZ|T|g||0|1|1;2;A;1;1;1;0;0").kind).toBe("malformed");
  });
});

describe("YKZ|P (perfil)", () => {
  it("parses the profile with its history", () => {
    expect(
      parse("YKZ|P|518|Dcdos|7|33|1721|5|12|3|2026-10;4;6~2026-09;2;31"),
    ).toEqual({
      kind: "league.profile",
      playerId: 518,
      name: "Dcdos",
      classId: 7,
      level: 33,
      rating: 1721,
      division: 5,
      wins: 12,
      losses: 3,
      history: [
        { season: "2026-10", division: 4, position: 6 },
        { season: "2026-09", division: 2, position: 31 },
      ],
    });
  });

  it("accepts an empty history and rejects a bad season", () => {
    const p = parse("YKZ|P|518|Dcdos|7|33|1721|5|12|3|");
    if (p.kind !== "league.profile") throw new Error(p.kind);
    expect(p.history).toEqual([]);
    expect(parse("YKZ|P|518|Dcdos|7|33|1721|5|12|3|2026;4;6").kind).toBe(
      "malformed",
    );
  });
});

describe("YKZ|X (rechazos)", () => {
  it("parses every code", () => {
    for (const code of [
      "disabled",
      "level",
      "limit",
      "fight",
      "busy",
      "queued",
      "none",
      "notfound",
    ]) {
      expect(parse(`YKZ|X|${code}`)).toEqual({ kind: "league.reject", code });
    }
  });

  it("rejects an unknown code", () => {
    expect(parse("YKZ|X|boom").kind).toBe("malformed");
    expect(parse("YKZ|X").kind).toBe("malformed");
  });
});

describe("out.league", () => {
  it("emits the client to server packets", () => {
    expect(out.league.info()).toBe("YKZ|I");
    expect(out.league.join()).toBe("YKZ|J");
    expect(out.league.leave()).toBe("YKZ|Q");
    expect(out.league.configure("d", [141, 161])).toBe("YKZ|C|d|141,161");
    expect(out.league.configure("a", [])).toBe("YKZ|C|a|");
    expect(out.league.ranking("g", null, 0)).toBe("YKZ|T|g||0");
    expect(out.league.ranking("c", 7, 2)).toBe("YKZ|T|c|7|2");
    expect(out.league.profile(518)).toBe("YKZ|P|518");
  });

  it("rejects invalid arguments", () => {
    expect(() => out.league.configure("x" as "a", [])).toThrow(RangeError);
    expect(() => out.league.configure("a", [1, 2, 3, 4])).toThrow(RangeError);
    expect(() => out.league.configure("a", [1.5])).toThrow(RangeError);
    expect(() => out.league.ranking("g", 3, 0)).toThrow(RangeError);
    expect(() => out.league.ranking("d", null, 0)).toThrow(RangeError);
  });
});
