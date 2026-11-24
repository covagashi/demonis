/**
 * Piezas del continente del mapa del mundo (sprint 63, T7). El Flash pinta cada mapa con su imagen
 * pequeña de 40 × 23 px a zoom 100 (`wPage`/`hPage` del clip `UI_MapExplorer`), sacada de
 * `clips/maps/0.swf`: cada export `<tx>_<ty>` es un bitmap de 600 × 345 con 15 × 15 mapas, puesto en
 * `tx · 15 · wPage`, `ty · 15 · hPage` (`MapNavigator.setMapPosition`, `MapNavigator.as:159-195`).
 * La etapa `worldmap-tiles` del pipeline las deja en `worldmap/0/` con este índice.
 */

/** Índice `worldmap/0/index.json` (mismo tipo que `tools/pipeline/src/shapes/worldmap-tiles.ts`). */
export interface WorldMapTileIndex {
  v: 1;
  /** Mapas por lado de una pieza. */
  tileMaps: number;
  /** Tamaño de una pieza en píxeles. */
  tilePx: [number, number];
  /** Piezas presentes, `<tx>_<ty>`; las que faltan son mar. */
  tiles: string[];
  overview: {
    /** Pieza de la esquina superior izquierda de la vista de conjunto. */
    x0: number;
    y0: number;
    cols: number;
    rows: number;
    width: number;
    height: number;
  };
}

/** Pieza que contiene el mapa `(x, y)` (las negativas también: `floor`). */
export function tileOf(
  x: number,
  y: number,
  tileMaps: number,
): { tx: number; ty: number } {
  return { tx: Math.floor(x / tileMaps), ty: Math.floor(y / tileMaps) };
}

/**
 * Piezas que tocan el rectángulo de mapas `[x0, x1) × [y0, y1)` (coordenadas de mapa con decimales),
 * solo las que existen en el índice.
 */
export function tilesInView(
  index: WorldMapTileIndex,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): { name: string; tx: number; ty: number }[] {
  const n = index.tileMaps;
  const present = new Set(index.tiles);
  const out: { name: string; tx: number; ty: number }[] = [];
  const tx0 = Math.floor(x0 / n);
  const ty0 = Math.floor(y0 / n);
  const tx1 = Math.ceil(x1 / n) - 1;
  const ty1 = Math.ceil(y1 / n) - 1;
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      const name = `${tx}_${ty}`;
      if (present.has(name)) out.push({ name, tx, ty });
    }
  }
  return out;
}

/**
 * Imágenes de las piezas cargadas con tope: guarda como mucho `max` y suelta las menos usadas, para
 * que el mapa del mundo no deje 135 bitmaps de 600 × 345 (unos 110 MB) en la memoria (sprint 61).
 */
export class TileCache<T> {
  private readonly items = new Map<string, T>();
  constructor(
    private readonly max: number,
    private readonly load: (name: string) => T,
    private readonly drop: (item: T) => void = () => undefined,
  ) {}

  get(name: string): T {
    const hit = this.items.get(name);
    if (hit !== undefined) {
      // Al final del orden de inserción: la más reciente.
      this.items.delete(name);
      this.items.set(name, hit);
      return hit;
    }
    const item = this.load(name);
    this.items.set(name, item);
    while (this.items.size > this.max) {
      const oldest = this.items.keys().next().value as string;
      const old = this.items.get(oldest);
      this.items.delete(oldest);
      if (old !== undefined) this.drop(old);
    }
    return item;
  }

  get size(): number {
    return this.items.size;
  }

  clear(): void {
    for (const item of this.items.values()) this.drop(item);
    this.items.clear();
  }
}
