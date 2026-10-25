/**
 * Barras de borde de Demonis (sprint 29, T8; ampliación de C7): por cada borde con salida
 * (`WorldModel.edges`, de `YEM`), una franja translúcida de `EDGE_STRIP` unidades a lo largo de
 * ese borde del rectángulo de la máscara y un sol de `EDGE_SUN` unidades, como los de la captura
 * `Demonis/docs/screenshots/frigost.png`. El sol se dibuja con `Graphics`: el retrocliente no trae su
 * imagen (`retroclient/demonis/` ni `assets-out/demonis/ui`). Decisión de T8: las celdas trigger
 * (`isTrigger`, gfx 1029/1030/4088) ya pintan su sol en el mapa y no se repintan; si ningún celda
 * del borde lo es, se dibuja un único sol en la celda central de ese borde, no uno por celda (el
 * `YEM` de 20605 trae 17 celdas en `bas`). Todos los soles, dibujados o del mapa, reciben el clic.
 *
 * Vive en un contenedor propio al fondo de la capa `overlay` (encima de los actores, debajo de
 * nombres, burbujas y números de pelea). Sin DOM: el color llega por opción (el renderer no lee
 * CSS). Clic: `edgeClick { dir }` (`input.ts`), que gana a actores, objetos y celdas.
 */

import type { WorldEdge, WorldEdgeDir, WorldMapModel } from "@dc/game-core";
import { cellToScreen, spriteYOffset } from "@dc/game-core/rules";
import { Container, Graphics } from "pixi.js";

/** Ancho de la franja de borde (unidades del mundo = px de Flash). */
export const EDGE_STRIP = 24;
/** Diámetro horizontal del sol (con sus rayos); el vertical es la mitad (perspectiva). */
export const EDGE_SUN = 28;
/** Alfa de la franja en reposo y con el puntero encima (de su franja o de uno de sus soles). */
export const EDGE_ALPHA = 0.25;
export const EDGE_HOVER_ALPHA = 0.45;
/** `--c-accent-soft` de `packages/ui/src/tokens.css` (valor por defecto si no llega otro). */
export const EDGE_DEFAULT_COLOR = 0xf29d38;
/** Colores del sol de la captura de Frigost: disco verde, anillo y rayos amarillos y verdes. */
export const SUN_DISC = 0x9aaa6e;
export const SUN_RING = 0xf2b632;
export const SUN_RAY_GREEN = 0x5e8f2e;

/** Orden fijo de dibujo y de prioridad en el clic. */
const DIRS: readonly WorldEdgeDir[] = ["top", "right", "bottom", "left"];

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Rectángulo de la franja `dir` dentro del rectángulo de la máscara del mapa. */
export function edgeStripRect(
  map: Pick<WorldMapModel, "width" | "height">,
  dir: WorldEdgeDir,
): Rect {
  const w = (map.width - 1) * 53;
  const h = (map.height - 1) * 27;
  switch (dir) {
    case "left":
      return { x: 0, y: 0, width: EDGE_STRIP, height: h };
    case "right":
      return { x: w - EDGE_STRIP, y: 0, width: EDGE_STRIP, height: h };
    case "top":
      return { x: 0, y: 0, width: w, height: EDGE_STRIP };
    case "bottom":
      return { x: 0, y: h - EDGE_STRIP, width: w, height: EDGE_STRIP };
  }
}

/** Centro del sol de una celda (como `cellPos` de `WorldView`); `null` si la celda no existe. */
function sunCenter(
  map: WorldMapModel,
  cell: number,
): { x: number; y: number } | null {
  const data = map.cells[cell];
  if (data === undefined) return null;
  const p = cellToScreen(cell, map.width, data.groundLevel);
  return { x: p.x, y: p.y + spriteYOffset(data) };
}

/** Sol en el origen: disco con anillo y ocho rayos alternos, achatado a la mitad en `y`. */
function drawSun(g: Graphics): void {
  const r = EDGE_SUN / 2;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    const inner = r * 0.68;
    const half = Math.PI / 14;
    const pts = [
      Math.cos(a - half) * inner,
      Math.sin(a - half) * inner * 0.5,
      Math.cos(a) * r,
      Math.sin(a) * r * 0.5,
      Math.cos(a + half) * inner,
      Math.sin(a + half) * inner * 0.5,
    ];
    g.poly(pts).fill({ color: i % 2 === 0 ? SUN_RING : SUN_RAY_GREEN });
  }
  g.ellipse(0, 0, r * 0.58, r * 0.29).fill({ color: SUN_DISC });
  g.ellipse(0, 0, r * 0.26, r * 0.13).stroke({
    color: SUN_RING,
    width: 1.6,
  });
}

/** Lo que está pintado (tests y `debug.overlays`). */
export interface DrawnEdge {
  dir: WorldEdgeDir;
  rect: Rect;
  alpha: number;
  /** Celda del sol dibujado por la vista (como mucho uno por borde). */
  suns: readonly number[];
  /** Celdas de `edges` con su sol ya en el mapa (trigger), en el orden de `edges`. */
  nativeSuns: readonly number[];
}

interface StripEntry {
  dir: WorldEdgeDir;
  rect: Rect;
  strip: Graphics;
  suns: Array<{ cell: number; x: number; y: number; node: Graphics }>;
  /** Soles que ya pinta el mapa (celdas trigger de `edges`): solo área de clic. */
  native: Array<{ cell: number; x: number; y: number }>;
}

export class EdgeOverlay {
  readonly root = new Container({ label: "edgeOverlay" });
  private readonly strips = new Map<WorldEdgeDir, StripEntry>();
  private hovered: WorldEdgeDir | null = null;
  private visible = true;

  constructor(
    layer: Container,
    private readonly map: WorldMapModel,
    private readonly color: number = EDGE_DEFAULT_COLOR,
    /**
     * Sprint 29 (T13): celdas donde el mapa ya pinta un sol. Por defecto, las trigger
     * (`isTrigger`); en un mapa moderno, las de `suns` del loader (README §18), y entonces la
     * vista no dibuja ningún sol propio (el Flash quita esa capa en esos mapas).
     */
    private readonly mapSuns?: ReadonlySet<number>,
  ) {
    this.root.eventMode = "none";
    // Al fondo de `overlay`: por debajo de nombres, burbujas y números.
    layer.addChildAt(this.root, 0);
  }

  /** Sustituye todas las salidas (lista completa; vacía = ninguna). */
  set(edges: readonly WorldEdge[]): void {
    this.clear();
    const byDir = new Map<WorldEdgeDir, number[]>();
    for (const e of edges) {
      const list = byDir.get(e.dir) ?? [];
      list.push(e.cell);
      byDir.set(e.dir, list);
    }
    // Franjas primero (debajo), soles después.
    const suns: Graphics[] = [];
    for (const dir of DIRS) {
      const cells = byDir.get(dir);
      if (cells === undefined) continue;
      const rect = edgeStripRect(this.map, dir);
      const strip = new Graphics({ label: `edge:${dir}` });
      strip.rect(rect.x, rect.y, rect.width, rect.height).fill({
        color: this.color,
      });
      strip.alpha = dir === this.hovered ? EDGE_HOVER_ALPHA : EDGE_ALPHA;
      this.root.addChild(strip);
      const entry: StripEntry = { dir, rect, strip, suns: [], native: [] };
      // Las celdas trigger ya llevan su sol en el mapa (gfx 1029/1030/4088, `isTrigger`): esas
      // reciben clic pero no se repintan. Si ninguna lo tiene, un único sol dibujado en la celda
      // central del borde (un `YEM` de Frigost trae hasta 17 celdas por borde).
      for (const cell of cells) {
        const c = sunCenter(this.map, cell);
        const painted =
          this.mapSuns !== undefined
            ? this.mapSuns.has(cell)
            : this.map.cells[cell]?.isTrigger === true;
        if (c === null || !painted) continue;
        entry.native.push({ cell, x: c.x, y: c.y });
      }
      const sorted = [...cells]
        .filter((cell) => sunCenter(this.map, cell) !== null)
        .sort((a, b) => a - b);
      const cell = sorted[Math.floor((sorted.length - 1) / 2)];
      const c = cell === undefined ? null : sunCenter(this.map, cell);
      // En un mapa moderno el Flash quita la capa de soles de borde de Demonis
      // (`DemonisModernRecette.markersWrapper`, bloque 3617 del loader): solo quedan los del mapa.
      if (
        this.mapSuns === undefined &&
        entry.native.length === 0 &&
        cell !== undefined &&
        c !== null
      ) {
        const node = new Graphics({ label: `edgeSun:${dir}:${cell}` });
        drawSun(node);
        node.position.set(c.x, c.y);
        suns.push(node);
        entry.suns.push({ cell, x: c.x, y: c.y, node });
      }
      this.strips.set(dir, entry);
    }
    for (const s of suns) this.root.addChild(s);
    if (this.hovered !== null && !this.strips.has(this.hovered)) {
      this.hovered = null;
    }
  }

  /** Oculta o muestra todo (en pelea no se ve ni recibe clics). */
  setVisible(on: boolean): void {
    this.visible = on;
    this.root.visible = on;
  }

  /**
   * Borde bajo el punto `(x, y)` del espacio del mapa: primero los soles (elipse de
   * `EDGE_SUN x EDGE_SUN/2` con 2 unidades de margen), después las franjas; `null` si nada.
   */
  hit(x: number, y: number): WorldEdgeDir | null {
    if (!this.visible) return null;
    const rx = EDGE_SUN / 2 + 2;
    const ry = EDGE_SUN / 4 + 2;
    for (const dir of DIRS) {
      const e = this.strips.get(dir);
      for (const s of [...(e?.suns ?? []), ...(e?.native ?? [])]) {
        const dx = (x - s.x) / rx;
        const dy = (y - s.y) / ry;
        if (dx * dx + dy * dy <= 1) return dir;
      }
    }
    for (const dir of DIRS) {
      const r = this.strips.get(dir)?.rect;
      if (
        r !== undefined &&
        x >= r.x &&
        x <= r.x + r.width &&
        y >= r.y &&
        y <= r.y + r.height
      ) {
        return dir;
      }
    }
    return null;
  }

  /** Franja resaltada (puntero sobre ella o sobre uno de sus soles), o ninguna. */
  setHover(dir: WorldEdgeDir | null): void {
    if (dir === this.hovered) return;
    const prev =
      this.hovered === null ? undefined : this.strips.get(this.hovered);
    if (prev !== undefined) prev.strip.alpha = EDGE_ALPHA;
    this.hovered = dir;
    const next = dir === null ? undefined : this.strips.get(dir);
    if (next !== undefined) next.strip.alpha = EDGE_HOVER_ALPHA;
  }

  drawn(): DrawnEdge[] {
    if (!this.visible) return [];
    return [...this.strips.values()].map((e) => ({
      dir: e.dir,
      rect: { ...e.rect },
      alpha: e.strip.alpha,
      suns: e.suns.map((s) => s.cell),
      nativeSuns: e.native.map((s) => s.cell),
    }));
  }

  clear(): void {
    for (const e of this.strips.values()) {
      e.strip.destroy();
      for (const s of e.suns) s.node.destroy();
    }
    this.strips.clear();
    this.root.removeChildren();
  }

  destroy(): void {
    this.clear();
    this.root.destroy({ children: true });
  }
}
