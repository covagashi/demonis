/**
 * record-sprint28 [--no-restore] [--snap-file=<ruta>]  (sprint 28, T1)
 *
 * Graba con el bot contra Demonis REAL (docker) las capturas de doble clase (`YDQ/YDS/YDR` y `YDC`), Prestigio
 * (`YPR|OPEN`, `YPR|STATE`, `ZPR|S`, `ZPR|C`) y equipamientos rápidos (`xE/xS/xL/xD`, `xC`, `Os`, `OrA`, `OrM`)
 * en formato C9 anonimizado. Sin cliente Flash (paso 5 pendiente). Solo `dctest1`/Dcuno es MJ, así que todo se
 * hace con él (el paso 2 del sprint pedía `dctest7`: sin permisos de admin no puede subir de nivel):
 *
 *   sesión 1  LEVEL 200 (no se graba), doble clase, Prestigio, ciclo de conjuntos, errores, pelea (xL0 en combate),
 *             y deja creado el conjunto 1 (`xE1|3|Otro` + `xS1`)
 *   sesión 2  reconexión: ráfaga de entrada (`xC1`, `Os1`), `YDQ` y `YPR|OPEN` para el escenario; `xD1`
 *
 * Se ejecuta desde `client/`: `pnpm exec tsx tools/bot/scripts/record-sprint28.ts`. Requiere el Docker de
 * `server/` levantado. Foto y restauración del personaje con `worldSnapshot`.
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
  openTeam,
  send,
  sleep,
  type Team,
} from "./sprint20-lib";

const NAMES = ["Dcuno"] as const;
const GAP = 900;
const RING = 2469;
const SPAWN = "31,2,2";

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
    console.log(`   ${e.dir === "in" ? "<" : ">"} ${e.line.slice(0, 600)}`);
  }
}

/** Manda una línea cruda y espera `gap` ms. */
async function cmd(t: Team, line: string, gap = GAP): Promise<void> {
  send(t, t.a, line);
  await sleep(t.h, gap);
}

async function fightStep(t: Team): Promise<boolean> {
  const gm = t.a;
  const before = new Set(gm.state.actors.keys());
  await admin(gm, `SPAWN ${SPAWN}`, { quietMs: 500 });
  await gm.waitForState(
    (s) =>
      [...s.actors.values()].some(
        (x) => x.kind === "monsterGroup" && !before.has(x.id),
      ),
    { timeoutMs: 5000 },
  );
  const group = [...gm.state.actors.values()].find(
    (x) => x.kind === "monsterGroup" && !before.has(x.id),
  );
  if (group === undefined) return false;
  const r = gm.do({ type: "attackGroup", groupId: group.id });
  if (!r.ok) return false;
  await gm.waitForState(
    (s) => s.fight?.phase === "placement" && s.fight.myTeam !== null,
    { timeoutMs: 10_000 },
  );
  const fight = gm.state.fight;
  const mine = fight?.placementCells[fight.myTeam ?? 0] ?? [];
  const occupied = new Set(
    [...(fight?.fighters.values() ?? [])].map((f) => f.cell),
  );
  const free = mine.find((c) => !occupied.has(c));
  if (free !== undefined) gm.do({ type: "fightPlace", cell: free });
  await sleep(t.h, 500);
  gm.do({ type: "fightReady", ready: true });
  await gm.waitForState((s) => s.fight?.phase === "active", {
    timeoutMs: 10_000,
  });
  return true;
}

async function endFight(t: Team): Promise<void> {
  const gm = t.a;
  const mark = gm.mark();
  await admin(gm, "ENDFIGHT 1", { quietMs: 300 });
  await gm.waitForPacket("fight.end", { since: mark, timeoutMs: 10_000 });
  await gm.waitForState(
    (s) => s.phase === "world" && s.fight === null && s.map?.loaded === true,
    { timeoutMs: 15_000 },
  );
  await sleep(t.h, 500);
}

async function session1(t: Team): Promise<void> {
  console.log("=== setup");
  await admin(t.a, "LEVEL 200", { quietMs: 500 });
  await sleep(t.h, 1500);
  // Un anillo equipado para que `xS`/`xL` tengan contenido.
  await admin(t.a, `ITEM ${RING} 1`, { quietMs: 500 });
  await sleep(t.h, 1000);
  const hat = [...t.a.state.inventory.items.values()].find(
    (i) => i.templateId === RING,
  );
  if (hat === undefined) {
    note("sin anillo: los conjuntos se guardan vacíos");
  } else {
    const m = t.a.mark();
    send(t, t.a, `OM${hat.guid}|2`);
    await sleep(t.h, 1200);
    show(t, "equip ring", m, t.a);
  }

  console.log("=== dualclass");
  {
    const m0 = t.h.log.mark();
    send(t, t.a, "YDQ");
    await sleep(t.h, 1200);
    const ydc0 = entries(t, m0, [t.a], "in").find((e) =>
      e.line.startsWith("YDC|"),
    );
    note(`YDQ inicial: ${ydc0?.line ?? "sin YDC"}`);
    const sec = ydc0?.line.split("|")[2];
    if (sec !== undefined && sec !== "0") {
      note(`secundaria inicial ${sec}: se empieza con YDR`);
      await cmd(t, "YDR", 1500);
    }
  }
  const dcM = t.h.log.mark();
  await cmd(t, "YDQ", 1200);
  await cmd(t, "YDS|22", 1500);
  await cmd(t, "YDQ", 1200);
  await cmd(t, "YDS|23", 1200); // ya hay secundaria: error
  await cmd(t, "YDR", 1500);
  show(t, "dualclass", dcM, t.a);
  saved(dump(t, dcM, [t.a], "golden/demonis/dualclass-choose-remove.jsonl"));

  console.log("=== prestige");
  const prM = t.h.log.mark();
  await cmd(t, "YPR|OPEN", 600);
  await cmd(t, "YPR|STATE", 1200);
  show(t, "prestige", prM, t.a);
  saved(dump(t, prM, [t.a], "golden/demonis/prestige-open.jsonl"));
  const asM = t.h.log.mark();
  await sleep(t.h, 500);
  await admin(t.a, "CAPITAL 1", { quietMs: 500 });
  await sleep(t.h, 1500);
  show(t, "after stats", asM, t.a);
  saved(dump(t, asM, [t.a], "golden/demonis/prestige-after-stats.jsonl"));

  console.log("=== quickset cycle");
  const qM = t.h.log.mark();
  await cmd(t, "xE0|1|Prueba");
  await cmd(t, "xS0");
  if (hat !== undefined) await cmd(t, `OM${hat.guid}|-1`, 1200);
  await cmd(t, "xL0", 1800);
  await cmd(t, "OrA5;-1");
  await cmd(t, "OrM5;6");
  await cmd(t, "xE0|2|Renombrado");
  await cmd(t, "xD0");
  show(t, "quickset cycle", qM, t.a);
  saved(dump(t, qM, [t.a], "golden/item/quickset-cycle.jsonl"));

  console.log("=== errores");
  const eM = t.h.log.mark();
  await cmd(t, "xS9");
  await cmd(t, "xE0|1|ab");
  await cmd(t, "xL9");
  await cmd(t, "xE0|1|Prueba");
  await cmd(t, "xL0");
  await cmd(t, "xD0");
  // xL0 dentro de una pelea (necesita un conjunto: se crea y se borra aquí)
  try {
    await cmd(t, "xE0|1|Prueba");
    await cmd(t, "xS0");
    const fM = t.h.log.mark();
    const inFight = await fightStep(t);
    if (inFight) {
      await cmd(t, "xL0", 1200);
      await cmd(t, "xS0", 1200);
      await cmd(t, "xE2|4|Combate", 1200);
      show(t, "pelea", fM, t.a);
      await endFight(t);
    } else {
      note("no se pudo entrar en pelea: xL0 en combate omitido");
    }
  } catch (err) {
    note(`pelea falló: ${(err as Error).message.split("\n")[0]}`);
    try {
      await endFight(t);
    } catch {
      // sin pelea
    }
  }
  await cmd(t, "xD0");
  await cmd(t, "xD2");
  show(t, "errores", eM, t.a);
  saved(dump(t, eM, [t.a], "golden/item/quickset-errors.jsonl"));

  console.log("=== conjunto para el login");
  await cmd(t, "xE1|3|Otro");
  await cmd(t, "xS1", 1200);
}

async function session2(t: Team): Promise<void> {
  await sleep(t.h, 1500);
  show(t, "entrada", 0, t.a);
  saved(dump(t, 0, [t.a], "golden/item/quickset-login.jsonl"));
  // Escenario: entrada con conjunto y nivel 200 más YDQ y YPR|OPEN.
  await cmd(t, "YDQ", 1000);
  await cmd(t, "YPR|OPEN", 1500);
  saved(dump(t, 0, [t.a], "scenarios/sprint28-classes.jsonl"));
  await cmd(t, "xD1", 1200);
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
  try {
    let team = await openTeam({ accounts: 1, heroes: false });
    try {
      await session1(team);
    } finally {
      await closeTeam(team);
    }
    await new Promise((r) => setTimeout(r, 5000));
    team = await openTeam({ accounts: 1, heroes: false });
    try {
      await session2(team);
    } finally {
      await closeTeam(team);
    }
  } catch (err) {
    failed = err;
    console.error(`FALLO: ${(err as Error).stack ?? err}`);
  } finally {
    if (noRestore) console.log("restauración omitida (--no-restore)");
    else await restore(snap);
  }
  console.log("--- resumen");
  for (const s of summary) console.log(s);
  for (const n of notes) console.log(`NOTA ${n}`);
  if (failed !== null) process.exitCode = 1;
}
