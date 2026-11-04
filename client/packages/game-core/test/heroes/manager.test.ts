import { describe, expect, it } from "vitest";

import { createFakeClock } from "../../src/clock";
import { createHeroesManager } from "../../src/heroes/manager";
import type {
  HeroEvent,
  HeroesManager,
  HeroesSnapshot,
  HeroNotice,
  OpenerArgs,
} from "../../src/heroes/types";
import type { SessionId } from "../../src/transport";

type Ev = HeroEvent extends infer E
  ? E extends HeroEvent
    ? Omit<E, "sequence">
    : never
  : never;

interface PendingOpen {
  readonly args: OpenerArgs;
  resolve(): void;
  reject(message: string): void;
}

async function flush(): Promise<void> {
  for (let i = 0; i < 8; i++) await Promise.resolve();
}

function setup(limit?: number) {
  const clock = createFakeClock(5000);
  const opens: PendingOpen[] = [];
  const closes: SessionId[] = [];
  const closeEpochs: number[] = [];
  const manager = createHeroesManager({
    ...(limit === undefined ? {} : { limit }),
    clock,
    opener: (args) =>
      new Promise<void>((resolve, reject) => {
        opens.push({
          args,
          resolve: () => resolve(),
          reject: (message) => reject(new Error(message)),
        });
      }),
    closer: async (id, epoch) => {
      closes.push(id);
      closeEpochs.push(epoch);
    },
  });
  const changes: HeroesSnapshot[] = [];
  const notices: HeroNotice[] = [];
  const prestiges: Array<{
    sessionId: SessionId;
    characterId: string;
    prestige: number;
  }> = [];
  manager.on("change", (s) => changes.push(s));
  manager.on("notice", (n) => notices.push(n));
  manager.on("prestige", (p) => prestiges.push(p));
  return {
    clock,
    manager,
    opens,
    closes,
    closeEpochs,
    changes,
    notices,
    prestiges,
  };
}

function row(m: HeroesManager, id: SessionId) {
  const found = m.snapshot().sessions.find((r) => r.id === id);
  if (!found) throw new Error(`no row ${id}`);
  return found;
}

/** Entrega un evento con la `sequence` siguiente y el `epoch` vigente de la fila. */
function feed(m: HeroesManager, id: SessionId, event: Ev): boolean {
  const r = row(m, id);
  return m.receive(id, r.epoch, {
    ...event,
    sequence: r.sequence + 1,
  } as HeroEvent);
}

function character(name: string, id = "100"): Ev {
  return {
    type: "character",
    characterId: id,
    name,
    classId: 3,
    level: 50,
    portraitId: null,
    map: "7411",
  };
}

/** Principal `h1` en el mundo, modo activado y secundarias conectadas con personaje. */
async function team(
  s: ReturnType<typeof setup>,
  secondaries: number,
): Promise<SessionId[]> {
  const { manager, opens } = s;
  manager.attachPrimary();
  feed(manager, "h1", { type: "world", map: "1" });
  manager.enable();
  const ids: SessionId[] = [];
  for (let i = 0; i < secondaries; i++) {
    const id = manager.add(`Cuenta ${i + 2}`);
    const done = manager.connect(id, { background: true });
    await flush();
    opens[opens.length - 1]?.resolve();
    await done;
    feed(manager, id, character(`Heroe${i + 2}`, String(200 + i)));
    ids.push(id);
  }
  return ids;
}

const world = (map: string): Ev => ({ type: "world", map });

describe("HeroesManager: tabla de reglas", () => {
  it("attachPrimary: makes h1 active and connecting", () => {
    const { manager } = setup();
    expect(manager.attachPrimary("Mi cuenta")).toBe("h1");
    const snap = manager.snapshot();
    expect(snap.activeId).toBe("h1");
    expect(snap.enabled).toBe(false);
    expect(snap.autoSwitch).toBe(true);
    expect(snap.locked).toBe(false);
    expect(snap.limit).toBe(3);
    expect(snap.sessions).toHaveLength(1);
    expect(snap.sessions[0]).toMatchObject({
      id: "h1",
      profileKey: "primary-1",
      label: "Mi cuenta",
      primary: true,
      epoch: 1,
      sequence: 0,
      status: "connecting",
      attached: true,
      character: null,
      fight: false,
      turn: null,
      lastError: null,
      state: "waiting",
    });
    expect(() => manager.attachPrimary()).toThrow();
  });

  it("attachPrimary: throws when closed", () => {
    const { manager } = setup();
    manager.close();
    expect(() => manager.attachPrimary()).toThrow();
  });

  it("enable: sets enabled and throws when closed", () => {
    const { manager } = setup();
    manager.enable();
    expect(manager.enabled).toBe(true);
    expect(manager.snapshot().enabled).toBe(true);
    manager.close();
    expect(() => manager.enable()).toThrow();
  });

  it("add: requires enabled and limit", () => {
    const { manager } = setup(3);
    manager.attachPrimary();
    expect(() => manager.add("x")).toThrow();
    manager.enable();
    expect(manager.add("a")).toBe("h2");
    expect(manager.add("b")).toBe("h3");
    expect(() => manager.add("c")).toThrow();
    expect(row(manager, "h3").profileKey).toBe("secondary-3");
    const closed = setup();
    closed.manager.enable();
    closed.manager.close();
    expect(() => closed.manager.add("z")).toThrow();
  });

  it("add: takes the first free slot and trims the label", () => {
    const { manager } = setup();
    manager.enable();
    expect(manager.add("a")).toBe("h1");
    expect(manager.add("b")).toBe("h2");
    manager.remove("h2");
    expect(manager.add("x".repeat(200))).toBe("h2");
    expect(row(manager, "h2").label).toHaveLength(80);
  });

  it("add: never connects", async () => {
    const { manager, opens, closes } = setup();
    manager.enable();
    const id = manager.add("Secundaria");
    await flush();
    expect(opens).toHaveLength(0);
    expect(closes).toHaveLength(0);
    expect(row(manager, id)).toMatchObject({
      status: "disconnected",
      epoch: 0,
      attached: false,
      primary: false,
    });
  });

  it("limit: defaults to 3 (Pippop), admits up to 8 and rejects out of range", () => {
    expect(setup().manager.limit).toBe(3);
    expect(setup(8).manager.limit).toBe(8);
    expect(() => setup(9)).toThrow();
    expect(() => setup(0)).toThrow();
  });

  it("connect: increments epoch and selects unless background", async () => {
    const s = setup();
    const { manager, opens } = s;
    manager.attachPrimary();
    manager.enable();
    const h2 = manager.add("b");
    const h3 = manager.add("c");
    const p2 = manager.connect(h2, {
      resume: true,
      expectedCharacter: "12345",
    });
    expect(row(manager, h2)).toMatchObject({
      status: "connecting",
      epoch: 1,
      sequence: 0,
      attached: false,
    });
    await flush();
    expect(opens[0]?.args).toEqual({
      id: "h2",
      epoch: 1,
      profileKey: "secondary-2",
      resume: true,
      expectedCharacter: "12345",
    });
    expect(manager.snapshot().activeId).toBe("h1");
    opens[0]?.resolve();
    await p2;
    expect(row(manager, h2).attached).toBe(true);
    expect(manager.snapshot().activeId).toBe("h2");
    expect(manager.snapshot().lastConsultedId).toBe("h1");

    const p3 = manager.connect(h3, { background: true });
    await flush();
    expect(opens[1]?.args).toMatchObject({
      resume: false,
      expectedCharacter: null,
    });
    opens[1]?.resolve();
    await p3;
    expect(row(manager, h3).attached).toBe(true);
    expect(manager.snapshot().activeId).toBe("h2");
  });

  it("connect: expectedCharacter only accepted when it matches the id regex", async () => {
    const { manager, opens } = setup();
    manager.enable();
    const a = manager.add("x");
    const b = manager.add("x");
    const c = manager.add("x");
    void manager.connect(a, { expectedCharacter: "12ab" });
    void manager.connect(b, { expectedCharacter: "12345678901" });
    void manager.connect(c, { expectedCharacter: "0" });
    await flush();
    expect(opens.map((o) => o.args.expectedCharacter)).toEqual([
      null,
      null,
      "0",
    ]);
  });

  it("connect: throws when disabled (non primary) or not disconnected", async () => {
    const { manager, opens } = setup();
    manager.attachPrimary();
    manager.enable();
    const id = manager.add("b");
    manager.disable();
    expect(() => manager.connect(id)).toThrow();
    manager.enable();
    void manager.connect(id);
    await flush();
    expect(() => manager.connect(id)).toThrow();
    expect(() => manager.connect("h5")).toThrow();
    expect(opens).toHaveLength(1);
  });

  it("connect: primary reconnects with heroes mode off and closes the old link", async () => {
    const { manager, opens, closes } = setup();
    manager.attachPrimary();
    feed(manager, "h1", { type: "disconnect" });
    expect(manager.enabled).toBe(false);
    const p = manager.connect("h1");
    expect(row(manager, "h1")).toMatchObject({ epoch: 2, attached: false });
    await flush();
    expect(closes).toEqual(["h1"]);
    expect(opens).toHaveLength(1);
    opens[0]?.resolve();
    await p;
    expect(manager.snapshot().activeId).toBe("h1");
    expect(row(manager, "h1").attached).toBe(true);
  });

  it("connect: failure marks disconnected and emits connection-error without retry", async () => {
    const s = setup();
    const { manager, opens, notices } = s;
    manager.enable();
    const id = manager.add("Cuenta B");
    const p = manager.connect(id);
    await flush();
    opens[0]?.reject("AlEf");
    await p;
    expect(row(manager, id)).toMatchObject({
      status: "disconnected",
      attached: false,
      epoch: 2,
      lastError: "AlEf",
      state: "disconnected",
    });
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({
      kind: "connection-error",
      sessionId: id,
      name: "Cuenta B",
      text: "Error de conexión",
      detail: "AlEf",
      at: 5000,
    });
    await flush();
    expect(opens).toHaveLength(1);
    expect(manager.snapshot().notices).toEqual(notices);
    // Un nuevo intento anula lastError.
    void manager.connect(id);
    expect(row(manager, id).lastError).toBeNull();
  });

  it("connect: stale epoch result is closed", async () => {
    const { manager, opens, closes, closeEpochs } = setup();
    manager.enable();
    const id = manager.add("b");
    const p = manager.connect(id);
    await flush();
    manager.disconnect(id);
    closes.length = 0;
    closeEpochs.length = 0;
    opens[0]?.resolve();
    await p;
    expect(closes).toEqual([id]);
    // El cierre lleva el epoch de la conexión caducada, no el de la fila.
    expect(closeEpochs).toEqual([1]);
    expect(row(manager, id)).toMatchObject({
      attached: false,
      status: "disconnected",
    });
    expect(manager.snapshot().activeId).toBeNull();
  });

  it("connect: stale epoch failure emits nothing", async () => {
    const { manager, opens, notices } = setup();
    manager.enable();
    const id = manager.add("b");
    const p = manager.connect(id);
    await flush();
    manager.disconnect(id);
    opens[0]?.reject("AlEb");
    await p;
    expect(notices).toHaveLength(0);
    expect(row(manager, id).lastError).toBeNull();
  });

  it("connect: result after close is closed and ignored", async () => {
    const { manager, opens, closes } = setup();
    manager.enable();
    const id = manager.add("b");
    const p = manager.connect(id);
    await flush();
    manager.close();
    closes.length = 0;
    opens[0]?.resolve();
    await p;
    expect(closes).toEqual([id]);
    expect(manager.snapshot().sessions).toHaveLength(0);
  });

  it("connect: removed row result is closed", async () => {
    const { manager, opens, closes } = setup();
    manager.enable();
    const id = manager.add("b");
    const p = manager.connect(id);
    await flush();
    manager.remove(id);
    closes.length = 0;
    opens[0]?.resolve();
    await p;
    expect(closes).toEqual([id]);
  });

  it("connect: a session that already dropped is attached but not selected", async () => {
    const { manager, opens } = setup();
    manager.attachPrimary();
    manager.enable();
    const id = manager.add("b");
    const p = manager.connect(id);
    await flush();
    // El evento disconnect llega antes de que el opener resuelva.
    feed(manager, id, { type: "disconnect" });
    opens[0]?.resolve();
    await p;
    expect(row(manager, id)).toMatchObject({
      attached: true,
      status: "disconnected",
      lastError: null,
    });
    expect(manager.snapshot().activeId).toBe("h1");
  });

  it("receive: drops wrong epoch", () => {
    const { manager } = setup();
    manager.attachPrimary();
    expect(
      manager.receive("h1", 0, { type: "world", sequence: 1, map: "1" }),
    ).toBe(false);
    expect(
      manager.receive("h1", 2, { type: "world", sequence: 1, map: "1" }),
    ).toBe(false);
    expect(row(manager, "h1")).toMatchObject({
      sequence: 0,
      status: "connecting",
    });
    expect(
      manager.receive("h1", 1, { type: "world", sequence: 1, map: "1" }),
    ).toBe(true);
  });

  it("receive: drops unknown row and closed manager", () => {
    const { manager } = setup();
    manager.attachPrimary();
    expect(
      manager.receive("h4", 0, { type: "world", sequence: 1, map: "1" }),
    ).toBe(false);
    manager.close();
    expect(
      manager.receive("h1", 1, { type: "world", sequence: 1, map: "1" }),
    ).toBe(false);
  });

  it("receive: drops non-increasing sequence", () => {
    const { manager } = setup();
    manager.attachPrimary();
    const w = (sequence: number, map: string): HeroEvent => ({
      type: "world",
      sequence,
      map,
    });
    expect(manager.receive("h1", 1, w(5, "1"))).toBe(true);
    expect(manager.receive("h1", 1, w(5, "2"))).toBe(false);
    expect(manager.receive("h1", 1, w(4, "2"))).toBe(false);
    expect(manager.receive("h1", 1, w(1.5, "2"))).toBe(false);
    expect(manager.receive("h1", 1, w(Number.NaN, "2"))).toBe(false);
    expect(manager.receive("h1", 1, w(Number.MAX_SAFE_INTEGER + 2, "2"))).toBe(
      false,
    );
    expect(manager.receive("h1", 1, w(6, "3"))).toBe(true);
    expect(row(manager, "h1").sequence).toBe(6);
  });

  it("receive: drops unknown types and malformed events", () => {
    const { manager } = setup();
    manager.attachPrimary();
    expect(
      manager.receive("h1", 1, {
        type: "bogus",
        sequence: 1,
      } as unknown as HeroEvent),
    ).toBe(false);
    expect(manager.receive("h1", 1, null as unknown as HeroEvent)).toBe(false);
    expect(row(manager, "h1").sequence).toBe(0);
  });

  it("receive: disconnected row only revives with character", async () => {
    const { manager, opens } = setup();
    manager.attachPrimary();
    feed(manager, "h1", character("Uno"));
    feed(manager, "h1", { type: "disconnect" });
    expect(row(manager, "h1")).toMatchObject({
      status: "disconnected",
      character: null,
      attached: true,
    });
    expect(feed(manager, "h1", world("9"))).toBe(false);
    expect(feed(manager, "h1", { type: "fight-start" })).toBe(false);
    expect(feed(manager, "h1", character("Uno"))).toBe(true);
    expect(row(manager, "h1").status).toBe("connected");

    // Fila no enlazada: ni el evento character la revive.
    manager.enable();
    const id = manager.add("b");
    expect(
      manager.receive(id, 0, {
        ...character("X"),
        sequence: 1,
      } as HeroEvent),
    ).toBe(false);
    const p = manager.connect(id);
    await flush();
    opens[0]?.reject("AlEf");
    await p;
    expect(feed(manager, id, character("X"))).toBe(false);
  });

  it("character: sanitizes fields and connects", () => {
    const { manager } = setup();
    manager.attachPrimary();
    expect(
      feed(manager, "h1", {
        type: "character",
        characterId: "9".repeat(60),
        name: "N".repeat(120),
        classId: 1.5,
        level: 200,
        prestige: 101,
        portraitId: null,
        map: "m".repeat(90),
      }),
    ).toBe(true);
    const r = row(manager, "h1");
    expect(r.status).toBe("connected");
    expect(r.character).toEqual({
      id: "9".repeat(40),
      name: "N".repeat(80),
      classId: null,
      level: 200,
      prestige: null,
      portraitId: null,
      map: "m".repeat(60),
    });
    feed(manager, "h1", {
      ...(character("B") as Ev & { type: "character" }),
      prestige: 40,
    });
    expect(row(manager, "h1").character?.prestige).toBe(40);
  });

  it("prestige: updates only for the matching character and valid range", () => {
    const s = setup();
    const { manager, prestiges } = s;
    manager.attachPrimary();
    const pr = (characterId: string, prestige: number): Ev => ({
      type: "prestige",
      characterId,
      prestige,
    });
    expect(feed(manager, "h1", pr("100", 5))).toBe(false);
    feed(manager, "h1", character("Uno"));
    expect(feed(manager, "h1", pr("999", 5))).toBe(false);
    expect(feed(manager, "h1", pr("100", 101))).toBe(false);
    expect(feed(manager, "h1", pr("100", 2.5))).toBe(false);
    expect(prestiges).toHaveLength(0);
    expect(feed(manager, "h1", pr("100", 7))).toBe(true);
    expect(row(manager, "h1").character?.prestige).toBe(7);
    expect(prestiges).toEqual([
      { sessionId: "h1", characterId: "100", prestige: 7 },
    ]);
    // Sin cambio: acepta, pero no emite.
    expect(feed(manager, "h1", pr("100", 7))).toBe(true);
    expect(prestiges).toHaveLength(1);
  });

  it("world: connects and updates the map of the character", () => {
    const { manager } = setup();
    manager.attachPrimary();
    feed(manager, "h1", world("55"));
    expect(row(manager, "h1")).toMatchObject({
      status: "connected",
      character: null,
    });
    feed(manager, "h1", character("Uno"));
    feed(manager, "h1", world("77"));
    expect(row(manager, "h1").character?.map).toBe("77");
  });

  it("fight-start: sets fight and notifies", () => {
    const { manager, notices } = setup();
    manager.attachPrimary();
    feed(manager, "h1", character("Uno"));
    feed(manager, "h1", { type: "fight-start" });
    expect(row(manager, "h1")).toMatchObject({ fight: true, state: "fight" });
    expect(notices.at(-1)).toMatchObject({
      kind: "fight-start",
      sessionId: "h1",
      name: "Uno",
      text: "Combate empezado",
    });
  });

  it("fight-end: clears fight and turn and notifies", async () => {
    const s = setup();
    const { manager, notices } = s;
    const [h2] = (await team(s, 1)) as [SessionId];
    feed(manager, h2, {
      type: "turn-start",
      actorId: "a",
      controllable: true,
    });
    feed(manager, h2, { type: "fight-end" });
    expect(row(manager, h2)).toMatchObject({ fight: false, turn: null });
    expect(manager.snapshot().queue).toEqual([]);
    expect(notices.at(-1)).toMatchObject({
      kind: "fight-end",
      text: "Combate terminado",
    });
  });

  it("turn-start: controllable enqueues and notifies", async () => {
    const s = setup();
    const { manager, notices } = s;
    const [h2, h3] = (await team(s, 2)) as [SessionId, SessionId];
    manager.setAutoSwitch(false);
    feed(manager, h3, { type: "turn-start", actorId: "z", controllable: true });
    feed(manager, h2, { type: "turn-start", actorId: "a", controllable: true });
    expect(row(manager, h2)).toMatchObject({
      fight: true,
      turn: { actorId: "a", sequence: 2 },
      state: "turnWaiting",
    });
    expect(manager.snapshot().queue).toEqual([h3, h2]);
    expect(notices.at(-1)).toMatchObject({
      kind: "turn-active",
      sessionId: h2,
      name: "Heroe2",
      text: "Te toca: Heroe2",
    });
    // Otro turno de la misma sesión reemplaza el anterior sin duplicar en la cola.
    feed(manager, h2, { type: "turn-start", actorId: "b", controllable: true });
    expect(manager.snapshot().queue).toEqual([h3, h2]);
    expect(row(manager, h2).turn?.actorId).toBe("b");
  });

  it("turn-start: uses the row label when there is no character", () => {
    const { manager, notices } = setup();
    manager.attachPrimary("Principal");
    feed(manager, "h1", {
      type: "turn-start",
      actorId: "a",
      controllable: true,
    });
    expect(notices.at(-1)?.text).toBe("Te toca: Principal");
  });

  it("turn-start: not controllable only sets fight", async () => {
    const s = setup();
    const { manager, notices } = s;
    const [h2] = (await team(s, 1)) as [SessionId];
    const before = notices.length;
    feed(manager, h2, {
      type: "turn-start",
      actorId: "a",
      controllable: false,
    });
    feed(manager, h2, {
      type: "turn-start",
      actorId: "x".repeat(41),
      controllable: true,
    });
    expect(row(manager, h2)).toMatchObject({ fight: true, turn: null });
    expect(manager.snapshot().queue).toEqual([]);
    expect(notices).toHaveLength(before);
  });

  it("turn-start: clears the previous turn first", async () => {
    const s = setup();
    const { manager } = s;
    const [h2] = (await team(s, 1)) as [SessionId];
    manager.setAutoSwitch(false);
    feed(manager, h2, { type: "turn-start", actorId: "a", controllable: true });
    manager.select(h2);
    expect(manager.snapshot().servingId).toBe(h2);
    feed(manager, h2, {
      type: "turn-start",
      actorId: "b",
      controllable: false,
    });
    expect(row(manager, h2).turn).toBeNull();
    expect(manager.snapshot().servingId).toBeNull();
    expect(manager.snapshot().queue).toEqual([]);
  });

  it("turn-end: clears only matching actor", async () => {
    const s = setup();
    const { manager } = s;
    const [h2] = (await team(s, 1)) as [SessionId];
    manager.setAutoSwitch(false);
    feed(manager, h2, { type: "turn-start", actorId: "a", controllable: true });
    feed(manager, h2, { type: "turn-end", actorId: "other" });
    expect(row(manager, h2).turn?.actorId).toBe("a");
    expect(manager.snapshot().queue).toEqual([h2]);
    feed(manager, h2, { type: "turn-end", actorId: "a" });
    expect(row(manager, h2).turn).toBeNull();
    expect(manager.snapshot().queue).toEqual([]);
    expect(row(manager, h2).fight).toBe(true);
  });

  it("disconnect event: resets the row, forgets lastConsultedId and notifies", async () => {
    const s = setup();
    const { manager, notices } = s;
    const [h2] = (await team(s, 1)) as [SessionId];
    manager.select(h2);
    manager.select("h1");
    expect(manager.snapshot().lastConsultedId).toBe(h2);
    feed(manager, h2, { type: "disconnect" });
    expect(manager.snapshot().lastConsultedId).toBeNull();
    expect(row(manager, h2)).toMatchObject({
      status: "disconnected",
      character: null,
      fight: false,
      turn: null,
      attached: true,
    });
    expect(notices.at(-1)).toMatchObject({
      kind: "disconnected",
      name: "Heroe2",
      text: "Desconexión",
    });
  });

  it("dispatch: autoSwitch selects first live queued session", async () => {
    const s = setup(8);
    const { manager } = s;
    const [h2, h3, h4] = (await team(s, 3)) as [
      SessionId,
      SessionId,
      SessionId,
    ];
    // h2 cae con turno pendiente: se salta aunque estuviera primero en la cola.
    manager.setAutoSwitch(false);
    feed(manager, h2, { type: "turn-start", actorId: "a", controllable: true });
    feed(manager, h3, { type: "turn-start", actorId: "b", controllable: true });
    feed(manager, h4, { type: "turn-start", actorId: "c", controllable: true });
    feed(manager, h2, { type: "disconnect" });
    expect(manager.snapshot().queue).toEqual([h3, h4]);
    expect(manager.snapshot().activeId).toBe("h1");
    manager.setAutoSwitch(true);
    expect(manager.snapshot().activeId).toBe(h3);
    expect(manager.snapshot().servingId).toBe(h3);
    expect(row(manager, h3).state).toBe("turnActive");
    expect(row(manager, h4).state).toBe("turnWaiting");
  });

  it("dispatch: does nothing when heroes mode is disabled", () => {
    const { manager } = setup();
    manager.attachPrimary();
    feed(manager, "h1", {
      type: "turn-start",
      actorId: "a",
      controllable: true,
    });
    expect(manager.snapshot().servingId).toBeNull();
    expect(manager.snapshot().activeId).toBe("h1");
  });

  it("dispatch: locked or serving blocks switch", async () => {
    const s = setup();
    const { manager } = s;
    const [h2, h3] = (await team(s, 2)) as [SessionId, SessionId];
    manager.setLocked(true);
    feed(manager, h2, { type: "turn-start", actorId: "a", controllable: true });
    expect(manager.snapshot().activeId).toBe("h1");
    manager.setLocked(false);
    expect(manager.snapshot().activeId).toBe(h2);
    expect(manager.snapshot().servingId).toBe(h2);
    // Mientras h2 está sirviendo, otro turno no roba el foco.
    feed(manager, h3, { type: "turn-start", actorId: "b", controllable: true });
    expect(manager.snapshot().activeId).toBe(h2);
    expect(manager.snapshot().queue).toEqual([h2, h3]);
    // Al acabar el turno servido, pasa al siguiente.
    feed(manager, h2, { type: "turn-end", actorId: "a" });
    expect(manager.snapshot().servingId).toBe(h3);
    expect(manager.snapshot().activeId).toBe(h3);
  });

  it("fight-end: returns to primary when no live fight", async () => {
    const s = setup();
    const { manager } = s;
    const [h2] = (await team(s, 1)) as [SessionId];
    feed(manager, h2, { type: "fight-start" });
    feed(manager, h2, { type: "turn-start", actorId: "a", controllable: true });
    expect(manager.snapshot().activeId).toBe(h2);
    feed(manager, h2, { type: "fight-end" });
    expect(manager.snapshot().activeId).toBe("h1");
    expect(manager.snapshot().lastConsultedId).toBe(h2);
    // Solo vuelve una vez: seleccionar otra sesión después no lo repite.
    manager.select(h2);
    feed(manager, "h1", world("2"));
    expect(manager.snapshot().activeId).toBe(h2);
  });

  it("fight-end: waits while another session fights", async () => {
    const s = setup();
    const { manager } = s;
    const [h2, h3] = (await team(s, 2)) as [SessionId, SessionId];
    feed(manager, h2, { type: "turn-start", actorId: "a", controllable: true });
    feed(manager, h3, { type: "fight-start" });
    expect(manager.snapshot().activeId).toBe(h2);
    feed(manager, h2, { type: "fight-end" });
    expect(manager.snapshot().activeId).toBe(h2);
    feed(manager, h3, { type: "fight-end" });
    expect(manager.snapshot().activeId).toBe("h1");
  });

  it("fight-end: a disconnected fighting session does not block the return", async () => {
    const s = setup();
    const { manager } = s;
    const [h2, h3] = (await team(s, 2)) as [SessionId, SessionId];
    manager.setAutoSwitch(false);
    manager.select(h2);
    feed(manager, h3, { type: "fight-start" });
    feed(manager, h2, { type: "fight-start" });
    feed(manager, h2, { type: "fight-end" });
    expect(manager.snapshot().activeId).toBe(h2);
    feed(manager, h3, { type: "disconnect" });
    expect(manager.snapshot().activeId).toBe("h1");
  });

  it("fight-end: locked defers return", async () => {
    const s = setup();
    const { manager } = s;
    const [h2] = (await team(s, 1)) as [SessionId];
    manager.select(h2);
    manager.setLocked(true);
    feed(manager, h2, { type: "fight-start" });
    feed(manager, h2, { type: "fight-end" });
    expect(manager.snapshot().activeId).toBe(h2);
    manager.setLocked(false);
    expect(manager.snapshot().activeId).toBe("h1");
  });

  it("fight-end: no return when the primary is not connected", async () => {
    const s = setup();
    const { manager } = s;
    const [h2] = (await team(s, 1)) as [SessionId];
    feed(manager, "h1", { type: "disconnect" });
    manager.select(h2);
    feed(manager, h2, { type: "fight-start" });
    feed(manager, h2, { type: "fight-end" });
    expect(manager.snapshot().activeId).toBe(h2);
  });

  it("select: records lastConsultedId and servingId", async () => {
    const s = setup();
    const { manager } = s;
    const [h2, h3] = (await team(s, 2)) as [SessionId, SessionId];
    manager.setAutoSwitch(false);
    manager.select(h2);
    expect(manager.snapshot()).toMatchObject({
      activeId: h2,
      lastConsultedId: "h1",
      servingId: null,
    });
    manager.select(h2);
    expect(manager.snapshot().lastConsultedId).toBe("h1");
    feed(manager, h3, { type: "turn-start", actorId: "a", controllable: true });
    manager.select(h3);
    expect(manager.snapshot()).toMatchObject({
      activeId: h3,
      lastConsultedId: h2,
      servingId: h3,
    });
  });

  it("select: throws for unattached, disconnected or unknown sessions", async () => {
    const s = setup();
    const { manager } = s;
    const [h2] = (await team(s, 1)) as [SessionId];
    const h3 = manager.add("c");
    expect(() => manager.select(h3)).toThrow();
    expect(() => manager.select("h8")).toThrow();
    feed(manager, h2, { type: "disconnect" });
    expect(() => manager.select(h2)).toThrow();
    manager.close();
    expect(() => manager.select("h1")).toThrow();
  });

  it("setAutoSwitch and setLocked: store the flag and emit change", () => {
    const { manager, changes } = setup();
    manager.attachPrimary();
    const n = changes.length;
    manager.setAutoSwitch(false);
    manager.setLocked(true);
    expect(manager.snapshot()).toMatchObject({
      autoSwitch: false,
      locked: true,
    });
    expect(changes.length).toBe(n + 2);
  });

  it("disconnect: picks another live session when active drops", async () => {
    const s = setup();
    const { manager, closes } = s;
    const [h2, h3] = (await team(s, 2)) as [SessionId, SessionId];
    manager.setAutoSwitch(false);
    manager.select(h3);
    closes.length = 0;
    const epoch = row(manager, h3).epoch;
    manager.disconnect(h3);
    expect(row(manager, h3)).toMatchObject({
      epoch: epoch + 1,
      attached: false,
      status: "disconnected",
      character: null,
      fight: false,
    });
    expect(manager.snapshot().activeId).toBe("h1");
    expect(manager.snapshot().lastConsultedId).toBeNull();
    expect(closes).toEqual([h3]);
    // Sin ninguna viva, activeId queda a null.
    manager.select(h2);
    feed(manager, "h1", { type: "disconnect" });
    manager.disconnect(h2);
    expect(manager.snapshot().activeId).toBeNull();
    // El evento tardío de la conexión anterior se descarta.
    expect(
      manager.receive(h3, epoch, { type: "world", sequence: 99, map: "1" }),
    ).toBe(false);
  });

  it("disconnect: clears lastConsultedId and turn state of the dropped row", async () => {
    const s = setup();
    const { manager } = s;
    const [h2] = (await team(s, 1)) as [SessionId];
    manager.select(h2);
    manager.select("h1");
    feed(manager, h2, { type: "turn-start", actorId: "a", controllable: true });
    manager.disconnect(h2);
    expect(manager.snapshot().lastConsultedId).toBeNull();
    expect(manager.snapshot().queue).toEqual([]);
    expect(manager.snapshot().servingId).toBeNull();
  });

  it("disconnect: ignores a rejecting closer and skips it when never attached", async () => {
    const closes: SessionId[] = [];
    const manager = createHeroesManager({
      clock: createFakeClock(0),
      opener: async () => {},
      closer: (id, _epoch) => {
        closes.push(id);
        return Promise.reject(new Error("boom"));
      },
    });
    manager.enable();
    const a = manager.add("a");
    manager.disconnect(a);
    expect(closes).toEqual([]);
    const p = manager.connect(a);
    await flush();
    await p;
    manager.disconnect(a);
    await flush();
    expect(closes).toEqual([a]);
  });

  it("remove: refuses primary", () => {
    const { manager } = setup();
    manager.attachPrimary();
    manager.enable();
    const id = manager.add("b");
    expect(() => manager.remove("h1")).toThrow();
    expect(manager.snapshot().sessions).toHaveLength(2);
    manager.remove(id);
    expect(manager.snapshot().sessions.map((r) => r.id)).toEqual(["h1"]);
    expect(() => manager.remove(id)).toThrow();
  });

  it("remove: disconnects a live session before deleting it", async () => {
    const s = setup();
    const { manager, closes } = s;
    const [h2] = (await team(s, 1)) as [SessionId];
    manager.select(h2);
    closes.length = 0;
    manager.remove(h2);
    expect(closes).toEqual([h2]);
    expect(manager.snapshot().activeId).toBe("h1");
    expect(manager.snapshot().sessions.map((r) => r.id)).toEqual(["h1"]);
  });

  it("disable: disconnects secondaries keeps rows", async () => {
    const s = setup();
    const { manager, closes } = s;
    const [h2, h3] = (await team(s, 2)) as [SessionId, SessionId];
    manager.select(h2);
    manager.setLocked(true);
    closes.length = 0;
    manager.disable();
    const snap = manager.snapshot();
    expect(snap.enabled).toBe(false);
    expect(snap.locked).toBe(false);
    expect(snap.sessions.map((r) => r.id)).toEqual(["h1", h2, h3]);
    expect(row(manager, h2)).toMatchObject({
      status: "disconnected",
      attached: false,
    });
    expect(row(manager, h3)).toMatchObject({
      status: "disconnected",
      attached: false,
    });
    expect(row(manager, "h1")).toMatchObject({
      status: "connected",
      attached: true,
    });
    expect(snap.activeId).toBe("h1");
    expect([...closes].sort()).toEqual([h2, h3]);
  });

  it("close: disconnects everything, empties state and is idempotent", async () => {
    const s = setup();
    const { manager, closes } = s;
    await team(s, 1);
    closes.length = 0;
    manager.close();
    manager.close();
    const snap = manager.snapshot();
    expect(snap).toMatchObject({
      enabled: false,
      activeId: null,
      lastConsultedId: null,
      servingId: null,
      queue: [],
    });
    expect(snap.sessions).toEqual([]);
    expect([...closes].sort()).toEqual(["h1", "h2"]);
  });

  it("snapshot: state labels for each case", async () => {
    const s = setup(8);
    const { manager, opens } = s;
    const [h2, h3, h4, h5] = (await team(s, 4)) as [
      SessionId,
      SessionId,
      SessionId,
      SessionId,
    ];
    manager.setAutoSwitch(false);
    const extra = manager.add("sin conectar");
    const h7 = manager.add("conectando");
    void manager.connect(h7, { background: true });
    await flush();
    expect(opens).toHaveLength(5);
    const state = (id: SessionId) => row(manager, id).state;
    expect(state("h1")).toBe("world");
    expect(state(extra)).toBe("disconnected");
    expect(state(h7)).toBe("waiting");
    feed(manager, h2, { type: "fight-start" });
    expect(state(h2)).toBe("fight");
    feed(manager, h3, { type: "turn-start", actorId: "a", controllable: true });
    expect(state(h3)).toBe("turnWaiting");
    feed(manager, h4, { type: "turn-start", actorId: "b", controllable: true });
    manager.select(h4);
    expect(state(h4)).toBe("turnActive");
    expect(state(h3)).toBe("turnWaiting");
    feed(manager, h5, { type: "disconnect" });
    expect(state(h5)).toBe("disconnected");
  });

  it("snapshot: is stable until something changes and rows are in slot order", () => {
    const { manager } = setup();
    manager.attachPrimary();
    manager.enable();
    manager.add("b");
    const first = manager.snapshot();
    expect(manager.snapshot()).toBe(first);
    expect(first.sessions.map((r) => r.id)).toEqual(["h1", "h2"]);
    manager.setLocked(true);
    expect(manager.snapshot()).not.toBe(first);
  });

  it("notices: keeps the 5 latest and stamps the injected clock", () => {
    const { manager, clock, notices } = setup();
    manager.attachPrimary();
    for (let i = 0; i < 7; i++) {
      clock.advance(10);
      feed(manager, "h1", {
        type: i % 2 === 0 ? "fight-start" : "fight-end",
      });
    }
    const kept = manager.snapshot().notices;
    expect(kept).toHaveLength(5);
    expect(kept.map((n) => n.at)).toEqual([5030, 5040, 5050, 5060, 5070]);
    expect(kept).toEqual(notices.slice(-5));
  });

  it("events: change is emitted per mutation and the unsubscribe works", () => {
    const { manager, changes } = setup();
    manager.attachPrimary();
    const extra: HeroesSnapshot[] = [];
    const off = manager.on("change", (snap) => extra.push(snap));
    feed(manager, "h1", world("1"));
    expect(extra).toHaveLength(1);
    expect(extra[0]).toBe(manager.snapshot());
    off();
    feed(manager, "h1", world("2"));
    expect(extra).toHaveLength(1);
    expect(changes.length).toBeGreaterThan(1);
  });
});
