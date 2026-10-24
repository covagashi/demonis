/**
 * record-sprint27 [--no-restore] [--snap-file=<ruta>]  (sprint 27, T1)
 *
 * Graba con el bot contra Demonis REAL (docker) las capturas del comando `.succes` y de los paquetes
 * `ZHA|*` en formato C9 anonimizado. No hay cliente Flash (paso 4 del sprint pendiente): se envía en
 * crudo `BM*|.succes …|` con `|` final (opción provisional de la pregunta abierta 3). `dctest1`/Dcuno (MJ)
 * es el único personaje y todo ocurre en una sola sesión:
 *
 *   setup      nivel 100 (para que `Débutant` quede terminado); no se graba
 *   open       `.succes`
 *   category   `.succes 0 1 0` y `.succes 0 0 7`
 *   search     `.succes 0 0 0 niveau`
 *   detail     `.succes voir 3`
 *   rewards    `.succes recompenses`
 *   pinned     `.succes suivis 3,12`
 *   claim      `.succes recuperer <primer id de ZHA|R>`
 *   antiflood  dos `.succes` a 100 ms
 *
 * El escenario `sprint27-achievements` reúne la entrada al mundo y open, category, search, detail y rewards.
 *
 * Se ejecuta desde `client/`: `pnpm exec tsx tools/bot/scripts/record-sprint27.ts`. Requiere el Docker
 * de `server/` levantado. Foto y restauración del personaje con `worldSnapshot`.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";

import { admin } from "../src/flows/admin";
import {
  restoreWorld,
  snapshotWorld,
  type WorldSnapshot,
} from "../src/flows/worldSnapshot";
import type { BotSession } from "../src/session";
import {
  closeTeam,
  dump,
  entries,
  type LineEntry,
  openTeam,
  sendBM,
  sleep,
  type Team,
} from "./sprint20-lib";

const NAMES = ["Dcuno"] as const;
/** Más de 500 ms (antiflood del canal `*`) entre mensajes. */
const GAP = 700;

const summary: string[] = [];
const notes: string[] = [];

function note(msg: string): void {
  notes.push(msg);
  console.log(`NOTA ${msg}`);
}

function saved(r: { file: string; lines: number; inLines: number }): void {
  summary.push(`${r.file}: ${r.lines} líneas (${r.inLines} in)`);
  console.log(`GRABADO ${r.file} ${r.lines} líneas (${r.inLines} in)`);
  if (r.inLines === 0) throw new Error(`${r.file}: sin líneas in`);
}

function show(t: Team, label: string, since: number, bs: BotSession): void {
  console.log(`${label}:`);
  for (const e of entries(t, since, [bs])) {
    console.log(`   ${e.dir === "in" ? "<" : ">"} ${e.line.slice(0, 500)}`);
  }
}

/** Envía `.succes <args>` y espera a que llegue lo que el servidor responda. */
async function succes(t: Team, args: string, gap = GAP): Promise<number> {
  const mark = t.h.log.mark();
  sendBM(t.a, args === "" ? ".succes" : `.succes ${args}`);
  await sleep(t.h, gap);
  return mark;
}

const rel = (name: string): string =>
  `golden/demonis/achievements-${name}.jsonl`;

async function main(t: Team): Promise<void> {
  console.log("=== setup");
  const setupStart = t.h.log.mark();
  await admin(t.a, "LEVEL 100", { quietMs: 500 });
  await sleep(t.h, 1500);

  console.log("=== open");
  const openM = await succes(t, "", 1200);
  show(t, "open", openM, t.a);
  saved(dump(t, openM, [t.a], rel("open")));

  console.log("=== category");
  const catM = await succes(t, "0 1 0", 1200);
  await succes(t, "0 0 7", 1200);
  const catEnd = t.h.log.mark();
  show(t, "category", catM, t.a);
  saved(dump(t, catM, [t.a], rel("category")));

  console.log("=== search");
  const searchM = await succes(t, "0 0 0 niveau", 1200);
  show(t, "search", searchM, t.a);
  saved(dump(t, searchM, [t.a], rel("search")));

  console.log("=== detail");
  const detM = await succes(t, "voir 3");
  show(t, "detail", detM, t.a);
  saved(dump(t, detM, [t.a], rel("detail")));

  console.log("=== rewards");
  const rewM = await succes(t, "recompenses");
  show(t, "rewards", rewM, t.a);
  const rewEnd = t.h.log.mark();
  saved(dump(t, rewM, [t.a], rel("rewards")));

  console.log("=== pinned");
  const pinM = await succes(t, "suivis 3,12");
  show(t, "pinned", pinM, t.a);
  saved(dump(t, pinM, [t.a], rel("pinned")));

  console.log("=== claim");
  const rewardLine = entries(t, rewM, [t.a], "in").find((e) =>
    e.line.startsWith("ZHA|R|"),
  );
  const entry = rewardLine?.line
    .split("|")
    .slice(4)
    .find((p) => /^\d+;/.test(p));
  const first = entry?.split(";")[0];
  if (first === undefined || !/^\d+$/.test(first)) {
    note("ZHA|R sin entradas: no se pudo reclamar");
    throw new Error("sin logros reclamables");
  }
  note(`logro reclamado: id ${first}`);
  const claimM = await succes(t, `recuperer ${first}`, 1500);
  show(t, "claim", claimM, t.a);
  saved(dump(t, claimM, [t.a], rel("claim")));

  console.log("=== antiflood");
  await sleep(t.h, 1500);
  const afM = t.h.log.mark();
  sendBM(t.a, ".succes");
  await sleep(t.h, 100);
  sendBM(t.a, ".succes");
  await sleep(t.h, 1500);
  show(t, "antiflood", afM, t.a);
  saved(dump(t, afM, [t.a], rel("antiflood")));

  // Escenario: entrada al mundo + open + category + search + detail + rewards (sin la consola de admin).
  const ranges: [number, number][] = [
    [0, setupStart],
    [openM, rewEnd],
  ];
  void catEnd;
  saved(
    dump(t, 0, [t.a], "scenarios/sprint27-achievements.jsonl", {
      filter: (e: LineEntry) =>
        ranges.some(([a, b]) => e.seq >= a && e.seq < b),
    }),
  );
}

async function restore(snap: WorldSnapshot): Promise<void> {
  await new Promise((r) => setTimeout(r, 4000));
  const r = await restoreWorld(snap);
  console.log(`restauración: cambió=${r.changed} ${r.ms} ms`);
}

const args = process.argv.slice(2);
const noRestore = args.includes("--no-restore");
const snapFile = args.find((a) => a.startsWith("--snap-file="))?.slice(12);

async function takeSnapshot(): Promise<WorldSnapshot> {
  if (snapFile !== undefined && existsSync(snapFile)) {
    return JSON.parse(readFileSync(snapFile, "utf8")) as WorldSnapshot;
  }
  const fresh = await snapshotWorld(NAMES);
  if (snapFile !== undefined) writeFileSync(snapFile, JSON.stringify(fresh));
  return fresh;
}

{
  const snap = await takeSnapshot();
  let failed: unknown = null;
  let team: Team | null = null;
  try {
    team = await openTeam({ accounts: 1, heroes: false });
    await main(team);
  } catch (err) {
    failed = err;
    console.error(`FALLO: ${(err as Error).stack ?? err}`);
  } finally {
    if (team !== null) await closeTeam(team);
    if (noRestore) console.log("restauración omitida (--no-restore)");
    else await restore(snap);
  }
  console.log("--- resumen");
  for (const s of summary) console.log(s);
  for (const n of notes) console.log(`NOTA ${n}`);
  if (failed !== null) process.exitCode = 1;
}
