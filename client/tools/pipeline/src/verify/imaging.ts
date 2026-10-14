/** Utilidades de imagen de la etapa `verify` (sprint 10): RGBA crudo, lienzos comunes y diferencias. */
import pixelmatch from "pixelmatch";
import sharp, { type OverlayOptions } from "sharp";

export interface Raw {
  data: Buffer;
  width: number;
  height: number;
}

/** Decodifica una imagen (PNG, WebP...) a RGBA crudo. */
export async function toRaw(img: Buffer | string): Promise<Raw> {
  const { data, info } = await sharp(img)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

export async function rawToPng(r: Raw): Promise<Buffer> {
  return sharp(r.data, {
    raw: { width: r.width, height: r.height, channels: 4 },
  })
    .png()
    .toBuffer();
}

/** Coloca `src` en un lienzo transparente de `width` x `height` en (`left`, `top`) (puede recortar). */
export async function placeOnCanvas(
  src: Buffer,
  width: number,
  height: number,
  left: number,
  top: number,
): Promise<Raw> {
  const { data } = await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: src, left, top }])
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width, height };
}

/** Recorta o rellena (con transparente, arriba a la izquierda) a un tamaño exacto. */
export async function fitTo(
  png: Buffer,
  width: number,
  height: number,
): Promise<Raw> {
  const meta = await sharp(png).metadata();
  const w = meta.width ?? 0;
  const h = meta.height ?? 0;
  if (w === width && h === height) return toRaw(png);
  const base = await sharp(png)
    .ensureAlpha()
    .extract({
      left: 0,
      top: 0,
      width: Math.min(w, width),
      height: Math.min(h, height),
    })
    .png()
    .toBuffer();
  return placeOnCanvas(base, width, height, 0, 0);
}

/** Caja de los píxeles con alfa > `th`; `null` si no hay ninguno. */
export function alphaBox(
  r: Raw,
  th = 8,
): { x0: number; y0: number; x1: number; y1: number } | null {
  let x0 = r.width;
  let y0 = r.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < r.height; y++) {
    const row = y * r.width * 4;
    for (let x = 0; x < r.width; x++) {
      if ((r.data[row + x * 4 + 3] as number) > th) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x0, y0, x1, y1 };
}

/** Imagen de diferencias de pixelmatch (rojo = distinto) del mismo tamaño que las entradas. */
export function diffImage(a: Raw, b: Raw): Raw {
  const out = Buffer.alloc(a.width * a.height * 4);
  pixelmatch(a.data, b.data, out, a.width, a.height, {
    threshold: 0.2,
    includeAA: false,
  });
  return { data: out, width: a.width, height: a.height };
}

/** Tira horizontal con varias imágenes (mismo alto tras rellenar), separadas por 4 px. */
export async function strip(images: Raw[]): Promise<Buffer> {
  const gap = 4;
  const h = Math.max(...images.map((i) => i.height));
  const w = images.reduce((n, i) => n + i.width, 0) + gap * (images.length - 1);
  const layers: OverlayOptions[] = [];
  let x = 0;
  for (const i of images) {
    layers.push({
      input: await rawToPng(i),
      left: x,
      top: 0,
    });
    x += i.width + gap;
  }
  return sharp({
    create: {
      width: w,
      height: h,
      channels: 4,
      background: { r: 188, g: 188, b: 188, alpha: 1 },
    },
  })
    .composite(layers)
    .png()
    .toBuffer();
}
