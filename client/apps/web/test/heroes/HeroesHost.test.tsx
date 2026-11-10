// @vitest-environment jsdom
/**
 * Sprint 19, T7: `HeroesHost` con el registro real, `HeroesManager` y `HeroLauncher` reales, sesiones
 * falsas (el estado lo fija el test) y una vista de mundo falsa que cuenta `showSession` y `apply`.
 */
import {
  createInitialState,
  type Intent,
  type IntentResult,
  type MapGridData,
  type MapHeader,
  type Session,
  type SessionId,
  type SessionState,
  systemClock,
  type Transport,
} from "@dc/game-core";
import type { WorldView } from "@dc/world";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createHeroesController,
  type HeroesController,
} from "../../src/renderer/heroes/controller";
import { HeroesHost } from "../../src/renderer/heroes/HeroesHost";
import { countSends } from "../../src/renderer/net/countingTransport";
import { createSessionRegistry } from "../../src/renderer/session/registry";
import { AppShell } from "../../src/renderer/shell/AppShell";
import { ActiveWorld } from "../../src/renderer/world/ActiveWorld";
import { fakeServices } from "../renderer/shell/harness";

afterEach(cleanup);

const grid: MapGridData = {
  width: 15,
  height: 17,
  cellCount: 0,
  irregular: false,
  backgroundId: 71,
  musicId: 0,
  ambianceId: 0,
  outdoor: false,
  capabilities: 0,
  cells: [],
};

function mapOf(id: number): SessionState["map"] {
  const header: MapHeader = {
    id,
    date: "0711291819",
    keyHex: "3a045c1f",
    loaded: true,
    objectFrames: new Map(),
    objectInteractive: new Map(),
  };
  return { ...header, ...grid };
}

function worldState(
  id: SessionId,
  characterId: number,
  name: string,
  mapId: number,
): SessionState {
  return {
    ...createInitialState(id),
    phase: "world",
    map: mapOf(mapId),
    character: {
      id: characterId,
      name,
      classId: 1,
      level: 10,
    } as SessionState["character"],
  };
}

/** Sesión falsa: el test fija su estado; `do` cuenta y manda una línea por el transporte. */
interface FakeSession extends Session {
  set(state: SessionState): void;
  intents: Intent[];
}

function fakeSession(id: SessionId, transport: Transport): FakeSession {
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
      transport.send(id, `X${intent.type}`);
      return { ok: true };
    },
    dispose: () => listeners.clear(),
    set(next) {
      state = next;
      for (const l of [...listeners]) l(state);
    },
  };
}

function fakeView() {
  const showSession = vi.fn();
  const apply = vi.fn();
  const view = {
    mount: async () => {},
    showSession,
    apply,
    sceneReady: async () => {},
    setGridVisible: () => {},
    setDaylight: () => {},
    setTacticMode: () => {},
    setFpsCap: () => {},
    setRenderScale: () => {},
    setDecorAnimations: () => {},
    setSpellEffects: () => {},
    setFightAnimations: () => {},
    showOverheads: () => {},
    setPaused: () => {},
    renderInfo: () => null,
    onActorAnimEvent: () => () => {},
    setActorOptions: () => {},
    setHighlights: () => {},
    setCursor: () => {},
    flashCells: () => {},
    destroy: vi.fn(),
    on: () => () => {},
    fx: { idle: () => true },
  } as unknown as WorldView;
  return { view, showSession, apply };
}

interface Setup {
  controller: HeroesController;
  sessions: Map<SessionId, FakeSession>;
  counts: () => Record<SessionId, number>;
  fake: ReturnType<typeof fakeView>;
  createView: ReturnType<typeof vi.fn>;
  container: HTMLElement;
  focus: ReturnType<typeof vi.fn>;
}

const flush = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
  });

/** `h1` en el mundo (mapa 1000) y `h2` conectada en segundo plano (mapa 2000). */
async function setup(): Promise<Setup> {
  const stub: Transport = {
    open: async () => {},
    send: () => {},
    close: () => {},
    onLine: () => () => {},
    onStatus: () => () => {},
  };
  const counting = countSends(stub);
  const sessions = new Map<SessionId, FakeSession>();
  const create = (id: SessionId): FakeSession => {
    const s = fakeSession(id, counting.transport);
    sessions.set(id, s);
    return s;
  };
  const registry = createSessionRegistry();
  registry.add(create("h1"));
  const focus = vi.fn();
  const controller = createHeroesController({
    registry,
    createSession: create,
    secrets: { get: async () => undefined },
    clock: systemClock,
    focusWorld: focus,
  });
  sessions.get("h1")?.set(worldState("h1", 11, "Dcuno", 1000));

  controller.enable();
  const id = controller.manager.add("dctest2");
  // Sin secreto, el lanzador deja la sesión en `idle` y resuelve (espera al usuario).
  await controller.manager.connect(id, { background: true });
  sessions.get(id)?.set(worldState(id, 22, "Dcdos", 2000));

  const fake = fakeView();
  const createView = vi.fn(() => fake.view);
  const services = fakeServices();
  const { container } = render(
    <HeroesHost controller={controller} lang={services.lang}>
      <AppShell
        source={registry}
        services={services}
        fixedScale
        world={
          <ActiveWorld
            assetsBaseUrl="dca://assets/"
            lang={services.lang}
            showPerf={false}
            host={{
              createView,
              createLibrary: () =>
                ({ ready: async () => {}, setCacheBudget: () => {} }) as never,
              createSprites: null,
            }}
          />
        }
      />
    </HeroesHost>,
  );
  await flush();
  return {
    controller,
    sessions,
    counts: counting.counts,
    fake,
    createView,
    container,
    focus,
  };
}

const shellOf = (container: HTMLElement) =>
  container.querySelector("[data-active-session]");

describe("HeroesHost", () => {
  it("HeroesHost: one showSession per select", async () => {
    const { controller, fake, createView, container, focus } = await setup();
    const rows = controller.manager.snapshot().sessions;
    expect(rows.map((r) => [r.id, r.status])).toEqual([
      ["h1", "connected"],
      ["h2", "connected"],
    ]);
    expect(shellOf(container)?.getAttribute("data-active-session")).toBe("h1");
    expect(fake.showSession).toHaveBeenCalledTimes(1);
    expect(fake.showSession.mock.calls[0]?.[0].sessionId).toBe("h1");

    await act(async () => controller.manager.select("h2"));
    await flush();
    expect(fake.showSession).toHaveBeenCalledTimes(2);
    expect(fake.showSession.mock.calls[1]?.[0].sessionId).toBe("h2");
    expect(fake.showSession.mock.calls[1]?.[0].map?.mapId).toBe(2000);
    expect(shellOf(container)?.getAttribute("data-active-session")).toBe("h2");
    expect(focus).toHaveBeenCalledTimes(1);

    // Volver a elegir la activa no reconstruye.
    await act(async () => controller.manager.select("h2"));
    await flush();
    expect(fake.showSession).toHaveBeenCalledTimes(2);

    await act(async () => controller.manager.select("h1"));
    await flush();
    expect(fake.showSession).toHaveBeenCalledTimes(3);
    expect(fake.showSession.mock.calls[2]?.[0].sessionId).toBe("h1");
    expect(shellOf(container)?.getAttribute("data-active-session")).toBe("h1");
    expect(focus).toHaveBeenCalledTimes(2);
    // El canvas es uno: una sola vista creada y nunca destruida.
    expect(createView).toHaveBeenCalledTimes(1);
    expect(
      (fake.view as unknown as { destroy: ReturnType<typeof vi.fn> }).destroy,
    ).not.toHaveBeenCalled();
  });

  it("HeroesHost: diffs from background sessions are not applied to world", async () => {
    const { controller, sessions, fake } = await setup();
    const h2 = sessions.get("h2");
    const h1 = sessions.get("h1");
    if (h1 === undefined || h2 === undefined) throw new Error("sin sesiones");

    // `h2` en segundo plano cambia de mapa: ni `apply` ni `showSession`.
    await act(async () => h2.set(worldState("h2", 22, "Dcdos", 2001)));
    await flush();
    expect(fake.apply).not.toHaveBeenCalled();
    expect(fake.showSession).toHaveBeenCalledTimes(1);
    // El gestor sí lo ve (todas procesan paquetes).
    const row = controller.manager
      .snapshot()
      .sessions.find((r) => r.id === "h2");
    expect(row?.character?.map).toBe("2001");

    // La activa sí llega al mundo con sus diferencias.
    await act(async () => h1.set(worldState("h1", 11, "Dcuno", 1001)));
    await flush();
    expect(fake.apply).toHaveBeenCalled();
    const kinds = fake.apply.mock.calls.map((c) => c[0].kind);
    expect(kinds).toContain("map.replaced");
    expect(fake.showSession).toHaveBeenCalledTimes(1);

    // Tras cambiar a `h2`, se reconstruye con su estado más reciente (mapa 2001).
    fake.apply.mockClear();
    await act(async () => controller.manager.select("h2"));
    await flush();
    expect(fake.showSession).toHaveBeenCalledTimes(2);
    expect(fake.showSession.mock.calls[1]?.[0].map?.mapId).toBe(2001);
    expect(fake.apply).not.toHaveBeenCalled();
  });

  it("HeroesHost: switching sends no packet", async () => {
    const { controller, sessions, counts } = await setup();
    const before = counts();
    const intents = [...sessions.values()].map((s) => s.intents.length);
    const t0 = performance.now();
    await act(async () => controller.manager.select("h2"));
    await flush();
    await act(async () => controller.manager.select("h1"));
    await flush();
    expect(performance.now() - t0).toBeLessThan(1000);
    expect(counts()).toEqual(before);
    expect([...sessions.values()].map((s) => s.intents.length)).toEqual(
      intents,
    );
  });
});
