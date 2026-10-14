/**
 * T2: aplanado de la línea de tiempo (README §2-4). Estructural: no necesita
 * las anotaciones de T3.
 */
import { readButtonRecords } from "../swf/button";
import type { CxForm, PlaceRecord, SpriteDef, SwfFile } from "../swf/types";
import { IDENTITY, mul as mmul } from "../vector/matrix";
import {
  ANIM_EXPORT_RE,
  type AnimExport,
  type CxJson,
  type DirLetter,
  type FlatAnim,
  type FlatTimeline,
  type Matrix6,
  type Placement,
  type PlacementKind,
} from "./types";

// ---------------------------------------------------------------------------
// Utilidades de matrices y transformaciones de color
// ---------------------------------------------------------------------------

type Mat = Matrix6;
const I: Mat = [1, 0, 0, 1, 0, 0];

const round = (v: number, dec: number): number => {
  const k = 10 ** dec;
  const r = Math.round(v * k) / k;
  return r === 0 ? 0 : r; // sin -0
};

/** Redondeo de salida de README §4.5: a..d a 6 decimales, tx y ty a 4. */
export function roundMatrix(m: Mat): Mat {
  return [
    round(m[0], 6),
    round(m[1], 6),
    round(m[2], 6),
    round(m[3], 6),
    round(m[4], 4),
    round(m[5], 4),
  ];
}

/** Producto `a * b` (aplica primero `b`). */
export function composeMatrix(a: Mat, b: Mat): Mat {
  return mmul(a, b);
}

/** `cx` interno sin redondear: factor por canal y suma en unidades de canal. */
interface Cx4 {
  mul: [number, number, number, number];
  add: [number, number, number, number];
}

function cx4(c: CxForm): Cx4 {
  const mul: Cx4["mul"] = [1, 1, 1, 1];
  const add: Cx4["add"] = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    mul[i] = (c.mul[i] ?? 256) / 256;
    add[i] = c.add[i] ?? 0;
  }
  return { mul, add };
}

function cx4FromJson(c: CxJson): Cx4 {
  return { mul: [...c.mul], add: [...c.add] };
}

/** `mul = hija * padre`, `add = add_hija * mul_padre + add_padre` (README §4.5). */
function composeCx(child: Cx4 | undefined, parent: Cx4 | undefined) {
  if (!child) return parent;
  if (!parent) return child;
  const mul: Cx4["mul"] = [1, 1, 1, 1];
  const add: Cx4["add"] = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    mul[i] = (child.mul[i] as number) * (parent.mul[i] as number);
    add[i] =
      (child.add[i] as number) * (parent.mul[i] as number) +
      (parent.add[i] as number);
  }
  return { mul, add };
}

function cxToJson(c: Cx4 | undefined): CxJson | undefined {
  if (!c) return undefined;
  const mul = c.mul.map((v) => round(v, 6)) as CxJson["mul"];
  const add = c.add.map((v) =>
    Math.max(-255, Math.min(255, Math.round(v))),
  ) as CxJson["add"];
  if (mul.every((v) => v === 1) && add.every((v) => v === 0)) return undefined;
  return { mul, add: add.map((v) => (v === 0 ? 0 : v)) as CxJson["add"] };
}

// ---------------------------------------------------------------------------
// Clasificación estructural de personajes (README §4)
// ---------------------------------------------------------------------------

/** Lo que el aplanado hace con un carácter colocado. */
export type CharRole = PlacementKind | "skip";

interface Caches {
  animated: Map<number, boolean>;
  inert: Map<number, boolean>;
  drawable: Map<number, boolean>;
}
const caches = new WeakMap<SwfFile, Caches>();

function cacheOf(sw: SwfFile): Caches {
  let c = caches.get(sw);
  if (!c) {
    c = { animated: new Map(), inert: new Map(), drawable: new Map() };
    caches.set(sw, c);
  }
  return c;
}

function spriteOf(sw: SwfFile, id: number): SpriteDef | undefined {
  const ch = sw.characters.get(id);
  return ch?.kind === "sprite" ? ch.sprite : undefined;
}

function recordSig(r: PlaceRecord): string {
  return [
    r.characterId ?? "",
    r.matrix?.join(",") ?? "",
    r.cxform ? `${r.cxform.mul.join(",")}/${r.cxform.add.join(",")}` : "",
    r.ratio ?? "",
    r.clipDepth ?? "",
    r.name ?? "",
    r.blendMode ?? "",
    r.filtersPresent ? "f" : "",
  ].join("|");
}

function frameSig(fr: Map<number, PlaceRecord>): string {
  return [...fr.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([d, r]) => `${d}:${recordSig(r)}`)
    .join(";");
}

/** ¿Todos los frames dibujan lo mismo? */
export function isUniformSprite(s: SpriteDef): boolean {
  if (s.frames.length <= 1) return true;
  const first = frameSig(s.frames[0] as Map<number, PlaceRecord>);
  for (let i = 1; i < s.frames.length; i++) {
    if (frameSig(s.frames[i] as Map<number, PlaceRecord>) !== first)
      return false;
  }
  return true;
}

/** Sprite con frames o scripts de frame propios: sigue su propia cabeza lectora (§4.3). */
export function isAnimatedSprite(sw: SwfFile, id: number): boolean {
  const c = cacheOf(sw).animated;
  const hit = c.get(id);
  if (hit !== undefined) return hit;
  const s = spriteOf(sw, id);
  const v =
    s !== undefined &&
    s.frames.length > 1 &&
    (s.frameActions.size > 0 || !isUniformSprite(s));
  c.set(id, v);
  return v;
}

/** Acciones de frame o de clip en el propio sprite. */
export function spriteHasScripts(s: SpriteDef): boolean {
  return s.frameActions.size > 0 || s.clipActions.size > 0;
}

/** Hijos de un nodo: registros del frame 0 del sprite, o estado *up* de un botón. */
export function nodeChildren(sw: SwfFile, id: number): PlaceRecord[] {
  const ch = sw.characters.get(id);
  if (ch?.kind === "sprite") {
    const fr = ch.sprite.frames[0];
    if (!fr) return [];
    return [...fr.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]);
  }
  if (ch?.kind === "button") {
    return readButtonRecords(sw, id)
      .filter((r) => r.up)
      .sort((a, b) => a.depth - b.depth)
      .map((r) => {
        const p: PlaceRecord = {
          depth: r.depth,
          move: false,
          characterId: r.charId,
          matrix: r.matrix,
        };
        if (r.cxform) p.cxform = r.cxform;
        if (r.blendMode !== undefined && r.blendMode > 1)
          p.blendMode = r.blendMode;
        if (r.filters) p.filtersPresent = true;
        return p;
      });
  }
  return [];
}

/** Sin acciones, sin sprites animados y sin nada que bajar de nivel (§4.1). */
function isInert(sw: SwfFile, id: number, seen = new Set<number>()): boolean {
  const c = cacheOf(sw).inert;
  const hit = c.get(id);
  if (hit !== undefined) return hit;
  const ch = sw.characters.get(id);
  if (!ch) return true;
  if (seen.has(id)) return true;
  seen.add(id);
  let v = true;
  if (ch.kind === "sprite") {
    if (isAnimatedSprite(sw, id) || spriteHasScripts(ch.sprite)) v = false;
    else v = nodeChildren(sw, id).every((r) => childInert(sw, r, seen));
  } else if (ch.kind === "button") {
    v = false; // un botón se trata siempre como nodo (§4.2)
  }
  seen.delete(id);
  c.set(id, v);
  return v;
}

function childInert(sw: SwfFile, r: PlaceRecord, seen: Set<number>): boolean {
  return r.characterId === undefined || isInert(sw, r.characterId, seen);
}

/** ¿Algún frame del carácter dibuja una forma, un morph o un texto? */
export function hasDrawable(
  sw: SwfFile,
  id: number,
  seen = new Set<number>(),
): boolean {
  const c = cacheOf(sw).drawable;
  const hit = c.get(id);
  if (hit !== undefined) return hit;
  const ch = sw.characters.get(id);
  if (!ch) return false;
  if (
    ch.kind === "shape" ||
    ch.kind === "morph" ||
    ch.kind === "text" ||
    ch.kind === "edittext"
  ) {
    c.set(id, true);
    return true;
  }
  if (seen.has(id)) return false;
  seen.add(id);
  let v = false;
  if (ch.kind === "sprite") {
    for (const fr of ch.sprite.frames) {
      for (const r of fr.values()) {
        if (r.characterId !== undefined && hasDrawable(sw, r.characterId, seen))
          v = true;
      }
      if (v) break;
    }
  } else if (ch.kind === "button") {
    v = readButtonRecords(sw, id).some(
      (r) => r.up && hasDrawable(sw, r.charId, seen),
    );
  }
  seen.delete(id);
  // no se cachea un negativo calculado dentro de una recursión parcial
  if (v || seen.size === 0) c.set(id, v);
  return v;
}

/** Papel de un carácter colocado en una línea de tiempo (README §4). */
export function roleOf(sw: SwfFile, id: number): CharRole {
  const ch = sw.characters.get(id);
  if (!ch) return "skip";
  switch (ch.kind) {
    case "shape":
    case "morph":
    case "text":
    case "edittext":
      return "leaf";
    case "button":
      return "node";
    case "sprite":
      if (isAnimatedSprite(sw, id)) return "sub";
      if (isInert(sw, id)) return hasDrawable(sw, id) ? "leaf" : "skip";
      return "node";
    default:
      return "skip";
  }
}

// ---------------------------------------------------------------------------
// Exports que son animaciones (README §2)
// ---------------------------------------------------------------------------

/** Exports que son animaciones (README §2), en orden de `ExportAssets`. */
export function listAnimExports(swf: SwfFile): AnimExport[] {
  const out: AnimExport[] = [];
  for (const [name, charId] of swf.exports) {
    if (name === "[liaison]" || name.startsWith("Anim")) continue;
    const m = ANIM_EXPORT_RE.exec(name);
    if (!m) continue;
    if (swf.characters.get(charId)?.kind !== "sprite") continue;
    const base = m[1] as string;
    const carry = m[2] !== undefined;
    const dir = m[3] as DirLetter;
    const layer = (m[4] ?? "") as AnimExport["layer"];
    out.push({
      name,
      charId,
      base,
      carry,
      dir,
      layer,
      dirsKey: `${base}${carry ? "_C" : ""}${layer}`,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Aplanado
// ---------------------------------------------------------------------------

/** Colapsa los envoltorios del export (README §3) y aplana su línea de tiempo. */
export function flattenAnim(swf: SwfFile, exportName: string): FlatAnim {
  const exportId = swf.exports.get(exportName);
  if (exportId === undefined) {
    throw new Error(`el export ${exportName} no existe`);
  }
  if (!spriteOf(swf, exportId)) {
    throw new Error(`el export ${exportName} no es un sprite`);
  }
  let id = exportId;
  let m: Mat = I;
  let cx: Cx4 | undefined;
  let steps = 0;
  let wrapFilters = false;
  const wrap: number[] = [];
  for (;;) {
    const s = spriteOf(swf, id) as SpriteDef;
    if (isAnimatedSprite(swf, id) || spriteHasScripts(s)) break;
    const recs = nodeChildren(swf, id);
    if (recs.length !== 1) break;
    const r = recs[0] as PlaceRecord;
    if (r.characterId === undefined || !spriteOf(swf, r.characterId)) break;
    m = mmul(m, r.matrix ?? IDENTITY);
    cx = composeCx(r.cxform ? cx4(r.cxform) : undefined, cx);
    // filtros o mezcla en un envoltorio colapsado: el modo piezas no los representa (revisión T8,
    // `9259.swf staticR` lleva un resplandor en el envoltorio que se perdía sin aviso)
    if (r.filtersPresent || (r.blendMode !== undefined && r.blendMode > 1))
      wrapFilters = true;
    // el hijo cambia el orden: hijo = r aplicado dentro del padre
    id = r.characterId;
    wrap.push(r.depth);
    steps += 1;
    if (isAnimatedSprite(swf, id)) break;
  }
  const rootCx = cxToJson(cx);
  const flat = flattenTimeline(swf, id, {
    m: roundMatrix(m),
    ...(rootCx ? { cx: rootCx } : {}),
  });
  return {
    ...flat,
    exportName,
    exportId,
    root: { m: roundMatrix(m), ...(rootCx ? { cx: rootCx } : {}) },
    parentIsExport: steps === 1,
    wrapPath: wrap.join("."),
    ...(wrapFilters ? { wrapFilters: true as const } : {}),
  };
}

/**
 * Aplana la línea de tiempo `timelineId` (animación o sub); `root` se compone
 * en todas las matrices (por defecto, identidad). `timelineId = 0` es la raíz
 * del SWF (auras).
 */
export function flattenTimeline(
  swf: SwfFile,
  timelineId: number,
  root?: { m: Matrix6; cx?: CxJson },
): FlatTimeline {
  const sprite = timelineId === 0 ? swf.root : spriteOf(swf, timelineId);
  if (!sprite) throw new Error(`la línea de tiempo ${timelineId} no existe`);
  const frameCount =
    sprite.frames.length > 0
      ? sprite.frames.length
      : Math.max(1, sprite.frameCount);
  const rootM: Mat = root?.m ?? I;
  const rootCx = root?.cx ? cx4FromJson(root.cx) : undefined;
  const frames: Placement[][] = [];
  // serie de instancia por profundidad de primer nivel
  const counter = new Map<number, number>();
  let live = new Map<
    number,
    { charId: number; serial: number; rec: PlaceRecord }
  >();
  for (let f = 0; f < frameCount; f++) {
    const fr = sprite.frames[f] ?? new Map<number, PlaceRecord>();
    const next = new Map<
      number,
      { charId: number; serial: number; rec: PlaceRecord }
    >();
    const out: Placement[] = [];
    const entries = [...fr.entries()].sort((a, b) => a[0] - b[0]);
    for (const [depth, rec] of entries) {
      if (rec.characterId === undefined) continue;
      const before = live.get(depth);
      let serial: number;
      if (
        before !== undefined &&
        before.charId === rec.characterId &&
        !(rec.move && rec.characterId !== undefined && before.rec !== rec)
      ) {
        serial = before.serial;
      } else {
        serial = counter.get(depth) ?? 0;
        counter.set(depth, serial + 1);
      }
      next.set(depth, { charId: rec.characterId, serial, rec });
      expand(swf, rec, String(depth), serial, rootM, rootCx, out);
    }
    live = next;
    frames.push(out);
  }
  return {
    timelineId,
    frameCount,
    labels: new Map(sprite.labels),
    frames,
  };
}

function expand(
  swf: SwfFile,
  rec: PlaceRecord,
  d: string,
  inst: number,
  pm: Mat,
  pcx: Cx4 | undefined,
  out: Placement[],
): void {
  const id = rec.characterId;
  if (id === undefined) return;
  const role = roleOf(swf, id);
  if (role === "skip") return;
  const local: Mat = rec.matrix ?? I;
  const m = mmul(pm, local);
  const cx = composeCx(rec.cxform ? cx4(rec.cxform) : undefined, pcx);
  const p: Placement = {
    kind: role,
    d,
    charId: id,
    inst,
    m: roundMatrix(m),
    local: [...local] as Mat,
    pm,
  };
  const cj = cxToJson(cx);
  if (cj) p.cx = cj;
  if (rec.clipDepth !== undefined && rec.clipDepth > 0) p.clip = rec.clipDepth;
  if (rec.name !== undefined && rec.name !== "") p.name = rec.name;
  // 15..255 son reservados en el formato (Flash los pinta en modo normal); además `swf/parse.ts`
  // lee el modo de mezcla de un PlaceObject3 con filtros sin saltar la FILTERLIST y puede dar
  // basura (objeto 242 de `o1.swf`: 191 y 134 donde el SWF dice 14), backlog del sprint 13 T9
  if (rec.blendMode !== undefined && rec.blendMode > 1 && rec.blendMode <= 14)
    p.blend = rec.blendMode;
  if (rec.filtersPresent) p.filters = true;
  if (swf.characters.get(id)?.kind === "morph") p.ratio = rec.ratio ?? 0;
  if (swf.characters.get(id)?.kind === "button") p.button = true;
  out.push(p);
  if (role !== "node") return;
  for (const child of nodeChildren(swf, id)) {
    expand(swf, child, `${d}.${child.depth}`, inst, m, cx, out);
  }
}
