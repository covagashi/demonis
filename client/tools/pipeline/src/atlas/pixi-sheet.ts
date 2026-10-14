import type { PackedPage } from "./pack";

export interface PixiFrame {
  frame: { x: number; y: number; w: number; h: number };
  sourceSize: { w: number; h: number };
  spriteSourceSize: { x: number; y: number; w: number; h: number };
  trimmed: boolean;
  anchor: { x: number; y: number };
}

export interface PixiSheet {
  frames: Record<string, PixiFrame>;
  meta: {
    image: string;
    format: "RGBA8888";
    size: { w: number; h: number };
    scale: string;
  };
}

const round6 = (v: number): number => Math.round(v * 1e6) / 1e6;

/**
 * Spritesheet de PixiJS (`frames`, `meta.image`, `meta.scale`) de una página.
 * `scale` es la escala de raster ("2": una unidad del mundo es un px de Flash).
 */
export function pixiSheet(
  page: PackedPage,
  image: string,
  scale = "2",
): PixiSheet {
  const frames: Record<string, PixiFrame> = {};
  for (const e of page.entries) {
    const t = e.input;
    const src = t.sourceSize ?? { w: t.width, h: t.height };
    const off = t.offset ?? { x: 0, y: 0 };
    frames[t.name] = {
      frame: { x: e.x, y: e.y, w: t.width, h: t.height },
      sourceSize: { w: src.w, h: src.h },
      spriteSourceSize: { x: off.x, y: off.y, w: t.width, h: t.height },
      trimmed: src.w !== t.width || src.h !== t.height,
      anchor: { x: round6(t.anchor.x), y: round6(t.anchor.y) },
    };
  }
  return {
    frames,
    meta: {
      image,
      format: "RGBA8888",
      size: { w: page.width, h: page.height },
      scale,
    },
  };
}
