import { describe, expect, it } from "vitest";

import { createFakeClock } from "../../src/clock";
import { reduceLocal } from "../../src/movement/local";
import {
  cellToCode,
  directionBetween,
  encodePath,
  findPath,
  movementTimeline,
} from "../../src/rules";
import { selectMapGrid } from "../../src/state/selectors";
import {
  enterWorld,
  gaMove,
  npcGm,
  OWN_ID,
  playerGm,
  type World,
} from "./harness";

const W = 15;
const own = (w: World) => w.session.getState().actors.get(OWN_ID);
const move = (w: World) => w.session.getState().pending.move;
const pending = (w: World) => w.session.getState().pending;

/** Duración de la línea de tiempo de un camino de `findPath` (para calcular `dueAt`). */
function totalOf(w: World, from: number, to: number, mode: "walk" | "run") {
  const grid = selectMapGrid(w.session.getState());
  if (grid === null) throw new Error("sin rejilla");
  const path =
    findPath(grid, from, to, { fight: false, diagonals: true }) ?? [];
  return movementTimeline(grid, [from, ...path], { mode, mounted: false })
    .totalMs;
}

/** Clic en 100 desde 28 y difusión del servidor (camino de 3 pasos: corre). */
function clickAndBroadcast(w: World, gaId = 3) {
  expect(w.session.do({ type: "moveTo", cell: 100 })).toEqual({ ok: true });
  w.emit(gaMove(gaId, OWN_ID, 28, "cbwdbK"));
}

describe("movement machine", () => {
  it("move: own broadcast schedules GKK at total duration", () => {
    const w = enterWorld();
    clickAndBroadcast(w);
    expect(w.sent()).toEqual(["YAC", "GA001cbwdbK"]);
    const total = Math.ceil(totalOf(w, 28, 100, "run"));
    expect(total).toBe(559);
    expect(own(w)).toMatchObject({ cell: 100 });
    expect(own(w)?.movement).toMatchObject({ gaId: 3, mode: "run" });
    expect(move(w)).toMatchObject({ status: "moving", gaId: 3 });
    expect(pending(w).acks).toEqual([
      { gaId: 3, dueAt: 1000 + total, kind: "move" },
    ]);
    w.clock.advance(total - 1);
    expect(w.sent()).toEqual(["YAC", "GA001cbwdbK"]);
    w.clock.advance(1);
    expect(w.sent()).toEqual(["YAC", "GA001cbwdbK", "GKK3"]);
    expect(move(w)).toMatchObject({ status: "idle", lastResult: "ok" });
    expect(pending(w).acks).toEqual([]);
    expect(pending(w).awaitingBn).toBe(1);
    expect(w.clock.pending()).toBe(0);
  });

  it("move: zero step broadcast acks immediately", () => {
    const w = enterWorld();
    // Camino inválido del servidor: movimiento nulo `a<origen><dir><origen>`.
    w.emit(gaMove(4, OWN_ID, 28, `a${cellToCode(28)}`));
    expect(own(w)).toMatchObject({ cell: 28 });
    expect(pending(w).acks).toEqual([{ gaId: 4, dueAt: 1000, kind: "move" }]);
    expect(w.sent()).toEqual([]);
    w.clock.advance(0);
    expect(w.sent()).toEqual(["GKK4"]);
    expect(move(w)).toMatchObject({ status: "idle", lastResult: "ok" });
  });

  it("move: autopilot broadcast is acked", () => {
    const w = enterWorld();
    expect(move(w).status).toBe("idle");
    w.emit(gaMove(9, OWN_ID, 28, "cbwdbK"));
    expect(move(w)).toMatchObject({ status: "moving", gaId: 9 });
    w.clock.advance(559);
    expect(w.sent()).toEqual(["GKK9"]);
    expect(move(w).status).toBe("idle");
  });

  it("move: other actor broadcast only animates", () => {
    const w = enterWorld();
    w.emit(playerGm(77, 100));
    w.emit(gaMove(5, 77, 100, "ddIcgq"));
    const other = w.session.getState().actors.get(77);
    expect(other).toMatchObject({ cell: 400 });
    expect(other?.movement).toMatchObject({ gaId: 5, mode: "run" });
    expect(pending(w).acks).toEqual([]);
    expect(move(w).status).toBe("idle");
    w.clock.advance(60_000);
    expect(w.sent()).toEqual([]);
    expect(w.clock.pending()).toBe(0);
  });

  it("move: second click sends GKE with logical cell then YAC then GA001", () => {
    const w = enterWorld({ ownCell: 400 });
    expect(w.session.do({ type: "moveTo", cell: 428 })).toEqual({ ok: true });
    w.emit(gaMove(3, OWN_ID, 400, encodePath([400, 414, 428], W)));
    expect(own(w)?.movement?.mode).toBe("walk");
    w.fake.sent.length = 0;
    // Paso 2 (celda 428) empieza a los 495,67 ms; a los 850 ya es la celda lógica.
    w.clock.advance(850);
    expect(w.session.do({ type: "moveTo", cell: 457 })).toEqual({ ok: true });
    expect(w.sent()).toEqual([
      "GKE3|428",
      "YAC",
      `GA001${encodePath([428, 457], W)}`,
    ]);
    expect(move(w)).toMatchObject({ status: "transmitting", gaId: null });
    expect(pending(w).acks).toEqual([]);
    expect(pending(w).awaitingBn).toBe(1);
    // Con el movimiento cortado nunca sale el GKK del primero.
    w.clock.advance(1100);
    expect(w.sent()).not.toContain("GKK3");
  });

  it("move: transmitting refuses new click", () => {
    const w = enterWorld();
    expect(w.session.do({ type: "moveTo", cell: 100 })).toEqual({ ok: true });
    expect(move(w).status).toBe("transmitting");
    w.fake.sent.length = 0;
    w.clock.advance(900);
    expect(w.session.do({ type: "moveTo", cell: 400 })).toEqual({
      ok: false,
      reason: "busy",
    });
    expect(w.sent()).toEqual([]);
  });

  it("move: GA;0 ignored unless transmitting", () => {
    const w = enterWorld();
    const idle = w.session.getState();
    w.emit("GA;0");
    expect(w.session.getState()).toBe(idle);
    w.session.do({ type: "moveTo", cell: 100 });
    w.emit(gaMove(3, OWN_ID, 28, "cbwdbK"));
    w.emit("GA;0");
    expect(move(w)).toMatchObject({ status: "moving", gaId: 3 });
    w.clock.advance(559);
    const idle2 = move(w).status;
    expect(idle2).toBe("idle");
    // Transmitiendo: sí es un rechazo.
    w.clock.advance(800);
    w.session.do({ type: "moveTo", cell: 400 });
    expect(move(w).status).toBe("transmitting");
    w.emit("GA;0");
    expect(move(w)).toMatchObject({ status: "idle", lastResult: "rejected" });
  });

  it("move: BN after GKK is not a refusal", () => {
    const w = enterWorld();
    clickAndBroadcast(w);
    w.clock.advance(900);
    expect(move(w).status).toBe("idle");
    expect(pending(w).awaitingBn).toBe(1);
    expect(w.session.do({ type: "moveTo", cell: 400 })).toEqual({ ok: true });
    expect(move(w).status).toBe("transmitting");
    w.emit("BN");
    expect(move(w)).toMatchObject({ status: "transmitting", lastResult: "ok" });
    expect(pending(w).awaitingBn).toBe(0);
  });

  it("move: BN while transmitting is refusal", () => {
    const w = enterWorld();
    w.session.do({ type: "moveTo", cell: 100 });
    w.emit("BN");
    expect(move(w)).toMatchObject({ status: "idle", lastResult: "refused" });
  });

  it("move: too fast click stops but does not send GA001", () => {
    const w = enterWorld({ ownCell: 400 });
    w.session.do({ type: "moveTo", cell: 428 });
    w.emit(gaMove(3, OWN_ID, 400, encodePath([400, 414, 428], W)));
    w.fake.sent.length = 0;
    w.clock.advance(500);
    expect(w.session.do({ type: "moveTo", cell: 457 })).toEqual({
      ok: false,
      reason: "tooFast",
    });
    expect(w.sent()).toEqual(["GKE3|428", "YAC"]);
    expect(move(w).status).toBe("idle");
    expect(pending(w).acks).toEqual([]);
  });

  it("ignoreFastClicks off: allowFast sends GA001 under 800 ms", () => {
    const w = enterWorld({ ownCell: 400 });
    w.session.do({ type: "moveTo", cell: 428 });
    w.emit(gaMove(3, OWN_ID, 400, encodePath([400, 414, 428], W)));
    w.fake.sent.length = 0;
    w.clock.advance(500);
    expect(
      w.session.do({ type: "moveTo", cell: 457, allowFast: true }),
    ).toEqual({ ok: true });
    expect(w.sent().some((line) => line.startsWith("GA001"))).toBe(true);
  });

  it("move: blockers are other players only with fallback", () => {
    // Un jugador en 57 desvía el camino; un PNJ en la misma celda no.
    const w = enterWorld();
    w.emit(playerGm(77, 57));
    w.session.do({ type: "moveTo", cell: 100 });
    expect(w.sent()).toEqual([
      "YAC",
      `GA001${encodePath([28, 42, 71, 100], W)}`,
    ]);

    const npc = enterWorld({ id: "h2" });
    npc.emit(npcGm(-5, 57));
    npc.session.do({ type: "moveTo", cell: 100 });
    expect(npc.sent()).toEqual(["YAC", "GA001cbwdbK"]);

    // Jugadores en todas las vecinas: sin camino con bloqueadores, se reintenta sin ellos.
    const boxed = enterWorld({ id: "h3" });
    [29, 43, 57, 42, 27, 13, 14].forEach((cell, i) => {
      boxed.emit(playerGm(100 + i, cell));
    });
    boxed.session.do({ type: "moveTo", cell: 100 });
    expect(boxed.sent()).toEqual(["YAC", "GA001cbwdbK"]);
  });

  it("move: 501 acks after duration", () => {
    const w = enterWorld();
    w.emit(playerGm(77, 100));
    w.emit("GA7;501;38;230,3000,9");
    w.emit("GA8;501;77;230,3000");
    expect(pending(w).acks).toEqual([{ gaId: 7, dueAt: 4000, kind: "action" }]);
    expect(own(w)?.anim).toEqual({ name: "anim9", loop: true, until: 4000 });
    expect(own(w)?.dir).toBe(directionBetween(28, 230, W));
    const other = w.session.getState().actors.get(77);
    expect(other?.anim).toEqual({ name: "static", loop: true, until: 4000 });
    w.clock.advance(2999);
    expect(w.sent()).toEqual([]);
    w.clock.advance(1);
    expect(w.sent()).toEqual(["GKK7"]);
    // El servidor no responde `BN` al `GKK` de una acción (GameClient.java:7388-7513, solo el
    // caso 1 envía `GAME_SEND_BN`): no se espera ningún acuse.
    expect(pending(w).awaitingBn).toBe(0);
  });

  it("move: map change clears actors and acks", () => {
    const w = enterWorld();
    clickAndBroadcast(w);
    w.fake.sent.length = 0;
    expect(pending(w).acks).toHaveLength(1);
    w.emit("GA;2;38;");
    const s = w.session.getState();
    expect(s.map).toBeNull();
    expect(s.actors.size).toBe(0);
    expect(s.pending.acks).toEqual([]);
    expect(s.pending.move.status).toBe("idle");
    expect(w.clock.pending()).toBe(0);
    w.clock.advance(10_000);
    expect(w.sent()).toEqual([]);
    expect(w.session.do({ type: "moveTo", cell: 100 })).toEqual({
      ok: false,
      reason: "busyMapChange",
    });
  });

  it("move: transmitting times out after 5s", () => {
    const w = enterWorld();
    w.session.do({ type: "moveTo", cell: 100 });
    w.clock.advance(4999);
    expect(move(w).status).toBe("transmitting");
    w.clock.advance(1);
    expect(move(w)).toMatchObject({ status: "idle", lastResult: "timeout" });
    expect(w.clock.pending()).toBe(0);
  });

  it("move: intent from a listener still arms the scheduler", () => {
    const w = enterWorld();
    let fired = false;
    w.session.subscribe(() => {
      if (fired) return;
      fired = true;
      w.session.do({ type: "moveTo", cell: 100 });
    });
    w.emit(playerGm(77, 300));
    expect(move(w).status).toBe("transmitting");
    w.clock.advance(5000);
    expect(move(w)).toMatchObject({ status: "idle", lastResult: "timeout" });
  });

  it("move: two background sessions ack independently", () => {
    const clock = createFakeClock(1000);
    const a = enterWorld({ id: "h1", clock });
    const b = enterWorld({ id: "h2", clock, ownCell: 400 });
    a.session.do({ type: "moveTo", cell: 100 });
    b.session.do({ type: "moveTo", cell: 428 });
    a.emit(gaMove(3, OWN_ID, 28, "cbwdbK"));
    b.emit(gaMove(11, OWN_ID, 400, encodePath([400, 414, 428], W)));
    // Ninguna se monta en el mundo ni se mira: solo corre el reloj.
    clock.advance(559);
    expect(a.sent()).toEqual(["YAC", "GA001cbwdbK", "GKK3"]);
    expect(b.sent().slice(-1)).not.toEqual(["GKK11"]);
    clock.advance(500);
    expect(b.sent()).toEqual([
      "YAC",
      `GA001${encodePath([400, 414, 428], W)}`,
      "GKK11",
    ]);
    expect(a.sent().filter((l) => l.startsWith("GKK"))).toEqual(["GKK3"]);
    expect(clock.pending()).toBe(0);
  });

  it("move: empty path sends nothing but succeeds", () => {
    const w = enterWorld();
    expect(w.session.do({ type: "moveTo", cell: 28 })).toEqual({
      ok: true,
      moved: false,
    });
    expect(w.sent()).toEqual(["YAC"]);
    expect(move(w).status).toBe("idle");
  });

  it("move: reduceLocal is pure and ignores a timeout out of transmitting", () => {
    const w = enterWorld();
    const s = w.session.getState();
    expect(reduceLocal(s, { type: "move.timeout" }, 5)).toBe(s);
    const req = reduceLocal(s, { type: "move.requested", at: 7 }, 7);
    expect(req.pending.move).toMatchObject({
      status: "transmitting",
      transmittedAt: 7,
      lastRequestAt: 7,
    });
    expect(s.pending.move.status).toBe("idle");
  });
});
