/** Selector de la ventana de zaap y zaapi (sprint 24 T2; lo usa la ventana del T7). */

import type { LangData } from "../lang/types";
import type { SessionState } from "../state/types";

export interface ZaapRow {
  mapId: number;
  /** `<área> (<subárea>)`; `Mapa <id>` si el lang no conoce el mapa. */
  name: string;
  /** `[x, y]`; vacío si el lang no conoce el mapa. */
  coords: string;
  cost: number;
  affordable: boolean;
  current: boolean;
  isSave: boolean;
}

export interface ZaapView {
  kind: "zaap" | "zaapi";
  rows: readonly ZaapRow[];
  kamas: number;
  /** Mapa de un viaje sin respuesta; la lista debe bloquearse. */
  pending: number | null;
  error: string | null;
}

interface MapsFamily {
  m?: Record<string, { x?: number; y?: number; sa?: number }>;
  sa?: Record<string, { n?: string; a?: number }>;
  a?: Record<string, { n?: string }>;
}

/** `lang.maps.MA` (`assets-out/lang/<idioma>/maps.json`). */
function mapsOf(lang: LangData): MapsFamily | undefined {
  const maps = lang.maps;
  if (typeof maps !== "object" || maps === null) return undefined;
  const ma = (maps as { MA?: unknown }).MA;
  return typeof ma === "object" && ma !== null ? (ma as MapsFamily) : undefined;
}

interface Located {
  area: string;
  name: string;
  coords: string;
}

function locate(ma: MapsFamily | undefined, mapId: number): Located {
  const map = ma?.m?.[String(mapId)];
  if (map === undefined) {
    return { area: "", name: `Mapa ${mapId}`, coords: "" };
  }
  const sub = map.sa === undefined ? undefined : ma?.sa?.[String(map.sa)];
  const area = sub?.a === undefined ? undefined : ma?.a?.[String(sub.a)]?.n;
  const subName = sub?.n;
  const name =
    area !== undefined && subName !== undefined
      ? `${area} (${subName})`
      : (area ?? subName ?? `Mapa ${mapId}`);
  const coords =
    map.x !== undefined && map.y !== undefined ? `[${map.x}, ${map.y}]` : "";
  return { area: area ?? "", name, coords };
}

const compare = (a: string, b: string): number =>
  a.localeCompare(b, "es", { sensitivity: "base" });

/** Filas ordenadas por área y nombre (`es`, sin distinguir mayúsculas); `null` si no hay ventana. */
export function selectZaapView(
  state: SessionState,
  lang: LangData,
): ZaapView | null {
  const zaap = state.world.zaap;
  if (zaap === null) return null;
  const kamas = state.inventory.kamas;
  const ma = mapsOf(lang);
  const rows = zaap.entries
    .map((entry) => {
      const where = locate(ma, entry.mapId);
      const row: ZaapRow = {
        mapId: entry.mapId,
        name: where.name,
        coords: where.coords,
        cost: entry.cost,
        affordable: entry.cost <= kamas,
        current: entry.mapId === zaap.currentMapId,
        isSave: entry.mapId === zaap.saveMapId,
      };
      return { row, area: where.area };
    })
    .sort(
      (a, b) =>
        compare(a.area, b.area) ||
        compare(a.row.name, b.row.name) ||
        a.row.mapId - b.row.mapId,
    )
    .map((x) => x.row);
  return {
    kind: zaap.kind,
    rows,
    kamas,
    pending: zaap.pending,
    error: zaap.error,
  };
}
