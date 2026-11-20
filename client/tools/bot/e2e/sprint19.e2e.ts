/**
 * E2E del sprint 19 (T5) contra Demonis REAL en docker: lanzador escalonado de Héroes con tres
 * cuentas (`dctest1`..`dctest3`), secretos en memoria, `YHQE1` aceptado por el servidor
 * (`YHT|<uuid>|read` contesta `YHT|<uuid>|{`; 02-game/src/game/GameClient.java:411-412 y
 * feature/heroes/HeroTeamProtocol.java) y caso negativo de contraseña errónea sin reintento.
 * PENDIENTE-SERVIDOR: necesita `cd ../server && docker compose up -d` y `pnpm bot setup`.
 * Proyecto Vitest `e2e` (`pnpm test:e2e -- sprint19`); `pnpm check` no los ejecuta.
 */

import { randomUUID } from "node:crypto";

import {
  createHeroesManager,
  createHeroLauncher,
  EMPTY_HEROES_ROSTER,
  type HeroesManager,
  type HeroLauncher,
  type HeroSessionPort,
  type SessionId,
} from "@dc/game-core";
import { afterEach, describe, expect, it } from "vitest";

import { defaultPassword } from "../src/flows/enterWorld";
import { resetCharacter } from "../src/flows/resetCharacter";
import { type BotHarness, createBotHarness } from "../src/harness";
import type { LogEntry } from "../src/recordingTransport";
import { type BotSession, createBotSession } from "../src/session";
import { waitForLine } from "../src/waitFor";
import { primaryCharacter } from "./sprint20-support";

type LineEntry = Extract<LogEntry, { kind: "line" }>;
type StatusEntry = Extract<LogEntry, { kind: "status" }>;

const OPEN_SPACING_MS = 750;
const harnesses: BotHarness[] = [];

afterEach(async () => {
  for (const h of harnesses.splice(0)) await h.close();
});

interface Team {
  harness: BotHarness;
  manager: HeroesManager;
  launcher: HeroLauncher;
  bots: Map<SessionId, BotSession>;
}

/** Secretos en memoria (nunca se escriben ni se imprimen). */
function secretOf(account: string, password?: string): string {
  return JSON.stringify({
    v: 1,
    account,
    password: password ?? defaultPassword(account),
  });
}

function newTeam(secrets: Record<string, string>): Team {
  const harness = createBotHarness();
  harnesses.push(harness);
  const bots = new Map<SessionId, BotSession>();
  const port: HeroSessionPort = {
    create(id) {
      const bot = createBotSession(harness, id);
      bots.set(id, bot);
      return bot.session;
    },
    get: (id) => bots.get(id)?.session,
    release(id) {
      bots.get(id)?.dispose();
      bots.delete(id);
    },
  };
  let launcher: HeroLauncher | null = null;
  const manager = createHeroesManager({
    clock: harness.clock,
    opener: (args) => (launcher as HeroLauncher).opener(args),
    closer: (id, epoch) => (launcher as HeroLauncher).closer(id, epoch),
  });
  launcher = createHeroLauncher({
    manager,
    sessions: port,
    secrets: { get: async (key) => secrets[key] },
    roster: () => EMPTY_HEROES_ROSTER,
    clock: harness.clock,
  });
  // La principal existe siempre: se deja sin enlace para que `connectTeam` la conecte primero.
  manager.attachPrimary();
  manager.disconnect("h1");
  manager.enable();
  return { harness, manager, launcher, bots };
}

function lines(h: BotHarness, id: SessionId, dir: "in" | "out"): LineEntry[] {
  return h.log.entries.filter(
    (e): e is LineEntry =>
      e.kind === "line" && e.sessionId === id && e.dir === dir,
  );
}

/** Inicios de conexión al login (`connecting`), en orden de registro. */
function loginOpens(h: BotHarness, id?: SessionId): StatusEntry[] {
  return h.log.entries.filter(
    (e): e is StatusEntry =>
      e.kind === "status" &&
      e.status === "connecting" &&
      e.role === "login" &&
      (id === undefined || e.sessionId === id),
  );
}

function row(m: HeroesManager, id: SessionId) {
  const found = m.snapshot().sessions.find((r) => r.id === id);
  if (!found) throw new Error(`no row ${id}`);
  return found;
}

async function disconnectAll(team: Team, ids: SessionId[]): Promise<string[]> {
  const names: string[] = [];
  for (const id of ids) {
    const name = team.bots.get(id)?.state.character?.name;
    if (name !== undefined) names.push(name);
  }
  for (const id of ids) team.manager.disconnect(id);
  await team.harness.close();
  return names;
}

describe("sprint19", () => {
  it("sprint19: three accounts enter the world with YHQE1", async () => {
    const team = newTeam({
      "primary-1": secretOf("dctest1"),
      "secondary-2": secretOf("dctest2"),
      "secondary-3": secretOf("dctest3"),
    });
    const { harness, manager, launcher, bots } = team;
    manager.add("dctest2");
    manager.add("dctest3");
    await launcher.connectTeam(
      ["primary-1", "secondary-2", "secondary-3"],
      await primaryCharacter(),
    );

    const ids: SessionId[] = ["h1", "h2", "h3"];
    for (const id of ids) {
      expect(row(manager, id)).toMatchObject({
        status: "connecting",
        attached: true,
        lastError: null,
      });
      expect(bots.get(id)?.state.phase).toBe("world");
    }

    // `YHQE1` exactamente una vez por sesión y después de `ASK`.
    for (const id of ids) {
      const ask = lines(harness, id, "in").find((e) =>
        e.line.startsWith("ASK"),
      );
      const enables = lines(harness, id, "out").filter(
        (e) => e.line === "YHQE1",
      );
      expect(ask, `ASK de ${id}`).toBeDefined();
      expect(enables, `YHQE1 de ${id}`).toHaveLength(1);
      expect((enables[0] as LineEntry).seq).toBeGreaterThan(
        (ask as LineEntry).seq,
      );
    }

    // El servidor aceptó `YHQE1`: contesta `YHT|<uuid>|{...}` a una lectura en menos de 2 s.
    const replyMs: number[] = [];
    for (const id of ids) {
      const uuid = randomUUID();
      const mark = harness.log.mark();
      const t0 = harness.clock.now();
      harness.transport.send(id, `YHT|${uuid}|read`);
      await waitForLine(harness.log, id, new RegExp(`^YHT\\|${uuid}\\|\\{`), {
        since: mark,
        timeoutMs: 2000,
      });
      replyMs.push(harness.clock.now() - t0);
    }

    // Antiflood: las tres aperturas al login, en orden y espaciadas al menos 750 ms.
    const opens = loginOpens(harness);
    expect(opens.map((e) => e.sessionId)).toEqual(ids);
    const gaps = opens
      .slice(1)
      .map((e, i) => e.t - (opens[i] as StatusEntry).t);
    // Sprint 62: el estado `connecting` se apunta al abrir el socket, unos ms después del temporizador
    // del lanzador; en una tanda seguida salió 749 ms. Margen de 10 ms.
    for (const gap of gaps) {
      expect(gap).toBeGreaterThanOrEqual(OPEN_SPACING_MS - 10);
    }
    console.log(
      `sprint19: aperturas al login t=${JSON.stringify(opens.map((e) => e.t))} ms; ` +
        `separaciones=${JSON.stringify(gaps)} ms; respuestas YHT=${JSON.stringify(replyMs)} ms`,
    );

    const names = await disconnectAll(team, ids);
    for (const name of names) {
      await resetCharacter(name, { harness: createCleanupHarness() });
    }
  });

  it("sprint19: wrong password rejects without retry", async () => {
    const team = newTeam({
      "primary-1": secretOf("dctest1"),
      "secondary-2": secretOf("dctest2"),
      "secondary-3": secretOf("dctest3", "contraseña-erronea"),
    });
    const { harness, manager, launcher, bots } = team;
    manager.add("dctest2");
    manager.add("dctest3");
    await launcher.connectTeam(
      ["primary-1", "secondary-2", "secondary-3"],
      await primaryCharacter(),
    );

    expect(row(manager, "h3")).toMatchObject({
      status: "disconnected",
      attached: false,
      lastError: "AlEf",
    });
    expect(manager.snapshot().notices.map((n) => n.kind)).toContain(
      "connection-error",
    );
    // Las otras dos siguen en el mundo.
    for (const id of ["h1", "h2"] as const) {
      expect(row(manager, id)).toMatchObject({
        status: "connecting",
        attached: true,
      });
      expect(bots.get(id)?.state.phase).toBe("world");
    }

    // Sin reintento: una sola conexión al login para h3, y nada más tarde.
    await new Promise<void>((resolve) => {
      harness.clock.setTimeout(() => resolve(), 1500);
    });
    expect(loginOpens(harness, "h3")).toHaveLength(1);
    expect(loginOpens(harness)).toHaveLength(3);
    expect(bots.has("h3")).toBe(false);

    const names = await disconnectAll(team, ["h1", "h2"]);
    for (const name of names) {
      await resetCharacter(name, { harness: createCleanupHarness() });
    }
  });
});

/** Arnés propio para `resetCharacter` (su sesión MJ temporal usa `h8`). */
function createCleanupHarness(): BotHarness {
  const h = createBotHarness();
  harnesses.push(h);
  return h;
}
