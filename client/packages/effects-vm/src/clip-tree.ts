/**
 * Árbol de clips abstracto: objetos de AS, clips (MovieClip), hojas (formas, morph, texto) y el
 * recorrido de pintado. Sin DOM: solo estructuras y matrices.
 */
import type {
  ClipEventIR,
  Cx8,
  EffectProgram,
  FunctionIR,
  Matrix6,
  SpriteIR,
} from "./ir";
import { cxMul, ident, isIdentityCx, mul } from "./math";
import type { VisibleClip } from "./types";

/** Valor de AS. `undefined` y `null` son distintos, como en AVM1. */
export type Value = undefined | null | boolean | number | string | AsObj;

/** Las colocaciones de las líneas de tiempo vienen con la profundidad desplazada por este sesgo. */
export const TIMELINE_DEPTH_BIAS = 16384;

export class AsObj {
  readonly props = new Map<string, Value>();
  proto: AsObj | null = null;
}

export interface Scope {
  obj: AsObj;
  local: boolean;
  next: Scope | null;
}

export type NativeFn = (self: Value, args: Value[]) => Value;

export class AsFunc extends AsObj {
  constructor(
    readonly native: NativeFn | null,
    readonly def: FunctionIR | null = null,
    readonly scope: Scope | null = null,
    readonly defTarget: Clip | null = null,
  ) {
    super();
  }
}

export interface Leaf {
  kind: "leaf";
  charId: number;
  depth: number;
  pid: number | null;
  m: Matrix6;
  cx: Cx8 | null;
  ratio: number;
  clipDepth: number;
  parent: Clip;
}

/** Transformación descompuesta (escala, rotación, sesgo) para `_xscale`, `_yscale` y `_rotation`. */
export interface Decomp {
  xs: number;
  ys: number;
  rot: number;
  skew: number;
}

export class Clip extends AsObj {
  readonly kind = "clip" as const;
  children: (Clip | Leaf)[] = [];
  /** frame actual 0-based; -1 antes de entrar */
  frame = -1;
  playing = true;
  removed = false;
  /** el código tocó la transformación: las etiquetas `modify` ya no la cambian */
  scripted = false;
  visible = true;
  m: Matrix6 = ident();
  cx: Cx8 | null = null;
  dec: Decomp | null = null;
  clipDepth = 0;
  events: ClipEventIR[] = [];
  constructor(
    readonly def: SpriteIR | null,
    readonly charId: number,
    public parent: Clip | null,
    public depth: number,
    public name: string,
    public pid: number | null,
  ) {
    super();
  }
}

export type Node = Clip | Leaf;

/** Padre visible para el código: el escenario (`_level0`) no cuenta. */
export function visibleParent(c: Clip): Clip | undefined {
  return c.parent?.parent ? c.parent : undefined;
}

/** Inserta por profundidad (el nuevo va detrás de los que tienen la misma). */
export function insertNode(parent: Clip, n: Node): void {
  const i = parent.children.findIndex((c) => c.depth > n.depth);
  if (i < 0) parent.children.push(n);
  else parent.children.splice(i, 0, n);
}

/** Ruta con barras como `_target` (`/eff1/mc/minifeux2`). */
export function targetPath(c: Clip): string {
  const parts: string[] = [];
  for (let x: Clip | null = c; x?.parent; x = x.parent) parts.unshift(x.name);
  return `/${parts.join("/")}`;
}

/**
 * Hojas visibles en orden de pintado (de atrás adelante) con su matriz de mundo, su color y sus
 * máscaras. Una máscara de Flash (`clipDepth`) tapa a los hermanos con profundidad hasta
 * `clipDepth`: sus hojas salen con `mask: n` (no se pintan) y las tapadas con `masks`.
 */
export function renderLeaves(
  root: Clip,
  holder: Clip,
  leaves: EffectProgram["leaves"],
): VisibleClip[] {
  const out: VisibleClip[] = [];
  if (!holder.visible || root.removed) return out;
  let maskSeq = 0;
  const walk = (
    n: Node,
    world: Matrix6,
    cx: Cx8 | null,
    masks: number[],
    asMask: number | null,
  ): void => {
    if (n.kind === "leaf") {
      const v: VisibleClip = {
        piece:
          leaves[String(n.charId)]?.kind === "morph"
            ? `${n.charId}r${n.ratio}`
            : String(n.charId),
        m: mul(world, n.m),
      };
      const c = cxMul(cx, n.cx);
      if (c && !isIdentityCx(c)) v.cx = c;
      if (asMask !== null) v.mask = asMask;
      if (masks.length) v.masks = masks;
      out.push(v);
      return;
    }
    if (!n.visible) return;
    const w = mul(world, n.m);
    const c = cxMul(cx, n.cx);
    const active: { id: number; upTo: number }[] = [];
    for (const ch of n.children) {
      for (let i = active.length - 1; i >= 0; i--) {
        const a = active[i];
        if (a && ch.depth > a.upTo) active.splice(i, 1);
      }
      if (ch.clipDepth > 0) {
        const id = maskSeq++;
        walk(ch, w, null, masks, id);
        active.push({ id, upTo: ch.clipDepth - TIMELINE_DEPTH_BIAS });
        continue;
      }
      walk(
        ch,
        w,
        c,
        active.length ? [...masks, ...active.map((a) => a.id)] : masks,
        asMask,
      );
    }
  };
  walk(root, ident(), holder.cx, [], null);
  return out;
}

/** Límites [xmin, xmax, ymin, ymax] de un nodo en el espacio `m` (para `_width` y `_height`). */
export function nodeBounds(
  n: Node,
  m: Matrix6,
  leaves: EffectProgram["leaves"],
): [number, number, number, number] | null {
  if (n.kind === "leaf") {
    const l = leaves[String(n.charId)];
    if (!l) return null;
    const mm = mul(m, n.m);
    const [x0, x1, y0, y1] = l.bounds;
    const pts = [
      [x0, y0],
      [x1, y0],
      [x0, y1],
      [x1, y1],
    ].map(([x = 0, y = 0]) => [
      mm[0] * x + mm[2] * y + mm[4],
      mm[1] * x + mm[3] * y + mm[5],
    ]);
    const xs = pts.map((p) => p[0] ?? 0);
    const ys = pts.map((p) => p[1] ?? 0);
    return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  }
  const mm = mul(m, n.m);
  let r: [number, number, number, number] | null = null;
  for (const ch of n.children) {
    const b = nodeBounds(ch, mm, leaves);
    if (!b) continue;
    r = r
      ? [
          Math.min(r[0], b[0]),
          Math.max(r[1], b[1]),
          Math.min(r[2], b[2]),
          Math.max(r[3], b[3]),
        ]
      : b;
  }
  return r;
}
