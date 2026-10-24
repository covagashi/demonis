/**
 * record-sprint26 [paso ...]  (sprint 26, T1)
 *
 * Graba con el bot contra Demonis REAL (docker) las capturas del taller moderno de forjamagia (`YFM`)
 * en formato C9 anonimizado, sin la consola de admin `BA`/`BAT`. No hay cliente Flash: lo que el Flash
 * mandaría al pulsar «Componentes especiales», «Taller moderno» o al cerrar no se puede grabar, así
 * que se graba lo que hace el servidor con cada secuencia candidata (`special`, `close`).
 * `dctest1`/Dcuno (MJ) hace de administrador y de jugador. Pasos (en este orden, que importa):
 *
 *   nows     `fm/bot-edge` (parte 1): `YFM` sin taller. Va el primero: el `refused` sin sesión solo sale mientras el
 *            personaje no ha tenido ninguna sesión `YFM` desde que arrancó el game (`SESSIONS`, `ModernFmRuntime.java:21`)
 *   setup    prepara a Dcuno (oficio 62, nivel 10, cinturón, runas, firma, banco); no graba
 *   open     `fm/open`, `fm/attempt-once`, `fm/bank-rune`, `fm/refused-level`, `fm/series` (una sola sesión de taller)
 *   special  `fm/special` (componentes nativos y vuelta con y sin `YFM|X`)
 *   close    `fm/close` (`YFM|X` antes de `EV` y `EV` solo)
 *   stack    `fm/stack` (intento sobre una pila de 2 cinturones: `object.guid` distinto de `before.guid`)
 *   edge     `fm/bot-edge` (parte 2): doble `S`, `C` repetido, `seq` saltado, token falso, paquetes mal formados
 *   sign     `fm/signature` (firma 7508 con el oficio a nivel 100; no la pide el sprint)
 *
 * Se ejecuta desde `client/`: `pnpm exec tsx tools/bot/scripts/record-sprint26.ts [paso ...] [--no-restore]
 * [--snap-file=<ruta>]`. Sin pasos corre todos. Requiere el Docker de `server/` levantado. Foto del mundo con
 * `snapshotWorld` al empezar (personaje, oficios, banco, objetos) y `restoreWorld` al terminar.
 *
 * Taller elegido: skill 164 («Mejorar un cinturón», `lang.skills.SK[164]`, oficio 62 Zapateromago). `GameCase.canDoAction`
 * (`area/map/GameCase.java:847-849`) exige el objeto interactivo de gfx 7037. Mapa 10881 [-21,-5], objeto en la celda 313.
 * Consola admin usada: `LJOB`, `XPJOB`, `ITEM`, `KAMAS`, `TP` (`CommandAdmin.java`).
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
  send,
  sleep,
  type Team,
  tp,
  waitLine,
} from "./sprint20-lib";

const NAMES = ["Dcuno"] as const;

/** Taller de cinturones (skill 164, gfx 7037). */
const WS = { map: 10881, obj: 313, skill: 164, job: 62 } as const;
/** Celdas vecinas de la 313 donde probar a quedarse (la primera caminable gana). */
const STAND_CANDIDATES = [298, 299, 327, 328, 312, 314] as const;
/** Banco de Amakna [2,-2]: banquero 100, pregunta 318, respuesta 259 (sprint 22). */
const BANK = { map: 1674, npc: 100, question: 318, answer: 259 } as const;
/** Cinturón del Paysan (nivel 20, tipo 10, efectos 7b y 7d), las runas Cha, Pa Cha y Fo, la firma. */
const BELT = 8124;
/** Petite Ceinture Vitalesque (nivel 1, efecto fijo): dos unidades forman una pila para el caso `object.guid != before.guid`. */
const STACK_BELT = 252;
const RUNE_CHA = 1525;
const RUNE_PA_CHA = 1550;
const RUNE_FO = 1519;
const SIGNATURE = 7508;
/** Experiencia de oficio para el nivel 10 y el 100 (`experience.metier`). */
const XP_LVL10 = 1911;
const XP_LVL100 = 581_687;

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
    console.log(`   ${e.dir === "in" ? "<" : ">"} ${e.line.slice(0, 260)}`);
  }
}

const settle = (t: Team, ms = 500): Promise<void> => sleep(t.h, ms);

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

/** Vuelca solo las líneas cuyo `seq` cae en alguno de los rangos `[desde, hasta)`. */
function dumpRanges(
  t: Team,
  sessions: readonly BotSession[],
  rel: string,
  ranges: readonly (readonly [number, number])[],
): void {
  const first = Math.min(...ranges.map((r) => r[0]));
  saved(
    dump(t, first, sessions, rel, {
      filter: (e: LineEntry) =>
        ranges.some(([a, b]) => e.seq >= a && e.seq < b),
    }),
  );
}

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
  await waitLine(target, /^OAKO|^OQ/, since, "in", 5000).catch(() => {
    throw new Error(`ITEM ${template} ${quantity}: sin OAKO ni OQ`);
  });
  const stack = oakoStacks(t, target, sinceHarness).find(
    (s) => s.template === template,
  );
  if (stack !== undefined) return stack;
  const oq = entries(t, sinceHarness, [target], "in")
    .map((e) => /^OQ(\d+)\|(\d+)$/.exec(e.line))
    .find((m) => m !== null);
  if (oq === undefined || oq === null) {
    throw new Error(`ITEM ${template}: sin OAKO`);
  }
  return { guid: Number(oq[1]), template, quantity: Number(oq[2]) };
}

async function giveKamas(
  t: Team,
  target: BotSession,
  amount: number,
): Promise<void> {
  const name = target.state.character?.name ?? "";
  await admin(t.a, `KAMAS ${amount} ${name}`, { quietMs: 250 });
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
  throw new Error(`el PNJ ${template} no está en el mapa de ${bs.id}`);
}

// ---------------------------------------------------------------- YFM
interface Fm {
  raw: string;
  json: Record<string, unknown>;
}

const decodeFm = (line: string): Fm => ({
  raw: line,
  json: JSON.parse(decodeURIComponent(line.slice(4))) as Record<
    string,
    unknown
  >,
});

/** Manda un `YFM|…` y espera la respuesta `YFM|…` (null si no hay). */
async function yfm(
  t: Team,
  bs: BotSession,
  packet: string,
  waitMs = 3000,
  settleMs = 400,
): Promise<Fm | null> {
  const m = bs.mark();
  send(t, bs, packet);
  const hit = await waitLine(bs, /^YFM\|/, m, "in", waitMs)
    .then((e) => e.line)
    .catch(() => null);
  await sleep(t.h, settleMs);
  if (hit === null) {
    note(`sin YFM a ${packet.slice(0, 80)}`);
    return null;
  }
  const r = decodeFm(hit);
  console.log(
    `   ${packet.slice(0, 70)} -> ${String(r.json.status)} ${String(r.json.notice ?? "")} ${r.json.outcome ?? ""} ${r.json.source ?? ""}`,
  );
  return r;
}

const token = (f: Fm | null): string => String(f?.json.session ?? "");

/** Abre el taller (`GA500<celda>;164` -> `ECK3|<casillas>;164`). */
async function openWorkshop(t: Team): Promise<string | null> {
  return exchange(t, t.a, `GA500${WS.obj};${WS.skill}`, /^ECK3/, 600);
}

async function toWorkshop(t: Team): Promise<void> {
  let lastErr: unknown = null;
  for (const stand of STAND_CANDIDATES) {
    try {
      await tp(t, t.a, WS.map, stand);
      await settle(t, 700);
      console.log(`celda de pie: ${stand}`);
      return;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

interface Kit {
  belt: Stack;
  cha: Stack;
  paCha: Stack;
  fo: Stack;
  sig: Stack;
  stack: Stack | null;
}
let kit: Kit | null = null;
const needKit = (): Kit => {
  if (kit === null) throw new Error("falta el paso setup");
  return kit;
};

const cmd = (
  tok: string,
  seq: number,
  obj: number,
  rune: number,
  sig: number,
): string => `YFM|C|${tok}|${seq}|${obj}|${rune}|${sig}`;

// ---------------------------------------------------------------- nows
async function stepNows(t: Team): Promise<void> {
  // En el mapa de casa, sin taller. Primera vez tras arrancar el game: sin sesión (`refused` sin
  // `session`, `ModernFmRuntime.java:61`).
  const mark = t.h.log.mark();
  await yfm(t, t.a, "YFM|S");
  await yfm(t, t.a, cmd("00000000-0000-0000-0000-000000000000", 1, 1, 1525, 0));
  await yfm(t, t.a, "YFM|X|00000000-0000-0000-0000-000000000000");
  await yfm(t, t.a, "YFM|Z");
  const end = t.h.log.mark();
  show(t, "nows", mark, t.a);
  edgeRanges.push([mark, end]);
}

const edgeRanges: [number, number][] = [];

// ---------------------------------------------------------------- setup
async function stepSetup(t: Team): Promise<void> {
  const name = t.a.state.character?.name ?? "";
  await admin(t.a, `LJOB ${WS.job} ${name}`, { quietMs: 400 });
  await admin(t.a, `XPJOB ${WS.job} ${XP_LVL10} ${name}`, { quietMs: 400 });
  const belt = await giveItem(t, t.a, BELT, 1);
  const cha = await giveItem(t, t.a, RUNE_CHA, 3);
  const paCha = await giveItem(t, t.a, RUNE_PA_CHA, 2);
  const fo = await giveItem(t, t.a, RUNE_FO, 20);
  const sig = await giveItem(t, t.a, SIGNATURE, 1);
  const stack = await giveItem(t, t.a, STACK_BELT, 2);
  await giveKamas(t, t.a, 5000);
  console.log(
    `cinturón ${belt.guid}, Cha ${cha.guid}, Pa Cha ${paCha.guid}, Fo ${fo.guid}, firma ${sig.guid}`,
  );

  // Dos Rune Cha al banco (sprint 22: banquero 100, `DR318|259`, `EMO+`). Quedan 1 en la bolsa y 2 en el banco.
  await tp(t, t.a, BANK.map, -1);
  await settle(t, 600);
  const banker = npcOnMap(t.a, BANK.npc);
  let m = t.a.mark();
  send(t, t.a, `DC${banker}`);
  await waitLine(t.a, /^DQ/, m, "in", 5000);
  await settle(t, 300);
  m = t.a.mark();
  send(t, t.a, `DR${BANK.question}|${BANK.answer}`);
  await waitLine(t.a, /^EL/, m, "in", 5000);
  await settle(t, 400);
  m = t.a.mark();
  send(t, t.a, `EMO+${cha.guid}|2`);
  await waitLine(t.a, /^EsKO\+/, m, "in", 4000).catch(() =>
    note("sin EsKO+ al guardar las Rune Cha"),
  );
  await settle(t, 500);
  send(t, t.a, "EV");
  await settle(t, 600);
  kit = { belt, cha, paCha, fo, sig, stack };
}

// ---------------------------------------------------------------- open
async function stepOpen(t: Team): Promise<void> {
  const k = needKit();
  await toWorkshop(t);

  // open: GA500 -> ECK3 -> primer `YFM|S`.
  const o0 = t.h.log.mark();
  const eck = await openWorkshop(t);
  console.log(`ECK3: ${eck}`);
  const ready = await yfm(t, t.a, "YFM|S");
  if (ready === null) throw new Error("sin respuesta al primer YFM|S");
  const tok = token(ready);
  const o1 = t.h.log.mark();
  saved(
    dump(t, o0, [t.a], "golden/fm/open.jsonl", { filter: inRange(o0, o1) }),
  );

  // attempt-once: una Rune Cha de la bolsa (queda la pila vacía, así que la siguiente sale del banco).
  const a0 = t.h.log.mark();
  const once = await yfm(t, t.a, cmd(tok, 1, k.belt.guid, RUNE_CHA, 0));
  const a1 = t.h.log.mark();
  show(t, "attempt-once", a0, t.a);
  saved(
    dump(t, a0, [t.a], "golden/fm/attempt-once.jsonl", {
      filter: inRange(a0, a1),
    }),
  );
  let objGuid = String(
    (once?.json.object as { guid?: string } | undefined)?.guid ?? k.belt.guid,
  );

  // bank-rune: la bolsa ya no tiene Rune Cha: las dos siguientes salen del banco (la segunda vacía la pila).
  const b0 = t.h.log.mark();
  const bank1 = await yfm(t, t.a, cmd(tok, 2, Number(objGuid), RUNE_CHA, 0));
  objGuid = String(
    (bank1?.json.object as { guid?: string } | undefined)?.guid ?? objGuid,
  );
  const bank2 = await yfm(t, t.a, cmd(tok, 3, Number(objGuid), RUNE_CHA, 0));
  objGuid = String(
    (bank2?.json.object as { guid?: string } | undefined)?.guid ?? objGuid,
  );
  const b1 = t.h.log.mark();
  show(t, "bank-rune", b0, t.a);
  saved(
    dump(t, b0, [t.a], "golden/fm/bank-rune.jsonl", {
      filter: inRange(b0, b1),
    }),
  );

  // refused-level: firma con el oficio a nivel 10 (< 100). Se rechaza antes de consumir nada.
  const r0 = t.h.log.mark();
  await yfm(t, t.a, cmd(tok, 4, Number(objGuid), RUNE_PA_CHA, k.sig.guid));
  const r1 = t.h.log.mark();
  show(t, "refused-level", r0, t.a);
  saved(
    dump(t, r0, [t.a], "golden/fm/refused-level.jsonl", {
      filter: inRange(r0, r1),
    }),
  );

  // series: Rune Pa Cha x2 y una tercera petición sin runa («Rune épuisée…»); luego otro intento con la
  // `seq` siguiente para ver que la reservada no se reutiliza.
  const s0 = t.h.log.mark();
  const s1r = await yfm(t, t.a, cmd(tok, 5, Number(objGuid), RUNE_PA_CHA, 0));
  objGuid = String(
    (s1r?.json.object as { guid?: string } | undefined)?.guid ?? objGuid,
  );
  const s2r = await yfm(t, t.a, cmd(tok, 6, Number(objGuid), RUNE_PA_CHA, 0));
  objGuid = String(
    (s2r?.json.object as { guid?: string } | undefined)?.guid ?? objGuid,
  );
  await yfm(t, t.a, cmd(tok, 7, Number(objGuid), RUNE_PA_CHA, 0));
  await yfm(t, t.a, cmd(tok, 7, Number(objGuid), RUNE_PA_CHA, 0));
  await yfm(t, t.a, cmd(tok, 8, Number(objGuid), RUNE_FO, 0));
  const s1 = t.h.log.mark();
  show(t, "series", s0, t.a);
  saved(
    dump(t, s0, [t.a], "golden/fm/series.jsonl", { filter: inRange(s0, s1) }),
  );

  // Deja el taller abierto para el paso siguiente: se cierra con EV (el paso `special` abre otro).
  await exchange(t, t.a, "EV", /^EV/);
  await settle(t, 500);
  seqState.belt = Number(objGuid);
}

const seqState = { belt: 0 };

const inRange =
  (a: number, b: number) =>
  (e: LineEntry): boolean =>
    e.seq >= a && e.seq < b;

// ---------------------------------------------------------------- special
const seqOf = (f: Fm | null): number => Number(f?.json.seq ?? 0);

async function stepSpecial(t: Team): Promise<void> {
  const k = needKit();
  const belt = seqState.belt || k.belt.guid;
  const rune = k.fo.guid;
  await toWorkshop(t);
  await openWorkshop(t);
  const from = t.h.log.mark();

  // El `S` tras cerrar y reabrir trae el token y la `seq` de antes: la sesión sobrevive al `EV` (mismo `JobAction`).
  const ready = await yfm(t, t.a, "YFM|S");
  const tok1 = token(ready);
  const n1 = seqOf(ready);
  // Un intento moderno: el servidor deja el objeto en la mesa nativa (`EmKO+`, `EMKO+`).
  await yfm(t, t.a, cmd(tok1, n1 + 1, belt, RUNE_FO, 0));

  // (a) «Componentes especiales» SIN `YFM|X`: runa nativa (EMO+), se retiran las dos (EMO-) y vuelve `YFM|S`.
  await exchange(t, t.a, `EMO+${rune}|1`, /^EMK/);
  await exchange(t, t.a, `EMO-${rune}|1`, /^EMK/);
  await exchange(t, t.a, `EMO-${belt}|1`, /^EMK/);
  await settle(t, 300);
  const back1 = await yfm(t, t.a, "YFM|S");
  console.log(
    `   sin X: token ${token(back1) === tok1 ? "IGUAL" : "NUEVO"}, seq ${String(back1?.json.seq)}`,
  );

  // (b) «Componentes especiales» CON `YFM|X|<s>` (silencio) y vuelta: el `S` siguiente crea sesión nueva.
  await yfm(t, t.a, `YFM|X|${tok1}`, 800);
  await exchange(t, t.a, `EMO+${belt}|1`, /^EMK/);
  await exchange(t, t.a, `EMO+${rune}|1`, /^EMK/);
  await exchange(t, t.a, `EMO-${rune}|1`, /^EMK/);
  await exchange(t, t.a, `EMO-${belt}|1`, /^EMK/);
  await settle(t, 300);
  const back2 = await yfm(t, t.a, "YFM|S");
  const tok2 = token(back2);
  console.log(
    `   con X: token ${tok2 === tok1 ? "IGUAL" : "NUEVO"}, seq ${String(back2?.json.seq)}`,
  );
  // El token viejo ya no vale.
  await yfm(t, t.a, cmd(tok1, 1, belt, RUNE_FO, 0));

  // (c) Petición moderna con la mesa nativa en uso (belt y runa puestos con EMO+).
  await exchange(t, t.a, `EMO+${belt}|1`, /^EMK/);
  await exchange(t, t.a, `EMO+${rune}|1`, /^EMK/);
  await yfm(t, t.a, cmd(tok2, 1, belt, RUNE_FO, 0));
  await settle(t, 300);

  // (d) Serie nativa activa (`EMR`): `YFM|S` y `YFM|C` se rechazan con «serie nativa activa».
  await exchange(t, t.a, `EMO+${rune}|4`, /^EMK/);
  const rep = t.a.mark();
  send(t, t.a, "EMR4");
  await settle(t, 100);
  await yfm(t, t.a, "YFM|S");
  await yfm(t, t.a, cmd(tok2, 2, belt, RUNE_FO, 0));
  await yfm(t, t.a, "YFM|S", 1500, 100);
  await waitLine(t.a, /^Ea/, rep, "in", 8000).catch(() =>
    note("sin Ea tras EMR4"),
  );
  await settle(t, 600);
  send(t, t.a, "EMr");
  await settle(t, 800);
  // Vuelta tras terminar la serie nativa.
  const back3 = await yfm(t, t.a, "YFM|S");
  console.log(
    `   tras serie nativa: token ${token(back3) === tok2 ? "IGUAL" : "NUEVO"} seq ${String(back3?.json.seq)}`,
  );

  const to = t.h.log.mark();
  show(t, "special", from, t.a);
  saved(
    dump(t, from, [t.a], "golden/fm/special.jsonl", {
      filter: inRange(from, to),
    }),
  );
  await exchange(t, t.a, "EV", /^EV/);
  await settle(t, 500);
}

// ---------------------------------------------------------------- close
async function stepClose(t: Team): Promise<void> {
  await toWorkshop(t);
  const from = t.h.log.mark();

  // (a) cierre con `YFM|X|<s>` y luego `EV`.
  await openWorkshop(t);
  const r1 = await yfm(t, t.a, "YFM|S");
  const tok1 = token(r1);
  await yfm(t, t.a, `YFM|X|${tok1}`, 800);
  await exchange(t, t.a, "EV", /^EV/);
  await settle(t, 400);

  // (b) `EV` y luego `YFM|X|<s>` ya sin taller; reabrir y comprobar el token.
  await openWorkshop(t);
  const r2 = await yfm(t, t.a, "YFM|S");
  const tok2 = token(r2);
  await exchange(t, t.a, "EV", /^EV/);
  await settle(t, 400);
  await yfm(t, t.a, `YFM|X|${tok2}`, 800);
  await yfm(t, t.a, "YFM|S", 800);
  await openWorkshop(t);
  const r3 = await yfm(t, t.a, "YFM|S");
  console.log(
    `   reabrir sin X: token ${token(r3) === tok2 ? "IGUAL" : "NUEVO"}`,
  );

  // (c) `EV` sin ningún `YFM|X`; sesión anterior en el servidor.
  await exchange(t, t.a, "EV", /^EV/);
  await settle(t, 400);
  const to = t.h.log.mark();
  show(t, "close", from, t.a);
  saved(
    dump(t, from, [t.a], "golden/fm/close.jsonl", {
      filter: inRange(from, to),
    }),
  );
}

// ---------------------------------------------------------------- stack
async function stepStack(t: Team): Promise<void> {
  const k = needKit();
  if (k.stack === null) throw new Error("falta la pila de cinturones");
  await toWorkshop(t);
  await openWorkshop(t);
  const from = t.h.log.mark();
  const ready = await yfm(t, t.a, "YFM|S");
  const tok = token(ready);
  const r = await yfm(
    t,
    t.a,
    cmd(tok, seqOf(ready) + 1, k.stack.guid, RUNE_FO, 0),
  );
  const o = (r?.json.object as { guid?: string } | undefined)?.guid;
  const b = (r?.json.before as { guid?: string } | undefined)?.guid;
  console.log(`   pila: before ${b}, object ${o}`);
  const to = t.h.log.mark();
  show(t, "stack", from, t.a);
  saved(
    dump(t, from, [t.a], "golden/fm/stack.jsonl", {
      filter: inRange(from, to),
    }),
  );
  await exchange(t, t.a, "EV", /^EV/);
  await settle(t, 400);
}

// ---------------------------------------------------------------- edge
async function stepEdge(t: Team): Promise<void> {
  const k = needKit();
  const belt = seqState.belt || k.belt.guid;
  await toWorkshop(t);
  await openWorkshop(t);
  const from = t.h.log.mark();

  // Sesión limpia: X y doble S. Contesta solo el primero (250 ms); uno espaciado contesta otra vez.
  const cur = await yfm(t, t.a, "YFM|S");
  await yfm(t, t.a, `YFM|X|${token(cur)}`, 800);
  const m = t.a.mark();
  send(t, t.a, "YFM|S");
  send(t, t.a, "YFM|S");
  await waitLine(t.a, /^YFM\|/, m, "in", 3000).catch(() => null);
  await settle(t, 800);
  const nStates = entries(t, m, [t.a], "in").filter((e) =>
    e.line.startsWith("YFM|"),
  ).length;
  console.log(`   doble S: ${nStates} respuesta(s)`);
  const ready = await yfm(t, t.a, "YFM|S");
  const tok = token(ready);

  // Intento correcto, repetido con la misma `seq` (reenvía la respuesta guardada, sin paquetes nativos).
  const first = await yfm(t, t.a, cmd(tok, 1, belt, RUNE_FO, 0));
  const again = await yfm(t, t.a, cmd(tok, 1, belt, RUNE_FO, 0));
  console.log(`   repetido igual: ${first?.raw === again?.raw}`);
  const objGuid = Number(
    (first?.json.object as { guid?: string } | undefined)?.guid ?? belt,
  );
  // No reservan `seq`: salto, token falso, número de campos.
  await yfm(t, t.a, cmd(tok, 5, objGuid, RUNE_FO, 0));
  await yfm(
    t,
    t.a,
    cmd("11111111-2222-3333-4444-555555555555", 2, objGuid, RUNE_FO, 0),
  );
  await yfm(t, t.a, `YFM|C|${tok}|2|${objGuid}|${RUNE_FO}`);
  await yfm(t, t.a, `YFM|C|${tok}|2|${objGuid}|${RUNE_FO}|0|0`);
  // Campo final vacío (el Java usa split con límite -1 y lo conserva; ver server-issues).
  await yfm(t, t.a, "YFM|S|", 800);
  await settle(t, 300);
  await yfm(t, t.a, `YFM|C|${tok}|2|${objGuid}|${RUNE_FO}|`);
  // Reservan `seq` (el rechazo llega dentro de `attempt`): número mal formado y guid, runa, firma u objeto inválidos.
  await yfm(
    t,
    t.a,
    cmd(tok, 2, objGuid, RUNE_FO, 0).replace(`|${objGuid}|`, "|abc|"),
  );
  await yfm(t, t.a, cmd(tok, 3, 999999999, RUNE_FO, 0));
  await yfm(t, t.a, cmd(tok, 4, objGuid, 99999, 0));
  await yfm(t, t.a, cmd(tok, 5, objGuid, 1546, 0));
  await yfm(t, t.a, cmd(tok, 6, objGuid, RUNE_FO, 123456));
  await yfm(t, t.a, cmd(tok, 7, k.fo.guid, RUNE_FO, 0));
  // Repetir una `seq` rechazada reenvía el rechazo guardado.
  await yfm(t, t.a, cmd(tok, 7, k.fo.guid, RUNE_FO, 0));
  // Paquete de más de 250 caracteres: se ignora sin respuesta. `X` con un campo de más: rechazo.
  await yfm(t, t.a, `YFM|S|${"x".repeat(260)}`, 800);
  await yfm(t, t.a, `YFM|X|${tok}|extra`, 800);
  const to = t.h.log.mark();
  show(t, "edge", from, t.a);
  edgeRanges.push([from, to]);
  await exchange(t, t.a, "EV", /^EV/);
  await settle(t, 400);
  dumpRanges(t, [t.a], "golden/fm/bot-edge.jsonl", edgeRanges);
}

// ---------------------------------------------------------------- sign
async function stepSign(t: Team): Promise<void> {
  const k = needKit();
  const belt = seqState.belt || k.belt.guid;
  const name = t.a.state.character?.name ?? "";
  await admin(t.a, `XPJOB ${WS.job} ${XP_LVL100} ${name}`, { quietMs: 500 });
  await toWorkshop(t);
  await openWorkshop(t);
  const from = t.h.log.mark();
  const ready = await yfm(t, t.a, "YFM|S");
  const tok = token(ready);
  await yfm(t, t.a, cmd(tok, 1, belt, RUNE_FO, k.sig.guid));
  const to = t.h.log.mark();
  show(t, "signature", from, t.a);
  saved(
    dump(t, from, [t.a], "golden/fm/signature.jsonl", {
      filter: inRange(from, to),
    }),
  );
  await exchange(t, t.a, "EV", /^EV/);
  await settle(t, 400);
}

// ---------------------------------------------------------------- main
const ORDER = [
  "nows",
  "setup",
  "open",
  "special",
  "close",
  "stack",
  "edge",
  "sign",
];
const STEPS: Record<string, (t: Team) => Promise<void>> = {
  nows: stepNows,
  setup: stepSetup,
  open: stepOpen,
  special: stepSpecial,
  close: stepClose,
  stack: stepStack,
  edge: stepEdge,
  sign: stepSign,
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
  const run = wanted.length > 0 ? wanted : ORDER;
  const snap = await takeSnapshot();
  console.log(`foto: ${snap.fingerprint.length} bytes`);
  let failed: unknown = null;
  let team: Team | null = null;
  try {
    team = await openTeam({ accounts: 1, heroes: false });
    for (const name of run) {
      const fn = STEPS[name];
      if (fn === undefined) {
        console.error(`paso desconocido: ${name}`);
        process.exitCode = 2;
        break;
      }
      console.log(`=== ${name}`);
      await fn(team);
    }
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
