/**
 * record-sprint53 [paso ...]  (sprint 53, T2: pruebas reales pendientes)
 *
 * Graba con el bot contra Demonis REAL (docker) las capturas que quedaron como «sin prueba real» en
 * `docs/backlog.md` (huecos del sprint 32). Formato C9 anonimizado, sin la consola de admin `BA`.
 * Pasos:
 *
 *   forget   H04: `spell/forget` (`SF+` del Dopeul, `SF<id>` olvida, `SF-1` cierra). El servidor
 *            solo abre la ventana con `UNLSPELL` (`CommandAdmin.java:2536-2549`), que no está en
 *            `administration.commands`; con el game parado se añade la fila 9000 (el grupo 1 es
 *            `all`) y al acabar se borra. El Dopeul de verdad (`Dopeul.java:97`) pide doce doplones.
 *   loot     H22: `exchange/collector-loot` (`ER8`, `ECK8`, `EL`, `EMO-`, `EMG-`, `EV`). Dcuno pone
 *            un recaudador del gremio 2 (`gH`); con el game parado se le dan objetos y kamas (el
 *            botín llega de ganar un combate PvM en su mapa, `Fight.java:6842-6990`) y se recoge.
 *   obvi     H38: `item/obvi` (asociar el obvijevan con `OM`, `Os`, `Of`, `Ol` dos veces, `Ox`).
 *   npc      H60: `exchange/npc-trade` (`ER2|<id>`, `ECK2`, `EMO+`, `EK`, `EVa`). PNJ 38 (Rish
 *            Claymore, mapa 753): 100 espinas del campo (377) por un pequeño pergamino (683).
 *   cert     H67: `mount/certificate` (`Rd<id>|<tiempo>` desde un certificado de la bolsa). Con el
 *            game parado se da a Dcuno un certificado de la montura -1 (efecto 995 = 1).
 *
 *   begin    H75: `tutorial/game-begin` (`TB`). `dctest8` crea un personaje nuevo («Dcnuevo») y lo borra
 *            al acabar; el servidor manda `TB` al crearlo (`Player.java:756`).
 *   signquest H73: `document/sign-quest` (`GA034<misión>` de un pergamino, `DocumentParchment.as:83-93`,
 *            y `dV`). Misión 29 (Noai, documento 61): la primera vez la da, la segunda avisa de que
 *            ya la tiene; una misión que no existe no contesta.
 *
 * Sin argumentos ejecuta todos. Se ejecuta desde `client/`:
 * `pnpm exec tsx tools/bot/scripts/record-sprint53.ts [paso ...] [--no-restore]`. Requiere el Docker
 * de `server/` levantado. Al acabar devuelve el mundo con `restoreWorld` (personajes, objetos,
 * casas, cercados), borra las filas añadidas a mano (comando 9000, obvijevans nuevos, recaudador) y
 * devuelve el gremio 2 a su fila original.
 */

import { out } from "@dc/protocol";

import { admin } from "../src/flows/admin";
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
  sleep,
  type Team,
  tp,
  waitLine,
} from "./sprint20-lib";

const NAMES = ["Dcuno", "Dcdos"] as const;
const GUILD = 2;
const COLLECTOR_MAP = 10298;
const COMMAND_ID = 9000;
/** Hechizo de la clase de Dcuno que se sube y se olvida. */
const FORGET_SPELL = 141;
const NPC = { map: 753, template: 38, give: 377, get: 683, qty: 100 } as const;
const OBVI = { amulet: 39, food: 69, obvi: 9255, skin: 3 } as const;
const CERT_TEMPLATE = 7813;
const CERT_MOUNT = -1;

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

/** Pila de la bolsa con esa plantilla (`null` si no hay). */
function bagGuid(bs: BotSession, template: number): number | null {
  for (const item of bs.state.inventory.items.values()) {
    if (item.templateId === template && item.position === -1) return item.guid;
  }
  return null;
}

/** `ITEM <plantilla> <cantidad> <nombre>` y espera a que llegue a la bolsa. */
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
  const guid = bagGuid(target, template);
  if (guid === null) {
    for (const e of entries(t, since, [target], "in").slice(-6)) {
      console.log(`   < ${e.line.slice(0, 200)}`);
    }
    throw new Error(`ITEM ${template}: sin pila`);
  }
  return guid;
}

// ---------------------------------------------------------------- forget (H04)
async function stepForget(): Promise<void> {
  await withGameStopped([
    "DELETE FROM `administration.commands` WHERE id=" + COMMAND_ID + ";",
    `INSERT INTO \`administration.commands\` (id,command,args,description) VALUES (${COMMAND_ID},'UNLSPELL','[Pseudo]','Abre la ventana de olvidar hechizos (sprint 53)');`,
  ]);
  const t = await openTeam({ accounts: 1, heroes: false });
  const bs = t.a;
  try {
    const mark = t.h.log.mark();
    // Un hechizo de nivel 2 para que el olvido tenga efecto (`Player.forgetSpell`).
    if ((bs.state.spells.byId.get(FORGET_SPELL)?.level ?? 0) < 2) {
      const up = bs.mark();
      act(bs, { type: "upgradeSpell", spellId: FORGET_SPELL });
      await waitLine(bs, /^SUK/, up, "in", 4000);
      await settle(t, 400);
    }
    const level = (): number | undefined =>
      bs.state.spells.byId.get(FORGET_SPELL)?.level;
    console.log(`hechizo ${FORGET_SPELL} antes: nivel ${level()}`);

    // Ventana abierta por el servidor y olvido de un hechizo.
    await admin(bs, "UNLSPELL", { quietMs: 300 });
    await bs.waitForState((s) => s.spells.forgetOpen, { timeoutMs: 4000 });
    const before = bs.mark();
    act(bs, { type: "forgetSpell", spellId: FORGET_SPELL });
    await waitLine(bs, /^SUK/, before, "in", 4000);
    await bs.waitForState((s) => !s.spells.forgetOpen, { timeoutMs: 4000 });
    await settle(t, 400);
    console.log(`hechizo ${FORGET_SPELL} después: nivel ${level()}`);
    if (level() !== 1) throw new Error("el hechizo no volvió al nivel 1");

    // Segunda apertura y cierre con `SF-1` sin olvidar nada.
    await admin(bs, "UNLSPELL", { quietMs: 300 });
    await bs.waitForState((s) => s.spells.forgetOpen, { timeoutMs: 4000 });
    act(bs, { type: "forgetSpell", spellId: -1 });
    await settle(t, 500);
    // Con la ventana cerrada el servidor ignora un `SF<id>` suelto.
    send(t, bs, `SF${FORGET_SPELL}`);
    await settle(t, 600);

    show(t, "forget", mark, bs);
    saved(dump(t, mark, [bs], "golden/spell/forget.jsonl", { filter: quiet }));
  } finally {
    await closeTeam(t);
    await withGameStopped([
      "DELETE FROM `administration.commands` WHERE id=" + COMMAND_ID + ";",
    ]);
  }
}

// ---------------------------------------------------------------- loot (H22)
function collectorActor(bs: BotSession): number | null {
  for (const a of bs.state.actors.values()) {
    if (a.wire.type === "collector") return a.id;
  }
  return null;
}

async function stepLoot(): Promise<void> {
  const guild = await withGameStopped(
    [
      `UPDATE \`world.entity.guilds\` SET lvl=10, capital=20, maxCollectors=1 WHERE id=${GUILD};`,
    ],
    `SELECT CONCAT_WS('#', lvl, capital, maxCollectors, spells, stats) FROM \`world.entity.guilds\` WHERE id=${GUILD}`,
  );
  const [lvl, capital, maxCollectors, spells, stats] = guild.split("#");
  let placed: number | null = null;
  try {
    // 1) Dcuno pone el recaudador y se desconecta.
    const put = await openTeam({ accounts: 1, heroes: false });
    try {
      await admin(put.a, `KAMAS 5000 ${put.a.state.character?.name ?? ""}`, {
        quietMs: 250,
      });
      await tp(put, put.a, COLLECTOR_MAP, -1);
      await settle(put, 800);
      await exchange(put, put.a, "gIT", /^gITM/);
      const gh = put.h.log.mark();
      await exchange(put, put.a, "gH", /^gT/, 800);
      show(put, "gH", gh, put.a);
      placed = collectorActor(put.a);
      if (placed === null) throw new Error("gH: sin recaudador en el mapa");
    } finally {
      await closeTeam(put);
    }
    // 2) Botín como el de un combate ganado: filas de objetos y kamas en `percepteurs`.
    await withGameStopped([
      "SET @o1=(SELECT MAX(id)+1 FROM `world.entity.objects`); SET @o2=@o1+1;",
      "INSERT INTO `world.entity.objects` (id,template,quantity,position,stats,puit,rarity,mimibiote,rune_shield_state) VALUES (@o1,289,12,-1,'',0,0,-1,''),(@o2,311,7,-1,'',0,0,-1,'');",
      `UPDATE demonis_game.percepteurs SET objets=CONCAT(@o1,'|',@o2,'|'), kamas=7500, xp=300 WHERE guild_id=${GUILD};`,
    ]);
    // 3) Dcuno recoge el botín.
    const t = await openTeam({ accounts: 1, heroes: false });
    const bs = t.a;
    try {
      const mark = t.h.log.mark();
      // Se sale y se vuelve para que la captura lleve el `GM` del recaudador al cargar el mapa.
      await tp(t, bs, 7411, -1);
      await settle(t, 600);
      await tp(t, bs, COLLECTOR_MAP, -1);
      await settle(t, 1000);
      const id = collectorActor(bs);
      if (id === null) throw new Error("el recaudador no sigue en el mapa");
      placed = id;
      act(bs, { type: "collectorLoot", actorId: id });
      await bs.waitForState((s) => s.exchange?.phase === "open", {
        timeoutMs: 5000,
      });
      await settle(t, 600);
      const storage = bs.state.exchange?.storage;
      if (storage === undefined) throw new Error("ECK8 sin almacén");
      console.log(`botín: ${storage.items.size} pilas, ${storage.kamas} kamas`);
      for (const item of [...storage.items.values()]) {
        act(bs, { type: "takeItem", guid: item.guid, quantity: item.quantity });
        await settle(t, 500);
      }
      if (storage.kamas > 0) {
        act(bs, { type: "storeKamas", amount: -storage.kamas });
        await settle(t, 500);
      }
      act(bs, { type: "leaveExchange" });
      await waitLine(bs, /^EV/, mark, "in", 4000).catch(() =>
        note("sin EV al cerrar el botín"),
      );
      await settle(t, 600);
      await exchange(t, bs, `gF${id}`, /^gT/, 800);
      placed = null;
      show(t, "collector-loot", mark, bs);
      saved(
        dump(t, mark, [bs], "golden/exchange/collector-loot.jsonl", {
          filter: quiet,
        }),
      );
    } finally {
      await closeTeam(t);
    }
  } finally {
    if (placed !== null) note(`recaudador ${placed} sin retirar`);
    const q = (v: string | undefined): string =>
      `'${(v ?? "").replace(/'/g, "''")}'`;
    await withGameStopped([
      `UPDATE \`world.entity.guilds\` SET lvl=${Number(lvl)}, capital=${Number(capital)}, maxCollectors=${Number(maxCollectors)}, spells=${q(spells)}, stats=${q(stats)} WHERE id=${GUILD};`,
      `DELETE FROM demonis_game.percepteurs WHERE guild_id=${GUILD};`,
    ]);
    console.log(`gremio ${GUILD} devuelto a lvl ${lvl}, capital ${capital}`);
  }
}

// ---------------------------------------------------------------- obvi (H38)
async function stepObvi(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  const bs = t.a;
  try {
    const mark = t.h.log.mark();
    const amulet = await giveItem(t, bs, OBVI.amulet);
    const food = await giveItem(t, bs, OBVI.food);
    const obvi = await giveItem(t, bs, OBVI.obvi);
    const effects = (guid: number): number[] =>
      (bs.state.inventory.items.get(guid)?.effects ?? []).map((e) => e.id);
    const step = async (label: string, fn: () => void, re: RegExp) => {
      const m = bs.mark();
      fn();
      await waitLine(bs, re, m, "in", 4000).catch(() =>
        note(`${label}: sin respuesta (${re})`),
      );
      await settle(t, 500);
      console.log(`${label}: efectos del amuleto ${effects(amulet).join(",")}`);
    };
    await step(
      "equipar",
      () => act(bs, { type: "equipItem", guid: amulet, position: 0 }),
      /^OM/,
    );
    // El obvijevan se asocia soltándolo sobre el amuleto equipado (`GameClient.java:8980-9012`).
    await step(
      "asociar",
      () => act(bs, { type: "moveItem", guid: obvi, position: 0 }),
      /^OCO/,
    );
    if (!effects(amulet).includes(970))
      throw new Error("sin efecto 970 tras asociar");
    await step(
      "apariencia",
      () =>
        act(bs, {
          type: "obvi",
          action: "skin",
          guid: amulet,
          skin: OBVI.skin,
        }),
      /^OCO/,
    );
    await step(
      "alimentar",
      () =>
        act(bs, {
          type: "obvi",
          action: "feed",
          guid: amulet,
          victimGuid: food,
        }),
      /^OCO/,
    );
    await step(
      "vincular",
      () => act(bs, { type: "obvi", action: "link", guid: amulet }),
      /^OCO/,
    );
    const linked = effects(amulet).includes(987);
    await step(
      "desvincular",
      () => act(bs, { type: "obvi", action: "link", guid: amulet }),
      /^OCO/,
    );
    const unlinked = !effects(amulet).includes(987);
    console.log(
      `vínculo: ${linked ? "puesto" : "NO puesto"}, ${unlinked ? "quitado" : "NO quitado"}`,
    );
    if (!linked || !unlinked) note("el efecto 987 no alterna con Ol");
    await step(
      "disociar",
      () => act(bs, { type: "obvi", action: "dissociate", guid: amulet }),
      /^OCO/,
    );
    if (effects(amulet).includes(970))
      throw new Error("sigue el efecto 970 tras disociar");
    await settle(t, 600);
    show(t, "obvi", mark, bs);
    saved(dump(t, mark, [bs], "golden/item/obvi.jsonl", { filter: quiet }));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- npc (H60)
async function stepNpc(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  const bs = t.a;
  try {
    const mark = t.h.log.mark();
    const stack = await giveItem(t, bs, NPC.give, NPC.qty);
    await tp(t, bs, NPC.map, -1);
    await settle(t, 800);
    let npc: number | null = null;
    for (const a of bs.state.actors.values()) {
      if (a.wire.type === "npc" && a.wire.templateId === NPC.template)
        npc = a.id;
    }
    if (npc === null)
      throw new Error(`el PNJ ${NPC.template} no está en el mapa`);
    act(bs, { type: "npcTrade", actorId: npc });
    await bs.waitForState((s) => s.exchange?.phase === "open", {
      timeoutMs: 5000,
    });
    await settle(t, 400);
    act(bs, { type: "offerItem", guid: stack, quantity: NPC.qty });
    await settle(t, 800);
    const ex = bs.state.exchange;
    console.log(
      `lado del PNJ: ${ex?.distant.items.size ?? 0} pilas, ok del PNJ ${ex?.ready.distant}`,
    );
    const done = bs.mark();
    act(bs, { type: "toggleReady" });
    await waitLine(bs, /^EV/, done, "in", 5000);
    await settle(t, 800);
    const got = bagGuid(bs, NPC.get);
    console.log(`pergamino ${NPC.get} en la bolsa: ${got !== null}`);
    if (got === null) throw new Error("el trueque no entregó el objeto");
    show(t, "npc-trade", mark, bs);
    saved(
      dump(t, mark, [bs], "golden/exchange/npc-trade.jsonl", { filter: quiet }),
    );
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- cert (H67)
async function stepCert(): Promise<void> {
  const stats = `3e4#0#0#0#Dcuno,3e5#0#0#0#SansNom,3e3#${Math.abs(CERT_MOUNT).toString(16)}#0#0#0d0+${Math.abs(CERT_MOUNT)}`;
  await withGameStopped([
    "SET @oc=(SELECT MAX(id)+1 FROM `world.entity.objects`);",
    `INSERT INTO \`world.entity.objects\` (id,template,quantity,position,stats,puit,rarity,mimibiote,rune_shield_state) VALUES (@oc,${CERT_TEMPLATE},1,-1,'${stats}',0,0,-1,'');`,
    "UPDATE players SET objets=CONCAT(objets,@oc,'|') WHERE name='Dcuno';",
  ]);
  const t = await openTeam({ accounts: 1, heroes: false });
  const bs = t.a;
  try {
    const cert = bagGuid(bs, CERT_TEMPLATE);
    if (cert === null) throw new Error("el certificado no está en la bolsa");
    const effect = bs.state.inventory.items
      .get(cert)
      ?.effects.find((e) => e.id === 995);
    console.log(`certificado ${cert}: efecto 995 ${JSON.stringify(effect)}`);
    const mark = t.h.log.mark();
    act(bs, { type: "describeMount", id: CERT_MOUNT, time: 0 });
    await waitLine(bs, /^Rd/, mark, "in", 5000);
    await settle(t, 600);
    show(t, "certificate", mark, bs);
    saved(
      dump(t, mark, [bs], "golden/mount/certificate.jsonl", { filter: quiet }),
    );
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- begin (H75)
const NEW_CHARACTER = {
  account: "dctest8",
  name: "Dcnuevo",
  classId: 1,
} as const;

async function stepBegin(): Promise<void> {
  const h = createBotHarness();
  const bs = createBotSession(h, "h1");
  let created: number | null = null;
  try {
    const login = bs.do({
      type: "login",
      account: NEW_CHARACTER.account,
      password: "dctest",
    });
    if (!login.ok) throw new Error(`login rechazado (${login.reason})`);
    await bs.waitForState(
      (s) => s.phase === "serverPick" && (s.account?.servers.length ?? 0) > 0,
      { timeoutMs: 30_000 },
    );
    const online = (bs.state.account?.servers ?? []).find((v) => v.state === 1);
    if (online === undefined) throw new Error("ningún servidor en línea");
    act(bs, { type: "selectServer", serverId: online.id });
    await bs.waitForState((s) => s.phase === "charPick", { timeoutMs: 30_000 });
    const mark = h.log.mark();
    act(bs, {
      type: "createCharacter",
      name: NEW_CHARACTER.name,
      classId: NEW_CHARACTER.classId,
      sex: 0,
      colors: [-1, -1, -1],
    });
    await bs.waitForState(
      (s) =>
        s.world.gameBegin !== null ||
        s.account?.lastCreateError != null ||
        s.phase === "closed",
      { timeoutMs: 15_000 },
    );
    if (bs.state.account?.lastCreateError != null) {
      throw new Error(`AAE${bs.state.account.lastCreateError} al crear`);
    }
    console.log(
      `TB: gameBegin=${bs.state.world.gameBegin}, cinemática=${JSON.stringify(bs.state.world.cinematic)}`,
    );
    if (bs.state.world.gameBegin !== "cinematic") {
      throw new Error("TB no abrió la cinemática");
    }
    await sleep(h, 600);
    const mine = (bs.state.account?.characters ?? []).find(
      (c) => c.name === NEW_CHARACTER.name,
    );
    created = mine?.id ?? null;
    act(bs, { type: "cinematicEnd" });
    if ((bs.state.world.gameBegin as string | null) !== "welcome") {
      throw new Error("el fin de la cinemática no abrió la bienvenida");
    }
    act(bs, { type: "gameBeginOk" });
    if (bs.state.world.gameBegin !== null) throw new Error("gameBeginOk");
    show(h, "begin", mark, bs);
    saved(dump(h, mark, [bs], "golden/tutorial/game-begin.jsonl"));
  } finally {
    // Borra el personaje nuevo (nivel 1: `AD<id>|<respuesta>` basta con cualquier respuesta).
    const id =
      created ??
      (bs.state.account?.characters ?? []).find(
        (c) => c.name === NEW_CHARACTER.name,
      )?.id ??
      null;
    if (id !== null && bs.state.phase !== "closed") {
      bs.do({ type: "deleteCharacter", characterId: id, secretAnswer: "x" });
      await bs
        .waitForState(
          (s) =>
            !(s.account?.characters ?? []).some(
              (c) => c.name === NEW_CHARACTER.name,
            ),
          { timeoutMs: 10_000 },
        )
        .catch(() =>
          note(`el personaje ${NEW_CHARACTER.name} sigue en la cuenta`),
        );
    } else if (id !== null) {
      note(
        `personaje ${NEW_CHARACTER.name} (${id}) sin borrar: sesión cerrada`,
      );
    }
    bs.do({ type: "disconnect" });
    await h.close();
  }
}

// ---------------------------------------------------------------- signquest (H73)
const SIGN_QUEST = 29;

async function stepSignQuest(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  const bs = t.a;
  try {
    const mark = t.h.log.mark();
    // `DocumentParchment.onHref` manda la acción 34 y después `dV`.
    await exchange(t, bs, out.basic.signQuest(SIGN_QUEST), /^(Im|cMK|Q)/, 800);
    send(t, bs, out.basic.closeDocument());
    await settle(t, 400);
    await exchange(t, bs, out.basic.signQuest(SIGN_QUEST), /^(Im|cMK|Q)/, 800);
    send(t, bs, out.basic.closeDocument());
    await settle(t, 400);
    await exchange(t, bs, out.basic.signQuest(999999), null, 600);
    show(t, "signquest", mark, bs);
    saved(
      dump(t, mark, [bs], "golden/document/sign-quest.jsonl", {
        filter: quiet,
      }),
    );
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- main
const STEPS: Record<string, () => Promise<void>> = {
  forget: stepForget,
  loot: stepLoot,
  obvi: stepObvi,
  npc: stepNpc,
  cert: stepCert,
  begin: stepBegin,
  signquest: stepSignQuest,
};

const args = process.argv.slice(2);
const noRestore = args.includes("--no-restore");
const wanted = args.filter((a) => !a.startsWith("--"));
{
  const run = wanted.length > 0 ? wanted : Object.keys(STEPS);
  const snap = await snapshotWorld(NAMES);
  const maxObj = snap.maxObjectId;
  console.log(
    `foto: ${snap.fingerprint.length} bytes, objeto máximo ${maxObj}`,
  );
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
      // Los obvijevans nuevos no entran en la foto: se borran con el resto de la restauración.
      const r = await restoreWorld({
        ...snap,
        restoreSql: [
          ...snap.restoreSql,
          `DELETE FROM \`world.entity.obvijevans\` WHERE id > ${maxObj};`,
        ],
      });
      console.log(`restauración: cambió=${r.changed} ${r.ms} ms`);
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
