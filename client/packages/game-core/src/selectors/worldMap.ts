/**
 * Mapa del mundo (sprint 24, T12; maqueta v13, `docs/maquetas/fuente/menu/menus.js` y
 * `tools/worldmap.py`). Casillas exteriores del continente amakneano desde el lang `maps`
 * (`MA.m[id] = {x, y, sa}`, `MA.sa[sa] = {n, a}`, `MA.a[a] = {n, sua}`): solo la superárea 0, sin
 * mazmorras ni interiores (por el nombre del área, como hizo la maqueta) y dentro de
 * `-40..40 × -70..50`. Si varios mapas comparten casilla gana la subárea más frecuente.
 */

import type { LangData } from "../lang/types";
import type { SessionState } from "../state/types";
import { langName, mapZoneTitle } from "./hud";

export interface WorldMapCell {
  x: number;
  y: number;
  subarea: number;
  area: number;
}

export interface WorldMapZone {
  id: number;
  name: string;
  /** Casillas de la zona y su centro medio (en coordenadas de mapa), para el nombre. */
  count: number;
  cx: number;
  cy: number;
}

export interface WorldMapData {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  cells: readonly WorldMapCell[];
  subareas: ReadonlyMap<number, { name: string; area: number }>;
  zones: ReadonlyMap<number, WorldMapZone>;
  /** Índice en `cells` por `worldMapKey(x, y)`. */
  index: ReadonlyMap<number, number>;
}

export interface WorldMapPlayer {
  mapId: number;
  x: number;
  y: number;
  /** `<zona> (<subzona>)`. */
  name: string;
}

export interface WorldMapMarker {
  x: number;
  y: number;
  label: string;
}

export interface WorldMapView {
  model: WorldMapData;
  /** `null` si no hay mapa o el lang no lo conoce. */
  me: WorldMapPlayer | null;
  /** Misiones en curso: hasta el sprint 29 (Misiones) el estado no las tiene, así que va vacío. */
  quests: readonly WorldMapMarker[];
}

/** Áreas que no son campo abierto (mazmorras e interiores), como `SKIP` de `worldmap.py`. */
const SKIP =
  /Mazmorra|Laberinto|laberinto|Cueva|Prisi|Biblioteca|Santuario|Feria|Campo del Descanso/u;
const X_RANGE = [-40, 40] as const;
const Y_RANGE = [-70, 50] as const;

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec | null =>
  typeof v === "object" && v !== null ? (v as Rec) : null;
const num = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);

export const worldMapKey = (x: number, y: number): number =>
  (x + 5000) * 10_000 + (y + 5000);

const EMPTY: WorldMapData = {
  minX: 0,
  maxX: 0,
  minY: 0,
  maxY: 0,
  cells: [],
  subareas: new Map(),
  zones: new Map(),
  index: new Map(),
};

const NO_QUESTS: readonly WorldMapMarker[] = [];
const models = new WeakMap<LangData, WorldMapData>();

function build(ma: Rec): WorldMapData {
  const mapTable = rec(ma.m) ?? {};
  const subTable = rec(ma.sa) ?? {};
  const areaTable = rec(ma.a) ?? {};
  const votes = new Map<number, Map<number, number>>();
  for (const raw of Object.values(mapTable)) {
    const m = rec(raw);
    const x = num(m?.x);
    const y = num(m?.y);
    const sa = num(m?.sa);
    if (x === null || y === null || sa === null) continue;
    if (x < X_RANGE[0] || x > X_RANGE[1] || y < Y_RANGE[0] || y > Y_RANGE[1])
      continue;
    const sub = rec(subTable[String(sa)]);
    const areaId = num(sub?.a);
    const area = areaId === null ? null : rec(areaTable[String(areaId)]);
    if (area === null || num(area.sua) !== 0 || SKIP.test(str(area.n) ?? ""))
      continue;
    const key = worldMapKey(x, y);
    const tally = votes.get(key) ?? new Map<number, number>();
    votes.set(key, tally);
    tally.set(sa, (tally.get(sa) ?? 0) + 1);
  }
  const cells: WorldMapCell[] = [];
  const index = new Map<number, number>();
  const subareas = new Map<number, { name: string; area: number }>();
  const sums = new Map<number, { x: number; y: number; n: number }>();
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [key, tally] of votes) {
    let best = -1;
    let bestCount = 0;
    for (const [sa, count] of tally) {
      if (count > bestCount || (count === bestCount && sa < best)) {
        best = sa;
        bestCount = count;
      }
    }
    const x = Math.floor(key / 10_000) - 5000;
    const y = (key % 10_000) - 5000;
    const sub = rec(subTable[String(best)]);
    const area = num(sub?.a) ?? -1;
    subareas.set(best, { name: str(sub?.n) ?? "", area });
    index.set(key, cells.length);
    cells.push({ x, y, subarea: best, area });
    const sum = sums.get(area) ?? { x: 0, y: 0, n: 0 };
    sum.x += x;
    sum.y += y;
    sum.n += 1;
    sums.set(area, sum);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  if (cells.length === 0) return EMPTY;
  const zones = new Map<number, WorldMapZone>();
  for (const [id, sum] of sums) {
    zones.set(id, {
      id,
      name: str(rec(areaTable[String(id)])?.n) ?? "",
      count: sum.n,
      cx: sum.x / sum.n,
      cy: sum.y / sum.n,
    });
  }
  return { minX, maxX, minY, maxY, cells, subareas, zones, index };
}

/** Modelo del continente; un cálculo por objeto `lang` (los 12 000 mapas se recorren una vez). */
export function selectWorldMap(lang: LangData): WorldMapData {
  const hit = models.get(lang);
  if (hit !== undefined) return hit;
  const ma = rec(rec(lang.maps)?.MA);
  const model = ma === null ? EMPTY : build(ma);
  models.set(lang, model);
  return model;
}

/** Casilla en `(x, y)` o `undefined` (mar, zona sin explorar o fuera del continente). */
export function worldMapCellAt(
  model: WorldMapData,
  x: number,
  y: number,
): WorldMapCell | undefined {
  const i = model.index.get(worldMapKey(x, y));
  return i === undefined ? undefined : model.cells[i];
}

function locatePlayer(
  state: SessionState,
  lang: LangData,
): WorldMapPlayer | null {
  if (state.map === null) return null;
  const ma = rec(rec(lang.maps)?.MA);
  const m = rec(rec(ma?.m)?.[String(state.map.id)]);
  const x = num(m?.x);
  const y = num(m?.y);
  if (x === null || y === null) return null;
  const sub = rec(rec(ma?.sa)?.[String(num(m?.sa))]);
  // Revisión final del sprint 29: sin nombres `"null"` del lang (Frigost, área 48).
  const title = mapZoneTitle({
    areaName: langName(rec(rec(ma?.a)?.[String(num(sub?.a))])?.n),
    subareaName: langName(sub?.n),
  });
  const name = title !== "" ? title : `Mapa ${state.map.id}`;
  return { mapId: state.map.id, x, y, name };
}

/** Vista del mapa del mundo: continente, posición del jugador y capa de misiones. */
export function selectWorldMapView(
  state: SessionState,
  lang: LangData,
): WorldMapView {
  return {
    model: selectWorldMap(lang),
    me: locatePlayer(state, lang),
    quests: NO_QUESTS,
  };
}
