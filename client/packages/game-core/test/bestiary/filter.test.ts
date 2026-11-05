import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { filterBestiary, paginate } from "../../src/bestiary/filter";
import { achievementIconPath } from "../../src/bestiary/loader";
import type { BestiaryIndexEntry } from "../../src/bestiary/types";

function entry(
  id: number,
  name: string,
  min: number,
  max: number,
  type: BestiaryIndexEntry["type"] = "other",
  family = "",
  areas = "",
  zones = "",
): BestiaryIndexEntry {
  return {
    id,
    name,
    min,
    max,
    type,
    family,
    areas,
    zones,
    fold: [name, family, areas, zones]
      .join(" ")
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase(),
  };
}

const INDEX = [
  entry(1, "Zorro", 10, 20),
  entry(2, "Abeja", 30, 40, "other", "Insectos", "Astrub", "Prado"),
  entry(3, "Glourséleste", 212, 212, "boss", "Non classé", "Ile de Frigost"),
  entry(4, "Ágil", 20, 30, "archi"),
  entry(5, "Búho", 41, 50),
];

const names = (l: BestiaryIndexEntry[]) => l.map((e) => e.name);

describe("filterBestiary", () => {
  it("filterBestiary: level range intersects", () => {
    // [20, 30] corta a [10,20] (extremo compartido), [30,40] (extremo), [20,30]; no a [41,50]
    expect(names(filterBestiary(INDEX, { min: 20, max: 30 }))).toEqual([
      "Abeja",
      "Ágil",
      "Zorro",
    ]);
    // solo cota inferior: todo lo que llegue a 41 o más
    expect(names(filterBestiary(INDEX, { min: 41 }))).toEqual([
      "Búho",
      "Glourséleste",
    ]);
    // solo cota superior: todo lo que empiece en 10 o menos
    expect(names(filterBestiary(INDEX, { max: 10 }))).toEqual(["Zorro"]);
    // un rango dentro del de un monstruo
    expect(names(filterBestiary(INDEX, { min: 35, max: 36 }))).toEqual([
      "Abeja",
    ]);
    // sin filtros: todos
    expect(filterBestiary(INDEX, {})).toHaveLength(5);
  });

  it("filterBestiary: folds accents", () => {
    expect(names(filterBestiary(INDEX, { text: "gloursel" }))).toEqual([
      "Glourséleste",
    ]);
    expect(names(filterBestiary(INDEX, { text: "AGIL" }))).toEqual(["Ágil"]);
    expect(names(filterBestiary(INDEX, { text: "buho" }))).toEqual(["Búho"]);
    // `place` busca en familia, áreas y zonas, no en el nombre
    expect(names(filterBestiary(INDEX, { place: "insecto" }))).toEqual([
      "Abeja",
    ]);
    expect(names(filterBestiary(INDEX, { place: "frigost" }))).toEqual([
      "Glourséleste",
    ]);
    expect(filterBestiary(INDEX, { place: "zorro" })).toEqual([]);
  });

  it("filterBestiary: sorts by folded name and filters by type", () => {
    expect(names(filterBestiary(INDEX, {}))).toEqual([
      "Abeja",
      "Ágil",
      "Búho",
      "Glourséleste",
      "Zorro",
    ]);
    expect(names(filterBestiary(INDEX, { type: "archi" }))).toEqual(["Ágil"]);
    expect(filterBestiary(INDEX, { type: "all" })).toHaveLength(5);
  });

  const REAL = resolve(
    import.meta.dirname,
    "../../../../assets-out/demonis/bestiary/index.json",
  );
  // Test `rc`: lee la salida real del pipeline; sin ella (otro entorno) se salta limpiamente,
  // como `selectWorldMap with the real es lang`.
  // 1457 y 81 desde el sprint 46: el bestiario se regeneró con el RC del 23-oct-2026 (Osavane).
  it.skipIf(!existsSync(REAL))(
    "filterBestiary: type boss gives 81 on full index",
    () => {
      const file = JSON.parse(readFileSync(REAL, "utf8")) as {
        monsters: BestiaryIndexEntry[];
      };
      expect(file.monsters).toHaveLength(1457);
      expect(filterBestiary(file.monsters, { type: "boss" })).toHaveLength(81);
      expect(filterBestiary(file.monsters, { type: "all" })).toHaveLength(1457);
    },
  );
});

describe("paginate", () => {
  it("paginate: pages of nine and clamps", () => {
    const list = Array.from({ length: 20 }, (_, i) => i);
    expect(paginate(list, 0)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(paginate(list, 2)).toEqual([18, 19]);
    expect(paginate(list, 3)).toEqual([]);
    expect(paginate(list, 1, 5)).toEqual([5, 6, 7, 8, 9]);
  });
});

describe("achievementIconPath", () => {
  const files = new Set([
    "achievements/12.webp",
    "achievements/monsters/40.webp",
    "achievements/category-icons/progression.webp",
    "achievements/category-icons/montres.webp",
  ]);

  it("achievementIconPath falls back to category", () => {
    // 1) icono propio del logro
    expect(achievementIconPath({ sourceId: 12 }, 1, files)).toBe(
      "achievements/12.webp",
    );
    // 2) icono del monstruo con ese id
    expect(achievementIconPath({ sourceId: 40 }, 1, files)).toBe(
      "achievements/monsters/40.webp",
    );
    // 3) icono de su categoría
    expect(achievementIconPath({ sourceId: 999 }, 1, files)).toBe(
      "achievements/category-icons/progression.webp",
    );
    // sin icono de categoría en la lista: null, nunca una ruta que se sabe inexistente
    expect(achievementIconPath({ sourceId: 999 }, 5, files)).toBeNull();
    // sin categoría conocida
    expect(achievementIconPath({ sourceId: 999 }, null, files)).toBeNull();
  });
});
