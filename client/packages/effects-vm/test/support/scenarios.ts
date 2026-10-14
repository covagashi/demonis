/**
 * Escenarios de los tests de trazas (copia de `tools/pipeline/src/spells/spike/scenarios.ts`): entradas
 * de cada efecto y la parte del cliente que va por `displayType` (`VisualEffectHandler.onLoadInit`,
 * LOADER_AS/ank/battlefield/VisualEffectHandler.as:52-232), reducida a lo que necesitan los efectos.
 * La lógica completa por displayType es del sprint 18. El formato de la traza fija los resúmenes
 * aprobados de `tools/pipeline/test/rc/fixtures/spells-spike-golden.json`: no se cambia.
 */
import { createHash } from "node:crypto";

import {
  createEffect,
  type Effect,
  type EffectEvent,
  type EffectInputs,
  type EffectProgram,
  MAX_STEPS,
  type VisibleClip,
} from "../../src/index";

export interface Scenario {
  gfx: string;
  inputs: EffectInputs;
  /** destino relativo al lanzador (px), para displayType 20/30 */
  target?: { x: number; y: number };
}

const ANGLE = 30;
const DIST = 200;
const TARGET = {
  x: Math.round(DIST * Math.cos((ANGLE * Math.PI) / 180) * 100) / 100,
  y: Math.round(DIST * Math.sin((ANGLE * Math.PI) / 180) * 100) / 100,
};

/** Los 5 efectos del spike (sprint 09 T1) con sus trazas aprobadas. */
export const SPIKE_SCENARIOS: Scenario[] = [
  {
    gfx: "2906",
    inputs: { level: 3, angle: ANGLE, displayType: 11, seed: 1 },
  },
  {
    gfx: "1203",
    inputs: { level: 3, angle: ANGLE, displayType: 30, seed: 1 },
    target: TARGET,
  },
  {
    gfx: "2900",
    inputs: { level: 3, angle: ANGLE, displayType: 11, seed: 1 },
  },
  {
    gfx: "101",
    inputs: { level: 3, angle: ANGLE, displayType: 11, seed: 1 },
  },
  {
    gfx: "1013",
    inputs: {
      level: 3,
      angle: ANGLE,
      displayType: 51,
      seed: 1,
      cellFrom: { x: 0, y: 0 },
      cellTo: TARGET,
    },
  },
];

/**
 * Crea la máquina y engancha la parte del cliente por displayType: 20/21 `shoot` en el destino;
 * 30/31 proyectil en parábola (`move`) e impacto (`shoot`) con la velocidad dividida por 3
 * (`TRIPLEFRAMERATE`). 10, 11, 12, 50 y 51 no necesitan nada más que las entradas.
 */
export function startScenario(program: EffectProgram, sc: Scenario): Effect {
  const vm = createEffect(program, sc.inputs);
  const dt = sc.inputs.displayType;
  const t = sc.target ?? { x: 0, y: 0 };
  if (dt === 20 || dt === 21) {
    vm.setOnInit((api) => {
      api.setProp("rotate", "_rotation", sc.inputs.angle);
      api.call("", "attachMovie", ["shoot", "shoot", 10]);
      api.setProp("shoot", "_x", t.x);
      api.setProp("shoot", "_y", t.y);
    });
  } else if (dt === 30 || dt === 31) {
    const factor = dt === 31 ? 0.9 : 0.5;
    const speed = (dt === 31 ? 0.5 : 0.675) / 3;
    const half = Math.PI / 2;
    const dx = t.x;
    const dy = t.y;
    const start = (Math.atan2(dy, Math.abs(dx)) + half) * factor - half;
    const xDest = Math.abs(dx);
    let yDest = dy;
    const g = 9.81;
    const halfg = g / 2;
    let time = 0;
    const vx = Math.sqrt(
      Math.abs(
        (halfg * xDest ** 2) / Math.abs(yDest - Math.tan(start) * xDest),
      ),
    );
    const vy = Math.tan(start) * vx;
    let flying = true;
    vm.setOnInit((api) => {
      api.setProp("", "_y", -10);
      api.setProp("", "startangle", start);
      if (dx <= 0) {
        if (dx === 0 && dy < 0) {
          api.setProp("", "_yscale", -100);
          yDest = -yDest;
        }
        api.setProp("", "_xscale", -100);
      }
      api.call("", "attachMovie", ["move", "move", 2]);
    });
    vm.setOnEnterFrame((api) => {
      if (!flying) return;
      const vyi = vy + g * time;
      const x = time * vx;
      const y = halfg * time ** 2 + vy * time;
      time += speed;
      const rot = (Math.atan(vyi / vx) * 180) / Math.PI;
      if ((Math.abs(y) >= Math.abs(yDest) && x >= xDest) || x > xDest) {
        api.call("", "attachMovie", ["shoot", "shoot", 2]);
        api.setProp("shoot", "_x", xDest);
        api.setProp("shoot", "_y", yDest);
        api.setProp("shoot", "_rotation", rot);
        api.call("", "end", []);
        flying = false;
      } else {
        api.setProp("move", "_x", x);
        api.setProp("move", "_y", y);
        api.setProp("move", "_rotation", rot);
      }
    });
  } else if (dt === 40 || dt === 41) {
    // una copia de `duplicate` cada 20/3 px en línea recta, una cada 3 frames (TRIPLEFRAMERATE)
    const full = Math.hypot(t.x, t.y);
    const step = 20 / 3;
    const interval = full / Math.max(1, Math.floor(full / step));
    const rot = Math.atan2(t.y, t.x);
    let dist = 0;
    let inc = 1;
    let wait = 0;
    let going = true;
    vm.setOnEnterFrame((api) => {
      if (!going) return;
      dist += interval;
      if (wait > 0) {
        wait -= 1;
        return;
      }
      if (dist > full) {
        api.call("", "end", []);
        if (dt === 41) {
          api.call("", "attachMovie", ["shoot", "shoot", 10]);
          api.setProp("shoot", "_x", t.x);
          api.setProp("shoot", "_y", t.y);
        }
        going = false;
      } else {
        const name = `duplicate${inc}`;
        api.call("", "attachMovie", ["duplicate", name, inc]);
        api.setProp(name, "_x", dist * Math.cos(rot));
        api.setProp(name, "_y", dist * Math.sin(rot));
        inc += 1;
      }
      wait = 2;
    });
  }
  return vm;
}

/**
 * displayType con el que se prueba un efecto según sus exports (el real lo manda el servidor en
 * `GA` 300): `move` + `shoot` -> 30, `duplicate` -> 40 (41 con `shoot`), `shoot` -> 20, si no 51.
 */
export function defaultScenario(
  gfx: string,
  program: EffectProgram,
  seed: number,
  angle = 30,
): Scenario {
  const rad = (angle * Math.PI) / 180;
  const target = {
    x: Math.round(DIST * Math.cos(rad) * 100) / 100,
    y: Math.round(DIST * Math.sin(rad) * 100) / 100,
  };
  const e = program.exports;
  const dt =
    e.move && e.shoot
      ? 30
      : e.duplicate
        ? e.shoot
          ? 41
          : 40
        : e.shoot
          ? 20
          : 51;
  const inputs: EffectInputs = { level: 3, angle, displayType: dt, seed };
  if (dt === 51) {
    inputs.cellFrom = { x: 0, y: 0 };
    inputs.cellTo = target;
  }
  return { gfx, inputs, target };
}

// ---------------------------------------------------------------------------
// Trazas
// ---------------------------------------------------------------------------

const r4 = (v: number): number => Math.round(v * 1e4) / 1e4 || 0;
const r2 = (v: number): number => Math.round(v * 100) / 100 || 0;

/** Hoja de la traza: [pieza, a, b, c, d, tx, ty] + `cx` y máscaras si las hay. */
export type TraceClip = (string | number | number[])[];

export interface TraceStep {
  s: number;
  ev?: EffectEvent[];
  c: TraceClip[];
}

export function traceClip(v: VisibleClip): TraceClip {
  const out: TraceClip = [
    v.piece,
    r4(v.m[0]),
    r4(v.m[1]),
    r4(v.m[2]),
    r4(v.m[3]),
    r2(v.m[4]),
    r2(v.m[5]),
  ];
  if (v.cx) out.push(v.cx.map(r4));
  if (v.mask !== undefined) out.push([-1, v.mask]);
  if (v.masks) out.push([-2, ...v.masks]);
  return out;
}

export interface TraceResult {
  gfx: string;
  inputs: EffectInputs;
  steps: TraceStep[];
  /** paso en que acabó (`remove` o `timeout`); `null` si no acabó dentro de `limit` */
  doneAt: number | null;
  /** pasos con evento `end` */
  endAt: number[];
  /** sha1 (12 hex) de cada paso, para comparar sin guardar la traza entera */
  digests: string[];
  maxClips: number;
}

export function runTrace(
  program: EffectProgram,
  sc: Scenario,
  limit = MAX_STEPS,
): TraceResult & { vm: Effect } {
  const vm = startScenario(program, sc);
  const steps: TraceStep[] = [];
  const digests: string[] = [];
  const endAt: number[] = [];
  let doneAt: number | null = null;
  let maxClips = 0;
  for (let s = 0; s < limit; s++) {
    const r = vm.step();
    const st: TraceStep = { s, c: r.clips.map(traceClip) };
    if (r.events.length) st.ev = r.events;
    for (const e of r.events) if (e.type === "end") endAt.push(s);
    maxClips = Math.max(maxClips, r.clips.length);
    steps.push(st);
    digests.push(
      createHash("sha1").update(JSON.stringify(st)).digest("hex").slice(0, 12),
    );
    if (r.done) {
      doneAt = s;
      break;
    }
  }
  return {
    gfx: sc.gfx,
    inputs: sc.inputs,
    steps,
    doneAt,
    endAt,
    digests,
    maxClips,
    vm,
  };
}
