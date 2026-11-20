/**
 * E2E del sprint 23 (T11): grupo, amigos, privados y gremio contra Demonis REAL en docker, con
 * `dctest1`/Dcuno (MJ) y `dctest2`/Dcdos, usando solo las intenciones de `@dc/game-core`
 * (`partyInvite`, `acceptParty`, `followMember`, `leaveParty`, `addFriend`, `refreshFriends`,
 * `removeFriend`, `whisper`, `createGuild`, `inviteToGuild`, `acceptGuildInvite`,
 * `requestGuildInfo`, `kickFromGuild`). El único paquete a mano es el comando admin
 * `BACREATEGUILD` (`admin()`).
 * Proyecto Vitest `e2e` (`pnpm test:e2e -- sprint23`); `pnpm check` no lo ejecuta.
 *
 * `sprint23 social flow`:
 *  1. Grupo: `PI` -> `PIK`, `PA` -> `PM` en ambos, `PF+` + `IC`, `PF-`, `PV`.
 *  2. Amistad: `FA%`, `FL` con el amigo conectado, `FD%`.
 *  3. Privado de ida y vuelta: `cMKT` en quien susurra, `cMKF` en quien recibe.
 *  4. Gremio: `BACREATEGUILD` + `gC`, `gJR` + `gJK`, `gIM+` con dos miembros y desaparece cuando
 *     salen los dos (`gK<propio>`), ver `sprints/reports/sprint-23-t1.md`.
 *  5. `restoreWorld` (foto por SQL con amigos, enemigos y gremios) y comprobación por SQL de que
 *     no queda nada nuevo.
 *
 * `Im0143` (aviso de conexión de un amigo) no llega en Demonis (`docs/server-issues.md`): no se espera.
 */

import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  closeTeam,
  openTeam,
  ownId,
  sleep,
  type Team,
  tp,
} from "../scripts/sprint20-lib";
import { admin } from "../src/flows/admin";
import {
  restoreWorld,
  snapshotWorld,
  type WorldSnapshot,
} from "../src/flows/worldSnapshot";
import type { BotSession } from "../src/session";
import { waitForLine } from "../src/waitFor";

const HOME_MAP = 10298;
/** Solo letras, `-` y `'` (T1). */
const GUILD_NAME = "Pippoptestfinal";
const T = { timeoutMs: 6000 } as const;

function must(bs: BotSession, intent: Parameters<BotSession["do"]>[0]): void {
  const r = bs.do(intent);
  if (!r.ok) {
    throw new Error(
      `${intent.type} rechazada en ${bs.id}: ${JSON.stringify(r)}`,
    );
  }
}

function query(statement: string): string {
  const r = spawnSync(
    "docker",
    [
      "exec",
      "demonis-mariadb",
      "mariadb",
      "-uroot",
      "-pdemonis",
      "-N",
      "-B",
      "-e",
      statement,
    ],
    { encoding: "utf8" },
  );
  if (r.status !== 0) throw new Error(`SQL falló: ${r.stderr}`);
  return r.stdout.trim();
}

/** Estado social persistido que el flujo no puede dejar cambiado. */
function socialRows(): string {
  return query(
    "select 'accounts', guid, friends, enemy from demonis_login.accounts where guid between 16 and 23 order by guid;" +
      "select 'guilds', id, name from demonis_login.`world.entity.guilds` order by id;" +
      "select 'members', guid, guild, name, `rank` from demonis_game.guild_members order by guid;",
  );
}

async function party(t: Team): Promise<void> {
  const { a, b } = t;
  const aId = ownId(a);
  const bId = ownId(b);
  must(a, { type: "partyInvite", name: "Dcdos" });
  await b.waitForState((s) => s.party?.invite?.to === "Dcdos", T);
  must(b, { type: "acceptParty" });
  await a.waitForState((s) => (s.party?.members.size ?? 0) === 2, T);
  await b.waitForState((s) => (s.party?.members.size ?? 0) === 2, T);
  expect(a.state.party?.leaderId).toBe(aId);
  expect(b.state.party?.members.has(aId)).toBe(true);
  expect(a.state.party?.members.has(bId)).toBe(true);

  // Seguir: B sigue a A (`PF+`) y el servidor manda `IC`.
  const markFollow = b.mark();
  must(b, { type: "followMember", id: aId, on: true });
  await waitForLine(t.h.log, b.id, /^IC/, { since: markFollow, ...T });
  await b.waitForState((s) => s.party?.following === aId, T);
  must(b, { type: "followMember", id: aId, on: false });
  await b.waitForState((s) => s.party?.following === null, T);

  // Salir: B deja el grupo; el grupo de dos se disuelve para ambos.
  must(b, { type: "leaveParty" });
  await b.waitForState((s) => s.party === null, T);
  try {
    await a.waitForState((s) => s.party === null, { timeoutMs: 3000 });
  } catch {
    must(a, { type: "leaveParty" });
    await a.waitForState((s) => s.party === null, T);
  }
}

async function friends(t: Team): Promise<void> {
  const { a } = t;
  must(a, { type: "refreshFriends" });
  await a.waitForState((s) => s.social.loaded.friends, T);
  expect(a.state.social.friends.size).toBe(0);
  must(a, { type: "addFriend", name: "Dcdos" });
  await a.waitForState((s) => s.social.friends.size === 1, T);
  const mark = a.mark();
  must(a, { type: "refreshFriends" });
  await waitForLine(t.h.log, a.id, /^FL\|/, { since: mark, ...T });
  await a.waitForState(
    (s) => [...s.social.friends.values()].some((f) => f.online),
    T,
  );
  const f = [...a.state.social.friends.values()][0];
  expect(f?.name).toBe("Dcdos");
  expect(f?.online).toBe(true);
  must(a, { type: "removeFriend", name: "Dcdos" });
  await a.waitForState((s) => s.social.friends.size === 0, T);
  must(a, { type: "refreshFriends" });
  await sleep(t.h, 400);
  expect(a.state.social.friends.size).toBe(0);
}

async function whispers(t: Team): Promise<void> {
  const { a, b } = t;
  const markA = a.mark();
  const markB = b.mark();
  must(a, { type: "whisper", name: "Dcdos", text: "hola desde sprint23" });
  await waitForLine(t.h.log, a.id, /^cMKT/, { since: markA, ...T });
  await waitForLine(t.h.log, b.id, /^cMKF/, { since: markB, ...T });
  await b.waitForState(
    (s) => (s.chat.privates.get("Dcuno")?.length ?? 0) >= 1,
    T,
  );
  expect((a.state.chat.privates.get("Dcdos")?.length ?? 0) >= 1).toBe(true);

  // Respuesta de B.
  const markA2 = a.mark();
  const markB2 = b.mark();
  must(b, { type: "whisper", name: "Dcuno", text: "respuesta sprint23" });
  await waitForLine(t.h.log, b.id, /^cMKT/, { since: markB2, ...T });
  await waitForLine(t.h.log, a.id, /^cMKF/, { since: markA2, ...T });
  await a.waitForState(
    (s) => (s.chat.privates.get("Dcdos")?.length ?? 0) >= 2,
    T,
  );
  await b.waitForState(
    (s) => (s.chat.privates.get("Dcuno")?.length ?? 0) >= 2,
    T,
  );
}

/**
 * Un gremio previo de Dcuno (de otra pasada o creado a mano) hace que `CREATEGUILD` conteste «ya
 * tiene un gremio». Se deshace por el protocolo antes del flujo; como la foto se hizo antes,
 * `restoreWorld` lo devuelve al final con sus miembros (sprint 62).
 */
async function dissolveStaleGuild(t: Team): Promise<void> {
  const { a, b } = t;
  const name = a.state.social.guild?.name;
  if (name === undefined) return;
  if (b.state.social.guild?.name === name) {
    must(b, { type: "kickFromGuild", name: "Dcdos" });
    await b.waitForState((s) => s.social.guild === null, T);
  }
  must(a, { type: "kickFromGuild", name: "Dcuno" });
  await a.waitForState((s) => s.social.guild === null, T);
  console.log(
    `sprint23: gremio previo «${name}» deshecho; la foto lo devuelve`,
  );
}

async function guild(t: Team): Promise<void> {
  const { a, b } = t;
  await admin(a, "CREATEGUILD Dcuno", {
    expect: /Panel de creaci/,
    timeoutMs: 5000,
  });
  must(a, {
    type: "createGuild",
    bg: 1,
    bgColor: 16711680,
    symbol: 5,
    symbolColor: 255,
    name: GUILD_NAME,
  });
  await a.waitForState((s) => s.social.guild?.name === GUILD_NAME, T);

  must(a, { type: "inviteToGuild", name: "Dcdos" });
  await b.waitForState((s) => s.social.guildInvite !== null, T);
  must(b, { type: "acceptGuildInvite" });
  await b.waitForState((s) => s.social.guild?.name === GUILD_NAME, T);

  const mark = a.mark();
  must(a, { type: "requestGuildInfo", section: "M" });
  await waitForLine(t.h.log, a.id, /^gIM\+/, { since: mark, ...T });
  await a.waitForState((s) => (s.social.guild?.members?.size ?? 0) === 2, T);

  // Deshacer: sale el miembro y después el líder (último), el gremio desaparece.
  must(b, { type: "kickFromGuild", name: "Dcdos" });
  await b.waitForState((s) => s.social.guild === null, T);
  must(a, { type: "kickFromGuild", name: "Dcuno" });
  await a.waitForState((s) => s.social.guild === null, T);
}

describe("sprint23", () => {
  it("sprint23 social flow", async () => {
    const snap: WorldSnapshot = await snapshotWorld(["Dcuno", "Dcdos"]);
    const before = socialRows();
    const t = await openTeam({ accounts: 2, heroes: false });
    try {
      await tp(t, t.a, HOME_MAP, -1);
      await tp(t, t.b, HOME_MAP, -1);
      await sleep(t.h, 500);
      await dissolveStaleGuild(t);
      await party(t);
      console.log("sprint23: grupo ok");
      await friends(t);
      console.log("sprint23: amistad ok");
      await whispers(t);
      console.log("sprint23: privado ok");
      await guild(t);
      console.log("sprint23: gremio ok");
    } catch (err) {
      for (const bs of [t.a, t.b]) {
        console.error(
          `sprint23: fallo ${bs.id}; party=${JSON.stringify(bs.state.party, (_k, v) => (v instanceof Map ? [...v] : v))} social=${JSON.stringify(bs.state.social, (_k, v) => (v instanceof Map ? [...v] : v))}`,
        );
      }
      throw err;
    } finally {
      await closeTeam(t);
      await new Promise((r) => setTimeout(r, 4000));
      const r = await restoreWorld(snap);
      console.log(`sprint23: restauración cambió=${r.changed} ${r.ms} ms`);
      expect(socialRows()).toBe(before);
    }
  }, 180_000);
});
