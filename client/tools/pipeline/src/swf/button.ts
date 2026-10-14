/**
 * Registros de botón (`DefineButton` y `DefineButton2`), solo lo que el pipeline de sprites necesita
 * (sprint 08, README §4.2): el estado *up* de cada registro.
 */
import { readCxForm, readMatrix } from "./records";
import type { CxForm, Matrix6, SwfFile } from "./types";

export interface ButtonRecord {
  /** bit 0 del primer byte: estado *up* */
  up: boolean;
  charId: number;
  depth: number;
  matrix: Matrix6;
  cxform?: CxForm;
  /** el registro lleva lista de filtros */
  filters: boolean;
  blendMode?: number;
}

const u8 = (d: Uint8Array, p: number): number => d[p] ?? 0;
const u16 = (d: Uint8Array, p: number): number =>
  u8(d, p) | (u8(d, p + 1) << 8);

/** Tamaño en bytes de un FILTER (id incluido). */
function filterSize(d: Uint8Array, p: number): number {
  const id = u8(d, p);
  switch (id) {
    case 0:
      return 1 + 23;
    case 1:
      return 1 + 9;
    case 2:
      return 1 + 15;
    case 3:
      return 1 + 27;
    case 4:
    case 7:
      return 1 + 1 + 5 * u8(d, p + 1) + 19;
    case 5:
      return 1 + 2 + 8 + u8(d, p + 1) * u8(d, p + 2) * 4 + 4 + 1;
    case 6:
      return 1 + 80;
    default:
      throw new Error(`filtro desconocido ${id}`);
  }
}

/** Registros de un botón; `[]` si el carácter no es un botón. */
export function readButtonRecords(sw: SwfFile, charId: number): ButtonRecord[] {
  const ch = sw.characters.get(charId);
  if (ch?.kind !== "button") return [];
  const d = sw.body;
  const v2 = ch.tag === 34;
  let p = ch.tagOffset + 2;
  const end = ch.tagOffset + ch.tagLength;
  if (v2) p += 1 + 2; // flags + ActionOffset
  const out: ButtonRecord[] = [];
  while (p < end) {
    const flags = u8(d, p);
    p += 1;
    if (flags === 0) break;
    const id = u16(d, p);
    const depth = u16(d, p + 2);
    p += 4;
    const m = readMatrix(d, p);
    p = m.next;
    const rec: ButtonRecord = {
      up: (flags & 1) !== 0,
      charId: id,
      depth,
      matrix: m.matrix,
      filters: false,
    };
    if (v2) {
      const c = readCxForm(d, p, true);
      rec.cxform = c.cx;
      p = c.next;
      if (flags & 0x10) {
        rec.filters = true;
        const n = u8(d, p);
        p += 1;
        for (let i = 0; i < n; i++) p += filterSize(d, p);
      }
      if (flags & 0x20) {
        rec.blendMode = u8(d, p);
        p += 1;
      }
    }
    out.push(rec);
  }
  return out;
}
