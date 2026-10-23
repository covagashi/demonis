/**
 * record-sprint20 [paso ...]  (sprint 20, T2)
 *
 * Graba con el bot contra Demonis REAL (docker) las capturas de Héroes II en formato C9
 * (anonimizado, sin la consola de admin `BA`/`BAT`). Con tres cuentas (`dctest1` = Dcuno, MJ;
 * `dctest2` = Dcdos; `dctest3` = Dctres) y `YHQE1` tras `ASK`. Cada paso abre su propio equipo,
 * graba y deja a los personajes en casa (`PV`, `.resetmaitre`, `resetCharacter`). Pasos:
 *
 *   read rate grant prepare refused world-follow sets-consumables quests commands
 *   quest-sync transfer inventory fight controlinvo
 *
 * Sin argumentos ejecuta todos, en ese orden. Se ejecuta desde `client/`:
 * `pnpm exec tsx tools/bot/scripts/record-sprint20.ts [paso ...]`. Requiere el Docker de
 * `server/` levantado y `pnpm bot setup` hecho. Lo que no se pudo grabar se anota en
 * `sprints/reports/sprint-20-t2.md`. No hay parsers aquí: se graban las líneas crudas.
 *
 * Sintaxis verificada en `server/game/src/command/CommandAdmin.kt` (`ITEM <plantilla> <cantidad>
 * [nombre]`, `SPAWN <idMonstruo>,<nivelMin>,<nivelMax>`, `ENDFIGHT 0|1`, `TP <mapa> <celda>
 * [nombre]`, `ADDQUEST/DELQUEST <misión> <nombre>`) y `CommandPlayer.kt` (`.groupe`, `.tp`,
 * `.maitre`, `.resetmaitre`, `.controlinvo`).
 */

import { selectIsMyTurn } from "@dc/game-core";

import { admin } from "../src/flows/admin";
import { enterWorld } from "../src/flows/enterWorld";
import { type BotSession, createBotSession } from "../src/session";
import {
  closeTeam,
  dump,
  entries,
  openTeam,
  ownId,
  read,
  send,
  sendBM,
  sleep,
  type Team,
  tp,
  waitLine,
  yht,
  yhtAction,
} from "./sprint20-lib";

/** Mapa de las peleas y de los traslados (celda 400 libre; el de sprint 17). */
const FIGHT_MAP = 10000;
const HOME_MAP = 10298;
const FIGHT_CELL = 400;
/** Mapa y celda del PNJ de misión (plantilla 876, pregunta 3772, respuesta 3400, misión 188). */
const QUEST_MAP = 10305;
const QUEST_NPC_TEMPLATE = 876;
const QUEST_QUESTION = 3772;
const QUEST_RESPONSE = 3400;
const QUEST_ID = 188;
/** Larve Bleue, grado 2 (monstruo 31, nivel 2 a 2). */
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
}

const ids = (...bots: BotSession[]): string => bots.map(ownId).join(",");

function show(label: string, reply: { raw: string } | null): void {
  console.log(
    `${label}: ${reply === null ? "(sin respuesta)" : reply.raw.slice(0, 300)}`,
  );
}

// ---------------------------------------------------------------- read
async function stepRead(): Promise<void> {
  const t = await openTeam();
  try {
    const mark = t.h.log.mark();
    // Fuera de pelea: las tres.
    for (const bs of t.all) show(`read ${bs.id}`, await read(t, bs));
    // En pelea: la principal ataca un grupo débil (colocación y turno activo).
    await tp(t, t.a, FIGHT_MAP, FIGHT_CELL);
    await spawnAndAttack(t, t.a);
    show("read colocación", await read(t, t.a));
    await placeAndReady(t.a, true);
    show("read activa", await read(t, t.a));
    await t.a.waitForState((st) => selectIsMyTurn(st), { timeoutMs: 40_000 });
    show("read en mi turno", await read(t, t.a));
    await endFight(t, t.a);
    show("read tras pelea", await read(t, t.a));
    saved(dump(t, mark, [t.a, t.b, t.c], "golden/heroes/read.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- rate
async function stepRate(): Promise<void> {
  const t = await openTeam();
  try {
    await sleep(t.h, 600);
    const mark = t.h.log.mark();
    const ok1 = await yht(t, t.b, "read");
    // Segundo `read` inmediato (< 400 ms): el servidor no contesta.
    send(t, t.b, `YHT|${"0".repeat(8)}-0000-4000-8000-000000000001|read`);
    await sleep(t.h, 1200);
    const ignored = entries(t, mark, [t.b], "in").some((e) =>
      e.line.startsWith("YHT|00000000-0000-4000-8000-000000000001|"),
    );
    show("read 1", ok1);
    console.log(`segundo read respondido: ${ignored}`);
    if (ignored)
      note("read-rate: el segundo read a menos de 400 ms SÍ fue respondido");
    // Un tercero, con el hueco respetado, vuelve a responder.
    show("read 3", await read(t, t.b));
    // Dos más muy seguidos con uuid propio: primero responde y el segundo no.
    const u1 = "11111111-1111-4111-8111-111111111111";
    const u2 = "22222222-2222-4222-8222-222222222222";
    await sleep(t.h, 500);
    const since = t.b.mark();
    send(t, t.b, `YHT|${u1}|read`);
    send(t, t.b, `YHT|${u2}|read`);
    await sleep(t.h, 1200);
    const got = entries(t, since, [t.b], "in")
      .filter((e) => e.line.startsWith("YHT|"))
      .map((e) => e.line.slice(4, 40));
    console.log(`respuestas a dos read seguidos: ${JSON.stringify(got)}`);
    saved(dump(t, mark, [t.b], "golden/heroes/read-rate.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- grant
async function stepGrant(): Promise<void> {
  const t = await openTeam();
  try {
    const mark = t.h.log.mark();
    const g = await yhtAction(t, t.a, "grant", ["group", ids(t.b, t.c)]);
    show("grant", g);
    const grant = String(g?.json.grant ?? "");
    show("b group", await yhtAction(t, t.b, "group", [grant]));
    show("c group", await yhtAction(t, t.c, "group", [grant]));
    await sleep(t.h, 500);
    for (const bs of t.all) show(`read ${bs.id}`, await read(t, bs));
    saved(dump(t, mark, t.all, "golden/heroes/grant-group.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- prepare
/** Una etapa del plan: `grant` del maestro a todos y la acción de cada destinatario. */
async function stage(
  t: Team,
  action: string,
  targets: BotSession[],
): Promise<void> {
  const g = await yhtAction(t, t.a, "grant", [action, ids(...targets)]);
  show(`grant ${action}`, g);
  const grant = String(g?.json.grant ?? "");
  for (const bs of targets) {
    show(`${action} ${bs.id}`, await yhtAction(t, bs, action, [grant]));
  }
  await sleep(t.h, 300);
}

async function stepPrepare(): Promise<void> {
  const t = await openTeam();
  try {
    // La tercera empieza lejos para que `travel` tenga efecto en ella.
    await tp(t, t.c, FIGHT_MAP, FIGHT_CELL);
    const mark = t.h.log.mark();
    for (const bs of t.all) show(`read previa ${bs.id}`, await read(t, bs));
    for (const action of ["group", "travel", "unfollow", "follow", "loot-on"]) {
      await stage(t, action, [t.b, t.c]);
    }
    // Segunda pasada con `loot-off` y un `follow` repetido (`already`).
    await stage(t, "follow", [t.b, t.c]);
    await stage(t, "loot-off", [t.b, t.c]);
    for (const bs of t.all) show(`read final ${bs.id}`, await read(t, bs));
    saved(dump(t, mark, t.all, "golden/heroes/prepare.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- refused
async function stepRefused(): Promise<void> {
  const t = await openTeam();
  try {
    const mark = t.h.log.mark();
    // 1. `seq` repetido y no creciente.
    show(
      "world-follow seq 5",
      await yhtAction(t, t.b, "world-follow", ["1"], { seq: 5 }),
    );
    t.seq.set(t.b.id, 5);
    show(
      "world-follow seq 5 otra vez",
      await yhtAction(t, t.b, "world-follow", ["1"], { seq: 5 }),
    );
    show(
      "world-follow seq 3",
      await yhtAction(t, t.b, "world-follow", ["0"], { seq: 3 }),
    );
    // 2. Mismo uuid con la misma petición (devuelve lo guardado) y con otra (uncertain).
    const fixed = "33333333-3333-4333-8333-333333333333";
    show(
      "uuid repetido igual 1",
      await yhtAction(t, t.b, "world-follow", ["0"], { seq: 6, uuid: fixed }),
    );
    show(
      "uuid repetido igual 2",
      await yhtAction(t, t.b, "world-follow", ["0"], { seq: 6, uuid: fixed }),
    );
    show(
      "uuid repetido distinta",
      await yhtAction(t, t.b, "world-follow", ["legacy"], {
        seq: 7,
        uuid: fixed,
      }),
    );
    t.seq.set(t.b.id, 7);
    // 3. Acciones sin grant y con parámetros no permitidos.
    show("group sin grant", await yhtAction(t, t.b, "group", ["no-existe"]));
    show("acción desconocida", await yhtAction(t, t.b, "teleport", ["x"]));
    show("grant con 0 ids", await yhtAction(t, t.a, "grant", ["group", "0"]));
    show(
      "grant acción mala",
      await yhtAction(t, t.a, "grant", ["nuke", ids(t.b)]),
    );
    // 4. Grant caducado tras 31 s.
    const g = await yhtAction(t, t.a, "grant", ["group", ids(t.b)]);
    show("grant (caducará)", g);
    await sleep(t.h, 31_000);
    show(
      "group con grant caducado",
      await yhtAction(t, t.b, "group", [String(g?.json.grant ?? "")]),
    );
    // 5. `follow` sin grupo (mismo mapa).
    const g3 = await yhtAction(t, t.a, "grant", ["follow", ids(t.b)]);
    show(
      "follow sin grupo",
      await yhtAction(t, t.b, "follow", [String(g3?.json.grant ?? "")]),
    );
    // 6. Con grupo, `follow` con una de las dos en otro mapa.
    const g6 = await yhtAction(t, t.a, "grant", ["group", ids(t.b, t.c)]);
    for (const bs of [t.b, t.c])
      await yhtAction(t, bs, "group", [String(g6?.json.grant ?? "")]);
    await tp(t, t.c, FIGHT_MAP, FIGHT_CELL);
    await sleep(t.h, 1500);
    const g2 = await yhtAction(t, t.a, "grant", ["follow", ids(t.b, t.c)]);
    show("grant follow", g2);
    show(
      "follow b",
      await yhtAction(t, t.b, "follow", [String(g2?.json.grant ?? "")]),
    );
    show(
      "follow c en otro mapa",
      await yhtAction(t, t.c, "follow", [String(g2?.json.grant ?? "")]),
    );
    // 6b. El mismo grant ya consumido.
    show(
      "follow b con grant consumido",
      await yhtAction(t, t.b, "follow", [String(g2?.json.grant ?? "")]),
    );
    // 7. El grant es de otra acción.
    const g4 = await yhtAction(t, t.a, "grant", ["group", ids(t.b)]);
    show(
      "grant de otra acción",
      await yhtAction(t, t.b, "travel", [String(g4?.json.grant ?? "")]),
    );
    // 8. El maestro se pide el grant a sí mismo.
    const g5 = await yhtAction(t, t.a, "grant", ["group", ids(t.a)]);
    show(
      "maestro destinatario",
      await yhtAction(t, t.a, "group", [String(g5?.json.grant ?? "")]),
    );
    saved(dump(t, mark, t.all, "golden/heroes/refused.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- world-follow
async function stepWorldFollow(): Promise<void> {
  const t = await openTeam();
  try {
    const mark = t.h.log.mark();
    show("read inicial", await read(t, t.b));
    for (const value of ["0", "1", "legacy"]) {
      show(
        `world-follow ${value}`,
        await yhtAction(t, t.b, "world-follow", [value]),
      );
      show(`read tras ${value}`, await read(t, t.b));
    }
    show(
      "world-follow inválido",
      await yhtAction(t, t.b, "world-follow", ["2"]),
    );
    // Se deja como empezó (`worldManaged:false`) aunque se cierra la conexión.
    await yhtAction(t, t.b, "world-follow", ["0"]);
    saved(dump(t, mark, [t.b], "golden/heroes/world-follow.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- sets-consumables
async function stepSetsConsumables(): Promise<void> {
  const t = await openTeam();
  try {
    const mark = t.h.log.mark();
    show("sets", await yht(t, t.a, "sets"));
    show("consumables", await yht(t, t.a, "consumables"));
    show("sets b", await yht(t, t.b, "sets"));
    show("consumables b (vacío)", await yht(t, t.b, "consumables"));
    saved(dump(t, mark, [t.a, t.b], "golden/heroes/sets-consumables.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- quests
const JOURNAL_QUESTS = [
  172, 181, 182, 183, 184, 185, 193, 194, 198, 200, 231, 232, 245,
];

async function stepQuests(): Promise<void> {
  const t = await openTeam();
  const name = t.c.state.character?.name ?? "Dctres";
  try {
    for (const q of JOURNAL_QUESTS) {
      await admin(t.a, `ADDQUEST ${q} ${name}`, { quietMs: 200 });
    }
    const mark = t.h.log.mark();
    const p0 = await yht(t, t.c, "quests||0");
    show("quests página 0", p0);
    const token = String(p0?.json.token ?? "");
    show("quests página 1", await yht(t, t.c, `quests|${token}|1`));
    show("quests página 2 (ausente)", await yht(t, t.c, `quests|${token}|2`));
    show("quests token malo", await yht(t, t.c, `quests|${"0".repeat(36)}|1`));
    show("quests de b (sin misiones)", await yht(t, t.b, "quests||0"));
    saved(dump(t, mark, [t.b, t.c], "golden/heroes/quests.jsonl"));
  } finally {
    for (const q of JOURNAL_QUESTS) {
      try {
        await admin(t.a, `DELQUEST ${q} ${name}`, { quietMs: 200 });
      } catch {
        // seguir limpiando
      }
    }
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- commands
async function chatCommand(
  t: Team,
  bs: BotSession,
  text: string,
): Promise<void> {
  const since = bs.mark();
  sendBM(bs, text);
  await sleep(t.h, 1200);
  const got = entries(t, since, [bs], "in").filter((e) =>
    /^(BN|cs|Im)/.test(e.line),
  );
  console.log(`${text}: ${got.map((e) => e.line).join(" // ")}`);
}

async function stepCommands(): Promise<void> {
  const t = await openTeam();
  try {
    await tp(t, t.c, FIGHT_MAP, FIGHT_CELL);
    const mark = t.h.log.mark();
    await chatCommand(t, t.a, ".tp"); // sin grupo
    await chatCommand(t, t.a, ".maitre"); // sin grupo
    await chatCommand(t, t.a, ".groupe");
    await chatCommand(t, t.a, ".groupe"); // ya agrupados
    await chatCommand(t, t.a, ".tp");
    await chatCommand(t, t.a, ".maitre");
    await chatCommand(t, t.a, ".maitre"); // ya esclavos
    show("read b", await read(t, t.b));
    await chatCommand(t, t.a, ".resetmaitre");
    show("read b tras resetmaitre", await read(t, t.b));
    saved(dump(t, mark, t.all, "golden/heroes/commands.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- quest-sync
/** Id del PNJ en el mapa (negativo) por plantilla, tal como llegó en `GM`. */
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

/** Habla con el PNJ y elige la respuesta de misión; devuelve el `YHQ` que llega. */
async function talkAndAccept(
  t: Team,
  npcId: number,
): Promise<{ characterId: string; ticket: string }> {
  const since = t.a.mark();
  send(t, t.a, `DC${npcId}`);
  await waitLine(t.a, new RegExp(`^DQ${QUEST_QUESTION}\\|`), since, "in", 5000);
  send(t, t.a, `DR${QUEST_QUESTION}|${QUEST_RESPONSE}`);
  const yhq = await waitLine(t.a, /^YHQ\|/, since, "in", 5000);
  send(t, t.a, "DV");
  await sleep(t.h, 300);
  const [, characterId, ticket] = yhq.line.split("|");
  return { characterId: characterId ?? "", ticket: ticket ?? "" };
}

async function replay(
  t: Team,
  bs: BotSession,
  characterId: string,
  ticket: string,
): Promise<string[]> {
  const since = bs.mark();
  send(t, bs, `YHQ|${characterId}|${ticket}`);
  await sleep(t.h, 1800);
  const got = entries(t, since, [bs], "in").map((e) => e.line);
  console.log(
    `replay ${bs.id}: ${JSON.stringify(got.filter((l) => !/^(GM|GA|GDM|GDK)/.test(l)))}`,
  );
  return got;
}

async function stepQuestSync(): Promise<void> {
  const t = await openTeam();
  const names = t.all.map((b) => b.state.character?.name ?? "");
  const del = async (): Promise<void> => {
    for (const n of names) {
      try {
        await admin(t.a, `DELQUEST ${QUEST_ID} ${n}`, { quietMs: 200 });
      } catch {
        // no la tenía
      }
    }
  };
  try {
    await del();
    await tp(t, t.a, QUEST_MAP, -1);
    await tp(t, t.b, QUEST_MAP, -1);
    await tp(t, t.c, FIGHT_MAP, FIGHT_CELL);
    await sleep(t.h, 800);
    const npcId = npcOnMap(t.a, QUEST_NPC_TEMPLATE);
    console.log(`PNJ ${QUEST_NPC_TEMPLATE} en el mapa como ${npcId}`);
    const mark = t.h.log.mark();
    // Ronda 1: b en el mapa del PNJ (sincroniza) y c lejos (no sincronizada).
    const r1 = await talkAndAccept(t, npcId);
    console.log(`YHQ ronda 1: ${JSON.stringify(r1)}`);
    await replay(t, t.b, r1.characterId, r1.ticket);
    await replay(t, t.c, r1.characterId, r1.ticket);
    // Ticket ya usado por b y ticket inventado: el servidor calla.
    await replay(t, t.b, r1.characterId, r1.ticket);
    await replay(
      t,
      t.b,
      r1.characterId,
      "00000000-0000-4000-8000-000000000000",
    );
    // Ronda 2: la principal repite la misión; b ya la tiene (sin cambios) y c llega al mapa.
    await admin(t.a, `DELQUEST ${QUEST_ID} ${names[0]}`, { quietMs: 200 });
    await tp(t, t.c, QUEST_MAP, -1);
    await sleep(t.h, 800);
    const r2 = await talkAndAccept(t, npcId);
    console.log(
      `YHQ ronda 2: ${JSON.stringify(r2)}; c en mapa ${t.c.state.map?.id} celda ${t.c.state.actors.get(ownId(t.c))?.cell}`,
    );
    show("read c antes del reenvío", await read(t, t.c));
    await replay(t, t.b, r2.characterId, r2.ticket);
    await replay(t, t.c, r2.characterId, r2.ticket);
    saved(dump(t, mark, t.all, "golden/heroes/quest-sync.jsonl"));
  } finally {
    await del();
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- objetos (auxiliares)
interface Stack {
  guid: number;
  template: number;
  quantity: number;
}

/** Pilas que llegaron por `OAKO<guid>~<plantilla>~<cantidad>~<posición>~<efectos>` (todo en hex). */
function oakoStacks(t: Team, bs: BotSession, since: number): Stack[] {
  const out: Stack[] = [];
  for (const e of entries(t, since, [bs], "in")) {
    const m = /^OAKO([0-9a-f]+)~([0-9a-f]+)~([0-9a-f]+)~/.exec(e.line);
    if (m === null) continue;
    out.push({
      guid: Number.parseInt(m[1] ?? "", 16),
      template: Number.parseInt(m[2] ?? "", 16),
      quantity: Number.parseInt(m[3] ?? "", 16),
    });
  }
  return out;
}

/** `ITEM <plantilla> <cantidad> <nombre>` desde la consola de la principal y espera el `OAKO`/`OQ`. */
async function giveItem(
  t: Team,
  target: BotSession,
  template: number,
  quantity: number,
): Promise<void> {
  const since = target.mark();
  const name = target.state.character?.name ?? "";
  await admin(t.a, `ITEM ${template} ${quantity} ${name}`, { quietMs: 400 });
  await waitLine(target, /^(OAKO|OQ)/, since, "in", 5000);
}

/** Borra todo lo que `bs` recibió en esta ejecución (`Od<guid>|<cantidad>`). */
async function deleteStacks(
  t: Team,
  bs: BotSession,
  stacks: Stack[],
): Promise<void> {
  for (const st of stacks) {
    send(t, bs, `OM${st.guid}|-1`); // por si quedó equipado
    await sleep(t.h, 150);
    send(t, bs, `Od${st.guid}|${st.quantity}`);
    await sleep(t.h, 150);
  }
}

// ---------------------------------------------------------------- transfer
const TRANSFER_ITEMS = [
  { template: 468, quantity: 5 },
  { template: 289, quantity: 7 },
];

async function stepTransfer(): Promise<void> {
  const t = await openTeam({ accounts: 3 });
  const given: Stack[] = [];
  try {
    const mark = t.h.log.mark();
    // Antes: se dan los objetos al donante (`dctest2`) con la consola.
    const since = t.b.mark();
    for (const it of TRANSFER_ITEMS)
      await giveItem(t, t.b, it.template, it.quantity);
    given.push(...oakoStacks(t, t.b, since));
    console.log(`pilas del donante: ${JSON.stringify(given)}`);
    if (given.length < 2)
      throw new Error("el donante no recibió las dos pilas");
    const donor = t.b;
    const receiver = t.c;
    const idR = ownId(receiver);
    // 1 Invitación: el donante invita al receptor.
    let m = donor.mark();
    let m2 = receiver.mark();
    send(t, donor, `ER1|${idR}`);
    await waitLine(donor, /^ERK/, m);
    await waitLine(receiver, /^ERK/, m2);
    // 2 Aceptar.
    m = donor.mark();
    m2 = receiver.mark();
    send(t, receiver, "EA");
    await waitLine(donor, /^ECK/, m);
    await waitLine(receiver, /^ECK/, m2);
    // 3 Añadir las pilas.
    for (const st of given) {
      m = donor.mark();
      m2 = receiver.mark();
      send(t, donor, `EMO+${st.guid}|${st.quantity}`);
      await waitLine(donor, /^EMK/, m);
      await waitLine(receiver, /^EmK/, m2);
      await sleep(t.h, 200);
    }
    // 4 Listo del donante.
    m = donor.mark();
    send(t, donor, "EK");
    await waitLine(donor, /^EK1/, m);
    // 5 Listo del receptor: cierra el intercambio.
    m = donor.mark();
    m2 = receiver.mark();
    send(t, receiver, "EK");
    await waitLine(donor, /^EV/, m, "in", 8000);
    await waitLine(receiver, /^EV/, m2, "in", 8000);
    await sleep(t.h, 1200);
    // `Ow` y cualquier `OAKO`/`OR`/`OQ` posterior ya están en el log.
    saved(
      dump(t, mark, [donor, receiver], "golden/exchange/hero-transfer.jsonl"),
    );
    const got = oakoStacks(t, receiver, mark);
    console.log(`pilas recibidas: ${JSON.stringify(got)}`);
    // Limpieza: el receptor se queda las pilas; se borran (fuera de la captura).
    await deleteStacks(t, receiver, got);
    await deleteStacks(t, donor, given);
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- inventory
const HAT = 39;

async function stepInventory(): Promise<void> {
  const t = await openTeam({ accounts: 2 });
  const given: Stack[] = [];
  try {
    // Se dan objetos a `dctest2`, sale y vuelve a entrar para grabar un `ASK` con objetos.
    const since = t.b.mark();
    for (const it of [
      { template: 468, quantity: 5 },
      { template: 289, quantity: 7 },
      { template: HAT, quantity: 1 },
    ]) {
      await giveItem(t, t.b, it.template, it.quantity);
    }
    given.push(...oakoStacks(t, t.b, since));
    t.b.do({ type: "disconnect" });
    await sleep(t.h, 3000);
    const b2 = createBotSession(t.h, "h4");
    const mark = t.h.log.mark();
    await enterWorld(b2, { account: "dctest2", character: "Dcdos" });
    await sleep(t.h, 500);
    const stacks = oakoStacks(t, b2, 0);
    void stacks;
    const guidOf = (tpl: number): number => {
      const g = given.find((x) => x.template === tpl);
      if (g === undefined) throw new Error(`falta la pila ${tpl}`);
      return g.guid;
    };
    // `OQ`: suma a una pila existente.
    const m1 = b2.mark();
    await admin(t.a, "ITEM 468 3 Dcdos", { quietMs: 400 });
    await waitLine(b2, /^OQ/, m1, "in", 5000);
    // `OAKO`: una pila nueva.
    const m2 = b2.mark();
    await admin(t.a, "ITEM 1898 2 Dcdos", { quietMs: 400 });
    await waitLine(b2, /^OAKO/, m2, "in", 5000);
    const extra = oakoStacks(t, b2, m2);
    // `OM`: equipar y desequipar el sombrero.
    const m3 = b2.mark();
    send(t, b2, `OM${guidOf(HAT)}|0`);
    await sleep(t.h, 1200);
    send(t, b2, `OM${guidOf(HAT)}|-1`);
    await sleep(t.h, 1200);
    console.log(
      `OM: ${JSON.stringify(entries(t, m3, [b2], "in").map((e) => e.line.slice(0, 80)))}`,
    );
    // `OQ` por borrado parcial y `OR` por borrado total.
    const m4 = b2.mark();
    send(t, b2, `Od${guidOf(289)}|3`);
    await waitLine(b2, /^OQ/, m4, "in", 5000);
    send(t, b2, `Od${guidOf(289)}|4`);
    await waitLine(b2, /^OR/, m4, "in", 5000);
    await sleep(t.h, 800);
    saved(dump(t, mark, [b2], "golden/item/inventory-basic.jsonl"));
    await deleteStacks(t, b2, [
      { guid: guidOf(468), template: 468, quantity: 8 },
      { guid: guidOf(HAT), template: HAT, quantity: 1 },
      ...extra,
    ]);
    t.all.push(b2);
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- pelea (auxiliares)
async function spawnAndAttack(t: Team, gm: BotSession): Promise<number> {
  const before = new Set(gm.state.actors.keys());
  const texts = await admin(gm, `SPAWN ${SPAWN}`, { quietMs: 500 });
  console.log(`SPAWN ${SPAWN}: ${JSON.stringify(texts)}`);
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
  if (group === undefined) throw new Error("el SPAWN no creó un grupo");
  const r = gm.do({ type: "attackGroup", groupId: group.id });
  if (!r.ok) throw new Error(`attackGroup rechazado: ${r.reason}`);
  await gm.waitForState(
    (s) => s.fight?.phase === "placement" && s.fight.myTeam !== null,
    { timeoutMs: 10_000 },
  );
  void t;
  return group.id;
}

/**
 * Pulsa «listo». Con `place` coloca antes en una celda libre de su equipo; en equipo con
 * esclavos no se coloca: el servidor ya los ha puesto a todos y mover al maestro choca con ellos.
 */
async function placeAndReady(gm: BotSession, place = false): Promise<void> {
  const fight = gm.state.fight;
  if (place) {
    const mine = fight?.placementCells[fight.myTeam ?? 0] ?? [];
    const occupied = new Set(
      [...(fight?.fighters.values() ?? [])].map((f) => f.cell),
    );
    const free = mine.find((c) => !occupied.has(c));
    if (free !== undefined) {
      gm.do({ type: "fightPlace", cell: free });
      await gm.waitForState(
        (s) => s.fight?.fighters.get(ownId(gm))?.cell === free,
        {
          timeoutMs: 5000,
        },
      );
    }
  }
  gm.do({ type: "fightReady", ready: true });
  await gm.waitForState((s) => s.fight?.phase === "active", {
    timeoutMs: 10_000,
  });
}

async function endFight(t: Team, gm: BotSession): Promise<void> {
  const mark = gm.mark();
  await admin(gm, "ENDFIGHT 1", { quietMs: 300 });
  await gm.waitForPacket("fight.end", { since: mark, timeoutMs: 10_000 });
  await gm.waitForState(
    (s) =>
      s.phase === "world" &&
      s.fight === null &&
      s.map?.id === (gm.state.map?.id ?? HOME_MAP) &&
      s.map.loaded,
    { timeoutMs: 15_000 },
  );
  await sleep(t.h, 300);
}

// ---------------------------------------------------------------- fight
/** Hora (ms del log) de la primera línea de `bs` que cumple `re` desde `since`. */
function firstAt(
  t: Team,
  bs: BotSession,
  re: RegExp,
  since: number,
  dir: "in" | "out" = "in",
): number | null {
  const hit = entries(t, since, [bs], dir).find((e) => re.test(e.line));
  return hit === undefined ? null : hit.t;
}

async function stepFight(): Promise<void> {
  const t = await openTeam();
  try {
    // Sin teletransportes: los tres empiezan en casa (mapa 10298, celda 314) y la escena es
    // reproducible. Preparar con las cinco etapas del plan (`group`, `travel`, `unfollow`,
    // `follow`, `loot-on`); el maestro es Dcuno.
    for (const action of ["group", "travel", "unfollow", "follow", "loot-on"]) {
      await stage(t, action, [t.b, t.c]);
    }
    await sleep(t.h, 500);
    const mark = t.h.log.mark();
    await spawnAndAttack(t, t.a);
    const attack = entries(t, mark, [t.a], "out").find(
      (e) => !e.line.startsWith("BA"),
    );
    const attackAt = attack?.t ?? null;
    console.log(`ataque de la principal: ${attack?.line} en t=${attackAt}`);
    const gjk: Record<string, number | null> = {};
    for (const bs of [t.a, t.b, t.c]) {
      gjk[bs.id] = firstAt(t, bs, /^GJK/, mark);
      console.log(
        `${bs.id}: GJK en t=${gjk[bs.id]} (${attackAt === null || gjk[bs.id] === null ? "?" : (gjk[bs.id] as number) - attackAt} ms tras el ataque); fase=${bs.state.fight?.phase}`,
      );
    }
    // La principal pulsa listo; las secundarias ya están colocadas y la pelea empieza para todas.
    await sleep(t.h, 1500);
    await placeAndReady(t.a);
    for (const bs of [t.b, t.c]) {
      await bs.waitForState((s) => s.fight?.phase === "active", {
        timeoutMs: 10_000,
      });
    }
    // Cada sesión juega su turno desde su propio socket (aquí, pasar).
    const passed = new Set<string>();
    const last = new Map<string, number>();
    for (let guard = 0; guard < 12 && passed.size < 3; guard++) {
      const who = await Promise.race(
        [t.a, t.b, t.c].map((bs) =>
          bs
            .waitForState(
              (s) =>
                selectIsMyTurn(s) &&
                (s.fight?.turnSerial ?? 0) > (last.get(bs.id) ?? 0),
              { timeoutMs: 40_000 },
            )
            .then(() => bs),
        ),
      );
      last.set(who.id, who.state.fight?.turnSerial ?? 0);
      const turnMark = who.mark();
      const r = who.do({ type: "passTurn" });
      console.log(
        `turno ${who.state.fight?.turnSerial} de ${who.id}: passTurn ${r.ok ? "ok" : r.reason}`,
      );
      await who.waitForPacket((p) => p.kind === "fight.turnEnd", {
        since: turnMark,
        timeoutMs: 10_000,
      });
      passed.add(who.id);
    }
    const endMark = t.h.log.mark();
    await admin(t.a, "ENDFIGHT 1", { quietMs: 300 });
    for (const bs of [t.a, t.b, t.c]) {
      await bs.waitForPacket("fight.end", {
        since: endMark,
        timeoutMs: 10_000,
      });
    }
    for (const bs of [t.a, t.b, t.c]) {
      await bs.waitForState(
        (s) =>
          s.phase === "world" &&
          s.fight === null &&
          s.map?.id === HOME_MAP &&
          s.map.loaded,
        { timeoutMs: 15_000 },
      );
    }
    await sleep(t.h, 500);
    saved(dump(t, 0, t.all, "scenarios/sprint20-fight-3.jsonl"));
    console.log(`GJK por sesión: ${JSON.stringify(gjk)}; ataque t=${attackAt}`);
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- controlinvo
/** Invocación de Tofu (hechizo 34); `LSPELL` se lo enseña a Dcdos, que es Yopuka. */
const SUMMON_SPELL = 34;

async function stepControlInvo(): Promise<void> {
  const t = await openTeam({ accounts: 2 });
  try {
    await admin(t.a, `LSPELL ${SUMMON_SPELL} Dcdos`, { quietMs: 400 });
    sendBM(t.b, ".controlinvo");
    await sleep(t.h, 800);
    const mark = t.h.log.mark();
    // La principal deja un grupo débil en su celda; Dcdos lo ataca solo.
    const before = new Set(t.b.state.actors.keys());
    await admin(t.a, `SPAWN ${SPAWN}`, { quietMs: 500 });
    await t.b.waitForState(
      (s) =>
        [...s.actors.values()].some(
          (x) => x.kind === "monsterGroup" && !before.has(x.id),
        ),
      { timeoutMs: 5000 },
    );
    const group = [...t.b.state.actors.values()].find(
      (x) => x.kind === "monsterGroup" && !before.has(x.id),
    );
    if (group === undefined) throw new Error("sin grupo");
    t.b.do({ type: "attackGroup", groupId: group.id });
    await t.b.waitForState((s) => s.fight?.phase === "placement", {
      timeoutMs: 10_000,
    });
    await placeAndReady(t.b, true);
    await t.b.waitForState((s) => selectIsMyTurn(s), { timeoutMs: 40_000 });
    const me = t.b.state.fight?.fighters.get(ownId(t.b));
    const cell = me?.cell ?? 0;
    console.log(`Dcdos en la celda ${cell}`);
    for (const delta of [1, -1, 15, -15, 14, -14, 29, -29]) {
      const target = cell + delta;
      const m = t.b.mark();
      send(t, t.b, `GA300${SUMMON_SPELL};${target}`);
      await sleep(t.h, 1500);
      const got = entries(t, m, [t.b], "in").map((e) => e.line.slice(0, 70));
      console.log(`cast en ${target}: ${JSON.stringify(got)}`);
      if (got.some((l) => /^GA;181/.test(l))) break;
    }
    // Pasa el turno y deja que llegue el turno de la invocación (y del monstruo).
    const turnMark = t.b.mark();
    t.b.do({ type: "passTurn" });
    await sleep(t.h, 12_000);
    console.log(
      `tras pasar: ${JSON.stringify(
        entries(t, turnMark, [t.b], "in")
          .map((e) => e.line.slice(0, 50))
          .filter((l) => /^(GTS|AI|Aa|GTF|GA;)/.test(l)),
      )}`,
    );
    saved(dump(t, mark, [t.b], "golden/heroes/controlinvo.jsonl"));
    const lines = entries(t, mark, [t.b], "in").map((e) => e.line);
    const hasAI = lines.some((l) => /^AI/.test(l));
    const hasAa = lines.some((l) => /^Aa/.test(l));
    note(`controlinvo: AI recibido=${hasAI}, Aa recibido=${hasAa}`);
    t.b.do({ type: "leaveFight" });
    await sleep(t.h, 1500);
  } finally {
    sendBM(t.b, ".controlinvo");
    await sleep(t.h, 500);
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- main
const STEPS: Record<string, () => Promise<void>> = {
  read: stepRead,
  rate: stepRate,
  grant: stepGrant,
  prepare: stepPrepare,
  refused: stepRefused,
  "world-follow": stepWorldFollow,
  "sets-consumables": stepSetsConsumables,
  quests: stepQuests,
  commands: stepCommands,
  "quest-sync": stepQuestSync,
  transfer: stepTransfer,
  inventory: stepInventory,
  fight: stepFight,
  controlinvo: stepControlInvo,
};

const wanted = process.argv.slice(2);
{
  const run = wanted.length > 0 ? wanted : Object.keys(STEPS);
  for (const name of run) {
    const fn = STEPS[name];
    if (fn === undefined) {
      console.error(`paso desconocido: ${name}`);
      process.exit(2);
    }
    console.log(`=== ${name}`);
    await fn();
  }
  console.log("--- resumen");
  for (const s of summary) console.log(s);
  for (const n of notes) console.log(`NOTA ${n}`);
}
