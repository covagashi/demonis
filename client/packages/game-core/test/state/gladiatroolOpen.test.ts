/**
 * Sprint 29 T10: regla de apertura de la ventana Gladiatrool con cada `YGS` (pregunta abierta 4),
 * sobre una sesión real con transporte falso y reloj simulado.
 */

import { describe, expect, it } from "vitest";

import {
  GLADIA_OPEN_TRIGGER_MS,
  isGladiaOpenTrigger,
  shouldOpenGladiatrool,
} from "../../src/state/gladiatroolOpen";
import { idleView, OFFER_ID, shopView, ygs } from "../gladia/lines";
import { enterWorld, type World } from "../movement/harness";

const REQUEST_ID = "gtest0000000001a";

const world = (): World => enterWorld({ gladiaRequestId: () => REQUEST_ID });
const openOf = (w: World) => w.session.getState().demonis.gladiatroolOpen;
const runOf = (w: World) =>
  w.session.getState().demonis.gladiatrool.view?.run ?? null;

describe("Gladiatrool window opening rule", () => {
  it("counts DR answer 53000 and any YGA line", () => {
    expect(isGladiaOpenTrigger("DR9041|53000")).toBe(true);
    expect(isGladiaOpenTrigger("DR9041|53001")).toBe(false);
    expect(isGladiaOpenTrigger("YGA|view")).toBe(true);
    expect(isGladiaOpenTrigger(`YGA|buy|${REQUEST_ID}|5|x|0`)).toBe(true);
    expect(isGladiaOpenTrigger("GA001abc")).toBe(false);
  });

  it("opens when YGS follows the dialog answer 53000 within 5 s", () => {
    const w = world();
    w.emit("DCK1455");
    w.emit("DQ9041|53000;53001;53002");
    expect(w.session.do({ type: "answer", answerId: 53000 })).toEqual({
      ok: true,
    });
    expect(openOf(w).triggerAt).toBe(w.clock.now());
    w.clock.advance(GLADIA_OPEN_TRIGGER_MS);
    w.emit(ygs(idleView(3)));
    expect(openOf(w)).toMatchObject({ seq: 1, requested: true });
    expect(shouldOpenGladiatrool(openOf(w), runOf(w), null)).toBe(true);
  });

  it("does not open an idle YGS that arrives later than 5 s", () => {
    const w = world();
    expect(w.session.do({ type: "gladiaView" })).toEqual({ ok: true });
    w.clock.advance(GLADIA_OPEN_TRIGGER_MS + 1);
    w.emit(ygs(idleView(3)));
    expect(openOf(w)).toMatchObject({ seq: 1, requested: false });
    expect(shouldOpenGladiatrool(openOf(w), runOf(w), null)).toBe(false);
  });

  it("opens an unrequested YGS with an active run unless closed in that run", () => {
    const w = world();
    w.emit(ygs(shopView(5)));
    const open = openOf(w);
    expect(open).toMatchObject({ seq: 1, requested: false });
    const run = runOf(w);
    expect(shouldOpenGladiatrool(open, run, null)).toBe(true);
    expect(shouldOpenGladiatrool(open, run, "otra-partida")).toBe(true);
    expect(shouldOpenGladiatrool(open, run, run?.id ?? null)).toBe(false);
  });

  it("a YGA action reopens even after a manual close", () => {
    const w = world();
    w.emit(ygs(shopView(5)));
    const runId = runOf(w)?.id ?? null;
    w.session.do({
      type: "gladiaAction",
      action: "buy",
      arg: OFFER_ID,
      slot: 0,
    });
    w.clock.advance(400);
    w.emit(ygs(shopView(6)));
    expect(openOf(w)).toMatchObject({ seq: 2, requested: true });
    expect(shouldOpenGladiatrool(openOf(w), runOf(w), runId)).toBe(true);
  });

  it("never opens before the first YGS", () => {
    const w = world();
    expect(shouldOpenGladiatrool(openOf(w), null, null)).toBe(false);
  });
});
