/**
 * Sprint 29 T6: puerta de salida de la sesión y máquina de confirmación de Gladiatrool, con una
 * sesión real sobre transporte falso y reloj simulado (`test/movement/harness.ts`).
 */

import { describe, expect, it } from "vitest";

import { OutboundGate } from "../../src/session/outboundGate";
import { idleView, OFFER_ID, STALE_CS, shopView, ygs } from "../gladia/lines";
import { enterWorld, type World } from "../movement/harness";

const REQUEST_ID = "gtest0000000001a";

function gladiaWorld(): World {
  const w = enterWorld({ gladiaRequestId: () => REQUEST_ID });
  w.emit(ygs(shopView(5)));
  w.fake.sent.length = 0;
  return w;
}

/** Abre una transacción `buy` y deja la puerta cerrada. */
function buy(w: World) {
  const result = w.session.do({
    type: "gladiaAction",
    action: "buy",
    arg: OFFER_ID,
    slot: 0,
  });
  expect(result).toEqual({ ok: true });
  expect(w.sent()).toEqual([`YGA|buy|${REQUEST_ID}|5|${OFFER_ID}|0`]);
  w.fake.sent.length = 0;
}

const views = (w: World): string[] =>
  w.sent().filter((line) => line === "YGA|view");

describe("OutboundGate", () => {
  it("allows everything while open and only the allowed lines when closed", () => {
    const gate = new OutboundGate();
    expect(gate.isClosed).toBe(false);
    expect(gate.allows("GA001")).toBe(true);
    gate.close("gladiatroolPending", (line) => line === "YGA|view");
    expect(gate.isClosed).toBe(true);
    expect(gate.reason).toBe("gladiatroolPending");
    expect(gate.allows("YGA|view")).toBe(true);
    expect(gate.allows("GA001")).toBe(false);
    gate.open();
    expect(gate.isClosed).toBe(false);
    expect(gate.reason).toBeNull();
    expect(gate.allows("GA001")).toBe(true);
  });
});

describe("session outbound gate", () => {
  it("gate blocks moves while awaiting gladia", () => {
    const w = gladiaWorld();
    buy(w);
    expect(w.session.getState().demonis.gladiatrool.awaiting).toEqual({
      requestId: REQUEST_ID,
      action: "buy",
      sentAt: w.clock.now(),
    });
    expect(w.session.do({ type: "moveTo", cell: 100 })).toEqual({
      ok: false,
      reason: "gladiatroolPending",
    });
    expect(w.session.do({ type: "requestMap" })).toEqual({
      ok: false,
      reason: "gladiatroolPending",
    });
    expect(
      w.session.do({ type: "gladiaAction", action: "reroll", slot: 0 }),
    ).toEqual({ ok: false, reason: "gladiatroolPending" });
    // Nada salió y el movimiento no quedó a medias.
    expect(w.sent()).toEqual([]);
    expect(w.session.getState().pending.move.status).toBe("idle");
  });

  it("gate lets YGA view through", () => {
    const w = gladiaWorld();
    buy(w);
    expect(w.session.do({ type: "gladiaView" })).toEqual({ ok: true });
    expect(w.sent()).toEqual(["YGA|view"]);
    expect(w.session.do({ type: "gladiaExit" })).toEqual({
      ok: false,
      reason: "gladiatroolPending",
    });
    expect(w.sent()).toEqual(["YGA|view"]);
  });

  it("gate opens on next YGS", () => {
    const w = gladiaWorld();
    buy(w);
    expect(w.session.do({ type: "moveTo", cell: 100 }).ok).toBe(false);
    w.emit(ygs(shopView(6)));
    const g = w.session.getState().demonis.gladiatrool;
    expect(g.awaiting).toBeNull();
    expect(g.view?.revision).toBe(6);
    // Lo retenido no se reenvió al abrir.
    expect(w.sent()).toEqual([]);
    expect(w.session.do({ type: "moveTo", cell: 100 })).toEqual({ ok: true });
    expect(w.sent().length).toBeGreaterThan(0);
  });

  it("gate opens on a Gladiatrool error cs", () => {
    const w = gladiaWorld();
    buy(w);
    w.emit("cs<font color='#B9121B'>Creación del objeto 12804 reussie.</font>");
    expect(w.session.getState().demonis.gladiatrool.awaiting).not.toBeNull();
    w.emit(STALE_CS);
    const g = w.session.getState().demonis.gladiatrool;
    expect(g.awaiting).toBeNull();
    expect(g.lastCs).toBe(
      "Gladiatrool : Vista obsoleta : actualiza antes de reintentar",
    );
    expect(w.session.do({ type: "moveTo", cell: 100 })).toEqual({ ok: true });
  });

  it("retries view every 3s up to five", () => {
    const w = gladiaWorld();
    buy(w);
    w.clock.advance(2999);
    expect(views(w)).toHaveLength(0);
    for (let n = 1; n <= 5; n++) {
      w.clock.advance(n === 1 ? 1 : 3000);
      expect(views(w)).toHaveLength(n);
      expect(w.session.getState().demonis.gladiatrool.lastError).toBeNull();
    }
    // Tras el quinto, 3 s más sin YGS: timeout, sin más envíos y la puerta sigue cerrada.
    w.clock.advance(3000);
    expect(views(w)).toHaveLength(5);
    w.clock.advance(30000);
    expect(views(w)).toHaveLength(5);
    const g = w.session.getState().demonis.gladiatrool;
    expect(g.lastError).toBe("timeout");
    expect(g.awaiting).not.toBeNull();
    expect(w.session.do({ type: "moveTo", cell: 100 }).ok).toBe(false);
    // Un YGS tardío lo resuelve todo.
    w.emit(ygs(shopView(6)));
    const after = w.session.getState().demonis.gladiatrool;
    expect(after.lastError).toBeNull();
    expect(after.awaiting).toBeNull();
    expect(w.session.do({ type: "moveTo", cell: 100 })).toEqual({ ok: true });
  });

  it("does not retry once the YGS arrives", () => {
    const w = gladiaWorld();
    buy(w);
    w.clock.advance(1000);
    w.emit(ygs(shopView(6)));
    w.clock.advance(60000);
    expect(views(w)).toHaveLength(0);
    expect(w.clock.pending()).toBe(0);
  });

  it("keeps 300 ms between two YGA view", () => {
    const w = gladiaWorld();
    expect(w.session.do({ type: "gladiaView" })).toEqual({ ok: true });
    expect(w.session.do({ type: "gladiaView" })).toEqual({ ok: true });
    expect(views(w)).toHaveLength(1);
    w.clock.advance(299);
    expect(views(w)).toHaveLength(1);
    w.clock.advance(1);
    expect(views(w)).toHaveLength(2);
  });

  it("unexpected BN closes gate and asks view", () => {
    const w = gladiaWorld();
    w.emit("BN");
    const g = w.session.getState().demonis.gladiatrool;
    expect(g.awaiting?.action).toBe("unexpectedBn");
    expect(w.sent()).toEqual(["YGA|view"]);
    expect(w.session.do({ type: "moveTo", cell: 100 })).toEqual({
      ok: false,
      reason: "gladiatroolPending",
    });
    w.emit(ygs(shopView(6)));
    expect(w.session.getState().demonis.gladiatrool.awaiting).toBeNull();
    expect(w.session.do({ type: "moveTo", cell: 100 })).toEqual({ ok: true });
  });

  it("BN without a run or explained by a move is not unexpected", () => {
    const idle = enterWorld({ gladiaRequestId: () => REQUEST_ID });
    idle.emit(ygs(idleView()));
    idle.fake.sent.length = 0;
    idle.emit("BN");
    expect(idle.session.getState().demonis.gladiatrool.awaiting).toBeNull();
    expect(idle.sent()).toEqual([]);

    const w = gladiaWorld();
    expect(w.session.do({ type: "moveTo", cell: 100 })).toEqual({ ok: true });
    expect(w.session.getState().pending.move.status).toBe("transmitting");
    w.emit("BN");
    expect(w.session.getState().demonis.gladiatrool.awaiting).toBeNull();
  });

  it("does not hold the gate when no gladia transaction is open", () => {
    const w = enterWorld();
    expect(w.session.do({ type: "moveTo", cell: 100 })).toEqual({ ok: true });
  });

  it("disconnect leaves the gate open and the state clean", () => {
    const w = gladiaWorld();
    buy(w);
    w.session.do({ type: "disconnect" });
    const g = w.session.getState().demonis.gladiatrool;
    expect(g.awaiting).toBeNull();
    expect(g.view).toBeNull();
    w.clock.advance(60000);
    expect(views(w)).toHaveLength(0);
  });

  it("uses the injected request id generator and a valid default", () => {
    const w = enterWorld();
    w.emit(ygs(shopView(5)));
    w.fake.sent.length = 0;
    w.session.do({ type: "gladiaAction", action: "reroll" });
    const line = w.sent()[0] ?? "";
    expect(line).toMatch(/^YGA\|reroll\|g[a-z0-9]{16}\|5\|\|0$/);
  });
});
