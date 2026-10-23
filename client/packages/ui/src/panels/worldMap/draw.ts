/**
 * Dibujo del mapa del mundo en canvas 2D (sprint 24, T12; maqueta v13). Una sola pasada por las
 * casillas visibles: relleno por zona, un único trazo para todos los bordes de zona y nombres. Sin
 * un nodo DOM por casilla.
 */

import type {
  WorldMapData,
  WorldMapMarker,
  WorldMapPlayer,
} from "@dc/game-core";
import { worldMapKey } from "@dc/game-core";

/** Lado de una casilla a 100 % y tamaño lógico del lienzo (maqueta: 776 × 474). */
export const CELL = 14;
export const VIEW_WIDTH = 776;
export const VIEW_HEIGHT = 474;
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 2.5;
export const ZOOM_STEP = 0.25;

const SEA = "#4F7C93";
const INK = "#47382D";
const HUES = [
  "#C9B77A",
  "#A9C47E",
  "#8FB76E",
  "#DDB287",
  "#C79B6E",
  "#B5C98A",
  "#D9C58A",
  "#BFA3C2",
  "#9DBB7A",
  "#E3BD8A",
  "#B7AE74",
  "#CFAE92",
  "#A3B86F",
  "#D6B680",
  "#C1CF8F",
  "#C79F84",
  "#9FC08F",
  "#DCC896",
  "#B8A86E",
  "#C7AFCB",
  "#AFC28A",
  "#E0C08F",
  "#B4C08A",
];
/** Zonas con menos casillas que esto no llevan nombre (islotes). */
const NAME_MIN_CELLS = 25;

export interface Layers {
  me: boolean;
  quests: boolean;
  names: boolean;
}

export interface Camera {
  /** Desplazamiento en píxeles lógicos de la casilla `(minX, minY)`. */
  ox: number;
  oy: number;
  zoom: number;
}

export interface Scene {
  model: WorldMapData;
  camera: Camera;
  layers: Layers;
  me: WorldMapPlayer | null;
  quests: readonly WorldMapMarker[];
  pin: { x: number; y: number } | null;
  hover: { x: number; y: number } | null;
  /** Fase del latido de la posición (0 si no se anima). */
  pulse: number;
}

/** Tinta de cada zona, repartida una vez por modelo. */
const hueIndex = new WeakMap<WorldMapData, Map<number, string>>();

function zoneColor(model: WorldMapData, area: number): string {
  let table = hueIndex.get(model);
  if (table === undefined) {
    table = new Map();
    // Las zonas grandes cogen las primeras tintas (las tierras); las de la lila, las pequeñas.
    const zones = [...model.zones.values()].sort(
      (x, y) => y.count - x.count || x.id - y.id,
    );
    zones.forEach((zone, i) => {
      table?.set(zone.id, HUES[i % HUES.length] ?? SEA);
    });
    hueIndex.set(model, table);
  }
  return table.get(area) ?? SEA;
}

export const clampZoom = (zoom: number): number =>
  Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round(zoom * 100) / 100));

/** Cámara que deja la casilla `(x, y)` en el centro del lienzo. */
export function centerOn(
  model: WorldMapData,
  x: number,
  y: number,
  zoom: number,
): Camera {
  const z = CELL * zoom;
  return {
    zoom,
    ox: VIEW_WIDTH / 2 - (x - model.minX + 0.5) * z,
    oy: VIEW_HEIGHT / 2 - (y - model.minY + 0.5) * z,
  };
}

/** Casilla de mapa bajo un punto del lienzo (píxeles lógicos). */
export function cellFromPoint(
  model: WorldMapData,
  camera: Camera,
  px: number,
  py: number,
): { x: number; y: number } {
  const z = CELL * camera.zoom;
  return {
    x: Math.floor((px - camera.ox) / z) + model.minX,
    y: Math.floor((py - camera.oy) / z) + model.minY,
  };
}

/** Cambia el zoom manteniendo fijo el punto `(px, py)` del lienzo. */
export function zoomAt(
  camera: Camera,
  zoom: number,
  px: number,
  py: number,
): Camera {
  const next = clampZoom(zoom);
  const k = next / camera.zoom;
  return {
    zoom: next,
    ox: px - (px - camera.ox) * k,
    oy: py - (py - camera.oy) * k,
  };
}

function marker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  glyph: string,
): void {
  ctx.fillStyle = color;
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y + 12);
  ctx.arc(x, y, 8, Math.PI * 0.8, Math.PI * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fff";
  ctx.font = "bold 10px Verdana, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(glyph, x, y + 4);
}

/** Pinta la escena en el contexto, ya escalado al espacio lógico de `VIEW_WIDTH × VIEW_HEIGHT`. */
export function drawWorldMap(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
): void {
  const { model, camera, layers } = scene;
  const z = CELL * camera.zoom;
  const sx = (x: number): number => camera.ox + (x - model.minX) * z;
  const sy = (y: number): number => camera.oy + (y - model.minY) * z;

  ctx.fillStyle = SEA;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  // Rayas de olas, muy suaves.
  ctx.fillStyle = "#ffffff14";
  for (let i = 0; i < VIEW_HEIGHT; i += 9) {
    ctx.fillRect((i * 7) % 40, i, VIEW_WIDTH, 1);
  }

  const visible = model.cells.filter((c) => {
    const x = sx(c.x);
    const y = sy(c.y);
    return x > -z && y > -z && x < VIEW_WIDTH && y < VIEW_HEIGHT;
  });

  for (const cell of visible) {
    ctx.fillStyle = zoneColor(model, cell.area);
    ctx.fillRect(sx(cell.x), sy(cell.y), z + 0.5, z + 0.5);
  }

  if (camera.zoom >= 1) {
    ctx.strokeStyle = "#47382D22";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const cell of visible) {
      ctx.rect(sx(cell.x) + 0.5, sy(cell.y) + 0.5, z - 1, z - 1);
    }
    ctx.stroke();
  }

  // Bordes entre zonas y con el mar: un solo trazo.
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  const areaAt = (x: number, y: number): number | undefined => {
    const i = model.index.get(worldMapKey(x, y));
    return i === undefined ? undefined : model.cells[i]?.area;
  };
  for (const cell of visible) {
    const x = sx(cell.x);
    const y = sy(cell.y);
    if (areaAt(cell.x + 1, cell.y) !== cell.area) {
      ctx.moveTo(x + z, y);
      ctx.lineTo(x + z, y + z);
    }
    if (areaAt(cell.x - 1, cell.y) !== cell.area) {
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + z);
    }
    if (areaAt(cell.x, cell.y + 1) !== cell.area) {
      ctx.moveTo(x, y + z);
      ctx.lineTo(x + z, y + z);
    }
    if (areaAt(cell.x, cell.y - 1) !== cell.area) {
      ctx.moveTo(x, y);
      ctx.lineTo(x + z, y);
    }
  }
  ctx.stroke();

  if (scene.hover !== null) {
    ctx.strokeStyle = "#EF6B27";
    ctx.lineWidth = 2;
    ctx.strokeRect(sx(scene.hover.x) + 1, sy(scene.hover.y) + 1, z - 2, z - 2);
  }

  if (layers.names) {
    ctx.font = `bold ${camera.zoom >= 1.4 ? 13 : 11}px Georgia, "DejaVu Serif", serif`;
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    for (const zone of model.zones.values()) {
      if (zone.count < NAME_MIN_CELLS) continue;
      const x = sx(zone.cx) + z / 2;
      const y = sy(zone.cy) + z / 2;
      if (x < -80 || y < -20 || x > VIEW_WIDTH + 80 || y > VIEW_HEIGHT + 20)
        continue;
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#E7E2CDdd";
      ctx.strokeText(zone.name, x, y);
      ctx.fillStyle = INK;
      ctx.fillText(zone.name, x, y);
    }
  }

  if (layers.quests) {
    for (const quest of scene.quests) {
      marker(
        ctx,
        sx(quest.x) + z / 2,
        sy(quest.y) + z / 2 - 10,
        "#2F6DB0",
        "!",
      );
    }
  }
  if (scene.pin !== null) {
    marker(
      ctx,
      sx(scene.pin.x) + z / 2,
      sy(scene.pin.y) + z / 2 - 10,
      "#9B2A1F",
      "✕",
    );
  }
  if (layers.me && scene.me !== null) {
    const x = sx(scene.me.x) + z / 2;
    const y = sy(scene.me.y) + z / 2;
    ctx.fillStyle = "#EF6B27";
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "#EF6B2788";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 13 + 3 * Math.sin(scene.pulse), 0, Math.PI * 2);
    ctx.stroke();
  }
}
