import { MaxRectsBin, MaxRectsPacker, type Rectangle } from "maxrects-packer";
import sharp, { type OverlayOptions } from "sharp";

/** Parámetros fijos del empaquetado (sprint 07, T3). */
export const ATLAS_MAX = 4096;
export const ATLAS_SEPARATION = 2;
export const ATLAS_EXTRUDE = 1;

export interface AtlasInput {
  /** nombre de la textura (único dentro del atlas) */
  name: string;
  /** PNG de la textura ya recortada (o `load`, para no tenerlas todas en memoria a la vez) */
  png?: Buffer;
  load?: () => Promise<Buffer>;
  /** huella del contenido para la caché de páginas (por defecto el sha1 del PNG) */
  fp?: string;
  width: number;
  height: number;
  /** punto de anclaje en fracción de `sourceSize` (origin / sizePx) */
  anchor: { x: number; y: number };
  /** tamaño original antes de recortar, en píxeles de textura (por defecto `width x height`) */
  sourceSize?: { w: number; h: number };
  /** posición del recorte dentro de `sourceSize` (por defecto 0,0) */
  offset?: { x: number; y: number };
}

export interface PackedEntry {
  input: AtlasInput;
  /** esquina de la textura SIN la extrusión, en la página */
  x: number;
  y: number;
}

export interface PackedPage {
  width: number;
  height: number;
  entries: PackedEntry[];
}

/** Orden natural por nombre (`g3_f2` antes que `g3_f10`), total y sin depender del orden de entrada. */
export function compareNames(a: string, b: string): number {
  const ta = a.match(/\d+|\D+/g) ?? [];
  const tb = b.match(/\d+|\D+/g) ?? [];
  for (let i = 0; i < Math.min(ta.length, tb.length); i++) {
    const x = ta[i] as string;
    const y = tb[i] as string;
    if (x === y) continue;
    const nx = /^\d/.test(x);
    const ny = /^\d/.test(y);
    if (nx && ny) {
      const d = Number(x) - Number(y);
      if (d !== 0) return d;
      return x < y ? -1 : 1;
    }
    return x < y ? -1 : 1;
  }
  return ta.length - tb.length;
}

const roundUp4 = (n: number): number => Math.ceil(n / 4) * 4;

/**
 * Opciones del empaquetado. Sin ellas, el de siempre (sprites, hechizos, objetos de inventario):
 * páginas de 4.096 y todas abiertas, de modo que una textura pequeña rellena el primer hueco libre
 * de cualquier página anterior.
 */
export interface PackOptions {
  /** Lado máximo de una página normal (por defecto `ATLAS_MAX`). */
  pageMax?: number;
  /**
   * Páginas abiertas a la vez (por defecto todas). Con 1, una página se cierra al abrir la
   * siguiente: los frames de un símbolo (contiguos por nombre) quedan en páginas consecutivas en
   * lugar de repartirse por los huecos de todas las anteriores. Es lo que usan los tiles (revisión
   * final del sprint 12): el renderer carga páginas enteras, así que la localidad decide la
   * memoria de vídeo de un mapa.
   */
  openPages?: number;
}

const BIN_OPTIONS = {
  smart: true,
  pot: false,
  square: false,
  allowRotation: false,
  border: 0,
} as const;

/**
 * MaxRects en páginas de como mucho 4.096x4.096 (o `pageMax`), separación de 2 px, borde extruido
 * de 1 px y sin rotación. Las texturas se insertan ordenadas por nombre: el resultado no depende
 * del orden de entrada. Con `pageMax`, una textura que no cabe en una página normal va sola en
 * una página a su medida (como mucho 4.096).
 */
export function packTextures(
  inputs: AtlasInput[],
  options: PackOptions = {},
): PackedPage[] {
  const sorted = [...inputs].sort((a, b) => compareNames(a.name, b.name));
  for (let i = 1; i < sorted.length; i++) {
    if ((sorted[i] as AtlasInput).name === (sorted[i - 1] as AtlasInput).name) {
      throw new Error(`textura duplicada: ${(sorted[i] as AtlasInput).name}`);
    }
  }
  // maxrects-packer deja que un rectángulo llegue hasta `ancho + separación`: se resta para que
  // el borde extruido nunca pase del lado de la página
  const pageMax = Math.min(options.pageMax ?? ATLAS_MAX, ATLAS_MAX);
  const limit = pageMax - ATLAS_SEPARATION;
  const hardLimit = ATLAS_MAX - ATLAS_SEPARATION;
  const e2 = ATLAS_EXTRUDE * 2;
  for (const t of sorted) {
    if (t.width + e2 > ATLAS_MAX || t.height + e2 > ATLAS_MAX) {
      throw new Error(
        `la textura ${t.name} (${t.width}x${t.height}) no cabe en una página`,
      );
    }
  }

  let bins: { rects: Rectangle[] }[];
  if (options.openPages === undefined && options.pageMax === undefined) {
    const packer = new MaxRectsPacker(
      limit,
      limit,
      ATLAS_SEPARATION,
      BIN_OPTIONS,
    );
    for (const t of sorted) packer.add(t.width + e2, t.height + e2, t);
    bins = packer.bins;
  } else {
    const open = Math.max(1, options.openPages ?? Number.POSITIVE_INFINITY);
    const all: MaxRectsBin[] = [];
    let current: MaxRectsBin[] = [];
    for (const t of sorted) {
      const w = t.width + e2;
      const h = t.height + e2;
      if (w > limit || h > limit) {
        // Sola en su página (cerrada desde el principio): no rompe la localidad de las demás.
        const own = new MaxRectsBin(
          hardLimit,
          hardLimit,
          ATLAS_SEPARATION,
          BIN_OPTIONS,
        );
        own.add(w, h, t);
        all.push(own);
        continue;
      }
      if (current.some((bin) => bin.add(w, h, t) !== undefined)) continue;
      const bin = new MaxRectsBin(limit, limit, ATLAS_SEPARATION, BIN_OPTIONS);
      bin.add(w, h, t);
      all.push(bin);
      current.push(bin);
      if (current.length > open) current = current.slice(current.length - open);
    }
    bins = all;
  }
  return bins.map((bin) => {
    let w = 0;
    let h = 0;
    const entries: PackedEntry[] = bin.rects.map((r) => {
      w = Math.max(w, r.x + r.width);
      h = Math.max(h, r.y + r.height);
      return {
        input: r.data as AtlasInput,
        x: r.x + ATLAS_EXTRUDE,
        y: r.y + ATLAS_EXTRUDE,
      };
    });
    entries.sort((a, b) => compareNames(a.input.name, b.input.name));
    return {
      width: Math.min(ATLAS_MAX, roundUp4(w)),
      height: Math.min(ATLAS_MAX, roundUp4(h)),
      entries,
    };
  });
}

async function pngOf(t: AtlasInput): Promise<Buffer> {
  if (t.png) return t.png;
  if (t.load) return t.load();
  throw new Error(`la textura ${t.name} no tiene PNG`);
}

/** Copia los píxeles del borde un píxel hacia fuera (evita sangrado al filtrar). */
export async function extrudePng(png: Buffer): Promise<Buffer> {
  return sharp(png)
    .extend({
      top: ATLAS_EXTRUDE,
      bottom: ATLAS_EXTRUDE,
      left: ATLAS_EXTRUDE,
      right: ATLAS_EXTRUDE,
      extendWith: "copy",
    })
    .png()
    .toBuffer();
}

/** Dibuja una página: cada textura con su borde extruido, sobre fondo transparente. */
export async function renderPage(
  page: PackedPage,
): Promise<{ rgba: Buffer; width: number; height: number }> {
  const overlays: OverlayOptions[] = [];
  for (const e of page.entries) {
    overlays.push({
      input: await extrudePng(await pngOf(e.input)),
      left: e.x - ATLAS_EXTRUDE,
      top: e.y - ATLAS_EXTRUDE,
    });
  }
  const rgba = await sharp({
    create: {
      width: page.width,
      height: page.height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(overlays)
    .raw()
    .toBuffer();
  return { rgba, width: page.width, height: page.height };
}
