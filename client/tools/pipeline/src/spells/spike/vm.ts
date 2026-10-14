/**
 * Máquina de efectos del spike (sprint 09 T1). Referencia para `packages/effects-vm` (T4): TS puro,
 * sin `node:*`, DOM ni Pixi. Ejecuta un `EffectProgram` sobre un árbol de clips abstracto y devuelve,
 * paso a paso (un paso = un frame a 60 fps), las hojas visibles con su matriz y su color.
 *
 * Semántica (ADR 0001, "Semántica de la máquina"): modelo de frame de Ruffle para AVM1 (lista de
 * ejecución con los clips más nuevos delante, `load` al instanciar, `enterFrame` y avance de la
 * cabeza lectora en cada paso, cola de acciones FIFO que se vacía al final), conversiones de SWF 7
 * (`undefined` -> NaN), propiedades de display que ignoran NaN, `_x/_y` truncados a twips, `_alpha`
 * en 8.8 y `removeMovieClip` solo en profundidades dinámicas.
 */
import type {
  ClipEventIR,
  Cx8,
  EffectProgram,
  FrameOp,
  FunctionIR,
  Instr,
  Matrix6,
  PlaceFields,
  SpriteIR,
} from "./ir";

// ---------------------------------------------------------------------------
// Tipos públicos
// ---------------------------------------------------------------------------

export interface Point {
  x: number;
  y: number;
}

export interface EffectInputs {
  /** nivel del hechizo (1-6) */
  level: number;
  /** grados, `atan2(destino - origen)` */
  angle: number;
  /** `Spell(spellId, level).elements` */
  params?: unknown;
  /** solo displayType 50/51 */
  cellFrom?: Point;
  cellTo?: Point;
  /** posición de la raíz (`mc._x`, `mc._y`) que fija el cliente según displayType */
  x?: number;
  y?: number;
  displayType: number;
  seed: number;
}

export type EffectEvent =
  | { type: "end" }
  | { type: "remove" }
  | { type: "sound"; id: string }
  | { type: "timeout" };

export interface VisibleClip {
  /** pieza horneada: `<charId>` o `<charId>r<ratio>` (morph) */
  piece: string;
  /** matriz de mundo (espacio del contenedor del efecto, px de Flash) */
  m: Matrix6;
  /** color concatenado; ausente = identidad */
  cx?: Cx8;
  /** esta hoja es la forma de la máscara `mask` (no se pinta) */
  mask?: number;
  /** máscaras activas, de fuera adentro */
  masks?: number[];
}

export interface StepResult {
  clips: VisibleClip[];
  events: EffectEvent[];
  done: boolean;
}

export interface VmDiagnostics {
  /** instrucciones ejecutadas */
  instructions: number;
  /** llamadas a métodos que no existen (`<objeto>.<método>`), por clave */
  unresolved: Record<string, number>;
  /** avisos (filtros, bloques cortados, etc.) */
  warnings: Record<string, number>;
}

/** Corte de seguridad del cliente (VISUAL_EFFECT_MAX_TIMER = 20000 ms a 60 fps). */
export const MAX_STEPS = 1200;
const MAX_INSTR_PER_RUN = 200_000;
const MAX_CALL_DEPTH = 64;
const TIMELINE_DEPTH_BIAS = 16384;

// ---------------------------------------------------------------------------
// Valores
// ---------------------------------------------------------------------------

type Value = undefined | null | boolean | number | string | AsObj;
type NativeFn = (vm: Vm, self: Value, args: Value[]) => Value;

class AsObj {
  readonly props = new Map<string, Value>();
  proto: AsObj | null = null;
}

class AsFunc extends AsObj {
  constructor(
    readonly native: NativeFn | null,
    readonly def: FunctionIR | null = null,
    readonly scope: Scope | null = null,
    readonly defTarget: Clip | null = null,
  ) {
    super();
  }
}

interface Scope {
  obj: AsObj;
  local: boolean;
  next: Scope | null;
}

interface Leaf {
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

interface Decomp {
  xs: number;
  ys: number;
  rot: number;
  skew: number;
}

class Clip extends AsObj {
  kind = "clip" as const;
  children: (Clip | Leaf)[] = [];
  frame = -1;
  playing = true;
  removed = false;
  scripted = false;
  visible = true;
  m: Matrix6 = [1, 0, 0, 1, 0, 0];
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

type Node = Clip | Leaf;

interface PlaceState extends PlaceFields {
  pid: number;
  c: number;
  ev?: ClipEventIR[];
}

type QueueItem =
  | { clip: Clip; block: number }
  | { clip: Clip; fn: AsFunc; args: Value[] };

interface Ctx {
  target: Clip;
  self: Value;
  scope: Scope;
  regs: Value[];
  depth: number;
}

const ident = (): Matrix6 => [1, 0, 0, 1, 0, 0];

function mul(p: Matrix6, c: Matrix6): Matrix6 {
  return [
    p[0] * c[0] + p[2] * c[1],
    p[1] * c[0] + p[3] * c[1],
    p[0] * c[2] + p[2] * c[3],
    p[1] * c[2] + p[3] * c[3],
    p[0] * c[4] + p[2] * c[5] + p[4],
    p[1] * c[4] + p[3] * c[5] + p[5],
  ];
}

function cxMul(p: Cx8 | null, c: Cx8 | null): Cx8 | null {
  if (!p) return c;
  if (!c) return p;
  return [
    p[0] * c[0],
    p[1] * c[1],
    p[2] * c[2],
    p[3] * c[3],
    p[4] + p[0] * c[4],
    p[5] + p[1] * c[5],
    p[6] + p[2] * c[6],
    p[7] + p[3] * c[7],
  ];
}

function isIdentityCx(c: Cx8): boolean {
  return (
    c[0] === 1 &&
    c[1] === 1 &&
    c[2] === 1 &&
    c[3] === 1 &&
    c[4] === 0 &&
    c[5] === 0 &&
    c[6] === 0 &&
    c[7] === 0
  );
}

const DISPLAY_PROPS = [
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
const DISPLAY_INDEX = new Map<string, number>(
  DISPLAY_PROPS.map((n, i) => [n, i]),
);

/** Número -> texto como AVM1 (15 cifras significativas). */
function numToStr(v: number): string {
  if (Number.isNaN(v)) return "NaN";
  if (v === Number.POSITIVE_INFINITY) return "Infinity";
  if (v === Number.NEGATIVE_INFINITY) return "-Infinity";
  if (Number.isInteger(v) && Math.abs(v) < 1e15) return String(v);
  return String(Number.parseFloat(v.toPrecision(15)));
}

/** Generador sembrado (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Máquina
// ---------------------------------------------------------------------------

export interface HostApi {
  /** fija una propiedad de display o variable en el clip de la ruta (relativa a la raíz) */
  setProp(path: string, prop: string, value: unknown): void;
  getProp(path: string, prop: string): unknown;
  /** llama a un método de MovieClip (`attachMovie`, `gotoAndPlay`...) en el clip de la ruta */
  call(path: string, method: string, args: unknown[]): void;
}

export type HostHook = (api: HostApi) => void;

export class Vm {
  readonly global = new AsObj();
  readonly mcProto = new AsObj();
  readonly diag: VmDiagnostics = {
    instructions: 0,
    unresolved: {},
    warnings: {},
  };
  readonly stage: Clip;
  readonly holder: Clip;
  root: Clip;
  private readonly ci: boolean;
  private readonly rng: () => number;
  private exec: Clip[] = [];
  private queue: QueueItem[] = [];
  private events: EffectEvent[] = [];
  private steps = 0;
  private done = false;
  private readonly states = new WeakMap<SpriteIR, Map<number, PlaceState>[]>();
  private onEnterFrameHook: HostHook | null = null;
  private onInitHook: HostHook | null = null;

  constructor(
    readonly program: EffectProgram,
    readonly inputs: EffectInputs,
  ) {
    this.ci = program.caseInsensitive;
    this.rng = mulberry32(inputs.seed);
    this.installGlobals();
    this.stage = new Clip(null, -1, null, 0, "_level0", null);
    this.stage.proto = this.mcProto;
    this.holder = new Clip(null, -1, this.stage, 50, "eff1", null);
    this.holder.proto = this.mcProto;
    this.stage.children.push(this.holder);
    // variables que `addEffect` pone en el contenedor antes de cargar el SWF
    this.setOwn(this.holder, "level", inputs.level);
    this.setOwn(this.holder, "params", this.toAs(inputs.params));
    this.setOwn(this.holder, "displayType", inputs.displayType);
    this.root = new Clip(program.root, 0, this.holder, 10, "mc", null);
    this.root.proto = this.mcProto;
    this.holder.children.push(this.root);
  }

  /** El cliente fija `mc.onEnterFrame` (displayType 30, 31, 40, 41): se ejecuta como un método más. */
  setOnEnterFrame(hook: HostHook | null): void {
    this.onEnterFrameHook = hook;
  }

  /** Lógica de `onLoadInit` por displayType (attachMovie de `shoot`, etc.). */
  setOnInit(hook: HostHook | null): void {
    this.onInitHook = hook;
  }

  // -- API del anfitrión ----------------------------------------------------

  readonly host: HostApi = {
    setProp: (path, prop, value) => {
      const c = this.clipAt(path);
      if (c) this.setMember(c, prop, this.toAs(value));
    },
    getProp: (path, prop) => {
      const c = this.clipAt(path);
      return c ? this.fromAs(this.getMember(c, prop)) : undefined;
    },
    call: (path, method, args) => {
      const c = this.clipAt(path);
      if (!c) return;
      const f = this.getMember(c, method);
      if (f instanceof AsFunc)
        this.callFunction(
          f,
          c,
          args.map((a) => this.toAs(a)),
          0,
        );
      this.drain();
    },
  };

  private clipAt(path: string): Clip | null {
    let c: Clip = this.root;
    if (path === "") return c;
    for (const seg of path.split(".")) {
      const n = this.childByName(c, seg);
      if (!(n instanceof Clip)) return null;
      c = n;
    }
    return c;
  }

  // -- Paso -------------------------------------------------------------------

  step(): StepResult {
    this.events = [];
    if (this.done) return { clips: [], events: [], done: true };
    if (this.steps === 0) {
      this.enterClip(this.root);
      this.drain();
      this.loadInit();
      this.drain();
    } else {
      const snapshot = this.exec.slice();
      for (const clip of snapshot) {
        if (clip.removed) continue;
        for (const ev of clip.events)
          if (ev.on.includes("enterFrame"))
            this.queue.push({ clip, block: ev.b });
        const oef = this.getMember(clip, "onEnterFrame");
        if (oef instanceof AsFunc) this.queue.push({ clip, fn: oef, args: [] });
        this.advance(clip);
      }
      this.drain();
      this.exec = this.exec.filter((c) => !c.removed);
    }
    this.steps += 1;
    if (!this.done && this.steps >= MAX_STEPS) {
      this.events.push({ type: "timeout" });
      this.done = true;
    }
    const clips = this.done ? [] : this.render();
    return { clips, events: this.events, done: this.done };
  }

  private loadInit(): void {
    const r = this.root;
    const i = this.inputs;
    this.setOwn(r, "level", i.level);
    this.setOwn(r, "angle", i.angle);
    this.setOwn(r, "params", this.toAs(i.params));
    if ([10, 11, 12, 30, 31, 40, 41, 50, 51].includes(i.displayType))
      this.setOwn(r, "_ACTION", new AsObj());
    if (i.displayType === 50 || i.displayType === 51) {
      this.setOwn(r, "cellFrom", this.toAs(i.cellFrom ?? { x: 0, y: 0 }));
      this.setOwn(r, "cellTo", this.toAs(i.cellTo ?? { x: 0, y: 0 }));
    }
    if (i.x !== undefined) this.setDisplay(r, 0, i.x);
    if (i.y !== undefined) this.setDisplay(r, 1, i.y);
    if (this.onInitHook) this.onInitHook(this.host);
    if (this.onEnterFrameHook) {
      const hook = this.onEnterFrameHook;
      this.setOwn(
        r,
        "onEnterFrame",
        new AsFunc(() => {
          hook(this.host);
          return undefined;
        }),
      );
    }
  }

  private draining = false;

  private drain(): void {
    if (this.draining) return;
    this.draining = true;
    try {
      this.drainQueue();
    } finally {
      this.draining = false;
    }
  }

  private drainQueue(): void {
    let guard = 0;
    while (this.queue.length > 0) {
      const it = this.queue.shift();
      if (!it || it.clip.removed) continue;
      guard += 1;
      if (guard > 100_000) {
        this.warn("queueOverflow");
        this.queue = [];
        break;
      }
      if ("block" in it) {
        this.runBlock(it.block, {
          target: it.clip,
          self: it.clip,
          scope: this.clipScope(it.clip),
          regs: [undefined, undefined, undefined, undefined],
          depth: 0,
        });
      } else {
        this.callFunction(it.fn, it.clip, it.args, 0);
      }
    }
  }

  private clipScope(c: Clip): Scope {
    return {
      obj: c,
      local: false,
      next: { obj: this.global, local: false, next: null },
    };
  }

  // -- Líneas de tiempo -------------------------------------------------------

  private stateAt(def: SpriteIR, f: number): Map<number, PlaceState> {
    let list = this.states.get(def);
    if (!list) {
      list = [];
      this.states.set(def, list);
    }
    for (let i = list.length; i <= f; i++) {
      const prev = i > 0 ? list[i - 1] : undefined;
      const cur = new Map<number, PlaceState>(prev ?? []);
      for (const op of def.timeline[i] ?? []) {
        if (op.t === "place") {
          const { t: _t, d, c, pid, replace: _r, ev, ...f } = op;
          const base = op.replace ? cur.get(d) : undefined;
          const s: PlaceState = { ...(base ?? {}), ...f, pid, c };
          if (ev) s.ev = ev;
          else delete s.ev;
          cur.set(d, s);
        } else if (op.t === "modify") {
          const s = cur.get(op.d);
          if (s) {
            const { t: _t, d: _d, ...f } = op;
            cur.set(op.d, { ...s, ...f });
          }
        } else if (op.t === "remove") cur.delete(op.d);
      }
      list.push(cur);
    }
    return list[f] ?? new Map();
  }

  private enterClip(clip: Clip): void {
    this.exec.unshift(clip);
    for (const ev of clip.events)
      if (ev.on.includes("load")) this.queue.push({ clip, block: ev.b });
    if (clip.def) this.goto(clip, 0);
  }

  private advance(clip: Clip): void {
    const def = clip.def;
    if (!def || !clip.playing || def.frames <= 1) return;
    const next = clip.frame + 1 >= def.frames ? 0 : clip.frame + 1;
    this.goto(clip, next);
  }

  private goto(clip: Clip, n: number): void {
    const def = clip.def;
    if (!def) return;
    const f = Math.max(0, Math.min(def.frames - 1, n));
    if (f === clip.frame) return;
    if (f === clip.frame + 1) {
      clip.frame = f;
      for (const op of def.timeline[f] ?? []) this.applyOp(clip, op);
      return;
    }
    clip.frame = f;
    const state = this.stateAt(def, f);
    for (const ch of clip.children.slice()) {
      if (ch.pid === null) continue;
      const s = state.get(ch.depth + TIMELINE_DEPTH_BIAS);
      if (!s || s.pid !== ch.pid) this.removeNode(ch);
      else this.updateFromState(ch, s);
    }
    for (const [d, s] of [...state].sort((a, b) => a[0] - b[0])) {
      const depth = d - TIMELINE_DEPTH_BIAS;
      const cur = clip.children.find((c) => c.depth === depth);
      if (cur && cur.pid === s.pid) continue;
      if (cur) this.removeNode(cur);
      this.createFromPlace(clip, d, s);
    }
    for (const op of def.timeline[f] ?? [])
      if (op.t === "do") this.queue.push({ clip, block: op.b });
  }

  private applyOp(clip: Clip, op: FrameOp): void {
    switch (op.t) {
      case "place": {
        const depth = op.d - TIMELINE_DEPTH_BIAS;
        const cur = clip.children.find((c) => c.depth === depth);
        let base: PlaceFields = {};
        if (cur) {
          if (op.replace) base = this.fieldsOf(cur);
          this.removeNode(cur);
        }
        const { t: _t, d: _d, c, pid, replace: _r, ev, ...f } = op;
        const s: PlaceState = { ...base, ...f, pid, c };
        if (ev) s.ev = ev;
        this.createFromPlace(clip, op.d, s);
        break;
      }
      case "modify": {
        const ch = clip.children.find(
          (c) => c.depth === op.d - TIMELINE_DEPTH_BIAS && c.pid !== null,
        );
        if (ch) this.updateFromState(ch, op);
        break;
      }
      case "remove": {
        const ch = clip.children.find(
          (c) => c.depth === op.d - TIMELINE_DEPTH_BIAS && c.pid !== null,
        );
        if (ch) this.removeNode(ch);
        break;
      }
      case "do":
        this.queue.push({ clip, block: op.b });
        break;
    }
  }

  private fieldsOf(n: Node): PlaceFields {
    const f: PlaceFields = { m: n.m };
    if (n.cx) f.cx = n.cx;
    if (n.kind === "leaf") f.ratio = n.ratio;
    else if (n.name) f.name = n.name;
    if (n.clipDepth) f.clip = n.clipDepth;
    return f;
  }

  private updateFromState(n: Node, s: PlaceFields): void {
    if (n.kind === "leaf") {
      if (s.m) n.m = s.m;
      if (s.cx) n.cx = s.cx;
      if (s.ratio !== undefined) n.ratio = s.ratio;
      return;
    }
    if (n.scripted) return;
    if (s.m) {
      n.m = s.m;
      n.dec = null;
    }
    if (s.cx) n.cx = s.cx;
  }

  private createFromPlace(parent: Clip, d: number, s: PlaceState): Node {
    const depth = d - TIMELINE_DEPTH_BIAS;
    const sprite = this.program.sprites[String(s.c)];
    if (s.filters) this.warn("filters");
    if (s.blend !== undefined && s.blend > 1) this.warn("blend");
    if (!sprite) {
      const leaf: Leaf = {
        kind: "leaf",
        charId: s.c,
        depth,
        pid: s.pid,
        m: s.m ?? ident(),
        cx: s.cx ?? null,
        ratio: s.ratio ?? 0,
        clipDepth: s.clip ?? 0,
        parent,
      };
      if (!this.program.leaves[String(s.c)]) this.warn("unknownCharacter");
      this.insert(parent, leaf);
      return leaf;
    }
    const clip = new Clip(sprite, s.c, parent, depth, s.name ?? "", s.pid);
    clip.proto = this.mcProto;
    clip.m = s.m ?? ident();
    clip.cx = s.cx ?? null;
    clip.clipDepth = s.clip ?? 0;
    clip.events = s.ev ?? [];
    if (!s.name) clip.name = `instance${this.instanceSeq++}`;
    this.insert(parent, clip);
    this.enterClip(clip);
    return clip;
  }

  private instanceSeq = 1;

  private insert(parent: Clip, n: Node): void {
    const i = parent.children.findIndex((c) => c.depth > n.depth);
    if (i < 0) parent.children.push(n);
    else parent.children.splice(i, 0, n);
  }

  private removeNode(n: Node): void {
    const p = n.parent;
    if (p) {
      const i = p.children.indexOf(n);
      if (i >= 0) p.children.splice(i, 1);
    }
    if (n.kind === "clip") this.markRemoved(n);
  }

  private markRemoved(c: Clip): void {
    c.removed = true;
    if (c === this.root || c === this.holder) {
      if (!this.done) this.events.push({ type: "remove" });
      this.done = true;
    }
    for (const ch of c.children) if (ch.kind === "clip") this.markRemoved(ch);
  }

  // -- Pintado ----------------------------------------------------------------

  private render(): VisibleClip[] {
    const out: VisibleClip[] = [];
    if (!this.holder.visible || this.root.removed) return out;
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
            this.program.leaves[String(n.charId)]?.kind === "morph"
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
        // una máscara tapa a los hermanos con profundidad hasta su clipDepth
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
    walk(this.root, ident(), this.holder.cx, [], null);
    return out;
  }

  // -- Propiedades ------------------------------------------------------------

  private key(name: string): string {
    return this.ci ? name.toLowerCase() : name;
  }

  private setOwn(o: AsObj, name: string, v: Value): void {
    o.props.set(this.key(name), v);
  }

  private childByName(c: Clip, name: string): Node | undefined {
    const k = this.key(name);
    for (const ch of c.children)
      if (ch.kind === "clip" && this.key(ch.name) === k) return ch;
    return undefined;
  }

  private decomp(c: Clip): Decomp {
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

  private recompose(c: Clip): void {
    const d = this.decomp(c);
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

  private bounds(n: Node, m: Matrix6): [number, number, number, number] | null {
    if (n.kind === "leaf") {
      const l = this.program.leaves[String(n.charId)];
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
      return [
        Math.min(...xs),
        Math.max(...xs),
        Math.min(...ys),
        Math.max(...ys),
      ];
    }
    const mm = mul(m, n.m);
    let r: [number, number, number, number] | null = null;
    for (const ch of n.children) {
      const b = this.bounds(ch, mm);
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

  private targetPath(c: Clip): string {
    const parts: string[] = [];
    for (let x: Clip | null = c; x && x !== this.stage; x = x.parent)
      parts.unshift(x.name);
    return `/${parts.join("/")}`;
  }

  private getDisplay(c: Clip, i: number): Value {
    switch (i) {
      case 0:
        return c.m[4];
      case 1:
        return c.m[5];
      case 2:
        return this.decomp(c).xs * 100;
      case 3:
        return this.decomp(c).ys * 100;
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
        const b = this.bounds(c, ident());
        if (!b) return 0;
        return i === 8 ? b[1] - b[0] : b[3] - b[2];
      }
      case 10: {
        let deg = (this.decomp(c).rot * 180) / Math.PI;
        deg %= 360;
        if (deg > 180) deg -= 360;
        else if (deg < -180) deg += 360;
        return deg;
      }
      case 11:
        return this.targetPath(c);
      case 13:
        return c.name;
      default:
        this.warn(`getProperty${i}`);
        return undefined;
    }
  }

  /** Propiedad de display; NaN y `undefined` se ignoran (como Flash). */
  private setDisplay(c: Clip, i: number, raw: Value): void {
    if (i === 13) {
      c.name = this.toStr(raw);
      return;
    }
    if (raw === undefined || raw === null) return;
    const v = this.toNum(raw);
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
        const d = this.decomp(c);
        if (i === 2) d.xs = v / 100;
        else d.ys = v / 100;
        this.recompose(c);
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
        const b = this.bounds(c, ident());
        if (!b) return;
        const cur = i === 8 ? b[1] - b[0] : b[3] - b[2];
        if (cur === 0) return;
        const d = this.decomp(c);
        if (i === 8) d.xs *= v / cur;
        else d.ys *= v / cur;
        this.recompose(c);
        c.scripted = true;
        return;
      }
      case 10: {
        let deg = v % 360;
        if (deg > 180) deg -= 360;
        else if (deg < -180) deg += 360;
        this.decomp(c).rot = (deg * Math.PI) / 180;
        this.recompose(c);
        c.scripted = true;
        return;
      }
      default:
        this.warn(`setProperty${i}`);
    }
  }

  private getMember(o: Value, name: string): Value {
    if (!(o instanceof AsObj)) {
      if (typeof o === "string" && name === "length") return o.length;
      return undefined;
    }
    const k = this.key(name);
    if (o.props.has(k)) return o.props.get(k);
    if (o instanceof Clip) {
      const di = DISPLAY_INDEX.get(name.toLowerCase());
      if (di !== undefined) return this.getDisplay(o, di);
      if (name === "_parent")
        return o.parent && o.parent !== this.stage ? o.parent : undefined;
      const ch = this.childByName(o, name);
      if (ch) return ch as Clip;
    }
    for (let p = o.proto; p; p = p.proto)
      if (p.props.has(k)) return p.props.get(k);
    return undefined;
  }

  private hasMember(o: AsObj, name: string): boolean {
    const k = this.key(name);
    if (o.props.has(k)) return true;
    if (o instanceof Clip) {
      if (DISPLAY_INDEX.has(name.toLowerCase()) || name === "_parent")
        return true;
      if (this.childByName(o, name)) return true;
    }
    for (let p = o.proto; p; p = p.proto) if (p.props.has(k)) return true;
    return false;
  }

  private setMember(o: Value, name: string, v: Value): void {
    if (!(o instanceof AsObj)) return;
    if (o instanceof Clip) {
      const di = DISPLAY_INDEX.get(name.toLowerCase());
      if (di !== undefined) {
        this.setDisplay(o, di, v);
        return;
      }
    }
    o.props.set(this.key(name), v);
  }

  // -- Conversiones (SWF 7) ---------------------------------------------------

  private toNum(v: Value): number {
    if (v === undefined || v === null)
      return this.program.swfVersion < 7 ? 0 : Number.NaN;
    if (typeof v === "boolean") return v ? 1 : 0;
    if (typeof v === "number") return v;
    if (typeof v === "string") {
      if (v.trim() === "") return Number.NaN;
      return Number(v);
    }
    return Number.NaN;
  }

  private toStr(v: Value): string {
    if (v === undefined) return this.program.swfVersion < 7 ? "" : "undefined";
    if (v === null) return "null";
    if (typeof v === "boolean") return v ? "true" : "false";
    if (typeof v === "number") return numToStr(v);
    if (typeof v === "string") return v;
    if (v instanceof Clip)
      return `_level0${this.targetPath(v).replace(/\//g, ".")}`;
    if (v instanceof AsFunc) return "[type Function]";
    return "[object Object]";
  }

  private toBool(v: Value): boolean {
    if (v === undefined || v === null) return false;
    if (typeof v === "boolean") return v;
    if (typeof v === "number") return v !== 0 && !Number.isNaN(v);
    if (typeof v === "string")
      return this.program.swfVersion >= 7 ? v.length > 0 : this.toNum(v) !== 0;
    return true;
  }

  private toInt32(v: Value): number {
    const n = this.toNum(v);
    return Number.isFinite(n) ? n | 0 : 0;
  }

  private looseEq(a: Value, b: Value): boolean {
    const an = a === undefined || a === null;
    const bn = b === undefined || b === null;
    if (an || bn) return an && bn;
    if (typeof a === typeof b) return a === b;
    if (a instanceof AsObj || b instanceof AsObj) return false;
    return this.toNum(a) === this.toNum(b);
  }

  private less(a: Value, b: Value): Value {
    if (typeof a === "string" && typeof b === "string") return a < b;
    const x = this.toNum(a);
    const y = this.toNum(b);
    if (Number.isNaN(x) || Number.isNaN(y)) return undefined;
    return x < y;
  }

  toAs(v: unknown): Value {
    if (
      v === undefined ||
      v === null ||
      typeof v === "number" ||
      typeof v === "string" ||
      typeof v === "boolean"
    )
      return v;
    if (v instanceof AsObj) return v;
    if (typeof v === "object") {
      const o = new AsObj();
      for (const [k, x] of Object.entries(v as Record<string, unknown>))
        o.props.set(this.key(k), this.toAs(x));
      return o;
    }
    return undefined;
  }

  private fromAs(v: Value): unknown {
    if (v instanceof AsObj) return "[object]";
    return v;
  }

  // -- Nombres y rutas --------------------------------------------------------

  private special(name: string, ctx: Ctx): Value | null {
    switch (name) {
      case "this":
        return ctx.self;
      case "_root":
      case "_level0":
        return this.stage;
      case "_global":
        return this.global;
      case "_parent":
        return ctx.target.parent && ctx.target.parent !== this.stage
          ? ctx.target.parent
          : undefined;
      default:
        return null;
    }
  }

  /** Ruta con puntos o barras (`_parent._parent.x`, `../x`, `/x`). */
  private resolvePath(path: string, ctx: Ctx): Value {
    let segs: string[];
    let cur: Value;
    if (path.includes("/")) {
      segs = path.split("/");
      if (segs[0] === "") {
        cur = this.stage;
        segs = segs.slice(1);
      } else cur = ctx.target;
      for (const s of segs) {
        if (s === "" || s === ".") continue;
        if (s === "..")
          cur = cur instanceof Clip ? (cur.parent ?? undefined) : undefined;
        else cur = this.getMember(cur, s);
      }
      return cur;
    }
    segs = path.split(".");
    const first = segs[0] ?? "";
    const sp = this.special(first, ctx);
    cur = sp !== null ? sp : this.lookup(first, ctx);
    for (const s of segs.slice(1)) cur = this.getMember(cur, s);
    return cur;
  }

  private lookup(name: string, ctx: Ctx): Value {
    for (let s: Scope | null = ctx.scope; s; s = s.next)
      if (this.hasMember(s.obj, name)) return this.getMember(s.obj, name);
    return undefined;
  }

  private getVariable(name: string, ctx: Ctx): Value {
    if (name.includes(":")) {
      const i = name.lastIndexOf(":");
      return this.getMember(
        this.resolvePath(name.slice(0, i), ctx),
        name.slice(i + 1),
      );
    }
    if (name.includes(".") || name.includes("/"))
      return this.resolvePath(name, ctx);
    const sp = this.special(name, ctx);
    if (sp !== null) return sp;
    return this.lookup(name, ctx);
  }

  private setVariable(name: string, v: Value, ctx: Ctx): void {
    const sep = Math.max(name.lastIndexOf("."), name.lastIndexOf(":"));
    if (sep > 0 || name.includes("/")) {
      const cut = sep > 0 ? sep : name.lastIndexOf("/");
      this.setMember(
        this.resolvePath(name.slice(0, cut), ctx),
        name.slice(cut + 1),
        v,
      );
      return;
    }
    for (let s: Scope | null = ctx.scope; s; s = s.next) {
      if (!s.local || this.hasMember(s.obj, name)) {
        this.setMember(s.obj, name, v);
        return;
      }
    }
  }

  private targetOf(v: Value, ctx: Ctx): Clip | null {
    if (v instanceof Clip) return v;
    const s = this.toStr(v);
    if (s === "") return ctx.target;
    const r = this.resolvePath(s, ctx);
    return r instanceof Clip ? r : null;
  }

  // -- Ejecución --------------------------------------------------------------

  private runBlock(b: number, ctx: Ctx): Value {
    const code = this.program.blocks[b];
    if (!code) return undefined;
    const st: Value[] = [];
    const pop = (): Value => (st.length ? st.pop() : undefined);
    let pc = 0;
    let budget = MAX_INSTR_PER_RUN;
    while (pc < code.length) {
      if (--budget < 0) {
        this.warn("instructionBudget");
        return undefined;
      }
      const ins = code[pc] as Instr;
      pc += 1;
      this.diag.instructions += 1;
      switch (ins.op) {
        case "Push":
          for (const a of ins.a) {
            if (a !== null && typeof a === "object") {
              st.push("reg" in a ? ctx.regs[a.reg] : undefined);
            } else st.push(a);
          }
          break;
        case "Pop":
          pop();
          break;
        case "PushDuplicate": {
          const v = pop();
          st.push(v, v);
          break;
        }
        case "StackSwap": {
          const a = pop();
          const c = pop();
          st.push(a, c);
          break;
        }
        case "Add": {
          const y = this.toNum(pop());
          st.push(this.toNum(pop()) + y);
          break;
        }
        case "Add2": {
          const y = pop();
          const x = pop();
          if (
            typeof x === "string" ||
            typeof y === "string" ||
            x instanceof Clip ||
            y instanceof Clip
          )
            st.push(this.toStr(x) + this.toStr(y));
          else st.push(this.toNum(x) + this.toNum(y));
          break;
        }
        case "Subtract": {
          const y = this.toNum(pop());
          st.push(this.toNum(pop()) - y);
          break;
        }
        case "Multiply": {
          const y = this.toNum(pop());
          st.push(this.toNum(pop()) * y);
          break;
        }
        case "Divide": {
          const y = this.toNum(pop());
          st.push(this.toNum(pop()) / y);
          break;
        }
        case "Modulo": {
          const y = this.toNum(pop());
          st.push(this.toNum(pop()) % y);
          break;
        }
        case "Increment":
          st.push(this.toNum(pop()) + 1);
          break;
        case "Decrement":
          st.push(this.toNum(pop()) - 1);
          break;
        case "BitAnd": {
          const y = this.toInt32(pop());
          st.push(this.toInt32(pop()) & y);
          break;
        }
        case "BitOr": {
          const y = this.toInt32(pop());
          st.push(this.toInt32(pop()) | y);
          break;
        }
        case "BitXor": {
          const y = this.toInt32(pop());
          st.push(this.toInt32(pop()) ^ y);
          break;
        }
        case "BitLShift": {
          const y = this.toInt32(pop());
          st.push(this.toInt32(pop()) << (y & 31));
          break;
        }
        case "BitRShift": {
          const y = this.toInt32(pop());
          st.push(this.toInt32(pop()) >> (y & 31));
          break;
        }
        case "BitURShift": {
          const y = this.toInt32(pop());
          st.push(this.toInt32(pop()) >>> (y & 31));
          break;
        }
        case "Equals": {
          const y = this.toNum(pop());
          st.push(this.toNum(pop()) === y);
          break;
        }
        case "Equals2": {
          const y = pop();
          st.push(this.looseEq(pop(), y));
          break;
        }
        case "StrictEquals": {
          const y = pop();
          st.push(pop() === y);
          break;
        }
        case "Less": {
          const y = this.toNum(pop());
          st.push(this.toNum(pop()) < y);
          break;
        }
        case "Less2": {
          const y = pop();
          st.push(this.less(pop(), y));
          break;
        }
        case "Greater": {
          const y = pop();
          st.push(this.less(y, pop()));
          break;
        }
        case "And": {
          const y = this.toBool(pop());
          st.push(this.toBool(pop()) && y);
          break;
        }
        case "Or": {
          const y = this.toBool(pop());
          st.push(this.toBool(pop()) || y);
          break;
        }
        case "Not":
          st.push(!this.toBool(pop()));
          break;
        case "ToNumber":
          st.push(this.toNum(pop()));
          break;
        case "ToInteger": {
          const n = this.toNum(pop());
          st.push(Number.isFinite(n) ? Math.trunc(n) : Number.isNaN(n) ? 0 : n);
          break;
        }
        case "ToString":
          st.push(this.toStr(pop()));
          break;
        case "TypeOf": {
          const v = pop();
          st.push(
            v === undefined
              ? "undefined"
              : v === null
                ? "null"
                : v instanceof Clip
                  ? "movieclip"
                  : v instanceof AsFunc
                    ? "function"
                    : v instanceof AsObj
                      ? "object"
                      : typeof v,
          );
          break;
        }
        case "Trace":
          pop();
          break;
        case "RandomNumber": {
          const n = Math.floor(this.toNum(pop()));
          st.push(n > 0 ? Math.floor(this.rng() * n) : 0);
          break;
        }
        case "StoreRegister":
          ctx.regs[ins.r] = st.length ? st[st.length - 1] : undefined;
          break;
        case "If":
          if (this.toBool(pop())) pc = ins.t;
          break;
        case "Jump":
          pc = ins.t;
          break;
        case "GetVariable":
          st.push(this.getVariable(this.toStr(pop()), ctx));
          break;
        case "SetVariable": {
          const v = pop();
          this.setVariable(this.toStr(pop()), v, ctx);
          break;
        }
        case "DefineLocal": {
          const v = pop();
          const n = this.toStr(pop());
          const s = ctx.scope.local ? ctx.scope.obj : ctx.target;
          this.setMember(s, n, v);
          break;
        }
        case "DefineLocal2": {
          const n = this.toStr(pop());
          const s = ctx.scope.local ? ctx.scope.obj : ctx.target;
          if (!this.hasMember(s, n)) this.setMember(s, n, undefined);
          break;
        }
        case "Delete": {
          const n = this.toStr(pop());
          const o = pop();
          st.push(o instanceof AsObj ? o.props.delete(this.key(n)) : false);
          break;
        }
        case "Delete2": {
          const n = this.toStr(pop());
          let ok = false;
          for (let sc: Scope | null = ctx.scope; sc && !ok; sc = sc.next)
            ok = sc.obj.props.delete(this.key(n));
          st.push(ok);
          break;
        }
        case "GetMember": {
          const n = this.toStr(pop());
          st.push(this.getMember(pop(), n));
          break;
        }
        case "SetMember": {
          const v = pop();
          const n = this.toStr(pop());
          this.setMember(pop(), n, v);
          break;
        }
        case "GetProperty": {
          const i = this.toNum(pop());
          const t = this.targetOf(pop(), ctx);
          st.push(t ? this.getDisplay(t, i) : undefined);
          break;
        }
        case "SetProperty": {
          const v = pop();
          const i = this.toNum(pop());
          const t = this.targetOf(pop(), ctx);
          if (t) this.setDisplay(t, i, v);
          break;
        }
        case "CallMethod": {
          const name = pop();
          const obj = pop();
          const n = this.toNum(pop());
          const args: Value[] = [];
          for (let i = 0; i < n; i++) args.push(pop());
          let fn: Value;
          let self: Value = obj;
          if (name === undefined || name === "") {
            fn = obj;
            self = undefined;
          } else fn = this.getMember(obj, this.toStr(name));
          if (fn instanceof AsFunc)
            st.push(this.callFunction(fn, self, args, ctx.depth + 1));
          else {
            this.unresolved(
              `${obj === undefined ? "undefined" : obj instanceof Clip ? "MovieClip" : "Object"}.${this.toStr(name)}`,
            );
            st.push(undefined);
          }
          break;
        }
        case "CallFunction": {
          const name = this.toStr(pop());
          const n = this.toNum(pop());
          const args: Value[] = [];
          for (let i = 0; i < n; i++) args.push(pop());
          const fn = this.getVariable(name, ctx);
          if (fn instanceof AsFunc)
            st.push(this.callFunction(fn, ctx.target, args, ctx.depth + 1));
          else {
            this.unresolved(`function.${name}`);
            st.push(undefined);
          }
          break;
        }
        case "DefineFunction":
        case "DefineFunction2": {
          const def = this.program.functions[ins.fn];
          if (!def) break;
          const f = new AsFunc(null, def, ctx.scope, ctx.target);
          if (def.name) this.setVariable(def.name, f, ctx);
          else st.push(f);
          break;
        }
        case "Return":
          return pop();
        case "Play":
          ctx.target.playing = true;
          break;
        case "Stop":
          ctx.target.playing = false;
          break;
        case "NextFrame":
          this.goto(ctx.target, ctx.target.frame + 1);
          ctx.target.playing = false;
          break;
        case "PrevFrame":
          this.goto(ctx.target, ctx.target.frame - 1);
          ctx.target.playing = false;
          break;
        case "GotoFrame":
          this.goto(ctx.target, ins.f);
          ctx.target.playing = false;
          break;
        case "GoToLabel":
          this.gotoLabel(ctx.target, ins.l, false);
          break;
        case "GotoFrame2": {
          const v = pop();
          let target = ctx.target;
          let frame: Value = v;
          if (typeof v === "string" && v.includes(":")) {
            const i = v.lastIndexOf(":");
            const t = this.targetOf(v.slice(0, i), ctx);
            if (!t) break;
            target = t;
            frame = v.slice(i + 1);
          }
          this.gotoValue(target, frame, ins.play, ins.bias);
          break;
        }
        case "RemoveSprite": {
          const t = this.targetOf(pop(), ctx);
          if (t) this.removeMovieClip(t);
          break;
        }
      }
    }
    return undefined;
  }

  private gotoValue(c: Clip, frame: Value, play: boolean, bias = 0): void {
    if (typeof frame === "string") {
      const n = Number(frame);
      if (frame.trim() !== "" && !Number.isNaN(n)) {
        this.goto(c, Math.trunc(n) - 1 + bias);
        c.playing = play;
      } else this.gotoLabel(c, frame, play);
      return;
    }
    const n = this.toNum(frame);
    if (Number.isNaN(n)) return;
    this.goto(c, Math.trunc(n) - 1 + bias);
    c.playing = play;
  }

  private gotoLabel(c: Clip, label: string, play: boolean): void {
    const labels = c.def?.labels ?? {};
    let f = labels[label];
    if (f === undefined) {
      const k = label.toLowerCase();
      for (const [l, v] of Object.entries(labels))
        if (l.toLowerCase() === k) f = v;
    }
    if (f === undefined) {
      this.warn("labelMissing");
      return;
    }
    this.goto(c, f);
    c.playing = play;
  }

  callFunction(f: AsFunc, self: Value, args: Value[], depth: number): Value {
    if (f.native) return f.native(this, self, args);
    const def = f.def;
    if (!def) return undefined;
    if (depth > MAX_CALL_DEPTH) {
      this.warn("callDepth");
      return undefined;
    }
    const act = new AsObj();
    const regs: Value[] = new Array(Math.max(4, def.regs)).fill(undefined);
    const target = self instanceof Clip ? self : (f.defTarget ?? this.root);
    if (def.flags) {
      // DefineFunction2: registros precargados en orden (this, arguments, super, _root, _parent, _global)
      let r = 1;
      const fl = def.flags;
      if (fl & 0x01) regs[r++] = self;
      if (fl & 0x04) regs[r++] = undefined;
      if (fl & 0x10) regs[r++] = undefined;
      if (fl & 0x40) regs[r++] = this.stage;
      if (fl & 0x80)
        regs[r++] =
          target.parent && target.parent !== this.stage
            ? target.parent
            : undefined;
      if (fl & 0x100) regs[r++] = this.global;
    }
    def.params.forEach((p, i) => {
      const v = args[i];
      if (p.r > 0) regs[p.r] = v;
      else act.props.set(this.key(p.name), v);
    });
    const scope: Scope = {
      obj: act,
      local: true,
      next: f.scope ?? this.clipScope(target),
    };
    return this.runBlock(def.body, {
      target,
      self,
      scope,
      regs,
      depth,
    });
  }

  // -- Métodos de MovieClip y globales ----------------------------------------

  private removeMovieClip(c: Clip): void {
    // Flash solo borra clips en profundidades dinámicas (0 .. 1048575); los de la línea de
    // tiempo (negativas) no se borran. La raíz (`mc`, 10) y el contenedor (`eff<n>`) sí.
    if (c.depth >= 0 && c.depth < 1048576) this.removeNode(c);
  }

  private attachMovie(
    parent: Clip,
    symbol: string,
    name: string,
    depth: number,
    init: Value,
  ): Value {
    const id = this.program.exports[symbol];
    const def = id === undefined ? undefined : this.program.sprites[String(id)];
    if (id === undefined || !def) {
      this.unresolved(`attachMovie.${symbol}`);
      return undefined;
    }
    const old = parent.children.find((ch) => ch.depth === depth);
    if (old) this.removeNode(old);
    const c = new Clip(def, id, parent, depth, name, null);
    c.proto = this.mcProto;
    if (init instanceof AsObj)
      for (const [k, v] of init.props) this.setMember(c, k, v);
    this.insert(parent, c);
    this.enterClip(c);
    return c;
  }

  private installGlobals(): void {
    const fn = (f: NativeFn) => new AsFunc(f);
    const self = (s: Value): Clip | null => (s instanceof Clip ? s : null);
    const p = this.mcProto;
    const def = (name: string, f: NativeFn) =>
      p.props.set(this.key(name), fn(f));
    def("attachMovie", (vm, s, a) => {
      const c = self(s);
      if (!c) return undefined;
      return vm.attachMovie(
        c,
        vm.toStr(a[0]),
        vm.toStr(a[1]),
        Math.trunc(vm.toNum(a[2])),
        a[3],
      );
    });
    def("duplicateMovieClip", (vm, s, a) => {
      const c = self(s);
      if (!c?.parent || !c.def) return undefined;
      const depth = Math.trunc(vm.toNum(a[1]));
      const old = c.parent.children.find((ch) => ch.depth === depth);
      if (old) vm.removeNode(old);
      const d = new Clip(
        c.def,
        c.charId,
        c.parent,
        depth,
        vm.toStr(a[0]),
        null,
      );
      d.proto = vm.mcProto;
      d.m = [...c.m];
      d.cx = c.cx ? [...c.cx] : null;
      d.events = c.events;
      vm.insert(c.parent, d);
      vm.enterClip(d);
      return d;
    });
    def("removeMovieClip", (vm, s) => {
      const c = self(s);
      if (c) vm.removeMovieClip(c);
      return undefined;
    });
    def("play", (_vm, s) => {
      const c = self(s);
      if (c) c.playing = true;
      return undefined;
    });
    def("stop", (_vm, s) => {
      const c = self(s);
      if (c) c.playing = false;
      return undefined;
    });
    def("gotoAndPlay", (vm, s, a) => {
      const c = self(s);
      if (c) vm.gotoValue(c, a[0], true);
      return undefined;
    });
    def("gotoAndStop", (vm, s, a) => {
      const c = self(s);
      if (c) vm.gotoValue(c, a[0], false);
      return undefined;
    });
    def("nextFrame", (vm, s) => {
      const c = self(s);
      if (c) {
        vm.goto(c, c.frame + 1);
        c.playing = false;
      }
      return undefined;
    });
    def("prevFrame", (vm, s) => {
      const c = self(s);
      if (c) {
        vm.goto(c, c.frame - 1);
        c.playing = false;
      }
      return undefined;
    });
    def("getDepth", (_vm, s) => self(s)?.depth);
    def("getNextHighestDepth", (_vm, s) => {
      const c = self(s);
      if (!c) return undefined;
      return Math.max(0, ...c.children.map((ch) => ch.depth + 1));
    });
    def("swapDepths", (vm, s, a) => {
      const c = self(s);
      const parent = c?.parent;
      if (!c || !parent) return undefined;
      const t = a[0];
      const depth = t instanceof Clip ? t.depth : Math.trunc(vm.toNum(t));
      if (Number.isNaN(depth)) return undefined;
      const other = parent.children.find((ch) => ch.depth === depth);
      parent.children.splice(parent.children.indexOf(c), 1);
      if (other) {
        parent.children.splice(parent.children.indexOf(other), 1);
        other.depth = c.depth;
        other.pid = null;
        vm.insert(parent, other);
      }
      c.depth = depth;
      c.pid = null;
      vm.insert(parent, c);
      return undefined;
    });
    def("end", (vm) => {
      vm.events.push({ type: "end" });
      return undefined;
    });
    def("getBounds", () => undefined);
    def("hitTest", () => false);

    const math = new AsObj();
    const mdef = (name: string, f: (...x: number[]) => number) =>
      math.props.set(
        this.key(name),
        fn((vm, _s, a) => f(...a.map((v) => vm.toNum(v)))),
      );
    mdef("abs", Math.abs);
    mdef("sin", Math.sin);
    mdef("cos", Math.cos);
    mdef("tan", Math.tan);
    mdef("asin", Math.asin);
    mdef("acos", Math.acos);
    mdef("atan", Math.atan);
    mdef("atan2", Math.atan2);
    mdef("sqrt", Math.sqrt);
    mdef("pow", Math.pow);
    mdef("exp", Math.exp);
    mdef("log", Math.log);
    mdef("floor", Math.floor);
    mdef("ceil", Math.ceil);
    mdef("round", (x = 0) => Math.floor(x + 0.5));
    mdef("min", (x = Number.NaN, y = Number.NaN) => Math.min(x, y));
    mdef("max", (x = Number.NaN, y = Number.NaN) => Math.max(x, y));
    math.props.set(
      this.key("random"),
      fn((vm) => vm.rng()),
    );
    math.props.set(this.key("PI"), Math.PI);
    math.props.set(this.key("E"), Math.E);
    math.props.set(this.key("SQRT2"), Math.SQRT2);
    this.global.props.set(this.key("Math"), math);

    const soma = new AsObj();
    soma.props.set(
      this.key("playSound"),
      fn((vm, _s, a) => {
        vm.events.push({ type: "sound", id: vm.toStr(a[0]) });
        return undefined;
      }),
    );
    this.global.props.set(this.key("SOMA"), soma);

    // GAC.* desde un efecto no hace nada en el cliente Flash: getSpriteData busca el sprite por
    // prefijo de _target (GlobalSpriteHandler.as:478-494) y el efecto cuelga del contenedor de
    // efectos, no de un sprite (VisualEffectHandler.as:35-37). Solo se cuenta como aviso.
    const gac = new AsObj();
    for (const n of ["applyColor", "applyAnim", "applyEnd", "applyAccessory"])
      gac.props.set(
        this.key(n),
        fn((vm) => {
          vm.warn(`ignored:GAC.${n}`);
          return undefined;
        }),
      );
    this.global.props.set(this.key("GAC"), gac);
  }

  warn(code: string): void {
    this.diag.warnings[code] = (this.diag.warnings[code] ?? 0) + 1;
  }

  private unresolved(code: string): void {
    this.diag.unresolved[code] = (this.diag.unresolved[code] ?? 0) + 1;
  }
}

/** API del sprint (T4): `createEffect(program, inputs) -> Effect`. */
export function createEffect(program: EffectProgram, inputs: EffectInputs): Vm {
  return new Vm(program, inputs);
}
