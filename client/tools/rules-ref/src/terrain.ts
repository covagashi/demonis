/**
 * Lectura de `ModernTerrainData.java` (servidor 1.8.102) y codificación compacta para el cliente
 * (sprint 17 T3b). La usa `gen-terrain.ts`; el formato lo decodifica
 * `packages/game-core/src/rules/modernTerrain.ts`.
 *
 * Origen: `../Demonis/02-game/src/area/map/ModernTerrainData.java` (`DATA`: por mapa, 595 celdas
 * de 2 caracteres, `suelo + 2048` y `flags + 256`; `REVISION`: fecha del mapa a la que se aplica) y
 * `ModernTerrainCells.java:17-22` (bit 1 = caminable fuera de pelea, bit 2 = caminable en pelea).
 */
import { readFileSync } from "node:fs";

export const MODERN_CELLS = 595;
const HASH = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_";

export interface ModernTerrainEntry {
  id: number;
  revision: string;
  /** Suelo de cada celda (`terrain.floor`). */
  floors: number[];
  /** Flags de cada celda (bit 1 fuera de pelea, bit 2 en pelea). */
  flags: number[];
}

/** Literal de cadena Java a texto (solo `\uXXXX` y escapes simples). */
function javaString(s: string): string {
  return s.replace(/\\(u+[0-9a-fA-F]{4}|.)/g, (_, e: string) => {
    if (e.startsWith("u")) {
      return String.fromCharCode(Number.parseInt(e.replace(/^u+/, ""), 16));
    }
    const simple: Record<string, string> = {
      n: "\n",
      t: "\t",
      r: "\r",
      '"': '"',
      "'": "'",
      "\\": "\\",
    };
    const v = simple[e];
    if (v === undefined) throw new Error(`escape Java no previsto: \\${e}`);
    return v;
  });
}

export function readModernTerrain(javaPath: string): ModernTerrainEntry[] {
  const src = readFileSync(javaPath, "utf8");
  const data = new Map<number, string>();
  const rev = new Map<number, string>();
  for (const m of src.matchAll(/m\.put\((\d+),"((?:[^"\\]|\\.)*)"\)/g)) {
    data.set(Number(m[1]), javaString(m[2] as string));
  }
  for (const m of src.matchAll(
    /revisions\.put\((\d+),"((?:[^"\\]|\\.)*)"\)/g,
  )) {
    rev.set(Number(m[1]), javaString(m[2] as string));
  }
  if (data.size === 0) throw new Error(`sin datos en ${javaPath}`);
  const out: ModernTerrainEntry[] = [];
  for (const id of [...data.keys()].sort((a, b) => a - b)) {
    const enc = data.get(id) as string;
    const revision = rev.get(id);
    // `admits` exige revisión: un mapa sin ella nunca se aplica, así que no se exporta.
    if (revision === undefined) continue;
    if (enc.length !== MODERN_CELLS * 2) {
      throw new Error(
        `mapa ${id}: ${enc.length} caracteres, se esperaban 1190`,
      );
    }
    const floors: number[] = [];
    const flags: number[] = [];
    for (let i = 0; i < MODERN_CELLS; i++) {
      floors.push(enc.charCodeAt(i * 2) - 2048);
      flags.push(enc.charCodeAt(i * 2 + 1) - 256);
    }
    out.push({ id, revision, floors, flags });
  }
  return out;
}

/** `Arrays.hashCode(int[])` de Java sobre `suelo, flags, suelo, flags, ...`. */
export function terrainHash(e: { floors: number[]; flags: number[] }): number {
  let h = 1;
  for (let i = 0; i < e.floors.length; i++) {
    h = (Math.imul(31, h) + (e.floors[i] as number)) | 0;
    h = (Math.imul(31, h) + (e.flags[i] as number)) | 0;
  }
  return h;
}

/**
 * Una línea por mapa: `id índiceRevisión flags [suelos]`.
 * - `flags`: tramos de `flags` iguales, un carácter `HASH[flags * 16 + largo - 1]` (largo 1..16).
 * - `suelos` (solo si alguno no es 0): tramos de 3 caracteres, `HASH[(v + 1024) >> 6]`,
 *   `HASH[(v + 1024) & 63]` y `HASH[largo - 1]` (largo 1..64, `v` en `[-1024, 3071]`).
 */
export function encodeEntry(e: ModernTerrainEntry, revIndex: number): string {
  let flags = "";
  for (let i = 0; i < MODERN_CELLS; ) {
    const v = e.flags[i] as number;
    if (v < 0 || v > 3) throw new Error(`mapa ${e.id}: flags ${v}`);
    let n = 1;
    while (n < 16 && i + n < MODERN_CELLS && e.flags[i + n] === v) n++;
    flags += HASH[v * 16 + n - 1];
    i += n;
  }
  let floors = "";
  if (e.floors.some((f) => f !== 0)) {
    for (let i = 0; i < MODERN_CELLS; ) {
      const v = e.floors[i] as number;
      const k = v + 1024;
      if (k < 0 || k >= 4096) throw new Error(`mapa ${e.id}: suelo ${v}`);
      let n = 1;
      while (n < 64 && i + n < MODERN_CELLS && e.floors[i + n] === v) n++;
      floors += `${HASH[k >> 6]}${HASH[k & 63]}${HASH[n - 1]}`;
      i += n;
    }
  }
  return `${e.id} ${revIndex} ${flags}${floors === "" ? "" : ` ${floors}`}`;
}
