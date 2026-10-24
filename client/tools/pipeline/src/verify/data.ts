/**
 * Test 9.7 (sprint 10, T2): los recuentos de datos del sprint 06 se vuelven a contar sobre las
 * salidas publicadas (`lang/`, `maps/`, `demonis/`). La paridad de los mapas con el servidor (`GD`)
 * es la tarea T4 (`map-parity.ts`).
 */
import fs from "node:fs";
import path from "node:path";

import type { PipelinePaths } from "../config";

export interface DataCheck {
  name: string;
  expected: number;
  actual: number;
  ok: boolean;
}

export interface DataReport {
  checks: DataCheck[];
  ok: boolean;
  /** idiomas de `lang/` presentes (el sprint 06 solo convierte es y fr por defecto) */
  langs: string[];
}

const keys = (o: unknown): number =>
  o !== null && typeof o === "object" ? Object.keys(o).length : 0;

function readJson<T>(p: string): T {
  return JSON.parse(fs.readFileSync(p, "utf8")) as T;
}

/**
 * Recuentos de `es` (familia, campo del JSON, ruta de claves y valores esperados). Del sprint 06;
 * actualizados el 21-oct-2026 al pack 1.8.102 con el español completado con el francés
 * (`fillMissing`, decisión del usuario): el pack trae más contenido que el cliente anterior.
 */
const LANG_ES: {
  name: string;
  file: string;
  pick: (j: never) => number[];
  expected: number[];
}[] = [
  {
    name: "items I.u/I.t",
    file: "items",
    pick: ((j: { I: { u: object; t: object } }) => [
      keys(j.I.u),
      keys(j.I.t),
    ]) as never,
    expected: [12574, 123],
  },
  {
    name: "itemstats ISTA",
    file: "itemstats",
    pick: ((j: { ISTA: object }) => [keys(j.ISTA)]) as never,
    expected: [9159],
  },
  {
    name: "itemsets IS",
    file: "itemsets",
    pick: ((j: { IS: object }) => [keys(j.IS)]) as never,
    expected: [220],
  },
  {
    name: "crafts CR",
    file: "crafts",
    pick: ((j: { CR: object }) => [keys(j.CR)]) as never,
    expected: [2411],
  },
  {
    name: "spells S",
    file: "spells",
    pick: ((j: { S: object }) => [keys(j.S)]) as never,
    expected: [2526],
  },
  {
    name: "effects E",
    file: "effects",
    pick: ((j: { E: object }) => [keys(j.E)]) as never,
    expected: [594],
  },
  {
    name: "monsters M",
    file: "monsters",
    pick: ((j: { M: object }) => [keys(j.M)]) as never,
    expected: [1738],
  },
  {
    name: "npc N.d/N.a",
    file: "npc",
    pick: ((j: { N: { d: object; a: object } }) => [
      keys(j.N.d),
      keys(j.N.a),
    ]) as never,
    expected: [1413, 10],
  },
  {
    name: "dialog D.q/D.a",
    file: "dialog",
    pick: ((j: { D: { q: object; a: object } }) => [
      keys(j.D.q),
      keys(j.D.a),
    ]) as never,
    expected: [7629, 8160],
  },
  {
    name: "maps MA.m/sa/a",
    file: "maps",
    pick: ((j: { MA: { m: object; sa: object; a: object } }) => [
      keys(j.MA.m),
      keys(j.MA.sa),
      keys(j.MA.a),
    ]) as never,
    expected: [12096, 448, 48],
  },
  {
    name: "interactiveobjects IO.g/d",
    file: "interactiveobjects",
    pick: ((j: { IO: { g: object; d: object } }) => [
      keys(j.IO.g),
      keys(j.IO.d),
    ]) as never,
    expected: [196, 112],
  },
  {
    name: "skills SK",
    file: "skills",
    pick: ((j: { SK: object }) => [keys(j.SK)]) as never,
    expected: [152],
  },
  {
    name: "jobs J",
    file: "jobs",
    pick: ((j: { J: object }) => [keys(j.J)]) as never,
    expected: [39],
  },
  {
    name: "houses H.h",
    file: "houses",
    pick: ((j: { H: { h: object } }) => [keys(j.H.h)]) as never,
    expected: [1056],
  },
  {
    name: "quests Q.q/s/o",
    file: "quests",
    pick: ((j: { Q: { q: object; s: object; o: object } }) => [
      keys(j.Q.q),
      keys(j.Q.s),
      keys(j.Q.o),
    ]) as never,
    expected: [693, 1327, 4742],
  },
  {
    name: "classes G",
    file: "classes",
    pick: ((j: { G: object }) => [keys(j.G)]) as never,
    expected: [12],
  },
  {
    name: "audio AUE/AUM/AUA",
    file: "audio",
    pick: ((j: { AUE: object; AUM: object; AUA: object }) => [
      keys(j.AUE),
      keys(j.AUM),
      keys(j.AUA),
    ]) as never,
    expected: [766, 42, 20],
  },
  // 2.786 claves en `lang`: 2.785 variables y `VERSION`, que toda familia define
  {
    name: "lang (claves con VERSION)",
    file: "lang",
    pick: ((j: object) => [keys(j)]) as never,
    expected: [2787],
  },
];

/** Totales de mapas (`BUILD/data-summary.txt`): del sprint 06, actualizados el 21-oct-2026 al pack 1.8.102. */
export const MAP_COUNTS = {
  files: 16119,
  withX: 13298,
  withoutX: 2821,
  encrypted: 9819,
  clearWithX: 3479,
  clearWithoutX: 2821,
  ids: 12140,
  idsWithSeveralDates: 1390,
} as const;

export function runDataChecks(paths: PipelinePaths): DataReport {
  const checks: DataCheck[] = [];
  const add = (name: string, expected: number, actual: number): void => {
    checks.push({ name, expected, actual, ok: expected === actual });
  };
  const langRoot = path.join(paths.out, "lang");
  const langs = fs.existsSync(langRoot) ? fs.readdirSync(langRoot).sort() : [];

  // idiomas: 38 familias cada uno, las mismas que su `versions_<idioma>.txt`
  for (const lang of langs) {
    const manifestPath = path.join(langRoot, lang, "manifest.json");
    if (!fs.existsSync(manifestPath)) {
      add(`lang ${lang}: manifest.json presente`, 1, 0);
      continue;
    }
    const m = readJson<{
      families: Record<string, { version: number; sourceSwf: string }>;
    }>(manifestPath);
    add(`lang ${lang}: familias`, 38, keys(m.families));
    const txtPath = path.join(paths.rc, "data", "lang", `versions_${lang}.txt`);
    if (fs.existsSync(txtPath)) {
      const entries = fs
        .readFileSync(txtPath, "utf8")
        .trim()
        .slice(3)
        .split("|")
        .filter(Boolean)
        .map((e) => e.split(","));
      let same = 0;
      for (const [fam, , ver] of entries) {
        if (m.families[fam as string]?.version === Number(ver)) same++;
      }
      add(
        `lang ${lang}: versiones iguales a versions_${lang}.txt`,
        entries.length,
        same,
      );
    }
  }

  if (langs.includes("es")) {
    for (const c of LANG_ES) {
      const f = path.join(langRoot, "es", `${c.file}.json`);
      const actual = fs.existsSync(f) ? c.pick(readJson<never>(f)) : [];
      c.expected.forEach((e, i) => {
        add(`lang es ${c.name}[${i}]`, e, actual[i] ?? -1);
      });
    }
  }

  // mapas
  const mapsRoot = path.join(paths.out, "maps");
  if (fs.existsSync(mapsRoot)) {
    const files = fs
      .readdirSync(mapsRoot)
      .filter((n) => n.endsWith(".json") && n !== "index.json");
    const ids = new Set<string>();
    let withX = 0;
    let withoutX = 0;
    let encrypted = 0;
    let clearWithX = 0;
    let clearWithoutX = 0;
    for (const n of files) {
      const stem = n.slice(0, -".json".length);
      const x = stem.endsWith("X");
      ids.add(stem.split("_")[0] as string);
      const j = readJson<{ encrypted?: boolean }>(path.join(mapsRoot, n));
      if (x) withX++;
      else withoutX++;
      if (j.encrypted) encrypted++;
      else if (x) clearWithX++;
      else clearWithoutX++;
    }
    const index = readJson<Record<string, string[]>>(
      path.join(mapsRoot, "index.json"),
    );
    add("maps: ficheros", MAP_COUNTS.files, files.length);
    add("maps: con X", MAP_COUNTS.withX, withX);
    add("maps: sin X", MAP_COUNTS.withoutX, withoutX);
    add("maps: cifrados", MAP_COUNTS.encrypted, encrypted);
    add("maps: en claro con X", MAP_COUNTS.clearWithX, clearWithX);
    add("maps: en claro sin X", MAP_COUNTS.clearWithoutX, clearWithoutX);
    add("maps: ids", MAP_COUNTS.ids, ids.size);
    add(
      "maps: ids con más de una fecha",
      MAP_COUNTS.idsWithSeveralDates,
      Object.values(index).filter((d) => d.length > 1).length,
    );
  } else {
    add("maps: carpeta presente", 1, 0);
  }

  // bestiario
  const bestiary = path.join(paths.out, "demonis", "bestiary");
  if (fs.existsSync(path.join(bestiary, "index.json"))) {
    add(
      "bestiary: monstruos en el índice",
      1440,
      readJson<{ monsters: unknown[] }>(path.join(bestiary, "index.json"))
        .monsters.length,
    );
    add(
      "bestiary: fichas",
      1440,
      fs.readdirSync(path.join(bestiary, "monsters")).length,
    );
  } else {
    add("bestiary: índice presente", 1, 0);
  }
  return { checks, ok: checks.every((c) => c.ok), langs };
}
