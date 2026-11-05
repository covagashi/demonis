import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  type BestiaryMonster,
  buildSources,
  foldText,
  tabForItem,
  toBestiaryIndexEntry,
  toBestiaryMonster,
} from "../../src/data/demonis-bestiary";
import {
  convertBestiaryIndex,
  convertMonster,
  parseXml,
} from "../../src/data/demonis-xml-convert";
import { sha1 } from "../../src/util/hash";
import { stableStringify } from "../../src/util/json";

const DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "fixtures",
  "demonis",
);

function monster(id: number, portrait = true): BestiaryMonster {
  const file = `monsters/${id}.xml`;
  const xml = fs.readFileSync(path.join(DIR, file), "utf8");
  return toBestiaryMonster(convertMonster(parseXml(xml, file), file), portrait);
}

function index() {
  const xml = fs.readFileSync(path.join(DIR, "index.xml"), "utf8");
  return convertBestiaryIndex(parseXml(xml, "index.xml"), "index.xml").map(
    (e) => toBestiaryIndexEntry(e),
  );
}

describe("demonis-bestiary", () => {
  it("demonis-bestiary: converts Glourseleste grades and drops", () => {
    const m = monster(4159);
    expect(m.name).toBe("Glourséleste");
    expect(m.type).toBe("boss");
    expect(m.gfx).toBe(2630);
    expect(m.portrait).toBe("portraits/2630.webp");
    expect(monster(4159, false).portrait).toBeNull();
    expect(m.locations).toEqual([
      { kind: "region", name: "Ile de Frigost" },
      { kind: "zone", name: "Antichambre des Gloursons - Salle finale" },
    ]);
    expect(m.context).toEqual({
      enabled: true,
      multiplier: 2,
      prospecting: true,
      pity: 10,
    });
    expect(m.grades.map((g) => [g.index, g.level, g.drops.length])).toEqual([
      [1, 212, 11],
      [2, 212, 11],
      [3, 212, 11],
      [4, 212, 11],
      [5, 212, 11],
    ]);
    const g1 = m.grades[0] as BestiaryMonster["grades"][number];
    expect(g1.stats.slice(0, 3)).toEqual([
      { icon: "pv", value: 56000 },
      { icon: "pa", value: 20 },
      { icon: "pm", value: 8 },
    ]);
    expect(g1.resistances[0]).toEqual({ icon: "rnp", value: 25 });
    expect(g1.drops[0]).toEqual({
      id: 29290,
      name: "Queue de Glourséleste",
      source: "classic",
      rate: 10,
      pp: 0,
      quantity: "Non exposée",
    });
    expect(g1.drops.find((d) => d.id === 29122)).toEqual({
      id: 29122,
      name: "Amulette de Glourséleste",
      source: "smartloot",
      rate: 0.0617,
      pp: 100,
      quantity: "1–1",
    });
    // índice inverso: una entrada por monstruo y fuente, con el rate del grado 1
    const src = buildSources([m]);
    expect(src["29290"]).toEqual([[4159, "classic", 10]]);
    expect(src["29122"]).toEqual([[4159, "smartloot", 0.0617]]);
    // fold del índice: sin tildes y en minúsculas
    const e = index().find((x) => x.id === 4159);
    expect(e?.type).toBe("boss");
    expect(e?.fold).toBe(
      "glourseleste non classe ile de frigost antichambre des gloursons - salle finale",
    );
    expect(foldText("Éléphant Œuf")).toBe("elephant œuf");
    // pestañas por supertipo
    const lang = {
      I: {
        u: { "1": { t: 5 }, "2": { t: 6 }, "3": { t: 7 }, "4": { t: 99 } },
        t: { "5": { t: 9 }, "6": { t: 1 }, "7": { t: 6 } },
      },
    };
    expect(tabForItem(lang, 1)).toBe("resource");
    expect(tabForItem(lang, 2)).toBe("equipment");
    expect(tabForItem(lang, 3)).toBe("consumable");
    expect(tabForItem(lang, 4)).toBeNull();
    expect(tabForItem(lang, 5)).toBeNull();
  });

  it("demonis-bestiary: strips backslash before apostrophe", () => {
    const raw = fs.readFileSync(path.join(DIR, "monsters", "355.xml"), "utf8");
    expect(raw).toContain("L\\&apos;Antisocial");
    expect(monster(355).name).toBe("Aboub L'Antisocial");
    const e = index().find((x) => x.id === 355);
    expect(e?.name).toBe("Aboub L'Antisocial");
    expect(e?.fold).toBe("aboub l'antisocial du village des dopeuls  ");
    expect(index().map((x) => x.id)).toEqual([31, 100, 355, 839, 4159]);
  });

  it("demonis-bestiary: output is deterministic", () => {
    const run = () =>
      sha1(
        stableStringify({
          index: index(),
          monsters: [4159, 355, 839].map((id) => monster(id)),
          sources: buildSources([4159, 355, 839].map((id) => monster(id))),
        }),
      );
    expect(run()).toBe(run());
  });
});
