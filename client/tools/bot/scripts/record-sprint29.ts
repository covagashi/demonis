/**
 * record-sprint29 [paso ...] [--no-restore] [--snap-file=<ruta>]  (sprint 29, T1)
 *
 * Graba con el bot contra Demonis REAL (docker) las capturas de misiones nativas (`QL`/`QS`/`Im054..056`),
 * `.fouiller`, navegación (`YEQ`/`YEM`/`YED`/`YAP`/`YAC`), archimonstruos (`YAM`) y Gladiatrool (`YGA`/`YGS`) en
 * formato C9 anonimizado. Sin cliente Flash (paso 6 del sprint pendiente). `dctest1`/Dcuno es MJ y hace de
 * administrador y de jugador; `dctest3`/Dctres juega Gladiatrool (sube a nivel 55 con `LEVEL`). Sesiones:
 *
 *   s1  Dcuno nivel 95: `.fouiller` sin misión, misión 613 (Maire Cantile, mapa 21605), 556 (Frigost, mapa 21703),
 *       misiones nativas 181 y 172 (`ADDQUEST`/`SKIPQUEST`), `.fouiller` con misión (mapas 21703 y 21650),
 *       navegación (mapa 7411), archimonstruos (`SPAWN 2273,42,42`) y deja un archimonstruo en el mapa 20605
 *   s2  Dcuno reconecta en 20605: escenario `sprint29-frigost`
 *   s3  Gladiatrool: Dctres (vista, elección de arma, inicio, vista obsoleta, salida) y Dcuno (pelea ganada con
 *       `ENDFIGHT 1`, fase SHOP, `buy`, `reroll`)
 *   s4  Dcuno reconecta con la partida en SHOP: escenario `sprint29-gladiatrool`; después sale de la partida
 *
 * Se ejecuta desde `client/`: `pnpm exec tsx tools/bot/scripts/record-sprint29.ts`. Requiere el Docker de
 * `server/` levantado. Foto y restauración del mundo con `worldSnapshot` (incluye, desde este sprint, el estado de
 * las misiones de Frigost y las tablas de Gladiatrool). Consola admin usada: `LEVEL`, `TP`, `ITEM`, `SPAWN`,
 * `ENDFIGHT`, `ADDQUEST`, `SKIPQUEST`, `DELQUEST` (`CommandAdmin.kt`).
 *
 * Mapas y celdas (BD local): PNJ 98634 Maire Cantile en 21605; PNJ 98649 (misión 556) en 21703; sitios de muestra
 * de la 556 en 21650; Gladiatrool: PNJ 1455 en 12277, casillas de arma `scripted_cells` (181 = Iop, exigen
 * `PL>49;PO=12804`, el jeton de entrada).
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

import { anonymizeRecord, serializeRecord } from "@dc/protocol";

import { admin } from "../src/flows/admin";
import { enterWorld } from "../src/flows/enterWorld";
import {
  restoreWorld,
  snapshotWorld,
  type WorldSnapshot,
} from "../src/flows/worldSnapshot";
import { createBotHarness } from "../src/harness";
import { type BotSession, createBotSession } from "../src/session";
import {
  dump,
  entries,
  FIXTURES,
  type LineEntry,
  send,
  sleep,
  type Team,
  tp,
  waitLine,
} from "./sprint20-lib";

const NAMES = ["Dcuno", "Dctres"] as const;
const GAP = 900;
const ARCHI = "2273,42,42";
const ARCHI2 = "2270,80,80";
const TOKEN = 12804;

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
    const line =
      e.dir === "in" && e.line.startsWith("YGS|")
        ? `YGS ${describeYgs(e.line)}`
        : e.line.slice(0, 700);
    console.log(`   ${e.dir === "in" ? "<" : ">"} ${line}`);
  }
}

/** Rango [desde, hasta) de entradas del log. */
type Range = readonly [number, number];

/** Vuelca varios tramos (no contiguos) de una misma sesión a un solo golden C9. */
function dumpRanges(
  t: Team,
  ranges: readonly Range[],
  bs: BotSession,
  rel: string,
): { file: string; lines: number; inLines: number } {
  const sel = entries(t, Math.min(...ranges.map((r) => r[0])), [bs]).filter(
    (e) =>
      ranges.some((r) => e.seq >= r[0] && e.seq < r[1]) &&
      !(
        (e.dir === "out" && e.line.startsWith("BA")) ||
        (e.dir === "in" && e.line.startsWith("BAT"))
      ),
  );
  const t0 = sel[0]?.t ?? 0;
  const text = sel
    .map((e: LineEntry) =>
      serializeRecord(
        anonymizeRecord(
          {
            t: Math.max(0, Math.round(e.t - t0)),
            dir: e.dir,
            s: e.sessionId,
            ch: e.role ?? "game",
            line: e.line,
          },
          ["dctest"],
        ),
      ),
    )
    .join("\n");
  const file = resolve(FIXTURES, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${text}\n`);
  return {
    file: rel,
    lines: sel.length,
    inLines: sel.filter((e) => e.dir === "in").length,
  };
}

const mk = (t: Team): number => t.h.log.mark();

/** Manda una línea cruda y espera `gap` ms. */
async function cmd(
  t: Team,
  bs: BotSession,
  line: string,
  gap = GAP,
): Promise<void> {
  send(t, bs, line);
  await sleep(t.h, gap);
}

interface Ygs {
  revision: number;
  phase: string | undefined;
  canStart: boolean;
  incarnation: number | null;
  // biome-ignore lint/suspicious/noExplicitAny: JSON del servidor
  raw: any;
}

function parseYgs(line: string): Ygs {
  const raw = JSON.parse(decodeURIComponent(line.slice(4)));
  return {
    revision: raw.revision,
    phase: raw.run?.phase,
    canStart: raw.canStart,
    incarnation: raw.incarnation,
    raw,
  };
}

function describeYgs(line: string): string {
  const y = parseYgs(line);
  return `rev=${y.revision} phase=${y.phase ?? "-"} room=${y.raw.run?.room ?? "-"} canStart=${y.canStart} incarnation=${y.incarnation}`;
}

/** Última `YGS` recibida por `bs` (o `null`). */
function lastYgs(t: Team, bs: BotSession): Ygs | null {
  const all = entries(t, 0, [bs], "in").filter((e) =>
    e.line.startsWith("YGS|"),
  );
  const last = all[all.length - 1];
  return last === undefined ? null : parseYgs(last.line);
}

/** Espera (sondeo) a que `cond` se cumpla; lanza si vence. */
async function until(
  t: Team,
  what: string,
  cond: () => boolean,
  timeoutMs = 10_000,
): Promise<void> {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > timeoutMs) throw new Error(`timeout: ${what}`);
    await sleep(t.h, 150);
  }
}

const seen = (t: Team, bs: BotSession, since: number, re: RegExp): boolean =>
  entries(t, since, [bs], "in").some((e) => re.test(e.line));

/** Id de actor (negativo) del primer PNJ de la plantilla en el mapa de `bs`. */
function npcOnMap(bs: BotSession, template: number): number {
  for (const a of bs.state.actors.values()) {
    const x = a as unknown as {
      kind: string;
      id: number;
      wire: { templateId?: number };
    };
    if (x.kind === "npc" && x.wire.templateId === template) return x.id;
  }
  throw new Error(`el PNJ ${template} no está en el mapa de ${bs.id}`);
}

async function openTeamOf(accounts: readonly ("1" | "3")[]): Promise<Team> {
  const h = createBotHarness();
  const spec = {
    "1": { id: "h1", account: "dctest1", character: "Dcuno" },
    "3": { id: "h3", account: "dctest3", character: "Dctres" },
  } as const;
  const bots: BotSession[] = [];
  try {
    for (const a of accounts) {
      const acc = spec[a];
      let bs: BotSession | null = null;
      for (let attempt = 1; bs === null; attempt++) {
        const candidate = createBotSession(h, acc.id);
        try {
          await enterWorld(candidate, {
            account: acc.account,
            character: acc.character,
          });
          bs = candidate;
        } catch (err) {
          candidate.dispose();
          if (attempt >= 3) throw err;
          console.error(
            `login de ${acc.account} falló (${(err as Error).message.split("\n")[0]}); reintento en 6 s`,
          );
          await new Promise((r) => setTimeout(r, 6000));
        }
      }
      bots.push(bs);
    }
  } catch (err) {
    await h.close();
    throw err;
  }
  const a = bots[0] as BotSession;
  const c = bots[bots.length - 1] as BotSession;
  return { h, a, b: a, c, all: bots, seq: new Map() };
}

/** Desconecta sin restablecer nada (el mundo se restaura al final con la foto). */
async function closeQuiet(t: Team): Promise<void> {
  for (const bs of t.all) bs.do({ type: "disconnect" });
  await t.h.close();
  await new Promise((r) => setTimeout(r, 6000));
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
  await sleep(t.h, 800);
}

/** Ataca un grupo, coloca, "listo" y deja la pelea activa. */
async function startFight(t: Team, groupId: number): Promise<void> {
  const gm = t.a;
  const r = gm.do({ type: "attackGroup", groupId });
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
  await sleep(t.h, 500);
  gm.do({ type: "fightReady", ready: true });
  await gm.waitForState((s) => s.fight?.phase === "active", {
    timeoutMs: 10_000,
  });
}

function newGroup(bs: BotSession, before: Set<number>): number | null {
  for (const x of bs.state.actors.values()) {
    if (x.kind === "monsterGroup" && !before.has(x.id)) return x.id;
  }
  return null;
}

// ------------------------------------------------------------------ s1
async function s1Fouiller(
  t: Team,
  label: string,
  lines: string[],
): Promise<Range> {
  const gm = t.a;
  const from = mk(t);
  for (const l of lines) await cmd(t, gm, l, 900);
  const to = mk(t);
  show(t, label, from, gm);
  return [from, to];
}

async function s1Quests(t: Team): Promise<{ pre: Range }> {
  const gm = t.a;
  await admin(gm, "LEVEL 95", { quietMs: 500 });
  await sleep(t.h, 1500);
  console.log("=== fouiller sin misión");
  await tp(t, gm, 21826, -1);
  await sleep(t.h, 800);
  const pre = await s1Fouiller(t, "fouiller 21826 sin misión", [
    "BM*|.fouiller|",
    "BM*|.fouiller",
  ]);

  console.log("=== misión 613 (Maire Cantile)");
  await tp(t, gm, 21605, -1);
  await sleep(t.h, 800);
  {
    const m0 = mk(t);
    await cmd(t, gm, "QL", 700);
    const npc = npcOnMap(gm, 98634);
    const m = gm.mark();
    send(t, gm, `DC${npc}`);
    await waitLine(gm, /^DQ/, m, "in", 5000);
    await sleep(t.h, 500);
    const m2 = gm.mark();
    send(t, gm, "DR32014|31018");
    await waitLine(gm, /^Im054;613/, m2, "in", 6000);
    await sleep(t.h, 700);
    await cmd(t, gm, "DV", 500);
    await cmd(t, gm, "QL", 700);
    await cmd(t, gm, "QS613", 700);
    const m1 = mk(t);
    show(t, "start-im054", m0, gm);
    saved(dumpRanges(t, [[m0, m1]], gm, "golden/quest/start-im054.jsonl"));
  }
  {
    const m0 = mk(t);
    const npc = npcOnMap(gm, 98634);
    const m = gm.mark();
    send(t, gm, `DC${npc}`);
    await waitLine(gm, /^DQ/, m, "in", 5000);
    await sleep(t.h, 500);
    const m2 = gm.mark();
    send(t, gm, "DR32014|31019");
    await waitLine(gm, /Misión terminada/, m2, "in", 6000);
    await sleep(t.h, 700);
    await cmd(t, gm, "DV", 500);
    await cmd(t, gm, "QL", 700);
    await cmd(t, gm, "QS613", 700);
    const m1 = mk(t);
    show(t, "complete-613", m0, gm);
    saved(dumpRanges(t, [[m0, m1]], gm, "golden/quest/complete-frigost.jsonl"));
  }

  console.log("=== misión 556 (Frigost, semillas)");
  await tp(t, gm, 21703, -1);
  await sleep(t.h, 800);
  {
    const npc = npcOnMap(gm, 98649);
    const m = gm.mark();
    send(t, gm, `DC${npc}`);
    await waitLine(gm, /^DQ/, m, "in", 5000);
    await sleep(t.h, 500);
    const m2 = gm.mark();
    send(t, gm, "DR32041|31089");
    await waitLine(gm, /^Im054;556/, m2, "in", 6000);
    await sleep(t.h, 700);
    await cmd(t, gm, "DV", 500);
  }

  console.log("=== misiones nativas 181 y 172");
  {
    const m0 = mk(t);
    await admin(gm, "ADDQUEST 181 Dcuno", { quietMs: 500 });
    await sleep(t.h, 600);
    await cmd(t, gm, "QL", 700);
    await cmd(t, gm, "QS181", 700);
    await admin(gm, "SKIPQUEST 181 Dcuno", { quietMs: 800 });
    await sleep(t.h, 800);
    await cmd(t, gm, "QL", 700);
    await cmd(t, gm, "QS181", 700);
    const m1 = mk(t);
    show(t, "native 181", m0, gm);
    saved(dumpRanges(t, [[m0, m1]], gm, "golden/quest/native-im055.jsonl"));
  }
  await admin(gm, "ADDQUEST 172 Dcuno", { quietMs: 500 });
  await sleep(t.h, 800);

  console.log("=== lista y detalle");
  {
    const m0 = mk(t);
    await cmd(t, gm, "QL", 700);
    await cmd(t, gm, "QS613", 700);
    await cmd(t, gm, "QS556", 700);
    await cmd(t, gm, "QS181", 700);
    await cmd(t, gm, "QS172", 700);
    await cmd(t, gm, "QS999", 700);
    const m1 = mk(t);
    show(t, "list-detail", m0, gm);
    saved(dumpRanges(t, [[m0, m1]], gm, "golden/quest/list-detail.jsonl"));
  }

  console.log("=== fouiller con misión");
  const ranges: Range[] = [pre];
  await tp(t, gm, 21703, -1);
  await sleep(t.h, 800);
  ranges.push(await s1Fouiller(t, "fouiller 21703", ["BM*|.fouiller"]));
  await tp(t, gm, 21650, -1);
  await sleep(t.h, 800);
  ranges.push(
    await s1Fouiller(t, "fouiller 21650", ["BM*|.fouiller", "BM*|.fouiller"]),
  );
  saved(dumpRanges(t, ranges, gm, "golden/demonis/fouiller.jsonl"));
  return { pre };
}

async function s1Nav(t: Team): Promise<void> {
  const gm = t.a;
  console.log("=== navegación: bordes");
  await tp(t, gm, 7411, -1);
  await sleep(t.h, 800);
  {
    const m0 = mk(t);
    await cmd(t, gm, "YEQ", 900);
    await cmd(t, gm, "YED|haut", 500);
    await gm.waitForState((s) => s.map?.id === 7410 && s.map.loaded, {
      timeoutMs: 30_000,
    });
    await sleep(t.h, 1500);
    await cmd(t, gm, "YEQ", 900);
    const m1 = mk(t);
    show(t, "nav-edges", m0, gm);
    saved(dumpRanges(t, [[m0, m1]], gm, "golden/demonis/nav-edges.jsonl"));
  }
  console.log("=== navegación: Autopilot");
  await tp(t, gm, 7411, -1);
  await sleep(t.h, 800);
  {
    const m0 = mk(t);
    send(t, gm, "YAP|4|-17");
    await until(
      t,
      "destino del Autopilot",
      () => seen(t, gm, m0, /destination atteinte/),
      40_000,
    );
    await sleep(t.h, 1000);
    await cmd(t, gm, "YEQ", 900);
    const m1 = mk(t);
    show(t, "nav-autopilot", m0, gm);
    saved(dumpRanges(t, [[m0, m1]], gm, "golden/demonis/nav-autopilot.jsonl"));
  }
  console.log("=== navegación: cancelar");
  await tp(t, gm, 7411, -1);
  await sleep(t.h, 800);
  {
    const m0 = mk(t);
    send(t, gm, "YAP|4|-14");
    await until(t, "primer GA del Autopilot", () =>
      seen(t, gm, m0, /^GA\d+;1;\d+;a/),
    );
    await sleep(t.h, 300);
    await cmd(t, gm, "YAC", 6000);
    await cmd(t, gm, "YEQ", 900);
    const m1 = mk(t);
    show(t, "nav-autopilot-cancel", m0, gm);
    saved(
      dumpRanges(
        t,
        [[m0, m1]],
        gm,
        "golden/demonis/nav-autopilot-cancel.jsonl",
      ),
    );
  }
  console.log("=== navegación: errores");
  {
    const m0 = mk(t);
    await cmd(t, gm, "YAP|999|999", 800);
    const here = gm.state.map?.id;
    note(`mapa tras cancelar: ${here}`);
    await cmd(t, gm, "YAP|x|y", 800);
    await cmd(t, gm, "YED|zzz", 800);
    await cmd(t, gm, "YAC", 600);
    const m1 = mk(t);
    show(t, "nav-errors", m0, gm);
    saved(dumpRanges(t, [[m0, m1]], gm, "golden/demonis/nav-errors.jsonl"));
  }
}

async function s1Archi(t: Team): Promise<void> {
  const gm = t.a;
  console.log("=== archimonstruos");
  await tp(t, gm, 7411, -1);
  await sleep(t.h, 1000);
  const m0 = mk(t);
  const before = new Set(gm.state.actors.keys());
  await admin(gm, `SPAWN ${ARCHI}`, { quietMs: 500 });
  await sleep(t.h, 1200);
  const g1 = newGroup(gm, before);
  note(`archimonstruo ${ARCHI}: grupo ${g1}`);
  const before2 = new Set(gm.state.actors.keys());
  await admin(gm, `SPAWN ${ARCHI2}`, { quietMs: 500 });
  await sleep(t.h, 1200);
  const g2 = newGroup(gm, before2);
  note(`archimonstruo ${ARCHI2}: grupo ${g2}`);
  // Un grupo normal no marca nada.
  const before3 = new Set(gm.state.actors.keys());
  await admin(gm, "SPAWN 31,2,2", { quietMs: 500 });
  await sleep(t.h, 1200);
  const g3 = newGroup(gm, before3);
  note(`grupo normal 31,2,2: ${g3}`);
  await cmd(t, gm, "GI", 1500);
  if (g1 === null) throw new Error("sin grupo archimonstruo");
  await startFight(t, g1);
  await sleep(t.h, 1200);
  await endFight(t);
  await sleep(t.h, 1200);
  const m1 = mk(t);
  show(t, "archimonster", m0, gm);
  saved(dumpRanges(t, [[m0, m1]], gm, "golden/demonis/archimonster.jsonl"));
}

async function s1Leave(t: Team): Promise<void> {
  const gm = t.a;
  console.log("=== deja un archimonstruo en Frigost (20605)");
  await tp(t, gm, 20605, -1);
  await sleep(t.h, 1000);
  await admin(gm, `SPAWN ${ARCHI}`, { quietMs: 500 });
  await sleep(t.h, 1500);
}

// ------------------------------------------------------------------ s2
async function s2(t: Team): Promise<void> {
  const gm = t.a;
  await sleep(t.h, 1500);
  show(t, "entrada Frigost", 0, gm);
  for (const q of ["QL", "QS613", "QS556", "QS181", "QS172"]) {
    await cmd(t, gm, q, 700);
  }
  await cmd(t, gm, "YEQ", 1000);
  saved(dump(t, 0, [gm], "scenarios/sprint29-frigost.jsonl"));
}

// ------------------------------------------------------------------ s3
async function giveToken(t: Team, name: string): Promise<void> {
  await admin(t.a, `ITEM ${TOKEN} 1 ${name}`, { quietMs: 500 });
  await sleep(t.h, 800);
}

/** Entra en 12277 y pisa la casilla del arma Iop (181): elige la encarnación. */
async function chooseIncarnation(t: Team, bs: BotSession): Promise<void> {
  const m = bs.mark();
  const r = bs.do({ type: "moveTo", cell: 181 });
  if (!r.ok) throw new Error(`moveTo 181 rechazado: ${JSON.stringify(r)}`);
  await waitLine(bs, /Encarnación Gladiatrool/, m, "in", 15_000);
  await until(t, "YGS con encarnación", () => {
    const y = lastYgs(t, bs);
    return y !== null && y.incarnation !== null;
  });
  await sleep(t.h, 800);
}

async function s3Dctres(t: Team, pl: BotSession): Promise<void> {
  console.log("=== Gladiatrool: Dctres");
  await admin(t.a, "LEVEL 55 Dctres", { quietMs: 500 });
  await sleep(t.h, 1500);
  await giveToken(t, "Dctres");
  await tp(t, pl, 12277, -1);
  await sleep(t.h, 800);
  {
    const m0 = mk(t);
    const npc = npcOnMap(pl, 1455);
    const m = pl.mark();
    send(t, pl, `DC${npc}`);
    await waitLine(pl, /^DQ/, m, "in", 5000);
    await sleep(t.h, 500);
    const m2 = pl.mark();
    send(t, pl, "DR9041|53000");
    await waitLine(pl, /^YGS\|/, m2, "in", 6000);
    await sleep(t.h, 600);
    await cmd(t, pl, "DV", 500);
    await cmd(t, pl, "YGA|view", 800);
    // Dos vistas seguidas: la segunda (< 250 ms) se ignora en silencio.
    const m3 = mk(t);
    send(t, pl, "YGA|view");
    await sleep(t.h, 60);
    send(t, pl, "YGA|view");
    await sleep(t.h, 1200);
    const dbl = entries(t, m3, [pl], "in").filter((e) =>
      e.line.startsWith("YGS|"),
    ).length;
    note(`dos YGA|view en 60 ms producen ${dbl} YGS`);
    const m1 = mk(t);
    show(t, "gladia-view", m0, pl);
    saved(dumpRanges(t, [[m0, m1]], pl, "golden/demonis/gladia-view.jsonl"));
  }
  // Elegir arma + iniciar + vista obsoleta + salir.
  const m0 = mk(t);
  await chooseIncarnation(t, pl);
  const y0 = lastYgs(t, pl);
  if (y0 === null) throw new Error("sin YGS tras elegir arma");
  note(
    `tras elegir arma: ${JSON.stringify({ rev: y0.revision, canStart: y0.canStart, inc: y0.incarnation })}`,
  );
  const mStart = pl.mark();
  await cmd(t, pl, `YGA|start|req-start-${Date.now()}|${y0.revision}||0`, 500);
  await waitLine(pl, /^GDM\|15000/, mStart, "in", 15_000).catch(() => null);
  await until(t, "YGS READY", () => lastYgs(t, pl)?.phase === "READY", 15_000);
  await sleep(t.h, 1500);
  const y1 = lastYgs(t, pl) as Ygs;
  note(`tras start: rev=${y1.revision} phase=${y1.phase}`);
  const m1 = mk(t);
  show(t, "gladia start", m0, pl);
  // Vista obsoleta: revisión anterior.
  const s0 = mk(t);
  await cmd(t, pl, `YGA|next|req-stale-${Date.now()}|${y0.revision}||0`, 1200);
  await cmd(t, pl, `YGA|reroll|req-stale2-${Date.now()}|0||0`, 1200);
  const s1 = mk(t);
  show(t, "gladia stale", s0, pl);
  saved(dumpRanges(t, [[s0, s1]], pl, "golden/demonis/gladia-stale.jsonl"));
  // Salida.
  const e0 = mk(t);
  await cmd(t, pl, "YGA|exit", 500);
  await until(
    t,
    "YGS ABANDONED",
    () => {
      const y = lastYgs(t, pl);
      return y?.phase === "ABANDONED" || y?.phase === "EXITED";
    },
    15_000,
  ).catch(() => note("sin YGS ABANDONED tras YGA|exit"));
  await sleep(t.h, 2000);
  const e1 = mk(t);
  show(t, "gladia exit", e0, pl);
  saved(
    dumpRanges(
      t,
      [
        [m0, m1],
        [e0, e1],
      ],
      pl,
      "golden/demonis/gladia-start-exit.jsonl",
    ),
  );
  note(`Dctres tras salir: mapa ${pl.state.map?.id}`);
}

async function s3Dcuno(t: Team): Promise<void> {
  const gm = t.a;
  console.log("=== Gladiatrool: Dcuno hasta SHOP");
  await giveToken(t, "Dcuno");
  await tp(t, gm, 12277, -1);
  await sleep(t.h, 800);
  await chooseIncarnation(t, gm);
  const y0 = lastYgs(t, gm) as Ygs;
  const m0 = mk(t);
  await cmd(t, gm, `YGA|start|req-shop-${Date.now()}|${y0.revision}||0`, 500);
  await until(t, "YGS READY", () => lastYgs(t, gm)?.phase === "READY", 15_000);
  await sleep(t.h, 2000);
  const group = [...gm.state.actors.values()].find(
    (x) => x.kind === "monsterGroup",
  );
  if (group === undefined)
    throw new Error("sin grupo en la sala de Gladiatrool");
  await startFight(t, group.id);
  await sleep(t.h, 1000);
  await endFight(t);
  await until(t, "YGS SHOP", () => lastYgs(t, gm)?.phase === "SHOP", 15_000);
  await sleep(t.h, 1500);
  await cmd(t, gm, "YGA|view", 800);
  const shop = lastYgs(t, gm) as Ygs;
  const offers = (shop.raw.run?.shop ?? []) as { id: string; price: number }[];
  note(
    `SHOP: rev=${shop.revision} monedas=${shop.raw.run?.coins} ofertas=${offers.length}`,
  );
  const buyOffer = offers.find((o) => o.price <= (shop.raw.run?.coins ?? 0));
  if (buyOffer !== undefined) {
    await cmd(
      t,
      gm,
      `YGA|buy|req-buy-${Date.now()}|${shop.revision}|${buyOffer.id}|0`,
      1500,
    );
  } else {
    note("sin oferta asequible para buy");
  }
  const after = lastYgs(t, gm) as Ygs;
  await cmd(
    t,
    gm,
    `YGA|reroll|req-roll-${Date.now()}|${after.revision}||0`,
    1500,
  );
  // Vista obsoleta dentro de la tienda.
  await cmd(
    t,
    gm,
    `YGA|next|req-stale-${Date.now()}|${shop.revision}||0`,
    1200,
  );
  const m1 = mk(t);
  show(t, "gladia shop", m0, gm);
  saved(dumpRanges(t, [[m0, m1]], gm, "golden/demonis/gladia-shop.jsonl"));
}

// ------------------------------------------------------------------ s4
async function s4(t: Team): Promise<void> {
  const gm = t.a;
  await sleep(t.h, 1500);
  await cmd(t, gm, "YGA|view", 1500);
  show(t, "entrada Gladiatrool", 0, gm);
  saved(dump(t, 0, [gm], "scenarios/sprint29-gladiatrool.jsonl"));
  // Salir de la partida (fuera de la captura).
  await cmd(t, gm, "YGA|exit", 500);
  await until(
    t,
    "YGS ABANDONED",
    () => {
      const y = lastYgs(t, gm);
      return y?.phase === "ABANDONED" || y?.phase === "EXITED";
    },
    15_000,
  ).catch(() => note("Dcuno: sin ABANDONED tras YGA|exit"));
  await sleep(t.h, 2000);
}

// ------------------------------------------------------------------ main
async function restore(snap: WorldSnapshot): Promise<void> {
  await new Promise((r) => setTimeout(r, 4000));
  const r = await restoreWorld(snap);
  console.log(`restauración: cambió=${r.changed} ${r.ms} ms`);
}

const args = process.argv.slice(2);
const noRestore = args.includes("--no-restore");
const snapFile = args.find((a) => a.startsWith("--snap-file="))?.slice(12);
const only = args.filter((a) => !a.startsWith("--"));
const want = (s: string): boolean => only.length === 0 || only.includes(s);

async function takeSnapshot(): Promise<WorldSnapshot> {
  if (snapFile !== undefined && existsSync(snapFile)) {
    return JSON.parse(readFileSync(snapFile, "utf8")) as WorldSnapshot;
  }
  const fresh = await snapshotWorld(NAMES);
  if (snapFile !== undefined) writeFileSync(snapFile, JSON.stringify(fresh));
  return fresh;
}

async function section(
  name: string,
  accounts: readonly ("1" | "3")[],
  body: (t: Team) => Promise<void>,
): Promise<void> {
  if (!want(name)) return;
  console.log(`########## ${name}`);
  const t = await openTeamOf(accounts);
  try {
    await body(t);
  } finally {
    await closeQuiet(t);
  }
}

{
  const snap = await takeSnapshot();
  let failed: unknown = null;
  try {
    await section("s1", ["1"], async (t) => {
      await s1Quests(t);
      await s1Nav(t);
      await s1Archi(t);
      await s1Leave(t);
    });
    await section("s2", ["1"], s2);
    await section("s3", ["1", "3"], async (t) => {
      await s3Dctres(t, t.c);
      await s3Dcuno(t);
    });
    await section("s4", ["1"], s4);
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
