/**
 * Exportador SWF -> `EffectProgram` (sprint 09 T3; portado sin cambios de formato desde el spike
 * de T1). Recorre las etiquetas de cada línea de tiempo (no el estado aplanado de `parseSwf`, que no
 * distingue una colocación nueva de una modificación en la misma profundidad) y decodifica el
 * código con el pool de constantes resuelto y los saltos convertidos a índices. Además: análisis
 * de lo que el programa necesita (piezas, opcodes, destinos de `attachMovie`) y recorte al
 * subárbol alcanzable (sprites `special` y objetos de mapa, ADR 0001 riesgo 5).
 */
import { pushVals } from "../avm1/iter";
import { opName } from "../avm1/opcodes";
import { decodeOps, type Op } from "../sprites/script";
import { readButtonRecords } from "../swf/button";
import { parseSwf } from "../swf/parse";
import { readCxForm, readMatrix } from "../swf/records";
import { iterTags } from "../swf/tags";
import type { SwfFile } from "../swf/types";
import type {
  ClipEventIR,
  ClipEventName,
  Cx8,
  EffectProgram,
  FrameOp,
  FunctionIR,
  Instr,
  LeafIR,
  PlaceFields,
  PushValue,
  SimpleOp,
  SpriteIR,
} from "./ir";

const SIMPLE = new Set<string>([
  "Add",
  "Add2",
  "And",
  "BitAnd",
  "BitOr",
  "BitXor",
  "BitLShift",
  "BitRShift",
  "BitURShift",
  "CallFunction",
  "CallMethod",
  "Decrement",
  "DefineLocal",
  "Delete",
  "Delete2",
  "DefineLocal2",
  "Divide",
  "Equals",
  "Equals2",
  "GetMember",
  "GetProperty",
  "GetVariable",
  "Greater",
  "Increment",
  "Less",
  "Less2",
  "Modulo",
  "Multiply",
  "NextFrame",
  "Not",
  "Or",
  "Play",
  "Pop",
  "PrevFrame",
  "PushDuplicate",
  "RandomNumber",
  "RemoveSprite",
  "Return",
  "SetMember",
  "SetProperty",
  "SetVariable",
  "StackSwap",
  "Stop",
  "StrictEquals",
  "Subtract",
  "ToInteger",
  "ToNumber",
  "ToString",
  "Trace",
  "TypeOf",
]);

/** Bits de ClipEventFlags (SWF 6+, leídos como u32 little endian). */
const CLIP_EVENT_BITS: [number, ClipEventName][] = [
  [0, "load"],
  [1, "enterFrame"],
  [2, "unload"],
  [3, "mouseMove"],
  [4, "mouseDown"],
  [5, "mouseUp"],
  [6, "keyDown"],
  [7, "keyUp"],
  [8, "data"],
  [9, "initialize"],
  [10, "press"],
  [11, "release"],
  [12, "releaseOutside"],
  [13, "rollOver"],
  [14, "rollOut"],
  [15, "dragOver"],
  [16, "dragOut"],
  [17, "keyPress"],
  [18, "construct"],
];

export interface ExportStats {
  /** opcodes por nombre (instrucciones del IR, sin `ConstantPool`) */
  ops: Record<string, number>;
  /** opcodes que el IR no admite (el exportador los convierte en error) */
  unsupported: Record<string, number>;
}

const u16 = (d: Uint8Array, p: number): number =>
  (d[p] ?? 0) | ((d[p + 1] ?? 0) << 8);
const s16 = (d: Uint8Array, p: number): number => {
  const v = u16(d, p);
  return v >= 0x8000 ? v - 0x10000 : v;
};

class ProgramBuilder {
  readonly blocks: Instr[][] = [];
  readonly functions: FunctionIR[] = [];
  readonly stats: ExportStats = { ops: {}, unsupported: {} };
  private readonly enc: BufferEncoding;

  constructor(readonly swf: SwfFile) {
    this.enc = swf.version >= 6 ? "utf8" : "latin1";
  }

  private cstr(d: Uint8Array, p: number): [string, number] {
    let e = d.indexOf(0, p);
    if (e < 0) e = d.length;
    return [
      Buffer.from(d.buffer, d.byteOffset + p, e - p).toString(this.enc),
      e + 1,
    ];
  }

  /** Decodifica un bloque de código y devuelve su índice en `blocks`. */
  block(buf: Uint8Array, inheritedPool: string[] = []): number {
    const idx = this.blocks.length;
    this.blocks.push([]);
    const ops = decodeOps(buf, 0);
    let pool = inheritedPool;
    // offset de cada op -> índice de instrucción en el IR (ConstantPool y End no generan instrucción)
    const indexAt = new Map<number, number>();
    const out: Instr[] = [];
    const fixups: { i: number; target: number }[] = [];
    let endOff = buf.length;
    for (const op of ops) {
      indexAt.set(op.off, out.length);
      if (op.code === 0) {
        endOff = op.off;
        break;
      }
      if (op.code === 0x88) {
        pool = this.readPool(op.body);
        continue;
      }
      const ins = this.instr(op, pool, fixups, out.length);
      if (ins) {
        out.push(ins);
        this.stats.ops[ins.op] = (this.stats.ops[ins.op] ?? 0) + 1;
      }
    }
    indexAt.set(endOff, out.length);
    indexAt.set(buf.length, out.length);
    for (const f of fixups) {
      const t = indexAt.get(f.target);
      const ins = out[f.i];
      if (t === undefined || !ins || (ins.op !== "If" && ins.op !== "Jump")) {
        throw new Error(
          `salto a un offset que no es inicio de instrucción (${f.target})`,
        );
      }
      ins.t = t;
    }
    this.blocks[idx] = out;
    return idx;
  }

  private readPool(body: Uint8Array): string[] {
    const n = u16(body, 0);
    const parts: string[] = [];
    let q = 2;
    for (let i = 0; i < n && q <= body.length; i++) {
      const [s, nq] = this.cstr(body, q);
      parts.push(s);
      q = nq;
    }
    return parts;
  }

  private instr(
    op: Op,
    pool: string[],
    fixups: { i: number; target: number }[],
    at: number,
  ): Instr | null {
    const b = op.body;
    switch (op.code) {
      case 0x96:
        return {
          op: "Push",
          a: pushVals(b, pool, this.enc).map((v): PushValue => {
            switch (v.t) {
              case "str":
              case "bool":
                return v.v;
              case "num":
                return v.v;
              case "undef":
                return { undef: true };
              case "reg":
                return { reg: v.n };
              default:
                return null;
            }
          }),
        };
      case 0x99:
      case 0x9d: {
        // destino relativo al final de la acción (sin cuerpo interior: If/Jump no lo tienen)
        fixups.push({ i: at, target: op.next + s16(b, 0) });
        return { op: op.code === 0x99 ? "Jump" : "If", t: -1 };
      }
      case 0x81:
        return { op: "GotoFrame", f: u16(b, 0) };
      case 0x9f: {
        const fl = b[0] ?? 0;
        return {
          op: "GotoFrame2",
          play: (fl & 1) !== 0,
          bias: fl & 2 ? u16(b, 1) : 0,
        };
      }
      case 0x8c:
        return { op: "GoToLabel", l: this.cstr(b, 0)[0] };
      case 0x87:
        return { op: "StoreRegister", r: b[0] ?? 0 };
      case 0x9b:
      case 0x8e:
        return {
          op: op.code === 0x9b ? "DefineFunction" : "DefineFunction2",
          fn: this.func(op, pool),
        };
      default: {
        const name = opName(op.code);
        if (SIMPLE.has(name)) return { op: name as SimpleOp };
        this.stats.unsupported[name] = (this.stats.unsupported[name] ?? 0) + 1;
        throw new Error(`opcode no admitido por el IR: ${name}`);
      }
    }
  }

  private func(op: Op, pool: string[]): number {
    const b = op.body;
    const [name, q0] = this.cstr(b, 0);
    let q = q0;
    const n = u16(b, q);
    q += 2;
    const params: { name: string; r: number }[] = [];
    let regs = 4;
    let flags = 0;
    if (op.code === 0x8e) {
      regs = b[q] ?? 0;
      flags = u16(b, q + 1);
      q += 3;
      for (let i = 0; i < n; i++) {
        const r = b[q] ?? 0;
        const [s, nq] = this.cstr(b, q + 1);
        params.push({ name: s, r });
        q = nq;
      }
    } else {
      for (let i = 0; i < n; i++) {
        const [s, nq] = this.cstr(b, q);
        params.push({ name: s, r: 0 });
        q = nq;
      }
    }
    const fnIdx = this.functions.length;
    this.functions.push({ name, params, regs, flags, body: -1 });
    const body = this.block(op.inner ?? new Uint8Array(0), [...pool]);
    const f = this.functions[fnIdx];
    if (f) f.body = body;
    return fnIdx;
  }
}

function cx8(c: { mul: number[]; add: number[] }): Cx8 {
  const m = (i: number) => (c.mul[i] ?? 256) / 256;
  const a = (i: number) => c.add[i] ?? 0;
  return [m(0), m(1), m(2), m(3), a(0), a(1), a(2), a(3)];
}

function clipEvents(
  pb: ProgramBuilder,
  d: Uint8Array,
  p: number,
  end: number,
  version: number,
): ClipEventIR[] {
  const flagBytes = version >= 6 ? 4 : 2;
  p += 2 + flagBytes; // reservado + AllEventFlags
  const out: ClipEventIR[] = [];
  while (p + flagBytes <= end) {
    const ef =
      flagBytes === 4
        ? (d[p] ?? 0) |
          ((d[p + 1] ?? 0) << 8) |
          ((d[p + 2] ?? 0) << 16) |
          ((d[p + 3] ?? 0) << 24)
        : u16(d, p);
    p += flagBytes;
    if (ef === 0) break;
    const len =
      ((d[p] ?? 0) |
        ((d[p + 1] ?? 0) << 8) |
        ((d[p + 2] ?? 0) << 16) |
        ((d[p + 3] ?? 0) << 24)) >>>
      0;
    p += 4;
    let body = d.subarray(p, p + len);
    const on = CLIP_EVENT_BITS.filter(([bit]) => (ef >>> bit) & 1).map(
      ([, n]) => n,
    );
    if (on.includes("keyPress")) body = body.subarray(1);
    out.push({ on, b: pb.block(body) });
    p += len;
  }
  return out;
}

/** Salta una FILTERLIST (PlaceObject3): los filtros no se representan, pero detrás van las acciones de clip. */
function skipFilterList(d: Uint8Array, p: number): number {
  const n = d[p] ?? 0;
  p += 1;
  for (let i = 0; i < n; i++) {
    const type = d[p] ?? 0;
    p += 1;
    if (type === 0) p += 23;
    else if (type === 1) p += 9;
    else if (type === 2) p += 15;
    else if (type === 3) p += 27;
    else if (type === 4 || type === 7) p += 1 + 5 * (d[p] ?? 0) + 19;
    else if (type === 5) p += 15 + 4 * (d[p] ?? 0) * (d[p + 1] ?? 0);
    else if (type === 6) p += 80;
    else throw new Error(`filtro desconocido ${type}`);
  }
  return p;
}

function placeOp(
  pb: ProgramBuilder,
  d: Uint8Array,
  pos: number,
  len: number,
  code: number,
  version: number,
): {
  d: number;
  move: boolean;
  c?: number;
  f: PlaceFields;
  ev?: ClipEventIR[];
} {
  const end = pos + len;
  if (code === 4) {
    const c = u16(d, pos);
    const depth = u16(d, pos + 2);
    const m = readMatrix(d, pos + 4);
    const f: PlaceFields = { m: m.matrix };
    if (m.next < end) f.cx = cx8(readCxForm(d, m.next, false).cx);
    return { d: depth, move: false, c, f };
  }
  const v3 = code === 70;
  const fl = d[pos] ?? 0;
  let p = pos + 1;
  let f2 = 0;
  if (v3) {
    f2 = d[p] ?? 0;
    p += 1;
  }
  const depth = u16(d, p);
  p += 2;
  if (v3 && f2 & 8) p = d.indexOf(0, p) + 1; // className
  const out: {
    d: number;
    move: boolean;
    c?: number;
    f: PlaceFields;
    ev?: ClipEventIR[];
  } = {
    d: depth,
    move: (fl & 1) !== 0,
    f: {},
  };
  if (fl & 2) {
    out.c = u16(d, p);
    p += 2;
  }
  if (fl & 4) {
    const m = readMatrix(d, p);
    out.f.m = m.matrix;
    p = m.next;
  }
  if (fl & 8) {
    const c = readCxForm(d, p, true);
    out.f.cx = cx8(c.cx);
    p = c.next;
  }
  if (fl & 16) {
    out.f.ratio = u16(d, p);
    p += 2;
  }
  if (fl & 32) {
    const e = d.indexOf(0, p);
    out.f.name = Buffer.from(d.buffer, d.byteOffset + p, e - p).toString(
      version >= 6 ? "utf8" : "latin1",
    );
    p = e + 1;
  }
  if (fl & 64) {
    out.f.clip = u16(d, p);
    p += 2;
  }
  if (v3) {
    if (f2 & 1) {
      out.f.filters = true;
      p = skipFilterList(d, p);
    }
    if (f2 & 2) {
      out.f.blend = d[p] ?? 0;
      p += 1;
    }
  }
  if (fl & 128 && p < end) {
    out.ev = clipEvents(pb, d, p, end, version);
  }
  return out;
}

function spriteIR(
  pb: ProgramBuilder,
  d: Uint8Array,
  start: number,
  end: number,
  declaredFrames: number,
  version: number,
): SpriteIR {
  const timeline: FrameOp[][] = [[]];
  const labels: Record<string, number> = {};
  let pid = 0;
  let frame = 0;
  for (const t of iterTags(d, start, end)) {
    const cur = timeline[frame] ?? [];
    timeline[frame] = cur;
    const p = t.offset;
    switch (t.code) {
      case 4:
      case 26:
      case 70: {
        const o = placeOp(pb, d, p, t.length, t.code, version);
        if (o.c !== undefined) {
          pid += 1;
          const op: FrameOp = { t: "place", d: o.d, c: o.c, pid, ...o.f };
          if (o.move) op.replace = true;
          if (o.ev?.length) op.ev = o.ev;
          cur.push(op);
        } else if (o.move) {
          cur.push({ t: "modify", d: o.d, ...o.f });
        }
        break;
      }
      case 5:
        cur.push({ t: "remove", d: u16(d, p + 2) });
        break;
      case 28:
        cur.push({ t: "remove", d: u16(d, p) });
        break;
      case 12:
        cur.push({ t: "do", b: pb.block(d.subarray(p, p + t.length)) });
        break;
      case 43: {
        const e = d.indexOf(0, p);
        const name = Buffer.from(d.buffer, d.byteOffset + p, e - p).toString(
          version >= 6 ? "utf8" : "latin1",
        );
        if (!(name in labels)) labels[name] = frame;
        break;
      }
      case 1:
        frame += 1;
        timeline[frame] = [];
        break;
      default:
        break;
    }
  }
  // el último ShowFrame abre un frame vacío que no existe
  if (timeline.length > 1 && (timeline[timeline.length - 1]?.length ?? 0) === 0)
    timeline.pop();
  const frames = Math.max(declaredFrames, timeline.length, 1);
  while (timeline.length < frames) timeline.push([]);
  return { frames, labels, timeline };
}

/**
 * Un botón se exporta como un sprite de un frame con los registros de su estado *up* (sprint 09 T5).
 * Los efectos los usan como gráficos (`1214.swf`: 3 botones con la misma forma en los 4 estados) y
 * ni la máquina ni el cliente atienden al ratón sobre un efecto; como hoja, arakne los dejaba vacíos.
 */
function buttonIR(swf: SwfFile, id: number): SpriteIR {
  const recs = readButtonRecords(swf, id)
    .filter((r) => r.up)
    .sort((a, b) => a.depth - b.depth);
  const frame: FrameOp[] = recs.map((r, i) => {
    const op: FrameOp = {
      t: "place",
      d: r.depth,
      c: r.charId,
      pid: i + 1,
      m: r.matrix,
    };
    const c = r.cxform;
    if (c && (c.mul.some((v) => v !== 256) || c.add.some((v) => v !== 0)))
      op.cx = cx8(c);
    return op;
  });
  return { frames: 1, labels: {}, timeline: [frame] };
}

export interface ExportResult {
  program: EffectProgram;
  stats: ExportStats;
}

/** Convierte un SWF de efecto en su `EffectProgram`. */
export function exportProgram(gfx: string, raw: Buffer): ExportResult {
  const swf = parseSwf(raw);
  const pb = new ProgramBuilder(swf);
  const d = swf.body;
  const sprites: Record<string, SpriteIR> = {};
  const leaves: Record<string, LeafIR> = {};
  for (const [id, ch] of swf.characters) {
    if (ch.kind === "sprite") {
      sprites[String(id)] = spriteIR(
        pb,
        d,
        ch.tagOffset + 4,
        ch.tagOffset + ch.tagLength,
        ch.sprite.frameCount,
        swf.version,
      );
    } else if (ch.kind === "button") {
      sprites[String(id)] = buttonIR(swf, id);
    } else if (
      ch.kind === "shape" ||
      ch.kind === "morph" ||
      ch.kind === "text" ||
      ch.kind === "edittext" ||
      ch.kind === "bitmap"
    ) {
      const r =
        "boundsTwips" in ch && ch.boundsTwips
          ? ch.boundsTwips
          : { xmin: 0, xmax: 0, ymin: 0, ymax: 0 };
      leaves[String(id)] = {
        kind: ch.kind === "edittext" ? "text" : ch.kind,
        bounds: [r.xmin / 20, r.xmax / 20, r.ymin / 20, r.ymax / 20],
      };
    }
  }
  const root = spriteIR(
    pb,
    d,
    swf.firstTagOffset,
    d.length,
    swf.frameCount,
    swf.version,
  );
  const exports: Record<string, number> = {};
  for (const [name, id] of swf.exports) {
    if (sprites[String(id)] || leaves[String(id)]) exports[name] = id;
  }
  return {
    program: {
      schema: 1,
      gfx,
      swfVersion: swf.version,
      caseInsensitive: swf.version <= 6,
      fps: swf.fps,
      root,
      sprites,
      leaves,
      exports,
      blocks: pb.blocks,
      functions: pb.functions,
    },
    stats: pb.stats,
  };
}
