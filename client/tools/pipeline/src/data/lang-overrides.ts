import fs from "node:fs";
import path from "node:path";

import { PIPELINE_DIR } from "../config";

/** Traducciones al español de las claves que `fillMissing` copió del francés (versionadas). */
export const OVERRIDES_FILE = path.join(PIPELINE_DIR, "lang-es-overrides.json");

/** `{ familia: { rutaDeClave: texto } }` (ruta con `/` entre los niveles del JSON del lang). */
export type Overrides = Record<string, Record<string, string>>;

type Json = unknown;
type JsonObject = { [k: string]: Json };
const isObject = (v: Json): v is JsonObject =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export function readJsonFile<T>(file: string, fallback: T): T {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, "utf8")) as T;
}

export const loadOverrides = (file: string = OVERRIDES_FILE): Overrides =>
  readJsonFile<Overrides>(file, {});

/** Lee el valor de una ruta `a/b/0/c` (o `undefined`). */
export function getAtPath(root: Json, key: string): Json {
  let cur: Json = root;
  for (const seg of key.split("/")) {
    if (Array.isArray(cur)) cur = cur[Number(seg)];
    else if (isObject(cur)) cur = cur[seg];
    else return undefined;
  }
  return cur;
}

function setAtPath(root: Json, key: string, value: string): boolean {
  const segs = key.split("/");
  let cur: Json = root;
  for (const seg of segs.slice(0, -1)) {
    if (Array.isArray(cur)) cur = cur[Number(seg)];
    else if (isObject(cur)) cur = cur[seg];
    else return false;
  }
  const last = segs[segs.length - 1] as string;
  if (Array.isArray(cur)) {
    cur[Number(last)] = value;
    return true;
  }
  if (isObject(cur)) {
    cur[last] = value;
    return true;
  }
  return false;
}

/**
 * Aplica las traducciones de una familia sobre el JSON del español ya completado con el francés.
 * Solo toca las rutas cuyo valor actual es el texto francés copiado (`frRoot` en esa ruta): lo que
 * el lang español trae de origen no se pisa. Devuelve cuántas cadenas cambió.
 */
export function applyOverrides(
  target: Json,
  frRoot: Json,
  overrides: Record<string, string> | undefined,
): number {
  if (overrides === undefined) return 0;
  let n = 0;
  for (const [key, es] of Object.entries(overrides)) {
    const cur = getAtPath(target, key);
    if (typeof cur !== "string" || cur !== getAtPath(frRoot, key)) continue;
    if (cur === es) continue;
    if (setAtPath(target, key, es)) n++;
  }
  return n;
}
