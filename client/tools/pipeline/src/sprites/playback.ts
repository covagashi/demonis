/**
 * Simulación de la reproducción de una animación en el escenario por defecto (README §8-9):
 * cabezas lectoras de la línea de tiempo y de cada instancia de sublínea, eventos con sus
 * condiciones, `goto`, `stop`, `play` y bucle. La usa el modo horneado (T5) para grabar ticks.
 *
 * Escenario por defecto: `lastAnimation` indefinido, todas las tiradas `random` valen 0, los
 * átomos `opaque` valen falso y el bucle forzado está apagado.
 */
import {
  BAKE_MAX_TICKS,
  type BakedEvent,
  type CondAtom,
  MAX_GOTO_CHAIN,
  type TimelineEvent,
} from "./types";

export interface SimTimeline {
  /** frames alcanzables */
  frames: number;
  deadFrames: number;
  /** eventos por frame, en orden */
  events: ReadonlyMap<number, readonly TimelineEvent[]>;
  /** instancias de sublínea de tiempo colocadas en el frame */
  subsAt(f: number): readonly { d: string; sub: number; i: number }[];
}

/** Valor de un átomo en el escenario por defecto. */
export function atomHolds(a: CondAtom): boolean {
  let v: boolean;
  switch (a.k) {
    case "lastAnim":
      v = false; // lastAnimation === undefined
      break;
    case "random":
      v = a.op === "==" ? 0 === a.v : a.op === "<" ? 0 < a.v : 0 > a.v;
      break;
    default:
      v = false; // opaque
  }
  return a.not ? !v : v;
}

export function condHolds(cond: readonly CondAtom[] | undefined): boolean {
  return cond === undefined || cond.every(atomHolds);
}

interface Head {
  f: number;
  playing: boolean;
}

/** Estado de una instancia de sublínea de tiempo. */
interface Instance {
  sub: number;
  head: Head;
}

export interface SimTick {
  /** frame de la raíz dibujado */
  f: number;
  /** claves de instancias borradas (`removeMovieClip`) que el frame de su padre aún coloca */
  hidden: string[];
  /** frame dibujado de cada instancia de sublínea viva, por ruta (`d|sub|i` anidada con `/`) */
  subs: Map<string, number>;
  /** sound, end y anim disparados en este tick */
  events: BakedEvent[];
}

export interface SimOptions {
  /** perfil de hechizo (sprint 09): modela `removeMovieClip` y corta al borrar el efecto */
  spell?: boolean;
}

export interface SimResult {
  ticks: SimTick[];
  /** el efecto se borró a sí mismo (`removeMovieClip` sobre el contenedor) en el último tick */
  removed?: boolean;
  /** tick al que se vuelve tras el último; null = termina con `anim` */
  loopFrom: number | null;
  next: string | null;
  /** se cortó por el límite de ticks */
  capped: boolean;
}

/** Contexto de los `removeMovieClip` (solo hechizos). */
interface RemoveCtx {
  /** profundidad de anidamiento de la línea de tiempo que ejecuta (0 = raíz de la reproducción) */
  level: number;
  /** claves de las instancias antepasadas, de la más externa a la que ejecuta */
  chain: readonly string[];
  onRemove: (
    level: number,
    chain: readonly string[],
    up: number | null,
  ) => void;
}

/** Un tick de una línea de tiempo: avanza la cabeza y ejecuta los eventos del frame final. */
function stepTimeline(
  tl: SimTimeline,
  head: Head,
  first: boolean,
  tick: number,
  out: BakedEvent[],
  rm?: RemoveCtx,
): string | null {
  let anim: string | null = null;
  if (!first && head.playing && tl.frames + tl.deadFrames > 1) {
    head.f += 1;
    if (head.f >= tl.frames) head.f = 0;
  }
  if (!first && !head.playing) return null;
  // hechizos (sprint 09 T5): un clip de un solo frame no vuelve a entrar en su frame, así que su
  // código no se repite (sin esto, `SOMA.playSound` de una raíz de un frame sonaba en cada tick).
  // Solo con el perfil de hechizo, para no cambiar la salida de sprites (backlog).
  if (!first && rm !== undefined && tl.frames + tl.deadFrames <= 1) return null;
  for (let jumps = 0; jumps <= MAX_GOTO_CHAIN; jumps++) {
    let pending: { frame: number; play: boolean } | null = null;
    for (const ev of tl.events.get(head.f) ?? []) {
      if (!condHolds(ev.cond)) continue;
      switch (ev.type) {
        case "sound":
          out.push({ f: tick, type: "sound", id: ev.id });
          break;
        case "end":
          out.push({ f: tick, type: "end" });
          break;
        case "remove":
          rm?.onRemove(rm.level, rm.chain, ev.up);
          break;
        case "anim":
          anim ??= ev.name;
          out.push({ f: tick, type: "anim", name: ev.name });
          break;
        case "stop":
          head.playing = false;
          break;
        case "play":
          head.playing = true;
          break;
        case "goto":
          pending = { frame: ev.frame, play: ev.play };
          break;
      }
    }
    if (!pending) break;
    head.f = Math.min(pending.frame, tl.frames - 1);
    head.playing = pending.play;
  }
  return anim;
}

/** Firma del estado completo tras un tick. */
function signature(
  root: Head,
  instances: ReadonlyMap<string, Instance>,
): string {
  const parts = [`${root.f}${root.playing ? "p" : "s"}`];
  for (const k of [...instances.keys()].sort()) {
    const i = instances.get(k) as Instance;
    parts.push(`${k}=${i.head.f}${i.head.playing ? "p" : "s"}`);
  }
  return parts.join(",");
}

export function simulate(
  root: SimTimeline,
  subs: ReadonlyMap<number, SimTimeline>,
  maxTicks: number = BAKE_MAX_TICKS,
  opts: SimOptions = {},
): SimResult {
  const ticks: SimTick[] = [];
  const rootHead: Head = { f: 0, playing: true };
  let instances = new Map<string, Instance>();
  const seen = new Map<string, number>();
  let loopFrom: number | null = null;
  let next: string | null = null;
  let capped = false;
  // hechizos: instancias borradas con `removeMovieClip` (no se dibujan ni avanzan más)
  const removedKeys = new Set<string>();

  for (let t = 0; t < maxTicks; t++) {
    const events: BakedEvent[] = [];
    let effectRemoved = false;
    const removedNow = new Set<string>();
    const onRemove = (
      level: number,
      chain: readonly string[],
      up: number | null,
    ): void => {
      if (up === null) {
        events.push({ f: t, type: "remove", scope: "clip" });
        return;
      }
      // el clip borrado está `up` niveles por encima del que ejecuta; en el nivel 0 (o por
      // encima) es la propia reproducción, es decir, el efecto entero
      if (level - up <= 0) {
        events.push({ f: t, type: "remove", scope: "effect" });
        effectRemoved = true;
        return;
      }
      events.push({ f: t, type: "remove", scope: "clip" });
      const key = chain[level - up - 1] as string;
      removedKeys.add(key);
      removedNow.add(key);
    };
    const rootRm: RemoveCtx | undefined = opts.spell
      ? { level: 0, chain: [], onRemove }
      : undefined;
    let anim = stepTimeline(root, rootHead, t === 0, t, events, rootRm);
    const hidden: string[] = [];
    // instancias: las que el frame dibujado coloca; se conservan las que ya existían
    const nextInstances = new Map<string, Instance>();
    const drawn = new Map<string, number>();
    const visit = (
      tl: SimTimeline,
      head: Head,
      prefix: string,
      parentFrameF: number,
      chain: readonly string[],
    ): void => {
      void parentFrameF;
      for (const s of tl.subsAt(head.f)) {
        const key = `${prefix}${s.d}|${s.sub}|${s.i}`;
        const stl = subs.get(s.sub);
        if (!stl) continue;
        if (removedKeys.has(key)) {
          hidden.push(key);
          continue;
        }
        const prev = instances.get(key);
        const inst: Instance = prev ?? {
          sub: s.sub,
          head: { f: 0, playing: true },
        };
        const fresh = prev === undefined;
        const here = [...chain, key];
        const a = stepTimeline(
          stl,
          inst.head,
          fresh,
          t,
          events,
          opts.spell
            ? { level: here.length, chain: here, onRemove }
            : undefined,
        );
        anim ??= a;
        nextInstances.set(key, inst);
        drawn.set(key, inst.head.f);
        visit(stl, inst.head, `${key}/`, inst.head.f, here);
      }
    };
    visit(root, rootHead, "", rootHead.f, []);
    // lo borrado en este tick no llega a dibujarse (Flash borra antes de pintar)
    for (const rk of removedNow) {
      for (const k of [...nextInstances.keys()]) {
        if (k === rk || k.startsWith(`${rk}/`)) {
          nextInstances.delete(k);
          drawn.delete(k);
        }
      }
      hidden.push(rk);
    }
    instances = nextInstances;
    ticks.push({ f: rootHead.f, subs: drawn, events, hidden });
    if (effectRemoved) {
      return {
        ticks,
        loopFrom: null,
        next: null,
        capped: false,
        removed: true,
      };
    }
    // en un hechizo `applyAnim` no cambia de símbolo: la reproducción sigue
    if (anim !== null && !opts.spell) {
      next = anim;
      break;
    }
    const sig = signature(rootHead, instances);
    const at = seen.get(sig);
    if (at !== undefined) {
      // el estado repite: el tick actual es igual al `at`; se descarta y se vuelve a `at`
      ticks.pop();
      loopFrom = at;
      break;
    }
    seen.set(sig, t);
    if (t === maxTicks - 1) {
      capped = true;
      loopFrom = 0;
    }
  }
  return { ticks, loopFrom, next, capped };
}

/** Adaptador desde el modelo aplanado y analizado (T2/T3). */
export function simTimelineOf(m: {
  flat: {
    frames: readonly (readonly {
      kind: string;
      d: string;
      charId: number;
      inst: number;
    }[])[];
  };
  analysis: {
    frames: number;
    deadFrames: number;
    events: readonly TimelineEvent[];
  };
}): SimTimeline {
  const events = new Map<number, TimelineEvent[]>();
  for (const e of m.analysis.events) {
    const l = events.get(e.f) ?? [];
    l.push(e);
    events.set(e.f, l);
  }
  // se calcula de una vez: así la simulación no retiene las pistas aplanadas
  const subsByFrame = new Map<
    number,
    { d: string; sub: number; i: number }[]
  >();
  m.flat.frames.forEach((fr, f) => {
    const subs = fr
      .filter((p) => p.kind === "sub")
      .map((p) => ({ d: p.d, sub: p.charId, i: p.inst }));
    if (subs.length > 0) subsByFrame.set(f, subs);
  });
  const none: { d: string; sub: number; i: number }[] = [];
  return {
    frames: m.analysis.frames,
    deadFrames: m.analysis.deadFrames,
    events,
    subsAt: (f: number) => subsByFrame.get(f) ?? none,
  };
}
