/**
 * Reproductor determinista de una línea de tiempo (animación o sub) a 60 fps (sprint 13, T4).
 * Semántica: `tools/pipeline/src/sprites/README.md` §9 y `packages/world/README.md` §15.4.
 * VERIFICADO-CLIENTE `ank/battlefield/GlobalSpriteHandler.as:415-441` (`applyAnim`, `applyEnd`).
 * Lógica pura, sin Pixi ni `Math.random`.
 */

import type {
  Cond,
  CondAtom,
  PlayableTimeline,
  TimelineEvent,
} from "@dc/assets-runtime";

/** Frames de línea de tiempo por segundo (`TRIPLEFRAMERATE`). */
export const ANIM_FPS = 60;
/** Saltos `goto` encadenados como mucho por frame. */
export const MAX_GOTO_CHAIN = 8;

export interface AnimStartOptions {
  /** Bucle forzado (`bAnimLoop`, sprint 14): `anim` no cambia de animación y `end` no se emite. */
  loop?: boolean;
  /** Animación anterior (base en minúsculas, sin dirección) para los átomos `lastAnim`. */
  lastAnim?: string | null;
}

export type AnimOutEvent =
  | { type: "sound"; id: string; frame: number }
  | { type: "end"; frame: number };

export interface AdvanceResult {
  /** Frame que se dibuja (índice en `track`/`bakedFrames`). */
  frame: number;
  /** Eventos `sound` y `end` en el orden en que se ejecutaron desde la llamada anterior. */
  events: readonly AnimOutEvent[];
  /**
   * Evento `anim` sin bucle forzado: la animación pedida y el instante en que empieza (inicio del
   * frame siguiente al del evento). El reproductor deja de avanzar; quien lo usa llama a `start`.
   */
  switchTo: { anim: string; atMs: number } | null;
}

/**
 * Frame tras `steps` avances sin eventos desde `frame`: al pasar del último vuelve a `loopFrom`
 * (0 si falta) o, con `loopFrom: null`, se queda en el último. Igual que `steps` vueltas del bucle
 * de `advance`.
 */
export function skipFrames(
  tl: PlayableTimeline,
  frame: number,
  steps: number,
): number {
  const last = tl.frames - 1;
  if (frame + steps <= last) return frame + steps;
  const from = tl.loopFrom === undefined ? 0 : tl.loopFrom;
  if (from === null) return Math.max(frame, last);
  // Primer paso que sale del final: cae en `from`; desde ahí, ciclo de `frames - from`.
  const period = tl.frames - from;
  if (period <= 0) return from;
  const afterWrap = frame + steps - tl.frames;
  return from + (afterWrap % period);
}

/**
 * Reproductor de una línea de tiempo. `frame = floor((tMs - inicio) * 60 / 1000)` frames
 * transcurridos; `advance` procesa **todos** los frames entre la llamada anterior y la actual.
 * Átomos de `cond`: `lastAnim` compara con `lastAnim` de `start`; `random` tira con un PRNG
 * mulberry32 de semilla `seed` (una tirada por `draw` en cada ejecución de un frame); `opaque` vale
 * falso. Un `goto` fuera de `[0, frames)` se trata como `stop` y avisa una vez.
 */
export class AnimPlayer {
  protected readonly seed: number;
  protected readonly warn: ((message: string) => void) | undefined;

  private readonly rng: () => number;
  private timeline: PlayableTimeline | null = null;
  private name = "";
  private loop = false;
  private lastAnim: string | null = null;
  private startMs = 0;
  /** Frames de línea de tiempo ya procesados desde `startMs`. */
  private elapsed = 0;
  private frame = 0;
  private playing = true;
  private switchRequest: { anim: string; atMs: number } | null = null;
  private warned = false;

  constructor(seed = 1, warn?: (message: string) => void) {
    this.seed = seed;
    this.warn = warn;
    this.rng = mulberry32(seed);
  }

  /**
   * Empieza `timeline` en `tMs` (frame 0, ejecuta sus eventos). `name` es la animación base en
   * minúsculas sin dirección (con bucle forzado, `anim` la guarda como `lastAnim`).
   */
  start(
    timeline: PlayableTimeline,
    name: string,
    tMs: number,
    options: AnimStartOptions = {},
  ): AdvanceResult {
    this.timeline = timeline;
    this.name = name;
    this.loop = options.loop === true;
    this.lastAnim = options.lastAnim ?? null;
    this.startMs = tMs;
    this.elapsed = 0;
    this.frame = 0;
    this.playing = true;
    this.switchRequest = null;
    const events: AnimOutEvent[] = [];
    this.enterFrame(events);
    return this.result(events);
  }

  advance(tMs: number): AdvanceResult {
    const tl = this.timeline;
    const events: AnimOutEvent[] = [];
    if (tl === null) return { frame: 0, events, switchTo: null };
    // El epsilon evita que `49 * 1000 / 60` caiga en el frame 48 por redondeo binario.
    const target = Math.floor(((tMs - this.startMs) * ANIM_FPS) / 1000 + 1e-6);
    const single = tl.frames + tl.deadFrames === 1;
    if (tl.events.length === 0 && this.switchRequest === null) {
      // Sin eventos no hay `goto`, `stop` ni `anim`: el mismo resultado que el bucle, en O(1).
      // Los objetos compuestos (T10) empiezan en `t = 0` y su primer `advance` cubre la sesión.
      if (target > this.elapsed) {
        const steps = target - this.elapsed;
        this.elapsed = target;
        if (this.playing && !single)
          this.frame = skipFrames(tl, this.frame, steps);
      }
      return this.result(events);
    }
    while (this.elapsed < target && this.switchRequest === null) {
      this.elapsed++;
      if (!this.playing || single) continue;
      let next = this.frame + 1;
      if (next >= tl.frames) {
        if (tl.loopFrom === null) {
          // Se queda en el último frame sin repetir sus eventos.
          continue;
        }
        next = tl.loopFrom ?? 0;
      }
      this.frame = next;
      this.enterFrame(events);
    }
    return this.result(events);
  }

  private result(events: AnimOutEvent[]): AdvanceResult {
    return { frame: this.frame, events, switchTo: this.switchRequest };
  }

  /** Ejecuta los eventos del frame actual y sigue los `goto` (como mucho `MAX_GOTO_CHAIN`). */
  private enterFrame(out: AnimOutEvent[]): void {
    const tl = this.timeline;
    if (tl === null) return;
    for (let jumps = 0; ; jumps++) {
      const dest = this.runEvents(tl, out);
      if (dest === null) return;
      if (dest < 0 || dest >= tl.frames || !Number.isInteger(dest)) {
        this.playing = false;
        if (!this.warned) {
          this.warned = true;
          this.warn?.(
            `goto fuera de rango (${dest}) en una línea de ${tl.frames} frames`,
          );
        }
        return;
      }
      this.frame = dest;
      if (jumps + 1 >= MAX_GOTO_CHAIN) {
        // Se ejecuta el destino una última vez y se corta la cadena.
        this.runEvents(tl, out);
        return;
      }
    }
  }

  /** Devuelve el destino del último `goto` del frame, o `null` si no hubo ninguno. */
  private runEvents(tl: PlayableTimeline, out: AnimOutEvent[]): number | null {
    // Sin eventos (los objetos compuestos de T10): nada que ejecutar. Ahorra la `Map` y el
    // cierre por frame cuando el primer `advance` recorre minutos de reloj.
    if (tl.events.length === 0) return null;
    const f = this.frame;
    const draws = new Map<number, number>();
    const roll = (draw: number, n: number): number => {
      let r = draws.get(draw);
      if (r === undefined) {
        r = Math.floor(this.rng() * n);
        draws.set(draw, r);
      }
      return r;
    };
    let dest: number | null = null;
    for (const e of tl.events) {
      if (e.f !== f) continue;
      if (e.cond !== undefined && !this.holds(e.cond, roll)) continue;
      switch (e.type) {
        case "sound":
          out.push({ type: "sound", id: e.id, frame: f });
          break;
        case "end":
          if (!this.loop) out.push({ type: "end", frame: f });
          break;
        case "anim":
          this.onAnim(e);
          break;
        case "stop":
          this.playing = false;
          break;
        case "play":
          this.playing = true;
          break;
        case "goto": {
          // Sin `draw` la tirada es propia de este evento (clave negativa única).
          const r =
            e.span !== undefined
              ? roll(e.draw ?? -(1 + draws.size), e.span)
              : 0;
          dest = e.frame + r;
          this.playing = e.play;
          break;
        }
      }
    }
    return dest;
  }

  private onAnim(e: Extract<TimelineEvent, { type: "anim" }>): void {
    if (this.loop) {
      // Bucle forzado: no cambia de animación, solo recuerda cuál era la actual.
      this.lastAnim = this.name;
      return;
    }
    if (this.switchRequest === null) {
      this.switchRequest = {
        anim: e.name,
        atMs: this.startMs + ((this.elapsed + 1) * 1000) / ANIM_FPS,
      };
    }
  }

  private holds(
    cond: Cond,
    roll: (draw: number, n: number) => number,
  ): boolean {
    return cond.every((atom) => this.atomHolds(atom, roll));
  }

  private atomHolds(
    atom: CondAtom,
    roll: (draw: number, n: number) => number,
  ): boolean {
    let value: boolean;
    switch (atom.k) {
      case "lastAnim":
        value = this.lastAnim === atom.eq;
        break;
      case "random": {
        const r = roll(atom.draw, atom.n);
        value =
          atom.op === "=="
            ? r === atom.v
            : atom.op === "<"
              ? r < atom.v
              : r > atom.v;
        break;
      }
      case "opaque":
        value = false;
        break;
    }
    return atom.not === true ? !value : value;
  }
}

/** PRNG mulberry32 (el mismo que `packages/protocol/test/never-throws.test.ts`). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
