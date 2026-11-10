/**
 * Estado diferido de la escena de pelea con el secuenciador real y una capa de actores falsa
 * (revisión final del sprint 18; `docs/fight-ui.md` §5): la baja de un muerto espera a su
 * `casterAnim die` y a su `remove`, y una baja sin `remove` no se queda colgada.
 */

import { describe, expect, it } from "vitest";

import { FxSequencer, type FxSequencerHost } from "../../src/fight/FxSequencer";
import { RetainedChanges, unsyncedActors } from "../../src/fight/Retained";
import type { FxCommand } from "../../src/types";

/** Escena falsa: actores en pantalla, modelo vigente y animaciones pedidas. */
function scene(ids: number[]) {
  let t = 0;
  const onScreen = new Set(ids);
  /** Actores del modelo vigente (lo que dicen los diffs). */
  const model = new Set(ids);
  const anims: string[] = [];
  const microtasks: Array<() => void> = [];
  const retained = new RetainedChanges(
    {
      hasPending: (id, kinds) => seq.hasPending(id, kinds),
      applyMove: () => {},
      applyRemoval: (id) => {
        if (!model.has(id)) onScreen.delete(id);
      },
    },
    (cb) => microtasks.push(cb),
  );
  const host: FxSequencerHost = {
    ready: () => true,
    playSpell: () => null,
    casterAnim: (id, anim) => anims.push(`${id}:${anim}@${t}`),
    points: () => {},
    bubble: () => {},
    extraClip: () => {},
    cellMark: () => {},
    slide: () => 0,
    teleport: (id) => retained.releaseMove(id),
    remove: (id) => retained.releaseRemoval(id),
    flushRetained: () => retained.releaseAll(),
    commandEnded: () => retained.settle(),
  };
  const seq = new FxSequencer(host, () => t);
  return {
    onScreen,
    anims,
    seq,
    /** Un lote de diffs como lo aplica `WorldView`: bajas primero, después su `fight.fx`. */
    batch(removed: number[], commands: FxCommand[]) {
      for (const id of removed) {
        model.delete(id);
        retained.holdRemoval(id);
      }
      seq.enqueue(commands);
      for (const cb of microtasks.splice(0)) cb();
    },
    at(ms: number) {
      t = ms;
      seq.tick();
    },
  };
}

describe("RetainedChanges with FxSequencer (sprint 18, final review)", () => {
  it("a dead fighter stays until its remove after casterAnim die", () => {
    const s = scene([1, 2]);
    s.batch(
      [2],
      [
        { kind: "casterAnim", actorId: 2, anim: "die", blockMs: 1500 },
        { kind: "remove", actorId: 2 },
      ],
    );
    expect(s.anims).toEqual(["2:die@0"]);
    expect(s.onScreen.has(2)).toBe(true);
    s.at(1499);
    expect(s.onScreen.has(2)).toBe(true);
    s.at(1500);
    expect(s.onScreen.has(2)).toBe(false);
    expect(s.onScreen.has(1)).toBe(true);
    expect(s.seq.idle()).toBe(true);
  });

  it("a removal without remove is released when the casterAnim ends", () => {
    const s = scene([1, 2]);
    s.batch(
      [],
      [{ kind: "casterAnim", actorId: 2, anim: "hit", blockMs: 600 }],
    );
    // La baja llega con la animación ya en cola y sin `remove` detrás.
    s.batch([2], []);
    expect(s.onScreen.has(2)).toBe(true);
    s.at(599);
    expect(s.onScreen.has(2)).toBe(true);
    s.at(600);
    expect(s.onScreen.has(2)).toBe(false);
  });

  it("the default scheduler calls queueMicrotask unbound", async () => {
    // En el navegador, `queueMicrotask` llamado como método de otro objeto lanza «Illegal invocation».
    const real = globalThis.queueMicrotask;
    globalThis.queueMicrotask = function (this: unknown, cb: () => void) {
      if (this !== undefined && this !== globalThis) {
        throw new TypeError("Illegal invocation");
      }
      real(cb);
    };
    try {
      const applied: number[] = [];
      const r = new RetainedChanges({
        hasPending: () => false,
        applyMove: () => {},
        applyRemoval: (id) => applied.push(id),
      });
      r.holdRemoval(7);
      await Promise.resolve();
      expect(applied).toEqual([7]);
    } finally {
      globalThis.queueMicrotask = real;
    }
  });
});

describe("unsyncedActors (prueba manual del 29-oct, hallazgo 11)", () => {
  it("lists the actors drawn with an old model unless their change is retained", () => {
    const a = { id: 1, cell: 163 };
    const b = { id: 2, cell: 50 };
    const c = { id: 3, cell: 70 };
    const models = new Map([
      [1, a],
      [2, b],
      [3, c],
    ]);
    // La capa dibuja la araña en la 208 (modelo viejo), al 2 con su modelo y al 3 con uno viejo
    // pero retenido a la espera de su `slide`.
    const drawn = new Map([
      [1, { id: 1, cell: 208 }],
      [2, b],
      [3, { id: 3, cell: 60 }],
    ]);
    const retained = { hasMove: (id: number) => id === 3 };
    expect(unsyncedActors(models, (id) => drawn.get(id), retained)).toEqual([
      a,
    ]);
  });
});
