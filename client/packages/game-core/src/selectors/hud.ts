/**
 * Selectores del HUD (sprint 16 T3): vida mostrada, PA y PM, experiencia, ficha del banner, zona,
 * minimapa y barra de accesos rápidos. Puros y sin DOM. Reglas en `sprints/sprint-16-hud.md`,
 * «HUD: datos y paquetes».
 */

import type { ItemShortcut } from "@dc/protocol";

import { modernClassById } from "../data/modernClasses";
import type { LangData } from "../lang/types";
import { regeneratedHp } from "../rules/regen";
import { type QuickSet, resolveQuickSetShortcut } from "../state/quickSets";
import type { SessionState } from "../state/types";
import { selectPlayedFighter } from "./fight";

type Rec = Readonly<Record<string, unknown>>;

function rec(value: unknown): Rec | null {
  return typeof value === "object" && value !== null ? (value as Rec) : null;
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function str(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/**
 * Vida mostrada: en pelea, la del luchador jugado (`GM` de pelea y `GTM`; el máximo, del `As` hasta
 * el primer `GTM`); fuera, la del último `As` más lo regenerado.
 */
export function selectDisplayedHp(
  state: SessionState,
  now: number,
): { current: number; max: number } | null {
  const fighter = selectPlayedFighter(state);
  const stats = state.stats;
  if (fighter !== null && fighter.hp !== null) {
    return {
      current: fighter.hp,
      max: fighter.hpMax ?? stats?.hp.max ?? fighter.hp,
    };
  }
  if (stats === null) return null;
  return { current: regeneratedHp(stats, now), max: stats.hp.max };
}

/** PA y PM: los del luchador jugado en pelea; fuera, los totales de los bloques 111 y 128 de `As`. */
export function selectApMp(
  state: SessionState,
): { ap: number; mp: number } | null {
  const fighter = selectPlayedFighter(state);
  if (fighter !== null && fighter.ap !== null && fighter.mp !== null) {
    return { ap: fighter.ap, mp: fighter.mp };
  }
  const stats = state.stats;
  return stats === null ? null : { ap: stats.ap, mp: stats.mp };
}

/** Progreso de experiencia en [0, 1]; 1 si `xpMax <= xpMin`, 0 sin estadísticas. */
export function selectXpProgress(state: SessionState): number {
  const stats = state.stats;
  if (stats === null) return 0;
  const { current, min, max } = stats.xp;
  if (max <= min) return 1;
  return Math.min(1, Math.max(0, (current - min) / (max - min)));
}

/** Barra de experiencia del banner y de Características (sprint 28 T2). */
export type XpBar =
  | { mode: "level"; progress: number }
  | { mode: "prestige"; rank: number; progress: number };

/** Nivel máximo: a partir de él la barra muestra el Prestigio (`PrestigePolicy.java:10`). */
export const PRESTIGE_LEVEL = 200;

/**
 * Qué barra pintar. Modo Prestigio solo con nivel 200, Prestigio activo (`enabled`) y
 * `rank < max`; `progress` es `percent / 10000` en [0, 1]. En cualquier otro caso, la barra de
 * nivel (`selectXpProgress`).
 */
export function selectXpBar(state: SessionState): XpBar {
  const prestige = state.demonis.prestige;
  if (
    prestige !== null &&
    state.character !== null &&
    state.character.level >= PRESTIGE_LEVEL &&
    prestige.enabled &&
    prestige.rank < prestige.max
  ) {
    return {
      mode: "prestige",
      rank: prestige.rank,
      progress: Math.min(1, Math.max(0, prestige.percent / 10000)),
    };
  }
  return { mode: "level", progress: selectXpProgress(state) };
}

export interface BannerSheet {
  name: string;
  className: string;
  level: number;
  pods: number;
  podsMax: number;
  energy: number;
  energyMax: number;
  kamas: number;
}

/** Nombre de la clase: `G[id].sn` del lang `classes`; las clases 21 a 27 son de Demonis. */
export function className(classId: number, lang: LangData): string {
  const modern = modernClassById(classId);
  if (modern !== undefined) return modern.name;
  return str(rec(rec(rec(lang.classes)?.G)?.[String(classId)])?.sn) ?? "";
}

/** Ficha del banner; `null` sin personaje. Pods y kamas salen de `Ow` y `As`. */
export function selectBannerSheet(
  state: SessionState,
  lang: LangData,
): BannerSheet | null {
  const character = state.character;
  if (character === null) return null;
  return {
    name: character.name,
    className: className(character.classId, lang),
    level: character.level,
    pods: state.inventory.pods.used,
    podsMax: state.inventory.pods.max,
    energy: state.stats?.energy.current ?? 0,
    energyMax: state.stats?.energy.max ?? 0,
    kamas: state.inventory.kamas,
  };
}

// ---------------------------------------------------------------------------------------------
// Mapas (lang `maps`): `MA.m[mapId] = {x, y, sa}`, `MA.sa[sa] = {n, a}`, `MA.a[a] = {n, sua}`.

interface MapEntry {
  x: number;
  y: number;
  subarea: number;
  superarea: number;
  areaName: string;
  subareaName: string;
}

interface MapsIndex {
  maps: Map<number, MapEntry>;
  /** Superárea -> coordenadas con algún mapa (`cellKey`). */
  cellsBySuperarea: Map<number, Set<number>>;
}

const EMPTY_INDEX: MapsIndex = {
  maps: new Map(),
  cellsBySuperarea: new Map(),
};

const cellKey = (x: number, y: number): number =>
  (x + 5000) * 10_000 + (y + 5000);

/** Un índice por objeto `lang`: los 10 563 mapas se recorren una sola vez. */
const mapsIndexes = new WeakMap<LangData, MapsIndex>();

function mapsIndex(lang: LangData): MapsIndex {
  const hit = mapsIndexes.get(lang);
  if (hit !== undefined) return hit;
  const ma = rec(rec(lang.maps)?.MA);
  const index: MapsIndex = ma === null ? EMPTY_INDEX : buildMapsIndex(ma);
  mapsIndexes.set(lang, index);
  return index;
}

function buildMapsIndex(ma: Rec): MapsIndex {
  const maps = new Map<number, MapEntry>();
  const cellsBySuperarea = new Map<number, Set<number>>();
  const mapTable = rec(ma.m) ?? {};
  const subareas = rec(ma.sa) ?? {};
  const areas = rec(ma.a) ?? {};
  for (const [id, raw] of Object.entries(mapTable)) {
    const m = rec(raw);
    const x = num(m?.x);
    const y = num(m?.y);
    const sa = num(m?.sa);
    if (x === null || y === null || sa === null) continue;
    const subarea = rec(subareas[String(sa)]);
    const areaId = num(subarea?.a);
    const area = areaId === null ? null : rec(areas[String(areaId)]);
    const superarea = num(area?.sua) ?? -1;
    maps.set(Number(id), {
      x,
      y,
      subarea: sa,
      superarea,
      areaName: langName(area?.n),
      subareaName: langName(subarea?.n),
    });
    let cells = cellsBySuperarea.get(superarea);
    if (cells === undefined) {
      cells = new Set();
      cellsBySuperarea.set(superarea, cells);
    }
    cells.add(cellKey(x, y));
  }
  return { maps, cellsBySuperarea };
}

export interface MapInfo {
  areaName: string;
  subareaName: string;
  x: number;
  y: number;
}

/**
 * Nombre de zona del lang `maps`; `""` si falta o si el lang trae el texto `"null"` (el área 48,
 * Frigost, se llama así en el lang es).
 */
export function langName(value: unknown): string {
  return typeof value === "string" && value !== "null" ? value : "";
}

/**
 * Título de la zona: «Área (Subárea)», o solo el nombre que exista. Omite los vacíos y los
 * `"null"` del lang (revisión final del sprint 29: «null (La Bourgade)» en Frigost).
 */
export function mapZoneTitle(info: {
  areaName: string;
  subareaName: string;
}): string {
  const area = langName(info.areaName);
  // MapsServersManager.as:55: el Flash omite la subzona si contiene «//».
  const rawSub = langName(info.subareaName);
  const sub = rawSub.includes("//") ? "" : rawSub;
  if (area !== "" && sub !== "") return `${area} (${sub})`;
  return area !== "" ? area : sub;
}

/**
 * Subzona que enseña el explorador del mundo: vacía si el nombre empieza por «//»
 * (`MapExplorer.as:699-704`, `substr(0,2) != "//"`).
 */
export function explorerSubareaName(name: string): string {
  return name.startsWith("//") ? "" : name;
}

/**
 * Subárea de un mapa en el lang `maps` (`MA.m[mapId].sa`, el `DofusMap.subarea` del Flash,
 * `dofus/datacenter/DofusMap.as:32-36`); `null` si el lang no lo conoce. La usa el modo táctico
 * (sprint 34) para las baldosas con «ColorfulTactic».
 */
export function mapSubarea(lang: LangData, mapId: number): number | null {
  return mapsIndex(lang).maps.get(mapId)?.subarea ?? null;
}

/** Zona y coordenadas de un mapa cualquiera del lang; `null` si no lo conoce. */
export function mapInfoOf(lang: LangData, mapId: number): MapInfo | null {
  const entry = mapsIndex(lang).maps.get(mapId);
  if (entry === undefined) return null;
  return {
    areaName: entry.areaName,
    subareaName: entry.subareaName,
    x: entry.x,
    y: entry.y,
  };
}

/** Zona y coordenadas del mapa actual; `null` sin mapa o si el lang no lo conoce. */
export function selectMapInfo(
  state: SessionState,
  lang: LangData,
): MapInfo | null {
  if (state.map === null) return null;
  const entry = mapsIndex(lang).maps.get(state.map.id);
  if (entry === undefined) return null;
  return {
    areaName: entry.areaName,
    subareaName: entry.subareaName,
    x: entry.x,
    y: entry.y,
  };
}

/** `group`: miembro del grupo del último `IH` (`MiniMap.as:176-183`, `FLAG_MAP_GROUP`). */
export type MinimapMarkerKind = "hero" | "flag" | "group";

export interface MinimapMarker {
  x: number;
  y: number;
  kind: MinimapMarkerKind;
  /** Nombre que acompaña la bandera (`group`). */
  label?: string;
}

export interface MinimapCell {
  dx: number;
  dy: number;
  x: number;
  y: number;
  exists: boolean;
  current: boolean;
  marker?: MinimapMarkerKind;
  markerLabel?: string;
}

export const MINIMAP_COLUMNS = 7;
export const MINIMAP_ROWS = 5;

/**
 * Rejilla de 7 por 5 casillas centrada en las coordenadas actuales, fila a fila. Una casilla
 * existe si algún mapa de la misma superárea tiene esas coordenadas. `null` sin mapa conocido.
 */
export function selectMinimap(
  state: SessionState,
  lang: LangData,
  markers: readonly MinimapMarker[],
): MinimapCell[] | null {
  if (state.map === null) return null;
  const index = mapsIndex(lang);
  const here = index.maps.get(state.map.id);
  if (here === undefined) return null;
  const existing = index.cellsBySuperarea.get(here.superarea);
  const halfX = (MINIMAP_COLUMNS - 1) / 2;
  const halfY = (MINIMAP_ROWS - 1) / 2;
  const cells: MinimapCell[] = [];
  for (let dy = -halfY; dy <= halfY; dy++) {
    for (let dx = -halfX; dx <= halfX; dx++) {
      const x = here.x + dx;
      const y = here.y + dy;
      const cell: MinimapCell = {
        dx,
        dy,
        x,
        y,
        exists: existing?.has(cellKey(x, y)) ?? false,
        current: dx === 0 && dy === 0,
      };
      const marker = markers.find((m) => m.x === x && m.y === y);
      if (marker !== undefined) {
        cell.marker = marker.kind;
        if (marker.label !== undefined) cell.markerLabel = marker.label;
      }
      cells.push(cell);
    }
  }
  return cells;
}

// ---------------------------------------------------------------------------------------------
// Barra de accesos rápidos.

export type QuickBarTab = "spells" | "items";

export type QuickBarContent =
  | { kind: "spell"; spellId: number; level: number }
  | Exclude<ItemShortcut, { kind: "quickSet" }>
  // `set` es el conjunto del hueco `index - 1` (sprint 28 T3); falta si aún no se conoce.
  | { kind: "quickSet"; index: number; set?: QuickSet };

export interface QuickBarSlot {
  /** Posición en la barra del servidor (1 a 31 en hechizos, 1 a 30 en objetos). */
  position: number;
  /** `false` en los huecos de la página que no existen (página 2: hechizos 32 a 40, objetos 31 y 32...). */
  enabled: boolean;
  content: QuickBarContent | null;
}

export const QUICK_BAR_PAGE_SIZE = 20;
export const SPELL_SHORTCUT_MAX = 31;
export const ITEM_SHORTCUT_MAX = 30;

function quickBarSlot(
  state: SessionState,
  tab: QuickBarTab,
  position: number,
): QuickBarSlot {
  const max = tab === "spells" ? SPELL_SHORTCUT_MAX : ITEM_SHORTCUT_MAX;
  const enabled = position <= max;
  let content: QuickBarContent | null = null;
  if (enabled && tab === "spells") {
    const spellId = state.spells.shortcuts.get(position);
    if (spellId !== undefined) {
      content = {
        kind: "spell",
        spellId,
        level: state.spells.byId.get(spellId)?.level ?? 1,
      };
    }
  } else if (enabled) {
    const shortcut = state.inventory.shortcuts.get(position) ?? null;
    if (shortcut?.kind === "quickSet") {
      const set = resolveQuickSetShortcut(state, shortcut.index);
      content = set === null ? shortcut : { ...shortcut, set };
    } else {
      content = shortcut;
    }
  }
  return { position, enabled, content };
}

/**
 * Los 20 huecos de una página (2 filas de 10): página 1 = posiciones 1 a 20; página 2 = 21 a 31
 * en hechizos y 21 a 30 en objetos. Los huecos más allá del máximo salen deshabilitados y vacíos.
 */
export function selectQuickBar(
  state: SessionState,
  tab: QuickBarTab,
  page: 1 | 2,
): QuickBarSlot[] {
  const first = (page - 1) * QUICK_BAR_PAGE_SIZE + 1;
  return Array.from({ length: QUICK_BAR_PAGE_SIZE }, (_, i) =>
    quickBarSlot(state, tab, first + i),
  );
}

/** Primera posición de la barra móvil: el Flash le da los contenedores 15 a 30 (`Banner.as:2353-2368`). */
export const MOVABLE_BAR_FIRST = 15;

/**
 * Huecos de la barra móvil (sprint 51, H31): `size` posiciones de la pestaña desde la 15, las
 * mismas que el Flash enlaza en `linkMovableContainer` (`_msShortcuts.setContainer(i + 15)`).
 */
export function selectMovableBar(
  state: SessionState,
  tab: QuickBarTab,
  size: number,
): QuickBarSlot[] {
  const count = Math.max(0, Math.min(16, Math.floor(size)));
  return Array.from({ length: count }, (_, i) =>
    quickBarSlot(state, tab, MOVABLE_BAR_FIRST + i),
  );
}
