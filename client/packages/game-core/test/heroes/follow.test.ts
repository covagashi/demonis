/**
 * Seguimiento a pie (sprint 20, T8): `createWorldFollow` sobre sesiones reales (arnés del sprint
 * 14, transporte falso y reloj simulado), gestor real, `TeamClient` y `TeamDashboard` falsos; y
 * los gráficos `light`/`performance` en `selectWorldModel`/`diffWorld`, sin Pixi.
 */

import { describe, expect, it } from "vitest";

import { createFakeClock, type FakeClock } from "../../src/clock";
import { createWorldFollow } from "../../src/heroes/follow";
import { formationTarget } from "../../src/heroes/formation";
import { createHeroesManager } from "../../src/heroes/manager";
import { DEFAULT_HEROES_PREFERENCES } from "../../src/heroes/persistence";
import type {
  FollowGraphics,
  HeroEvent,
  HeroesFollow,
  HeroesPreferences,
  TeamClient,
  TeamDashboard,
} from "../../src/heroes/types";
import {
  cellToCode,
  decodePath,
  encodePath,
  expandPath,
  findPath,
} from "../../src/rules";
import { diffWorld, selectWorldModel } from "../../src/selectors/world";
import type { Session } from "../../src/session/createSession";
import type { HeroTeamReply } from "../../src/state/heroTeam";
import {
  selectCanMoveAllDirections,
  selectMapGrid,
} from "../../src/state/selectors";
import type { SessionState } from "../../src/state/types";
import type { SessionId } from "../../src/transport";
import type { WorldActorModel, WorldModel } from "../../src/world/types";
import { worldState } from "../helpers";
import { enterWorld, type World } from "../movement/harness";

async function flush(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

/** Sesión real con un parche de estado encima (intercambio, diálogo: sus reducers son de T4). */
function overlaid(world: World) {
  const inner = world.session;
  let patch: Partial<SessionState> = {};
  let base: SessionState | null = null;
  let merged: SessionState | null = null;
  const listeners = new Set<(s: SessionState) => void>();
  const get = (): SessionState => {
    const s = inner.getState();
    if (s !== base || merged === null) {
      base = s;
      merged = { ...s, ...patch };
    }
    return merged;
  };
  const emit = (): void => {
    const s = get();
    for (const l of [...listeners]) l(s);
  };
  inner.subscribe(emit);
  const session: Session = {
    id: inner.id,
    getState: get,
    subscribe(l) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    do: (intent) => inner.do(intent),
    dispose() {},
  };
  return {
    session,
    patch(next: Partial<SessionState>): void {
      patch = next;
      merged = null;
      emit();
    },
  };
}

interface Hero {
  id: SessionId;
  charId: number;
  world: World;
  patch(next: Partial<SessionState>): void;
}

function reply(status: "confirmed" | "refused"): HeroTeamReply {
  return {
    uuid: "u",
    at: 0,
    raw: null,
    json: null,
    character: null,
    status,
    message: null,
    error: null,
    grant: null,
    snapshot: null,
    sets: null,
    items: null,
    local: null,
  };
}

interface SetupOptions {
  follow?: Partial<HeroesFollow>;
  /** Mapa de cada héroe (10000 por defecto). */
  maps?: Partial<Record<SessionId, number>>;
  heroes?: number;
}

async function setup(opts: SetupOptions = {}) {
  const clock: FakeClock = createFakeClock(1000);
  const manager = createHeroesManager({
    limit: 8,
    clock,
    opener: async () => {},
    closer: async () => {},
  });
  let prefs: HeroesPreferences = {
    ...DEFAULT_HEROES_PREFERENCES,
    follow: { ...DEFAULT_HEROES_PREFERENCES.follow, ...opts.follow },
  };
  const sessions = new Map<SessionId, Session>();
  const heroes = new Map<SessionId, Hero>();
  const relations = new Map<SessionId, string>();
  const calls: Array<{ id: SessionId; action?: string; args: string[] }> = [];
  const answers = new Map<SessionId, "confirmed" | "refused">();
  const clients = new Map<SessionId, TeamClient>();

  const row = (id: SessionId) => {
    const r = manager.snapshot().sessions.find((x) => x.id === id);
    if (r === undefined) throw new Error(`sin fila ${id}`);
    return r;
  };
  const feed = (id: SessionId, ev: Record<string, unknown>): void => {
    const r = row(id);
    manager.receive(id, r.epoch, {
      ...ev,
      sequence: r.sequence + 1,
    } as HeroEvent);
  };
  const character = (id: SessionId, charId: number): void =>
    feed(id, {
      type: "character",
      characterId: String(charId),
      name: `Pj${charId}`,
      classId: 8,
      level: 50,
      portraitId: null,
      map: "10000",
    });

  function makeClient(id: SessionId): TeamClient {
    return {
      sessionId: id,
      request(_kind, action, args = []) {
        calls.push({ id, ...(action ? { action } : {}), args: [...args] });
        return Promise.resolve(reply(answers.get(id) ?? "confirmed"));
      },
      pending: () => 0,
      close() {},
    };
  }

  function addWorld(id: SessionId, charId: number): Hero {
    const world = enterWorld({
      id,
      clock,
      characterId: charId,
      ownCell: 28,
      mapId: opts.maps?.[id] ?? 10000,
    });
    const o = overlaid(world);
    sessions.set(id, o.session);
    clients.set(id, makeClient(id));
    const hero = { id, charId, world, patch: o.patch };
    heroes.set(id, hero);
    return hero;
  }

  manager.attachPrimary("Principal");
  addWorld("h1", 38);
  character("h1", 38);
  manager.enable();
  const count = opts.heroes ?? 4;
  for (let i = 1; i < count; i++) {
    const id = manager.add(`Cuenta ${i + 1}`);
    await manager.connect(id, { background: true });
    addWorld(id, 39 + i);
    character(id, 39 + i);
  }
  // Todos siguen a h1 (38) según su última foto `read`.
  for (const id of heroes.keys()) relations.set(id, "38");

  const dashboard: TeamDashboard = {
    read: async () => null,
    get: () => null,
    relation: (id) => relations.get(id) ?? "",
    notify() {},
    invalidate() {},
    setPanelOpen() {},
    snapshot: () => ({ panelOpen: false, entries: new Map() }),
    on: () => () => {},
    close() {},
  };

  const follow = createWorldFollow({
    manager,
    sessions: { get: (id) => sessions.get(id) },
    clients: { get: (id) => clients.get(id) },
    dashboard,
    prefs: () => prefs,
    clock,
  });
  await flush();

  const hero = (id: SessionId): Hero => {
    const h = heroes.get(id);
    if (h === undefined) throw new Error(`sin héroe ${id}`);
    return h;
  };
  const grid = (id: SessionId) => {
    const g = selectMapGrid(hero(id).world.session.getState());
    if (g === null) throw new Error("sin rejilla");
    return g;
  };
  const moves = (id: SessionId): string[] =>
    hero(id)
      .world.sent()
      .filter((l) => l.startsWith("GA001"));
  /** Celda final de un `GA001` que salió de `start`. */
  const destOf = (id: SessionId, line: string, start = 28): number => {
    const g = grid(id);
    const cells = expandPath(
      decodePath(`a${cellToCode(start)}${line.slice(5)}`),
      g.width,
      g.cellCount,
    );
    return cells?.[cells.length - 1] ?? -1;
  };
  /** El maestro (h1) recibe la difusión de su propio camino hasta `to`. */
  const masterWalks = (to: number, gaId = 7, from = 28): void => {
    const g = grid("h1");
    const path = findPath(g, from, to, {
      fight: false,
      diagonals: selectCanMoveAllDirections(
        hero("h1").world.session.getState(),
      ),
    });
    if (path === null || path[path.length - 1] !== to)
      throw new Error("sin camino");
    hero("h1").world.emit(
      `GA${gaId};1;38;a${cellToCode(from)}${encodePath([from, ...path], g.width)}`,
    );
  };
  /** El servidor difunde el camino que pidió el seguidor y el reloj llega al `GKK`. */
  const settle = (id: SessionId, gaId = 9, start = 28): void => {
    const h = hero(id);
    const line = moves(id).at(-1) ?? "";
    h.world.emit(
      `GA${gaId};1;${h.charId};a${cellToCode(start)}${line.slice(5)}`,
    );
    clock.advance(5000);
  };

  return {
    clock,
    manager,
    follow,
    heroes,
    hero,
    relations,
    calls,
    answers,
    row,
    feed,
    character,
    grid,
    moves,
    destOf,
    masterWalks,
    settle,
    setPrefs(next: Partial<HeroesFollow>): void {
      prefs = { ...prefs, follow: { ...prefs.follow, ...next } };
    },
    setMaster(master: HeroesPreferences["master"]): void {
      prefs = { ...prefs, master };
    },
  };
}

const text = (f: { status(id: SessionId): { text: string } }, id: SessionId) =>
  f.status(id).text;

describe("WorldFollow (sprint 20, T8)", () => {
  it("follow: syncs world-follow once per identity", async () => {
    const t = await setup({ heroes: 3 });
    const sync = () => t.calls.filter((c) => c.action === "world-follow");
    expect(sync().map((c) => [c.id, c.args])).toEqual([
      ["h1", ["1"]],
      ["h2", ["1"]],
      ["h3", ["1"]],
    ]);
    // Cambios del gestor y del estado no repiten la preferencia.
    t.feed("h2", { type: "world", map: "10000" });
    t.follow.invalidate();
    await flush();
    expect(sync()).toHaveLength(3);
    expect(text(t.follow, "h2")).toBe("Mismo mapa");

    // Otra firma de configuración: `legacy` para todos.
    t.setPrefs({ graphics: "legacy" });
    t.follow.invalidate();
    await flush();
    expect(
      sync()
        .slice(3)
        .map((c) => [c.id, c.args]),
    ).toEqual([
      ["h1", ["legacy"]],
      ["h2", ["legacy"]],
      ["h3", ["legacy"]],
    ]);

    // Reconexión de h2 (otro `epoch`): una vez más, solo para h2.
    t.manager.disconnect("h2");
    await flush();
    await t.manager.connect("h2", { background: true });
    t.character("h2", 40);
    await flush();
    expect(
      sync()
        .slice(6)
        .map((c) => [c.id, c.args]),
    ).toEqual([["h2", ["legacy"]]]);

    // Sin `confirmed`, el héroe queda suspendido por la preferencia.
    t.answers.set("h3", "refused");
    t.setPrefs({ graphics: "complete" });
    t.follow.invalidate();
    await flush();
    expect(text(t.follow, "h3")).toBe(
      "Suspendido: preferencia del servidor sin confirmar",
    );
  });

  it("follow: leader by majority of read master", async () => {
    const t = await setup();
    t.relations.set("h1", "40");
    t.relations.set("h2", "40");
    t.relations.set("h3", "38");
    t.relations.set("h4", "40");
    expect(t.follow.leader()).toEqual({
      id: "h2",
      characterId: "40",
      name: "Pj40",
      origin: "confirmed",
    });
    // Nadie confirma: el maestro previsto si está conectado.
    for (const id of ["h1", "h2", "h3", "h4"]) t.relations.set(id, "");
    t.setMaster({ profile: t.row("h3").profileKey, character: "41" });
    expect(t.follow.leader()).toMatchObject({ id: "h3", origin: "planned" });
    // Previsto desconectado o sin previsto: la principal.
    t.setMaster({ profile: t.row("h3").profileKey, character: "99" });
    expect(t.follow.leader()).toMatchObject({ id: "h1", origin: "primary" });
    expect(text(t.follow, "h2")).toBe("Sin maestro efectivo");
  });

  it("follow: staggers followers by 45ms", async () => {
    const t = await setup();
    t.masterWalks(100);
    expect(t.moves("h2")).toHaveLength(1);
    expect(t.moves("h3")).toHaveLength(0);
    expect(text(t.follow, "h2")).toBe("Sigue al maestro");
    t.clock.advance(44);
    expect(t.moves("h3")).toHaveLength(0);
    t.clock.advance(1);
    expect(t.moves("h3")).toHaveLength(1);
    expect(t.moves("h4")).toHaveLength(0);
    t.clock.advance(45);
    expect(t.moves("h4")).toHaveLength(1);
    // El maestro no se manda a sí mismo.
    expect(t.moves("h1")).toHaveLength(0);
    expect(t.follow.snapshot().lastRoute).toMatchObject({
      map: 10000,
      cell: 100,
      exit: false,
      only: null,
    });
  });

  it("follow: reserves target of previous follower", async () => {
    const t = await setup();
    t.masterWalks(100);
    t.clock.advance(200);
    const got = ["h2", "h3", "h4"].map((id) =>
      t.destOf(id, t.moves(id)[0] ?? ""),
    );
    // Mismo cálculo que T7, reservando la celda de cada seguidor anterior.
    const g = t.grid("h2");
    const reserved = new Set<number>();
    const expected = ["h2", "h3", "h4"].map((id) => {
      const cell = formationTarget({
        map: g,
        anchor: 100,
        formation: "compact",
        lastStepDir: null,
        start: 28,
        reserved,
        occupied: new Set(),
        exit: false,
        canMoveAllDirections: selectCanMoveAllDirections(
          t.hero(id).world.session.getState(),
        ),
      });
      if (cell !== null) reserved.add(cell);
      return cell;
    });
    expect(new Set(got).size).toBe(3);
    expect(got).toEqual(expected);
  });

  it("follow: exit route sends all to same cell", async () => {
    const t = await setup();
    expect(t.grid("h1").cells[202]?.isTrigger).toBe(true);
    t.masterWalks(202);
    t.clock.advance(200);
    expect(t.follow.snapshot().lastRoute).toMatchObject({
      cell: 202,
      exit: true,
    });
    for (const id of ["h2", "h3", "h4"]) {
      expect(t.moves(id)).toHaveLength(1);
      expect(t.destOf(id, t.moves(id)[0] ?? "")).toBe(202);
    }
  });

  it("follow: GA;0 suspends without retry", async () => {
    const t = await setup({ heroes: 2 });
    t.masterWalks(100);
    expect(t.moves("h2")).toHaveLength(1);
    t.hero("h2").world.emit("GA;0");
    expect(text(t.follow, "h2")).toBe("Suspendido: desplazamiento rechazado");
    expect(t.follow.status("h2").reason).toBe("rejected");
    // Una ruta nueva del maestro no lo reintenta.
    t.clock.advance(1000);
    t.masterWalks(28, 8, 100);
    t.clock.advance(5000);
    expect(t.moves("h2")).toHaveLength(1);
    // «Reanudar» limpia la suspensión y no reenvía nada por sí mismo.
    t.follow.resume("h2");
    t.clock.advance(5000);
    expect(t.follow.status("h2").kind).toBe("sameMap");
    expect(t.moves("h2")).toHaveLength(1);
  });

  it("follow: 20s without settle suspends uncertain", async () => {
    const t = await setup({ heroes: 2 });
    t.masterWalks(100);
    expect(t.moves("h2")).toHaveLength(1);
    t.clock.advance(19_999);
    expect(text(t.follow, "h2")).toBe("Sigue al maestro");
    t.clock.advance(1);
    expect(text(t.follow, "h2")).toBe("Suspendido: resultado incierto");
    expect(t.moves("h2")).toHaveLength(1);

    // Con respuesta, en cambio, queda asentado sin suspensión.
    const u = await setup({ heroes: 2 });
    u.masterWalks(100);
    u.settle("h2");
    expect(u.hero("h2").world.sent()).toContain("GKK9");
    u.clock.advance(30_000);
    expect(text(u.follow, "h2")).toBe("Mismo mapa");
  });

  it("follow: resumes after exchange closes when resume", async () => {
    const t = await setup({ heroes: 3, follow: { resume: true } });
    const exchange = {
      type: 1,
      phase: "open",
      local: { items: new Map(), kamas: 0 },
      distant: { items: new Map(), kamas: 0 },
      ready: { local: false, distant: false },
      lastError: null,
    } as unknown as SessionState["exchange"];
    t.hero("h2").patch({ exchange });
    expect(text(t.follow, "h2")).toBe("Suspendido: intercambio abierto");
    t.masterWalks(100);
    t.clock.advance(200);
    expect(t.moves("h2")).toHaveLength(0);
    expect(t.moves("h3")).toHaveLength(1);
    // Se cierra el intercambio: sigue la última ruta del maestro, sin reservar la de h3.
    t.hero("h2").patch({});
    expect(t.moves("h2")).toHaveLength(1);
    expect(text(t.follow, "h2")).toBe("Sigue al maestro");
  });

  it("follow: stays suspended when resume off", async () => {
    const t = await setup({ heroes: 2, follow: { resume: false } });
    t.hero("h2").patch({
      dialog: {
        npcActorId: -1,
        npcTemplateId: null,
        questionId: null,
        args: [],
        answers: [],
        pending: true,
      },
    });
    expect(text(t.follow, "h2")).toBe("Suspendido: diálogo con PNJ");
    t.masterWalks(100);
    t.clock.advance(200);
    t.hero("h2").patch({});
    t.clock.advance(1000);
    expect(t.moves("h2")).toHaveLength(0);
    expect(text(t.follow, "h2")).toBe("Suspendido: reanudación manual");
    t.follow.resume("h2");
    t.clock.advance(1000);
    expect(t.moves("h2")).toHaveLength(0);
    expect(text(t.follow, "h2")).toBe("Mismo mapa");
  });

  it("follow: settling on another cell suspends interrupted", async () => {
    const t = await setup({ heroes: 2 });
    t.masterWalks(100);
    const line = t.moves("h2")[0] ?? "";
    const g = t.grid("h2");
    const cells =
      expandPath(
        decodePath(`a${cellToCode(28)}${line.slice(5)}`),
        g.width,
        g.cellCount,
      ) ?? [];
    const full = cells[0] === 28 ? cells : [28, ...cells];
    const short = full.slice(0, -1);
    expect(short.length).toBeGreaterThan(1);
    // El servidor difunde un camino más corto: llega a otra celda del mismo mapa.
    t.hero("h2").world.emit(
      `GA9;1;40;a${cellToCode(28)}${encodePath(short, g.width)}`,
    );
    t.clock.advance(5000);
    expect(text(t.follow, "h2")).toBe("Suspendido: trayecto interrumpido");
    t.masterWalks(28, 8, 100);
    t.clock.advance(5000);
    expect(t.moves("h2")).toHaveLength(1);
  });

  it("follow: legacy graphics never walk on the same map", async () => {
    const t = await setup({ heroes: 3, follow: { graphics: "legacy" } });
    t.masterWalks(100);
    t.clock.advance(500);
    expect(t.moves("h2")).toHaveLength(0);
    expect(t.moves("h3")).toHaveLength(0);
  });

  it("follow: gather moves only the given heroes even when disabled", async () => {
    const t = await setup({ heroes: 3, follow: { enabled: false } });
    t.follow.gather(["h3"]);
    t.clock.advance(500);
    expect(t.moves("h2")).toHaveLength(0);
    expect(t.moves("h3")).toHaveLength(1);
    expect(t.follow.snapshot().lastRoute).toMatchObject({
      cell: 28,
      only: ["h3"],
    });
  });

  it("follow: other map is desynchronized", async () => {
    const t = await setup({ heroes: 3, maps: { h3: 4 } });
    expect(text(t.follow, "h3")).toBe("Desincronizado: otro mapa");
    expect(t.follow.snapshot().rows.get("h3")?.kind).toBe("otherMap");
    t.masterWalks(100);
    t.clock.advance(200);
    expect(t.moves("h2")).toHaveLength(1);
    expect(t.moves("h3")).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------------------------
// Gráficos del seguimiento en el modelo del mundo
// ---------------------------------------------------------------------------------------------

const look = {
  gfxId: 80,
  scaleX: 100,
  scaleY: 100,
  colors: [null, null, null],
  accessories: [null, null, null, null, null],
  mount: null,
  noFlip: false,
} as const;

function actor(
  id: number,
  over: Partial<WorldActorModel> = {},
): WorldActorModel {
  return {
    id,
    cell: 400,
    dir: 1,
    look,
    followers: [],
    anim: null,
    movement: null,
    label: null,
    addedSeq: id,
    ...over,
  };
}

function model(
  actors: WorldActorModel[],
  graphics: FollowGraphics | null,
): WorldModel {
  return {
    sessionId: "h1",
    map: null,
    actors: new Map(actors.map((a) => [a.id, a])),
    fight: null,
    heroTeam:
      graphics === null
        ? null
        : { graphics, characterIds: new Set([38, 40, 41]), ownId: 38 },
  };
}

const walk = (cells: number[]) => ({
  gaId: 1,
  cells,
  startedAt: 10,
  mode: "walk" as const,
  mounted: false,
  timeline: { steps: [], totalMs: 0 },
});

describe("follow graphics in diffWorld", () => {
  it("diffWorld: performance places other heroes instantly", () => {
    const before = [actor(38), actor(40), actor(77)];
    const after = [
      actor(38, { cell: 414, movement: walk([400, 414]) }),
      actor(40, { cell: 414, movement: walk([400, 414]) }),
      actor(77, { cell: 414, movement: walk([400, 414]) }),
    ];
    const diffs = diffWorld(
      model(before, "performance"),
      model(after, "performance"),
    );
    const moved = diffs.filter((d) => d.kind === "actor.moved");
    expect(moved).toEqual([
      // El propio personaje camina; el otro héroe se coloca; un extraño camina.
      { kind: "actor.moved", id: 38, movement: after[0]?.movement },
      { kind: "actor.moved", id: 40, movement: null },
      { kind: "actor.moved", id: 77, movement: after[2]?.movement },
    ]);
    // Sin gráficos de equipo, todo igual que antes.
    expect(
      diffWorld(model(before, null), model(after, null)).filter(
        (d) => d.kind === "actor.moved",
      ),
    ).toEqual([
      { kind: "actor.moved", id: 38, movement: after[0]?.movement },
      { kind: "actor.moved", id: 40, movement: after[1]?.movement },
      { kind: "actor.moved", id: 77, movement: after[2]?.movement },
    ]);
  });

  it("diffWorld: light makes team heroes run", () => {
    const before = [actor(40), actor(77)];
    const after = [
      actor(40, { cell: 414, movement: walk([400, 414]) }),
      actor(77, { cell: 414, movement: walk([400, 414]) }),
    ];
    const moved = diffWorld(
      model(before, "light"),
      model(after, "light"),
    ).filter((d) => d.kind === "actor.moved");
    expect(moved[0]).toMatchObject({ id: 40, movement: { mode: "run" } });
    expect(moved[1]).toMatchObject({ id: 77, movement: { mode: "walk" } });
    // Mismo movimiento, mismo objeto convertido (estable entre llamadas).
    const again = diffWorld(model(before, "light"), model(after, "light"));
    expect(again.find((d) => d.kind === "actor.moved")).toEqual(moved[0]);
    expect(
      (again.find((d) => d.kind === "actor.moved") as { movement: unknown })
        .movement,
    ).toBe((moved[0] as { movement: unknown }).movement);
  });

  it("selectWorldModel: copies heroTeam graphics and ids", () => {
    const characterIds = new Set([38, 40]);
    const state = { ...worldState(), sessionId: "h7" } as SessionState;
    const a = selectWorldModel(state, undefined, {
      heroTeam: { graphics: "performance", characterIds },
    });
    expect(a.heroTeam).toEqual({
      graphics: "performance",
      characterIds,
      ownId: state.character?.id ?? null,
    });
    // Mismas entradas: mismo modelo; otros gráficos: modelo nuevo.
    expect(
      selectWorldModel(state, undefined, {
        heroTeam: { graphics: "performance", characterIds },
      }),
    ).toBe(a);
    const b = selectWorldModel(state, undefined, {
      heroTeam: { graphics: "light", characterIds },
    });
    expect(b).not.toBe(a);
    expect(b.heroTeam?.graphics).toBe("light");
    expect(selectWorldModel(state).heroTeam).toBeUndefined();
  });
});
