/**
 * Secuenciador de efectos sin WebGL (sprint 18, T4; `docs/fight-ui.md` §5): bloqueo de `spell`,
 * efecto genérico sin asset y desbordamiento.
 */

import type { SpellFxLibrary } from "@dc/assets-runtime";
import { Container } from "pixi.js";
import { describe, expect, it } from "vitest";

import { FX_TIMINGS } from "../../src/fight/constants";
import { FxSequencer, type FxSequencerHost } from "../../src/fight/FxSequencer";
import { type FxPlayback, SpellFxPlayer } from "../../src/fight/SpellFxPlayer";
import type { FxCommand } from "../../src/types";

type SpellCmd = Extract<FxCommand, { kind: "spell" }>;

const spell = (over: Partial<SpellCmd> = {}): SpellCmd => ({
  kind: "spell",
  casterId: 1,
  casterCell: 312,
  cell: 311,
  gfx: "806",
  level: 1,
  displayType: 21,
  casterAnim: "anim2",
  inFront: true,
  ...over,
});

const pts = (actorId: number, text: string): FxCommand => ({
  kind: "points",
  actorId,
  text,
  style: "damage",
});

/** Anfitrión que apunta lo que se le pide; `playSpell` guarda el `onEnd`. */
function recorder(play?: FxSequencerHost["playSpell"]) {
  const calls: string[] = [];
  const ends: Array<() => void> = [];
  let flushed = 0;
  const host: FxSequencerHost = {
    ready: () => true,
    playSpell:
      play ??
      ((cmd, onEnd) => {
        calls.push(`spell:${cmd.gfx}`);
        ends.push(onEnd);
        const pb: FxPlayback = {
          path: "program",
          ended: false,
          done: false,
          steps: 0,
          cancel: () => calls.push(`cancel:${cmd.gfx}`),
        };
        return pb;
      }),
    casterAnim: (id, anim) => calls.push(`anim:${id}:${anim}`),
    points: (c) => calls.push(`points:${c.actorId}:${c.text}`),
    bubble: (c) => calls.push(`bubble:${c.actorId}`),
    cellMark: (c) => calls.push(`cellMark:${c.actorId}:${c.cell}`),
    extraClip: (c) => calls.push(`clip:${c.actorId}:${c.clip}`),
    slide: (id, cell) => {
      calls.push(`slide:${id}:${cell}`);
      return 300;
    },
    teleport: (id, cell) => calls.push(`teleport:${id}:${cell}`),
    remove: (id) => calls.push(`remove:${id}`),
    flushRetained: () => {
      flushed += 1;
    },
  };
  return { host, calls, ends, flushed: () => flushed };
}

describe("FxSequencer (sprint 18, T4)", () => {
  it("FxSequencer: spell blocks until end", () => {
    let t = 0;
    const r = recorder();
    const seq = new FxSequencer(r.host, () => t);
    let drained = 0;
    seq.onDrained(() => {
      drained += 1;
    });
    expect(seq.idle()).toBe(true);

    seq.enqueue([spell(), pts(2, "-12"), { kind: "remove", actorId: 2 }]);
    // El lanzador anima y el efecto arranca; los números esperan al impacto.
    expect(r.calls).toEqual(["anim:1:anim2", "spell:806"]);
    expect(seq.idle()).toBe(false);
    expect(seq.hasPending(2, new Set(["remove"]))).toBe(true);

    t = 5000;
    seq.tick();
    expect(r.calls).toHaveLength(2);

    // `end` del efecto: siguen los números y la baja en el mismo tick.
    r.ends[0]?.();
    seq.tick();
    expect(r.calls.slice(2)).toEqual(["points:2:-12", "remove:2"]);
    expect(seq.idle()).toBe(true);
    expect(drained).toBe(1);

    // Sin `end`, `spellMaxMs` desbloquea.
    seq.enqueue([spell({ gfx: "2" }), pts(2, "-1")]);
    t += FX_TIMINGS.spellMaxMs - 1;
    seq.tick();
    expect(r.calls.at(-1)).toBe("spell:2");
    t += 1;
    seq.tick();
    expect(r.calls.at(-1)).toBe("points:2:-1");

    // `casterAnim` bloquea `blockMs`; `slide` su duración; `teleport` no bloquea.
    seq.enqueue([
      { kind: "casterAnim", actorId: 2, anim: "die", blockMs: 1500 },
      { kind: "slide", actorId: 3, cell: 40 },
      { kind: "teleport", actorId: 4, cell: 41 },
    ]);
    expect(r.calls.at(-1)).toBe("anim:2:die");
    t += 1499;
    seq.tick();
    expect(r.calls.at(-1)).toBe("anim:2:die");
    t += 1;
    seq.tick();
    expect(r.calls.at(-1)).toBe("slide:3:40");
    t += 300;
    seq.tick();
    expect(r.calls.at(-1)).toBe("teleport:4:41");
    expect(seq.idle()).toBe(true);
    // El registro tiene inicio y fin de cada bloqueo.
    expect(
      seq
        .log()
        .filter((e) => e.kind === "spell")
        .map((e) => e.event),
    ).toEqual(["start", "end", "start", "end"]);
  });

  it("FxSequencer: missing asset uses generic and 600 ms", async () => {
    let t = 0;
    const warnings: string[] = [];
    const library: SpellFxLibrary = {
      load: async () => null,
      texture: () => undefined,
    };
    const player = new SpellFxPlayer({
      library,
      warn: (m) => warnings.push(m),
    });
    const layer = new Container();
    const stage = {
      layer,
      actorPos: () => ({ x: 10, y: 20 }),
      cellPos: (cell: number) => ({ x: cell, y: 0 }),
    };
    const r = recorder((cmd, onEnd) => player.play(cmd, stage, t, { onEnd }));
    const seq = new FxSequencer(r.host, () => t);
    const tick = (ms: number) => {
      t = ms;
      player.tick(t);
      seq.tick();
    };

    seq.enqueue([spell({ gfx: "99999" }), pts(2, "-3")]);
    // Carga asíncrona (`null`): el genérico empieza en el primer tick tras ella.
    await Promise.resolve();
    await Promise.resolve();
    tick(0);
    expect(layer.children).toHaveLength(1);
    expect(layer.children[0]?.label).toBe("fx:generic");
    // Destello en la celda objetivo.
    expect([layer.children[0]?.x, layer.children[0]?.y]).toEqual([311, 0]);
    expect(warnings).toEqual([
      "spellFx: sin efecto 99999; se dibuja el genérico",
    ]);

    tick(300);
    expect(r.calls).not.toContain("points:2:-3");
    tick(599);
    expect(r.calls).not.toContain("points:2:-3");
    tick(FX_TIMINGS.missingAssetMs);
    expect(r.calls).toContain("points:2:-3");
    expect(layer.children).toHaveLength(0);
    expect(seq.idle()).toBe(true);
    expect(
      seq.log().find((e) => e.kind === "spell" && e.event === "end")?.path,
    ).toBe("generic");

    // El aviso es uno por gfx.
    seq.enqueue([spell({ gfx: "99999" })]);
    await Promise.resolve();
    await Promise.resolve();
    tick(1000);
    expect(warnings).toHaveLength(1);
  });

  it("FxSequencer: overflow applies final state", () => {
    const t = 0;
    const r = recorder();
    const seq = new FxSequencer(r.host, () => t);
    let drained = 0;
    seq.onDrained(() => {
      drained += 1;
    });
    seq.enqueue([spell()]);
    const many: FxCommand[] = [];
    for (let i = 0; i < FX_TIMINGS.overflow; i++) many.push(pts(2, `-${i}`));
    many.push({ kind: "remove", actorId: 2 });
    seq.enqueue(many);
    // Nada de lo encolado se reproduce: se cancela el efecto y se suelta el estado retenido.
    expect(r.calls).toEqual(["anim:1:anim2", "spell:806", "cancel:806"]);
    expect(r.flushed()).toBe(1);
    expect(seq.idle()).toBe(true);
    expect(drained).toBe(1);
    expect(seq.log().at(-1)?.kind).toBe("overflow");

    // Sin escena, igual: nada se reproduce y el estado final se aplica.
    const r2 = recorder();
    const seq2 = new FxSequencer({ ...r2.host, ready: () => false }, () => t);
    seq2.enqueue([spell(), pts(2, "-1")]);
    expect(r2.calls).toEqual([]);
    expect(r2.flushed()).toBe(1);
    expect(seq2.idle()).toBe(true);
  });
});
