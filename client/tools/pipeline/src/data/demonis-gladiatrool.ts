import fs from "node:fs";
import path from "node:path";

import { type PipelinePaths, ROOT } from "../config";
import { makeTranslator } from "../i18n/inventory";
import type { Translator } from "../i18n/table";
import { ensureDir } from "../util/fs";
import { stableStringify } from "../util/json";

/**
 * Etapa `demonis-gladiatrool` (sprint 29, T5): copia a `OUT/demonis/gladiatrool/` los cinco
 * catálogos que el servidor publica para el cliente (`Demonis/02-game/gladiatrool/`), validando su
 * forma. `publish` los registra en `manifest.json` (recorre todo `OUT`).
 *
 * - `client-enemies.json` -> `enemies.json`: formato `lang.monsters`, claves numéricas.
 * - `client-spells.json` -> `spells.json`: formato `lang.spells`, claves numéricas (ids 30000+).
 * - `client-rewards.json` -> `rewards.json`: `{ items, rides }`, ambos con claves numéricas.
 * - `tonics.json` y `weapons.json`: `{ schema: 1, definitions }` y `{ schema: 1, weapons }`.
 *
 * Origen: `DC_GLADIA_SRC` o, por defecto, `../Demonis/02-game/gladiatrool` desde la raíz del
 * cliente (igual que `--rc`, se puede cambiar con el parámetro `src` de la etapa).
 */

export const GLADIA_CATALOGS = [
  { src: "client-enemies.json", dst: "enemies.json" },
  { src: "client-spells.json", dst: "spells.json" },
  { src: "client-rewards.json", dst: "rewards.json" },
  { src: "tonics.json", dst: "tonics.json" },
  { src: "weapons.json", dst: "weapons.json" },
] as const;

export type GladiaCatalogName =
  | "enemies"
  | "spells"
  | "rewards"
  | "tonics"
  | "weapons";

export type GladiatroolResult = {
  code: number;
  catalogs: number;
  errors: string[];
};

type Rec = Record<string, unknown>;

const isRec = (v: unknown): v is Rec =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Objeto con al menos una entrada y todas las claves numéricas; devuelve los errores. */
function numericMap(
  where: string,
  value: unknown,
  check: (key: string, entry: Rec) => string | null,
  allowEmpty = false,
): string[] {
  if (!isRec(value)) return [`${where}: no es un objeto`];
  const keys = Object.keys(value);
  if (keys.length === 0 && !allowEmpty) return [`${where}: vacío`];
  const errors: string[] = [];
  for (const key of keys) {
    const entry = value[key];
    if (!/^\d+$/.test(key)) {
      errors.push(`${where}: clave no numérica «${key}»`);
    } else if (!isRec(entry)) {
      errors.push(`${where}[${key}]: no es un objeto`);
    } else {
      const e = check(key, entry);
      if (e !== null) errors.push(`${where}[${key}]: ${e}`);
    }
  }
  return errors;
}

const hasName = (_k: string, e: Rec): string | null =>
  typeof e.n === "string" ? null : "sin nombre `n`";

const TONIC_KINDS = ["STAT", "SPELL", "PASSIVE"];
const TONIC_GRADES = ["SIMPLE", "MAGNUS", "PERFECTUM", "DIVINUS"];

/** Valida un catálogo (ya parseado); lista de errores, vacía si es válido. */
export function validateGladiaCatalog(
  name: GladiaCatalogName,
  data: unknown,
): string[] {
  switch (name) {
    case "enemies":
      return numericMap(name, data, hasName);
    case "spells":
      return numericMap(name, data, (_k, e) =>
        typeof e.n !== "string"
          ? "sin nombre `n`"
          : !isRec(e.i)
            ? "sin icono `i`"
            : !Array.isArray(e.l1)
              ? "sin grado `l1`"
              : null,
      );
    case "rewards": {
      if (!isRec(data)) return [`${name}: no es un objeto`];
      return [
        ...numericMap(`${name}.items`, data.items, hasName),
        ...numericMap(`${name}.rides`, data.rides, () => null, true),
      ];
    }
    case "tonics":
    case "weapons": {
      if (!isRec(data)) return [`${name}: no es un objeto`];
      if (data.schema !== 1) return [`${name}: schema distinto de 1`];
      const listKey = name === "tonics" ? "definitions" : "weapons";
      const list = data[listKey];
      if (!Array.isArray(list) || list.length === 0) {
        return [`${name}.${listKey}: lista vacía o ausente`];
      }
      const errors: string[] = [];
      list.forEach((entry: unknown, i) => {
        if (!isRec(entry)) {
          errors.push(`${name}.${listKey}[${i}]: no es un objeto`);
          return;
        }
        if (typeof entry.source !== "number") {
          errors.push(`${name}.${listKey}[${i}]: sin \`source\` numérico`);
        }
        if (typeof entry.name !== "string") {
          errors.push(`${name}.${listKey}[${i}]: sin \`name\``);
        }
        if (name === "tonics") {
          if (!TONIC_KINDS.includes(String(entry.kind))) {
            errors.push(`${name}.${listKey}[${i}]: kind inválido`);
          }
          if (!TONIC_GRADES.includes(String(entry.grade))) {
            errors.push(`${name}.${listKey}[${i}]: grade inválido`);
          }
        }
      });
      return errors;
    }
  }
}

const NAME_OF: Record<string, GladiaCatalogName> = {
  "enemies.json": "enemies",
  "spells.json": "spells",
  "rewards.json": "rewards",
  "tonics.json": "tonics",
  "weapons.json": "weapons",
};

/** Tabla de traducción de los catálogos (sprint 46): `tools/pipeline/i18n/demonis-gladiatrool.es.json`. */
export const GLADIA_TABLE = "demonis-gladiatrool";

/** Nombre normalizado de búsqueda (`nn`): sin tildes y en mayúsculas, como lo trae el servidor. */
const upperFold = (s: string): string =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase();

/**
 * Pasa al español los textos que ve el jugador (sprint 46): nombres y descripciones de enemigos,
 * hechizos, recompensas, tónicos y armas. El resto (códigos, notas de procedencia) no se toca.
 */
export function localizeGladiaCatalog(
  name: GladiaCatalogName,
  data: unknown,
  tr: Translator,
): unknown {
  const named = (entry: unknown, section: string): void => {
    if (!isRec(entry)) return;
    if (typeof entry.n === "string") {
      const before = entry.n;
      entry.n = tr.t(section, before);
      if (typeof entry.nn === "string" && entry.nn === upperFold(before)) {
        entry.nn = upperFold(entry.n as string);
      }
    }
    if (typeof entry.d === "string") entry.d = tr.t(`${section}-d`, entry.d);
  };
  const copy = JSON.parse(JSON.stringify(data)) as unknown;
  if (!isRec(copy)) return copy;
  switch (name) {
    case "enemies":
      for (const e of Object.values(copy)) named(e, "monsters");
      break;
    case "spells":
      for (const e of Object.values(copy)) named(e, "spells");
      break;
    case "rewards":
      for (const e of Object.values(isRec(copy.items) ? copy.items : {}))
        named(e, "items");
      for (const e of Object.values(isRec(copy.rides) ? copy.rides : {}))
        named(e, "rides");
      break;
    case "tonics":
      for (const e of Array.isArray(copy.definitions) ? copy.definitions : []) {
        if (isRec(e) && typeof e.name === "string")
          e.name = tr.t("items", e.name);
      }
      break;
    case "weapons":
      for (const e of Array.isArray(copy.weapons) ? copy.weapons : []) {
        if (isRec(e) && typeof e.name === "string")
          e.name = tr.t("items", e.name);
      }
      break;
  }
  return copy;
}

function defaultGladiaSrc(): string {
  return path.resolve(
    ROOT,
    process.env.DC_GLADIA_SRC ?? "../Demonis/02-game/gladiatrool",
  );
}

export async function stageDemonisGladiatrool(
  paths: PipelinePaths,
  src: string = defaultGladiaSrc(),
): Promise<GladiatroolResult> {
  const errors: string[] = [];
  const outDir = path.join(paths.out, "demonis", "gladiatrool");
  let catalogs = 0;
  const parsed: Array<{ dst: string; data: unknown }> = [];
  for (const { src: file, dst } of GLADIA_CATALOGS) {
    const from = path.join(src, file);
    if (!fs.existsSync(from)) {
      errors.push(`falta ${from}`);
      continue;
    }
    let data: unknown;
    try {
      data = JSON.parse(fs.readFileSync(from, "utf8")) as unknown;
    } catch (e) {
      errors.push(`${file}: JSON inválido (${(e as Error).message})`);
      continue;
    }
    const found = validateGladiaCatalog(
      NAME_OF[dst] as GladiaCatalogName,
      data,
    );
    if (found.length > 0) {
      errors.push(...found.map((m) => `${file}: ${m}`));
      continue;
    }
    parsed.push({ dst, data });
  }
  const langRoot = path.join(paths.out, "lang");
  const tr = makeTranslator(GLADIA_TABLE, langRoot, [
    "monsters",
    "spells",
    "items",
    "rides",
  ]);
  if (errors.length === 0) {
    ensureDir(outDir);
    for (const { dst, data } of parsed) {
      const localized = localizeGladiaCatalog(
        NAME_OF[dst] as GladiaCatalogName,
        data,
        tr,
      );
      fs.writeFileSync(path.join(outDir, dst), stableStringify(localized));
      catalogs++;
    }
  }
  const missing = tr.writeMissing(paths);
  if (missing > 0) {
    errors.push(
      `${missing} textos en francés sin traducción en i18n/${GLADIA_TABLE}.es.json (ver _build/i18n-missing/${GLADIA_TABLE}.json)`,
    );
  }
  console.log(
    `demonis-gladiatrool: ${catalogs} catálogos, ${errors.length} errores`,
  );
  for (const e of errors) console.error(`  error ${e}`);
  return { code: errors.length > 0 ? 1 : 0, catalogs, errors };
}
