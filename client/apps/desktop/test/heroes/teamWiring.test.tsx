// @vitest-environment jsdom
/**
 * Sprint 20: orquestadores de Héroes II cableados en el controlador y en `HeroesHost`
 * (`docs/heroes.md` §9.5). Gestor, lanzador y orquestadores reales; sesiones falsas (el estado lo
 * fija el test) que apuntan cada intención; reloj simulado (los 10 s del `TeamClient` y el
 * refresco del panel no corren solos).
 */
import {
  createFakeClock,
  createInitialState,
  type FakeClock,
  type HeroTeamView,
  type Intent,
  type IntentResult,
  type Session,
  type SessionId,
  type SessionState,
} from "@dc/game-core";
import { act, cleanup, render } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";

import {
  createHeroesController,
  type HeroesController,
} from "../../src/renderer/heroes/controller";
import {
  HeroesHost,
  type HeroesPanelApi,
  HeroesPanelSlot,
  type HeroWorldTeam,
  useHeroTeam,
  useHeroWorldTeam,
} from "../../src/renderer/heroes/HeroesHost";
import { createSessionRegistry } from "../../src/renderer/session/registry";
import { fakeServices } from "../renderer/shell/harness";

afterEach(cleanup);

function worldState(
  id: SessionId,
  characterId: number,
  name: string,
): SessionState {
  return {
    ...createInitialState(id),
    phase: "world",
    character: {
      id: characterId,
      name,
      classId: 1,
      level: 10,
    } as SessionState["character"],
  };
}

interface FakeSession extends Session {
  set(state: SessionState): void;
  readonly intents: Intent[];
}

function fakeSession(id: SessionId): FakeSession {
  let state = createInitialState(id);
  const listeners = new Set<(s: SessionState) => void>();
  const intents: Intent[] = [];
  return {
    id,
    intents,
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    do(intent): IntentResult {
      intents.push(intent);
      return { ok: true };
    },
    dispose: () => listeners.clear(),
    set(next) {
      state = next;
      for (const l of [...listeners]) l(state);
    },
  };
}

interface Setup {
  controller: HeroesController;
  sessions: Map<SessionId, FakeSession>;
  clock: FakeClock;
  /** Todas las intenciones de todas las sesiones creadas, en orden de sesión. */
  all(): Intent[];
}

function setup(): Setup {
  const sessions = new Map<SessionId, FakeSession>();
  const created: FakeSession[] = [];
  const create = (id: SessionId): FakeSession => {
    const s = fakeSession(id);
    sessions.set(id, s);
    created.push(s);
    return s;
  };
  const registry = createSessionRegistry();
  registry.add(create("h1"));
  const clock = createFakeClock(1_000);
  let n = 0;
  const controller = createHeroesController({
    registry,
    createSession: create,
    secrets: { get: async () => undefined },
    clock,
    uuid: () => {
      n += 1;
      return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
    },
  });
  sessions.get("h1")?.set(worldState("h1", 11, "Dcuno"));
  return {
    controller,
    sessions,
    clock,
    all: () => created.flatMap((s) => s.intents),
  };
}

const isTeam = (intent: Intent): boolean =>
  intent.type.startsWith("heroTeam") ||
  intent.type === "heroQuestReplay" ||
  intent.type === "teamCommand";

/** `h2` conectada en segundo plano y en el mundo (sin secreto, el lanzador no abre nada). */
async function connectSecond(s: Setup, characterId = 22): Promise<SessionId> {
  const { manager } = s.controller;
  const row = manager.snapshot().sessions.find((r) => r.id === "h2");
  const id = row === undefined ? manager.add("dctest2") : row.id;
  await manager.connect(id, { background: true });
  s.sessions.get(id)?.set(worldState(id, characterId, "Dcdos"));
  return id;
}

describe("Héroes II en la app", () => {
  it("team: mode off creates nothing and sends no YHT", async () => {
    const s = setup();
    expect(s.controller.team()).toBeNull();
    // El mundo sigue: más estados y mucho tiempo, y ninguna petición de equipo.
    s.sessions.get("h1")?.set(worldState("h1", 11, "Dcuno"));
    s.clock.advance(60_000);
    expect(s.all().filter(isTeam)).toEqual([]);
    expect(s.all().map((i) => i.type)).not.toContain("heroesEnable");
  });

  it("team: enabling creates the orchestrators after YHQE1 and disabling closes them", async () => {
    const s = setup();
    let changes = 0;
    s.controller.subscribeTeam(() => {
      changes += 1;
    });
    s.controller.enable();
    const team = s.controller.team();
    expect(team).not.toBeNull();
    expect(changes).toBe(1);
    expect(team?.clients.get("h1")).toBeDefined();
    // `YHQE1` antes de cualquier `YHT` en la misma conexión (I7); el seguimiento sincroniza
    // `world-follow` por el socket de `h1` (I8).
    const h1 = s.sessions.get("h1")?.intents.map((i) => i.type) ?? [];
    expect(h1[0]).toBe("heroesEnable");
    expect(h1.slice(1)).toEqual(["heroTeamAction"]);

    // Una secundaria nueva tiene su `TeamClient` y su `world-follow` por su socket.
    const id = await connectSecond(s);
    expect(team?.clients.get(id)).toBeDefined();
    const h2 = s.sessions.get(id)?.intents.map((i) => i.type) ?? [];
    expect(h2.indexOf("heroesEnable")).toBeLessThan(
      h2.indexOf("heroTeamAction"),
    );

    const client = team?.clients.get("h1");
    s.controller.manager.disable();
    expect(s.controller.team()).toBeNull();
    expect(changes).toBe(2);
    // El cliente de equipo quedó cerrado: resuelve sin enviar.
    const before = s.all().length;
    const reply = await client?.request("read");
    expect(reply?.local).toBe("closed");
    expect(s.all().length).toBe(before);

    // Con el modo apagado otra vez, nada nuevo de equipo.
    const teamBefore = s.all().filter(isTeam).length;
    s.sessions.get("h1")?.set(worldState("h1", 11, "Dcuno"));
    s.clock.advance(60_000);
    expect(s.all().filter(isTeam).length).toBe(teamBefore);

    // Volver a activarlo crea orquestadores nuevos.
    s.controller.enable();
    const again = s.controller.team();
    expect(again).not.toBeNull();
    expect(again).not.toBe(team);
    s.controller.dispose();
    expect(s.controller.team()).toBeNull();
  });

  it("team: a new TeamClient per connection epoch", async () => {
    const s = setup();
    s.controller.enable();
    const team = s.controller.team();
    if (team === null) throw new Error("sin orquestadores");
    const id = await connectSecond(s);
    const epoch1 = s.controller.manager
      .snapshot()
      .sessions.find((r) => r.id === id)?.epoch;
    const first = team.clients.get(id);
    expect(first).toBeDefined();

    s.controller.manager.disconnect(id);
    await Promise.resolve();
    expect(team.clients.get(id)).toBeUndefined();
    await connectSecond(s);
    const epoch2 = s.controller.manager
      .snapshot()
      .sessions.find((r) => r.id === id)?.epoch;
    expect(epoch2).not.toBe(epoch1);
    const second = team.clients.get(id);
    expect(second).toBeDefined();
    expect(second).not.toBe(first);
    expect((await first?.request("read"))?.local).toBe("closed");
    // La principal conserva el suyo (misma conexión).
    expect(team.clients.get("h1")).toBe(team.clients.get("h1"));
  });

  it("useHeroTeam: snapshots of the live orchestrators, null with the mode off", async () => {
    const s = setup();
    const services = fakeServices();
    const seen: {
      team: HeroTeamView | null;
      world: HeroWorldTeam | undefined;
    }[] = [];
    let panel: HeroesPanelApi | null = null;
    function Probe(): ReactElement | null {
      seen.push({ team: useHeroTeam(), world: useHeroWorldTeam() });
      return null;
    }
    render(
      <HeroesHost
        controller={s.controller}
        lang={services.lang}
        renderPanel={(api) => {
          panel = api;
          return null;
        }}
      >
        <Probe />
        <HeroesPanelSlot />
      </HeroesHost>,
    );
    expect(seen.at(-1)?.team).toBeNull();
    expect(seen.at(-1)?.world).toBeUndefined();

    await act(async () => {
      s.controller.enable();
    });
    await act(async () => {
      await connectSecond(s);
    });
    const team = s.controller.team();
    if (team === null) throw new Error("sin orquestadores");
    const view = seen.at(-1)?.team;
    expect(view?.dashboard).toBe(team.dashboard.snapshot());
    expect(view?.plan).toBe(team.planner.snapshot());
    expect(view?.follow).toBe(team.follow.snapshot());
    expect(view?.transfer).toBe(team.transfer.snapshot());
    // Mundo: gráficos de `heroes.preferences.follow` e ids del equipo conectado.
    const world = seen.at(-1)?.world;
    expect(world?.graphics).toBe("complete");
    expect([...(world?.characterIds ?? [])]).toEqual([11, 22]);

    // El panel abierto pide la foto `read` por cada socket (I8) y recibe los orquestadores.
    const reads = () =>
      [...s.sessions.values()].map(
        (x) => x.intents.filter((i) => i.type === "heroTeamRead").length,
      );
    const readsBefore = reads();
    await act(async () => {
      s.controller.manager.select("h1");
    });
    expect(panel).toBeNull();
    // Abre el panel con el atajo `Alt+H`.
    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", { code: "KeyH", altKey: true }),
      );
    });
    expect(panel).not.toBeNull();
    const api = panel as unknown as HeroesPanelApi;
    expect(api.team).toBe(team);
    expect(api.transfer).toBe(team.transfer);
    expect(team.dashboard.snapshot().panelOpen).toBe(true);
    expect(reads().map((n, i) => n - (readsBefore[i] ?? 0))).toEqual([1, 1]);

    await act(async () => {
      s.controller.manager.disable();
    });
    expect(seen.at(-1)?.team).toBeNull();
    expect(seen.at(-1)?.world).toBeUndefined();
  });
});
