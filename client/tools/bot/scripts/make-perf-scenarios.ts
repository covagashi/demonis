/**
 * make-perf-scenarios (sprint 32, T6): escenarios de réplica del banco de rendimiento, en
 * `fixtures/scenarios/` (formato C9). Sintéticos (SINTÉTICO: formatos de `fight-pvm.jsonl` y del
 * sprint 13), deterministas y sin servidor:
 *
 * - `perf-map-busy`: pelea en el mapa 10000 con 20 luchadores vivos y tres hechizos distintos
 *   (gfx 103, 109 y 806) lanzados a la vez cada 1,5 s durante 100 s. Es el presupuesto de A §9.10
 *   («20 sprites animados y 3 hechizos a la vez»): los hechizos solo se dibujan dentro de una pelea
 *   (`selectFightFx`), así que el «mapa ocupado» es una pelea de 20 luchadores.
 * - `perf-fight-16`: pelea de 16 luchadores (8 jugadores y 8 monstruos) con un turno cada 1,2 s y
 *   un hechizo por turno (la rotación de gfx 103, 109 y 806), 100 s.
 * - `perf-map-20`: exploración del mapa 10000 con 20 actores animados y sin pelea (referencia sin
 *   hechizos; `perf-heroes-8` no es un escenario, usa Demonis real).
 *
 * `pnpm exec tsx tools/bot/scripts/make-perf-scenarios.ts` los regenera. Los lee `pnpm perf`.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { decodeMapData, decryptMapData } from "@dc/game-core/rules";
import type { FixtureRecord } from "@dc/protocol";
import { serializeRecord } from "@dc/protocol";

import { syntheticLines } from "../../world-review/src/synthetic";
import { buildScenario } from "./make-map-scenario";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../..");
const MAP = 10000;
const BACKGROUND = 341;
/** Duración de la parte viva de cada escenario (la medida son 60 s tras un calentamiento). */
const LIVE_MS = 100_000;
const SPELL_GFX = [103, 109, 806] as const;

interface MapFixture {
  id: number;
  date: string;
  width: number;
  height: number;
  keyHex: string;
  mapDataHex: string;
}

function loadMap(): MapFixture {
  return JSON.parse(
    readFileSync(resolve(root, `fixtures/maps/${MAP}.json`), "utf8"),
  ) as MapFixture;
}

/** Celdas caminables sin objeto de capa 2, repartidas (1 de cada 3 primero). */
function walkableCells(map: MapFixture): number[] {
  const cells = decodeMapData(decryptMapData(map.mapDataHex, map.keyHex));
  const walkable: number[] = [];
  cells.forEach((c, i) => {
    if (c.active === 1 && c.movement > 1 && c.layerObject2Num === 0) {
      walkable.push(i);
    }
  });
  return [
    ...walkable.filter((_, i) => i % 3 === 0),
    ...walkable.filter((_, i) => i % 3 !== 0),
  ];
}

class Writer {
  readonly records: FixtureRecord[];
  private clock: number;
  constructor(base: FixtureRecord[]) {
    this.records = base;
    this.clock = base.at(-1)?.t ?? 0;
  }
  get now(): number {
    return this.clock;
  }
  at(t: number): void {
    this.clock = Math.max(this.clock, t);
  }
  in(line: string, dt = 1): void {
    this.clock += dt;
    this.records.push({
      t: this.clock,
      dir: "in",
      s: "h1",
      ch: "game",
      line,
    });
  }
  out(line: string): void {
    this.records.push({
      t: this.clock,
      dir: "out",
      s: "h1",
      ch: "game",
      line,
    });
  }
}

interface Fighter {
  id: number;
  cell: number;
  team: 0 | 1;
}

const PLAYER_ID = 38;

function playerEntry(f: Fighter, i: number): string {
  const color = (0x204080 + i * 0x0a1f37) & 0xffffff;
  const gfx = [10, 11, 20, 21, 30, 31, 40, 41][i % 8] as number;
  return `+${f.cell};${(i % 4) * 2 + 1};0;${f.id};Heroe${i};${Math.floor(gfx / 10)};${gfx}^100;${gfx % 10};7;0,0,0,45;${color.toString(16)};-1;-1;,,,,;80;6;3;0;0;0;0;0;0;0;0;;`;
}

function monsterEntry(f: Fighter, i: number): string {
  const gfx = [1563, 1108, 1001, 1003][i % 4] as number;
  return `+${f.cell};${(i % 4) * 2 + 1};0;${f.id};31;-2;${gfx}^100;1;-1;-1;-1;0,0,0,0;10;4;2;1;5;5;-9;-9;5;3;1`;
}

/** Pelea de `count` luchadores (mitad y mitad) sobre el mapa 10000; devuelve los luchadores. */
function startFight(w: Writer, cells: number[], count: number): Fighter[] {
  w.in(
    `GM|+400;7;0;${PLAYER_ID};Dcuno;8;80^100;0;0,0,0,45;-1;-1;-1;,,,,;0;;;;;0;;0;`,
    300,
  );
  w.in("YAM|", 300);
  w.out("YAC");
  w.in("GJK2|0|1|0|45000|4", 400);
  w.in("GDF|");
  w.in("GPaObscjc2e4fKgjgugOgT|aPa1cOc1dHeeene3gmgW|0");
  w.in("ILF0");
  const half = count / 2;
  const fighters: Fighter[] = [];
  for (let i = 0; i < count; i++) {
    const team = i < half ? 0 : 1;
    const index = team === 0 ? i : i - half;
    fighters.push({
      id: team === 0 ? (index === 0 ? PLAYER_ID : 1000 + index) : -(index + 1),
      cell: cells[(i * 7) % cells.length] as number,
      team,
    });
  }
  const unique = new Set(fighters.map((f) => f.cell));
  if (unique.size !== fighters.length) {
    throw new Error("celdas repetidas en la pelea sintética");
  }
  w.in(
    `GM|${fighters
      .map((f, i) => (f.team === 0 ? playerEntry(f, i) : monsterEntry(f, i)))
      .join("|")}`,
  );
  w.out("Gp40");
  w.in(`GIC|${fighters.map((f) => `${f.id};${f.cell};${f.team}`).join("|")}|`);
  w.out("GR1");
  w.in("FC");
  w.in("GS", 40);
  w.in(`GTL|${fighters.map((f) => f.id).join("|")}`);
  return fighters;
}

function turnMeta(fighters: Fighter[]): string {
  return `GTM|${fighters.map((f) => `${f.id};0;${f.team === 0 ? 80 : 10};6;3;${f.cell};;${f.team === 0 ? 80 : 10}`).join("|")}`;
}

function cast(
  w: Writer,
  caster: Fighter,
  target: Fighter,
  gfx: number,
  damage: number,
): void {
  w.in(`GA;300;${caster.id};141,${target.cell},${gfx},1,21,2,1`);
  w.in(`GA;100;${caster.id};${target.id},-${damage},1`);
  w.in(`GA;102;${caster.id};${caster.id},-0`);
  w.in(`GAF0|${caster.id}`);
}

function perfMapBusy(map: MapFixture, cells: number[]): FixtureRecord[] {
  const base = buildScenario(map, {
    backgroundId: BACKGROUND,
    gdf: [],
    animated: 0,
  });
  const w = new Writer(base);
  const fighters = startFight(w, cells, 20);
  w.in(turnMeta(fighters));
  const t0 = w.now;
  let round = 0;
  let serial = 1;
  while (w.now - t0 < LIVE_MS) {
    const stamp = t0 + round * 1500;
    w.at(stamp);
    const caster = fighters[round % fighters.length] as Fighter;
    w.in(`GTS${caster.id}|60000|${serial++}`);
    // Tres lanzamientos en el mismo instante: tres hechizos distintos a la vez.
    for (let k = 0; k < 3; k++) {
      const c = fighters[(round * 3 + k) % fighters.length] as Fighter;
      const target = fighters[
        (round * 3 + k + 10) % fighters.length
      ] as Fighter;
      w.records.push({
        t: w.now,
        dir: "in",
        s: "h1",
        ch: "game",
        line: `GA;300;${c.id};141,${target.cell},${SPELL_GFX[k]},1,21,2,1`,
      });
    }
    w.in(`GA;100;${caster.id};${caster.id},-1,1`, 600);
    w.in(`GTF${caster.id}`, 100);
    round++;
  }
  return w.records;
}

function perfFight16(map: MapFixture, cells: number[]): FixtureRecord[] {
  const base = buildScenario(map, {
    backgroundId: BACKGROUND,
    gdf: [],
    animated: 0,
  });
  const w = new Writer(base);
  const fighters = startFight(w, cells, 16);
  w.in(turnMeta(fighters));
  const t0 = w.now;
  let turn = 0;
  while (w.now - t0 < LIVE_MS) {
    w.at(t0 + turn * 1200);
    const caster = fighters[turn % fighters.length] as Fighter;
    const target = fighters[(turn + 8) % fighters.length] as Fighter;
    w.in(`GTS${caster.id}|60000|${turn + 1}`);
    w.in(`GAS${caster.id}`, 40);
    cast(w, caster, target, SPELL_GFX[turn % 3] as number, 1);
    w.in(`GTF${caster.id}`, 900);
    w.in(`GTR${caster.id}`);
    w.in(turnMeta(fighters));
    turn++;
  }
  return w.records;
}

function perfMap20(map: MapFixture, cells: number[]): FixtureRecord[] {
  const records = buildScenario(map, {
    backgroundId: BACKGROUND,
    gdf: [],
    animated: 0,
  });
  const last = records.at(-1)?.t ?? 0;
  for (const [i, line] of syntheticLines(cells, 20).entries()) {
    records.push({
      t: last + 12 * (i + 1),
      dir: "in",
      s: "h1",
      ch: "game",
      line,
    });
  }
  // Cola para que la réplica no termine antes de la medida.
  records.push({
    t: last + LIVE_MS,
    dir: "in",
    s: "h1",
    ch: "game",
    line: "BN",
  });
  return records;
}

function write(name: string, records: FixtureRecord[]): void {
  const file = resolve(root, `fixtures/scenarios/${name}.jsonl`);
  writeFileSync(file, `${records.map(serializeRecord).join("\n")}\n`, "utf8");
  process.stdout.write(`${name}: ${records.length} registros en ${file}\n`);
}

function main(): void {
  const map = loadMap();
  const cells = walkableCells(map);
  write("perf-map-busy", perfMapBusy(map, cells));
  write("perf-fight-16", perfFight16(map, cells));
  write("perf-map-20", perfMap20(map, cells));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
