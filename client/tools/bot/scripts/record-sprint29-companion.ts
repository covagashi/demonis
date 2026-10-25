/**
 * record-sprint29-companion [--no-restore] [--snap-file=<ruta>]  (sprint 29, T7)
 *
 * Graba con el bot contra Demonis REAL (docker) el escenario `fixtures/scenarios/sprint29-companion-fight.jsonl`:
 * Dcuno (`dctest1`, MJ) con un compañero de Frigost activo pelea contra un grupo débil y, cuando le toca al
 * compañero, el servidor le pasa el control (`SC`, `AB`, `AI`, `SL`, `Aa`, `XC`; `fight/Fight.java:2025-2055`) y el
 * bot pasa su turno con `Gt` (`GameClient.java:6389-6398`). Sesiones:
 *
 *   s1  Dcuno: `LEVEL 30`, `ITEM 172944 1` (signo sellado de Inferno) y `OU<guid>|||1` (`useItem`): el servidor
 *       cambia el sellado por el activo (172945) y manda `cs` «Compagnon sélectionné : Inferno…»
 *       (`FrigostQuestRuntime.java:216-233`). No se graba como escenario; se imprime.
 *   s2  Dcuno reconecta (escenario desde el login): `SPAWN 31,2,2`, ataque, colocación, listo, `Gt` en cada turno
 *       propio hasta que el compañero haya pasado el suyo, `ENDFIGHT 1`.
 *
 * Se ejecuta desde `client/`: `pnpm exec tsx tools/bot/scripts/record-sprint29-companion.ts`. Restaura con
 * `worldSnapshot` (inventario, nivel y tablas de Frigost) y compara por SQL las tablas `demonis_frigost_*`.
 */

import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

import { selectPlayedId } from "@dc/game-core";

import { admin } from "../src/flows/admin";
import { enterWorld } from "../src/flows/enterWorld";
import {
  restoreWorld,
  snapshotWorld,
  type WorldSnapshot,
} from "../src/flows/worldSnapshot";
import { createBotHarness } from "../src/harness";
import { type BotSession, createBotSession } from "../src/session";
import { dump, entries, sleep, type Team } from "./sprint20-lib";

const NAMES = ["Dcuno"] as const;
const SEALED = 172944;
const ACTIVE = 172945;
const SPAWN = "31,2,2";

const summary: string[] = [];
const notes: string[] = [];

function note(msg: string): void {
  notes.push(msg);
  console.log(`NOTA ${msg}`);
}

function show(t: Team, label: string, since: number, bs: BotSession): void {
  console.log(`${label}:`);
  for (const e of entries(t, since, [bs])) {
    console.log(`   ${e.dir === "in" ? "<" : ">"} ${e.line.slice(0, 400)}`);
  }
}

function sqlRaw(statement: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "docker",
      [
        "exec",
        "demonis-mariadb",
        "mariadb",
        "-uroot",
        "-pdemonis",
        "-N",
        "-B",
        "demonis_login",
        "-e",
        statement,
      ],
      { shell: false },
    );
    let out = "";
    child.stdout.on("data", (c: Buffer) => {
      out += c.toString("utf8");
    });
    child.stderr.on("data", (c: Buffer) => {
      out += c.toString("utf8");
    });
    child.on("error", reject);
    child.on("close", () => resolve(out.trim()));
  });
}

/** Huella de las tablas de Frigost y de la fila del personaje (para comprobar la restauración). */
async function frigostPrint(): Promise<string> {
  return sqlRaw(
    "SELECT 'state', COUNT(*), IFNULL(MD5(GROUP_CONCAT(CONCAT_WS('|',player_id,quest_id,revision,state_json) ORDER BY player_id,quest_id)),'-') FROM demonis_frigost_quest_state; " +
      "SELECT 'receipt', COUNT(*), IFNULL(MD5(GROUP_CONCAT(CONCAT_WS('|',player_id,operation_key,receipt_json) ORDER BY player_id,operation_key)),'-') FROM demonis_frigost_receipt; " +
      "SELECT 'player', level, xp, kamas, map, cell, MD5(objets) FROM players WHERE name='Dcuno';",
  ).catch((e: Error) => `error ${e.message}`);
}

async function openTeam(): Promise<Team> {
  const h = createBotHarness();
  let bs: BotSession | null = null;
  for (let attempt = 1; bs === null; attempt++) {
    const candidate = createBotSession(h, "h1");
    try {
      await enterWorld(candidate, { account: "dctest1", character: "Dcuno" });
      bs = candidate;
    } catch (err) {
      candidate.dispose();
      if (attempt >= 3) {
        await h.close();
        throw err;
      }
      console.error(`login falló; reintento en 6 s`);
      await new Promise((r) => setTimeout(r, 6000));
    }
  }
  return { h, a: bs, b: bs, c: bs, all: [bs], seq: new Map() };
}

async function closeQuiet(t: Team): Promise<void> {
  t.a.do({ type: "disconnect" });
  await t.h.close();
  await new Promise((r) => setTimeout(r, 6000));
}

// ------------------------------------------------------------------ s1
async function s1(t: Team): Promise<void> {
  const gm = t.a;
  const m0 = gm.mark();
  await admin(gm, "LEVEL 30", { quietMs: 500 });
  await sleep(t.h, 1500);
  const had = [...gm.state.inventory.items.values()].find(
    (i) => i.templateId === SEALED || i.templateId === ACTIVE,
  );
  if (had === undefined) {
    await admin(gm, `ITEM ${SEALED} 1`, { quietMs: 500 });
    await gm.waitForState(
      (s) =>
        [...s.inventory.items.values()].some((i) => i.templateId === SEALED),
      { timeoutMs: 5000 },
    );
  }
  const sign = [...gm.state.inventory.items.values()].find(
    (i) => i.templateId === SEALED || i.templateId === ACTIVE,
  );
  if (sign === undefined) throw new Error("sin signo tras ITEM");
  if (sign.templateId === SEALED) {
    const r = gm.do({ type: "useItem", guid: sign.guid, quantity: 1 });
    if (!r.ok) throw new Error(`useItem rechazado: ${r.reason}`);
    await gm.waitForState(
      (s) =>
        [...s.inventory.items.values()].some((i) => i.templateId === ACTIVE),
      { timeoutMs: 8000 },
    );
  }
  await sleep(t.h, 1000);
  show(t, "s1 activar compañero", m0, gm);
}

// ------------------------------------------------------------------ s2
async function s2(t: Team): Promise<void> {
  const gm = t.a;
  const own = gm.state.character?.id ?? 0;
  await sleep(t.h, 1000);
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
  if (group === undefined) throw new Error("SPAWN sin grupo");
  const r = gm.do({ type: "attackGroup", groupId: group.id });
  if (!r.ok) throw new Error(`attackGroup rechazado: ${r.reason}`);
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
  await sleep(t.h, 600);
  gm.do({ type: "fightReady", ready: true });
  await gm.waitForState((s) => s.fight?.phase === "active", {
    timeoutMs: 10_000,
  });

  // Turnos: se pasa cada turno propio o del compañero hasta que el compañero haya pasado el suyo.
  const t0 = Date.now();
  let companionPassed = false;
  let lastSerial = -1;
  while (!companionPassed && Date.now() - t0 < 120_000) {
    await sleep(t.h, 200);
    const s = gm.state;
    const f = s.fight;
    if (f === null || f.phase !== "active" || f.turn === null) continue;
    const serial = f.turnSerial ?? 0;
    if (serial === lastSerial) continue;
    const played = selectPlayedId(s);
    if (f.turn.actorId !== played) continue;
    lastSerial = serial;
    const controlled = f.controlledId !== null && f.controlledId !== own;
    const spells = [...s.spells.byId.keys()].join(",");
    console.log(
      `TURNO actor=${f.turn.actorId} controlled=${f.controlledId} info=${f.controlledInfo?.name ?? "-"} hechizos=${spells}`,
    );
    await sleep(t.h, 800);
    const pass = gm.do({ type: "passTurn" });
    console.log(`  passTurn -> ${JSON.stringify(pass)}`);
    if (controlled) {
      companionPassed = true;
      summary.push(
        `turno del compañero ${f.turn.actorId} (${f.controlledInfo?.name ?? "?"}), hechizos ${spells}`,
      );
    }
  }
  if (!companionPassed) note("el compañero no llegó a tener turno controlado");
  // Espera a que llegue el siguiente turno tras el `Gt` del compañero.
  await sleep(t.h, 2500);
  const mark = gm.mark();
  await admin(gm, "ENDFIGHT 1", { quietMs: 300 });
  await gm.waitForPacket("fight.end", { since: mark, timeoutMs: 10_000 });
  await gm.waitForState(
    (s) => s.phase === "world" && s.fight === null && s.map?.loaded === true,
    { timeoutMs: 15_000 },
  );
  await sleep(t.h, 1000);
  show(t, "s2 pelea", 0, gm);
  const res = dump(t, 0, [gm], "scenarios/sprint29-companion-fight.jsonl");
  summary.push(`${res.file}: ${res.lines} líneas (${res.inLines} in)`);
  console.log(`GRABADO ${res.file} ${res.lines} (${res.inLines} in)`);
}

// ------------------------------------------------------------------ main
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
  const printBefore = await frigostPrint();
  console.log(`ANTES\n${printBefore}`);
  const snap = await takeSnapshot();
  let failed: unknown = null;
  try {
    for (const body of [s1, s2]) {
      const t = await openTeam();
      try {
        await body(t);
      } finally {
        await closeQuiet(t);
      }
    }
  } catch (err) {
    failed = err;
    console.error(`FALLO: ${(err as Error).stack ?? err}`);
  } finally {
    if (noRestore) console.log("restauración omitida (--no-restore)");
    else {
      await new Promise((r) => setTimeout(r, 4000));
      const r = await restoreWorld(snap);
      console.log(`restauración: cambió=${r.changed} ${r.ms} ms`);
    }
  }
  const printAfter = await frigostPrint();
  console.log(`DESPUÉS\n${printAfter}`);
  console.log(
    printAfter === printBefore
      ? "huella SQL idéntica"
      : "AVISO: la huella SQL cambió",
  );
  console.log("--- resumen");
  for (const s of summary) console.log(s);
  for (const n of notes) console.log(`NOTA ${n}`);
  if (failed !== null) process.exitCode = 1;
}
