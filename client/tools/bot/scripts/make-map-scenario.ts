/**
 * make-map-scenario <mapId> [--bg <id>] [--gdf <celda;frame;interactivo>[,...]] [--animated <n>]
 *                  [--out <ruta.jsonl>]  (sprint 12, T7)
 *
 * Escribe un escenario de modo réplica (formato C9) mínimo para ver un mapa de `fixtures/maps/` en
 * la app: login, elección de servidor y personaje, `GDM` corto, `GDM` completo (ya descifrado, como
 * lo manda el servidor), `GDF` y `GDK`, sin actores. Las líneas `out` son las que mandaría el
 * cliente (la réplica acepta cualquier envío). Se usa con
 * `pnpm dev -- --replay=fixtures/scenarios/map-7411.jsonl`.
 *
 * `--animated <n>` sustituye el objeto de capa 2 de `n` celdas por objetos animados reales (los de
 * `tools/world-review`), para medir los 60 fps con 15 objetos animados en la app.
 *
 * Los campos del `GDM` que `fixtures/maps/` no guarda (música, ambiente, exterior, capacidades)
 * van a 0: no cambian el dibujo. Se ejecuta con tsx:
 * `pnpm exec tsx tools/bot/scripts/make-map-scenario.ts 7411 --bg 71 --gdf 297;1;1 --out ...`
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { decryptMapData, HASH } from "@dc/game-core/rules";
import type { FixtureRecord } from "@dc/protocol";
import { serializeRecord } from "@dc/protocol";

const POLICY =
  '<?xml version="1.0"?><cross-domain-policy><allow-access-from domain="*" to-ports="*" /></cross-domain-policy>';
const KEY = "abcdefghijklmnopqrstuvwxyzabcdef";

/** Objetos de capa 2 animados reales (`anim_loop` y `anim_child` de muchos frames). */
const ANIMATED_IDS = [26, 242, 448, 591, 208, 563, 210, 564];

interface MapFixture {
  id: number;
  date: string;
  width: number;
  height: number;
  keyHex: string;
  mapDataHex: string;
}

export interface ScenarioOptions {
  backgroundId: number;
  gdf: string[];
  animated: number;
}

/** Cambia el objeto de capa 2 de la celda (bits de `CryptManager.java:78-118`). */
function setObject2(cell: string, num: number): string {
  const idx = [...cell].map((ch) => HASH.indexOf(ch));
  if (idx.length !== 10 || idx.some((v) => v < 0))
    throw new Error("celda inválida");
  const b = idx as number[];
  b[0] = (b[0] as number) & ~2;
  // Sin volteo (4) ni interactividad (2); bit alto del número (1) a 0 (los ids son < 4096).
  b[7] = (b[7] as number) & ~(4 | 2 | 1);
  b[8] = num >> 6;
  b[9] = num & 63;
  return b.map((v) => HASH[v]).join("");
}

export function withAnimatedObjects(plain: string, count: number): string {
  const cells: string[] = [];
  for (let i = 0; i < plain.length; i += 10) cells.push(plain.slice(i, i + 10));
  let placed = 0;
  for (let id = 40; id < cells.length && placed < count; id += 23) {
    const cell = cells[id] as string;
    // Bit 5 de b0 = celda activa.
    if ((HASH.indexOf(cell[0] as string) & 0x20) === 0) continue;
    cells[id] = setObject2(
      cell,
      ANIMATED_IDS[placed % ANIMATED_IDS.length] as number,
    );
    placed++;
  }
  return cells.join("");
}

export function buildScenario(
  map: MapFixture,
  options: ScenarioOptions,
): FixtureRecord[] {
  let plain = decryptMapData(map.mapDataHex, map.keyHex);
  if (options.animated > 0)
    plain = withAnimatedObjects(plain, options.animated);
  const records: FixtureRecord[] = [];
  let t = 0;
  const add = (
    dir: "in" | "out",
    ch: "login" | "game",
    line: string,
    dt = 12,
  ): void => {
    t += dt;
    records.push({ t, dir, s: "h1", ch, line });
  };
  add("in", "login", POLICY, 0);
  add("in", "login", `HC${KEY}`);
  add("out", "login", "1.43.7e|es");
  add("out", "login", "replay");
  add("out", "login", "#1<REDACTED>");
  add("out", "login", "Af");
  add("in", "login", "Af0|0|0|1|-1");
  add("in", "login", "AdReplay");
  add("in", "login", "Ac0");
  add("in", "login", "AH1;0;110;1|2;1;110;1");
  add("in", "login", "AlK1");
  add("in", "login", "AQDOFUS?");
  add("out", "login", "Ax");
  add("in", "login", "AxK86400000|2,1");
  add("out", "login", "AX2");
  add("in", "login", "AYK127.0.0.1:15555;17");
  add("in", "game", POLICY, 0);
  add("in", "game", "HG");
  add("out", "game", "AT17");
  add("in", "game", "ATK0");
  add("out", "game", "AV");
  add("out", "game", "Ages");
  add("out", "game", "AL");
  add("in", "game", "AV0");
  add("in", "game", "ALK86400000|1|38;Dcuno;1;80;-1;-1;-1;,,,,;0;2;0");
  add("out", "game", "AS38");
  add("in", "game", "ASK|38|Dcuno|1|8|0|80|-1|-1|-1|");
  add("out", "game", "YSS1");
  add("out", "game", "GC1");
  add("in", "game", "GCK|1|Dcuno");
  add("in", "game", `GDM|${map.id}|${map.date}|${map.keyHex}`);
  add("out", "game", "GD");
  add(
    "in",
    "game",
    [
      "GDM",
      map.id,
      map.date,
      "",
      map.width,
      map.height,
      options.backgroundId,
      0,
      0,
      0,
      0,
      plain,
      1,
    ].join("|"),
  );
  add("out", "game", "GI");
  add("in", "game", `GDF${options.gdf.map((e) => `|${e}`).join("")}`);
  add("in", "game", "fC0");
  add("in", "game", "GDK");
  return records;
}

function main(argv: string[]): void {
  const mapId = Number(argv[0]);
  if (!Number.isInteger(mapId)) throw new Error("falta el id del mapa");
  const flag = (name: string): string | undefined => {
    const at = argv.indexOf(name);
    return at === -1 ? undefined : argv[at + 1];
  };
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
  const map = JSON.parse(
    readFileSync(resolve(root, `fixtures/maps/${mapId}.json`), "utf8"),
  ) as MapFixture;
  const records = buildScenario(map, {
    backgroundId: Number(flag("--bg") ?? "0"),
    gdf: (flag("--gdf") ?? "").split(",").filter((e) => e !== ""),
    animated: Number(flag("--animated") ?? "0"),
  });
  const out = resolve(
    flag("--out") ?? resolve(root, `fixtures/scenarios/map-${mapId}.jsonl`),
  );
  writeFileSync(out, `${records.map(serializeRecord).join("\n")}\n`, "utf8");
  process.stdout.write(`${records.length} registros en ${out}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}
