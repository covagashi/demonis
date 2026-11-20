/**
 * Apoyo de los e2e del sprint 20 (T13): equipo de tres cuentas (`dctest1`..`dctest3`) con los
 * orquestadores REALES de `@dc/game-core` (`TeamClient`, `TeamDashboard`, `TeamPlanner`,
 * `WorldFollow`, `InventoryTransfer`, `QuestSync`) montados sobre el lanzador y el gestor del
 * sprint 19, igual que `apps/web/src/renderer/heroes/controller.ts` pero con sesiones del bot
 * (sin registro de React). Más la foto y la restauración del mundo (`worldSnapshot.ts`) y las
 * pequeñas utilidades de consola admin que comparten los cuatro ficheros.
 * Proyecto Vitest `e2e`; `pnpm check` no ejecuta nada de esto.
 */

import { randomUUID } from "node:crypto";

import {
  type Clock,
  createHeroesManager,
  createHeroLauncher,
  createInitialState,
  createInventoryTransfer,
  createQuestSync,
  createTeamClient,
  createTeamDashboard,
  createTeamPlanner,
  createWorldFollow,
  DEFAULT_HEROES_PREFERENCES,
  deriveHeroEvents,
  deriveHeroFightEvents,
  EMPTY_HEROES_ROSTER,
  type HeroesManager,
  type HeroesPreferences,
  type HeroLauncher,
  type HeroRef,
  type HeroSessionPort,
  type InventoryTransfer,
  type PlanRunResult,
  type QuestSync,
  type SessionId,
  type SessionState,
  type TeamClient,
  type TeamDashboard,
  type TeamPlanner,
  type WorldFollow,
} from "@dc/game-core";
import { admin } from "../src/flows/admin";
import { defaultPassword } from "../src/flows/enterWorld";
import { resetCharacter } from "../src/flows/resetCharacter";
import { playerIdByName } from "../src/flows/worldSnapshot";
import { type BotHarness, createBotHarness } from "../src/harness";
import type { LogEntry } from "../src/recordingTransport";
import { type BotSession, createBotSession } from "../src/session";

export type LineEntry = Extract<LogEntry, { kind: "line" }>;

export const IDS = ["h1", "h2", "h3"] as const satisfies readonly SessionId[];
export const ACCOUNTS = ["dctest1", "dctest2", "dctest3"] as const;
export const CHARACTERS = ["Dcuno", "Dcdos", "Dctres"] as const;
/** Mapa de pruebas de combate y de formación (sprint 17); ancho 15, 479 celdas. */
export const MAP = 10000;
export const WIDTH = 15;
/** Mapa de casa de los personajes de test. */
export const HOME_MAP = 10298;

export interface HeroTeam {
  readonly harness: BotHarness;
  readonly manager: HeroesManager;
  readonly launcher: HeroLauncher;
  readonly bots: Map<SessionId, BotSession>;
  readonly clients: Map<SessionId, TeamClient>;
  readonly dashboard: TeamDashboard;
  readonly planner: TeamPlanner;
  readonly transfer: InventoryTransfer;
  readonly questSync: QuestSync;
  /** Seguimiento a pie; se crea al pedirlo (`startFollow`). */
  follow: WorldFollow | null;
  startFollow(): WorldFollow;
  setPreferences(next: Partial<HeroesPreferences>): void;
  /** Sesión del bot de `h1`..`h3`. */
  bot(id: SessionId): BotSession;
  /** Cierra los orquestadores, desconecta las tres cuentas y cierra el arnés. */
  close(): Promise<void>;
}

const secretOf = (account: string): string =>
  JSON.stringify({ v: 1, account, password: defaultPassword(account) });

/**
 * Personaje esperado de la principal (`connectTeam`): `dctest1` tiene dos personajes (el segundo,
 * `Tinstastaand`, no se toca) y el lanzador deja la cuenta en `charPick` si no se le dice cuál.
 */
export async function primaryCharacter(): Promise<ReadonlyMap<string, string>> {
  const id = await playerIdByName(CHARACTERS[0]);
  return new Map([["primary-1", String(id)]]);
}

export function sleep(h: BotHarness | Clock, ms: number): Promise<void> {
  const clock = "clock" in h ? h.clock : h;
  return new Promise((resolve) => {
    clock.setTimeout(resolve, ms);
  });
}

/**
 * Conecta las tres cuentas con el lanzador del 19 y deja los orquestadores montados. Si el login
 * de alguna se cierra justo tras otro uso de la misma cuenta (problema conocido) reintenta todo el
 * equipo hasta 3 veces con 6 s de espera.
 */
export async function openHeroTeam(): Promise<HeroTeam> {
  const expected = await primaryCharacter();
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const team = buildTeam();
    try {
      await team.launcher.connectTeam(
        ["primary-1", "secondary-2", "secondary-3"],
        expected,
      );
      await waitConnected(team);
      return team;
    } catch (err) {
      lastError = err;
      console.error(
        `equipo: intento ${attempt} falló (${(err as Error).message.split("\n")[0]}); reintento en 6 s`,
      );
      await team.close();
      await new Promise((r) => setTimeout(r, 6000));
    }
  }
  throw lastError;
}

function buildTeam(): HeroTeam {
  const harness = createBotHarness();
  const bots = new Map<SessionId, BotSession>();
  const clients = new Map<SessionId, TeamClient>();
  const offs = new Map<SessionId, () => void>();
  const secrets: Record<string, string> = {
    "primary-1": secretOf("dctest1"),
    "secondary-2": secretOf("dctest2"),
    "secondary-3": secretOf("dctest3"),
  };
  let launcher: HeroLauncher | null = null;
  let dashboard: TeamDashboard | null = null;
  let preferences: HeroesPreferences = DEFAULT_HEROES_PREFERENCES;

  const manager = createHeroesManager({
    clock: harness.clock,
    opener: (args) => (launcher as HeroLauncher).opener(args),
    closer: (id, epoch) => (launcher as HeroLauncher).closer(id, epoch),
  });

  /** Como `controller.ts::track`: eventos del héroe al gestor y al tablero. */
  const track = (bs: BotSession, epoch: number): void => {
    const id = bs.id;
    let prev: SessionState = createInitialState(id);
    let n = 0;
    const seq = (): number => {
      n += 1;
      return n;
    };
    const feed = (next: SessionState): void => {
      const events = [
        ...deriveHeroEvents(prev, next, seq),
        ...deriveHeroFightEvents(prev, next, seq),
      ];
      prev = next;
      for (const ev of events) {
        if (manager.receive(id, epoch, ev)) dashboard?.notify(id, ev);
      }
    };
    offs.set(id, bs.session.subscribe(feed));
    clients.set(
      id,
      createTeamClient({
        session: bs.session,
        clock: harness.clock,
        uuid: randomUUID,
      }),
    );
    const current = bs.session.getState();
    if (current !== prev) feed(current);
  };

  const port: HeroSessionPort = {
    create(id, epoch) {
      const bot = createBotSession(harness, id);
      bots.set(id, bot);
      track(bot, epoch);
      return bot.session;
    },
    get: (id) => bots.get(id)?.session,
    release(id) {
      offs.get(id)?.();
      offs.delete(id);
      clients.get(id)?.close();
      clients.delete(id);
      bots.get(id)?.dispose();
      bots.delete(id);
    },
  };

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
  manager.add("dctest2");
  manager.add("dctest3");

  const clientSource = { get: (id: SessionId) => clients.get(id) };
  const lookup = { get: (id: SessionId) => bots.get(id)?.session };
  const prefs = (): HeroesPreferences => preferences;
  dashboard = createTeamDashboard({
    manager,
    clients: clientSource,
    clock: harness.clock,
  });
  const planner = createTeamPlanner({
    manager,
    clients: clientSource,
    dashboard,
    prefs,
    clock: harness.clock,
    uuid: randomUUID,
  });
  const transfer = createInventoryTransfer({
    manager,
    sessions: lookup,
    clock: harness.clock,
  });
  const questSync = createQuestSync({ manager, sessions: lookup });

  const team: HeroTeam = {
    harness,
    manager,
    launcher,
    bots,
    clients,
    dashboard,
    planner,
    transfer,
    questSync,
    follow: null,
    startFollow() {
      if (team.follow === null) {
        team.follow = createWorldFollow({
          manager,
          sessions: lookup,
          clients: clientSource,
          dashboard: dashboard as TeamDashboard,
          prefs,
          clock: harness.clock,
        });
      }
      return team.follow;
    },
    setPreferences(next) {
      preferences = { ...preferences, ...next };
    },
    bot(id) {
      const bs = bots.get(id);
      if (bs === undefined) throw new Error(`no hay sesión ${id}`);
      return bs;
    },
    async close() {
      team.follow?.close();
      questSync.close();
      transfer.close();
      planner.close();
      dashboard?.close();
      for (const id of IDS) {
        try {
          manager.disconnect(id);
        } catch {
          // ya desconectada
        }
      }
      for (const id of [...bots.keys()]) port.release(id);
      launcher?.dispose();
      await harness.close();
    },
  };
  return team;
}

/** Espera a que las tres filas del gestor estén `connected` con su personaje. */
async function waitConnected(team: HeroTeam): Promise<void> {
  const ready = (): boolean =>
    IDS.every((id) => {
      const row = team.manager.snapshot().sessions.find((r) => r.id === id);
      return row?.status === "connected" && row.character !== null;
    });
  if (ready()) return;
  await new Promise<void>((resolve, reject) => {
    const timer = team.harness.clock.setTimeout(() => {
      off();
      reject(
        new Error(
          `equipo: no llegaron las tres filas a connected: ${JSON.stringify(
            team.manager
              .snapshot()
              .sessions.map((r) => `${r.id}:${r.status}:${r.lastError ?? ""}`),
          )}`,
        ),
      );
    }, 30_000);
    const off = team.manager.on("change", () => {
      if (!ready()) return;
      team.harness.clock.clearTimeout(timer);
      off();
      resolve();
    });
  });
}

/** Selección de los tres con `h1` de maestro (`heroes.preferences`). */
export function selectTeam(team: HeroTeam): HeroRef[] {
  const refs = IDS.map((id): HeroRef => {
    const row = team.manager.snapshot().sessions.find((r) => r.id === id);
    if (row?.character == null) throw new Error(`${id} sin personaje`);
    return { profile: row.profileKey, character: row.character.id };
  });
  team.setPreferences({ selected: refs, master: refs[0] ?? null });
  return refs;
}

export const ownId = (bs: BotSession): number => bs.state.character?.id ?? -1;

// ---------------------------------------------------------------- consola admin

/** `TP` por la consola de `gm` y espera al mapa y a la celda del objetivo. */
export async function tp(
  gm: BotSession,
  target: BotSession,
  mapId: number,
  cellId: number,
): Promise<void> {
  const name = target.state.character?.name ?? "";
  const sameMap = target.state.map?.id === mapId;
  await admin(gm, `TP ${mapId} ${cellId} ${name}`, { quietMs: 300 });
  if (!sameMap) {
    await target.waitForState((s) => s.map?.id === mapId && s.map.loaded, {
      timeoutMs: 10_000,
    });
  }
  await target.waitForState(
    (s) => {
      const cell = s.actors.get(ownId(target))?.cell;
      return cellId >= 0 ? cell === cellId : cell !== undefined && cell >= 0;
    },
    { timeoutMs: 10_000 },
  );
}

/** `ITEM <plantilla> <cantidad> <nombre>` y espera el `OAKO`/`OQ`; devuelve el guid de la pila. */
export async function giveItem(
  gm: BotSession,
  target: BotSession,
  template: number,
  quantity: number,
): Promise<number> {
  const name = target.state.character?.name ?? "";
  const before = new Set(target.state.inventory.items.keys());
  await admin(gm, `ITEM ${template} ${quantity} ${name}`, { quietMs: 400 });
  await target.waitForState(
    (s) =>
      [...s.inventory.items.values()].some(
        (i) => i.templateId === template && !before.has(i.guid),
      ),
    { timeoutMs: 5000 },
  );
  const item = [...target.state.inventory.items.values()].find(
    (i) => i.templateId === template && !before.has(i.guid),
  );
  if (item === undefined) throw new Error(`ITEM ${template} sin pila nueva`);
  return item.guid;
}

/** Borra una pila entera con `Od<guid>|<cantidad>` (decimal) y espera su `OR`. */
export async function deleteStack(bs: BotSession, guid: number): Promise<void> {
  const item = bs.state.inventory.items.get(guid);
  if (item === undefined) return;
  bs.harness.transport.send(bs.id, `Od${guid}|${item.quantity}`);
  await bs
    .waitForState((s) => !s.inventory.items.has(guid), { timeoutMs: 3000 })
    .catch(() => undefined);
}

// ---------------------------------------------------------------- planes y esperas

export function summarize(result: PlanRunResult): string[] {
  if (!result.ok) return [`error: ${result.error}`];
  return result.results.map(
    (r) => `${r.id}/${r.action}=${r.status} (${r.message})`,
  );
}

/** Líneas del log de `bs` en un sentido desde `since`. */
export function lines(
  h: BotHarness,
  bs: BotSession,
  since: number,
  dir: "in" | "out",
): LineEntry[] {
  return h.log.entries.filter(
    (e): e is LineEntry =>
      e.kind === "line" &&
      e.sessionId === bs.id &&
      e.dir === dir &&
      e.seq >= since,
  );
}

/** Espera a que `bs` envíe una línea que cumpla `re` desde `since`. */
export function waitForOut(
  bs: BotSession,
  re: RegExp,
  since: number,
  timeoutMs = 10_000,
): Promise<LineEntry> {
  return new Promise((resolve, reject) => {
    const found = (e: LogEntry): e is LineEntry =>
      e.kind === "line" &&
      e.sessionId === bs.id &&
      e.dir === "out" &&
      e.seq >= since &&
      re.test(e.line);
    const hit = bs.log.entries.find(found);
    if (hit !== undefined) return resolve(hit);
    const timer = bs.clock.setTimeout(() => {
      off();
      reject(new Error(`waitForOut(${re}): timeout en ${bs.id}`));
    }, timeoutMs);
    const off = bs.log.subscribe((e) => {
      if (!found(e)) return;
      bs.clock.clearTimeout(timer);
      off();
      resolve(e);
    });
  });
}

/** Espera a una línea ENTRANTE de `bs` que cumpla `re` desde `since`. */
export function waitForIn(
  bs: BotSession,
  re: RegExp,
  since: number,
  timeoutMs = 10_000,
): Promise<LineEntry> {
  return new Promise((resolve, reject) => {
    const found = (e: LogEntry): e is LineEntry =>
      e.kind === "line" &&
      e.sessionId === bs.id &&
      e.dir === "in" &&
      e.seq >= since &&
      re.test(e.line);
    const hit = bs.log.entries.find(found);
    if (hit !== undefined) return resolve(hit);
    const timer = bs.clock.setTimeout(() => {
      off();
      reject(new Error(`waitForIn(${re}): timeout en ${bs.id}`));
    }, timeoutMs);
    const off = bs.log.subscribe((e) => {
      if (!found(e)) return;
      bs.clock.clearTimeout(timer);
      off();
      resolve(e);
    });
  });
}

/**
 * Cierre ordenado del mundo: `PV` en las tres, `.resetmaitre` en la principal, `resetCharacter`
 * (vivos, en casa, sin pelea) y desconexión. Nunca lanza (se llama desde `finally`).
 */
export async function cleanTeam(team: HeroTeam): Promise<void> {
  const bots = IDS.flatMap((id) => {
    const bs = team.bots.get(id);
    return bs === undefined ? [] : [bs];
  });
  for (const bs of bots) {
    try {
      team.harness.transport.send(bs.id, "PV");
    } catch {
      // sin enlace
    }
  }
  const gm = team.bots.get("h1");
  if (gm !== undefined) {
    try {
      gm.harness.transport.send(gm.id, "BM*|.resetmaitre|");
      await sleep(team.harness, 1100);
    } catch {
      // cerrada
    }
  }
  for (const bs of bots) {
    try {
      await resetCharacter(bs, { admin: gm as BotSession });
    } catch (err) {
      console.error(`resetCharacter ${bs.id}: ${(err as Error).message}`);
    }
  }
  await team.close();
}
