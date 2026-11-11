/**
 * record-sprint53-gold [paso ...]  (sprint 53, T5: goldens de los prefijos `sinGolden`)
 *
 * Graba con el bot contra Demonis REAL (docker) una captura por recorrido para que cada paquete de
 * `docs/parity/protocol.md` tenga un ejemplo real en `fixtures/golden/` (regla 9 de `client/AGENTS.md`).
 * Formato C9 anonimizado. Cada paso lista los prefijos que cubre. Sin argumentos ejecuta todos.
 * Se ejecuta desde `client/`:
 * `pnpm exec tsx tools/bot/scripts/record-sprint53-gold.ts [paso ...] [--no-restore]`.
 * Requiere el Docker de `server/` levantado. Al acabar devuelve el mundo con `restoreWorld`.
 */

import { execFile } from "node:child_process";

import { selectIsMyTurn } from "@dc/game-core";
import { distance } from "@dc/game-core/rules";
import { out } from "@dc/protocol";

import { admin } from "../src/flows/admin";
import { enterWorld } from "../src/flows/enterWorld";
import {
  restoreWorld,
  snapshotWorld,
  withGameStopped,
} from "../src/flows/worldSnapshot";
import { type BotHarness, createBotHarness } from "../src/harness";
import { type BotSession, createBotSession } from "../src/session";
import {
  closeTeam,
  dump,
  entries,
  openTeam,
  send,
  sendBM,
  sleep,
  type Team,
  tp,
  waitLine,
} from "./sprint20-lib";

const NAMES = ["Dcuno", "Dcdos", "Dctres"] as const;
/** Columnas de `players` que `snapshotWorld` no guarda y que algún paso puede tocar. */
const EXTRA_COLUMNS = [
  "class",
  "secondary_class",
  "sexe",
  "gfx",
  "size",
  "wife",
  "title",
  "emotes",
  "morphMode",
  "needRestat",
  "parcho",
  "isParcho",
  "totalKills",
  "deathCount",
  "alvl",
  "alignement",
  "honor",
  "deshonor",
  "color1",
  "color2",
  "color3",
  "storeObjets",
  "seeSeller",
  "logged",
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

function sql(db: string, statement: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      "docker",
      [
        "exec",
        "demonis-mariadb",
        "mariadb",
        "-uroot",
        "-pdemonis",
        "-N",
        db,
        "-e",
        statement,
      ],
      (err, stdout, stderr) => {
        if (err) reject(new Error(`${stderr}${String(err)}`));
        else resolve(stdout.trim());
      },
    );
  });
}

function show(
  t: Team | BotHarness,
  label: string,
  since: number,
  bs: BotSession,
): void {
  console.log(`${label} (${bs.state.character?.name ?? bs.id}):`);
  for (const e of entries(t, since, [bs])) {
    console.log(`   ${e.dir === "in" ? "<" : ">"} ${e.line.slice(0, 220)}`);
  }
}

/** Avisos globales del servidor (`WorldBoss`), aleatorios y ajenos a la prueba. */
const quiet = (e: { line: string }): boolean => !e.line.includes("WorldBoss");

const settle = (t: Team, ms = 500): Promise<void> => sleep(t.h, ms);

/** Manda una línea cruda y espera (o no) una respuesta; nunca lanza por silencio. */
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

/** Ejecuta una intención y falla si el cliente la rechaza. */
function act(bs: BotSession, intent: Parameters<BotSession["do"]>[0]): void {
  const r = bs.do(intent);
  if (!r.ok) {
    throw new Error(
      `${intent.type} rechazada: ${(r as { reason: string }).reason}`,
    );
  }
}

/** Sentencias que devuelven las columnas extra, las cuentas y los regalos a su valor actual. */
async function extraRows(): Promise<string[]> {
  const players = await sql(
    "demonis_login",
    `SELECT CONCAT('UPDATE players SET ',${EXTRA_COLUMNS.map((c) => `'\`${c}\`=',QUOTE(\`${c}\`)`).join(",',',")},' WHERE id=',id,';') FROM players WHERE name IN ('Dcuno','Dcdos','Dctres') ORDER BY id`,
  );
  const accounts = await sql(
    "demonis_login",
    "SELECT CONCAT('UPDATE accounts SET points=',points,' WHERE guid=',guid,';') FROM accounts WHERE guid IN (16,17,18) ORDER BY guid",
  );
  const gifts = await sql(
    "demonis_game",
    "SELECT CONCAT('UPDATE demonis_game.gifts SET objects=',QUOTE(objects),' WHERE id=',id,';') FROM gifts WHERE id IN (16,17,18) ORDER BY id",
  );
  return [players, accounts, gifts].flatMap((x) => x.split("\n"));
}

// ---------------------------------------------------------------- charpick
const GIFT_ACCOUNT = 16;
const GIFT_TEMPLATE = 289;

/**
 * HS (los dos sentidos), ALf, r (rpong), AG y AR: en el mundo `HS`, de vuelta en la lista de
 * personajes `ALf`, `rpong`, el regalo (`Ag1` y `AG<plantilla>|<personaje>`) y `AR<id>`.
 */
async function stepCharpick(): Promise<void> {
  const before = await sql(
    "demonis_game",
    `SELECT objects FROM gifts WHERE id=${GIFT_ACCOUNT}`,
  );
  await sql(
    "demonis_game",
    `UPDATE gifts SET objects='${GIFT_TEMPLATE},1,0' WHERE id=${GIFT_ACCOUNT}`,
  );
  const h = createBotHarness();
  const bs = createBotSession(h, "h1");
  try {
    await enterWorld(bs, { account: "dctest1", character: "Dcuno" });
    const mark = h.log.mark();
    act(bs, { type: "switchCharacter" });
    const pick = await bs.waitForPhase("charPick", { timeoutMs: 20_000 });
    await sleep(h, 800);
    const id = pick.account?.characters?.find((c) => c.name === "Dcuno")?.id;
    if (id === undefined) throw new Error("Dcuno no está en la lista");
    h.transport.send(bs.id, "ALf");
    await sleep(h, 800);
    h.transport.send(bs.id, out.basic.rpong("1"));
    await sleep(h, 400);
    console.log("regalos:", JSON.stringify(bs.state.account?.gifts));
    act(bs, {
      type: "attributeGift",
      templateId: GIFT_TEMPLATE,
      characterId: id,
    });
    await sleep(h, 1200);
    h.transport.send(bs.id, out.game.resetCharacter(id));
    await sleep(h, 1000);
    show(h, "charpick", mark, bs);
    saved(
      dump(h, mark, [bs], "golden/account/charpick.jsonl", { filter: quiet }),
    );
    act(bs, { type: "selectCharacter", characterId: id });
    await bs.waitForPhase("world", { timeoutMs: 20_000 });
  } finally {
    bs.do({ type: "disconnect" });
    await h.close();
    await sql(
      "demonis_game",
      `UPDATE gifts SET objects='${before}' WHERE id=${GIFT_ACCOUNT}`,
    );
  }
}

// ---------------------------------------------------------------- fight
const DUEL_MAP = 10000;
const WIDTH = 15;
const BOW = 88;
const GLYPH = 17;
const SELF_SPELL = 144;

const idOf = (bs: BotSession): number => bs.state.character?.id ?? -1;

async function tpMap(
  gm: BotSession,
  target: BotSession,
  mapId: number,
  cell: number,
): Promise<void> {
  const mark = target.mark();
  const name = target.state.character?.name ?? "";
  await admin(gm, `TP ${mapId} ${cell} ${name}`, { quietMs: 300 });
  if (target.state.map?.id !== mapId || !target.state.map.loaded) {
    await target.waitForPacket("map.loaded", {
      since: mark,
      timeoutMs: 10_000,
    });
  }
  await target.waitForState(
    (s) =>
      s.map?.id === mapId &&
      s.map.loaded &&
      s.actors.get(s.character?.id ?? -1)?.cell === cell,
    { timeoutMs: 10_000 },
  );
}

/** `ITEM <plantilla> <cantidad> <nombre>` y devuelve el guid de la pila. */
async function giveItem(
  t: Team,
  target: BotSession,
  template: number,
  qty = 1,
): Promise<number> {
  const since = target.mark();
  const name = target.state.character?.name ?? "";
  await admin(t.a, `ITEM ${template} ${qty} ${name}`, { quietMs: 250 });
  await waitLine(target, /^(OAKO|OQ)/, since, "in", 5000).catch(() => {
    throw new Error(`ITEM ${template}: sin OAKO`);
  });
  await sleep(t.h, 300);
  for (const item of target.state.inventory.items.values()) {
    if (item.templateId === template && item.position === -1) return item.guid;
  }
  throw new Error(`ITEM ${template}: sin pila`);
}

function sendAndWait(
  t: Team,
  bs: BotSession,
  line: string,
  re: RegExp,
  timeoutMs = 4000,
): Promise<string | null> {
  const m = bs.mark();
  send(t, bs, line);
  return waitLine(bs, re, m, "in", timeoutMs)
    .then((e) => e.line)
    .catch(() => {
      note(`sin respuesta a ${line} (${re})`);
      return null;
    });
}

/**
 * Duelo Dcuno contra Dcdos con Dctres de espectador en el mapa. Cubre GA902 y GA901 (rechazar y
 * aceptar el reto), fN fP fH fS y Go (opciones de la pelea), fL y fD (lista y detalle, desde
 * Dctres), Gm (mover a la colocación), GR (listo y no listo), GA303 (arma), SLA (enfriamiento
 * del hechizo al empezar el turno) y GDZ y GDC (el glifo desaparece).
 */
async function stepFight(): Promise<void> {
  const t = await openTeam({ accounts: 3, heroes: false });
  const [a, b, c] = [t.a, t.b, t.c];
  const idA = idOf(a);
  const idB = idOf(b);
  try {
    await tpMap(a, a, DUEL_MAP, 400);
    await tpMap(a, b, DUEL_MAP, 414);
    await tpMap(a, c, DUEL_MAP, 100);
    const bow = await giveItem(t, a, BOW);
    act(a, { type: "equipItem", guid: bow, position: 1 });
    await settle(t, 600);
    await admin(a, `LSPELL ${GLYPH} Dcuno`, { quietMs: 400 });
    await settle(t, 800);
    console.log(
      `armas: ${[...a.state.inventory.items.values()].filter((i) => i.position === 1).length}; hechizos ${[...a.state.spells.byId.keys()].join(",")}`,
    );

    const mark = t.h.log.mark();
    // Reto rechazado y reto aceptado.
    send(t, a, out.fight.challenge(idB));
    await waitLine(b, /^GA;900/, mark, "in", 5000);
    send(t, b, out.fight.refuseChallenge(idA));
    await settle(t, 800);
    send(t, a, out.fight.challenge(idB));
    await waitLine(b, /^GA;900/, mark + 1, "in", 5000).catch(() => null);
    await settle(t, 400);
    send(t, b, out.fight.acceptChallenge(idA));
    await Promise.all(
      [a, b].map((s) =>
        s.waitForState(
          (st) => st.fight?.phase === "placement" && st.fight.myTeam !== null,
          { timeoutMs: 10_000 },
        ),
      ),
    );
    await settle(t, 500);
    // Opciones de la pelea (las tres que vuelven a la normalidad al repetirlas) y el aviso al mapa.
    for (const o of ["lock", "partyOnly", "help", "spectators"] as const) {
      send(t, a, out.fight.toggleOption(o));
      await settle(t, 350);
      send(t, a, out.fight.toggleOption(o));
      await settle(t, 350);
    }
    // Dctres mira la lista de peleas y el detalle de la del duelo.
    const list = await sendAndWait(t, c, out.fight.listFights(), /^fL/);
    console.log(`fL: ${list}`);
    const fightId = Number(/^fL(\d+);/.exec(list ?? "")?.[1] ?? NaN);
    if (Number.isFinite(fightId)) {
      await sendAndWait(t, c, out.fight.fightDetails(fightId), /^fD/);
    } else note(`fL sin id de pelea: ${list}`);

    // Colocación: a distancia 2 (el arco alcanza de 2 a 6).
    const cellsA = a.state.fight?.placementCells[0] ?? [];
    const cellsB = b.state.fight?.placementCells[1] ?? [];
    let pa = cellsA[0];
    let pb = cellsB[0];
    for (const x of cellsA) {
      for (const y of cellsB) {
        if (distance(x, y, WIDTH) === 2) {
          pa = x;
          pb = y;
        }
      }
    }
    if (pa === undefined || pb === undefined) throw new Error("sin celdas");
    console.log(
      `colocación: ${pa} (${cellsA.length}) y ${pb} (${cellsB.length})`,
    );
    // `Gm<id>;<celda>`: mover al propio luchador a otra celda libre, y luego a la elegida.
    const other = cellsA.find((x) => x !== pa);
    if (other !== undefined) {
      send(t, a, out.fight.moveControlled(idA, other));
      await settle(t, 500);
    }
    send(t, a, out.fight.moveControlled(idA, pa));
    await settle(t, 500);
    send(t, b, out.fight.place(pb));
    await settle(t, 500);
    // Listo, no listo y listo.
    send(t, a, out.fight.ready(true));
    await settle(t, 400);
    send(t, a, out.fight.ready(false));
    await settle(t, 400);
    send(t, a, out.fight.ready(true));
    await settle(t, 400);
    send(t, b, out.fight.ready(true));
    await Promise.all(
      [a, b].map((s) =>
        s.waitForState((st) => st.fight?.phase === "active", {
          timeoutMs: 10_000,
        }),
      ),
    );

    // Turnos.
    const fighters = (bs: BotSession) => bs.state.fight?.fighters;
    const enemyCell = (bs: BotSession): number => {
      const me = idOf(bs);
      for (const f of fighters(bs)?.values() ?? []) {
        if (f.id !== me && !f.dead) return f.cell;
      }
      return -1;
    };
    const turnOf = async (bs: BotSession, after: number): Promise<void> => {
      await bs.waitForState(
        (s) => selectIsMyTurn(s) && (s.fight?.turnSerial ?? 0) > after,
        { timeoutMs: 40_000 },
      );
    };
    let serial = 0;
    let glyphGone = false;
    let aTurns = 0;
    for (let round = 1; round <= 8 && !glyphGone; round++) {
      const who = await Promise.race([
        turnOf(a, serial).then(() => a),
        turnOf(b, serial).then(() => b),
      ]);
      serial = who.state.fight?.turnSerial ?? serial + 1;
      const isA = who === a;
      console.log(
        `ronda ${round}: turno de ${isA ? "Dcuno" : "Dcdos"} (${serial})`,
      );
      await settle(t, 600);
      if (isA) aTurns += 1;
      if (isA && aTurns <= 2) {
        // Hechizo sobre sí mismo (enfriamiento) y glifo en una celda vacía.
        const me = fighters(a)?.get(idA);
        if (me !== undefined) {
          if (aTurns === 1) {
            send(t, a, out.fight.castSpell(SELF_SPELL, me.cell));
            await settle(t, 1800);
            const occupied = new Set(
              [...(fighters(a)?.values() ?? [])].map((f) => f.cell),
            );
            const target = [
              me.cell - 1,
              me.cell + 1,
              me.cell + 14,
              me.cell - 14,
              me.cell + 15,
              me.cell - 15,
            ].find(
              (x) =>
                !occupied.has(x) &&
                x > 0 &&
                distance(me.cell, x, WIDTH) <= 3 &&
                distance(me.cell, x, WIDTH) >= 1,
            );
            if (target !== undefined) {
              send(t, a, out.fight.castSpell(GLYPH, target));
              await settle(t, 1800);
            }
          } else {
            send(t, a, out.fight.weaponAttack(enemyCell(a)));
            await settle(t, 2000);
          }
        }
      }
      send(t, who, out.fight.pass());
      await settle(t, 700);
      glyphGone = entries(t, mark, [a], "in").some((e) =>
        e.line.startsWith("GDZ-"),
      );
    }
    // Dcdos abandona y la pelea acaba.
    send(t, b, out.fight.leave());
    await Promise.all(
      [a, b].map((s) =>
        s.waitForState((st) => st.fight === null && st.map?.loaded === true, {
          timeoutMs: 15_000,
        }),
      ),
    ).catch(() => note("la pelea no terminó con GQ"));
    await settle(t, 800);
    show(t, "fight a", mark, a);
    saved(
      dump(t, mark, [a, b, c], "golden/fight/duel-options.jsonl", {
        filter: quiet,
      }),
    );
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- stats
const HAT = 8619;
const TRES_ACCOUNT = 18;

/**
 * Dctres (nivel 30): AN (`LEVEL` de la consola), Apk y Apc (reiniciar características), OAEL (un
 * objeto de nivel 40 no se equipa), OdE (borrar con un guid ilegible), AC (cambio de clase `wL<clase>`
 * pagado con los puntos de la cuenta) y SD (bajar un hechizo). Dcuno equipa y quita un casco de
 * panoplia de clase para SB.
 */
async function stepStats(): Promise<void> {
  // La cuenta se carga con el game: los puntos se cambian con el game parado.
  await withGameStopped([
    `UPDATE accounts SET points=1000 WHERE guid=${TRES_ACCOUNT};`,
  ]);
  const t = await openTeam({ accounts: 3, heroes: false });
  const [a, c] = [t.a, t.c];
  try {
    const mark = t.h.log.mark();
    await admin(a, "LEVEL 31 Dctres", { quietMs: 500 });
    await waitLine(c, /^AN/, mark, "in", 5000);
    await settle(t, 500);
    send(t, c, out.game.resetStats(true));
    await settle(t, 800);
    send(t, c, out.game.resetStats(false));
    await settle(t, 800);
    // Subir y bajar un hechizo.
    const spell = 141;
    send(t, c, out.hud.upgradeSpell(spell));
    await settle(t, 800);
    send(t, c, out.hud.downgradeSpell(spell));
    await settle(t, 800);
    // Objeto de nivel 40 con 31 de nivel y borrado imposible.
    const hat = await giveItem(t, c, HAT);
    send(t, c, out.item.move(hat, 6));
    await settle(t, 800);
    send(t, c, "Odx|1");
    await settle(t, 800);
    // Cambio de clase (1 = Feca): el servidor lo aplica pero no contesta (ver el informe), por eso la línea se quita de la captura.
    await sendAndWait(t, c, "wl", /^bOC/, 5000);
    await settle(t, 800);
    await sendAndWait(t, c, "wL1", /^AC/, 30_000);
    await settle(t, 800);
    show(t, "stats", mark, c);
    saved(dump(t, mark, [c], "golden/char/progress.jsonl", { filter: quiet }));

    // Dcuno: casco de panoplia de clase.
    const m2 = t.h.log.mark();
    const hatA = await giveItem(t, a, HAT);
    send(t, a, out.item.move(hatA, 6));
    await settle(t, 1000);
    send(t, a, out.item.move(hatA, -1));
    await settle(t, 1000);
    show(t, "sb", m2, a);
    saved(
      dump(t, m2, [a], "golden/item/class-set.jsonl", {
        filter: (e) => quiet(e) && !e.line.startsWith("BA"),
      }),
    );
  } finally {
    await closeTeam(t);
    await withGameStopped([
      `UPDATE accounts SET points=0 WHERE guid=${TRES_ACCOUNT};`,
    ]);
  }
}

// ---------------------------------------------------------------- marriage
/**
 * GA619 y GA618 (rechazar y aceptar la boda: Dcuno en la celda 282 y Dcdos, mujer, en la 297; el
 * servidor no mira que sea la iglesia), FS (la pareja en la lista de amigos, tras `FL`) y FJ (ir con
 * ella y seguirla). Dcdos pasa a ser mujer con el game parado.
 */
async function stepMarriage(): Promise<void> {
  await withGameStopped([
    "UPDATE players SET sexe=1, gfx=81 WHERE name='Dcdos';",
  ]);
  const t = await openTeam({ accounts: 2, heroes: false });
  const [a, b] = [t.a, t.b];
  const idA = idOf(a);
  const idB = idOf(b);
  try {
    await tpMap(a, a, DUEL_MAP, 282);
    await tpMap(a, b, DUEL_MAP, 297);
    await settle(t, 800);
    const mark = t.h.log.mark();
    // Primera vuelta: Dcuno acepta y Dcdos rechaza.
    send(t, a, out.basic.acceptMarriage(idA));
    await settle(t, 800);
    send(t, b, out.basic.refuseMarriage(idB));
    await settle(t, 1000);
    // Segunda vuelta: aceptan los dos.
    send(t, a, out.basic.acceptMarriage(idA));
    await settle(t, 800);
    send(t, b, out.basic.acceptMarriage(idB));
    await settle(t, 1500);
    // La pareja en la lista de amigos, ir a su lado y seguirla.
    await sendAndWait(t, a, out.friends.list(), /^FS/, 4000);
    await tpMap(a, a, 10298, 314);
    await settle(t, 800);
    send(t, a, out.friends.joinSpouse());
    await settle(t, 2000);
    send(t, a, out.friends.followSpouse(true));
    await settle(t, 800);
    send(t, a, out.friends.followSpouse(false));
    await settle(t, 800);
    show(t, "marriage", mark, a);
    saved(
      dump(t, mark, [a, b], "golden/friends/marriage.jsonl", { filter: quiet }),
    );
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- store
/**
 * Em (`EmKO+` al poner un objeto a la venta en la tienda propia), Eq (los dos sentidos: pedir el
 * modo mercante y la tasa) y EQ (confirmarlo; el servidor expulsa al jugador). Dcdos.
 */
async function stepStore(): Promise<void> {
  const t = await openTeam({ accounts: 2, heroes: false });
  const b = t.b;
  try {
    const guid = await giveItem(t, b, 289, 5);
    const mark = t.h.log.mark();
    await sendAndWait(t, b, out.exchange.openOwnStore(idOf(b)), /^ECK/, 4000);
    await sendAndWait(
      t,
      b,
      out.exchange.sellInStore(guid, 2, 1000),
      /^EmK/,
      4000,
    );
    send(t, b, "EV");
    await settle(t, 800);
    await sendAndWait(t, b, out.exchange.askMerchantMode(), /^Eq/, 4000);
    send(t, b, out.exchange.confirmMerchantMode());
    await settle(t, 2000);
    show(t, "store", mark, b);
    saved(
      dump(t, mark, [b], "golden/exchange/merchant-mode.jsonl", {
        filter: quiet,
      }),
    );
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- misc
const HOUSE = { doorMap: 30, doorCell: 309, stand: 324 } as const;
const ga = (cell: number, skill: number): string => `GA500${cell};${skill}`;

/** YHQE1, hV (cerrar el diálogo de compra de una casa) y Rs (vender un cercado ajeno). */
async function stepMisc(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  const a = t.a;
  try {
    const m1 = t.h.log.mark();
    send(t, a, out.demonis.heroesEnable());
    await settle(t, 1500);
    saved(dump(t, m1, [a], "golden/heroes/enable.jsonl", { filter: quiet }));

    await tpMap(a, a, HOUSE.doorMap, HOUSE.stand);
    await settle(t, 800);
    const m2 = t.h.log.mark();
    await sendAndWait(t, a, ga(HOUSE.doorCell, 97), /^hCK/, 4000);
    send(t, a, out.house.closeDialog());
    await settle(t, 1000);
    show(t, "hV", m2, a);
    saved(
      dump(t, m2, [a], "golden/house/close-dialog.jsonl", { filter: quiet }),
    );

    await tp(t, a, 8743, -1);
    await settle(t, 800);
    const m3 = t.h.log.mark();
    send(t, a, "Rs500000");
    await settle(t, 1500);
    show(t, "Rs", m3, a);
    saved(dump(t, m3, [a], "golden/mount/sell-park.jsonl", { filter: quiet }));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- ac
/** AC: el cambio de clase de la tienda (`wl` abre, `wL<clase>` paga con los puntos de la cuenta). */
async function stepAc(): Promise<void> {
  await withGameStopped([
    `UPDATE accounts SET points=1000 WHERE guid=${TRES_ACCOUNT};`,
  ]);
  const t = await openTeam({ accounts: 3, heroes: false });
  const c = t.c;
  try {
    const mark = t.h.log.mark();
    send(t, c, "wl");
    await settle(t, 500);
    await sendAndWait(t, c, "wL1", /^AC/, 150_000);
    await settle(t, 2000);
    show(t, "ac", mark, c);
    saved(
      dump(t, mark, [c], "golden/char/class-change.jsonl", { filter: quiet }),
    );
  } finally {
    await closeTeam(t);
    await withGameStopped([
      `UPDATE accounts SET points=0 WHERE guid=${TRES_ACCOUNT};`,
    ]);
  }
}

// ---------------------------------------------------------------- admin (BA, BAT2)
/**
 * BA y BAT2: `PANEL_ADMIN` (contesta `ÑP<capacidades>|...`) y `MAPA_PARAMETROS <capacidades>` con el
 * mismo valor, que contesta por la consola `BAT2` (`CommandAdmin.java:4163-4181`). Se guarda la
 * consola entera porque el volcado normal la quita.
 */
async function stepAdmin(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  const a = t.a;
  const before = await sql(
    "demonis_game",
    "SELECT CONCAT_WS('#', IFNULL(capabilities,'NULL')) FROM maps WHERE id=10298",
  ).catch(() => "");
  try {
    const mark = t.h.log.mark();
    const m = a.mark();
    send(t, a, "BAPANEL_ADMIN");
    const panel = await waitLine(a, /^ÑP/, m, "in", 4000).catch(() => null);
    console.log(`panel: ${panel?.line}`);
    const caps = /^ÑP(-?\d+)\|/.exec(panel?.line ?? "")?.[1];
    if (caps === undefined) throw new Error("sin ÑP");
    await settle(t, 600);
    const m2 = a.mark();
    send(t, a, `BAMAPA_PARAMETROS ${caps}`);
    await waitLine(a, /^BAT2/, m2, "in", 5000).catch(() =>
      note("sin BAT2 tras MAPA_PARAMETROS"),
    );
    await settle(t, 800);
    show(t, "admin", mark, a);
    saved(
      dump(t, mark, [a], "golden/basic/admin-console.jsonl", {
        keepAdmin: true,
        filter: quiet,
      }),
    );
  } finally {
    await closeTeam(t);
    console.log(`maps.capabilities antes: ${before}`);
  }
}

// ---------------------------------------------------------------- guildtab (gU)
/**
 * gU: la acción 19 de una respuesta de PNJ (`Action.java:1006`, abre la pestaña de casas del gremio,
 * `gUT`). La base de pruebas no tiene ninguna respuesta con esa acción: con el game parado se añade
 * a la respuesta 203 de Rish Claymore (mapa 753) y al acabar se borra.
 */
async function stepGuildTab(): Promise<void> {
  await withGameStopped([
    "DELETE FROM demonis_game.npc_reponses_actions WHERE ID=203 AND type=19;",
    "INSERT INTO demonis_game.npc_reponses_actions (ID,type,args,nom) VALUES (203,19,'','sprint 53 gU');",
  ]);
  const t = await openTeam({ accounts: 1, heroes: false });
  const a = t.a;
  try {
    await tp(t, a, 753, -1);
    await settle(t, 800);
    let npc: number | null = null;
    for (const x of a.state.actors.values()) {
      if (x.wire.type === "npc" && x.wire.templateId === 38) npc = x.id;
    }
    if (npc === null) throw new Error("sin Rish Claymore");
    const mark = t.h.log.mark();
    act(a, { type: "talkTo", actorId: npc });
    await a
      .waitForState((s) => s.dialog !== null && s.dialog !== undefined, {
        timeoutMs: 5000,
      })
      .catch(() => note("sin estado de diálogo"));
    await settle(t, 600);
    send(t, a, out.dialog.answer(100, 203));
    await settle(t, 1500);
    send(t, a, "DV");
    await settle(t, 600);
    show(t, "gU", mark, a);
    saved(dump(t, mark, [a], "golden/guild/open-tab.jsonl", { filter: quiet }));
  } finally {
    await closeTeam(t);
    await withGameStopped([
      "DELETE FROM demonis_game.npc_reponses_actions WHERE ID=203 AND type=19;",
    ]);
  }
}

// ---------------------------------------------------------------- ghost (GF)
/** GF: «liberar el alma» (`GamePackets.kt:104`, `Player.setGhost`). */
async function stepGhost(): Promise<void> {
  const t = await openTeam({ accounts: 2, heroes: false });
  const b = t.b;
  try {
    const mark = t.h.log.mark();
    send(t, b, out.basic.freeSoul());
    await settle(t, 3000);
    show(t, "GF", mark, b);
    saved(
      dump(t, mark, [b], "golden/basic/free-soul.jsonl", { filter: quiet }),
    );
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- sign (dCK)
/** dCK: el cartel de la celda 230 del mapa 7411 (objeto 1531) abre un documento al usarlo. */
async function stepSign(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  const a = t.a;
  try {
    await tp(t, a, 7411, -1);
    await settle(t, 800);
    const mark = t.h.log.mark();
    const r = a.do({ type: "moveTo", cell: 230 });
    console.log(`moveTo: ${JSON.stringify(r)}`);
    await settle(t, 4000);
    if (entries(t, mark, [a], "in").every((e) => !e.line.startsWith("dCK"))) {
      for (const skill of [104, 109, 151]) {
        send(t, a, ga(230, skill));
        await settle(t, 1500);
      }
    }
    show(t, "dCK", mark, a);
    saved(
      dump(t, mark, [a], "golden/document/sign-open.jsonl", { filter: quiet }),
    );
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- gde (GDE)
const PARK = { map: 8743, obj: 586 } as const;

/**
 * GDE: con una montura en el cercado, un gesto del dueño (`eU2`..`eU10`) la mueve y el servidor manda
 * `GDE|<celda>;4` (`Mount.moveMounts`, `EnvironmentPackets.kt`). Cercado público 8743.
 */
async function stepGde(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  const a = t.a;
  try {
    await tp(t, a, PARK.map, -1);
    await settle(t, 800);
    await admin(a, "LEVEL 60", { quietMs: 600 });
    const cert = await giveItem(t, a, 7811, 1);
    const mark = t.h.log.mark();
    await exchange(t, a, ga(PARK.obj, 175), /^ECK16/, 900);
    const c1 = await exchange(t, a, `ErC${cert}`, /^Ee/);
    const id = Number(/^E[ef][+~](-?\d+):/.exec(c1 ?? "")?.[1] ?? NaN);
    if (!Number.isFinite(id)) throw new Error(`sin montura: ${c1}`);
    await exchange(t, a, `Efp${id}`, /^Ef/);
    await exchange(t, a, `Rp${id}`, /^Rd/);
    await settle(t, 600);
    for (const emote of [3, 8, 2, 4, 6, 10, 3, 8]) {
      send(t, a, out.basic.emote(emote));
      await settle(t, 2500);
      if (entries(t, mark, [a], "in").some((e) => e.line.startsWith("GDE")))
        break;
    }
    await settle(t, 1500);
    show(t, "gde", mark, a);
    saved(
      dump(t, mark, [a], "golden/mount/park-move.jsonl", { filter: quiet }),
    );
    // Se saca la montura y se libera.
    await exchange(t, a, `Efg${id}`, /^Ef/);
    await exchange(t, a, `Erg${id}`, /^Re/);
    await settle(t, 400);
    await exchange(t, a, "EV", /^EV/);
    await exchange(t, a, "Rf", /^Re/);
    await settle(t, 600);
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- sla (SLA)
/**
 * SLA: con `.groupe` y `.maitre` Dcdos es esclavo de Dcuno y «one windows» queda activo; en una pelea
 * contra monstruos el servidor manda al maestro, al empezar el turno del esclavo, `SL` y
 * `SLA<luchador>,<hechizo>,<celda>,<enfriamiento>` de los hechizos del esclavo con enfriamiento
 * (`Fight.java:1950-1985`, `SocketManager.java:3003-3035`). Dcuno juega los turnos de Dcdos con su socket.
 */
async function stepSla(): Promise<void> {
  const t = await openTeam({ accounts: 2, heroes: false });
  const [a, b] = [t.a, t.b];
  const idA = idOf(a);
  const idB = idOf(b);
  try {
    await tpMap(a, a, DUEL_MAP, 400);
    await tpMap(a, b, DUEL_MAP, 410);
    await settle(t, 800);
    const mark = t.h.log.mark();
    sendBM(a, ".groupe");
    await settle(t, 1500);
    sendBM(a, ".maitre");
    await settle(t, 2500);
    sendBM(a, ".oneWindows");
    await settle(t, 1500);
    const before = new Set(a.state.actors.keys());
    await admin(a, "SPAWN 31,2,2;31,2,2;31,2,2", { quietMs: 500 });
    await a.waitForState(
      (s) =>
        [...s.actors.values()].some(
          (x) => x.kind === "monsterGroup" && !before.has(x.id),
        ),
      { timeoutMs: 5000 },
    );
    const group = [...a.state.actors.values()].find(
      (x) => x.kind === "monsterGroup" && !before.has(x.id),
    );
    if (group === undefined) throw new Error("sin grupo");
    act(a, { type: "attackGroup", groupId: group.id });
    await a.waitForState((s) => s.fight?.phase === "placement", {
      timeoutMs: 15_000,
    });
    await settle(t, 2000);
    send(t, a, out.fight.ready(true));
    await a.waitForState((s) => s.fight?.phase === "active", {
      timeoutMs: 15_000,
    });
    let seen = a.mark();
    let slaveTurns = 0;
    for (let guard = 0; guard < 40 && slaveTurns < 3; guard++) {
      const gts = await waitLine(a, /^GTS-?\d+\|/, seen, "in", 40_000).catch(
        () => null,
      );
      if (gts === null) break;
      seen = gts.seq + 1;
      const who = Number(/^GTS(-?\d+)\|/.exec(gts.line)?.[1]);
      await settle(t, 700);
      if (who === idB) {
        slaveTurns += 1;
        const cell = a.state.fight?.fighters.get(idB)?.cell;
        if (cell !== undefined && slaveTurns === 1) {
          send(t, a, out.fight.castSpell(SELF_SPELL, cell));
          await settle(t, 1800);
        }
        send(t, a, out.fight.pass());
      } else if (who === idA) {
        send(t, a, out.fight.pass());
      }
      await settle(t, 800);
    }
    const endMark = t.h.log.mark();
    await admin(a, "ENDFIGHT 1", { quietMs: 300 });
    await a
      .waitForPacket("fight.end", { since: endMark, timeoutMs: 15_000 })
      .catch(() => null);
    await settle(t, 2000);
    show(t, "sla", mark, a);
    saved(
      dump(t, mark, [a], "golden/fight/cooldown-list.jsonl", { filter: quiet }),
    );
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- collector (H84)
const GUILD = 2;
const COLLECTOR_MAP = 10298;

/**
 * H84: el líder del gremio 2 (Dcuno) pone un recaudador (`placeCollector`, `gH`) y lo retira (`gF<id>`).
 * Con el game parado se sube el gremio (nivel 10, 20 puntos, un recaudador) y al acabar se devuelve
 * la fila y se borran los recaudadores (patrón de `record-sprint53.ts loot`).
 */
async function stepCollector(): Promise<void> {
  const guild = await withGameStopped(
    [
      `UPDATE \`world.entity.guilds\` SET lvl=10, capital=20, maxCollectors=1 WHERE id=${GUILD};`,
      `DELETE FROM demonis_game.percepteurs WHERE guild_id=${GUILD};`,
    ],
    `SELECT CONCAT_WS('#', lvl, capital, maxCollectors, spells, stats) FROM \`world.entity.guilds\` WHERE id=${GUILD}`,
  );
  const [lvl, capital, maxCollectors, spells, stats] = guild.split("#");
  try {
    const t = await openTeam({ accounts: 1, heroes: false });
    const a = t.a;
    try {
      await admin(a, `KAMAS 5000 ${a.state.character?.name ?? ""}`, {
        quietMs: 250,
      });
      await tp(t, a, COLLECTOR_MAP, -1);
      await settle(t, 800);
      const mark = t.h.log.mark();
      await sendAndWait(t, a, "gIT", /^gITM/, 4000);
      await settle(t, 600);
      act(a, { type: "placeCollector" });
      await waitLine(a, /^gT|^Im/, mark, "in", 5000).catch(() =>
        note("sin respuesta a gH"),
      );
      await settle(t, 1200);
      let id: number | null = null;
      for (const x of a.state.actors.values()) {
        if (x.wire.type === "collector") id = x.id;
      }
      if (id === null) throw new Error("gH: sin recaudador en el mapa");
      act(a, { type: "removeCollector", collectorId: id });
      await settle(t, 1500);
      show(t, "collector", mark, a);
      saved(
        dump(t, mark, [a], "golden/guild/collector-place.jsonl", {
          filter: quiet,
        }),
      );
    } finally {
      await closeTeam(t);
    }
  } finally {
    const q = (v: string | undefined): string =>
      `'${(v ?? "").replace(/'/g, "''")}'`;
    await withGameStopped([
      `UPDATE \`world.entity.guilds\` SET lvl=${Number(lvl)}, capital=${Number(capital)}, maxCollectors=${Number(maxCollectors)}, spells=${q(spells)}, stats=${q(stats)} WHERE id=${GUILD};`,
      `DELETE FROM demonis_game.percepteurs WHERE guild_id=${GUILD};`,
    ]);
  }
}

// ---------------------------------------------------------------- main
const STEPS: Record<string, () => Promise<void>> = {
  charpick: stepCharpick,
  fight: stepFight,
  stats: stepStats,
  marriage: stepMarriage,
  store: stepStore,
  misc: stepMisc,
  ac: stepAc,
  admin: stepAdmin,
  guildtab: stepGuildTab,
  ghost: stepGhost,
  gde: stepGde,
  sla: stepSla,
  collector: stepCollector,
  sign: stepSign,
};

void admin;
void closeTeam;
void openTeam;
void tp;
void withGameStopped;

const args = process.argv.slice(2);
const noRestore = args.includes("--no-restore");
const wanted = args.filter((a) => !a.startsWith("--"));
{
  const run = wanted.length > 0 ? wanted : Object.keys(STEPS);
  const snap = await snapshotWorld(NAMES);
  const maxObj = snap.maxObjectId;
  const extraBefore = await extraRows();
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
      const r = await restoreWorld({
        ...snap,
        restoreSql: [
          ...snap.restoreSql,
          `DELETE FROM \`world.entity.obvijevans\` WHERE id > ${maxObj};`,
        ],
      });
      console.log(`restauración: cambió=${r.changed} ${r.ms} ms`);
      const extraAfter = await extraRows();
      if (extraAfter.join("\n") !== extraBefore.join("\n")) {
        console.log("restauración de las columnas extra");
        await withGameStopped(extraBefore.filter((l) => l !== ""));
        const again = await extraRows();
        if (again.join("\n") !== extraBefore.join("\n")) {
          console.error("ATENCIÓN: las columnas extra siguen distintas");
        }
      }
    }
  }
  console.log("--- resumen");
  for (const s of summary) console.log(s);
  if (notes.length > 0) {
    console.log("--- notas");
    for (const n of notes) console.log(n);
  }
  if (failed !== null) process.exitCode = 1;
  process.exit(process.exitCode ?? 0);
}
