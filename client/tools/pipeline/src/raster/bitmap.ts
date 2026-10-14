import { inflateSync } from "node:zlib";
import sharp from "sharp";
import { iterTags } from "../swf/tags";
import type { BitmapInfo, SwfFile } from "../swf/types";
import { areaScale, mul, parseTransform } from "../vector/matrix";
import { indexIds, walkRendered } from "../vector/svg-walk";
import { getAttr, parseXml } from "../vector/xml";

/** Imagen RGBA de 8 bits, alfa SIN premultiplicar. */
export interface RgbaImage {
  rgba: Buffer;
  width: number;
  height: number;
}

/** Deshace el premultiplicado del alfa (Flash guarda ARGB premultiplicado). */
function unpremultiply(
  r: number,
  g: number,
  b: number,
  a: number,
): [number, number, number] {
  if (a === 255) return [r, g, b];
  if (a === 0) return [0, 0, 0];
  const k = 255 / a;
  return [
    Math.min(255, Math.round(r * k)),
    Math.min(255, Math.round(g * k)),
    Math.min(255, Math.round(b * k)),
  ];
}

/**
 * `DefineBitsLossless` (tag 20) y `DefineBitsLossless2` (tag 36).
 * Formato 3 = paleta (RGB en el tag 20, RGBA premultiplicado en el 36; las filas del mapa
 * de índices se rellenan hasta múltiplo de 4 bytes), 4 = RGB 15 bits (solo tag 20),
 * 5 = 32 bits (`pad R G B` en el tag 20, `A R G B` premultiplicado en el 36).
 */
export function decodeLossless(body: Uint8Array, info: BitmapInfo): RgbaImage {
  const p = info.tagOffset;
  const hasAlpha = info.tag === 36;
  const format = body[p + 2] as number;
  const width = (body[p + 3] as number) | ((body[p + 4] as number) << 8);
  const height = (body[p + 5] as number) | ((body[p + 6] as number) << 8);
  let q = p + 7;
  let tableSize = 0;
  if (format === 3) {
    tableSize = (body[q] as number) + 1;
    q += 1;
  }
  const raw = inflateSync(body.subarray(q, p + info.tagLength));
  const out = Buffer.alloc(width * height * 4);
  if (format === 3) {
    const entry = hasAlpha ? 4 : 3;
    const rowBytes = Math.ceil(width / 4) * 4;
    const idxStart = tableSize * entry;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (raw[idxStart + y * rowBytes + x] as number) ?? 0;
        const t = i < tableSize ? i * entry : 0;
        const r = raw[t] as number;
        const g = raw[t + 1] as number;
        const b = raw[t + 2] as number;
        const a = hasAlpha ? (raw[t + 3] as number) : 255;
        const [ur, ug, ub] = hasAlpha ? unpremultiply(r, g, b, a) : [r, g, b];
        const o = (y * width + x) * 4;
        out[o] = ur;
        out[o + 1] = ug;
        out[o + 2] = ub;
        out[o + 3] = a;
      }
    }
  } else if (format === 5) {
    for (let i = 0; i < width * height; i++) {
      const s = i * 4;
      const o = i * 4;
      if (hasAlpha) {
        const a = raw[s] as number;
        const [r, g, b] = unpremultiply(
          raw[s + 1] as number,
          raw[s + 2] as number,
          raw[s + 3] as number,
          a,
        );
        out[o] = r;
        out[o + 1] = g;
        out[o + 2] = b;
        out[o + 3] = a;
      } else {
        out[o] = raw[s + 1] as number;
        out[o + 1] = raw[s + 2] as number;
        out[o + 2] = raw[s + 3] as number;
        out[o + 3] = 255;
      }
    }
  } else if (format === 4 && !hasAlpha) {
    const rowBytes = Math.ceil((width * 2) / 4) * 4;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const s = y * rowBytes + x * 2;
        const v = ((raw[s] as number) << 8) | (raw[s + 1] as number);
        const o = (y * width + x) * 4;
        out[o] = Math.round((((v >> 10) & 31) * 255) / 31);
        out[o + 1] = Math.round((((v >> 5) & 31) * 255) / 31);
        out[o + 2] = Math.round(((v & 31) * 255) / 31);
        out[o + 3] = 255;
      }
    }
  } else {
    throw new Error(
      `DefineBitsLossless: formato ${format} no soportado (tag ${info.tag})`,
    );
  }
  return { rgba: out, width, height };
}

/**
 * Normaliza el JPEG de un tag de bitmap: Flash admite `FF D9 FF D8` delante del JPEG o entre
 * las tablas y la imagen (flujo de tablas + flujo de imagen). Se elimina esa pareja
 * EOI+SOI para que sea un único flujo, siempre que lo anterior no contenga ya la imagen.
 */
export function normalizeJpeg(jpeg: Buffer): Buffer {
  const i = jpeg.indexOf(Buffer.from([0xff, 0xd9, 0xff, 0xd8]));
  if (i < 0) return jpeg;
  if (i === 0) return jpeg.subarray(4);
  // un SOF (FF C0-C3) antes de la pareja indica que ya hay imagen completa delante
  for (let k = 0; k + 1 < i; k++) {
    if (
      jpeg[k] === 0xff &&
      (jpeg[k + 1] as number) >= 0xc0 &&
      (jpeg[k + 1] as number) <= 0xc3
    )
      return jpeg;
  }
  return Buffer.concat([jpeg.subarray(0, i), jpeg.subarray(i + 4)]);
}

async function decodeJpegRgb(jpeg: Buffer): Promise<RgbaImage> {
  const { data, info } = await sharp(normalizeJpeg(jpeg), { failOn: "none" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { rgba: data, width: info.width, height: info.height };
}

/**
 * `DefineBitsJPEG2` (21), `DefineBitsJPEG3` (35: JPEG + canal alfa zlib) y
 * `DefineBitsJPEG4` (90: igual con un parámetro de deblocking antes del JPEG).
 */
export async function decodeJpegTag(
  body: Uint8Array,
  info: BitmapInfo,
): Promise<RgbaImage> {
  const p = info.tagOffset + 2;
  const end = info.tagOffset + info.tagLength;
  if (info.tag === 21) {
    return decodeJpegRgb(Buffer.from(body.subarray(p, end)));
  }
  const alphaOffset = Buffer.from(body.subarray(p, p + 4)).readUInt32LE(0);
  const jpegStart = p + 4 + (info.tag === 90 ? 2 : 0);
  const jpeg = Buffer.from(body.subarray(jpegStart, jpegStart + alphaOffset));
  const img = await decodeJpegRgb(jpeg);
  const alphaStart = jpegStart + alphaOffset;
  if (alphaStart < end) {
    const alpha = inflateSync(body.subarray(alphaStart, end));
    if (alpha.length >= img.width * img.height) {
      for (let i = 0; i < img.width * img.height; i++)
        img.rgba[i * 4 + 3] = alpha[i] as number;
    }
  }
  return img;
}

const tablesCache = new WeakMap<SwfFile, Buffer | null>();

/** Cuerpo del tag JPEGTables (8) de la línea de tiempo raíz, si lo hay. */
function jpegTables(sw: SwfFile): Buffer | null {
  const hit = tablesCache.get(sw);
  if (hit !== undefined) return hit;
  let found: Buffer | null = null;
  for (const t of iterTags(sw.body, sw.firstTagOffset, sw.body.length)) {
    if (t.code === 8) {
      found = Buffer.from(sw.body.subarray(t.offset, t.offset + t.length));
      break;
    }
  }
  tablesCache.set(sw, found);
  return found;
}

/** Decodifica el bitmap `id` de un SWF a RGBA (tags 20, 36, 21, 35 y 90). */
export async function decodeBitmap(
  sw: SwfFile,
  id: number,
): Promise<RgbaImage> {
  const ch = sw.characters.get(id);
  if (ch?.kind !== "bitmap")
    throw new Error(`el carácter ${id} no es un bitmap`);
  if (ch.tag === 20 || ch.tag === 36) return decodeLossless(sw.body, ch);
  if (ch.tag === 21 || ch.tag === 35 || ch.tag === 90)
    return decodeJpegTag(sw.body, ch);
  if (ch.tag === 6) {
    // DefineBits: JPEG sin tablas; las tablas están en el tag JPEGTables
    const tables = jpegTables(sw);
    const data = Buffer.from(
      sw.body.subarray(ch.tagOffset + 2, ch.tagOffset + ch.tagLength),
    );
    return decodeJpegRgb(tables ? Buffer.concat([tables, data]) : data);
  }
  throw new Error(`bitmap ${id}: tag ${ch.tag} no soportado`);
}

export interface BitmapOnlyInfo {
  /** píxeles de bitmap por píxel de Flash, redondeado a 2 decimales */
  density: number;
}

/**
 * Detecta si un SVG de arakne es una forma rellena SOLO con bitmap (estilos de relleno
 * 0x40 a 0x43, que arakne emite como `<pattern>` con una `<image>`): todo lo que se dibuja
 * son trazados con `fill="url(#pattern-...)"`, sin trazos ni otros rellenos, y todos los
 * patrones tienen la misma densidad. La densidad es `1 / (escala del relleno)`: los píxeles
 * de Flash que ocupa cada píxel del bitmap tras aplicar `patternTransform` y las matrices
 * de los ancestros. Devuelve `null` si la forma no cumple.
 */
export function detectBitmapOnly(svg: string): BitmapOnlyInfo | null {
  if (!svg.includes("<pattern")) return null;
  const doc = parseXml(svg);
  const ids = indexIds(doc.root);
  const densities: number[] = [];
  let ok = true;
  let drawn = 0;
  walkRendered(doc.root, (el, m) => {
    if (!ok) return;
    if (el.tag === "svg" || el.tag === "g" || el.tag === "use") return;
    const stroke = getAttr(el, "stroke");
    if (stroke !== undefined && stroke !== "none") {
      ok = false;
      return;
    }
    const fill = getAttr(el, "fill");
    const ref = fill?.match(/^url\(#([^)]+)\)$/);
    const pattern = ref ? ids.get(ref[1] as string) : undefined;
    if (pattern?.tag !== "pattern") {
      ok = false;
      return;
    }
    const vb = (getAttr(pattern, "viewBox") ?? "").split(/[\s,]+/).map(Number);
    const pw = Number(getAttr(pattern, "width"));
    const vbW = vb[2];
    if (!vbW || !Number.isFinite(pw) || pw <= 0) {
      ok = false;
      return;
    }
    const pt = parseTransform(getAttr(pattern, "patternTransform"));
    // un píxel de bitmap = pw / vbW unidades del patrón; el patrón vive en el espacio del trazado
    const flashPxPerBitmapPx = (pw / vbW) * areaScale(mul(m, pt));
    densities.push(1 / flashPxPerBitmapPx);
    drawn++;
  });
  if (!ok || drawn === 0) return null;
  const first = densities[0] as number;
  if (densities.some((d) => Math.abs(d - first) > 0.01 * first)) return null;
  return { density: Math.round(first * 100) / 100 };
}
