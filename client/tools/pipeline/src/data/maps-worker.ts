import fs from "node:fs";

import type { Json } from "../avm1/eval";
import { sha1 } from "../util/hash";
import { stableStringify } from "../util/json";
import {
  cleanGlobals,
  errorMessage,
  evalDataSwf,
  type WorkerOutcome,
} from "./common";

export interface MapItem {
  abs: string;
  rel: string;
  /** nombre del SWF sin extensión: <id>_<fecha>[X] */
  stem: string;
  outAbs: string;
}

export interface MapMeta {
  id: number;
  date: string;
  keyed: boolean;
  encrypted: boolean;
  /** aviso no fatal (p. ej. longitud de mapData distinta de la esperada por width x height) */
  warning?: string;
  jsonSha1: string;
  bytes: number;
}

export type MapResult = WorkerOutcome<MapMeta>;

export interface MapRecord {
  id: number;
  date: string;
  keyed: boolean;
  encrypted: boolean;
  width: number;
  height: number;
  backgroundNum: number;
  ambianceId: number;
  musicId: number;
  outdoor: boolean;
  capabilities: number;
  canAggro: boolean | null;
  canUseObject: boolean | null;
  canUseInventory: boolean | null;
  canChangeCharac: boolean | null;
  mapData: string;
}

const STEM = /^(\d+)_(.*)$/;
const HEX = /^[0-9a-fA-F]*$/;
const CELL_ALPHABET = /^[a-zA-Z0-9_-]*$/;

/** Parte `<id>_<fecha>[X]` en id, fecha (opaca, sin la X final) y `keyed`. */
export function parseMapStem(stem: string): {
  id: number;
  date: string;
  keyed: boolean;
} {
  const m = STEM.exec(stem);
  if (!m) throw new Error(`nombre de mapa inesperado: ${stem}`);
  const rest = m[2] as string;
  const keyed = rest.endsWith("X");
  return {
    id: Number(m[1]),
    date: keyed ? rest.slice(0, -1) : rest,
    keyed,
  };
}

/**
 * Nombre del JSON de salida: el del SWF con `.json`, incluida la `X` final. 896 mapas tienen un
 * SWF con `X` y otro sin ella para la misma fecha (contenido idéntico), así que la `X` es
 * necesaria para que las 12.744 salidas sean distintas. Solo se sustituyen `/` y `\`.
 */
export const mapOutName = (stem: string): string => stem.replace(/[/\\]/g, "_");

function num(g: Record<string, Json>, k: string): number {
  const v = g[k];
  if (typeof v !== "number" || !Number.isFinite(v)) {
    throw new Error(`variable ${k} no es numérica (${JSON.stringify(v)})`);
  }
  return v;
}

/**
 * Campo numérico opcional: los mapas nuevos del pack 1.8.102 (ids 20600+, 22000+, 31368+, 32000+)
 * no traen `ambianceId`, `musicId` ni `capabilities`. En el Flash valen `undefined`, que se
 * comporta como 0 (sin ambiente, sin música, ningún bit de capacidad). Un valor no numérico sigue
 * siendo un error.
 */
function numOr0(g: Record<string, Json>, k: string): number {
  return g[k] === undefined ? 0 : num(g, k);
}

function optBool(g: Record<string, Json>, k: string): boolean | null {
  const v = g[k];
  if (v === undefined) return null;
  // Demonis 1.14.8 reexportó unos 3.800 mapas con 0 y 1 en lugar de false y true; el Flash
  // los evalúa igual (AS1: 0 es falso, 1 es verdadero).
  if (v === 0 || v === 1) return v === 1;
  if (typeof v !== "boolean") {
    throw new Error(`variable ${k} no es booleana (${JSON.stringify(v)})`);
  }
  return v;
}

/**
 * Decide si `mapData` está cifrado (hex, 20 caracteres por celda) o en claro (alfabeto de
 * celda, 10 por celda). R §1.1: celdas = w*h + (w-1)*(h-1). Si la longitud no coincide con las
 * celdas de width x height pero sigue siendo múltiplo de 20 (hex) o de 10, el fichero se acepta
 * con un aviso (el mapa 7787 trae 3600 caracteres para 8x12); cualquier otra longitud es error.
 */
export function classifyMapData(
  mapData: string,
  width: number,
  height: number,
): { encrypted: boolean; warning?: string } {
  const cells = width * height + (width - 1) * (height - 1);
  const hex = HEX.test(mapData);
  const clear = CELL_ALPHABET.test(mapData);
  if (hex && mapData.length === 20 * cells) return { encrypted: true };
  if (clear && mapData.length === 10 * cells) return { encrypted: false };
  const warning = `mapData de longitud ${mapData.length} no encaja con ${cells} celdas (${width}x${height})`;
  if (hex && mapData.length > 0 && mapData.length % 20 === 0) {
    return { encrypted: true, warning };
  }
  if (clear && mapData.length > 0 && mapData.length % 10 === 0) {
    return { encrypted: false, warning };
  }
  throw new Error(warning);
}

/** Construye el registro de salida de un mapa a partir de sus variables. */
export function buildMapRecord(
  g: Record<string, Json>,
  stem: string,
): { record: MapRecord; warning?: string } {
  const { id: fileId, date, keyed } = parseMapStem(stem);
  const id = num(g, "id");
  if (id !== fileId) {
    throw new Error(
      `id ${id} de la variable distinto del del nombre (${fileId})`,
    );
  }
  const width = num(g, "width");
  const height = num(g, "height");
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1
  ) {
    throw new Error(`dimensiones inválidas ${width}x${height}`);
  }
  const mapData = g.mapData;
  if (typeof mapData !== "string") {
    throw new Error("mapData ausente o no es texto");
  }
  // Ausente en los mapas nuevos del 1.8.102: `undefined` en el Flash, es decir, interior.
  const bOutdoor = g.bOutdoor === undefined ? false : g.bOutdoor;
  if (typeof bOutdoor !== "boolean") {
    throw new Error(`bOutdoor no es booleana (${JSON.stringify(bOutdoor)})`);
  }
  const { encrypted, warning } = classifyMapData(mapData, width, height);
  const record: MapRecord = {
    id,
    date,
    keyed,
    encrypted,
    width,
    height,
    backgroundNum: num(g, "backgroundNum"),
    ambianceId: numOr0(g, "ambianceId"),
    musicId: numOr0(g, "musicId"),
    outdoor: bOutdoor,
    capabilities: numOr0(g, "capabilities"),
    canAggro: optBool(g, "canAggro"),
    canUseObject: optBool(g, "canUseObject"),
    canUseInventory: optBool(g, "canUseInventory"),
    canChangeCharac: optBool(g, "canChangeCharac"),
    mapData,
  };
  return warning === undefined ? { record } : { record, warning };
}

/** Convierte un SWF de mapa y escribe su JSON. */
export function run(item: MapItem): MapResult {
  try {
    const g = cleanGlobals(evalDataSwf(item.abs), false);
    const { record: rec, warning } = buildMapRecord(g, item.stem);
    const buf = Buffer.from(stableStringify(rec), "utf8");
    fs.writeFileSync(item.outAbs, buf);
    return {
      ok: true,
      id: rec.id,
      date: rec.date,
      keyed: rec.keyed,
      encrypted: rec.encrypted,
      ...(warning === undefined ? {} : { warning }),
      jsonSha1: sha1(buf),
      bytes: buf.length,
    };
  } catch (e) {
    return { ok: false, error: `${item.rel}: ${errorMessage(e)}` };
  }
}
