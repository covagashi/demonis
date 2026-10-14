/** Lectura de atlas publicados (formato spritesheet de PixiJS) para la etapa `verify`. */
import fs from "node:fs";
import path from "node:path";

import type { PixiSheet } from "../atlas/pixi-sheet";
import { type Raw, toRaw } from "./imaging";

export interface AtlasFrame {
  name: string;
  /** hoja JSON, relativa a `OUT` */
  sheet: string;
  /** imagen de la página, relativa a `OUT` */
  image: string;
  frame: { x: number; y: number; w: number; h: number };
  source: { w: number; h: number };
  offset: { x: number; y: number };
  anchor: { x: number; y: number };
  /** `meta.scale` de la hoja */
  scale: string;
}

/** Posición del (0,0) del símbolo dentro de la textura recortada, en px de la textura. */
export function originOf(f: AtlasFrame): [number, number] {
  return [
    f.anchor.x * f.source.w - f.offset.x,
    f.anchor.y * f.source.h - f.offset.y,
  ];
}

export function readSheet(out: string, sheetRel: string): AtlasFrame[] {
  const sheet = JSON.parse(
    fs.readFileSync(path.join(out, ...sheetRel.split("/")), "utf8"),
  ) as PixiSheet;
  const dir = path.posix.dirname(sheetRel);
  const image = dir === "." ? sheet.meta.image : `${dir}/${sheet.meta.image}`;
  return Object.entries(sheet.frames).map(([name, fr]) => ({
    name,
    sheet: sheetRel,
    image,
    frame: fr.frame,
    source: fr.sourceSize,
    offset: { x: fr.spriteSourceSize.x, y: fr.spriteSourceSize.y },
    anchor: fr.anchor,
    scale: String(sheet.meta.scale),
  }));
}

/** Páginas decodificadas con una caché de una sola entrada (las de 4.096 px pesan 64 MB). */
export class PageCache {
  private key: string | undefined;
  private page: Raw | undefined;

  constructor(private readonly out: string) {}

  async raw(imageRel: string): Promise<Raw> {
    if (this.key !== imageRel || !this.page) {
      this.page = undefined;
      this.page = await toRaw(path.join(this.out, ...imageRel.split("/")));
      this.key = imageRel;
    }
    return this.page;
  }
}

/** Recorta un rectángulo de una imagen cruda. */
export function cropRaw(
  src: Raw,
  r: { x: number; y: number; w: number; h: number },
): Raw {
  if (
    r.x < 0 ||
    r.y < 0 ||
    r.x + r.w > src.width ||
    r.y + r.h > src.height ||
    r.w <= 0 ||
    r.h <= 0
  ) {
    throw new Error(
      `recorte ${JSON.stringify(r)} fuera de la página ${src.width}x${src.height}`,
    );
  }
  const out = Buffer.alloc(r.w * r.h * 4);
  for (let y = 0; y < r.h; y++) {
    const from = ((r.y + y) * src.width + r.x) * 4;
    src.data.copy(out, y * r.w * 4, from, from + r.w * 4);
  }
  return { data: out, width: r.w, height: r.h };
}
