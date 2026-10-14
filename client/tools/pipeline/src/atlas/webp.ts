import sharp from "sharp";

/** Parámetros WebP del sprint 07 ("Atlas"): tiles y objetos, fondos y artworks. */
export const WEBP_TILES = {
  quality: 92,
  alphaQuality: 100,
  effort: 6,
} as const;
export const WEBP_BACKGROUND = {
  quality: 90,
  alphaQuality: 100,
  effort: 6,
} as const;
export const WEBP_ARTWORK = WEBP_BACKGROUND;
/**
 * Sprites, jinetes, criaturas, auras y accesorios (sprint 08). `effort 4` en lugar de 6: con
 * `alphaQuality 100` el método 6 de libwebp tarda 600 ms en un atlas de 136x168 px (6 ms con 4) y
 * el tamaño apenas cambia; con 1.500 accesorios y unas 5.000 páginas de sprites decide el tiempo.
 */
export const WEBP_SPRITES = {
  quality: 92,
  alphaQuality: 100,
  effort: 4,
} as const;

export type RawImage = { data: Buffer; width: number; height: number };

/** Codifica una imagen RGBA cruda a WebP con los parámetros dados. */
export function encodeWebpRaw(
  img: RawImage,
  params: { quality: number; alphaQuality: number; effort: number },
): Promise<Buffer> {
  return sharp(img.data, {
    raw: { width: img.width, height: img.height, channels: 4 },
  })
    .webp({ ...params })
    .toBuffer();
}

/** Codifica un PNG (o cualquier formato que sharp lea) a WebP. */
export function encodeWebp(
  input: Buffer,
  params: { quality: number; alphaQuality: number; effort: number },
): Promise<Buffer> {
  return sharp(input)
    .webp({ ...params })
    .toBuffer();
}
