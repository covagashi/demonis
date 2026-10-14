/**
 * Sprites sin `ShowFrame` (sprint 10, T5). Algunos artworks (86, casi todos `big/2516` a `2706`)
 * guardan el dibujo en un `DefineSprite` con `FrameCount = 0` y sus `PlaceObject2` seguidos de
 * `End`, sin ningún `ShowFrame`. Flash (y FFDec, y Ruffle) muestran ese contenido como el primer
 * frame; arakne/swf 0.5.3 devuelve una línea de tiempo vacía (`TimelineProcessor::process`,
 * "ShowFrame tag is missing") y el artwork salía transparente.
 *
 * `addMissingShowFrames` reescribe el SWF (sin comprimir) añadiendo un `ShowFrame` antes del `End`
 * de esos sprites y poniendo su `FrameCount` a 1. El resto de etiquetas se copian tal cual.
 */
import { parseHeader } from "../swf/header";
import { readCxForm, readMatrix } from "../swf/records";
import { iterTags } from "../swf/tags";
import type { SwfFile } from "../swf/types";

const PLACE_TAGS = new Set([4, 26, 70]);

function longTag(code: number, body: Buffer): Buffer {
  const h = Buffer.alloc(6);
  h.writeUInt16LE((code << 6) | 0x3f);
  h.writeUInt32LE(body.length, 2);
  return Buffer.concat([h, body]);
}

/**
 * Devuelve el SWF corregido (FWS) y los ids de los sprites tocados, o `null` si ningún sprite con
 * colocaciones carece de `ShowFrame`.
 */
export function addMissingShowFrames(
  raw: Buffer,
): { swf: Buffer; sprites: number[] } | null {
  const h = parseHeader(raw);
  const d = h.body;
  const parts: Buffer[] = [d.subarray(0, h.firstTagOffset)];
  const fixed: number[] = [];
  let pos = h.firstTagOffset;
  for (const t of iterTags(d, h.firstTagOffset, d.length)) {
    const tagStart = pos;
    const tagEnd = t.offset + t.length;
    pos = tagEnd;
    if (t.code !== 39) {
      parts.push(d.subarray(tagStart, tagEnd));
      continue;
    }
    let shows = 0;
    let places = 0;
    let endAt = -1;
    for (const s of iterTags(d, t.offset + 4, tagEnd)) {
      if (s.code === 1) shows++;
      else if (PLACE_TAGS.has(s.code)) places++;
      else if (s.code === 0) endAt = s.offset - 2;
    }
    if (shows > 0 || places === 0) {
      parts.push(d.subarray(tagStart, tagEnd));
      continue;
    }
    const id = d.readUInt16LE(t.offset);
    const head = Buffer.alloc(4);
    head.writeUInt16LE(id, 0);
    head.writeUInt16LE(1, 2);
    const inner = d.subarray(t.offset + 4, endAt < 0 ? tagEnd : endAt);
    // ShowFrame (código 1, longitud 0) + End
    const body = Buffer.concat([head, inner, Buffer.from([0x40, 0x00, 0, 0])]);
    parts.push(longTag(39, body));
    fixed.push(id);
  }
  if (fixed.length === 0) return null;
  const out = Buffer.concat(parts);
  out.write("FWS", 0, "latin1");
  out.writeUInt32LE(out.length, 4);
  return { swf: out, sprites: fixed };
}

/** Tamaño en bytes de un FILTER (id incluido); el mismo cálculo que `swf/button.ts`. */
function filterSize(d: Buffer, p: number): number {
  const id = d[p] ?? 0;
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
      return 1 + 1 + 5 * (d[p + 1] ?? 0) + 19;
    case 5:
      return 1 + 2 + 8 + (d[p + 1] ?? 0) * (d[p + 2] ?? 0) * 4 + 4 + 1;
    case 6:
      return 1 + 80;
    default:
      throw new Error(`filtro desconocido ${id}`);
  }
}

/** Colocaciones (PlaceObject2/3) del estado *up* de un DefineButton (7) o DefineButton2 (34). */
function upStatePlacements(
  d: Buffer,
  code: number,
  body: number,
  end: number,
): Buffer[] {
  const v2 = code === 34;
  let p = body + 2 + (v2 ? 3 : 0);
  const out: Buffer[] = [];
  while (p < end) {
    const flags = d[p] ?? 0;
    if (flags === 0) break;
    const charId = d.readUInt16LE(p + 1);
    const depth = d.readUInt16LE(p + 3);
    const from = p + 5;
    p = readMatrix(d, from).next;
    if (v2) {
      p = readCxForm(d, p, true).next;
      if (flags & 0x10) {
        const n = d[p] ?? 0;
        p += 1;
        for (let k = 0; k < n; k++) p += filterSize(d, p);
      }
      if (flags & 0x20) p += 1;
    }
    if (!(flags & 0x01)) continue;
    // matriz, color, filtros y mezcla van en el mismo orden en PlaceObject3 que en el registro
    const rest = d.subarray(from, p);
    const ids = Buffer.alloc(4);
    ids.writeUInt16LE(depth, 0);
    ids.writeUInt16LE(charId, 2);
    const has = 0x02 | 0x04 | (v2 ? 0x08 : 0);
    if (v2 && flags & 0x30) {
      const f2 = (flags & 0x10 ? 0x01 : 0) | (flags & 0x20 ? 0x02 : 0);
      out.push(longTag(70, Buffer.concat([Buffer.from([has, f2]), ids, rest])));
    } else {
      out.push(longTag(26, Buffer.concat([Buffer.from([has]), ids, rest])));
    }
  }
  return out;
}

/**
 * Botones dentro de símbolos de mapa (sprint 10, T5). arakne/swf 0.5.3 no dibuja los
 * `DefineButton`/`DefineButton2` (su extractor no los conoce) y en 23 objetos de `o2`, `o5`, `o6` y
 * `o12` partes enteras salían vacías (los tejados de las casas `o2654` a `o2663`). Flash muestra el
 * estado *up* de un botón; aquí cada botón se reescribe como un `DefineSprite` de un frame con las
 * colocaciones de ese estado (lo mismo que hace el exportador de programas del sprint 09).
 */
export function buttonsToSprites(
  raw: Buffer,
): { swf: Buffer; buttons: number[] } | null {
  const h = parseHeader(raw);
  const d = h.body;
  const parts: Buffer[] = [d.subarray(0, h.firstTagOffset)];
  const buttons: number[] = [];
  let pos = h.firstTagOffset;
  for (const t of iterTags(d, h.firstTagOffset, d.length)) {
    const tagStart = pos;
    const tagEnd = t.offset + t.length;
    pos = tagEnd;
    if (t.code !== 7 && t.code !== 34) {
      parts.push(d.subarray(tagStart, tagEnd));
      continue;
    }
    const id = d.readUInt16LE(t.offset);
    const head = Buffer.alloc(4);
    head.writeUInt16LE(id, 0);
    head.writeUInt16LE(1, 2);
    const body = Buffer.concat([
      head,
      ...upStatePlacements(d, t.code, t.offset, tagEnd),
      Buffer.from([0x40, 0x00, 0, 0]),
    ]);
    parts.push(longTag(39, body));
    buttons.push(id);
  }
  if (buttons.length === 0) return null;
  const out = Buffer.concat(parts);
  out.write("FWS", 0, "latin1");
  out.writeUInt32LE(out.length, 4);
  return { swf: out, buttons };
}

/** Nombres exportados desde los que se llega a un botón (en cualquier frame). */
export function symbolsWithButtons(sw: SwfFile): Set<string> {
  const memo = new Map<number, boolean>();
  const reaches = (cid: number, depth: number): boolean => {
    const known = memo.get(cid);
    if (known !== undefined) return known;
    memo.set(cid, false);
    const ch = sw.characters.get(cid);
    let r = ch?.kind === "button";
    if (ch?.kind === "sprite" && depth < 16) {
      r = ch.sprite.frames.some((fr) =>
        [...fr.values()].some(
          (p) =>
            p.characterId !== undefined && reaches(p.characterId, depth + 1),
        ),
      );
    }
    memo.set(cid, r);
    return r;
  };
  const out = new Set<string>();
  for (const [name, cid] of sw.exports) if (reaches(cid, 0)) out.add(name);
  return out;
}
