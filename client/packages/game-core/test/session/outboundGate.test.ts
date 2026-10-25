/**
 * Sprint 29 T6: puerta de salida de la sesión y máquina de confirmación de Gladiatrool, con una
 * sesión real sobre transporte falso y reloj simulado (`test/movement/harness.ts`).
 */

import { describe, expect, it } from "vitest";

import { createFakeClock } from "../../src/clock";
import { EMPTY_LANG } from "../../src/lang/types";
import { createSession } from "../../src/session/createSession";
import { OutboundGate } from "../../src/session/outboundGate";
import {
  idleView,
  OFFER_ID,
  STALE_CS,
  shopView,
  UNCERTAIN_CS,
  ygs,
} from "../gladia/lines";
import { KEY, LOGIN_OK, TICKET_AND_LIST } from "../helpers";
import { enterWorld, gaMove, OWN_ID, type World } from "../movement/harness";
import { createFakeTransport } from "./fakeTransport";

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

describe("session outbound gate (revisión T6)", () => {
  it("holds the GKK of a running move while the gate is closed", () => {
    // Con una confirmación pendiente real el servidor contesta `BN` al `GKK` y no lo procesa
    // (`GameClient.java:190-194`): el personaje se quedaría en la celda de origen en el
    // servidor. El acuse se retiene y sale al abrir la puerta.
    const w = gladiaWorld();
    w.emit(gaMove(9, OWN_ID, 28, "cbwdbK"));
    buy(w);
    w.clock.advance(559);
    expect(w.sent()).toEqual([]);
    w.emit(ygs(shopView(6)));
    expect(w.sent()).toEqual(["GKK9"]);
    w.emit("BN");
    expect(w.session.getState().pending.awaitingBn).toBe(0);
    expect(w.session.getState().demonis.gladiatrool.awaiting).toBeNull();
  });

  it("uncertain SQL cs keeps the gate closed and asks view", () => {
    // `GladiaStore.Uncertain` deja la transacción pendiente en el servidor y llega como
    // `cs` «Gladiatrool : Resultado SQL incierto…» (`GladiaRuntime.java:191`).
    const w = gladiaWorld();
    buy(w);
    w.emit(UNCERTAIN_CS);
    const g = w.session.getState().demonis.gladiatrool;
    expect(g.awaiting).not.toBeNull();
    expect(g.lastCs).toMatch(/^Gladiatrool : Resultado SQL incierto/);
    expect(w.sent()).toEqual(["YGA|view"]);
    expect(w.session.do({ type: "moveTo", cell: 100 }).ok).toBe(false);
    // La vista que no logra confirmar contesta con otro `cs`: la puerta sigue cerrada.
    w.emit(
      "cs<font color='#B9121B'>Gladiatrool : Communications link failure</font>",
    );
    expect(w.session.getState().demonis.gladiatrool.awaiting).not.toBeNull();
    w.emit(ygs(shopView(6)));
    expect(w.session.getState().demonis.gladiatrool.awaiting).toBeNull();
    expect(w.session.do({ type: "moveTo", cell: 100 })).toEqual({ ok: true });
  });

  it("uncertain SQL cs without a client transaction closes the gate", () => {
    // Compras de Gladiatroc por diálogo: el cliente no abrió espera, pero el servidor sí.
    const w = enterWorld({ gladiaRequestId: () => REQUEST_ID });
    w.emit(ygs(idleView()));
    w.fake.sent.length = 0;
    w.emit(UNCERTAIN_CS);
    expect(w.session.getState().demonis.gladiatrool.awaiting).not.toBeNull();
    expect(w.sent()).toEqual(["YGA|view"]);
    expect(w.session.do({ type: "moveTo", cell: 100 }).ok).toBe(false);
  });

  it("BN after leaving the run is not unexpected", () => {
    const w = enterWorld({ gladiaRequestId: () => REQUEST_ID });
    const view = shopView(4) as { run: Record<string, unknown> };
    view.run = { ...view.run, phase: "ABANDONED" };
    w.emit(ygs(view));
    w.fake.sent.length = 0;
    w.emit("BN");
    expect(w.session.getState().demonis.gladiatrool.awaiting).toBeNull();
    expect(w.sent()).toEqual([]);
  });

  it("BN answering a chat command is not unexpected", () => {
    // `BM*|.cmd|` contesta `BN` (`BasicsPackets.kt:116-118`).
    const w = gladiaWorld();
    w.emit("cC+*");
    expect(w.session.do({ type: "runCommand", text: ".navinfo" }).ok).toBe(
      true,
    );
    expect(w.sent()).toHaveLength(1);
    w.clock.advance(50);
    w.emit("BN");
    expect(w.session.getState().demonis.gladiatrool.awaiting).toBeNull();
    // Mucho después, un `BN` sin explicación sí delata una transacción pendiente.
    w.clock.advance(5000);
    w.emit("BN");
    expect(w.session.getState().demonis.gladiatrool.awaiting?.action).toBe(
      "unexpectedBn",
    );
  });
});

/**
 * Revisión final del sprint 29: reconexión con una confirmación pendiente. El servidor guarda la
 * espera por personaje en memoria (`GladiaRuntime.kt:243`, no se borra al desconectar) y, ya
 * elegido el personaje, contesta `BN` a `YSS1` y `GC1` (`GameClient.java:190-194`).
 */
describe("session outbound gate (reconexión)", () => {
  function entering(): World {
    const clock = createFakeClock(1000);
    const fake = createFakeTransport();
    const session = createSession({
      id: "h1",
      transport: fake,
      lang: EMPTY_LANG,
      clock,
    });
    const emit = (line: string): void => fake.emitLine("h1", line);
    session.do({
      type: "login",
      account: "dctest1",
      password: "s3cretPW",
      serverId: 2,
      characterId: OWN_ID,
    });
    emit(`HC${KEY}`);
    for (const line of [...LOGIN_OK.slice(1), ...TICKET_AND_LIST]) emit(line);
    emit(`ASK|${OWN_ID}|Dcuno|1|8|0|80|-1|-1|-1|`);
    const w: World = {
      id: "h1",
      fake,
      session,
      clock,
      emit,
      sent: () => fake.linesOf("h1"),
    };
    expect(w.sent().slice(-2)).toEqual(["YSS1", "GC1"]);
    fake.sent.length = 0;
    return w;
  }

  it("BN while entering asks view and enters again after the YGS", () => {
    const w = entering();
    w.emit("BN");
    w.emit("BN");
    expect(w.session.getState().phase).toBe("entering");
    expect(w.session.getState().demonis.gladiatrool.awaiting).not.toBeNull();
    expect(views(w)).toEqual(["YGA|view"]);
    w.fake.sent.length = 0;
    w.emit(ygs(idleView()));
    expect(w.session.getState().demonis.gladiatrool.awaiting).toBeNull();
    expect(w.sent()).toEqual(["YSS1", "GC1"]);
  });

  it("a normal entry without BN does not ask view or enter again", () => {
    const w = entering();
    w.emit(ygs(idleView()));
    expect(w.sent()).toEqual([]);
  });
});
