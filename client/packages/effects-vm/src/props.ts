/**
 * Propiedades de los clips: las de display (`_x`, `_alpha`, `_rotation`...) y el acceso a miembros
 * (propias, de display, hijos por nombre y `MovieClip.prototype`). Semántica de ADR 0001,
 * "Propiedades de display": `_x/_y` se truncan a twips, escala y rotación se guardan descompuestas,
 * `_alpha` va en 8.8 y un valor NaN o `undefined` se ignora.
 */
import {
  AsObj,
  Clip,
  type Decomp,
  type Node,
  nodeBounds,
  targetPath,
  type Value,
  visibleParent,
} from "./clip-tree";
import type { Convert } from "./convert";
import type { Cx8, EffectProgram } from "./ir";
import { ident } from "./math";

export const DISPLAY_PROPS = [
  "_x",
  "_y",
  "_xscale",
  "_yscale",
  "_currentframe",
  "_totalframes",
  "_alpha",
  "_visible",
  "_width",
  "_height",
  "_rotation",
  "_target",
  "_framesloaded",
  "_name",
  "_droptarget",
  "_url",
  "_highquality",
  "_focusrect",
  "_soundbuftime",
  "_quality",
  "_xmouse",
  "_ymouse",
] as const;
export const DISPLAY_INDEX = new Map<string, number>(
  DISPLAY_PROPS.map((n, i) => [n, i]),
);

export interface PropEnv {
  conv: Convert;
  leaves: EffectProgram["leaves"];
  warn(code: string): void;
}

export function childByName(
  conv: Convert,
  c: Clip,
  name: string,
): Node | undefined {
  const k = conv.key(name);
  for (const ch of c.children)
    if (ch.kind === "clip" && conv.key(ch.name) === k) return ch;
  return undefined;
}

function decomp(c: Clip): Decomp {
  if (!c.dec) {
    const [a, b, cc, d] = c.m;
    const rx = Math.atan2(b, a);
    const ry = Math.atan2(-cc, d);
    c.dec = {
      xs: Math.sqrt(a * a + b * b),
      ys: Math.sqrt(cc * cc + d * d),
      rot: rx,
      skew: ry - rx,
    };
  }
  return c.dec;
}

function recompose(c: Clip): void {
  const d = decomp(c);
  const rx = d.rot;
  const ry = d.rot + d.skew;
  c.m = [
    d.xs * Math.cos(rx),
    d.xs * Math.sin(rx),
    -d.ys * Math.sin(ry),
    d.ys * Math.cos(ry),
    c.m[4],
    c.m[5],
  ];
}

/** Rotación en grados normalizada a [-180, 180]. */
function normDeg(v: number): number {
  let deg = v % 360;
  if (deg > 180) deg -= 360;
  else if (deg < -180) deg += 360;
  return deg;
}

export function getDisplay(env: PropEnv, c: Clip, i: number): Value {
  switch (i) {
    case 0:
      return c.m[4];
    case 1:
      return c.m[5];
    case 2:
      return decomp(c).xs * 100;
    case 3:
      return decomp(c).ys * 100;
    case 4:
      return c.frame + 1;
    case 5:
    case 12:
      return c.def ? c.def.frames : 1;
    case 6:
      return (c.cx ? c.cx[3] : 1) * 100;
    case 7:
      return c.visible;
    case 8:
    case 9: {
      const b = nodeBounds(c, ident(), env.leaves);
      if (!b) return 0;
      return i === 8 ? b[1] - b[0] : b[3] - b[2];
    }
    case 10:
      return normDeg((decomp(c).rot * 180) / Math.PI);
    case 11:
      return targetPath(c);
    case 13:
      return c.name;
    default:
      env.warn(`getProperty${i}`);
      return undefined;
  }
}

/** Propiedad de display; NaN y `undefined` se ignoran (como Flash). */
export function setDisplay(env: PropEnv, c: Clip, i: number, raw: Value): void {
  if (i === 13) {
    c.name = env.conv.toStr(raw);
    return;
  }
  if (raw === undefined || raw === null) return;
  const v = env.conv.toNum(raw);
  if (Number.isNaN(v)) return;
  switch (i) {
    case 0:
    case 1: {
      const tw = Math.trunc(v * 20) / 20;
      c.m = [...c.m];
      c.m[i === 0 ? 4 : 5] = tw;
      c.scripted = true;
      return;
    }
    case 2:
    case 3: {
      const d = decomp(c);
      if (i === 2) d.xs = v / 100;
      else d.ys = v / 100;
      recompose(c);
      c.scripted = true;
      return;
    }
    case 6: {
      const a = Math.trunc((v / 100) * 256) / 256;
      const cx: Cx8 = c.cx ? [...c.cx] : [1, 1, 1, 1, 0, 0, 0, 0];
      cx[3] = a;
      c.cx = cx;
      c.scripted = true;
      return;
    }
    case 7:
      c.visible = v !== 0;
      return;
    case 8:
    case 9: {
      const b = nodeBounds(c, ident(), env.leaves);
      if (!b) return;
      const cur = i === 8 ? b[1] - b[0] : b[3] - b[2];
      if (cur === 0) return;
      const d = decomp(c);
      if (i === 8) d.xs *= v / cur;
      else d.ys *= v / cur;
      recompose(c);
      c.scripted = true;
      return;
    }
    case 10: {
      decomp(c).rot = (normDeg(v) * Math.PI) / 180;
      recompose(c);
      c.scripted = true;
      return;
    }
    default:
      env.warn(`setProperty${i}`);
  }
}

export function getMember(env: PropEnv, o: Value, name: string): Value {
  if (!(o instanceof AsObj)) {
    if (typeof o === "string" && name === "length") return o.length;
    return undefined;
  }
  const k = env.conv.key(name);
  if (o.props.has(k)) return o.props.get(k);
  if (o instanceof Clip) {
    const di = DISPLAY_INDEX.get(name.toLowerCase());
    if (di !== undefined) return getDisplay(env, o, di);
    if (name === "_parent") return visibleParent(o);
    const ch = childByName(env.conv, o, name);
    if (ch) return ch as Clip;
  }
  for (let p = o.proto; p; p = p.proto)
    if (p.props.has(k)) return p.props.get(k);
  return undefined;
}

export function hasMember(env: PropEnv, o: AsObj, name: string): boolean {
  const k = env.conv.key(name);
  if (o.props.has(k)) return true;
  if (o instanceof Clip) {
    if (DISPLAY_INDEX.has(name.toLowerCase()) || name === "_parent")
      return true;
    if (childByName(env.conv, o, name)) return true;
  }
  for (let p = o.proto; p; p = p.proto) if (p.props.has(k)) return true;
  return false;
}

export function setMember(
  env: PropEnv,
  o: Value,
  name: string,
  v: Value,
): void {
  if (!(o instanceof AsObj)) return;
  if (o instanceof Clip) {
    const di = DISPLAY_INDEX.get(name.toLowerCase());
    if (di !== undefined) {
      setDisplay(env, o, di, v);
      return;
    }
  }
  o.props.set(env.conv.key(name), v);
}
