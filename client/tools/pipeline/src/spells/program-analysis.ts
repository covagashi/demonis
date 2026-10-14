/**
 * Análisis de un `EffectProgram` (sprint 09 T3): alcanzabilidad, piezas que hay que hornear,
 * opcodes usados, destinos de `attachMovie` y recorte al subárbol de símbolos alcanzable.
 * Todo opera sobre el IR ya exportado; no lee el SWF.
 */
import type {
  ClipEventIR,
  EffectProgram,
  FrameOp,
  FunctionIR,
  Instr,
  LeafKind,
  SpriteIR,
} from "./ir";

/** Los 37 opcodes del censo del sprint 05 (A §6.3) con los nombres del IR. */
export const CENSUS_OPCODES: readonly string[] = [
  "Push",
  "GetVariable",
  "SetVariable",
  "CallMethod",
  "Add2",
  "SetProperty",
  "GetMember",
  "Multiply",
  "Pop",
  "ConstantPool",
  "RandomNumber",
  "GetProperty",
  "Subtract",
  "Stop",
  "SetMember",
  "Not",
  "If",
  "Divide",
  "Less2",
  "StoreRegister",
  "Increment",
  "GotoFrame2",
  "Equals2",
  "Jump",
  "Greater",
  "DefineFunction",
  "Play",
  "GotoFrame",
  "DefineLocal",
  "BitAnd",
  "Modulo",
  "Decrement",
  "GoToLabel",
  "DefineFunction2",
  "RemoveSprite",
  "CallFunction",
  "EndFunction",
];

// ---------------------------------------------------------------------------
// Alcanzabilidad
// ---------------------------------------------------------------------------

export interface Reach {
  /** ids de sprites alcanzables (sin la raíz, que no tiene id) */
  sprites: Set<number>;
  /** ids de hojas alcanzables */
  leaves: Set<number>;
}

function placedChars(s: SpriteIR): number[] {
  const out: number[] = [];
  for (const f of s.timeline)
    for (const op of f) if (op.t === "place") out.push(op.c);
  return out;
}

/** Sprites y hojas que alcanzan las líneas de tiempo desde `rootSprites` (y la raíz si `withRoot`). */
export function reach(
  p: EffectProgram,
  rootSprites: Iterable<number>,
  withRoot = true,
): Reach {
  const sprites = new Set<number>();
  const leaves = new Set<number>();
  const pending: number[] = [];
  const visit = (id: number): void => {
    if (p.sprites[String(id)]) {
      if (!sprites.has(id)) {
        sprites.add(id);
        pending.push(id);
      }
    } else if (p.leaves[String(id)]) leaves.add(id);
  };
  if (withRoot) for (const id of placedChars(p.root)) visit(id);
  for (const id of rootSprites) visit(id);
  while (pending.length > 0) {
    const id = pending.pop() as number;
    const s = p.sprites[String(id)] as SpriteIR;
    for (const c of placedChars(s)) visit(c);
  }
  return { sprites, leaves };
}

/** Alcanzable desde la raíz y desde todos los exports (los que `attachMovie` puede pedir). */
export function reachFromExports(p: EffectProgram): Reach {
  return reach(p, Object.values(p.exports));
}

// ---------------------------------------------------------------------------
// Piezas
// ---------------------------------------------------------------------------

export interface PieceRef {
  /** nombre de la hoja en `VisibleClip.piece`: `<id>` o `<id>r<ratio>` */
  piece: string;
  charId: number;
  /** solo en morph */
  ratio?: number;
  kind: LeafKind;
}

/**
 * Hojas que el programa puede pintar: cada forma o texto alcanzable y cada morph en cada ratio
 * que aparece en un `place` (0 si no lo dice) o en un `modify`. Recorre las líneas de tiempo en
 * orden con el estado por profundidad: el estado de cualquier frame al que salte un `goto` es el
 * de un recorrido lineal hasta él, así que los ratios vistos así cubren todos los saltos.
 */
export function programPieces(
  p: EffectProgram,
  r: Reach = reachFromExports(p),
): PieceRef[] {
  const out = new Map<string, PieceRef>();
  const add = (charId: number, ratio: number): void => {
    const leaf = p.leaves[String(charId)];
    if (!leaf) return;
    if (leaf.kind === "morph") {
      const piece = `${charId}r${ratio}`;
      if (!out.has(piece))
        out.set(piece, { piece, charId, ratio, kind: "morph" });
    } else {
      const piece = String(charId);
      if (!out.has(piece)) out.set(piece, { piece, charId, kind: leaf.kind });
    }
  };
  const walk = (s: SpriteIR): void => {
    const at = new Map<number, { c: number; ratio: number }>();
    for (const frame of s.timeline) {
      for (const op of frame) {
        if (op.t === "place") {
          const prev = at.get(op.d);
          const ratio = op.ratio ?? (op.replace ? (prev?.ratio ?? 0) : 0);
          at.set(op.d, { c: op.c, ratio });
          add(op.c, ratio);
        } else if (op.t === "modify") {
          const cur = at.get(op.d);
          if (cur && op.ratio !== undefined) {
            cur.ratio = op.ratio;
            add(cur.c, cur.ratio);
          }
        } else if (op.t === "remove") at.delete(op.d);
      }
    }
  };
  walk(p.root);
  for (const id of r.sprites) walk(p.sprites[String(id)] as SpriteIR);
  // exports que son hojas (attachMovie de una forma)
  for (const id of Object.values(p.exports)) add(id, 0);
  return [...out.values()].sort((a, b) =>
    a.charId !== b.charId
      ? a.charId - b.charId
      : (a.ratio ?? 0) - (b.ratio ?? 0),
  );
}

// ---------------------------------------------------------------------------
// Opcodes
// ---------------------------------------------------------------------------

/** Opcodes del IR por nombre (instrucciones de todos los bloques). */
export function programOps(p: EffectProgram): Record<string, number> {
  const ops: Record<string, number> = {};
  for (const b of p.blocks) for (const i of b) ops[i.op] = (ops[i.op] ?? 0) + 1;
  return ops;
}

// ---------------------------------------------------------------------------
// attachMovie
// ---------------------------------------------------------------------------

export interface AttachTarget {
  /** índice del bloque */
  block: number;
  /** nombre literal, o prefijo si el nombre es `"literal" + algo` */
  name: string;
  prefix: boolean;
}

type AV =
  | { k: "lit"; v: string | number | boolean | null }
  | { k: "pre"; v: string }
  | null;

const POP1_PUSH1 = new Set([
  "Not",
  "ToInteger",
  "ToNumber",
  "ToString",
  "TypeOf",
  "Increment",
  "Decrement",
  "RandomNumber",
  "GetVariable",
  "Delete2",
]);
const POP2_PUSH1 = new Set([
  "Add",
  "And",
  "Or",
  "BitAnd",
  "BitOr",
  "BitXor",
  "BitLShift",
  "BitRShift",
  "BitURShift",
  "Divide",
  "Equals",
  "Equals2",
  "Greater",
  "Less",
  "Less2",
  "Modulo",
  "Multiply",
  "StrictEquals",
  "Subtract",
  "GetMember",
  "GetProperty",
  "Delete",
]);
const POP1 = new Set([
  "Pop",
  "If",
  "Return",
  "RemoveSprite",
  "Trace",
  "DefineLocal2",
  "GotoFrame2",
]);
const POP2 = new Set(["SetVariable", "DefineLocal"]);
const POP3 = new Set(["SetMember", "SetProperty"]);

/**
 * Primer argumento de cada `attachMovie` del programa, con una interpretación abstracta de la
 * pila en orden lineal (suficiente: los argumentos se apilan justo antes de la llamada). Un
 * nombre calculado que empieza por un literal (`"minifeux" + n`) sale como prefijo; el resto, como
 * `null` (dinámico).
 */
export function attachTargets(p: EffectProgram): (AttachTarget | null)[] {
  const out: (AttachTarget | null)[] = [];
  p.blocks.forEach((block, bi) => {
    const st: AV[] = [];
    const pop = (): AV => st.pop() ?? null;
    const ci = (s: string): string => (p.caseInsensitive ? s.toLowerCase() : s);
    for (const ins of block) {
      const op = ins.op;
      if (op === "Push") {
        for (const v of (ins as Extract<Instr, { op: "Push" }>).a) {
          if (v !== null && typeof v === "object") st.push(null);
          else st.push({ k: "lit", v });
        }
      } else if (op === "Add2") {
        const b = pop();
        const a = pop();
        if (a?.k === "lit" && b?.k === "lit") {
          st.push(
            typeof a.v === "string" || typeof b.v === "string"
              ? { k: "lit", v: `${a.v}${b.v}` }
              : typeof a.v === "number" && typeof b.v === "number"
                ? { k: "lit", v: a.v + b.v }
                : null,
          );
        } else if (
          a &&
          (a.k === "pre" || (a.k === "lit" && typeof a.v === "string"))
        ) {
          st.push({ k: "pre", v: a.k === "pre" ? a.v : String(a.v) });
        } else st.push(null);
      } else if (POP1_PUSH1.has(op)) {
        pop();
        st.push(null);
      } else if (POP2_PUSH1.has(op)) {
        pop();
        pop();
        st.push(null);
      } else if (POP1.has(op)) pop();
      else if (POP2.has(op)) {
        pop();
        pop();
      } else if (POP3.has(op)) {
        pop();
        pop();
        pop();
      } else if (op === "PushDuplicate") st.push(st[st.length - 1] ?? null);
      else if (op === "StackSwap") {
        const a = pop();
        const b = pop();
        st.push(a);
        st.push(b);
      } else if (op === "CallMethod" || op === "CallFunction") {
        const method = pop();
        if (op === "CallMethod") pop();
        const n = pop();
        const argc = n?.k === "lit" && typeof n.v === "number" ? n.v : 0;
        const args: AV[] = [];
        for (let i = 0; i < argc; i++) args.push(pop());
        const nm =
          method?.k === "lit" && typeof method.v === "string"
            ? ci(method.v)
            : "";
        if (nm === ci("attachMovie")) {
          const t = args[0] ?? null;
          if (t?.k === "lit" && typeof t.v === "string")
            out.push({ block: bi, name: t.v, prefix: false });
          else if (t?.k === "pre")
            out.push({ block: bi, name: t.v, prefix: true });
          else out.push(null);
        }
        st.push(null);
      } else if (op === "DefineFunction" || op === "DefineFunction2") {
        const f = p.functions[(ins as { fn: number }).fn] as
          | FunctionIR
          | undefined;
        if (f && f.name === "") st.push(null);
      } else if (op === "StoreRegister") {
        // deja la pila como está
      }
    }
  });
  return out;
}

/** Destinos de `attachMovie` que no son un export del programa (nombre o prefijo). */
export function missingAttachTargets(p: EffectProgram): string[] {
  const names = Object.keys(p.exports);
  const norm = (s: string): string => (p.caseInsensitive ? s.toLowerCase() : s);
  const have = new Set(names.map(norm));
  const missing: string[] = [];
  for (const t of attachTargets(p)) {
    if (t === null) continue;
    const n = norm(t.name);
    const ok = t.prefix ? [...have].some((e) => e.startsWith(n)) : have.has(n);
    if (!ok) missing.push(t.name);
  }
  return [...new Set(missing)].sort();
}

// ---------------------------------------------------------------------------
// Recorte
// ---------------------------------------------------------------------------

/** Cadenas literales (sin pool) que apila el código de un bloque. */
function pushedStrings(blocks: Instr[][], ids: Iterable<number>): Set<string> {
  const out = new Set<string>();
  for (const b of ids)
    for (const i of blocks[b] ?? [])
      if (i.op === "Push")
        for (const v of i.a) if (typeof v === "string") out.add(v);
  return out;
}

function blocksOf(s: SpriteIR): number[] {
  const out: number[] = [];
  for (const f of s.timeline)
    for (const op of f) {
      if (op.t === "do") out.push(op.b);
      else if (op.t === "place" && op.ev) for (const e of op.ev) out.push(e.b);
    }
  return out;
}

/** Cierra un conjunto de bloques con los cuerpos de las funciones que definen. */
function closeBlocks(
  p: EffectProgram,
  seed: Iterable<number>,
): { blocks: Set<number>; fns: Set<number> } {
  const blocks = new Set<number>();
  const fns = new Set<number>();
  const pending = [...seed];
  while (pending.length > 0) {
    const b = pending.pop() as number;
    if (blocks.has(b)) continue;
    blocks.add(b);
    for (const i of p.blocks[b] ?? []) {
      if (i.op === "DefineFunction" || i.op === "DefineFunction2") {
        fns.add(i.fn);
        const f = p.functions[i.fn];
        if (f) pending.push(f.body);
      }
    }
  }
  return { blocks, fns };
}

/**
 * Programa reducido a lo que alcanzan `rootSprites` (más, si `withRoot`, la línea de tiempo raíz):
 * sprites, hojas, bloques de código y funciones, con los índices de bloque y función renumerados
 * (los ids de carácter se conservan). Los exports que se conservan son los de `rootSprites` y los
 * que el código alcanzable nombra con un literal (o como prefijo de un nombre calculado), y sus
 * subárboles, hasta que no entra ninguno más.
 */
export function trimProgram(
  p: EffectProgram,
  rootSprites: Iterable<number>,
  withRoot = false,
): EffectProgram {
  const roots = new Set<number>(rootSprites);
  const exportsKept = new Set<string>();
  // los exports de las raíces pedidas se conservan con su nombre
  for (const [name, id] of Object.entries(p.exports))
    if (roots.has(id)) exportsKept.add(name);
  let r = reach(p, roots, withRoot);
  for (;;) {
    const bl = new Set<number>();
    const sprites = [...r.sprites].map(
      (id) => p.sprites[String(id)] as SpriteIR,
    );
    if (withRoot) sprites.push(p.root);
    for (const s of sprites) for (const b of blocksOf(s)) bl.add(b);
    const closed = closeBlocks(p, bl);
    const strs = pushedStrings(p.blocks, closed.blocks);
    const cs = (s: string): string => (p.caseInsensitive ? s.toLowerCase() : s);
    const lits = [...strs].map(cs);
    let grew = false;
    for (const [name, id] of Object.entries(p.exports)) {
      if (exportsKept.has(name)) continue;
      const n = cs(name);
      if (lits.some((l) => l.length > 0 && n.startsWith(l))) {
        exportsKept.add(name);
        roots.add(id);
        grew = true;
      }
    }
    if (!grew) break;
    r = reach(p, roots, withRoot);
  }

  const keepSprites = [...r.sprites].sort((a, b) => a - b);
  const keepSpriteIR = (withRoot ? [p.root] : []).concat(
    keepSprites.map((id) => p.sprites[String(id)] as SpriteIR),
  );
  const seed = new Set<number>();
  for (const s of keepSpriteIR) for (const b of blocksOf(s)) seed.add(b);
  const closed = closeBlocks(p, seed);
  const blockOrder = [...closed.blocks].sort((a, b) => a - b);
  const fnOrder = [...closed.fns].sort((a, b) => a - b);
  const blockMap = new Map(blockOrder.map((b, i) => [b, i]));
  const fnMap = new Map(fnOrder.map((f, i) => [f, i]));

  const mapEv = (e: ClipEventIR): ClipEventIR => ({
    ...e,
    b: blockMap.get(e.b) as number,
  });
  const mapOp = (op: FrameOp): FrameOp => {
    if (op.t === "do") return { ...op, b: blockMap.get(op.b) as number };
    if (op.t === "place" && op.ev) return { ...op, ev: op.ev.map(mapEv) };
    return op;
  };
  const mapSprite = (s: SpriteIR): SpriteIR => ({
    ...s,
    timeline: s.timeline.map((f) => f.map(mapOp)),
  });
  const mapInstr = (i: Instr): Instr =>
    i.op === "DefineFunction" || i.op === "DefineFunction2"
      ? { ...i, fn: fnMap.get(i.fn) as number }
      : i;

  const sprites: Record<string, SpriteIR> = {};
  for (const id of keepSprites)
    sprites[String(id)] = mapSprite(p.sprites[String(id)] as SpriteIR);
  const leaves: Record<string, EffectProgram["leaves"][string]> = {};
  const leafIds = new Set(r.leaves);
  const exports: Record<string, number> = {};
  for (const name of [...exportsKept].sort()) {
    const id = p.exports[name] as number;
    exports[name] = id;
    if (p.leaves[String(id)]) leafIds.add(id);
  }
  for (const id of [...leafIds].sort((a, b) => a - b))
    leaves[String(id)] = p.leaves[
      String(id)
    ] as EffectProgram["leaves"][string];
  return {
    ...p,
    root: withRoot
      ? mapSprite(p.root)
      : { frames: 1, labels: {}, timeline: [[]] },
    sprites,
    leaves,
    exports,
    blocks: blockOrder.map((b) => (p.blocks[b] as Instr[]).map(mapInstr)),
    functions: fnOrder.map((f) => {
      const fn = p.functions[f] as FunctionIR;
      return { ...fn, body: blockMap.get(fn.body) as number };
    }),
  };
}
