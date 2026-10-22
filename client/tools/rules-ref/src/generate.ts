/**
 * rules-ref (sprint 17 T3b): tablas de referencia de LdV, zonas y terreno moderno generadas con el
 * Java REAL del servidor 1.8.102, no con un port.
 *
 * Compila `tools/rules-ref/java/area/map/RulesRef.java` (métodos puros copiados de
 * `Demonis/02-game/src`, con cita de fichero y líneas) junto con el original
 * `Demonis/02-game/src/area/map/ModernTerrainData.java`, lo ejecuta con `java` 21 y escribe:
 *   - `fixtures/rules/los-<mapa>.json`: matriz completa lanzador x destino (`T`/`F`/`N`) con el
 *     lanzador ocupado, otra con lanzador y destino ocupados, y trazas (`visited`) de pares al azar
 *     con ocupaciones intermedias al azar (semilla fija);
 *   - `fixtures/rules/zones-<mapa>.json`: `getCellListFromAreaString` para `P C X L T D O`, tamaños
 *     hasta 20, con la lista del servidor SIN deduplicar;
 *   - `fixtures/rules/terrain-<mapa>.json`: altura y caminable moderno de pelea de cada celda;
 *   - `fixtures/rules/terrain-digest.json`: `Arrays.hashCode` de cada mapa de `ModernTerrainData`.
 *
 * Mapas: 10000 (15x17, llano), 6731 (15x17, clásico con niveles y pendientes) y 31408 (15x21,
 * Frigost, terreno moderno). Salen de `fixtures/maps/<id>.json`.
 *
 *   pnpm exec tsx tools/rules-ref/src/generate.ts [--demonis <carpeta Demonis>]
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { decryptMapData } from "@dc/game-core/rules";

import { CLIENT_ROOT, demonisDir } from "./paths";

const HASH = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_";
const MAPS = [10000, 6731, 31408] as const;
const TRACE_CASES = 3000;
const ZONE_SIZES = [0, 1, 2, 3, 4, 5, 6, 8, 10, 13, 16, 20];
const GENERATOR = "tools/rules-ref/src/generate.ts (Java 1.8.102 compilado)";

interface MapFixture {
  id: number;
  date: string;
  width: number;
  height: number;
  keyHex: string;
  mapDataHex: string;
}

/** mulberry32: aleatorio reproducible. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function compile(demonis: string): string {
  const out = mkdtempSync(join(tmpdir(), "rules-ref-"));
  const r = spawnSync(
    "javac",
    [
      "-encoding",
      "UTF-8",
      "-d",
      out,
      join(
        CLIENT_ROOT,
        "tools",
        "rules-ref",
        "java",
        "area",
        "map",
        "RulesRef.java",
      ),
      join(demonis, "02-game", "src", "area", "map", "ModernTerrainData.java"),
    ],
    { encoding: "utf8" },
  );
  if (r.status !== 0) throw new Error(`javac: ${r.stderr}`);
  return out;
}

function runJava(classes: string, input: string): string[] {
  const r = spawnSync("java", ["-cp", classes, "area.map.RulesRef"], {
    input,
    encoding: "utf8",
    maxBuffer: 1 << 30,
  });
  if (r.status !== 0) throw new Error(`java: ${r.stderr}`);
  return r.stdout.split("\n").filter((l) => l !== "");
}

/**
 * El `mapData` en claro (`CryptManager.decryptMapData`, `common/CryptManager.java:136-156`), con
 * el descifrado del cliente, comprobado contra `sha1Plain` del fixture (sprint 11).
 */
function plainMapData(fx: MapFixture): string {
  return decryptMapData(fx.mapDataHex, fx.keyHex);
}

function loadFixture(id: number): MapFixture {
  return JSON.parse(
    readFileSync(join(CLIENT_ROOT, "fixtures", "maps", `${id}.json`), "utf8"),
  ) as MapFixture;
}

function header(fx: MapFixture, cellCount: number, admitted: boolean): string {
  return `"map": ${fx.id},\n"date": ${JSON.stringify(fx.date)},\n"width": ${fx.width},\n"height": ${fx.height},\n"cellCount": ${cellCount},\n"modernTerrain": ${admitted},\n"generator": ${JSON.stringify(GENERATOR)}`;
}

function mapLine(fx: MapFixture): string {
  return `M ${fx.id} ${fx.date} ${fx.width} ${fx.height} ${plainMapData(fx)}\n`;
}

function buildLos(classes: string, fx: MapFixture): string {
  const n = plainMapData(fx).length / 10;
  let input = mapLine(fx);
  for (const occTarget of [false, true]) {
    for (let from = 0; from < n; from++) {
      for (let to = 0; to < n; to++) {
        input += `L ${from} ${to} ${occTarget && to !== from ? `${from},${to}` : from}\n`;
      }
    }
  }
  const rand = rng(fx.id);
  const traces: { from: number; to: number; occupied: number[] }[] = [];
  for (let i = 0; i < TRACE_CASES; i++) {
    const from = Math.floor(rand() * n);
    const to = Math.floor(rand() * n);
    const occ = new Set([from]);
    const k = Math.floor(rand() * 9);
    for (let j = 0; j < k; j++) occ.add(Math.floor(rand() * n));
    if (rand() < 0.5) occ.add(to);
    const occupied = [...occ].sort((a, b) => a - b);
    traces.push({ from, to, occupied });
    input += `L ${from} ${to} ${occupied.join(",")}\n`;
  }
  const out = runJava(classes, input);
  const admitted = out[0] === "ok 1";
  let k = 1;
  const matrices: string[][] = [[], []];
  for (const m of matrices) {
    for (let from = 0; from < n; from++) {
      let row = "";
      for (let to = 0; to < n; to++) row += (out[k++] as string).charAt(0);
      m.push(row);
    }
  }
  const lines = traces.map((t) => {
    const [r, ...rest] = (out[k++] as string).split(" ");
    const visited = rest.map(Number);
    const visible = r === "T";
    return JSON.stringify({
      ...t,
      visible,
      blockedAt: visible ? null : (visited[visited.length - 1] ?? null),
      visited,
      ...(r === "N" ? { javaException: true } : {}),
    });
  });
  const rows = (m: string[]) => m.map((r) => JSON.stringify(r)).join(",\n");
  return `{\n${header(fx, n, admitted)},\n"note": "matrix[from][to]: T visible, F no, N NullPointerException en el Java. occupiedFrom: solo el lanzador ocupado; occupiedBoth: lanzador y destino. traces: pares al azar (semilla = id del mapa) con ocupaciones intermedias.",\n"occupiedFrom": [\n${rows(matrices[0] as string[])}\n],\n"occupiedBoth": [\n${rows(matrices[1] as string[])}\n],\n"traces": [\n${lines.join(",\n")}\n]\n}\n`;
}

function zoneCenters(fx: MapFixture, n: number): number[] {
  const w = fx.width;
  const set = new Set([
    0,
    1,
    w - 1,
    w,
    2 * w - 1,
    Math.floor(n / 2),
    n - w,
    n - 1,
    n - 2,
  ]);
  const rand = rng(fx.id + 1);
  while (set.size < 16) set.add(Math.floor(rand() * n));
  return [...set].sort((a, b) => a - b);
}

function buildZones(classes: string, fx: MapFixture): string {
  const n = plainMapData(fx).length / 10;
  const w = fx.width;
  const steps = [w, w - 1, -w, -(w - 1)];
  let input = mapLine(fx);
  const cases: { zone: string; center: number; origin: number }[] = [];
  for (const center of zoneCenters(fx, n)) {
    const aligned = new Set<number>([center, center + 1, center + 2 * w - 1]);
    for (const s of steps)
      for (const k of [1, 2, 5]) aligned.add(center - s * k);
    const origins = [...aligned]
      .filter((o) => o >= 0 && o < n)
      .sort((a, b) => a - b);
    for (const shape of "PCXLTDO") {
      for (const size of ZONE_SIZES) {
        const zone = `${shape}${HASH[size]}`;
        // Solo `L` y `T` dependen del lanzador.
        for (const origin of shape === "L" || shape === "T"
          ? origins
          : [center]) {
          cases.push({ zone, center, origin });
          input += `Z ${zone} ${center} ${origin}\n`;
        }
      }
    }
  }
  const out = runJava(classes, input);
  const lines = cases.map((c, i) => {
    const r = out[i + 1] as string;
    if (r === "N") return JSON.stringify({ ...c, targets: null });
    const raw = r.split(" ").slice(1);
    const targets = raw.filter((x) => x !== "n").map(Number);
    return JSON.stringify({ ...c, targets });
  });
  return `{\n${header(fx, n, out[0] === "ok 1")},\n"note": "targets: lista del servidor sin las celdas null y SIN deduplicar (Effect.java:301-302 no deduplica); null = NullPointerException en el Java (T sin alinear).",\n"cases": [\n${lines.join(",\n")}\n]\n}\n`;
}

function buildTerrain(classes: string, fx: MapFixture): string {
  const out = runJava(classes, `${mapLine(fx)}H\n`);
  const cells = (out[1] as string).split(" ").slice(1);
  const heights = cells.map((c) => Number(c.split(":")[0]));
  const fight = cells.map((c) => c.split(":")[1]).join("");
  return `{\n${header(fx, cells.length, out[0] === "ok 1")},\n"note": "heights: GameCase.height (Float) del mapa de pelea; fightWalkable: 1/0 terreno moderno, - sin él.",\n"heights": ${JSON.stringify(heights)},\n"fightWalkable": ${JSON.stringify(fight)}\n}\n`;
}

function buildDigest(classes: string): string {
  const out = runJava(classes, "D\n");
  const rows = out
    .filter((l) => l !== "end")
    .map((l) => {
      const [id, rev, hash] = l.split(" ");
      return JSON.stringify([Number(id), rev, Number(hash)]);
    });
  return `{\n"generator": ${JSON.stringify(GENERATOR)},\n"note": "[id, revisión, Arrays.hashCode(suelo, flags, ...)] de cada mapa de ModernTerrainData.java",\n"maps": [\n${rows.join(",\n")}\n]\n}\n`;
}

function main(): void {
  const demonis = demonisDir(process.argv.slice(2));
  const classes = compile(demonis);
  try {
    const dir = join(CLIENT_ROOT, "fixtures", "rules");
    const written: string[] = [];
    const write = (name: string, text: string) => {
      writeFileSync(join(dir, name), text);
      written.push(`${name} ${(text.length / 1024).toFixed(0)} KB`);
    };
    for (const id of MAPS) {
      const fx = loadFixture(id);
      write(`los-${id}.json`, buildLos(classes, fx));
      write(`zones-${id}.json`, buildZones(classes, fx));
      if (fx.width === 15 && fx.height === 21) {
        write(`terrain-${id}.json`, buildTerrain(classes, fx));
      }
    }
    write("terrain-digest.json", buildDigest(classes));
    process.stdout.write(`${written.join("\n")}\n`);
  } finally {
    rmSync(classes, { recursive: true, force: true });
  }
}

main();
