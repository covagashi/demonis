/**
 * record-sprint49 [paso ...]  (sprint 49, gremio, casas y monturas)
 *
 * Graba con el bot contra Demonis REAL (docker) las capturas del sprint 49 en formato C9
 * anonimizado, sin la consola de admin `BA`/`BAT`. `dctest1`/Dcuno (MJ) lidera el gremio 2
 * («Jajajaja») y es dueño de la casa 641; `dctest2`/Dcdos (sin gremio) ataca el recaudador. Pasos:
 *
 *   boosts     `guild/boosts-points` (`gBk`, `gBp`, `gb452` con puntos; T4)
 *   house      `guild/house` (entrar en la 641, `hG`, `hG+`, `hG<derechos>`, `gIH`, `gh641`)
 *   farm       `guild/farm` (comprar el cercado 4216 para el gremio, `gIF`, `gf4216`, objeto de
 *              crianza con `OU` y `Ro`) y `mount/pods` (`ER15`, `Ew`)
 *   collector  `guild/collector-defense` (`gH`, ataque `GA909`, `gITp`, `gITP`, `gTJ`, `gTV`, `gA`,
 *              pelea con el defensor dentro, abandono del atacante, `gF`, `gT`)
 *
 * Sin argumentos ejecuta todos. Se ejecuta desde `client/`:
 * `pnpm exec tsx tools/bot/scripts/record-sprint49.ts [paso ...] [--no-restore]`. Requiere el
 * Docker de `server/` levantado. Antes de empezar sube el gremio 2 a nivel 10 con 20 puntos (el
 * cercado de gremio pide nivel 10, `MountPackets.kt:85-89`; las mejoras, capital) con el game parado
 * (`docs/TESTING.md`), y al acabar devuelve la fila del gremio, borra sus recaudadores y restaura el
 * mundo con `restoreWorld` (casas y cercados incluidos).
 *
 * Datos (base `demonis_login.houses` y `mountpark_data`): casa 641 con la puerta en el mapa 7444,
 * celda 163, e interior 7622; cercado privado en venta 4216 [-33,-60], puerta en la celda 283
 * (785 000 kamas) y celdas de objeto en `cellEnclos` (169 la primera); objeto de crianza 7590
 * (acción 21, `objectsactions`); pociones de cercado (9035) y de casa (8883) de gremio.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";

import { admin } from "../src/flows/admin";
import {
  restoreWorld,
  snapshotWorld,
  type WorldSnapshot,
  withGameStopped,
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
  tp,
  waitLine,
} from "./sprint20-lib";

const NAMES = ["Dcuno", "Dcdos"] as const;
const GUILD = 2;
const HOUSE = { id: 641, doorMap: 7444, doorCell: 163, inside: 7622 } as const;
const PARK = { map: 4216, door: 283, objectCell: 169, price: 785_000 } as const;
const COLLECTOR_MAP = 10298;
const BREEDING_ITEM = 7590;
const FARM_POTION = 9035;
const HOUSE_POTION = 8883;
/** Escudo para el gremio, sin código, cofres sin código, teletransporte y descanso. */
const HOUSE_RIGHTS = 2 | 8 | 32 | 128 | 256;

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
  console.log(`${label} (${bs.state.character?.name ?? bs.id}):`);
  for (const e of entries(t, since, [bs])) {
    console.log(`   ${e.dir === "in" ? "<" : ">"} ${e.line.slice(0, 220)}`);
  }
}

const settle = (t: Team, ms = 500): Promise<void> => sleep(t.h, ms);

/** Manda y espera (o no) una respuesta; nunca lanza por silencio. */
async function exchange(
  t: Team,
  bs: BotSession,
  line: string,
  re: RegExp | null,
  settleMs = 350,
  timeoutMs = 3000,
): Promise<string | null> {
  const m = bs.mark();
  send(t, bs, line);
  let hit: string | null = null;
  if (re !== null) {
    hit = await waitLine(bs, re, m, "in", timeoutMs)
      .then((e) => e.line)
      .catch(() => null);
    if (hit === null) note(`sin respuesta a ${line} (${re})`);
  }
  await sleep(t.h, settleMs);
  return hit;
}

const ga = (cell: number, skill: number): string => `GA500${cell};${skill}`;

/** Pila de la bolsa con esa plantilla, ya conocida por la sesión (o `null`). */
function bagGuid(bs: BotSession, template: number): number | null {
  for (const item of bs.state.inventory.items.values()) {
    if (item.templateId === template && item.position === -1) return item.guid;
  }
  return null;
}

async function giveItem(
  t: Team,
  target: BotSession,
  template: number,
): Promise<number> {
  const since = target.mark();
  const name = target.state.character?.name ?? "";
  await admin(t.a, `ITEM ${template} 1 ${name}`, { quietMs: 250 });
  await waitLine(target, /^(OAKO|OQ)/, since, "in", 5000).catch(() => {
    throw new Error(`ITEM ${template}: sin OAKO`);
  });
  await sleep(t.h, 300);
  const guid = bagGuid(target, template);
  if (guid === null) throw new Error(`ITEM ${template}: sin pila`);
  return guid;
}

async function giveKamas(
  t: Team,
  target: BotSession,
  amount: number,
): Promise<void> {
  const name = target.state.character?.name ?? "";
  await admin(t.a, `KAMAS ${amount} ${name}`, { quietMs: 250 });
}

// ---------------------------------------------------------------- boosts
async function stepBoosts(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  try {
    const mark = t.h.log.mark();
    await exchange(t, t.a, "gIB", /^gIB/);
    await exchange(t, t.a, "gBk", /^gIB/);
    await exchange(t, t.a, "gBp", /^gIB/);
    await exchange(t, t.a, "gb452", /^gIB/);
    show(t, "boosts", mark, t.a);
    saved(dump(t, mark, [t.a], "golden/guild/boosts-points.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- house
async function stepHouse(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  try {
    await tp(t, t.a, HOUSE.doorMap, -1);
    await settle(t, 800);
    const mark = t.h.log.mark();
    // El dueño entra sin código (`House.enter`); el servidor apunta la casa (`setInHouse`).
    await exchange(t, t.a, ga(HOUSE.doorCell, 84), /^GDM/, 1500, 8000);
    await t.a.waitForState((s) => s.map?.id === HOUSE.inside && s.map.loaded, {
      timeoutMs: 10_000,
    });
    await exchange(t, t.a, "hG", /^hG/);
    await exchange(t, t.a, "hG+", /^hG/);
    send(t, t.a, `hG${HOUSE_RIGHTS}`);
    await settle(t, 600);
    await exchange(t, t.a, "hG", /^hG/);
    await exchange(t, t.a, "gIH", /^gIH/);
    // Fuera de la casa: sin poción (`Im1137`) y con ella (teletransporte al interior).
    await tp(t, t.a, COLLECTOR_MAP, -1);
    await settle(t, 600);
    await exchange(t, t.a, `gh${HOUSE.id}`, /^Im/);
    await giveItem(t, t.a, HOUSE_POTION);
    await exchange(t, t.a, `gh${HOUSE.id}`, /^GDM/, 1500, 8000);
    show(t, "house", mark, t.a);
    saved(dump(t, mark, [t.a], "golden/guild/house.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- farm
async function stepFarm(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  try {
    await giveKamas(t, t.a, PARK.price + 1000);
    await tp(t, t.a, PARK.map, -1);
    await settle(t, 800);
    const mark = t.h.log.mark();
    await exchange(t, t.a, ga(PARK.door, 176), /^RD/, 600);
    await exchange(t, t.a, "Rb", /^(Im|Rp|R)/, 1000);
    await exchange(t, t.a, "gIF", /^gIF/);
    await tp(t, t.a, COLLECTOR_MAP, -1);
    await settle(t, 600);
    await exchange(t, t.a, `gf${PARK.map}`, /^Im/);
    await giveItem(t, t.a, FARM_POTION);
    await exchange(t, t.a, `gf${PARK.map}`, /^GDM/, 1500, 8000);
    await t.a.waitForState((s) => s.map?.id === PARK.map && s.map.loaded, {
      timeoutMs: 10_000,
    });
    await settle(t, 800);
    // Objeto de crianza (acción 21) en una celda del cercado y `Ro` para quitarlo.
    const item = await giveItem(t, t.a, BREEDING_ITEM);
    await exchange(t, t.a, `OU${item}||${PARK.objectCell}`, /^GDO/, 600);
    await exchange(t, t.a, `Ro${PARK.objectCell}`, /^GDO/, 600);
    show(t, "farm", mark, t.a);
    saved(dump(t, mark, [t.a], "golden/guild/farm.jsonl"));
    // Pods de la montura equipada (`ER15`: `ECK15`, `EL`, `Ew`).
    const pods = t.h.log.mark();
    await exchange(t, t.a, "ER15", /^Ew/, 600);
    await exchange(t, t.a, "EV", /^EV/);
    show(t, "mount-pods", pods, t.a);
    saved(dump(t, pods, [t.a], "golden/mount/pods.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- collector
function collectorId(t: Team, bs: BotSession, since: number): number | null {
  for (const e of entries(t, since, [bs], "in").reverse()) {
    const m = /^gITM\+\d+;\d+;\d+\|(-?\d+);/.exec(e.line);
    if (m !== null) return Number(m[1]);
  }
  return null;
}

async function stepCollector(): Promise<void> {
  const t = await openTeam({ accounts: 2, heroes: false });
  const b = t.all[1];
  if (b === undefined) throw new Error("falta la segunda cuenta");
  let placed: number | null = null;
  try {
    await giveKamas(t, t.a, 5000);
    await tp(t, t.a, COLLECTOR_MAP, -1);
    await tp(t, b, COLLECTOR_MAP, -1);
    await settle(t, 800);
    const mark = t.h.log.mark();
    await exchange(t, t.a, "gIT", /^gITM/);
    await exchange(t, t.a, "gH", /^gT/, 800);
    placed = collectorId(t, t.a, mark);
    if (placed === null) throw new Error("gH: no se ve el recaudador en gITM");
    console.log(`recaudador ${placed}`);
    // Dcdos ataca: el gremio recibe `gITM` (estado 1), `gITp`, `gITP` y `gAA`.
    await exchange(t, t.a, "gIT", /^gITM/);
    send(t, b, `GA909${placed}`);
    await waitLine(t.a, /^gA/, mark, "in", 8000).catch(() =>
      note("sin gA al atacar"),
    );
    await settle(t, 800);
    await exchange(t, t.a, `gTJ${placed}`, /^gITP\+/);
    await exchange(t, t.a, `gTV${placed}`, /^gITP-/);
    await exchange(t, t.a, `gTJ${placed}`, /^gITP\+/);
    // Al acabar la colocación el defensor entra en la pelea (`startFightOnce`).
    await waitLine(t.a, /^GJK/, mark, "in", 70_000).catch(() =>
      note("el defensor no entró en la pelea"),
    );
    await settle(t, 3000);
    // El atacante abandona: el recaudador sobrevive (`gAS`).
    const leave = t.h.log.mark();
    send(t, b, "GQ");
    await waitLine(t.a, /^gA[SD]/, leave, "in", 40_000).catch(() =>
      note("sin gAS/gAD al acabar"),
    );
    await settle(t, 3000);
    // Fin de pelea: los dos vuelven al mapa; Dcuno retira el recaudador.
    await t.a
      .waitForState((s) => s.fight === null && s.map?.loaded === true, {
        timeoutMs: 30_000,
      })
      .catch(() => note("Dcuno sigue en pelea"));
    await settle(t, 1500);
    await exchange(t, t.a, `gF${placed}`, /^gT/, 800);
    placed = null;
    show(t, "collector-defense Dcuno", mark, t.a);
    show(t, "collector-defense Dcdos", mark, b);
    saved(dump(t, mark, [t.a, b], "golden/guild/collector-defense.jsonl"));
  } finally {
    if (placed !== null) note(`recaudador ${placed} sin retirar`);
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- main
const STEPS: Record<string, () => Promise<void>> = {
  boosts: stepBoosts,
  house: stepHouse,
  farm: stepFarm,
  collector: stepCollector,
};

const GUILD_COLS = "lvl, capital, maxCollectors, spells, stats";

const args = process.argv.slice(2);
const noRestore = args.includes("--no-restore");
const snapFile = args.find((a) => a.startsWith("--snap-file="))?.slice(12);

async function takeSnapshot(): Promise<WorldSnapshot> {
  if (snapFile !== undefined && existsSync(snapFile)) {
    console.log(`foto reutilizada de ${snapFile}`);
    return JSON.parse(readFileSync(snapFile, "utf8")) as WorldSnapshot;
  }
  const fresh = await snapshotWorld(NAMES);
  if (snapFile !== undefined) writeFileSync(snapFile, JSON.stringify(fresh));
  return fresh;
}

const wanted = args.filter((a) => !a.startsWith("--"));
{
  const run = wanted.length > 0 ? wanted : Object.keys(STEPS);
  const snap = await takeSnapshot();
  console.log(`foto: ${snap.fingerprint.length} bytes`);
  // Fila del gremio como la dejó la foto, para devolverla al acabar.
  const guildRow = await withGameStopped(
    [
      `UPDATE \`world.entity.guilds\` SET lvl=10, capital=20 WHERE id=${GUILD};`,
    ],
    `SELECT CONCAT_WS('#', ${GUILD_COLS}) FROM \`world.entity.guilds\` WHERE id=${GUILD}`,
  );
  const [lvl, capital, maxCollectors, spells, stats] = guildRow.split("#");
  console.log(`gremio ${GUILD}: lvl ${lvl}, capital ${capital} -> 10, 20`);
  let failed: unknown = null;
  try {
    for (const name of run) {
      const fn = STEPS[name];
      if (fn === undefined) {
        console.error(`paso desconocido: ${name}`);
        process.exitCode = 2;
        break;
      }
      console.log(`=== ${name}`);
      await fn();
    }
  } catch (err) {
    failed = err;
    console.error(`FALLO: ${(err as Error).stack ?? err}`);
  } finally {
    await new Promise((r) => setTimeout(r, 4000));
    if (noRestore) console.log("restauración omitida (--no-restore)");
    else {
      const r = await restoreWorld(snap);
      console.log(`restauración: cambió=${r.changed} ${r.ms} ms`);
    }
    const q = (v: string | undefined): string =>
      `'${(v ?? "").replace(/'/g, "''")}'`;
    await withGameStopped([
      `UPDATE \`world.entity.guilds\` SET lvl=${Number(lvl)}, capital=${Number(capital)}, maxCollectors=${Number(maxCollectors)}, spells=${q(spells)}, stats=${q(stats)} WHERE id=${GUILD};`,
      `DELETE FROM demonis_game.percepteurs WHERE guild_id=${GUILD};`,
    ]);
    console.log(`gremio ${GUILD} devuelto a lvl ${lvl}, capital ${capital}`);
  }
  console.log("--- resumen");
  for (const s of summary) console.log(s);
  if (notes.length > 0) {
    console.log("--- notas");
    for (const n of notes) console.log(n);
  }
  if (failed !== null) process.exitCode = 1;
}
