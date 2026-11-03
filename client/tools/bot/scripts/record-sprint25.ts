/**
 * record-sprint25 [paso ...]  (sprint 25, T1)
 *
 * Graba con el bot contra Demonis REAL (docker) las capturas de la casa de subastas nativa (`ECK10`,
 * `ECK11`, `EH*`, `EMO+`/`EMO-` en venta) y de los paquetes de Demonis `YHV` (Mis ventas), `YHM`
 * (Estadísticas) y `YIS` (Panoplia), en formato C9 anonimizado, sin la consola de admin `BA`/`BAT`.
 * `dctest1`/Dcuno (MJ) hace de vendedor y de administrador; `dctest2`/Dcdos (sin rango) compra. Pasos:
 *
 *   sell        `hdv/sell`        (ECK10, EL, EMO+ con lote y precio, EmK-, errores). Va el primero: el EL inicial sale vacío
 *   buy-browse  `hdv/buy-browse`  (ECK11, EHT, EHL, EHl, EHP, EHM-)
 *   buy         `hdv/buy`         (EHB bueno de Dcdos sobre una oferta de Dcuno: EHm-, EHm+, As, Ow, Im068; Dcuno, conectado, recibe Im065)
 *   buy-error   `hdv/buy-error`   (Im172 y mensajes `cs`)
 *   search      `hdv/search`      (EHS encontrado y no encontrado)
 *   souls       `hdv/souls`       (categorías de almas 85, 124 y 125)
 *   history     `hdv/history`     (YHV páginas 0 y 1, busy)
 *   market      `hdv/market`      (YHM H y M con origen 0, 1 y 2 y días 1, 7 y 30; invalid; busy)
 *   itemset     `hdv/itemset`     (YIS con panoplia, sin panoplia, busy)
 *
 * Opciones: `--no-restore`, `--snap-file=<ruta>` y `--restore-only` (solo restaura la foto de `--snap-file`).
 *
 * Sin argumentos ejecuta todos, en un orden que importa: `sell` va primero (así el `EL` de la apertura sale sin
 * ofertas; `seedWheat` de los pasos siguientes deja ofertas de Dcuno a `CHEAP` kamas que `restoreWorld` borra al
 * final) y `history` y `market` leen el recibo que deja `buy`. Se ejecuta desde `client/`:
 * `pnpm exec tsx tools/bot/scripts/record-sprint25.ts [paso ...] [--no-restore] [--snap-file=<ruta>]`.
 * Requiere el Docker de `server/` levantado. Foto del mundo con `snapshotWorld` al empezar (personajes,
 * bancos, ofertas y recibos de las dos cuentas y el precio medio de las plantillas que se venden) y
 * `restoreWorld` al terminar (se omite con `--no-restore`, solo para desarrollar el script).
 *
 * El servidor corre con `mode.hdvGlobal = true` (`server/docker/game.config.properties:63`): `ER10` y `ER11`
 * abren el HDV global (`hdvs.id = 58`, mapa -1, todas las categorías) desde cualquier mapa, así que no
 * hay mapa ni celda de HDV que elegir. Tipos usados: 34 (cereal, plantilla 289 Blé) y 9 (anillo,
 * plantilla 2475 Anillo de la Aventurera, panoplia 5).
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
  waitLine,
} from "./sprint20-lib";

const NAMES = ["Dcuno", "Dcdos"] as const;

/** Plantillas del test: Blé (tipo 34, sin efectos) y Anillo de la Aventurera (tipo 9, panoplia 5). */
const WHEAT = { template: 289, type: 34 } as const;
const RING = { template: 2475, type: 9, set: 5 } as const;
/** Precio bajo y único para que la oferta de Dcuno sea la más barata de la línea. */
const CHEAP = 5;
/** Plantilla que no existe. */
const UNKNOWN_TEMPLATE = 999_999;
/** Dofus Pourpre: pertenece a la panoplia 166 (la de los bonus condicionales). */
const SET166_TEMPLATE = 694;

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

/** Manda y espera (o no) una respuesta; nunca lanza por silencio. Devuelve la línea que casó. */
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

interface Stack {
  guid: number;
  template: number;
  quantity: number;
}

/** Pilas que llegaron por `OAKO<guid>~<plantilla>~<cantidad>~...` (todo en hex). */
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

/** `ITEM <plantilla> <cantidad> <nombre>` desde la consola de la principal; devuelve la pila nueva. */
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
  // La pila ya existía: el servidor solo manda `OQ<guid>|<cantidad nueva>`.
  const oq = entries(t, sinceHarness, [target], "in")
    .map((e) => /^OQ(\d+)\|(\d+)$/.exec(e.line))
    .find((m) => m !== null);
  if (oq === undefined || oq === null) {
    throw new Error(`ITEM ${template}: sin OAKO`);
  }
  return {
    guid: Number(oq[1]),
    template,
    quantity: Number(oq[2]),
  };
}

async function giveKamas(
  t: Team,
  target: BotSession,
  amount: number,
): Promise<void> {
  const name = target.state.character?.name ?? "";
  await admin(t.a, `KAMAS ${amount} ${name}`, { quietMs: 250 });
}

/** Deja los kamas de `target` en `value` (con la consola admin). */
async function setKamas(
  t: Team,
  target: BotSession,
  value: number,
): Promise<void> {
  const delta = value - target.state.inventory.kamas;
  if (delta !== 0) await giveKamas(t, target, delta);
  await settle(t, 300);
}

/** Mensajes `cs` (chat de sistema): se imprimen para el informe. */
function lastLines(
  t: Team,
  bs: BotSession,
  since: number,
  re: RegExp,
): string[] {
  return entries(t, since, [bs], "in")
    .filter((e) => re.test(e.line))
    .map((e) => e.line);
}

/**
 * Dcuno abre el HDV de venta, pone `qty` de la pila `stack` en lote `lot` (1, 2 o 3) a `price` y
 * cierra. Devuelve la línea `EmK+` que contesta el servidor. No graba.
 */
async function sellOne(
  t: Team,
  seller: BotSession,
  stack: Stack,
  lot: 1 | 2 | 3,
  price: number,
): Promise<string | null> {
  return exchange(
    t,
    seller,
    `EMO+${stack.guid}|${lot}|${price}`,
    /^EmK\+/,
    400,
  );
}

async function openSell(t: Team, bs: BotSession): Promise<string | null> {
  const hit = await exchange(t, bs, "ER10", /^ECK10/, 500);
  return hit;
}

async function openBuy(t: Team, bs: BotSession): Promise<string | null> {
  return exchange(t, bs, "ER11", /^ECK11/, 500);
}

/** Cierra el intercambio actual. */
async function leave(t: Team, bs: BotSession): Promise<void> {
  await exchange(t, bs, "EV", /^EV/, 400);
}

/** Dcuno pone 1 Blé a CHEAP kamas y se queda con la oferta. Devuelve la pila usada (con la cantidad que queda). */
async function seedWheat(t: Team): Promise<Stack> {
  const stack = await giveItem(t, t.a, WHEAT.template, 3);
  await openSell(t, t.a);
  await sellOne(t, t.a, stack, 1, CHEAP);
  await leave(t, t.a);
  return stack;
}

/** `EHl<plantilla>|<línea>|…`: la línea que contiene `price` en el primer precio. */
function findLine(lines: string[], template: number, price: number): number {
  for (const raw of lines) {
    if (!raw.startsWith(`EHl${template}|`)) continue;
    for (const part of raw.slice(`EHl${template}|`.length).split("|")) {
      const f = part.split(";");
      if (Number(f[2]) === price) return Number(f[0]);
    }
  }
  return -1;
}

/** Id de la última oferta que anunció un `EmK+<id>|…` desde `mark`. */
async function lastOfferId(
  t: Team,
  bs: BotSession,
  since: number,
): Promise<string> {
  const ids = lastLines(t, bs, since, /^EmK\+/).map(
    (l) => /^EmK\+(\d+)/.exec(l)?.[1],
  );
  const id = ids.at(-1);
  if (id === undefined) throw new Error("sin EmK+ para retirar");
  return id;
}

// ---------------------------------------------------------------- sell
async function stepSell(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  try {
    await setKamas(t, t.a, 5000);
    const wheat = await giveItem(t, t.a, WHEAT.template, 111);
    const ring = await giveItem(t, t.a, RING.template, 1);
    console.log(
      `Blé guid ${wheat.guid} x${wheat.quantity}; anillo guid ${ring.guid}`,
    );
    await settle(t, 500);
    const mark = t.h.log.mark();
    // Abrir el modo venta sin ofertas propias.
    await openSell(t, t.a);
    // Poner a la venta: x1, x10 y x100 de Blé y un anillo (precio de 1000 para ver la tasa).
    await sellOne(t, t.a, wheat, 1, 1000);
    await sellOne(t, t.a, wheat, 2, 10_000);
    await sellOne(t, t.a, wheat, 3, 100_000);
    await sellOne(t, t.a, ring, 1, 50_000);
    // Retirar la oferta con el id que dio EmK+ del anillo (el último): retiro correcto en caliente.
    await exchange(
      t,
      t.a,
      `EMO-${await lastOfferId(t, t.a, mark)}|1`,
      /^EmK-|^cs/,
      600,
    );
    // Errores: precio 0 (silencio), objeto que no se tiene (silencio) y lote mayor que lo que queda.
    await exchange(t, t.a, `EMO+${wheat.guid}|1|0`, null, 400);
    await exchange(t, t.a, "EMO+99999999|1|100", null, 400);
    // Pila nueva de 5 Blé (la grande ya se vendió entera): lote x100 sin tener 100.
    const spare = await giveItem(t, t.a, WHEAT.template, 5);
    const kBefore = t.a.state.inventory.kamas;
    await exchange(t, t.a, `EMO+${spare.guid}|3|1000`, null, 600);
    note(
      `venta x100 de un Blé con menos de 100: kamas ${kBefore} -> ${t.a.state.inventory.kamas} (en el Java la tasa se cobra antes de comprobar la cantidad: GameClient.java:4787-4807)`,
    );
    // Cerrar y volver a abrir: llega EL con las ofertas propias.
    await leave(t, t.a);
    const reopen = await openSell(t, t.a);
    console.log(`reapertura: ${reopen}`);
    await settle(t, 600);
    // Retirar: la primera oferta propia (leída del EL).
    const el = entries(t, mark, [t.a], "in")
      .map((e) => e.line)
      .filter((l) => l.startsWith("EL"))
      .at(-1);
    console.log(`último EL: ${el}`);
    const ids = (el ?? "EL")
      .slice(2)
      .split("|")
      .filter((x) => x !== "")
      .map((x) => x.split(";"));
    const first = ids[0];
    if (first !== undefined) {
      await exchange(t, t.a, `EMO-${first[0]}|${first[1]}`, /^EmK-/, 600);
    }
    // Retirar con cantidad 0 o id desconocido: sin respuesta (o aviso).
    await exchange(t, t.a, "EMO-99999999|1", null, 600);
    await exchange(t, t.a, "EMO-1|0", null, 400);
    // Sin kamas: Im176.
    await setKamas(t, t.a, 0);
    const mark2 = t.h.log.mark();
    await exchange(t, t.a, `EMO+${spare.guid}|1|1000`, /^Im/, 500);
    show(t, "sin kamas", mark2, t.a);
    await setKamas(t, t.a, 5000);
    // Retirar todo lo que quede.
    const ids2 = lastLines(t, t.a, mark, /^EL/);
    console.log(`EL tras sin kamas: ${ids2.at(-1)}`);
    for (const f of (ids2.at(-1) ?? "EL")
      .slice(2)
      .split("|")
      .filter((x) => x !== "")
      .map((x) => x.split(";"))) {
      await exchange(t, t.a, `EMO-${f[0]}|${f[1]}`, /^EmK-/, 500);
    }
    await leave(t, t.a);
    show(t, "sell", mark, t.a);
    saved(dump(t, mark, [t.a], "golden/hdv/sell.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- buy-browse
async function stepBuyBrowse(): Promise<void> {
  const t = await openTeam({ accounts: 2, heroes: false });
  try {
    await seedWheat(t);
    await settle(t, 500);
    const mark = t.h.log.mark();
    const open = await openBuy(t, t.b);
    console.log(`ECK11: ${open}`);
    await exchange(t, t.b, `EHT${WHEAT.type}`, /^EHL/, 500);
    await exchange(t, t.b, `EHl${WHEAT.template}`, /^EHl|^EHM/, 500);
    await exchange(t, t.b, `EHP${WHEAT.template}`, /^EHP/, 400);
    // Equipo: anillos.
    await exchange(t, t.b, `EHT${RING.type}`, /^EHL/, 500);
    await exchange(t, t.b, `EHl${RING.template}`, /^EHl|^EHM/, 500);
    await exchange(t, t.b, `EHP${RING.template}`, /^EHP/, 400);
    // Categoría que el HDV no tiene y plantilla inexistente o sin ofertas.
    await exchange(t, t.b, "EHT999", /^EHL/, 400);
    await exchange(t, t.b, `EHl${UNKNOWN_TEMPLATE}`, /^EHM|^EHl/, 500);
    await exchange(t, t.b, `EHP${UNKNOWN_TEMPLATE}`, /^EHP/, 400);
    await exchange(t, t.b, "EHl1000", /^EHM|^EHl/, 500);
    await leave(t, t.b);
    show(t, "buy-browse", mark, t.b);
    saved(dump(t, mark, [t.b], "golden/hdv/buy-browse.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- buy
async function stepBuy(): Promise<void> {
  const t = await openTeam({ accounts: 2, heroes: false });
  try {
    await seedWheat(t);
    await setKamas(t, t.b, 100_000);
    await settle(t, 500);
    const mark = t.h.log.mark();
    await openBuy(t, t.b);
    await exchange(t, t.b, `EHT${WHEAT.type}`, /^EHL/, 500);
    const m = t.b.mark();
    await exchange(t, t.b, `EHl${WHEAT.template}`, /^EHl/, 500);
    const lineId = findLine(
      lastLines(t, t.b, m, /^EHl/),
      WHEAT.template,
      CHEAP,
    );
    if (lineId < 0)
      throw new Error("no hay línea con la oferta barata de Dcuno");
    console.log(`línea ${lineId}`);
    await exchange(t, t.b, `EHB${lineId}|1|${CHEAP}`, /^Im068|^Im172/, 800);
    await exchange(t, t.b, `EHl${WHEAT.template}`, /^EHl|^EHM/, 500);
    await leave(t, t.b);
    show(t, "buy", mark, t.b);
    show(t, "buy (vendedor)", mark, t.a);
    saved(dump(t, mark, [t.b, t.a], "golden/hdv/buy.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- buy-error
async function stepBuyError(): Promise<void> {
  const t = await openTeam({ accounts: 2, heroes: false });
  try {
    await seedWheat(t);
    await settle(t, 500);
    // Dcdos con 0 kamas.
    await setKamas(t, t.b, 0);
    const mark = t.h.log.mark();
    await openBuy(t, t.b);
    await exchange(t, t.b, `EHT${WHEAT.type}`, /^EHL/, 500);
    const m = t.b.mark();
    await exchange(t, t.b, `EHl${WHEAT.template}`, /^EHl/, 500);
    const lineId = findLine(
      lastLines(t, t.b, m, /^EHl/),
      WHEAT.template,
      CHEAP,
    );
    if (lineId < 0)
      throw new Error("no hay línea con la oferta barata de Dcuno");
    // Sin kamas: Im172.
    await exchange(t, t.b, `EHB${lineId}|1|${CHEAP}`, /^Im172|^cs/, 800);
    // Precio que no existe en la línea: mensaje cs [2].
    await exchange(t, t.b, `EHB${lineId}|1|${CHEAP + 1}`, /^cs|^Im/, 800);
    // Línea inexistente: mensaje cs [1].
    await exchange(t, t.b, "EHB99999999|1|100", /^cs|^Im/, 800);
    // Lote 4 (no existe).
    await exchange(t, t.b, `EHB${lineId}|4|${CHEAP}`, /^cs|^Im/, 800);
    await leave(t, t.b);
    // Dcuno intenta comprar su propia oferta.
    await openBuy(t, t.a);
    await exchange(t, t.a, `EHT${WHEAT.type}`, /^EHL/, 500);
    await exchange(t, t.a, `EHl${WHEAT.template}`, /^EHl/, 500);
    await exchange(t, t.a, `EHB${lineId}|1|${CHEAP}`, /^cs|^Im/, 800);
    await leave(t, t.a);
    show(t, "buy-error", mark, t.b);
    show(t, "buy-error", mark, t.a);
    saved(dump(t, mark, [t.b, t.a], "golden/hdv/buy-error.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- search
async function stepSearch(): Promise<void> {
  const t = await openTeam({ accounts: 2, heroes: false });
  try {
    await seedWheat(t);
    await settle(t, 500);
    const mark = t.h.log.mark();
    await openBuy(t, t.b);
    await exchange(
      t,
      t.b,
      `EHS${WHEAT.type}|${WHEAT.template}`,
      /^EHSK|^EHS/,
      900,
    );
    await exchange(t, t.b, `EHS${WHEAT.type}|${UNKNOWN_TEMPLATE}`, /^EHS/, 600);
    await exchange(t, t.b, `EHS${RING.type}|${WHEAT.template}`, /^EHS/, 600);
    await exchange(
      t,
      t.b,
      `EHS${RING.type}|${RING.template}`,
      /^EHSK|^EHS/,
      900,
    );
    await exchange(t, t.b, "EHS999|1", /^EHS/, 600);
    await leave(t, t.b);
    show(t, "search", mark, t.b);
    saved(dump(t, mark, [t.b], "golden/hdv/search.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- souls
async function stepSouls(): Promise<void> {
  const t = await openTeam({ accounts: 2, heroes: false });
  try {
    const mark = t.h.log.mark();
    await openBuy(t, t.b);
    let sample: { type: number; id: number } | null = null;
    for (const type of [85, 124, 125]) {
      const m = t.b.mark();
      const hit = await exchange(t, t.b, `EHT${type}`, /^EHL/, 600);
      const ids =
        (hit ?? "")
          .split("|")[1]
          ?.split(";")
          .filter((x) => x !== "") ?? [];
      console.log(`EHT${type}: ${ids.length} monstruos`);
      void m;
      const id = Number(ids[0]);
      if (sample === null && ids.length > 0) sample = { type, id };
      if (ids.length > 0) {
        await exchange(t, t.b, `EHl${id}`, /^EHl|^EHM/, 700);
        await exchange(t, t.b, `EHP${id}`, /^EHP/, 400);
        await exchange(t, t.b, `EHS${type}|${id}`, /^EHSK|^EHS/, 900);
      }
    }
    if (sample === null) note("ninguna categoría de almas tiene ofertas");
    await leave(t, t.b);
    show(t, "souls", mark, t.b);
    saved(dump(t, mark, [t.b], "golden/hdv/souls.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

const gap = (t: Team): Promise<void> => settle(t, 480);

// ---------------------------------------------------------------- history
async function stepHistory(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  try {
    const mark = t.h.log.mark();
    await exchange(t, t.a, "YHV|1|0", /^YHV\|1\|/, 500);
    await gap(t);
    await exchange(t, t.a, "YHV|2|1", /^YHV\|2\|/, 500);
    await gap(t);
    // busy: dos seguidas.
    send(t, t.a, "YHV|3|0");
    send(t, t.a, "YHV|4|0");
    await settle(t, 800);
    await gap(t);
    // Fuera de rango o mal formado: sin respuesta.
    await exchange(t, t.a, "YHV|6|10001", null, 600);
    await exchange(t, t.a, "YHV|x|0", null, 600);
    show(t, "history", mark, t.a);
    saved(dump(t, mark, [t.a], "golden/hdv/history.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- market
async function stepMarket(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  try {
    const mark = t.h.log.mark();
    let n = 0;
    const ask = async (line: string, re: string): Promise<string | null> => {
      n += 1;
      const hit = await exchange(
        t,
        t.a,
        line.replace("#", String(n)),
        new RegExp(re.replace("#", String(n))),
        450,
      );
      await gap(t);
      return hit;
    };
    // Ventas propias (H): todo, con búsqueda codificada, por tipo y por periodo.
    // Con la búsqueda vacía (primera línea) el servidor responde desde 91cc0460.
    await ask("YHM|#|H|0|30|0|", "^YHM\\|#\\|");
    await ask("YHM|#|H|0|1|0|Bl%C3%A9", "^YHM\\|#\\|");
    await ask("YHM|#|H|0|7|34|Bl", "^YHM\\|#\\|");
    await ask("YHM|#|H|0|30|9|Bl", "^YHM\\|#\\|");
    await ask("YHM|#|H|1|30|0|zzz", "^YHM\\|#\\|");
    // Mercado de un modelo (M) con los tres orígenes y los tres periodos.
    for (const origin of [0, 1, 2]) {
      for (const days of [1, 7, 30]) {
        await ask(`YHM|#|M|${WHEAT.template}|${days}|${origin}`, "^YHM\\|#\\|");
      }
    }
    // Modelo sin ventas (anillo).
    await ask(`YHM|#|M|${RING.template}|30|2`, "^YHM\\|#\\|");
    // invalid: días no permitidos, origen 3, modelo inexistente, tipo fuera de rango, página fuera.
    await ask(`YHM|#|M|${WHEAT.template}|5|2`, "^YHM\\|#\\|");
    await ask(`YHM|#|M|${WHEAT.template}|30|3`, "^YHM\\|#\\|");
    await ask(`YHM|#|M|${UNKNOWN_TEMPLATE}|30|2`, "^YHM\\|#\\|");
    await ask("YHM|#|H|0|5|0|Bl", "^YHM\\|#\\|");
    await ask("YHM|#|H|84|30|0|Bl", "^YHM\\|#\\|");
    await ask("YHM|#|H|0|30|1001|Bl", "^YHM\\|#\\|");
    // Mal formados: sin respuesta (modo desconocido, número de campos).
    n += 1;
    await exchange(t, t.a, `YHM|${n}|X|1|1|1`, null, 600);
    await gap(t);
    n += 1;
    await exchange(t, t.a, `YHM|${n}|H|0|30`, null, 600);
    await gap(t);
    // busy: dos seguidas.
    n += 1;
    send(t, t.a, `YHM|${n}|M|${WHEAT.template}|30|2`);
    n += 1;
    send(t, t.a, `YHM|${n}|M|${WHEAT.template}|30|2`);
    await settle(t, 900);
    show(t, "market", mark, t.a);
    saved(dump(t, mark, [t.a], "golden/hdv/market.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- itemset
async function stepItemset(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  try {
    // Dcuno con una pieza de la panoplia 5 equipada (anillo izquierdo, posición 2).
    const ring = await giveItem(t, t.a, RING.template, 1);
    await exchange(t, t.a, `OM${ring.guid}|2`, /^OM|^OAKO|^Im/, 800);
    await settle(t, 600);
    const mark = t.h.log.mark();
    let n = 0;
    const ask = async (template: number): Promise<void> => {
      n += 1;
      await exchange(
        t,
        t.a,
        `YIS|${n}|${template}`,
        new RegExp(`^YIS\\|${n}\\|`),
        400,
      );
      await settle(t, 260);
    };
    await ask(RING.template);
    await ask(WHEAT.template);
    await ask(UNKNOWN_TEMPLATE);
    // Panoplia condicional (166): una pieza de esa panoplia.
    await ask(SET166_TEMPLATE);
    // busy: dos seguidas.
    n += 1;
    send(t, t.a, `YIS|${n}|${RING.template}`);
    n += 1;
    send(t, t.a, `YIS|${n}|${RING.template}`);
    await settle(t, 600);
    // Mal formado: sin respuesta.
    await exchange(t, t.a, "YIS|x|2475", null, 400);
    await settle(t, 300);
    // Quitar el anillo.
    await exchange(t, t.a, `OM${ring.guid}|-1`, /^OM|^Im/, 500);
    show(t, "itemset", mark, t.a);
    saved(dump(t, mark, [t.a], "golden/hdv/itemset.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- probe
/** Abre el modo venta de Dcuno y muestra `EL` (para ver qué llega con ofertas guardadas en la BD). No graba. */
async function stepProbe(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  try {
    const mark = t.h.log.mark();
    await openSell(t, t.a);
    await leave(t, t.a);
    show(t, "probe", mark, t.a);
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- main
const STEPS: Record<string, () => Promise<void>> = {
  sell: stepSell,
  "buy-error": stepBuyError,
  search: stepSearch,
  souls: stepSouls,
  "buy-browse": stepBuyBrowse,
  itemset: stepItemset,
  buy: stepBuy,
  history: stepHistory,
  market: stepMarket,
};

/** Pasos que no se ejecutan sin nombre. */
const OPTIONAL: Record<string, () => Promise<void>> = { probe: stepProbe };

async function restore(snap: WorldSnapshot): Promise<void> {
  // El game guarda al personaje al cerrar la sesión: espera antes de tocar el SQL.
  await new Promise((r) => setTimeout(r, 4000));
  const r = await restoreWorld(snap);
  console.log(`restauración: cambió=${r.changed} ${r.ms} ms`);
}

const args = process.argv.slice(2);
const noRestore = args.includes("--no-restore");
const snapFile = args.find((a) => a.startsWith("--snap-file="))?.slice(12);

/** Con `--snap-file=<ruta>` la foto se guarda la primera vez y se reutiliza (desarrollo del script). */
async function takeSnapshot(): Promise<WorldSnapshot> {
  if (snapFile !== undefined && existsSync(snapFile)) {
    console.log(`foto reutilizada de ${snapFile}`);
    return JSON.parse(readFileSync(snapFile, "utf8")) as WorldSnapshot;
  }
  const fresh = await snapshotWorld(NAMES, [WHEAT.template, RING.template]);
  if (snapFile !== undefined) writeFileSync(snapFile, JSON.stringify(fresh));
  return fresh;
}
const wanted = args.filter((a) => !a.startsWith("--"));
if (args.includes("--restore-only")) {
  // Devuelve el mundo a la foto de `--snap-file` (tras un `--no-restore`).
  await restore(await takeSnapshot());
} else {
  const run = wanted.length > 0 ? wanted : Object.keys(STEPS);
  const snap = await takeSnapshot();
  console.log(`foto: ${snap.fingerprint.length} bytes`);
  let failed: unknown = null;
  try {
    for (const name of run) {
      const fn = STEPS[name] ?? OPTIONAL[name];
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
  for (const n of notes) console.log(`NOTA ${n}`);
  if (failed !== null) process.exitCode = 1;
}
