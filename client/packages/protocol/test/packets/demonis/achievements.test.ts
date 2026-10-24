import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../../src/context";
import { out } from "../../../src/emit/index";
import { parseServer, type ServerPacket } from "../../../src/registry";
import { decodeJavaUrl, encodeJavaUrlQuery } from "../../../src/util/javaUrl";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

// Línea real de `fixtures/golden/demonis/achievements-open.jsonl` (charId 38, 7 entradas).
const L2_REAL =
  "ZHA|L2|38|0|27|0|0|S%C3%ADntesis%7E11%7E184%7E31%0AProgression%7E6%7E11%7E6%0ADonjons%20%2F%20Boss%7E0%7E14%7E0%0AMonstres%7E0%7E39%7E0%0AM%C3%A9ta-succ%C3%A8s%7E0%7E1%7E0%0AM%C3%A9tiers%7E3%7E99%7E15%0AExploration%7E0%7E12%7E0%0ADemonis%7E2%7E8%7E10|11%20%2F%20184%20terminados|31||3;D%C3%A9butant;2;1/1;10;1;3;Atteindre%20le%20niveau%2010.;100|4;Novice;2;1/1;20;1;4;Atteindre%20le%20niveau%2020.;100|5;Initi%C3%A9;2;1/1;40;1;5;Atteindre%20le%20niveau%2040.;100|6;Poussin;2;1/1;60;1;6;Atteindre%20le%20niveau%2060.;100|7;Benjamin;2;1/1;80;1;7;Atteindre%20le%20niveau%2080.;100|8;Minime;2;1/1;100;1;8;Atteindre%20le%20niveau%20100.;100|9;Cadet;1;0/1;120;1;9;Atteindre%20le%20niveau%20120.;83";

describe("ZHA parsers", () => {
  it("parses ZHA L2 with categories and seven entries", () => {
    const p = parse(L2_REAL);
    if (p.kind !== "demonis.achievementList") throw new Error(p.kind);
    expect(p).toMatchObject({
      charId: 38,
      page: 0,
      pages: 27,
      category: 0,
      filter: 0,
      summary: "11 / 184 terminados",
      points: 31,
      query: "",
    });
    expect(p.categories).toHaveLength(8);
    expect(p.categories[0]).toEqual({
      name: "Síntesis",
      done: 11,
      total: 184,
      points: 31,
    });
    expect(p.categories[2]?.name).toBe("Donjons / Boss");
    expect(p.categories[4]?.name).toBe("Méta-succès");
    expect(p.entries).toHaveLength(7);
    expect(p.entries[0]).toEqual({
      id: 3,
      name: "Débutant",
      state: 2,
      done: 1,
      total: 1,
      level: 10,
      points: 1,
      sourceId: 3,
      description: "Atteindre le niveau 10.",
      percent: 100,
    });
    expect(p.entries[6]).toMatchObject({
      id: 9,
      state: 1,
      done: 0,
      percent: 83,
    });
  });

  it("parses ZHA L2 with a query and without entries", () => {
    const cats = "S%C3%ADntesis%7E0%7E1%7E0";
    const withQuery = parse(
      `ZHA|L2|38|0|1|0|0|${cats}|0%20%2F%201|0|ni%2Bveau`,
    );
    if (withQuery.kind !== "demonis.achievementList") throw new Error("kind");
    expect(withQuery.query).toBe("ni+veau");
    expect(withQuery.entries).toEqual([]);
    const empty = parse(`ZHA|L2|38|0|1|0|7|${cats}|0%20%2F%201|31|`);
    if (empty.kind !== "demonis.achievementList") throw new Error("kind");
    expect(empty.entries).toEqual([]);
    expect(empty.filter).toBe(7);
  });

  it("parses ZHA N", () => {
    expect(parse("ZHA|N|38|11")).toEqual({
      kind: "demonis.achievementCount",
      charId: 38,
      claimable: 11,
    });
  });

  it("parses ZHA D objectives", () => {
    const real =
      "ZHA|D|38|3|D%C3%A9butant|2|Atteindre%20le%20niveau%2010.|Atteindre%20le%20niveau%2010.%20%3A%2010%20%2F%2010|500%20XP%20%C2%B7%2030%20kamas%20%C2%B7%201%20puntos%20de%20logros|Vinculado%20al%20personaje|Validado%20%3A%20Atteindre%20le%20niveau%2010.";
    expect(parse(real)).toEqual({
      kind: "demonis.achievementDetail",
      charId: 38,
      id: 3,
      name: "Débutant",
      state: 2,
      description: "Atteindre le niveau 10.",
      objectives: [{ label: "Atteindre le niveau 10.", value: 10, count: 10 }],
      reward: "500 XP · 30 kamas · 1 puntos de logros",
      scope: "Vinculado al personaje",
      conditions: ["Validado : Atteindre le niveau 10."],
    });
    // Línea de objetivo que no casa: se guarda entera.
    const odd = parse(
      "ZHA|D|38|3|N|1|d|texto%20libre%0AA%20%3A%201%20%2F%202|r|s|",
    );
    if (odd.kind !== "demonis.achievementDetail") throw new Error("kind");
    expect(odd.objectives).toEqual([
      { label: "texto libre", value: 0, count: 0 },
      { label: "A", value: 1, count: 2 },
    ]);
    expect(odd.conditions).toEqual([]);
  });

  it("parses ZHA R summary and empty list", () => {
    const real =
      "ZHA|R|38||3;D%C3%A9butant;500%20XP%20%C2%B7%2030%20kamas|100620;Cordomage%20%E2%80%94%20niveau%2020;2000%20XP";
    expect(parse(real)).toEqual({
      kind: "demonis.achievementRewards",
      charId: 38,
      summary: "",
      entries: [
        { id: 3, name: "Débutant", reward: "500 XP · 30 kamas" },
        { id: 100620, name: "Cordomage — niveau 20", reward: "2000 XP" },
      ],
    });
    expect(
      parse(
        "ZHA|R|38|2%20r%C3%A9cup%C3%A9r%C3%A9e(s)%20%C2%B7%200%20erreur(s)",
      ),
    ).toEqual({
      kind: "demonis.achievementRewards",
      charId: 38,
      summary: "2 récupérée(s) · 0 erreur(s)",
      entries: [],
    });
  });

  it("parses ZHA P lines", () => {
    const real =
      "ZHA|P|38|3;D%C3%A9butant;2;Atteindre%20le%20niveau%2010.%20%3A%2010%20%2F%2010|12;Senior;1;Atteindre%20le%20niveau%20180.%20%3A%20100%20%2F%20180";
    expect(parse(real)).toEqual({
      kind: "demonis.achievementPinned",
      charId: 38,
      entries: [
        {
          id: 3,
          name: "Débutant",
          state: 2,
          lines: [{ label: "Atteindre le niveau 10.", value: 10, count: 10 }],
        },
        {
          id: 12,
          name: "Senior",
          state: 1,
          lines: [
            { label: "Atteindre le niveau 180.", value: 100, count: 180 },
          ],
        },
      ],
    });
    expect(parse("ZHA|P|38")).toEqual({
      kind: "demonis.achievementPinned",
      charId: 38,
      entries: [],
    });
  });

  it("reports malformed ZHA lines instead of throwing", () => {
    expect(parse("ZHA|N|38").kind).toBe("malformed");
    expect(parse("ZHA|L2|38|0|1").kind).toBe("malformed");
    expect(parse("ZHA|D|38|3|x|9|d|o|r|s|c").kind).toBe("malformed");
    expect(parse("ZHA|L|38").kind).toBe("unknown");
  });

  it("ZHA L2 wins over any shorter ZHA prefix", () => {
    expect(parse(L2_REAL).kind).toBe("demonis.achievementList");
  });
});

describe("javaUrl", () => {
  it("decodeJavaUrl keeps encoded plus", () => {
    expect(decodeJavaUrl("a%2Bb%20c")).toBe("a+b c");
    expect(decodeJavaUrl("a+b")).toBe("a b");
    expect(decodeJavaUrl("100%")).toBe("100%");
    expect(decodeJavaUrl("%C3%A9")).toBe("é");
  });

  it("encodeJavaUrlQuery round trips through decodeJavaUrl", () => {
    const text = "niveau + 20 é/ñ";
    expect(encodeJavaUrlQuery(text)).toBe(
      "niveau%20%2B%2020%20%C3%A9%2F%C3%B1",
    );
    expect(decodeJavaUrl(encodeJavaUrlQuery(text))).toBe(text);
  });
});

describe("out.demonis.achievementCommand", () => {
  const c = out.demonis.achievementCommand;
  it("builds each .succes command", () => {
    expect(c({ kind: "open" })).toBe(".succes");
    expect(c({ kind: "list", page: 0, category: 1, filter: 0 })).toBe(
      ".succes 0 1 0",
    );
    expect(
      c({ kind: "list", page: 2, category: 0, filter: 7, query: "a b+" }),
    ).toBe(".succes 2 0 7 a%20b%2B");
    expect(
      c({ kind: "list", page: 0, category: 0, filter: 0, query: "" }),
    ).toBe(".succes 0 0 0");
    expect(c({ kind: "detail", id: 3 })).toBe(".succes voir 3");
    expect(c({ kind: "claim", id: 3 })).toBe(".succes recuperer 3");
    expect(c({ kind: "rewards" })).toBe(".succes recompenses");
    expect(c({ kind: "claimBatch", ids: [3, 4, 5] })).toBe(".succes lot 3,4,5");
    expect(c({ kind: "pinned", ids: [3, 12] })).toBe(".succes suivis 3,12");
  });

  it("rejects non-integer numbers", () => {
    expect(() => c({ kind: "detail", id: -1 })).toThrow(RangeError);
    expect(() => c({ kind: "detail", id: 1.5 })).toThrow(RangeError);
  });
});
