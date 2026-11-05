import fs from "node:fs";
import path from "node:path";

import { encodeWebp, WEBP_ARTWORK } from "../atlas/webp";
import { allActions } from "../avm1/calls";
import {
  type AsObject,
  type AsValue,
  ClassInterpreter,
  collectMethods,
  newObject,
} from "../avm1/interp";
import type { PipelinePaths } from "../config";
import { makeTranslator } from "../i18n/inventory";
import type { Translator } from "../i18n/table";
import { parseSwf } from "../swf/parse";
import { stableStringify } from "../util/json";

/**
 * Etapa `demonis-modern-spells` (sprint 28, T4): catálogo de los hechizos de las 7 clases
 * modernas (21 a 27) a partir de `loader.swf`, que es donde Demonis los guarda (no están en
 * `lang.spells`).
 *
 * Estructura en el loader (ver `tools/pipeline/README.md`, «Catálogo moderno en loader.swf»): el
 * `DoInitAction` de `dofus.utils.DofusTranslator` define, entre sus 1113 métodos,
 * `demonisModernSpell<id>R64()` para los 308 ids `<clase>001..<clase>044`; cada uno arma con
 * `demonisModernSpellLevel1210` las filas de nivel (formato `lang.spells.S[id].l<n>`) y termina en
 * `demonisModernSpellBuild1210(id, nombre, descripción, iconoRespaldo, filas)`, que añade los
 * efectos (`demonisModernSpellEffects1216`) y devuelve `{ n, d, i, l1..lk }`. De los 44 ids de cada
 * clase el grimoire solo muestra 22 (`demonisModernGrimoireIsActive113`), los 154 del puente
 * `demonis_modern_spell_legacy_bridge` del servidor. El icono sale de
 * `getDemonisModernSpellAsset131(id)` y el texto de efecto de `getEffectText(id)`.
 *
 * El código es AS2 con ramas y bucles: se ejecuta con el intérprete acotado de `avm1/interp.ts`.
 * Los ids son los que viajan en `SL` y en combate (los «legacy» 21001...), no los
 * `demonis_spell_id` de la BD (13386...): la correspondencia está en la fixture del test.
 */

export const MODERN_CLASS_IDS = [21, 22, 23, 24, 25, 26, 27] as const;
/** Familias del lang que lee el loader (`getValueFromSOXtra`); solo hacen falta los efectos. */
const LANG_DIR = ["lang", "es"] as const;

export type ModernRank = {
  rank: number;
  minLevel: number;
  ap: number;
  rangeMin: number;
  rangeMax: number;
  effects: string[];
  criticalEffects: string[];
  /** fila de nivel tal cual la arma el loader: el formato de `lang.spells.S[id].l<n>` */
  row: unknown[];
};

export type ModernSpell = {
  classId: number;
  order: number;
  name: string;
  description: string;
  /** ruta relativa a `assets-out/` del icono WebP */
  icon: string;
  ranks: ModernRank[];
};

export type ModernClass = {
  assetKey: string;
  name: string;
  /** texto «Especialidad» del cartel de clase (`Banner.demonisRole1543`) */
  role?: string;
  spells: number[];
};

export type ModernCatalog = {
  schema: 1;
  classes: Record<string, ModernClass>;
  spells: Record<string, ModernSpell>;
};

export type ModernSpellsResult = {
  code: number;
  classes: number;
  spells: number;
  icons: number;
  errors: string[];
};

const isObj = (v: AsValue): v is AsObject =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const num = (v: unknown): number =>
  typeof v === "number" && Number.isFinite(v) ? v : 0;

/** Parámetro de efecto como `dofus.datacenter.Effect.initialize`: `Number(x)` o `undefined` si es NaN. */
function effectParam(v: unknown): number | string | undefined {
  if (v === null || v === undefined) return undefined;
  if (typeof v === "string") return v === "" ? undefined : v;
  const n = Number(v);
  return Number.isNaN(n) ? undefined : n;
}

/**
 * Plantillas `#n`, `~n`, `{...}` y `[n]` de `ank/utils/PatternDecoder.as`. Gemela de
 * `formatEffect` de `packages/game-core/src/items/effectText.ts` (el pipeline no importa paquetes).
 */
function formatTemplate(
  template: string,
  params: readonly (number | string | undefined)[],
): string {
  const isDigit = (c: string | undefined): boolean =>
    c !== undefined && c >= "0" && c <= "9";
  const decode = (
    start: number,
    nested: boolean,
  ): { out: string; end: number; cut: boolean } => {
    let out = "";
    let i = start;
    while (i < template.length) {
      const c = template[i] as string;
      if (c === "}" && nested) return { out, end: i, cut: false };
      if (c === "#" && isDigit(template[i + 1])) {
        const v = params[Number(template[i + 1]) - 1];
        if (v !== undefined) out += String(v);
        i += 2;
      } else if (c === "~" && isDigit(template[i + 1])) {
        if (params[Number(template[i + 1]) - 1] === undefined) {
          return { out, end: i, cut: true };
        }
        i += 2;
      } else if (c === "{") {
        const inner = decode(i + 1, true);
        out += inner.out;
        i = inner.end;
        if (inner.cut) {
          let depth = 0;
          while (i < template.length) {
            const d = template[i];
            if (d === "{") depth++;
            else if (d === "}") {
              if (depth === 0) break;
              depth--;
            }
            i++;
          }
        }
        i++;
      } else if (
        c === "[" &&
        isDigit(template[i + 1]) &&
        template[i + 2] === "]"
      ) {
        const v = params[Number(template[i + 1])];
        out += `${v === undefined ? "" : String(v)} `;
        i += 3;
      } else {
        out += c;
        i++;
      }
    }
    return { out, end: i, cut: false };
  };
  return decode(0, false).out;
}

function readLangFamily(paths: PipelinePaths, family: string): AsObject {
  const file = path.join(paths.out, ...LANG_DIR, `${family}.json`);
  if (!fs.existsSync(file)) {
    throw new Error(`falta ${file}: ejecuta antes \`pnpm pipeline data-lang\``);
  }
  return JSON.parse(fs.readFileSync(file, "utf8")) as AsObject;
}

/** Bloque de acciones (el mayor) cuyo código contiene `marker`, con sus métodos. */
function classBlock(
  blocks: Uint8Array[],
  marker: string,
): ReturnType<typeof collectMethods> {
  let best: Uint8Array | null = null;
  for (const b of blocks) {
    if (!Buffer.from(b.buffer, b.byteOffset, b.length).includes(marker))
      continue;
    const methods = collectMethods(b);
    if (methods.has(marker) && (best === null || b.length > best.length)) {
      best = b;
    }
  }
  if (best === null) throw new Error(`loader.swf: no aparece ${marker}`);
  return collectMethods(best);
}

export type LoaderCatalog = {
  catalog: ModernCatalog;
  /** `demonis/images/sorts/<clase>/<slug>.png` de cada hechizo */
  assets: Map<number, string>;
  errors: string[];
};

/** Tabla de traducción del catálogo (sprint 46, T2): `tools/pipeline/i18n/demonis-modern.es.json`. */
export const MODERN_TABLE = "demonis-modern";

/**
 * Lee el catálogo de `loader.swf`; `effects` es `lang.effects.E` (plantillas estándar). Con `tr`,
 * los textos del loader (especialidad, nombres, descripciones, plantillas de efecto y el texto de
 * los efectos, `row[n][m][7]`) salen traducidos al español; sin él, tal cual (francés).
 */
export function readLoaderCatalog(
  loader: Buffer,
  effects: AsObject,
  tr?: Translator,
): LoaderCatalog {
  const tx = (section: string, text: string): string =>
    tr === undefined ? text : tr.t(section, text);
  const sw = parseSwf(loader);
  const blocks = [...allActions(sw)].map((b) => b.body);
  const translator = new ClassInterpreter(
    classBlock(blocks, "demonisModernSpellBuild1210"),
    {
      natives: {
        // `getValueFromSOXtra(familia)`: el lang de Flash. `S` y `G` vacíos para que el catálogo
        // salga solo del loader (la rama de respaldo del lang no aporta nada a estas clases).
        getValueFromSOXtra: (a) => {
          const k = a[0];
          if (k === "E") return effects;
          if (k === "S" || k === "G") return newObject();
          throw new Error(`getValueFromSOXtra(${String(k)}) no modelado`);
        },
      },
    },
  );
  const banner = new ClassInterpreter(classBlock(blocks, "demonisRole1543"));
  const errors: string[] = [];
  const catalog: ModernCatalog = { schema: 1, classes: {}, spells: {} };
  const assets = new Map<number, string>();
  const templates = new Map<number, string | null>();
  const templateOf = (id: number): string | null => {
    let t = templates.get(id);
    if (t === undefined) {
      const r = translator.call("getEffectText", [id]);
      t = isObj(r) && typeof r.d === "string" ? tx("effects", r.d) : null;
      templates.set(id, t);
    }
    return t;
  };
  const effectLines = (list: unknown, where: string): string[] => {
    if (!Array.isArray(list)) return [];
    const out: string[] = [];
    for (const e of list) {
      if (!Array.isArray(e)) continue;
      const id = num(e[0]);
      const template = templateOf(id);
      if (template === null) {
        errors.push(`${where}: efecto ${id} sin texto`);
        continue;
      }
      const text4 = effectParam(e[7]);
      const params = [
        effectParam(e[1]),
        effectParam(e[2]),
        effectParam(e[3]),
        typeof text4 === "string" ? tx("params", text4) : text4,
      ];
      const text = formatTemplate(template, params).trim();
      if (text !== "") out.push(text);
    }
    return out;
  };

  for (const classId of MODERN_CLASS_IDS) {
    const cls = translator.call("getClassText", [classId]);
    const logo = translator.call("getDemonisModernClassLogo131", [classId]);
    const key = /logo-([a-z]+)\.png$/.exec(String(logo))?.[1];
    if (!isObj(cls) || !Array.isArray(cls.s) || key === undefined) {
      errors.push(`clase ${classId}: sin texto, lista de hechizos o logo`);
      continue;
    }
    const role = banner.call("demonisRole1543", [classId]);
    const ids = cls.s.filter(
      (id): id is number =>
        typeof id === "number" &&
        translator.call("demonisModernGrimoireIsActive113", [id]) === true,
    );
    const spells: number[] = [];
    for (const id of ids) {
      const where = `hechizo ${id}`;
      let entry: AsValue;
      try {
        entry = translator.call("demonisModernSpellText1210", [id]);
      } catch (e) {
        errors.push(`${where}: ${e instanceof Error ? e.message : String(e)}`);
        continue;
      }
      const asset = translator.call("getDemonisModernSpellAsset131", [id]);
      const m = /^demonis\/images\/sorts\/([a-z_]+)\/([^/]+)\.png$/.exec(
        String(asset),
      );
      if (!isObj(entry) || typeof entry.n !== "string" || !m) {
        errors.push(`${where}: sin nombre o sin icono (${String(asset)})`);
        continue;
      }
      const ranks: ModernRank[] = [];
      for (let k = 1; k <= 6; k++) {
        const row = entry[`l${k}`];
        if (!Array.isArray(row)) break;
        ranks.push({
          rank: k,
          minLevel: num(row[18]),
          ap: num(row[2]),
          rangeMin: num(row[3]),
          rangeMax: num(row[4]),
          effects: effectLines(row[0], `${where} rango ${k}`),
          criticalEffects: effectLines(row[1], `${where} rango ${k} crítico`),
          row: tr === undefined ? (row as unknown[]) : translateRow(row, tx),
        });
      }
      assets.set(id, String(asset));
      catalog.spells[String(id)] = {
        classId,
        order: spells.length,
        name: tx("names", entry.n),
        description:
          typeof entry.d === "string" ? tx("descriptions", entry.d) : "",
        icon: `demonis/modern/icons/${m[1]}/${m[2]}.webp`,
        ranks,
      };
      spells.push(id);
    }
    catalog.classes[String(classId)] = {
      assetKey: key,
      name: typeof cls.ln === "string" ? tx("classes", cls.ln) : key,
      ...(typeof role === "string" ? { role: tx("roles", role) } : {}),
      spells,
    };
  }
  return { catalog, assets, errors };
}

/** Copia de la fila con el texto de cada efecto (`[7]` de las listas 0 y 1) traducido. */
function translateRow(
  row: unknown[],
  t: (section: string, text: string) => string,
): unknown[] {
  return row.map((cell, i) =>
    (i === 0 || i === 1) && Array.isArray(cell)
      ? cell.map((e) =>
          Array.isArray(e) && typeof e[7] === "string" && e[7] !== ""
            ? e.map((v, j) => (j === 7 ? t("params", v as string) : v))
            : e,
        )
      : cell,
  );
}

export async function stageDemonisModernSpells(
  paths: PipelinePaths,
): Promise<ModernSpellsResult> {
  const errors: string[] = [];
  const loader = path.join(paths.rc, "loader.swf");
  const effects = readLangFamily(paths, "effects").E;
  if (!isObj(effects as AsValue)) {
    throw new Error("lang/es/effects.json sin la tabla E");
  }
  const tr = makeTranslator(MODERN_TABLE, path.join(paths.out, "lang"));
  const { catalog, errors: readErrors } = readLoaderCatalog(
    fs.readFileSync(loader),
    effects as AsObject,
    tr,
  );
  errors.push(...readErrors);
  const missing = tr.writeMissing(paths);
  if (missing > 0) {
    errors.push(
      `${missing} textos en francés sin traducción en i18n/${MODERN_TABLE}.es.json (ver _build/i18n-missing/${MODERN_TABLE}.json)`,
    );
  }

  // Iconos: todos los PNG de `sorts/<assetKey>/` (no solo los 154 del grimorio).
  const outRoot = path.join(paths.out, "demonis", "modern");
  let icons = 0;
  for (const cls of Object.values(catalog.classes)) {
    const dir = path.join(paths.rc, "demonis", "images", "sorts", cls.assetKey);
    if (!fs.existsSync(dir)) {
      errors.push(`falta ${dir}`);
      continue;
    }
    const dst = path.join(outRoot, "icons", cls.assetKey);
    fs.mkdirSync(dst, { recursive: true });
    for (const f of fs.readdirSync(dir).sort()) {
      if (!/\.png$/i.test(f)) continue;
      try {
        const webp = await encodeWebp(
          fs.readFileSync(path.join(dir, f)),
          WEBP_ARTWORK,
        );
        fs.writeFileSync(path.join(dst, f.replace(/\.png$/i, ".webp")), webp);
        icons++;
      } catch (e) {
        errors.push(
          `${cls.assetKey}/${f}: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    }
  }
  for (const [id, spell] of Object.entries(catalog.spells)) {
    if (!fs.existsSync(path.join(paths.out, ...spell.icon.split("/")))) {
      errors.push(`hechizo ${id}: falta el icono ${spell.icon}`);
    }
  }

  fs.mkdirSync(outRoot, { recursive: true });
  fs.writeFileSync(path.join(outRoot, "spells.json"), stableStringify(catalog));
  const classes = Object.keys(catalog.classes).length;
  const spells = Object.keys(catalog.spells).length;
  console.log(
    `demonis-modern-spells: ${classes} clases, ${spells} hechizos, ${icons} iconos`,
  );
  for (const e of errors) console.error(`  error ${e}`);
  return { code: errors.length > 0 ? 1 : 0, classes, spells, icons, errors };
}
