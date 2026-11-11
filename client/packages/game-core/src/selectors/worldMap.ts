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

/** Lugar del lang `hints` (`HI`, `dofus/datacenter/Hint.as`): zaap, taller, banco, templo... */
export interface WorldMapHint {
  x: number;
  y: number;
  /** Icono: export `<gfx>` de `clips/maps/hints.swf` (`icons/hints/<gfx>.svg`). */
  gfx: number;
  name: string;
  category: number;
}

/** Categoría de lugares (`HIC`): nombre y color de la casilla del filtro (`MapExplorer.as:178-193`). */
export interface WorldMapHintCategory {
  id: number;
  name: string;
  /** Nombre de color del Flash (`Orange`, `Blue`...), estilo `<c>MapHintCheckButton`. */
  color: string;
}

/** Sala del plano de mazmorra (`DU[id].m[mapa]`, `MapExplorer.as:395-492`). */
export interface WorldMapDungeonRoom {
  mapId: number;
  x: number;
  y: number;
  name: string | null;
  /** Icono de la sala (900 a 908, en `hints.swf`); `null` sin icono. */
  icon: number | null;
}

/** Plano de la mazmorra en la que está el personaje: las salas de su planta (`z`). */
export interface WorldMapDungeon {
  id: number;
  name: string;
  rooms: readonly WorldMapDungeonRoom[];
  current: { x: number; y: number; name: string | null };
}

/** Bandera del servidor (`IH`): fénix del fantasma o miembro del grupo (`MapExplorer.multipleSelect`). */
export interface WorldMapFlag {
  kind: "phoenix" | "group";
  x: number;
  y: number;
  /** Texto del tooltip; solo el grupo lo lleva (`<x>,<y> (<nombre>)`). */
  label: string | null;
}

export interface WorldMapView {
  /** Banderas del último `IH` (`Basics.aks_infos_highlightCoords`). */
  flags: readonly WorldMapFlag[];
  model: WorldMapData;
  /** `null` si no hay mapa o el lang no lo conoce. */
  me: WorldMapPlayer | null;
  /** Objetivos con coordenadas de las misiones en curso (último `QS` de cada una). */
  quests: readonly WorldMapMarker[];
  /** Lugares del continente (superárea 0), de todas las categorías. */
  hints: readonly WorldMapHint[];
  hintCategories: readonly WorldMapHintCategory[];
  /** `null` fuera de una mazmorra del lang `dungeons`. */
  dungeon: WorldMapDungeon | null;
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

const hintsByLang = new WeakMap<
  LangData,
  {
    hints: readonly WorldMapHint[];
    categories: readonly WorldMapHintCategory[];
  }
>();

/**
 * Lugares del lang `hints` en el continente: las coordenadas salen del mapa (`MA.m[m]`) y solo
 * quedan los de la superárea 0, como `drawHintsOnCategoryLayer` con `superAreaID` del mapa
 * (`MapExplorer.as:352-394`, `Hint.as:28-58`).
 */
export function selectWorldMapHints(lang: LangData): {
  hints: readonly WorldMapHint[];
  categories: readonly WorldMapHintCategory[];
} {
  const hit = hintsByLang.get(lang);
  if (hit !== undefined) return hit;
  const ma = rec(rec(lang.maps)?.MA);
  const h = rec(lang.hints);
  const hints: WorldMapHint[] = [];
  const list = Array.isArray(h?.HI) ? (h.HI as unknown[]) : [];
  for (const raw of list) {
    const e = rec(raw);
    const mapId = num(e?.m);
    const gfx = num(e?.g);
    const category = num(e?.c);
    if (mapId === null || gfx === null || category === null) continue;
    const m = rec(rec(ma?.m)?.[String(mapId)]);
    const x = num(m?.x);
    const y = num(m?.y);
    if (x === null || y === null) continue;
    const sub = rec(rec(ma?.sa)?.[String(num(m?.sa))]);
    const area = rec(rec(ma?.a)?.[String(num(sub?.a))]);
    if (num(area?.sua) !== 0) continue;
    hints.push({ x, y, gfx, name: str(e?.n) ?? "", category });
  }
  const categories: WorldMapHintCategory[] = Object.entries(rec(h?.HIC) ?? {})
    .map(([id, raw]) => ({ id: Number(id), raw: rec(raw) }))
    .filter((c) => Number.isInteger(c.id) && c.raw !== null)
    .map((c) => ({
      id: c.id,
      name: str(c.raw?.n) ?? "",
      color: str(c.raw?.c) ?? "",
    }))
    .sort((a, b) => a.id - b.id);
  const out = { hints, categories };
  hintsByLang.set(lang, out);
  return out;
}

/** Mayor divisor común de las distancias entre salas: el plano de los Campos va de 10 en 10. */
function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) [x, y] = [y, x % y];
  return x;
}

/** Plano de la mazmorra del mapa actual (`DofusMap.as:42-65`): salas de la misma planta. */
export function selectWorldMapDungeon(
  state: SessionState,
  lang: LangData,
): WorldMapDungeon | null {
  if (state.map === null) return null;
  const ma = rec(rec(lang.maps)?.MA);
  const id = num(rec(rec(ma?.m)?.[String(state.map.id)])?.d);
  if (id === null) return null;
  const d = rec(rec(rec(lang.dungeons)?.DU)?.[String(id)]);
  const rooms = rec(d?.m);
  const here = rec(rooms?.[String(state.map.id)]);
  if (d === null || rooms === null || here === null) return null;
  const z = num(here.z) ?? 0;
  const all: WorldMapDungeonRoom[] = [];
  for (const [mapId, raw] of Object.entries(rooms)) {
    const r = rec(raw);
    const x = num(r?.x);
    const y = num(r?.y);
    if (x === null || y === null || (num(r?.z) ?? 0) !== z) continue;
    all.push({
      mapId: Number(mapId),
      x,
      y,
      name: str(r?.n),
      icon: num(r?.i),
    });
  }
  let step = 0;
  for (const r of all) step = gcd(gcd(step, r.x), r.y);
  const k = step > 1 ? step : 1;
  const scaled = all.map((r) => ({ ...r, x: r.x / k, y: r.y / k }));
  return {
    id,
    name: str(d.n) ?? "",
    rooms: scaled,
    current: {
      x: (num(here.x) ?? 0) / k,
      y: (num(here.y) ?? 0) / k,
      name: str(here.n),
    },
  };
}

/**
 * Objetivos por cumplir de las misiones en curso con coordenadas en el lang (`Q.o[id].x/y`,
 * `QuestObjective.as:65-72`). Cada misión aporta los de su último `QS`; las que no se han
 * abierto en el diario aún no tienen detalle.
 */
export function selectWorldMapQuests(
  state: SessionState,
  lang: LangData,
): readonly WorldMapMarker[] {
  const list = state.quests.list;
  if (list === null) return NO_QUESTS;
  const q = rec(rec(lang.quests)?.Q);
  const out: WorldMapMarker[] = [];
  for (const entry of list) {
    if (entry.done) continue;
    const detail = state.quests.details.get(entry.id);
    if (detail === undefined) continue;
    const title = str(rec(q?.q)?.[String(entry.id)]) ?? String(entry.id);
    for (const o of detail.objectives) {
      if (o.done) continue;
      const lo = rec(rec(q?.o)?.[String(o.id)]);
      const x = num(lo?.x);
      const y = num(lo?.y);
      if (x === null || y === null) continue;
      out.push({ x, y, label: title });
    }
  }
  return out.length === 0 ? NO_QUESTS : out;
}

/** Vista del mapa del mundo: continente, posición, misiones, lugares y plano de mazmorra. */
export function selectWorldMapView(
  state: SessionState,
  lang: LangData,
): WorldMapView {
  const { hints, categories } = selectWorldMapHints(lang);
  return {
    flags: (state.highlights ?? []).map((h) => ({
      kind: h.kind,
      x: h.x,
      y: h.y,
      label: h.kind === "group" ? `${h.x},${h.y} (${h.label})` : null,
    })),
    model: selectWorldMap(lang),
    me: locatePlayer(state, lang),
    quests: selectWorldMapQuests(state, lang),
    hints,
    hintCategories: categories,
    dungeon: selectWorldMapDungeon(state, lang),
  };
}
