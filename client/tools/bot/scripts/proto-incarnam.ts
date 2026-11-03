/**
 * proto-incarnam [--dump <demonis_game.sql>] [--assets <assets-out>] (prueba de continuidad visual,
 * 3-nov-2026; adelanta el T4 del sprint 38 solo en Incarnam).
 *
 * Escribe `<assets-out>/proto/incarnam.json` con los mapas exteriores de Incarnam (área 45 del lang
 * `maps`) ya descifrados, para que el cliente dibuje los vecinos del mapa actual sin servidor nuevo:
 *
 * ```
 * { maps: { [id]: { x, y, width, height, backgroundId, mapData } }, grid: { "x,y": id } }
 * ```
 *
 * `grid` elige un mapa por casilla: el exterior de id más bajo (varias casillas tienen cuevas y
 * mazmorras con las mismas coordenadas). Se ejecuta con tsx:
 * `pnpm exec tsx tools/bot/scripts/proto-incarnam.ts`.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { decryptMapData } from "@dc/game-core/rules";

import { readFromDump } from "./export-map-fixtures";

const AREA_INCARNAM = 45;

interface LangMaps {
  MA: {
    m: Record<string, { x: number; y: number; sa: number }>;
    sa: Record<string, { n: string; a: number }>;
  };
}

export interface ProtoMap {
  x: number;
  y: number;
  width: number;
  height: number;
  backgroundId: number;
  mapData: string;
}

export interface ProtoFile {
  maps: Record<string, ProtoMap>;
  grid: Record<string, number>;
}

export async function main(argv: readonly string[]): Promise<number> {
  const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
  const arg = (name: string, fallback: string): string => {
    const i = argv.indexOf(name);
    return (i >= 0 ? argv[i + 1] : undefined) ?? fallback;
  };
  const dump = arg(
    "--dump",
    join(root, "../Demonis/00-kit/db-1.43.7/demonis_game.sql"),
  );
  const assets = arg("--assets", join(root, "assets-out"));

  const lang = JSON.parse(
    readFileSync(join(assets, "lang/es/maps.json"), "utf8"),
  ) as LangMaps;
  const files = new Map<number, string>();
  for (const f of readdirSync(join(assets, "maps"))) {
    const id = Number(f.split("_")[0]);
    if (Number.isInteger(id)) files.set(id, f);
  }

  const candidates: Array<{
    id: number;
    x: number;
    y: number;
    backgroundId: number;
  }> = [];
  for (const [key, pos] of Object.entries(lang.MA.m)) {
    if (lang.MA.sa[pos.sa]?.a !== AREA_INCARNAM) continue;
    const id = Number(key);
    const file = files.get(id);
    if (file === undefined) continue;
    const header = JSON.parse(
      readFileSync(join(assets, "maps", file), "utf8"),
    ) as { outdoor?: boolean; backgroundNum?: number };
    if (header.outdoor !== true) continue;
    candidates.push({
      id,
      x: pos.x,
      y: pos.y,
      backgroundId: header.backgroundNum ?? 0,
    });
  }

  const rows = await readFromDump(
    dump,
    candidates.map((c) => c.id),
  );
  const out: ProtoFile = { maps: {}, grid: {} };
  for (const c of candidates.sort((a, b) => a.id - b.id)) {
    const row = rows.get(c.id);
    if (row === undefined) continue;
    out.maps[c.id] = {
      x: c.x,
      y: c.y,
      width: row.width,
      height: row.height,
      backgroundId: c.backgroundId,
      mapData: decryptMapData(row.mapDataHex, row.keyHex),
    };
    out.grid[`${c.x},${c.y}`] ??= c.id;
  }

  const target = join(assets, "proto/incarnam.json");
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, JSON.stringify(out));
  console.log(
    `${Object.keys(out.maps).length} mapas exteriores, ${Object.keys(out.grid).length} casillas -> ${target}`,
  );
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (error: unknown) => {
      console.error(error);
      process.exit(1);
    },
  );
}
