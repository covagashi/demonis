import { iterOps, type Pushed } from "../avm1/iter";
import type { SwfFile } from "../swf/types";

const MARK_STR = new Set([
  "random",
  "_totalframes",
  "onEnterFrame",
  "attachMovie",
  "playSound",
  "applyColor",
  "setInterval",
]);

function bump(c: Map<string, number>, k: string, n = 1): void {
  c.set(k, (c.get(k) ?? 0) + n);
}

function countBody(c: Map<string, number>, body: Uint8Array): void {
  try {
    for (const { name: op, args } of iterOps(body)) {
      bump(c, op);
      if (op === "Push") {
        for (const a of args as Pushed[]) {
          if (a.t === "str" && MARK_STR.has(a.v)) bump(c, `str:${a.v}`);
        }
      }
    }
  } catch {
    bump(c, "ERR");
  }
}

/** true si algún bloque del frame 0 tiene Stop a profundidad 0 */
function hasStop0(body: Uint8Array[]): boolean {
  for (const b of body) {
    try {
      for (const { name: op, depth } of iterOps(b)) {
        if (op === "Stop" && depth === 0) return true;
      }
    } catch {
      // mismo tratamiento que el script de referencia
    }
  }
  return false;
}

/** ops_of de gfxclassify.py: todos los ops del subárbol del símbolo (máx. 6). */
function opsOf(
  sw: SwfFile,
  cid: number,
  depth: number,
  seen: Set<number>,
): Map<string, number> {
  const c = new Map<string, number>();
  if (seen.has(cid) || depth > 6) return c;
  seen.add(cid);
  const ch = sw.characters.get(cid);
  if (ch?.kind !== "sprite") return c;
  const s = ch.sprite;
  for (const bodies of s.frameActions.values()) {
    for (const b of bodies) countBody(c, b);
  }
  for (const deps of s.clipActions.values()) {
    for (const evs of deps.values()) {
      for (const ev of evs) countBody(c, ev.body);
    }
  }
  if (hasStop0(s.frameActions.get(0) ?? [])) bump(c, "STOP0");
  for (const fr of s.frames) {
    for (const o of fr.values()) {
      if (o.characterId !== undefined) {
        const sub = opsOf(sw, o.characterId, depth + 1, seen);
        for (const [k, v] of sub) bump(c, k, v);
      }
    }
  }
  return c;
}

/** animdesc de gfxclassify.py */
function animdesc(
  sw: SwfFile,
  cid: number,
  depth: number,
  seen: Set<number>,
): boolean {
  if (seen.has(cid) || depth > 6) return false;
  seen.add(cid);
  const ch = sw.characters.get(cid);
  if (ch?.kind !== "sprite") return false;
  const s = ch.sprite;
  if (depth > 0 && s.frameCount > 1) {
    if (!hasStop0(s.frameActions.get(0) ?? [])) return true;
  }
  for (const fr of s.frames) {
    for (const o of fr.values()) {
      if (
        o.characterId !== undefined &&
        animdesc(sw, o.characterId, depth + 1, seen)
      )
        return true;
    }
  }
  return false;
}

export interface SymbolResult {
  cls: string;
  frames: number;
}

/** classify de gfxclassify.py sobre un símbolo exportado. */
export function classifySymbol(sw: SwfFile, cid: number): SymbolResult {
  const ch = sw.characters.get(cid);
  if (!ch) return { cls: "missing", frames: 1 };
  if (ch.kind !== "sprite") return { cls: "shape", frames: 1 };
  const s = ch.sprite;
  const n = s.frameCount;
  const c = opsOf(sw, cid, 0, new Set());
  const proc =
    (c.get("str:onEnterFrame") ?? 0) > 0 ||
    (c.get("str:setInterval") ?? 0) > 0 ||
    (c.get("str:attachMovie") ?? 0) > 0 ||
    (c.get("GetTime") ?? 0) > 0;
  const rnd =
    (c.get("RandomNumber") ?? 0) > 0 || (c.get("str:random") ?? 0) > 0;
  if (proc) return { cls: "procedural", frames: n };
  if (n === 1 && rnd) return { cls: "random_child", frames: n };
  if (n === 1)
    return {
      cls: animdesc(sw, cid, 0, new Set()) ? "anim_child" : "static",
      frames: n,
    };
  if (rnd) return { cls: "random_variant", frames: n };
  if ((c.get("STOP0") ?? 0) > 0) return { cls: "stop_multi", frames: n };
  return { cls: "anim_loop", frames: n };
}

/** símbolos numéricos de un fichero g* u o* */
export function gfxSymbols(
  sw: SwfFile,
): Record<string, { cls: string; frames: number }> {
  const out: Record<string, { cls: string; frames: number }> = {};
  for (const [nm, cid] of sw.exports) {
    if (!/^\d+$/.test(nm)) continue;
    out[nm] = classifySymbol(sw, cid);
  }
  return out;
}
