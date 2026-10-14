import type { PlayableTimeline, TimelineEvent } from "@dc/assets-runtime";
import { describe, expect, it } from "vitest";

import {
  ANIM_FPS,
  type AnimOutEvent,
  AnimPlayer,
  MAX_GOTO_CHAIN,
  skipFrames,
} from "../../src/actors/animPlayer";

function line(
  frames: number,
  events: TimelineEvent[] = [],
  extra: Partial<PlayableTimeline> = {},
): PlayableTimeline {
  return { frames, deadFrames: 0, loops: {}, events, ...extra };
}

/** Instante en ms del inicio del frame `k` (60 fps). */
const at = (k: number) => (k * 1000) / ANIM_FPS;

/** Meta sintética: 21 frames, etiqueta `static` en 6 y `goto 6` en el frame 20. */
const staticLoop = line(21, [
  { f: 20, type: "goto", frame: 6, label: "static", play: true },
]);

const sounds = (events: readonly AnimOutEvent[]) =>
  events.flatMap((e) => (e.type === "sound" ? [e.id] : []));

describe("animPlayer (sprint 13, T4)", () => {
  it("animPlayer: loop to label", () => {
    const p = new AnimPlayer();
    expect(p.start(staticLoop, "walk", 0).frame).toBe(0);
    const shown: number[] = [];
    for (let k = 1; k <= 60; k++) shown.push(p.advance(at(k)).frame);
    // k = 1..19 -> 1..19; k = 20 -> goto 6; luego 7..19 y otra vez 6.
    expect(shown.slice(0, 19)).toEqual(
      Array.from({ length: 19 }, (_, i) => i + 1),
    );
    expect(shown[19]).toBe(6);
    expect(shown.includes(20)).toBe(false);
    for (let k = 20; k <= 60; k++) {
      expect(shown[k - 1]).toBe(6 + ((k - 20) % 14));
    }
    // Los valores citados en el sprint: 350 ms (k = 21) -> 7, 1000 ms (k = 60) -> 18.
    const q = new AnimPlayer();
    q.start(staticLoop, "walk", 0);
    expect(q.advance(350).frame).toBe(7);
    expect(q.advance(1000).frame).toBe(18);
    // El origen no tiene que ser 0.
    const r = new AnimPlayer();
    r.start(staticLoop, "walk", 5000);
    expect(r.advance(5350).frame).toBe(7);
  });

  it("animPlayer: emits sound and end in order", () => {
    const tl = line(51, [
      { f: 9, type: "sound", id: "attak_m" },
      { f: 15, type: "end" },
      { f: 48, type: "anim", name: "static" },
    ]);
    const p = new AnimPlayer();
    p.start(tl, "hit", 0);
    const r = p.advance(800);
    expect(r.events).toEqual([
      { type: "sound", id: "attak_m", frame: 9 },
      { type: "end", frame: 15 },
    ]);
    expect(r.frame).toBe(48);
    expect(r.switchTo?.anim).toBe("static");
    expect(r.switchTo?.atMs).toBeCloseTo((49 * 1000) / 60, 6);
    expect(r.switchTo?.atMs).toBeCloseTo(816.6667, 3);
  });

  it("animPlayer: anim event switches", () => {
    const tl = line(51, [{ f: 48, type: "anim", name: "static" }]);
    const p = new AnimPlayer();
    p.start(tl, "hit", 100);
    // Antes del frame 48 no hay cambio.
    expect(p.advance(100 + at(47)).switchTo).toBeNull();
    const r = p.advance(100 + at(48));
    expect(r.switchTo).toEqual({ anim: "static", atMs: 100 + at(49) });
    // El reproductor deja de avanzar: el frame y los eventos no cambian.
    const later = p.advance(100 + at(55));
    expect(later.frame).toBe(48);
    expect(later.events).toEqual([]);
    // Quien lo usa arranca la siguiente en el instante pedido.
    const next = line(10, [{ f: 0, type: "sound", id: "x" }]);
    const t0 = r.switchTo?.atMs ?? 0;
    const s = p.start(next, "static", t0);
    expect(s.frame).toBe(0);
    expect(sounds(s.events)).toEqual(["x"]);
    expect(p.advance(t0 + at(3)).frame).toBe(3);
  });

  it("animPlayer: forced loop keeps playing", () => {
    const tl = line(51, [
      { f: 9, type: "sound", id: "attak_m" },
      { f: 15, type: "end" },
      { f: 48, type: "anim", name: "static" },
    ]);
    const p = new AnimPlayer();
    p.start(tl, "hit", 0, { loop: true });
    const r = p.advance(at(48));
    expect(r.switchTo).toBeNull();
    expect(r.events).toEqual([{ type: "sound", id: "attak_m", frame: 9 }]);
    expect(r.frame).toBe(48);
    const wrap = p.advance(at(51));
    expect(wrap.frame).toBe(0);
    expect(wrap.switchTo).toBeNull();
    expect(wrap.events.some((e) => e.type === "end")).toBe(false);
    // Segunda vuelta: el sonido vuelve a sonar, `end` no.
    const again = p.advance(at(51 + 20));
    expect(sounds(again.events)).toEqual(["attak_m"]);
    expect(again.events.some((e) => e.type === "end")).toBe(false);
  });

  it("animPlayer: processes skipped frames", () => {
    // Un solo advance que salta 100 frames procesa todos los eventos intermedios, en orden.
    const tl = line(200, [
      { f: 5, type: "sound", id: "a" },
      { f: 5, type: "sound", id: "b" },
      { f: 70, type: "sound", id: "c" },
      { f: 99, type: "end" },
      { f: 150, type: "sound", id: "late" },
    ]);
    const p = new AnimPlayer();
    p.start(tl, "walk", 0);
    const r = p.advance(at(100));
    expect(r.events).toEqual([
      { type: "sound", id: "a", frame: 5 },
      { type: "sound", id: "b", frame: 5 },
      { type: "sound", id: "c", frame: 70 },
      { type: "end", frame: 99 },
    ]);
    expect(r.frame).toBe(100);
    // Una llamada sin tiempo nuevo no repite nada.
    expect(p.advance(at(100)).events).toEqual([]);
    expect(p.advance(at(100) + 5).events).toEqual([]);
    // Un tiempo anterior tampoco hace nada.
    expect(p.advance(at(10)).frame).toBe(100);
    // El frame inicial ejecuta los eventos del frame 0 al empezar.
    const q = new AnimPlayer();
    const s = q.start(line(5, [{ f: 0, type: "sound", id: "z" }]), "walk", 0);
    expect(sounds(s.events)).toEqual(["z"]);
  });

  it("animPlayer: cond lastAnim and random deterministic", () => {
    // lastAnim elige la rama (patrón real de `10.swf #214`).
    const branch = line(8, [
      {
        f: 0,
        type: "anim",
        name: "anim18end",
        cond: [{ k: "lastAnim", eq: "anim18" }],
      },
      {
        f: 0,
        type: "goto",
        frame: 6,
        label: "static",
        play: false,
        cond: [{ k: "lastAnim", eq: "anim18", not: true }],
      },
    ]);
    const a = new AnimPlayer();
    const ra = a.start(branch, "static", 0, { lastAnim: "anim18" });
    expect(ra.frame).toBe(0);
    expect(ra.switchTo).toEqual({ anim: "anim18end", atMs: at(1) });
    const b = new AnimPlayer();
    const rb = b.start(branch, "static", 0, { lastAnim: "hit" });
    expect(rb.frame).toBe(6);
    expect(rb.switchTo).toBeNull();
    // `play: false` es un `gotoAndStop`: sigue en 6.
    expect(b.advance(at(30)).frame).toBe(6);
    const c = new AnimPlayer();
    expect(c.start(branch, "static", 0).frame).toBe(6);

    // random: una tirada por `draw` y ejecución; mismas semillas, mismos sonidos.
    const events: TimelineEvent[] = [];
    for (let f = 0; f < 600; f++) {
      events.push({
        f,
        type: "sound",
        id: "zero",
        cond: [{ k: "random", draw: 0, n: 3, op: "==", v: 0 }],
      });
      events.push({
        f,
        type: "sound",
        id: "other",
        cond: [{ k: "random", draw: 0, n: 3, op: "==", v: 0, not: true }],
      });
    }
    const randomLine = line(600, events);
    const run = (seed: number) => {
      const p = new AnimPlayer(seed);
      const out = [...p.start(randomLine, "walk", 0).events];
      out.push(...p.advance(at(599)).events);
      return sounds(out);
    };
    const first = run(7);
    // Exactamente un sonido por frame: la misma tirada decide las dos ramas.
    expect(first).toHaveLength(600);
    expect(run(7)).toEqual(first);
    expect(run(8)).not.toEqual(first);
    const zeros = first.filter((s) => s === "zero").length;
    expect(zeros).toBeGreaterThan(100);
    expect(zeros).toBeLessThan(300);
    // `opaque` vale falso; con `not`, verdadero.
    const opaque = line(3, [
      { f: 0, type: "sound", id: "no", cond: [{ k: "opaque" }] },
      { f: 0, type: "sound", id: "yes", cond: [{ k: "opaque", not: true }] },
    ]);
    expect(sounds(new AnimPlayer().start(opaque, "x", 0).events)).toEqual([
      "yes",
    ]);
    // Conjunción: todos los átomos deben cumplirse.
    const both = line(3, [
      {
        f: 0,
        type: "sound",
        id: "and",
        cond: [
          { k: "lastAnim", eq: "hit" },
          { k: "opaque", not: true },
        ],
      },
    ]);
    expect(
      sounds(new AnimPlayer().start(both, "x", 0, { lastAnim: "hit" }).events),
    ).toEqual(["and"]);
    expect(
      sounds(new AnimPlayer().start(both, "x", 0, { lastAnim: "run" }).events),
    ).toEqual([]);
  });

  it("animPlayer: loopFrom and one-frame clip", () => {
    const stay = new AnimPlayer();
    stay.start(line(5, [], { loopFrom: null }), "x", 0);
    expect(stay.advance(at(4)).frame).toBe(4);
    expect(stay.advance(at(50)).frame).toBe(4);
    const from = new AnimPlayer();
    from.start(line(5, [], { loopFrom: 2 }), "x", 0);
    expect(from.advance(at(5)).frame).toBe(2);
    expect(from.advance(at(7)).frame).toBe(4);
    expect(from.advance(at(8)).frame).toBe(2);
    // Por defecto vuelve al 0.
    const zero = new AnimPlayer();
    zero.start(line(5), "x", 0);
    expect(zero.advance(at(5)).frame).toBe(0);
    // Un clip de 1 frame no repite sus eventos.
    const one = new AnimPlayer();
    const s = one.start(
      line(1, [
        { f: 0, type: "sound", id: "once" },
        { f: 0, type: "end" },
      ]),
      "x",
      0,
    );
    expect(s.events).toEqual([
      { type: "sound", id: "once", frame: 0 },
      { type: "end", frame: 0 },
    ]);
    const r = one.advance(at(200));
    expect(r.frame).toBe(0);
    expect(r.events).toEqual([]);
  });

  it("animPlayer: stop, play and goto limits", () => {
    // stop detiene la línea; play en un frame posterior de otra línea la reanuda.
    const stopLine = line(10, [{ f: 3, type: "stop" }]);
    const s = new AnimPlayer();
    s.start(stopLine, "x", 0);
    expect(s.advance(at(9)).frame).toBe(3);
    const resume = line(10, [
      { f: 3, type: "stop" },
      { f: 3, type: "play" },
    ]);
    const u = new AnimPlayer();
    u.start(resume, "x", 0);
    expect(u.advance(at(6)).frame).toBe(6);

    // goto fuera de rango: se para y avisa una sola vez.
    const warnings: string[] = [];
    const bad = line(21, [{ f: 20, type: "goto", frame: 30, play: true }]);
    const p = new AnimPlayer(1, (m) => warnings.push(m));
    p.start(bad, "x", 0);
    expect(p.advance(at(20)).frame).toBe(20);
    expect(p.advance(at(100)).frame).toBe(20);
    expect(warnings).toHaveLength(1);

    // goto con `span`: destino = frame + r con r en [0, span).
    const span = line(10, [
      { f: 0, type: "goto", frame: 4, span: 3, draw: 0, play: false },
    ]);
    const frames = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) {
      frames.add(new AnimPlayer(seed).start(span, "x", 0).frame);
    }
    expect([...frames].sort()).toEqual([4, 5, 6]);

    // Cadena de gotos acotada: dos frames que se llaman entre sí no cuelgan.
    expect(MAX_GOTO_CHAIN).toBe(8);
    const pingpong = line(2, [
      { f: 0, type: "goto", frame: 1, play: true },
      { f: 1, type: "goto", frame: 0, play: true },
    ]);
    const q = new AnimPlayer();
    const r = q.start(pingpong, "x", 0);
    expect([0, 1]).toContain(r.frame);
    expect([0, 1]).toContain(q.advance(at(10)).frame);
  });

  it("animPlayer: timeline without events jumps like the frame loop", () => {
    // Sin eventos, `advance` salta en O(1) (objetos compuestos, T10): mismo frame que paso a paso.
    const cases: Array<Partial<PlayableTimeline>> = [
      {},
      { loopFrom: 4 },
      { loopFrom: null },
      { loopFrom: 9 },
    ];
    for (const extra of cases) {
      const tl = line(10, [], extra);
      const fine = new AnimPlayer();
      fine.start(tl, "x", 0);
      const shown: number[] = [];
      for (let k = 1; k <= 95; k++) shown.push(fine.advance(at(k)).frame);
      for (const k of [1, 9, 10, 11, 37, 95]) {
        const coarse = new AnimPlayer();
        coarse.start(tl, "x", 0);
        expect(coarse.advance(at(k)).frame, `${extra.loopFrom} k=${k}`).toBe(
          shown[k - 1],
        );
        expect(skipFrames(tl, 0, k)).toBe(shown[k - 1]);
      }
    }
    // Una hora de reloj de golpe: 969 frames como el 242 (216.000 avances).
    const p = new AnimPlayer();
    p.start(line(969), "_root", 0);
    expect(p.advance(at(216_000)).frame).toBe(216_000 % 969);
  });
});
