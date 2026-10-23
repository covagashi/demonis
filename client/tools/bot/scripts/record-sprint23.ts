/**
 * record-sprint23 [paso ...]  (sprint 23, T1)
 *
 * Graba con el bot contra Demonis REAL (docker) las capturas sociales (grupo, amigos y enemigos,
 * chat avanzado y gremio) en formato C9 anonimizado, sin la consola de admin `BA`/`BAT`.
 * `dctest1`/Dcuno (MJ) hace de administrador y de líder; `dctest2`/Dcdos y `dctest3`/Dctres (sin
 * rango) hacen de segundo y tercer jugador; `dctest1..8` forman el grupo lleno de `party8`.
 * Pasos:
 *
 *   party    `party/invite-accept`, `invite-errors`, `follow`, `where`, `kick-leave`
 *   party8   `party/invite-8members` (grupo de 8 con dctest1..dctest8; PIEf no se puede provocar, ver informe)
 *   friends  `friends/add-list-remove`, `friends/enemy`, `friends/online-notice` (Im0143)
 *   chat     `chat/antiflood`
 *   guild    `guild/stats-info`, `boosts-houses-farms`, `invite-join`, `notes-profile`, `kick`
 *
 * Sin argumentos ejecuta todos. Se ejecuta desde `client/`:
 * `pnpm exec tsx tools/bot/scripts/record-sprint23.ts [paso ...]`. Requiere el Docker de `server/`
 * levantado. Foto del mundo con `snapshotWorld` al empezar (personajes, cuentas con sus amigos y
 * enemigos, gremios y miembros) y `restoreWorld` al terminar.
 *
 * Crear un gremio de test (lo usa también el e2e de T11):
 *   1. `BA CREATEGUILD <personaje>` (`server/game/src/command/CommandAdmin.kt:3317`): solo manda
 *      `gn` al jugador para que abra el panel de creación.
 *   2. El jugador manda `gC<fondo>|<colorFondo>|<símbolo>|<colorSímbolo>|<nombre>` (decimal; nombre de
 *      letras, `-` y `'`; `GuildPackets.kt` `createGuild`). Fuera del mapa 2196 no pide objeto.
 * Borrar el gremio: sale el último miembro (`gK<su nombre>`) y el gremio desaparece
 * (`World.removeGuild`); si algo falla, `restoreWorld` borra los gremios y miembros nuevos.
 *
 * Java (1.8.102, `Demonis/02-game/src`): `GameClient.java` grupo :9458-9665, amigos :6100-6170,
 * enemigos :8300-8360, gremio `parseGuildPacket`.
 */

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

const ALL8 = [
  { id: "h1", account: "dctest1", character: "Dcuno" },
  { id: "h2", account: "dctest2", character: "Dcdos" },
  { id: "h3", account: "dctest3", character: "Dctres" },
  { id: "h4", account: "dctest4", character: "Dccuatro" },
  { id: "h5", account: "dctest5", character: "Dccinco" },
  { id: "h6", account: "dctest6", character: "Dcseis" },
  { id: "h7", account: "dctest7", character: "Dcsiete" },
  { id: "h8", account: "dctest8", character: "Dcocho" },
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

function show(t: Team, label: string, since: number, bs: BotSession): void {
  console.log(`${label} (${bs.state.character?.name ?? bs.id}):`);
  for (const e of entries(t, since, [bs])) {
    console.log(`   ${e.dir === "in" ? "<" : ">"} ${e.line.slice(0, 170)}`);
  }
}

function showAll(t: Team, label: string, since: number): void {
  for (const [i, bs] of t.all.entries()) show(t, `${label} ${i}`, since, bs);
}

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

const settle = (t: Team, ms = 500): Promise<void> => sleep(t.h, ms);

async function sameMap(t: Team): Promise<void> {
  const home = t.a.state.map?.id ?? 10298;
  for (const bs of t.all) {
    if (bs.state.map?.id !== home) await tp(t, bs, home, -1);
  }
  await settle(t, 600);
}

// ---------------------------------------------------------------- party
async function stepParty(): Promise<void> {
  const t = await openTeam({ accounts: 3, heroes: false });
  try {
    const idA = ownId(t.a);
    const idB = ownId(t.b);
    const idC = ownId(t.c);
    await sameMap(t);

    // invite-accept: invitación, aceptación, tercer miembro, rechazo y reinvitación.
    {
      const mark = t.h.log.mark();
      await exchange(t, t.a, "PIDcdos", /^PIK/);
      await exchange(t, t.b, "PA", /^PM/);
      await settle(t);
      await exchange(t, t.a, "PIDctres", /^PIK/);
      await exchange(t, t.c, "PR", /^PR/);
      await settle(t);
      await exchange(t, t.a, "PIDctres", /^PIK/);
      await exchange(t, t.c, "PA", /^PM/);
      await settle(t, 800);
      showAll(t, "invite-accept", mark);
      saved(dump(t, mark, t.all, "golden/party/invite-accept.jsonl"));
    }

    // follow: Dcdos sigue a Dcuno (PF+, IC, Im052 al seguido) y deja de seguir; PG para todos.
    {
      const mark = t.h.log.mark();
      await exchange(t, t.b, `PF+${idA}`, /^PF\+/);
      await settle(t);
      await exchange(t, t.b, `PF-${idA}`, /^PF-/);
      await settle(t);
      await exchange(t, t.a, `PG+${idB}`, /^PF\+/);
      await settle(t);
      await exchange(t, t.a, `PG-${idB}`, /^PF-/);
      await settle(t, 800);
      showAll(t, "follow", mark);
      saved(dump(t, mark, t.all, "golden/party/follow.jsonl"));
    }

    // where: PW -> IH con todos los miembros.
    {
      const mark = t.h.log.mark();
      await exchange(t, t.a, "PW", /^IH/);
      await exchange(t, t.c, "PW", /^IH/);
      await settle(t);
      showAll(t, "where", mark);
      saved(dump(t, mark, [t.a, t.c], "golden/party/where.jsonl"));
    }

    // invite-errors: n (no existe, uno mismo, desconectado) y a (ya en grupo).
    {
      const mark = t.h.log.mark();
      await exchange(t, t.a, "PINoExisteNadie", /^PIE/);
      await exchange(t, t.a, "PIDcuno", /^PIE/);
      await exchange(t, t.a, "PIDcocho", /^PIE/);
      await exchange(t, t.a, "PIDcdos", /^PIE/);
      await exchange(t, t.b, "PIDctres", /^PIE/);
      await settle(t);
      showAll(t, "invite-errors", mark);
      saved(dump(t, mark, [t.a, t.b], "golden/party/invite-errors.jsonl"));
    }

    // kick-leave: el jefe expulsa a Dctres (PV<id>); Dcdos se va (PV) y el grupo se disuelve.
    {
      const mark = t.h.log.mark();
      await exchange(t, t.a, `PV${idC}`, null);
      await settle(t, 700);
      await exchange(t, t.b, "PV", /^PV/);
      await settle(t, 800);
      showAll(t, "kick-leave", mark);
      saved(dump(t, mark, t.all, "golden/party/kick-leave.jsonl"));
    }
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- party8
async function stepParty8(): Promise<void> {
  const h = createBotHarness();
  const bots: BotSession[] = [];
  const wait = (ms: number): Promise<void> =>
    new Promise((r) => setTimeout(r, ms));
  try {
    for (const acc of ALL8) {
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
          await wait(6000);
        }
      }
      bots.push(bs);
    }
    const lead = bots[0] as BotSession;
    for (let i = 1; i < 8; i++) {
      const bs = bots[i] as BotSession;
      h.transport.send(lead.id, `PI${bs.state.character?.name ?? ""}`);
      await wait(400);
      h.transport.send(bs.id, "PA");
      await wait(500);
    }
    // Con 8 en el grupo, invitar a quien sea da primero n/a si el nombre no sirve; el 9.º no
    // existe, así que se usa una cuenta fuera: Dcuno ya está dentro, por lo que se graba la
    // invitación a un miembro (a) y a un nombre libre si lo hubiera.
    const mark = h.log.mark();
    h.transport.send(lead.id, "PIDcocho");
    await wait(600);
    h.transport.send(lead.id, "PINoExisteNadie");
    await wait(600);
    for (const e of entries(h, mark, [lead], "in"))
      console.log(`   < ${e.line}`);
    saved(dump(h, mark, [lead], "golden/party/invite-8members.jsonl"));
  } finally {
    for (const bs of bots) {
      try {
        h.transport.send(bs.id, "PV");
      } catch {
        // sin enlace
      }
    }
    await wait(500);
    for (const bs of bots) bs.do({ type: "disconnect" });
    await h.close();
  }
}

// ---------------------------------------------------------------- friends
async function stepFriends(): Promise<void> {
  const t = await openTeam({ accounts: 3, heroes: false });
  try {
    // add-list-remove: lista vacía, errores, añadir por personaje, % y *, lista, FO, borrar.
    {
      const mark = t.h.log.mark();
      await exchange(t, t.a, "FL", /^FL/);
      await exchange(t, t.a, "FANoExisteNadie", /^FAE/);
      await exchange(t, t.a, "FADcuno", /^FAE/);
      await exchange(t, t.a, "FADcdos", /^FAK/);
      await exchange(t, t.a, "FADcdos", /^FAE/);
      await exchange(t, t.a, "FA%Dctres", /^FAK/);
      await exchange(t, t.a, "FL", /^FL/);
      await exchange(t, t.a, "FO-", /^BN/);
      await exchange(t, t.a, "FO+", /^BN/);
      await exchange(t, t.a, "FDDcdos", /^FDK/);
      await exchange(t, t.a, "FDDcdos", /^FDE/);
      await exchange(t, t.a, "FA*Dctest2", /^FA/);
      await exchange(t, t.a, "FL", /^FL/);
      await exchange(t, t.a, "FD%Dcdos", /^FD/);
      await exchange(t, t.a, "FD%Dctres", /^FD/);
      await exchange(t, t.a, "FL", /^FL/);
      await settle(t);
      show(t, "add-list-remove", mark, t.a);
      saved(dump(t, mark, [t.a], "golden/friends/add-list-remove.jsonl"));
    }

    // enemy: lista, añadir (personaje, %), duplicado, lista, borrar.
    {
      const mark = t.h.log.mark();
      await exchange(t, t.a, "iL", /^iL/);
      await exchange(t, t.a, "iADcdos", /^iA/);
      await exchange(t, t.a, "iADcdos", /^iA/);
      await exchange(t, t.a, "iL", /^iL/);
      await exchange(t, t.a, "iDDcdos", /^iD/);
      await exchange(t, t.a, "iDDcdos", /^iD/);
      await exchange(t, t.a, "iA%Dctres", /^iA/);
      await exchange(t, t.a, "iL", /^iL/);
      await exchange(t, t.a, "iD%Dctres", /^iD/);
      await exchange(t, t.a, "iL", /^iL/);
      await settle(t);
      show(t, "enemy", mark, t.a);
      saved(dump(t, mark, [t.a], "golden/friends/enemy.jsonl"));
    }

    // online-notice: Dcdos y Dctres son amigos en los dos sentidos (`Account.sendOnline`,
    // Account.kt:314; un MJ no se puede añadir de amigo); Dcdos activa FO+, Dctres sale y vuelve a
    // entrar y Dcdos recibe Im0143.
    {
      const mark = t.h.log.mark();
      await exchange(t, t.b, "FADcuno", null, 600);
      await exchange(t, t.b, "FADctres", /^FAK/);
      await exchange(t, t.c, "FADcdos", /^FAK/);
      await exchange(t, t.b, "FO+", /^BN/);
      t.c.do({ type: "disconnect" });
      await sleep(t.h, 3000);
      const nc = createBotSession(t.h, "h3");
      await enterWorld(nc, { account: "dctest3", character: "Dctres" });
      t.c = nc;
      t.all[2] = nc;
      await sleep(t.h, 1500);
      show(t, "online-notice", mark, t.b);
      const got = entries(t, mark, [t.b], "in").some((e) =>
        e.line.startsWith("Im0143"),
      );
      if (!got) note("online-notice: no llegó Im0143 a Dcdos");
      saved(dump(t, mark, [t.b], "golden/friends/online-notice.jsonl"));
      await exchange(t, t.b, "FDDctres", /^FDK/);
      await exchange(t, t.c, "FDDcdos", /^FDK/);
    }
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- chat
async function stepChat(): Promise<void> {
  const t = await openTeam({ accounts: 2, heroes: false });
  try {
    const mark = t.h.log.mark();
    // Ráfaga en el canal general (500 ms), comercio (50 s) e Incarnam (30 s) desde Dcdos.
    for (let i = 0; i < 4; i++) send(t, t.b, `BM*|rafaga ${i}|`);
    await sleep(t.h, 900);
    send(t, t.b, "BM:|vendo algo|");
    await sleep(t.h, 400);
    send(t, t.b, "BM:|vendo algo mas|");
    await sleep(t.h, 600);
    send(t, t.b, "BM^|incarnam uno|");
    await sleep(t.h, 400);
    send(t, t.b, "BM^|incarnam dos|");
    await sleep(t.h, 800);
    show(t, "antiflood", mark, t.b);
    saved(dump(t, mark, [t.a, t.b], "golden/chat/antiflood.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- guild
const GUILD_NAME = "Pippoptest";

async function stepGuild(): Promise<void> {
  const t = await openTeam({ accounts: 3, heroes: false });
  try {
    const idA = ownId(t.a);
    const idB = ownId(t.b);
    await sameMap(t);

    // stats-info: gn (CREATEGUILD), errores de gC, gC bueno y las lecturas gIG gIM gII.
    {
      const mark = t.h.log.mark();
      const name = t.a.state.character?.name ?? "";
      await admin(t.a, `CREATEGUILD ${name}`, { quietMs: 300 });
      await sleep(t.h, 500);
      await exchange(t, t.a, "gC1|16711680|5|255|Mal nombre 1", /^gC/);
      await exchange(t, t.a, `gC1|16711680|5|255|${GUILD_NAME}`, /^gC/);
      await settle(t, 800);
      await exchange(t, t.a, "gC1|16711680|5|255|Otro", /^gC/);
      await exchange(t, t.a, "gIG", /^gIG/);
      await exchange(t, t.a, "gIM", /^gIM/);
      await exchange(t, t.a, "gII", /^gII/);
      await exchange(t, t.a, "gV", /^gV/);
      await settle(t);
      show(t, "stats-info", mark, t.a);
      saved(dump(t, mark, [t.a], "golden/guild/stats-info.jsonl"));
    }

    // boosts-houses-farms: gIB gIF gIH gIT con el gremio recién creado.
    {
      const mark = t.h.log.mark();
      for (const q of ["gIB", "gIF", "gIH", "gIT"]) {
        await exchange(t, t.a, q, new RegExp(`^${q}`), 500);
      }
      await exchange(t, t.a, "gBp", null, 400);
      await settle(t);
      show(t, "boosts-houses-farms", mark, t.a);
      saved(dump(t, mark, [t.a], "golden/guild/boosts-houses-farms.jsonl"));
    }

    // invite-join: errores, rechazo, aceptación y error por falta de derecho.
    {
      const mark = t.h.log.mark();
      await exchange(t, t.a, "gJRNoExisteNadie", /^gJ/);
      await exchange(t, t.a, "gJRDcuno", /^gJ/);
      await exchange(t, t.a, "gJRDctres", /^gJR/);
      await exchange(t, t.c, `gJE${idA}`, null, 500);
      await settle(t);
      await exchange(t, t.a, "gJRDcdos", /^gJR/);
      await exchange(t, t.b, `gJK${idA}`, /^gJK/);
      await settle(t, 800);
      await exchange(t, t.a, "gJRDcdos", /^gJ/);
      await exchange(t, t.b, "gJRDctres", /^gJ/);
      await settle(t);
      showAll(t, "invite-join", mark);
      saved(dump(t, mark, t.all, "golden/guild/invite-join.jsonl"));
    }

    // notes-profile: nota (N), anuncio (I), perfil (gP) de Dcdos y refresco de miembros.
    {
      const mark = t.h.log.mark();
      await exchange(t, t.a, "gENnota de prueba", /^gIG/);
      await exchange(t, t.a, "gEIanuncio de prueba", /^gII/);
      await exchange(t, t.a, "gIM", /^gIM/);
      await exchange(t, t.a, `gP${idB}|2|10|29694`, /^gS/);
      await exchange(t, t.a, "gIM", /^gIM/);
      await settle(t);
      show(t, "notes-profile", mark, t.a);
      show(t, "notes-profile", mark, t.b);
      saved(dump(t, mark, [t.a, t.b], "golden/guild/notes-profile.jsonl"));
    }

    // kick: Dctres entra, intenta expulsar al líder, el líder expulsa a Dcdos, Dctres se va.
    {
      await exchange(t, t.a, "gJRDctres", /^gJR/);
      await exchange(t, t.c, `gJK${idA}`, /^gJK/);
      await settle(t, 600);
      const mark = t.h.log.mark();
      await exchange(t, t.c, "gKDcuno", null, 500);
      await exchange(t, t.a, "gKNoExisteNadie", null, 400);
      await exchange(t, t.a, "gKDcdos", /^gK/);
      await settle(t, 600);
      await exchange(t, t.c, "gKDctres", /^gK/);
      await settle(t, 600);
      showAll(t, "kick", mark);
      saved(dump(t, mark, t.all, "golden/guild/kick.jsonl"));
      // El líder sale el último y el gremio desaparece.
      await exchange(t, t.a, "gKDcuno", null, 800);
    }
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- main
const STEPS: Record<string, () => Promise<void>> = {
  party: stepParty,
  party8: stepParty8,
  friends: stepFriends,
  chat: stepChat,
  guild: stepGuild,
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
  const snap = await snapshotWorld(ALL8.map((a) => a.character));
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
