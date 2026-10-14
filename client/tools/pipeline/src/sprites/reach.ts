/** T3: scripts de frame, eventos, condiciones y alcanzabilidad (README §6). */
import { allActions } from "../avm1/calls";
import type { PlaceRecord, SpriteDef, SwfFile } from "../swf/types";
import {
  decodeOps,
  type Effect,
  type LinearCall,
  linearCalls,
  runScript,
  type ScriptPath,
  type ScriptResult,
} from "./script";
import {
  type CondAtom,
  type FlatTimeline,
  MAX_PATHS_PER_FRAME,
  type SpecialReason,
  type SpriteWarning,
  type TimelineAnalysis,
  type TimelineEvent,
  type TimelineEventInternal,
} from "./types";

export interface ReachOptions {
  /** la línea de tiempo es hija directa del export: `_parent.lastAnimation` existe */
  parentIsExport: boolean;
  /** perfil de hechizo (sprint 09): `end`/`remove` como eventos y anclas sin `script` */
  spell?: boolean;
  /** ruta relativa a RC, para los avisos */
  file: string;
}

/** Claves de `callKey` que producen eventos de temporización (sonido, impacto, cambio de animación). */
export const EVENT_KEYS: ReadonlySet<string> = new Set([
  "SOMA.playSound",
  "GAC.applyEnd",
  "GAC.applyAnim",
  "_global.GAC.applyEnd",
  "_global.GAC.applyAnim",
]);

/** `callKey` de los eventos propios de los hechizos: `this.end` y `<x>.removeMovieClip`. */
export function isSpellEventKey(key: string): boolean {
  return key === "this.end" || /(^|.)removeMovieClip$/.test(key);
}

/** Camino combinado de todos los `DoAction` de un frame. */
export interface FramePath {
  cond: CondAtom[];
  effects: (Effect & { body: number })[];
}

export interface FrameInfo {
  paths: FramePath[];
  /** sitios lineales de eventos de cada cuerpo: `${body}:${off}` */
  linearSites: string[];
  /** sitios alcanzados por algún camino */
  reached: Set<string>;
  reasons: Set<SpecialReason>;
  missingLabels: string[];
}

function sameAtom(a: CondAtom, b: CondAtom): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function mergeCond(a: CondAtom[], b: CondAtom[]): CondAtom[] | null {
  let out = a;
  for (const atom of b) {
    if (out.some((c) => sameAtom(c, atom))) continue;
    const flipped = { ...atom } as CondAtom & { not?: true };
    if (flipped.not) delete flipped.not;
    else flipped.not = true;
    if (out.some((c) => sameAtom(c, flipped))) return null;
    out = [...out, atom];
  }
  return out;
}

function spriteDefOf(swf: SwfFile, id: number): SpriteDef | undefined {
  if (id === 0) return swf.root;
  const ch = swf.characters.get(id);
  return ch?.kind === "sprite" ? ch.sprite : undefined;
}

const scriptCache = new WeakMap<Uint8Array, Map<string, ScriptResult>>();

/** Resultado de `runScript` con caché por cuerpo y contexto. */
export function runScriptCached(
  body: Uint8Array,
  parentIsExport: boolean,
  labels: ReadonlyMap<string, number>,
  spell = false,
): ScriptResult {
  let m = scriptCache.get(body);
  if (!m) {
    m = new Map();
    scriptCache.set(body, m);
  }
  const key = `${parentIsExport ? 1 : 0}${spell ? "s" : ""}|${[...labels].map((l) => l.join("=")).join(",")}`;
  let r = m.get(key);
  if (!r) {
    r = runScript(body, {
      parentIsExport,
      labels,
      ...(spell ? { spell } : {}),
    });
    m.set(key, r);
  }
  return r;
}

/** Sitios lineales de eventos de un cuerpo de acción: `${off}`. */
export function linearEventSites(
  body: Uint8Array,
  spell = false,
): LinearCall[] {
  let calls: LinearCall[];
  try {
    calls = linearCalls(decodeOps(body));
  } catch {
    return [];
  }
  return calls.filter(
    (c) =>
      c.key !== null &&
      (EVENT_KEYS.has(c.key) || (spell && isSpellEventKey(c.key))),
  );
}

/**
 * Análisis de un frame de un sprite (todos sus `DoAction` en orden, producto de caminos).
 * `labels` = etiqueta -> frame de la línea de tiempo.
 */
export function analyzeFrame(
  bodies: readonly Uint8Array[],
  labels: ReadonlyMap<string, number>,
  parentIsExport: boolean,
  spell = false,
): FrameInfo {
  const info: FrameInfo = {
    paths: [{ cond: [], effects: [] }],
    linearSites: [],
    reached: new Set(),
    reasons: new Set(),
    missingLabels: [],
  };
  bodies.forEach((body, bi) => {
    for (const c of linearEventSites(body, spell))
      info.linearSites.push(`${bi}:${c.off}`);
    const r = runScriptCached(body, parentIsExport, labels, spell);
    for (const off of r.reached) info.reached.add(`${bi}:${off}`);
    for (const x of r.reasons) info.reasons.add(x);
    info.missingLabels.push(...r.missingLabels);
    const next: FramePath[] = [];
    for (const p of info.paths) {
      for (const q of r.paths as ScriptPath[]) {
        const cond = mergeCond(p.cond, q.cond);
        if (cond === null) continue;
        next.push({
          cond,
          effects: [
            ...p.effects,
            ...q.effects.map((e) => ({ ...e, body: bi })),
          ],
        });
        if (next.length >= MAX_PATHS_PER_FRAME) break;
      }
      if (next.length >= MAX_PATHS_PER_FRAME) {
        info.reasons.add("pathLimit");
        break;
      }
    }
    info.paths = next.length > 0 ? next : [{ cond: [], effects: [] }];
  });
  return info;
}

function labelMap(flat: FlatTimeline): Map<string, number> {
  const m = new Map<string, number>();
  for (const [f, l] of [...flat.labels].sort((a, b) => a[0] - b[0])) {
    if (!m.has(l)) m.set(l, f);
  }
  return m;
}

/** Efectos de temporización de un camino como eventos de meta (sin `cond`). */
function toEvent(
  f: number,
  e: Effect,
): (TimelineEvent & { off: number }) | undefined {
  switch (e.k) {
    case "sound":
      return { f, type: "sound", id: e.id, off: e.off };
    case "end":
      return { f, type: "end", off: e.off };
    case "remove":
      return { f, type: "remove", up: e.up, off: e.off };
    case "anim":
      return { f, type: "anim", name: e.name, off: e.off };
    case "stop":
      return { f, type: "stop", off: e.off };
    case "play":
      return { f, type: "play", off: e.off };
    case "goto":
      return {
        f,
        type: "goto",
        frame: e.frame,
        ...(e.label !== undefined ? { label: e.label } : {}),
        play: e.play,
        ...(e.span !== undefined ? { span: e.span } : {}),
        ...(e.draw !== undefined ? { draw: e.draw } : {}),
        off: e.off,
      };
    default:
      return undefined;
  }
}

/**
 * Eventos de un frame (README §6.1): un sitio que alcanzan todos los caminos con el mismo
 * contenido se publica una vez sin `cond`; si no, una entrada por contenido y camino.
 */
function frameEvents(
  f: number,
  spriteId: number,
  info: FrameInfo,
): TimelineEventInternal[] {
  type Raw = { ev: TimelineEvent; body: number; off: number; paths: number[] };
  const groups = new Map<string, Raw>();
  info.paths.forEach((p, pi) => {
    for (const e of p.effects) {
      const ev = toEvent(f, e);
      if (!ev) continue;
      const { off, ...rest } = ev as TimelineEvent & { off: number };
      const key = `${e.body}:${off}:${JSON.stringify(rest)}`;
      const g = groups.get(key) ?? {
        ev: rest as TimelineEvent,
        body: e.body,
        off,
        paths: [],
      };
      if (!g.paths.includes(pi)) g.paths.push(pi);
      groups.set(key, g);
    }
  });
  const out: { ev: TimelineEventInternal; order: [number, number, number] }[] =
    [];
  for (const g of groups.values()) {
    const site = `${spriteId}:${f}:${g.body}:${g.off}`;
    if (g.paths.length === info.paths.length) {
      out.push({ ev: { ...g.ev, site }, order: [g.body, g.off, 0] });
      continue;
    }
    const seen = new Set<string>();
    for (const pi of g.paths) {
      const cond = (info.paths[pi] as FramePath).cond;
      const k = JSON.stringify(cond);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({
        ev: {
          ...g.ev,
          ...(cond.length > 0
            ? { cond: cond as [CondAtom, ...CondAtom[]] }
            : {}),
          site,
        },
        order: [g.body, g.off, pi + 1],
      });
    }
  }
  out.sort(
    (a, b) =>
      a.order[0] - b.order[0] ||
      a.order[1] - b.order[1] ||
      a.order[2] - b.order[2],
  );
  return out.map((o) => o.ev);
}

export function analyzeTimeline(
  swf: SwfFile,
  flat: FlatTimeline,
  opts: ReachOptions,
): TimelineAnalysis {
  const sprite = spriteDefOf(swf, flat.timelineId);
  const n = flat.frameCount;
  const labels = labelMap(flat);
  const infos: FrameInfo[] = [];
  for (let f = 0; f < n; f++) {
    infos.push(
      analyzeFrame(
        sprite?.frameActions.get(f) ?? [],
        labels,
        opts.parentIsExport,
        opts.spell === true,
      ),
    );
  }

  // alcanzabilidad: estado (frame, reproduciendo)
  const seen = new Set<string>();
  const visited = new Set<number>();
  const work: [number, boolean][] = [[0, true]];
  while (work.length > 0) {
    const [f, playing] = work.pop() as [number, boolean];
    const key = `${f}:${playing ? 1 : 0}`;
    if (seen.has(key) || f < 0 || f >= n) continue;
    seen.add(key);
    visited.add(f);
    for (const p of (infos[f] as FrameInfo).paths) {
      let play = playing;
      let jump: Extract<Effect, { k: "goto" }> | undefined;
      let anim = false;
      for (const e of p.effects) {
        if (e.k === "stop") play = false;
        else if (e.k === "play") play = true;
        else if (e.k === "goto") {
          jump = e;
          play = e.play;
        } else if (e.k === "anim") anim = true;
      }
      if (anim) continue;
      if (jump) {
        const span = jump.span ?? 1;
        for (let r = 0; r < span; r++) work.push([jump.frame + r, play]);
      } else if (play && n > 1) {
        work.push([f + 1 < n ? f + 1 : 0, true]);
      }
    }
  }
  const frames = visited.size === 0 ? 1 : Math.max(...visited) + 1;
  const deadFrames = n - frames;

  const warnings: SpriteWarning[] = [];
  const reasons = new Set<SpecialReason>();
  const events: TimelineEventInternal[] = [];
  const deadEventSites: string[] = [];
  const spriteId = flat.timelineId;
  for (let f = 0; f < n; f++) {
    const info = infos[f] as FrameInfo;
    if (f >= frames) {
      for (const s of info.linearSites)
        deadEventSites.push(`${spriteId}:${f}:${s}`);
      continue;
    }
    for (const r of info.reasons) reasons.add(r);
    for (const l of info.missingLabels) {
      warnings.push({
        code: "labelMissing",
        file: opts.file,
        detail: `timeline ${spriteId} frame ${f}: etiqueta ${l} inexistente`,
      });
    }
    for (const s of info.linearSites) {
      if (!info.reached.has(s)) deadEventSites.push(`${spriteId}:${f}:${s}`);
    }
    for (const ev of frameEvents(f, spriteId, info)) {
      if (ev.type === "goto") {
        const last = ev.frame + (ev.span ?? 1) - 1;
        if (last >= frames) {
          warnings.push({
            code: "gotoOutOfRange",
            file: opts.file,
            detail: `timeline ${spriteId} frame ${f}: goto a ${ev.frame}+${ev.span ?? 1} fuera de ${frames}`,
          });
          continue;
        }
      }
      events.push(ev);
    }
  }
  // `events` queda ordenado por f (el bucle va en orden) y dentro del frame por sitio
  const loops: Record<string, number> = {};
  for (const [l, f] of labels) if (f < frames) loops[l] = f;
  const lastAnim = events.find(
    (e) => e.type === "anim" && e.f === frames - 1 && e.cond === undefined,
  );
  return {
    frames,
    deadFrames,
    loops,
    next: lastAnim && lastAnim.type === "anim" ? lastAnim.name : null,
    events,
    deadEventSites,
    specialReasons: reasons,
    warnings,
  };
}

/**
 * Sitios de `playSound`/`applyEnd`/`applyAnim` que no cuelgan de ninguna
 * línea de tiempo publicada (sprites huérfanos y acciones de clip), para el
 * test 9.6. `published` = ids de las líneas de tiempo publicadas.
 */
export function orphanEventSites(
  swf: SwfFile,
  published: ReadonlySet<number>,
  spell = false,
): string[] {
  const out: string[] = [];
  const nth = new Map<string, number>();
  for (const blk of allActions(swf)) {
    const w0 = blk.where;
    const k = nth.get(w0) ?? 0;
    nth.set(w0, k + 1);
    const w = k === 0 ? w0 : `${w0}#${k}`;
    let skip = false;
    const m = /^sprite(\d+)\/f\d+$/.exec(w0);
    if (m && published.has(Number(m[1]))) skip = true;
    if (/^root\/f\d+$/.test(w0) && published.has(0)) skip = true;
    if (skip) continue;
    for (const c of linearEventSites(blk.body, spell))
      out.push(`${w}:${c.off}`);
  }
  return out;
}

/** Se espera que `analyzeTimeline` se llame sobre ids de sprite reales; ayuda a los tests. */
export function spriteFrameBodies(
  swf: SwfFile,
  id: number,
  f: number,
): readonly Uint8Array[] {
  return spriteDefOf(swf, id)?.frameActions.get(f) ?? [];
}

export type { PlaceRecord };

/**
 * Motivos `clipAction` del fichero: acciones `onClipEvent` con efectos (SetProperty, SetVariable,
 * SetMember, RandomNumber, saltos). Se evalúan todas las del fichero.
 */
export function clipActionReasons(
  swf: SwfFile,
  /** solo estas líneas de tiempo (ids de sprite); sin ella, el SWF entero con su raíz */
  only?: ReadonlySet<number>,
): Set<SpecialReason> {
  const out = new Set<SpecialReason>();
  const EFFECT_OPS = new Set([
    "SetProperty",
    "SetVariable",
    "SetMember",
    "RandomNumber",
    "GotoFrame",
    "GoToLabel",
    "GotoFrame2",
    "CallMethod",
    "CallFunction",
  ]);
  const scan = (clips: Map<number, Map<number, { body: Uint8Array }[]>>) => {
    for (const byDepth of clips.values()) {
      for (const evs of byDepth.values()) {
        for (const ev of evs) {
          try {
            if (decodeOps(ev.body).some((o) => EFFECT_OPS.has(o.name))) {
              out.add("clipAction");
              return;
            }
          } catch {
            out.add("clipAction");
            return;
          }
        }
      }
    }
  };
  if (only === undefined) scan(swf.root.clipActions);
  for (const [id, ch] of swf.characters) {
    if (only !== undefined && !only.has(id)) continue;
    if (ch.kind === "sprite") scan(ch.sprite.clipActions);
    if (out.has("clipAction")) break;
  }
  return out;
}
