import fs from "node:fs";
import path from "node:path";

import { encodeWebp } from "../atlas/webp";
import type { PipelinePaths } from "../config";
import { ensureDir } from "../util/fs";
import { sha1File } from "../util/hash";
import { stableStringify } from "../util/json";
import { BestiaryLocalizer } from "./bestiary-i18n";
import { writeSources } from "./common";
import {
  convertBestiaryIndex,
  convertDrops,
  convertMonster,
  type Monster,
  type MonsterIndexEntry,
  parseXml,
} from "./demonis-xml-convert";

/**
 * Etapa `demonis-bestiary` (sprint 27, T4): bestiario y enciclopedia de `RC/demonis` en el formato
 * que consume el cliente. Salida en `OUT/demonis/`:
 * `bestiary/index.json`, `bestiary/monsters/<id>.json`, `bestiary/portraits/<gfx>.webp`,
 * `bestiary/stats/<icon>.webp`, `encyclopedia/items.json` y `encyclopedia/sources.json`.
 * Reutiliza el parser y el esquema censado de `demonis-xml-convert` (los mismos XML).
 * `publish` registra las salidas en `manifest.json` (sha1 de cada fichero de `OUT`).
 */

/**
 * WebP calidad 90 sin reescalar. `effort 4` y no 6: con `alphaQuality 100` el método 6 tarda cientos
 * de ms por retrato (673 retratos), y el tamaño apenas cambia (ver `WEBP_SPRITES`).
 */
const WEBP_BESTIARY = { quality: 90, alphaQuality: 100, effort: 4 } as const;

export type BestiaryType = "boss" | "archi" | "other";

export type BestiaryIndexEntry = {
  id: number;
  name: string;
  min: number;
  max: number;
  type: BestiaryType;
  family: string;
  areas: string;
  zones: string;
  /** nombre+familia+áreas+zonas sin tildes y en minúsculas */
  fold: string;
};

export type BestiaryMonster = {
  id: number;
  name: string;
  gfx: number;
  type: BestiaryType;
  family: string;
  /** "portraits/2630.webp" o null si el PNG no existe */
  portrait: string | null;
  locations: { kind: "region" | "zone"; name: string }[];
  context: {
    enabled: boolean;
    multiplier: number;
    prospecting: boolean;
    pity: number;
  } | null;
  grades: {
    index: number;
    /** null cuando el XML trae el nivel vacío (62 grados) */
    level: number | null;
    /** `value` null cuando el XML lo trae vacío (524 estadísticas) */
    stats: { icon: string; value: number | null }[];
    resistances: { icon: string; value: number }[];
    drops: {
      id: number;
      name: string;
      source: "classic" | "smartloot";
      /** null cuando el XML lo trae vacío (619 drops) */
      rate: number | null;
      pp: number;
      quantity: string;
    }[];
  }[];
};

export type EncyclopediaTab =
  | "equipment"
  | "consumable"
  | "resource"
  | "cosmetic";

export type DropSource = "classic" | "smartloot";

/** `sources.json`: `{ "<itemId>": [[monsterId, fuente, rate], ...] }` */
export type EncyclopediaSources = Record<
  string,
  [number, DropSource, number][]
>;

/** Supertipo de objeto (`I.t[tipo].t`) a pestaña de la enciclopedia (sprint 27, «Bestiario»). */
const TAB_BY_SUPERTYPE: Record<number, EncyclopediaTab> = {
  1: "equipment",
  2: "equipment",
  3: "equipment",
  4: "equipment",
  5: "equipment",
  7: "equipment",
  10: "equipment",
  11: "equipment",
  13: "equipment",
  6: "consumable",
  9: "resource",
  14: "resource",
  8: "cosmetic",
  12: "cosmetic",
  18: "cosmetic",
  20: "cosmetic",
};

const TYPES: Record<string, BestiaryType> = {
  Boss: "boss",
  Archimonstre: "archi",
  "Autre monstre": "other",
};
const KINDS: Record<string, "region" | "zone"> = {
  Région: "region",
  Zone: "zone",
};
const SOURCES: Record<string, DropSource> = {
  Classique: "classic",
  SmartLoot: "smartloot",
};

/** Quita la barra invertida que el XML escapa antes del apóstrofo (`L\'Antisocial`). */
export function cleanText(s: string): string {
  return s.replace(/\\'/g, "'");
}

/** Texto de búsqueda: NFD sin marcas diacríticas y en minúsculas. */
export function foldText(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function mapped<T>(table: Record<string, T>, v: string, what: string): T {
  const r = table[v];
  if (r === undefined) throw new Error(`${what} desconocido: "${v}"`);
  return r;
}

/** Con `loc`, los textos salen en español (sprint 46, T3); sin él, tal cual los trae el XML. */
export function toBestiaryIndexEntry(
  e: MonsterIndexEntry,
  loc?: BestiaryLocalizer,
): BestiaryIndexEntry {
  const name = loc ? loc.monster(e.id, cleanText(e.name)) : cleanText(e.name);
  const family = loc ? loc.family(cleanText(e.family)) : cleanText(e.family);
  const areas = loc ? loc.placeList(cleanText(e.areas)) : cleanText(e.areas);
  const zones = loc ? loc.placeList(cleanText(e.zones)) : cleanText(e.zones);
  return {
    id: e.id,
    name,
    min: e.min,
    max: e.max,
    type: mapped(TYPES, e.type, `tipo de monstruo ${e.id}`),
    family,
    areas,
    zones,
    fold: foldText([name, family, areas, zones].join(" ")),
  };
}

export function toBestiaryMonster(
  m: Monster,
  hasPortrait: boolean,
  loc?: BestiaryLocalizer,
): BestiaryMonster {
  const name = cleanText(m.name);
  const family = cleanText(m.family);
  return {
    id: m.id,
    name: loc ? loc.monster(m.id, name) : name,
    gfx: m.gfx,
    type: mapped(TYPES, m.type, `tipo de monstruo ${m.id}`),
    family: loc ? loc.family(family) : family,
    portrait: hasPortrait ? `portraits/${m.gfx}.webp` : null,
    locations: m.locations.map((l) => ({
      kind: mapped(KINDS, l.kind, `tipo de localización de ${m.id}`),
      name: loc ? loc.place(cleanText(l.name)) : cleanText(l.name),
    })),
    context: m.context,
    grades: m.grades.map((g) => ({
      index: g.index,
      level: g.level,
      stats: g.stats.map((s) => ({ icon: s.icon, value: s.value })),
      resistances: g.resistances.map((r) => ({ icon: r.icon, value: r.value })),
      drops: g.drops.map((d) => ({
        id: d.id,
        name: loc ? loc.item(d.id, cleanText(d.name)) : cleanText(d.name),
        source: mapped(SOURCES, d.source, `fuente de drop de ${m.id}`),
        rate: d.rate,
        pp: d.pp,
        quantity: loc ? loc.tr.t("quantities", d.quantity) : d.quantity,
      })),
    })),
  };
}

/**
 * Índice inverso de drops: cada drop una vez por monstruo y fuente, con el `rate` del grado 1
 * (el primer grado en que aparece si el grado 1 no lo trae; un `rate` vacío cuenta 0). Ordenado
 * por monstruo y, dentro de él, `classic` antes que `smartloot`.
 */
export function buildSources(monsters: BestiaryMonster[]): EncyclopediaSources {
  const out: EncyclopediaSources = {};
  for (const m of [...monsters].sort((a, b) => a.id - b.id)) {
    const seen = new Set<string>();
    const grades = [...m.grades].sort((a, b) =>
      a.index === 1 ? -1 : b.index === 1 ? 1 : a.index - b.index,
    );
    for (const g of grades) {
      for (const d of g.drops) {
        const key = `${d.id}:${d.source}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const list = out[String(d.id)] ?? [];
        list.push([m.id, d.source, d.rate ?? 0]);
        out[String(d.id)] = list;
      }
    }
  }
  for (const list of Object.values(out)) {
    list.sort(
      (a, b) =>
        a[0] - b[0] || (a[1] === b[1] ? 0 : a[1] === "classic" ? -1 : 1),
    );
  }
  return out;
}

export interface ItemsLang {
  I: { u: Record<string, { t: number }>; t: Record<string, { t: number }> };
}

/** Pestaña de un objeto desde `lang.items`; `null` si el objeto o su supertipo no se conocen. */
export function tabForItem(
  lang: ItemsLang,
  id: number,
): EncyclopediaTab | null {
  const item = lang.I.u[String(id)];
  if (!item) return null;
  const type = lang.I.t[String(item.t)];
  if (!type) return null;
  return TAB_BY_SUPERTYPE[type.t] ?? null;
}

export interface DemonisBestiaryResult {
  code: number;
  monsters: number;
  portraits: number;
  items: number;
  warnings: string[];
  errors: string[];
}

export interface DemonisBestiaryOpts {
  /** idioma de `OUT/lang/<lang>/items.json` (por defecto `es`) */
  lang?: string;
}

const byName = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Borra los ficheros de `dir` que no estén en `keep` (restos de ejecuciones anteriores). */
function pruneExcept(dir: string, keep: Set<string>): void {
  for (const f of fs.readdirSync(dir)) {
    if (!keep.has(f)) fs.rmSync(path.join(dir, f), { force: true });
  }
}

export async function stageDemonisBestiary(
  paths: PipelinePaths,
  opts: DemonisBestiaryOpts = {},
): Promise<DemonisBestiaryResult> {
  const base = path.join(paths.rc, "demonis");
  const errors: string[] = [];
  const warnings: string[] = [];
  const sources: Record<string, string> = {};
  const outBestiary = path.join(paths.out, "demonis", "bestiary");
  const outMonsters = path.join(outBestiary, "monsters");
  const outPortraits = path.join(outBestiary, "portraits");
  const outStats = path.join(outBestiary, "stats");
  const outEnc = path.join(paths.out, "demonis", "encyclopedia");
  for (const d of [outMonsters, outPortraits, outStats, outEnc]) ensureDir(d);
  const fail = (e: unknown, what: string) =>
    errors.push(`${what}: ${e instanceof Error ? e.message : String(e)}`);

  const loc = BestiaryLocalizer.fromPaths(paths);

  // índice
  const indexRel = "demonis/bestiary/index.xml";
  const indexAbs = path.join(base, "bestiary", "index.xml");
  sources[indexRel] = await sha1File(indexAbs);
  let index: BestiaryIndexEntry[] = [];
  try {
    const root = parseXml(fs.readFileSync(indexAbs, "utf8"), indexRel);
    index = convertBestiaryIndex(root, indexRel).map((e) =>
      toBestiaryIndexEntry(e, loc),
    );
    fs.writeFileSync(
      path.join(outBestiary, "index.json"),
      stableStringify({
        schema: 1,
        generated: root.attrs.generated ?? "",
        count: index.length,
        monsters: index,
      }),
    );
  } catch (e) {
    fail(e, indexRel);
  }

  // fichas
  const monstersDir = path.join(base, "bestiary", "monsters");
  const portraitsDir = path.join(base, "bestiary", "portraits");
  const files = fs
    .readdirSync(monstersDir)
    .filter((f) => f.endsWith(".xml"))
    .sort(byName);
  const monsters: BestiaryMonster[] = [];
  const portraitGfx = new Set<number>();
  for (const f of files) {
    const rel = `demonis/bestiary/monsters/${f}`;
    const abs = path.join(monstersDir, f);
    sources[rel] = await sha1File(abs);
    try {
      const m = convertMonster(
        parseXml(fs.readFileSync(abs, "utf8"), rel),
        rel,
      );
      if (`${m.id}.xml` !== f)
        throw new Error(`id ${m.id} distinto del nombre`);
      const hasPortrait = fs.existsSync(
        path.join(portraitsDir, `${m.gfx}.png`),
      );
      if (hasPortrait) portraitGfx.add(m.gfx);
      monsters.push(toBestiaryMonster(m, hasPortrait, loc));
    } catch (e) {
      fail(e, rel);
    }
  }
  for (const m of monsters) {
    fs.writeFileSync(
      path.join(outMonsters, `${m.id}.json`),
      stableStringify(m),
    );
  }
  const have = new Set(monsters.map((m) => m.id));
  const inIndex = new Set(index.map((e) => e.id));
  for (const e of index) {
    if (!have.has(e.id))
      errors.push(`${indexRel}: el monstruo ${e.id} no tiene ficha`);
  }
  for (const id of have) {
    if (!inIndex.has(id))
      errors.push(`monsters/${id}.xml: no está en el índice`);
  }
  pruneExcept(outMonsters, new Set(monsters.map((m) => `${m.id}.json`)));

  // imágenes: PNG a WebP calidad 90 sin reescalar
  const convertDir = async (
    srcDir: string,
    outDir: string,
    wanted: (name: string) => boolean,
  ): Promise<string[]> => {
    const done: string[] = [];
    if (!fs.existsSync(srcDir)) return done;
    for (const f of fs.readdirSync(srcDir).sort(byName)) {
      const m = /^(.+)\.png$/.exec(f);
      if (!m || !wanted(m[1] as string)) continue;
      const abs = path.join(srcDir, f);
      const rel = `demonis/bestiary/${path.basename(srcDir)}/${f}`;
      sources[rel] = await sha1File(abs);
      try {
        fs.writeFileSync(
          path.join(outDir, `${m[1]}.webp`),
          await encodeWebp(fs.readFileSync(abs), WEBP_BESTIARY),
        );
        done.push(`${m[1]}.webp`);
      } catch (e) {
        fail(e, rel);
      }
    }
    return done;
  };
  const portraits = await convertDir(portraitsDir, outPortraits, (n) =>
    portraitGfx.has(Number(n)),
  );
  pruneExcept(outPortraits, new Set(portraits));
  const stats = await convertDir(
    path.join(base, "bestiary", "stats"),
    outStats,
    () => true,
  );
  pruneExcept(outStats, new Set(stats));

  // enciclopedia
  const dropsRel = "demonis/encyclopedia/drops.xml";
  const dropsAbs = path.join(base, "encyclopedia", "drops.xml");
  sources[dropsRel] = await sha1File(dropsAbs);
  let itemCount = 0;
  try {
    const ids = convertDrops(
      parseXml(fs.readFileSync(dropsAbs, "utf8"), dropsRel),
      dropsRel,
    );
    const langPath = path.join(
      paths.out,
      "lang",
      opts.lang ?? "es",
      "items.json",
    );
    const lang = JSON.parse(fs.readFileSync(langPath, "utf8")) as ItemsLang;
    const items = ids.map((id) => {
      let tab = tabForItem(lang, id);
      if (tab === null) {
        warnings.push(`objeto ${id} sin supertipo conocido: va a "resource"`);
        tab = "resource";
      }
      return { id, tab };
    });
    itemCount = items.length;
    fs.writeFileSync(
      path.join(outEnc, "items.json"),
      stableStringify({ schema: 1, items }),
    );
  } catch (e) {
    fail(e, "encyclopedia/items.json");
  }
  fs.writeFileSync(
    path.join(outEnc, "sources.json"),
    stableStringify(buildSources(monsters)),
  );

  const missing = loc.tr.writeMissing(paths);
  if (missing > 0) {
    errors.push(
      `${missing} textos en francés sin traducción en i18n/${loc.tr.name}.es.json (ver _build/i18n-missing/${loc.tr.name}.json)`,
    );
  }

  writeSources(path.join(paths.cache, "demonis-bestiary"), sources);
  console.log(
    `demonis-bestiary: ${monsters.length} monstruos, ${portraits.length} retratos, ${itemCount} objetos, ${errors.length} errores`,
  );
  for (const w of warnings.slice(0, 10)) console.warn(`  aviso: ${w}`);
  for (const e of errors.slice(0, 10)) console.error(`  ${e}`);
  return {
    code: errors.length > 0 ? 1 : 0,
    monsters: monsters.length,
    portraits: portraits.length,
    items: itemCount,
    warnings,
    errors,
  };
}
