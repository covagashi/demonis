/**
 * Carga de `fixtures/maps/<id>.json` (sprint 11 T1) con `import.meta.glob`: game-core no depende
 * de `@types/node`, así que los tests no usan `node:fs`.
 */

import type { CellData } from "../../src/rules";
import {
  applyModernTerrain,
  decodeMapData,
  decryptMapData,
} from "../../src/rules";

export interface MapFixture {
  id: number;
  date: string;
  width: number;
  height: number;
  keyHex: string;
  mapDataHex: string;
  places: string;
  sha1Plain: string;
}

const raw = import.meta.glob("../../../../fixtures/maps/*.json", {
  query: "?raw",
  import: "default",
  eager: true,
});

export function loadMapFixture(id: number): MapFixture {
  const entry = Object.entries(raw).find(([p]) => p.endsWith(`/${id}.json`));
  if (entry === undefined) {
    throw new Error(
      `falta fixtures/maps/${id}.json: pnpm exec tsx tools/bot/scripts/export-map-fixtures.ts ${id} --dump ../Demonis/00-kit/db-1.43.7/demonis_game.sql`,
    );
  }
  return JSON.parse(String(entry[1])) as MapFixture;
}

export function plainOf(id: number): string {
  const fx = loadMapFixture(id);
  return decryptMapData(fx.mapDataHex, fx.keyHex);
}

/** Celdas como las deja `buildMapState`: con el terreno moderno de la 1.8.102 si el mapa lo admite. */
export function cellsOf(id: number): CellData[] {
  const fx = loadMapFixture(id);
  return applyModernTerrain(decodeMapData(plainOf(id)), {
    mapId: fx.id,
    date: fx.date,
    width: fx.width,
    height: fx.height,
  });
}

export async function sha1Hex(text: string): Promise<string> {
  const bytes = Uint8Array.from(text, (c) => c.charCodeAt(0) & 0xff);
  const digest = await crypto.subtle.digest("SHA-1", bytes);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
