/**
 * record-sprint22 [paso ...]  (sprint 22, T1)
 *
 * Graba con el bot contra Demonis REAL (docker) las capturas de diálogo con PNJ, tienda, banco e
 * intercambio entre jugadores, en formato C9 (anonimizado, sin la consola de admin `BA`/`BAT`).
 * `dctest1`/Dcuno (MJ) hace de administrador y de jugador del banco y la tienda; `dctest2`/Dcdos y
 * `dctest3`/Dctres (sin rango MJ) hacen el intercambio. Pasos:
 *
 *   dialog   `dialog/simple`, `dialog/args`, `dialog/chain` (banquero, respuesta que enlaza otra pregunta)
 *   shop     `exchange/npc-shop-buy-sell`, `npc-shop-errors`, `npc-shop-rachet`, `npc-shop-rachet-sell`
 *   bank     `exchange/bank-move`, `bank-open`, `bank-burst` (20 `EMO+` sin esperar)
 *   trade    `exchange/trade-full`, `trade-cancel`, `request-error`
 *
 * Sin argumentos ejecuta todos. Se ejecuta desde `client/`:
 * `pnpm exec tsx tools/bot/scripts/record-sprint22.ts [paso ...]`. Requiere el Docker de `server/`
 * levantado. Se hace una foto de los tres personajes (y de los bancos de sus cuentas) con
 * `snapshotWorld` al empezar y se restaura con `restoreWorld` al terminar (kamas, objetos, banco).
 *
 * Verificado en `Demonis/02-game` (1.8.102; las líneas del sprint son de la 1.8.60): `GameClient.java`
 * `request` :5448, `ER0` :5745, `ER19` :5674 (venta a PNJ con ECK2); `Player.openBank` :4478;
 * `Action.java` :303 (acción -1, banquero gfx 9048). Admin: `ITEM`, `KAMAS`, `TP`
 * (`server/game/src/command/CommandAdmin.kt`).
 */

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
  ownId,
  send,
  sleep,
  type Team,
  tp,
  waitLine,
} from "./sprint20-lib";

const NAMES = ["Dcuno", "Dcdos", "Dctres"] as const;

/** Mapa de inicio (Incarnam) y PNJ de bienvenida (plantilla 875, pregunta 3766 con `#1` = nombre). */
const HOME_MAP = 10298;
const WELCOME_NPC = 875;
const WELCOME_Q = 3766;
const WELCOME_A = 3397;
/** Mapa 10302: PNJ 848 con la pregunta 3588 (sin respuestas ni argumentos). */
const SIMPLE_MAP = 10302;
const SIMPLE_NPC = 848;
/** Banco de Amakna [2,-2]: tres banqueros (plantilla 100, gfx 9048, pregunta 318 con `[bankCost]`). */
const BANK_MAP = 1674;
const BANKER = 100;
const BANK_Q = 318;
const BANK_OPEN_A = 259;
const BANK_INFO_A = 329;
/** Mapa 464 [2,-1]: tendero (plantilla 464) con 311, 6765, 6857, 17122 y 17121. */
const SHOP_MAP = 464;
const SHOP_NPC = 464;
/** Rachet & B(l)ank: plantilla 3001 en el mapa 7411 (Astrub [4,-19]). */
const RACHET_MAP = 7411;
const RACHET_NPC = 3001;

/** Recursos de nivel bajo que Dcuno no tiene (el `ITEM` no se funde con una pila existente). */
const BURST_TEMPLATES = [
  377, 378, 385, 386, 417, 420, 429, 501, 641, 642, 752, 1000, 1004, 1018, 1020,
  1023, 1086, 1089, 1983, 1984,
] as const;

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

/** `ITEM <plantilla> <cantidad> [nombre]` desde la consola de la principal; devuelve la pila nueva. */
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
  await waitLine(target, /^OAKO/, since, "in", 5000).catch(() => {
    throw new Error(`ITEM ${template} ${quantity}: sin OAKO`);
  });
  const stack = oakoStacks(t, target, sinceHarness).find(
    (s) => s.template === template,
  );
  if (stack === undefined) throw new Error(`ITEM ${template}: sin OAKO`);
  return stack;
}

async function giveKamas(
  t: Team,
  target: BotSession,
  amount: number,
): Promise<void> {
  const name = target.state.character?.name ?? "";
  await admin(t.a, `KAMAS ${amount} ${name}`, { quietMs: 250 });
}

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

const inLines = (t: Team, since: number, bs: BotSession): string[] =>
  entries(t, since, [bs], "in").map((e) => e.line);

function show(label: string, lines: readonly string[], max = 160): void {
  console.log(`${label}:`);
  for (const l of lines) console.log(`   ${l.slice(0, max)}`);
}

// ---------------------------------------------------------------- dialog
async function stepDialog(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  try {
    // simple: pregunta sin respuestas ni argumentos.
    {
      await tp(t, t.a, SIMPLE_MAP, -1);
      await sleep(t.h, 500);
      const npc = npcOnMap(t.a, SIMPLE_NPC);
      const mark = t.h.log.mark();
      const m = t.a.mark();
      send(t, t.a, `DC${npc}`);
      await waitLine(t.a, /^DQ/, m, "in", 5000);
      await sleep(t.h, 500);
      send(t, t.a, "DV");
      await waitLine(t.a, /^DV/, m, "in", 5000);
      await sleep(t.h, 400);
      show("simple", inLines(t, mark, t.a));
      saved(dump(t, mark, [t.a], "golden/dialog/simple.jsonl"));
    }
    // args: `DQ<q>;<nombre>|<respuesta>` y respuesta que cierra (acción DV).
    {
      await tp(t, t.a, HOME_MAP, -1);
      await sleep(t.h, 500);
      const npc = npcOnMap(t.a, WELCOME_NPC);
      const mark = t.h.log.mark();
      const m = t.a.mark();
      send(t, t.a, `DC${npc}`);
      await waitLine(t.a, /^DQ/, m, "in", 5000);
      await sleep(t.h, 400);
      send(t, t.a, `DR${WELCOME_Q}|${WELCOME_A}`);
      await waitLine(t.a, /^DV/, m, "in", 5000);
      await sleep(t.h, 500);
      show("args", inLines(t, mark, t.a));
      saved(dump(t, mark, [t.a], "golden/dialog/args.jsonl"));
    }
    // chain: banquero, la respuesta 329 enlaza otra pregunta; luego se cierra con DV.
    {
      await tp(t, t.a, BANK_MAP, -1);
      await sleep(t.h, 500);
      const npc = npcOnMap(t.a, BANKER);
      const mark = t.h.log.mark();
      const m = t.a.mark();
      send(t, t.a, `DC${npc}`);
      await waitLine(t.a, /^DQ/, m, "in", 5000);
      await sleep(t.h, 400);
      const m2 = t.a.mark();
      send(t, t.a, `DR${BANK_Q}|${BANK_INFO_A}`);
      await waitLine(t.a, /^DQ/, m2, "in", 5000);
      await sleep(t.h, 500);
      send(t, t.a, "DV");
      await waitLine(t.a, /^DV/, m2, "in", 5000);
      await sleep(t.h, 400);
      show("chain", inLines(t, mark, t.a));
      saved(dump(t, mark, [t.a], "golden/dialog/chain.jsonl"));
    }
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- shop
async function stepShop(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  try {
    await giveKamas(t, t.a, 20000);
    await tp(t, t.a, SHOP_MAP, -1);
    await sleep(t.h, 500);
    const npc = npcOnMap(t.a, SHOP_NPC);
    // Cosas que vender (antes de abrir, fuera de la captura).
    const twine = await giveItem(t, t.a, 420, 4); // Ficelle en Lin, prix 10
    const cotton = await giveItem(t, t.a, 641, 2); // Coton Ancestral, prix 500
    console.log(`pilas a vender: ${JSON.stringify([twine, cotton])}`);

    const mark = t.h.log.mark();
    let m = t.a.mark();
    send(t, t.a, `ER0|${npc}`);
    await waitLine(t.a, /^EL/, m, "in", 5000);
    await sleep(t.h, 400);
    m = t.a.mark();
    send(t, t.a, "EB311|5");
    await waitLine(t.a, /^EB[KE]/, m, "in", 5000);
    await sleep(t.h, 500);
    m = t.a.mark();
    send(t, t.a, "EB6857|2");
    await waitLine(t.a, /^EB[KE]/, m, "in", 5000);
    await sleep(t.h, 500);
    m = t.a.mark();
    send(t, t.a, `ES${twine.guid}|3`);
    await waitLine(t.a, /^ES[KE]/, m, "in", 5000);
    await sleep(t.h, 500);
    m = t.a.mark();
    send(t, t.a, `ES${cotton.guid}|2`);
    await waitLine(t.a, /^ES[KE]/, m, "in", 5000);
    await sleep(t.h, 500);
    send(t, t.a, "EV");
    await waitLine(t.a, /^EV/, m, "in", 5000);
    await sleep(t.h, 400);
    show("shop", inLines(t, mark, t.a));
    saved(dump(t, mark, [t.a], "golden/exchange/npc-shop-buy-sell.jsonl"));

    // Errores: no vendido, cantidad enorme (kamas insuficientes), venta de lo que no se tiene.
    {
      const mark2 = t.h.log.mark();
      let m2 = t.a.mark();
      send(t, t.a, `ER0|${npc}`);
      await waitLine(t.a, /^EL/, m2, "in", 5000);
      await sleep(t.h, 300);
      for (const pkt of ["EB999999|1", "EB6857|999999", "ES999999999|1"]) {
        m2 = t.a.mark();
        send(t, t.a, pkt);
        const got = await waitLine(t.a, /^E[BS][KE]/, m2, "in", 2500).catch(
          () => null,
        );
        note(`${pkt}: ${got?.line ?? "sin respuesta"}`);
        await sleep(t.h, 400);
      }
      send(t, t.a, "EV");
      await sleep(t.h, 500);
      show("shop-errors", inLines(t, mark2, t.a));
      saved(dump(t, mark2, [t.a], "golden/exchange/npc-shop-errors.jsonl"));
    }

    // Rachet & B(l)ank.
    await tp(t, t.a, RACHET_MAP, -1);
    await sleep(t.h, 600);
    const rachet = npcOnMap(t.a, RACHET_NPC);
    {
      const mark3 = t.h.log.mark();
      const m3 = t.a.mark();
      send(t, t.a, `ER0|${rachet}`);
      await waitLine(t.a, /^EL/, m3, "in", 5000);
      await sleep(t.h, 600);
      send(t, t.a, "EV");
      await sleep(t.h, 400);
      const lines = inLines(t, mark3, t.a);
      show("rachet", lines, 400);
      const el = lines.find((l) => l.startsWith("EL")) ?? "";
      note(
        `Rachet: ECK=${lines.find((l) => l.startsWith("ECK")) ?? "?"}; EL de ${el.length} caracteres, ${el.split("|").filter((x) => x !== "").length} entradas; primeras: ${el.slice(0, 220)}`,
      );
      saved(dump(t, mark3, [t.a], "golden/exchange/npc-shop-rachet.jsonl"));
    }
    // Rachet recompra (ER19 -> ECK2): se ofrece un objeto con precio medio.
    try {
      const piece = await giveItem(t, t.a, 641, 3);
      const mark4 = t.h.log.mark();
      let m4 = t.a.mark();
      send(t, t.a, `ER19|${rachet}`);
      await waitLine(t.a, /^ECK/, m4, "in", 5000);
      await sleep(t.h, 400);
      m4 = t.a.mark();
      send(t, t.a, `EMO+${piece.guid}|3`);
      await sleep(t.h, 1200);
      m4 = t.a.mark();
      send(t, t.a, "EK");
      await sleep(t.h, 1500);
      send(t, t.a, "EV");
      await sleep(t.h, 600);
      show("rachet-sell", inLines(t, mark4, t.a), 300);
      saved(
        dump(t, mark4, [t.a], "golden/exchange/npc-shop-rachet-sell.jsonl"),
      );
    } catch (err) {
      note(`rachet-sell falló: ${(err as Error).message}`);
    }
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- bank
async function stepBank(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  try {
    await giveKamas(t, t.a, 20000);
    await tp(t, t.a, BANK_MAP, -1);
    await sleep(t.h, 500);
    const banker = npcOnMap(t.a, BANKER);
    const g1 = await giveItem(t, t.a, 371, 10);
    const g2 = await giveItem(t, t.a, 372, 5);
    console.log(`pilas: ${JSON.stringify([g1, g2])}`);

    const openBank = async (): Promise<void> => {
      let m = t.a.mark();
      send(t, t.a, `DC${banker}`);
      await waitLine(t.a, /^DQ/, m, "in", 5000);
      await sleep(t.h, 300);
      m = t.a.mark();
      send(t, t.a, `DR${BANK_Q}|${BANK_OPEN_A}`);
      await waitLine(t.a, /^EL/, m, "in", 5000);
      await sleep(t.h, 500);
    };
    const step = async (pkt: string, expect: RegExp): Promise<void> => {
      const m = t.a.mark();
      send(t, t.a, pkt);
      await waitLine(t.a, expect, m, "in", 4000).catch(() =>
        note(`${pkt}: sin ${expect}`),
      );
      await sleep(t.h, 500);
    };

    // 1ª apertura (banco vacío): movimientos.
    {
      const mark = t.h.log.mark();
      await openBank();
      await step(`EMO+${g1.guid}|4`, /^EsKO\+/); // parcial
      await step(`EMO+${g1.guid}|6`, /^EsKO\+/); // el resto de la pila
      await step(`EMO+${g2.guid}|5`, /^EsKO\+/); // otra pila entera
      // Al retirar se usa el guid del objeto del banco (la pila de la bolsa se creó aparte).
      const bankG1 = /^EsKO\+(\d+)\|/.exec(
        inLines(t, mark, t.a).find((l) => l.startsWith("EsKO+")) ?? "",
      )?.[1];
      note(`guid de la pila en el banco: ${bankG1} (en la bolsa ${g1.guid})`);
      await step(`EMO-${bankG1}|3`, /^EsKO/); // retirar parcial
      await step(`EMO-${g2.guid}|5`, /^EsKO-/); // retirar total (g2 se movió con su guid)
      await step("EMG5000", /^EsKG/);
      await step("EMG-2000", /^EsKG/);
      send(t, t.a, "EV");
      await sleep(t.h, 600);
      show("bank-move", inLines(t, mark, t.a), 200);
      saved(dump(t, mark, [t.a], "golden/exchange/bank-move.jsonl"));
    }

    // 20 objetos distintos para la ráfaga (fuera de la captura).
    const stacks: Stack[] = [];
    for (const tpl of BURST_TEMPLATES) {
      stacks.push(await giveItem(t, t.a, tpl, 1));
    }
    console.log(`ráfaga: ${stacks.length} pilas`);

    // 2ª apertura (banco con una pila y kamas): `Im020`, `ECK5`, `EL`.
    {
      const mark = t.h.log.mark();
      await openBank();
      show("bank-open", inLines(t, mark, t.a), 300);
      saved(dump(t, mark, [t.a], "golden/exchange/bank-open.jsonl"));
    }

    // Ráfaga: 20 `EMO+` seguidos sin esperar.
    {
      const mark = t.h.log.mark();
      const m = t.a.mark();
      const t0 = t.h.clock.now();
      for (const s of stacks) send(t, t.a, `EMO+${s.guid}|1`);
      const sentMs = t.h.clock.now() - t0;
      await sleep(t.h, 6000);
      const got = inLines(t, m, t.a);
      const stored = got.filter((l) => /^EsKO\+/.test(l));
      const others = got.filter(
        (l) => !/^(EsKO\+|OR|OQ|Ow|As|ZPR)/.test(l) && l !== "",
      );
      const answered = new Set(
        stored.map((l) => /^EsKO\+(\d+)\|/.exec(l)?.[1]).filter(Boolean),
      );
      const lost = stacks.filter((s) => !answered.has(String(s.guid)));
      show("burst", got, 140);
      note(
        `ráfaga: enviados 20 EMO+ en ${sentMs} ms; EsKO+ recibidos ${stored.length}; sin confirmación ${lost.length} (${lost.map((s) => s.template).join(",")}); otros paquetes: ${JSON.stringify(others.slice(0, 8))}`,
      );
      saved(dump(t, mark, [t.a], "golden/exchange/bank-burst.jsonl"));
      // Retirada de todo lo de la ráfaga, también seguida (para el ejecutor inverso).
      const mark2 = t.h.log.mark();
      const m2 = t.a.mark();
      for (const s of stacks) send(t, t.a, `EMO-${s.guid}|1`);
      await sleep(t.h, 6000);
      const back = inLines(t, m2, t.a).filter((l) => /^EsKO-/.test(l));
      note(`ráfaga de retirada: EsKO- recibidos ${back.length} de 20`);
      saved(dump(t, mark2, [t.a], "golden/exchange/bank-burst-out.jsonl"));
    }
    send(t, t.a, "EV");
    await sleep(t.h, 800);
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- trade
async function stepTrade(): Promise<void> {
  const t = await openTeam({ accounts: 3, heroes: false });
  try {
    const idC = ownId(t.c);
    const a1 = await giveItem(t, t.b, 371, 5);
    const a2 = await giveItem(t, t.b, 372, 3);
    const c1 = await giveItem(t, t.c, 377, 4);
    await giveKamas(t, t.b, 1000);
    await giveKamas(t, t.c, 500);
    await sleep(t.h, 500);

    // trade-full
    {
      const mark = t.h.log.mark();
      const mb = t.b.mark();
      const mc = t.c.mark();
      send(t, t.b, `ER1|${idC}`);
      await waitLine(t.b, /^ERK/, mb);
      await waitLine(t.c, /^ERK/, mc);
      send(t, t.c, "EA");
      await waitLine(t.b, /^ECK1/, mb);
      await waitLine(t.c, /^ECK1/, mc);
      await sleep(t.h, 300);
      send(t, t.b, `EMO+${a1.guid}|5`);
      await waitLine(t.b, /^EMK/, mb);
      await waitLine(t.c, /^EmK/, mc);
      await sleep(t.h, 250);
      send(t, t.b, "EMG300");
      await waitLine(t.b, /^EMKG/, mb);
      await sleep(t.h, 250);
      send(t, t.c, `EMO+${c1.guid}|4`);
      await waitLine(t.c, /^EMKO\+/, mc);
      await sleep(t.h, 250);
      send(t, t.c, "EMG200");
      await sleep(t.h, 400);
      send(t, t.b, "EK");
      await waitLine(t.b, /^EK1/, mb);
      await sleep(t.h, 250);
      // Cambio de oferta con uno ya listo: los dos vuelven a EK0.
      const mb2 = t.b.mark();
      send(t, t.c, "EMG250");
      await waitLine(t.b, /^EK0/, mb2);
      await sleep(t.h, 300);
      send(t, t.b, "EK");
      await sleep(t.h, 250);
      const mb3 = t.b.mark();
      const mc3 = t.c.mark();
      send(t, t.c, "EK");
      await waitLine(t.b, /^EV/, mb3, "in", 8000);
      await waitLine(t.c, /^EV/, mc3, "in", 8000);
      await sleep(t.h, 1500);
      show("trade-full b", inLines(t, mark, t.b), 160);
      show("trade-full c", inLines(t, mark, t.c), 160);
      saved(dump(t, mark, [t.b, t.c], "golden/exchange/trade-full.jsonl"));
    }

    // trade-cancel
    {
      const mark = t.h.log.mark();
      const mb = t.b.mark();
      const mc = t.c.mark();
      send(t, t.b, `ER1|${idC}`);
      await waitLine(t.b, /^ERK/, mb);
      await waitLine(t.c, /^ERK/, mc);
      send(t, t.c, "EA");
      await waitLine(t.b, /^ECK1/, mb);
      await waitLine(t.c, /^ECK1/, mc);
      await sleep(t.h, 300);
      send(t, t.b, `EMO+${a2.guid}|3`);
      await waitLine(t.b, /^EMK/, mb);
      await sleep(t.h, 300);
      send(t, t.c, "EK");
      await sleep(t.h, 300);
      const mb2 = t.b.mark();
      const mc2 = t.c.mark();
      send(t, t.b, "EV");
      await waitLine(t.b, /^EV/, mb2, "in", 5000);
      await waitLine(t.c, /^EV/, mc2, "in", 5000);
      await sleep(t.h, 800);
      show("trade-cancel b", inLines(t, mark, t.b), 160);
      show("trade-cancel c", inLines(t, mark, t.c), 160);
      saved(dump(t, mark, [t.b, t.c], "golden/exchange/trade-cancel.jsonl"));
    }

    // request-error: 'E' (el otro está en otro mapa) y 'O' (el otro está en un diálogo).
    {
      const mark = t.h.log.mark();
      // Jugador que no existe: `target == null` da 'E' igual que uno en otro mapa
      // (GameClient.java:5560-5568); mover a Dctres de mapa fallaba a veces al cargar.
      let m = t.b.mark();
      send(t, t.b, "ER1|99999");
      const e1 = await waitLine(t.b, /^ERE/, m, "in", 4000).catch(() => null);
      note(`ER1 con un jugador inexistente: ${e1?.line ?? "sin ERE"}`);
      const npc = npcOnMap(t.c, WELCOME_NPC);
      const mc = t.c.mark();
      send(t, t.c, `DC${npc}`);
      await waitLine(t.c, /^DQ/, mc, "in", 5000);
      await sleep(t.h, 400);
      m = t.b.mark();
      send(t, t.b, `ER1|${idC}`);
      const e2 = await waitLine(t.b, /^ERE/, m, "in", 4000).catch(() => null);
      note(`ER1 con el otro en un diálogo: ${e2?.line ?? "sin ERE"}`);
      send(t, t.c, "DV");
      await sleep(t.h, 500);
      show("request-error b", inLines(t, mark, t.b), 160);
      saved(dump(t, mark, [t.b, t.c], "golden/exchange/request-error.jsonl"));
    }
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- main
const STEPS: Record<string, () => Promise<void>> = {
  dialog: stepDialog,
  shop: stepShop,
  bank: stepBank,
  trade: stepTrade,
};

async function restore(snap: WorldSnapshot): Promise<void> {
  // El game guarda al personaje al cerrar la sesión: espera antes de tocar el SQL.
  await new Promise((r) => setTimeout(r, 4000));
  const r = await restoreWorld(snap);
  console.log(`restauración: cambió=${r.changed} ${r.ms} ms`);
}

const wanted = process.argv.slice(2);
{
  const run = wanted.length > 0 ? wanted : Object.keys(STEPS);
  const snap = await snapshotWorld([...NAMES]);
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
    await restore(snap);
  }
  console.log("--- resumen");
  for (const s of summary) console.log(s);
  for (const n of notes) console.log(`NOTA ${n}`);
  if (failed !== null) process.exitCode = 1;
}
