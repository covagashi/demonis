/**
 * record-sprint48 [paso ...]  (sprint 48, comercio y oficios)
 *
 * Graba con el bot contra Demonis REAL (docker) las capturas del sprint 48 en formato C9
 * anonimizado, sin la consola de admin `BA`/`BAT`. `dctest1`/Dcuno (MJ, panadero) hace de
 * artesano; `dctest2`/Dcdos es el cliente. Pasos:
 *
 *   public   `job/public-mode` (`EW+`, `EW-`, `Ej`, el `EW` del mapa al entrar en el taller)
 *   book     `job/crafter-book` (libro de artesanos, skill 170: `ECK14`, `EJF`, `EJ`)
 *   secure   `exchange/secure-craft` (taller con cliente: `ER12`, `ECK12/13`, `EP`, `Ep`, `ErK`, `EcK;`)
 *   ask      `exchange/secure-craft-ask` (el cliente pide: `ER13` y la negativa con `EV`)
 *   bank     `job/bank-craft` (`YCF|S`, `YCF|C`, `YCF|X`; enciende `craft-bank/enabled` y lo apaga)
 *   decraft  `job/decraft` (rotura, skill 181: `ECK3|8;181`)
 *
 * Sin argumentos ejecuta todos. Se ejecuta desde `client/`:
 * `pnpm exec tsx tools/bot/scripts/record-sprint48.ts [paso ...] [--no-restore]`. Requiere el
 * Docker de `server/` levantado. Foto del mundo con `snapshotWorld` al empezar y `restoreWorld` al
 * terminar (se omite con `--no-restore`).
 *
 * Mapas y celdas (`find-map-objects.ts "id < 12000" 7035,7021`; `area/map/GameCase.java:760-905`):
 *   mapa 900 [3,0] panadería: horno (gfx 7001, skill 27) en la 205 y libro (gfx 7035, skill 170) en la 279
 *   mapa 2051 [-1,-2]: mesa de rotura (gfx 7021, skill 181) en la 257
 * Taller con cliente: `game/GameClient.java:5474-5640` (`ER12`/`ER13`), `:3282-3324` (`EA`),
 * `:5153-5172` (`EP`) y `entity/exchange/CraftSecure.java`.
 */

import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

import { admin } from "../src/flows/admin";
import {
  restoreWorld,
  snapshotWorld,
  type WorldSnapshot,
} from "../src/flows/worldSnapshot";
import type { BotSession } from "../src/session";
import {
  CLIENT_ROOT,
  closeTeam,
  dump,
  entries,
  openTeam,
  ownId,
  send,
  sleep,
  type Team,
  tp,
  waitLine,
} from "./sprint20-lib";

const NAMES = ["Dcuno", "Dcdos"] as const;

const OVEN = { map: 900, obj: 205, stand: 192, skill: 27 } as const;
const BOOK = { map: 900, obj: 279 } as const;
const BREAK = { map: 2051, obj: 257, skill: 181 } as const;
/** Banco de Amakna [2,-2] (`record-sprint22.ts`): banquero 100, pregunta 318, respuesta 259. */
const BANK = { map: 1674, banker: 100, question: 318, open: 259 } as const;
/** Panadero (`lang.jobs`, skills 27 y 109). */
const BAKER = 25;
const FLOUR = 285;
const WATER = 311;
const WHEAT = 289;
/** Petite Amulette du Hibou, nivel 1: algo que romper. */
const AMULET = 39;

const CRAFT_BANK_DIR = resolve(CLIENT_ROOT, "../server/game/craft-bank");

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
): Promise<string | null> {
  const m = bs.mark();
  send(t, bs, line);
  let hit: string | null = null;
  if (re !== null) {
    hit = await waitLine(bs, re, m, "in", 3000)
      .then((e) => e.line)
      .catch(() => null);
    if (hit === null) note(`sin respuesta a ${line} (${re})`);
  }
  await sleep(t.h, settleMs);
  return hit;
}

/** `GA500<celda>;<habilidad>` (`GameClient.java:6559-6561`). */
const ga = (cell: number, skill: number): string => `GA500${cell};${skill}`;

interface Stack {
  guid: number;
  template: number;
  quantity: number;
}

function oakoStacks(t: Team, bs: BotSession, since: number): Stack[] {
  const out: Stack[] = [];
  for (const e of entries(t, since, [bs], "in")) {
    if (!e.line.startsWith("OAKO")) continue;
    for (const block of e.line.slice(4).split("*")) {
      const m = /^([0-9a-f]+)~([0-9a-f]+)~([0-9a-f]+)~/.exec(block);
      if (m === null) continue;
      out.push({
        guid: Number.parseInt(m[1] ?? "", 16),
        template: Number.parseInt(m[2] ?? "", 16),
        quantity: Number.parseInt(m[3] ?? "", 16),
      });
    }
  }
  return out;
}

/** Pila de la bolsa con esa plantilla, ya conocida por la sesión (o `null`). */
function bagStack(bs: BotSession, template: number): Stack | null {
  for (const item of bs.state.inventory.items.values()) {
    if (item.templateId === template && item.position === -1) {
      return { guid: item.guid, template, quantity: item.quantity };
    }
  }
  return null;
}

async function giveItem(
  t: Team,
  target: BotSession,
  template: number,
  quantity: number,
): Promise<Stack> {
  const since = target.mark();
  const sinceHarness = t.h.log.mark();
  const name = target.state.character?.name ?? "";
  await admin(t.a, `ITEM ${template} ${quantity} ${name}`, { quietMs: 250 });
  await waitLine(target, /^(OAKO|OQ)/, since, "in", 5000).catch(() => {
    throw new Error(`ITEM ${template} ${quantity}: sin OAKO`);
  });
  await sleep(t.h, 300);
  const stack =
    oakoStacks(t, target, sinceHarness).find((s) => s.template === template) ??
    bagStack(target, template);
  if (stack === null) throw new Error(`ITEM ${template}: sin pila`);
  return stack;
}

function npcOnMap(bs: BotSession, template: number): number {
  for (const a of bs.state.actors.values()) {
    const x = a as unknown as {
      kind: string;
      id: number;
      wire: { templateId?: number };
    };
    if (x.kind === "npc" && x.wire.templateId === template) return x.id;
  }
  throw new Error(`el PNJ ${template} no está en el mapa`);
}

async function giveKamas(
  t: Team,
  target: BotSession,
  amount: number,
): Promise<void> {
  const name = target.state.character?.name ?? "";
  await admin(t.a, `KAMAS ${amount} ${name}`, { quietMs: 250 });
}

// ---------------------------------------------------------------- public
async function stepPublic(): Promise<void> {
  const t = await openTeam({ accounts: 2, heroes: false });
  const b = t.all[1];
  if (b === undefined) throw new Error("falta la segunda cuenta");
  try {
    await tp(t, t.a, 10298, 300);
    await settle(t, 600);
    // public-mode: activar y desactivar el modo público; entrar en un mapa con taller (el `EW` del
    // mapa llega a quien entra y a los que ya están, `client/Player.java:7387-7421`).
    const mark = t.h.log.mark();
    await exchange(t, t.a, "EW+", /^EW\+\d/);
    await settle(t);
    await tp(t, t.a, OVEN.map, OVEN.stand);
    await settle(t, 800);
    await tp(t, b, OVEN.map, OVEN.stand + 1);
    await settle(t, 800);
    await exchange(t, t.a, "EW-", /^EW-\d/);
    await settle(t);
    show(t, "public-mode", mark, t.a);
    show(t, "public-mode", mark, b);
    saved(dump(t, mark, [t.a, b], "golden/job/public-mode.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- book
async function stepBook(): Promise<void> {
  const t = await openTeam({ accounts: 2, heroes: false });
  try {
    await tp(t, t.a, BOOK.map, OVEN.stand);
    await settle(t, 800);
    const mark = t.h.log.mark();
    await exchange(t, t.a, ga(BOOK.obj, 170), /^ECK14/, 600);
    await exchange(t, t.a, `EJF${BAKER}`, /^EJ/, 800);
    // Un oficio sin nadie conectado que lo tenga no existe en Demonis (todos tienen todos): se
    // pide uno cualquiera más para ver varias filas.
    await exchange(t, t.a, "EJF27", /^EJ/, 800);
    await exchange(t, t.a, "EV", /^EV/);
    await settle(t);
    show(t, "crafter-book", mark, t.a);
    saved(dump(t, mark, [t.a], "golden/job/crafter-book.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- secure
async function stepSecure(): Promise<void> {
  const t = await openTeam({ accounts: 2, heroes: false });
  const b = t.all[1];
  if (b === undefined) throw new Error("falta la segunda cuenta");
  try {
    await tp(t, t.a, OVEN.map, OVEN.stand);
    await tp(t, b, OVEN.map, OVEN.stand);
    await settle(t, 800);
    const flour = await giveItem(t, b, FLOUR, 5);
    const water = await giveItem(t, b, WATER, 5);
    const wheat = await giveItem(t, b, WHEAT, 5);
    if (b.state.inventory.kamas < 1000) await giveKamas(t, b, 1000);
    await settle(t, 600);
    console.log(
      `harina ${flour.guid}, agua ${water.guid}, trigo ${wheat.guid}, kamas ${b.state.inventory.kamas}`,
    );
    const bId = ownId(b);
    const mark = t.h.log.mark();
    // El artesano invita (ER12), el cliente acepta (EA).
    await exchange(t, t.a, `ER12|${bId}|${OVEN.skill}`, /^ERK/, 500);
    await exchange(t, b, "EA", /^ECK13/, 600);
    // Ingredientes del cliente.
    await exchange(t, b, `EMO+${flour.guid}|1`, /^EMK/);
    await exchange(t, b, `EMO+${water.guid}|1`, /^EMK/);
    // Pago (1) y pago si sale bien (2): kamas y objetos; quitar una parte del trigo.
    await exchange(t, b, "EP1G100", /^Ep1/);
    await exchange(t, b, "EP2G50", /^Ep2/);
    await exchange(t, b, `EP1O+${wheat.guid}|2`, /^Ep1/);
    await exchange(t, b, `EP1O-${wheat.guid}|1`, /^Ep1/);
    await exchange(t, b, `EP2O+${wheat.guid}|1`, /^Ep2/);
    await exchange(t, b, `EP2O-${wheat.guid}|1`, /^Ep2/);
    // Los dos validan: el servidor fabrica (CraftSecure.apply).
    await exchange(t, t.a, "EK", /^EK/);
    await exchange(t, b, "EK", /^E[rc]/, 1200);
    await settle(t, 800);
    await exchange(t, b, "EV", /^EV/);
    await settle(t, 600);
    show(t, "secure-craft artesano", mark, t.a);
    show(t, "secure-craft cliente", mark, b);
    saved(dump(t, mark, [t.a, b], "golden/exchange/secure-craft.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- ask
async function stepAsk(): Promise<void> {
  const t = await openTeam({ accounts: 2, heroes: false });
  const b = t.all[1];
  if (b === undefined) throw new Error("falta la segunda cuenta");
  try {
    await tp(t, t.a, OVEN.map, OVEN.stand);
    await tp(t, b, OVEN.map, OVEN.stand);
    await settle(t, 800);
    const mark = t.h.log.mark();
    // El cliente pide al artesano (ER13); el artesano rechaza (EV). Luego otra vez y acepta.
    await exchange(t, b, `ER13|${ownId(t.a)}|${OVEN.skill}`, /^ERK/, 500);
    await exchange(t, t.a, "EV", /^EV/, 600);
    await exchange(t, b, `ER13|${ownId(t.a)}|${OVEN.skill}`, /^ERK/, 500);
    await exchange(t, t.a, "EA", /^ECK12/, 600);
    await exchange(t, b, "EV", /^EV/, 600);
    // Lejos del taller: el artesano invita desde otro mapa (mensaje del servidor).
    await settle(t);
    show(t, "secure-craft-ask artesano", mark, t.a);
    show(t, "secure-craft-ask cliente", mark, b);
    saved(dump(t, mark, [t.a, b], "golden/exchange/secure-craft-ask.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- bank
async function stepBank(): Promise<void> {
  const marker = resolve(CRAFT_BANK_DIR, "enabled");
  const existed = existsSync(marker);
  const dirExisted = existsSync(CRAFT_BANK_DIR);
  const t = await openTeam({ accounts: 1, heroes: false });
  try {
    await giveItem(t, t.a, FLOUR, 4);
    const water = await giveItem(t, t.a, WATER, 4);
    // Toda el agua al banco (banquero del mapa 1674, `record-sprint22.ts`), para que la receta
    // saque la harina de la bolsa y el agua del banco.
    await giveKamas(t, t.a, 20000);
    await tp(t, t.a, BANK.map, -1);
    await settle(t, 600);
    const banker = npcOnMap(t.a, BANK.banker);
    await exchange(t, t.a, `DC${banker}`, /^DQ/, 300);
    await exchange(t, t.a, `DR${BANK.question}|${BANK.open}`, /^EL/, 500);
    const inBag = bagStack(t.a, WATER)?.quantity ?? water.quantity;
    await exchange(t, t.a, `EMO+${water.guid}|${inBag}`, /^EsKO/, 500);
    await exchange(t, t.a, "EV", /^EV/);
    await tp(t, t.a, OVEN.map, OVEN.stand);
    await settle(t, 800);
    // Apagado: la respuesta es «refused» sin sesión.
    if (existed) rmSync(marker);
    const mark = t.h.log.mark();
    await exchange(t, t.a, ga(OVEN.obj, OVEN.skill), /^ECK3/, 600);
    await exchange(t, t.a, "YCF|S", /^YCF/, 500);
    await exchange(t, t.a, "EV", /^EV/);
    // Encendido: estado, una fabricación de 2 panes y cierre.
    mkdirSync(CRAFT_BANK_DIR, { recursive: true });
    writeFileSync(marker, "");
    await settle(t, 600);
    await exchange(t, t.a, ga(OVEN.obj, OVEN.skill), /^ECK3/, 600);
    const ready = await exchange(t, t.a, "YCF|S", /^YCF/, 500);
    const json = JSON.parse(
      decodeURIComponent((ready ?? "YCF|{}").slice(4)),
    ) as {
      session?: string;
      recipes?: { template: number; ingredients: { template: number }[] }[];
    };
    const bread = json.recipes?.find((r) =>
      r.ingredients.every((i) => i.template === FLOUR || i.template === WATER),
    );
    if (json.session === undefined || bread === undefined) {
      note(`YCF|S sin sesión o sin receta de pan: ${ready ?? "nada"}`);
    } else {
      await exchange(
        t,
        t.a,
        `YCF|C|${json.session}|1|${bread.template}|2|0`,
        /^YCF/,
        1500,
      );
      // Cantidad imposible: refused.
      await exchange(
        t,
        t.a,
        `YCF|C|${json.session}|2|${bread.template}|500|0`,
        /^YCF/,
        800,
      );
      send(t, t.a, `YCF|X|${json.session}`);
      await settle(t, 400);
    }
    await exchange(t, t.a, "EV", /^EV/);
    await settle(t);
    show(t, "bank-craft", mark, t.a);
    saved(dump(t, mark, [t.a], "golden/job/bank-craft.jsonl"));
  } finally {
    if (!existed && existsSync(marker)) rmSync(marker);
    if (!dirExisted && existsSync(CRAFT_BANK_DIR))
      rmSync(CRAFT_BANK_DIR, { recursive: true });
    if (existed && !existsSync(marker)) writeFileSync(marker, "");
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- decraft
async function stepDecraft(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  try {
    await tp(t, t.a, BREAK.map, -1);
    await settle(t, 800);
    const amulet = await giveItem(t, t.a, AMULET, 2);
    const mark = t.h.log.mark();
    await exchange(t, t.a, ga(BREAK.obj, BREAK.skill), /^ECK3/, 1500);
    await exchange(t, t.a, `EMO+${amulet.guid}|1`, /^EMK/);
    await exchange(t, t.a, "EK", /^E[cm]/, 1200);
    await settle(t, 800);
    await exchange(t, t.a, "EV", /^EV/);
    await settle(t);
    show(t, "decraft", mark, t.a);
    saved(dump(t, mark, [t.a], "golden/job/decraft.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- main
const STEPS: Record<string, () => Promise<void>> = {
  public: stepPublic,
  book: stepBook,
  secure: stepSecure,
  ask: stepAsk,
  bank: stepBank,
  decraft: stepDecraft,
};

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
    if (noRestore) console.log("restauración omitida (--no-restore)");
    else await restore(snap);
  }
  console.log("--- resumen");
  for (const s of summary) console.log(s);
  if (notes.length > 0) {
    console.log("--- notas");
    for (const n of notes) console.log(n);
  }
  if (failed !== null) process.exitCode = 1;
}
