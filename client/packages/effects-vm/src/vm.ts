/**
 * Máquina de efectos (sprint 09 T4, ADR 0001). TS puro, sin `node:*`, DOM ni Pixi. Ejecuta un
 * `EffectProgram` (el SWF de un hechizo procedural convertido a JSON por el pipeline) sobre un árbol
 * de clips abstracto y devuelve, paso a paso (un paso = un frame a 60 fps), las hojas visibles con su
 * matriz de mundo, su color y sus máscaras.
 *
 * Semántica (ADR 0001, "Semántica de la máquina"): modelo de frame de Ruffle para AVM1 (lista de
 * ejecución con los clips más nuevos delante, `load` al instanciar, `enterFrame` y avance de la
 * cabeza lectora en cada paso, cola de acciones FIFO que se vacía al final), conversiones de SWF 7
 * (`undefined` -> NaN), propiedades de display que ignoran NaN, `_x/_y` truncados a twips, `_alpha`
 * en 8.8 y `removeMovieClip` solo en profundidades dinámicas.
 *
 * Fuente de las entradas que fija el cliente: LOADER_AS/ank/battlefield/VisualEffectHandler.as:26-232.
 * `end()` en MovieClip.prototype: LOADER_AS/ank/utils/MovieClipExtensions.as:34 (cliente Flash).
 */
import {
  AsFunc,
  AsObj,
  Clip,
  insertNode,
  type Leaf,
  type Node,
  renderLeaves,
  type Scope,
  TIMELINE_DEPTH_BIAS,
  type Value,
  visibleParent,
} from "./clip-tree";
import { Convert } from "./convert";
import type {
  ClipEventIR,
  EffectProgram,
  FrameOp,
  Instr,
  PlaceFields,
  SpriteIR,
} from "./ir";
import { MATH_CONSTANTS, MATH_FUNCTIONS } from "./math";
import {
  childByName,
  getDisplay,
  getMember,
  hasMember,
  type PropEnv,
  setDisplay,
  setMember,
} from "./props";
import { mulberry32 } from "./rng";
import {
  type EffectDiagnostics,
  type EffectEvent,
  type EffectInputs,
  type HostApi,
  type HostHook,
  MAX_STEPS,
  type StepResult,
} from "./types";

const MAX_INSTR_PER_RUN = 200_000;
const MAX_CALL_DEPTH = 64;
const MAX_QUEUE_ITEMS = 100_000;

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

export class Effect {
  readonly global = new AsObj();
  readonly mcProto = new AsObj();
  readonly diag: EffectDiagnostics = {
    instructions: 0,
    unresolved: {},
    warnings: {},
  };
  readonly stage: Clip;
  readonly holder: Clip;
  readonly root: Clip;
  private readonly conv: Convert;
  private readonly env: PropEnv;
  private readonly rng: () => number;
  private exec: Clip[] = [];
  private queue: QueueItem[] = [];
  private events: EffectEvent[] = [];
  private steps = 0;
  private done = false;
  private draining = false;
  private instanceSeq = 1;
  private readonly states = new WeakMap<SpriteIR, Map<number, PlaceState>[]>();
  private onEnterFrameHook: HostHook | null = null;
  private onInitHook: HostHook | null = null;

  constructor(
    readonly program: EffectProgram,
    readonly inputs: EffectInputs,
  ) {
    this.conv = new Convert(program.swfVersion, program.caseInsensitive);
    this.env = {
      conv: this.conv,
      leaves: program.leaves,
      warn: (code) => this.warn(code),
    };
    this.rng = mulberry32(inputs.seed);
    this.installGlobals();
    this.stage = new Clip(null, -1, null, 0, "_level0", null);
    this.stage.proto = this.mcProto;
    this.holder = new Clip(null, -1, this.stage, 50, "eff1", null);
    this.holder.proto = this.mcProto;
    this.stage.children.push(this.holder);
    // variables que `addEffect` pone en el contenedor antes de cargar el SWF
    this.setOwn(this.holder, "level", inputs.level);
    this.setOwn(this.holder, "params", this.conv.toAs(inputs.params));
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
      if (c) setMember(this.env, c, prop, this.conv.toAs(value));
    },
    getProp: (path, prop) => {
      const c = this.clipAt(path);
      return c ? this.conv.fromAs(getMember(this.env, c, prop)) : undefined;
    },
    call: (path, method, args) => {
      const c = this.clipAt(path);
      if (!c) return;
      const f = getMember(this.env, c, method);
      if (f instanceof AsFunc)
        this.callFunction(
          f,
          c,
          args.map((a) => this.conv.toAs(a)),
          0,
        );
      this.drain();
    },
  };

  private clipAt(path: string): Clip | null {
    let c: Clip = this.root;
    if (path === "") return c;
    for (const seg of path.split(".")) {
      const n = childByName(this.conv, c, seg);
      if (!(n instanceof Clip)) return null;
      c = n;
    }
    return c;
  }

  // -- Paso -------------------------------------------------------------------

  /** Un frame a 60 fps: devuelve las hojas visibles, los eventos del paso y si el efecto acabó. */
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
        const oef = getMember(this.env, clip, "onEnterFrame");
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
    const clips = this.done
      ? []
      : renderLeaves(this.root, this.holder, this.program.leaves);
    return { clips, events: this.events, done: this.done };
  }

  /** `onLoadInit`: el cliente fija las entradas en `mc` tras el primer frame del SWF. */
  private loadInit(): void {
    const r = this.root;
    const i = this.inputs;
    this.setOwn(r, "level", i.level);
    this.setOwn(r, "angle", i.angle);
    this.setOwn(r, "params", this.conv.toAs(i.params));
    if ([10, 11, 12, 30, 31, 40, 41, 50, 51].includes(i.displayType))
      this.setOwn(r, "_ACTION", new AsObj());
    if (i.displayType === 50 || i.displayType === 51) {
      this.setOwn(r, "cellFrom", this.conv.toAs(i.cellFrom ?? { x: 0, y: 0 }));
      this.setOwn(r, "cellTo", this.conv.toAs(i.cellTo ?? { x: 0, y: 0 }));
    }
    if (i.x !== undefined) setDisplay(this.env, r, 0, i.x);
    if (i.y !== undefined) setDisplay(this.env, r, 1, i.y);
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
      if (guard > MAX_QUEUE_ITEMS) {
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

  /** Estado de colocación (profundidad -> colocación) al llegar al frame `f`, con caché. */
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

  /** Un clip entra en juego: lista de ejecución, eventos `load` y su frame 0 en el acto. */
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

  /** Ir a un frame: al siguiente se aplican sus etiquetas; a otro se reconstruye y se concilia por `pid`. */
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
        m: s.m ?? [1, 0, 0, 1, 0, 0],
        cx: s.cx ?? null,
        ratio: s.ratio ?? 0,
        clipDepth: s.clip ?? 0,
        parent,
      };
      if (!this.program.leaves[String(s.c)]) this.warn("unknownCharacter");
      insertNode(parent, leaf);
      return leaf;
    }
    const clip = new Clip(sprite, s.c, parent, depth, s.name ?? "", s.pid);
    clip.proto = this.mcProto;
    clip.m = s.m ?? [1, 0, 0, 1, 0, 0];
    clip.cx = s.cx ?? null;
    clip.clipDepth = s.clip ?? 0;
    clip.events = s.ev ?? [];
    if (!s.name) clip.name = `instance${this.instanceSeq++}`;
    insertNode(parent, clip);
    this.enterClip(clip);
    return clip;
  }

  private removeNode(n: Node): void {
    const p = n.parent;
    if (p) {
      const i = p.children.indexOf(n);
      if (i >= 0) p.children.splice(i, 1);
    }
    if (n.kind === "clip") this.markRemoved(n);
  }

  /** Borrar `mc` o `eff<n>` emite `remove` y termina el efecto. */
  private markRemoved(c: Clip): void {
    c.removed = true;
    if (c === this.root || c === this.holder) {
      if (!this.done) this.events.push({ type: "remove" });
      this.done = true;
    }
    for (const ch of c.children) if (ch.kind === "clip") this.markRemoved(ch);
  }

  // -- Nombres y rutas --------------------------------------------------------

  private setOwn(o: AsObj, name: string, v: Value): void {
    o.props.set(this.conv.key(name), v);
  }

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
        return visibleParent(ctx.target);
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
        else cur = getMember(this.env, cur, s);
      }
      return cur;
    }
    segs = path.split(".");
    const first = segs[0] ?? "";
    const sp = this.special(first, ctx);
    cur = sp !== null ? sp : this.lookup(first, ctx);
    for (const s of segs.slice(1)) cur = getMember(this.env, cur, s);
    return cur;
  }

  private lookup(name: string, ctx: Ctx): Value {
    for (let s: Scope | null = ctx.scope; s; s = s.next)
      if (hasMember(this.env, s.obj, name))
        return getMember(this.env, s.obj, name);
    return undefined;
  }

  private getVariable(name: string, ctx: Ctx): Value {
    if (name.includes(":")) {
      const i = name.lastIndexOf(":");
      return getMember(
        this.env,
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
      setMember(
        this.env,
        this.resolvePath(name.slice(0, cut), ctx),
        name.slice(cut + 1),
        v,
      );
      return;
    }
    for (let s: Scope | null = ctx.scope; s; s = s.next) {
      if (!s.local || hasMember(this.env, s.obj, name)) {
        setMember(this.env, s.obj, name, v);
        return;
      }
    }
  }

  private targetOf(v: Value, ctx: Ctx): Clip | null {
    if (v instanceof Clip) return v;
    const s = this.conv.toStr(v);
    if (s === "") return ctx.target;
    const r = this.resolvePath(s, ctx);
    return r instanceof Clip ? r : null;
  }

  // -- Ejecución --------------------------------------------------------------

  private runBlock(b: number, ctx: Ctx): Value {
    const code = this.program.blocks[b];
    if (!code) return undefined;
    const cv = this.conv;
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
          const y = cv.toNum(pop());
          st.push(cv.toNum(pop()) + y);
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
            st.push(cv.toStr(x) + cv.toStr(y));
          else st.push(cv.toNum(x) + cv.toNum(y));
          break;
        }
        case "Subtract": {
          const y = cv.toNum(pop());
          st.push(cv.toNum(pop()) - y);
          break;
        }
        case "Multiply": {
          const y = cv.toNum(pop());
          st.push(cv.toNum(pop()) * y);
          break;
        }
        case "Divide": {
          const y = cv.toNum(pop());
          st.push(cv.toNum(pop()) / y);
          break;
        }
        case "Modulo": {
          const y = cv.toNum(pop());
          st.push(cv.toNum(pop()) % y);
          break;
        }
        case "Increment":
          st.push(cv.toNum(pop()) + 1);
          break;
        case "Decrement":
          st.push(cv.toNum(pop()) - 1);
          break;
        case "BitAnd": {
          const y = cv.toInt32(pop());
          st.push(cv.toInt32(pop()) & y);
          break;
        }
        case "BitOr": {
          const y = cv.toInt32(pop());
          st.push(cv.toInt32(pop()) | y);
          break;
        }
        case "BitXor": {
          const y = cv.toInt32(pop());
          st.push(cv.toInt32(pop()) ^ y);
          break;
        }
        case "BitLShift": {
          const y = cv.toInt32(pop());
          st.push(cv.toInt32(pop()) << (y & 31));
          break;
        }
        case "BitRShift": {
          const y = cv.toInt32(pop());
          st.push(cv.toInt32(pop()) >> (y & 31));
          break;
        }
        case "BitURShift": {
          const y = cv.toInt32(pop());
          st.push(cv.toInt32(pop()) >>> (y & 31));
          break;
        }
        case "Equals": {
          const y = cv.toNum(pop());
          st.push(cv.toNum(pop()) === y);
          break;
        }
        case "Equals2": {
          const y = pop();
          st.push(cv.looseEq(pop(), y));
          break;
        }
        case "StrictEquals": {
          const y = pop();
          st.push(pop() === y);
          break;
        }
        case "Less": {
          const y = cv.toNum(pop());
          st.push(cv.toNum(pop()) < y);
          break;
        }
        case "Less2": {
          const y = pop();
          st.push(cv.less(pop(), y));
          break;
        }
        case "Greater": {
          const y = pop();
          st.push(cv.less(y, pop()));
          break;
        }
        case "And": {
          const y = cv.toBool(pop());
          st.push(cv.toBool(pop()) && y);
          break;
        }
        case "Or": {
          const y = cv.toBool(pop());
          st.push(cv.toBool(pop()) || y);
          break;
        }
        case "Not":
          st.push(!cv.toBool(pop()));
          break;
        case "ToNumber":
          st.push(cv.toNum(pop()));
          break;
        case "ToInteger": {
          const n = cv.toNum(pop());
          st.push(Number.isFinite(n) ? Math.trunc(n) : Number.isNaN(n) ? 0 : n);
          break;
        }
        case "ToString":
          st.push(cv.toStr(pop()));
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
          const n = Math.floor(cv.toNum(pop()));
          st.push(n > 0 ? Math.floor(this.rng() * n) : 0);
          break;
        }
        case "StoreRegister":
          ctx.regs[ins.r] = st.length ? st[st.length - 1] : undefined;
          break;
        case "If":
          if (cv.toBool(pop())) pc = ins.t;
          break;
        case "Jump":
          pc = ins.t;
          break;
        case "GetVariable":
          st.push(this.getVariable(cv.toStr(pop()), ctx));
          break;
        case "SetVariable": {
          const v = pop();
          this.setVariable(cv.toStr(pop()), v, ctx);
          break;
        }
        case "DefineLocal": {
          const v = pop();
          const n = cv.toStr(pop());
          const s = ctx.scope.local ? ctx.scope.obj : ctx.target;
          setMember(this.env, s, n, v);
          break;
        }
        case "DefineLocal2": {
          const n = cv.toStr(pop());
          const s = ctx.scope.local ? ctx.scope.obj : ctx.target;
          if (!hasMember(this.env, s, n)) setMember(this.env, s, n, undefined);
          break;
        }
        case "Delete": {
          const n = cv.toStr(pop());
          const o = pop();
          st.push(o instanceof AsObj ? o.props.delete(cv.key(n)) : false);
          break;
        }
        case "Delete2": {
          const n = cv.toStr(pop());
          let ok = false;
          for (let sc: Scope | null = ctx.scope; sc && !ok; sc = sc.next)
            ok = sc.obj.props.delete(cv.key(n));
          st.push(ok);
          break;
        }
        case "GetMember": {
          const n = cv.toStr(pop());
          st.push(getMember(this.env, pop(), n));
          break;
        }
        case "SetMember": {
          const v = pop();
          const n = cv.toStr(pop());
          setMember(this.env, pop(), n, v);
          break;
        }
        case "GetProperty": {
          const i = cv.toNum(pop());
          const t = this.targetOf(pop(), ctx);
          st.push(t ? getDisplay(this.env, t, i) : undefined);
          break;
        }
        case "SetProperty": {
          const v = pop();
          const i = cv.toNum(pop());
          const t = this.targetOf(pop(), ctx);
          if (t) setDisplay(this.env, t, i, v);
          break;
        }
        case "CallMethod": {
          const name = pop();
          const obj = pop();
          const n = cv.toNum(pop());
          const args: Value[] = [];
          for (let i = 0; i < n; i++) args.push(pop());
          let fn: Value;
          let self: Value = obj;
          if (name === undefined || name === "") {
            fn = obj;
            self = undefined;
          } else fn = getMember(this.env, obj, cv.toStr(name));
          if (fn instanceof AsFunc)
            st.push(this.callFunction(fn, self, args, ctx.depth + 1));
          else {
            this.unresolved(
              `${obj === undefined ? "undefined" : obj instanceof Clip ? "MovieClip" : "Object"}.${cv.toStr(name)}`,
            );
            st.push(undefined);
          }
          break;
        }
        case "CallFunction": {
          const name = cv.toStr(pop());
          const n = cv.toNum(pop());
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
    const n = this.conv.toNum(frame);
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

  private callFunction(
    f: AsFunc,
    self: Value,
    args: Value[],
    depth: number,
  ): Value {
    if (f.native) return f.native(self, args);
    const def = f.def;
    if (!def) return undefined;
    if (depth > MAX_CALL_DEPTH) {
      this.warn("callDepth");
      return undefined;
    }
    const act = new AsObj();
    const regs: Value[] = new Array(Math.max(4, def.regs)).fill(undefined);
    // Destino (`stop()`, `_parent`, `getProperty("")`...): desde SWF 6 las funciones son cierres y
    // corren sobre el clip donde se definieron, aunque se llamen como método de otro (como Ruffle,
    // `avm1/function.rs`); si ese clip ya no está, o en SWF 5, sobre `this` si es un clip.
    const base = f.defTarget;
    const target =
      this.program.swfVersion >= 6 && base && !base.removed
        ? base
        : self instanceof Clip
          ? self
          : (base ?? this.root);
    if (def.flags) {
      // DefineFunction2: registros precargados en orden (this, arguments, super, _root, _parent, _global)
      let r = 1;
      const fl = def.flags;
      if (fl & 0x01) regs[r++] = self;
      if (fl & 0x04) regs[r++] = undefined;
      if (fl & 0x10) regs[r++] = undefined;
      if (fl & 0x40) regs[r++] = this.stage;
      if (fl & 0x80) regs[r++] = visibleParent(target);
      if (fl & 0x100) regs[r++] = this.global;
    }
    def.params.forEach((p, i) => {
      const v = args[i];
      if (p.r > 0) regs[p.r] = v;
      else act.props.set(this.conv.key(p.name), v);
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

  /**
   * Flash solo borra clips en profundidades dinámicas (0 .. 1048575); los de la línea de tiempo
   * (negativas) no se borran. La raíz (`mc`, 10) y el contenedor (`eff<n>`) sí.
   */
  private removeMovieClip(c: Clip): void {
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
      for (const [k, v] of init.props) setMember(this.env, c, k, v);
    insertNode(parent, c);
    this.enterClip(c);
    return c;
  }

  private duplicateMovieClip(c: Clip, name: string, depth: number): Value {
    if (!c.parent || !c.def) return undefined;
    const old = c.parent.children.find((ch) => ch.depth === depth);
    if (old) this.removeNode(old);
    const d = new Clip(c.def, c.charId, c.parent, depth, name, null);
    d.proto = this.mcProto;
    d.m = [...c.m];
    d.cx = c.cx ? [...c.cx] : null;
    d.events = c.events;
    insertNode(c.parent, d);
    this.enterClip(d);
    return d;
  }

  private swapDepths(c: Clip, target: Value): void {
    const parent = c.parent;
    if (!parent) return;
    const depth =
      target instanceof Clip
        ? target.depth
        : Math.trunc(this.conv.toNum(target));
    if (Number.isNaN(depth)) return;
    const other = parent.children.find((ch) => ch.depth === depth);
    parent.children.splice(parent.children.indexOf(c), 1);
    if (other) {
      parent.children.splice(parent.children.indexOf(other), 1);
      other.depth = c.depth;
      other.pid = null;
      insertNode(parent, other);
    }
    c.depth = depth;
    c.pid = null;
    insertNode(parent, c);
  }

  private installGlobals(): void {
    const cv = this.conv;
    const fn = (f: (self: Value, args: Value[]) => Value) => new AsFunc(f);
    const self = (s: Value): Clip | null => (s instanceof Clip ? s : null);
    const p = this.mcProto;
    const def = (
      name: string,
      f: (self: Value, args: Value[]) => Value,
    ): void => {
      p.props.set(cv.key(name), fn(f));
    };
    def("attachMovie", (s, a) => {
      const c = self(s);
      if (!c) return undefined;
      return this.attachMovie(
        c,
        cv.toStr(a[0]),
        cv.toStr(a[1]),
        Math.trunc(cv.toNum(a[2])),
        a[3],
      );
    });
    def("duplicateMovieClip", (s, a) => {
      const c = self(s);
      if (!c) return undefined;
      return this.duplicateMovieClip(
        c,
        cv.toStr(a[0]),
        Math.trunc(cv.toNum(a[1])),
      );
    });
    def("removeMovieClip", (s) => {
      const c = self(s);
      if (c) this.removeMovieClip(c);
      return undefined;
    });
    def("play", (s) => {
      const c = self(s);
      if (c) c.playing = true;
      return undefined;
    });
    def("stop", (s) => {
      const c = self(s);
      if (c) c.playing = false;
      return undefined;
    });
    def("gotoAndPlay", (s, a) => {
      const c = self(s);
      if (c) this.gotoValue(c, a[0], true);
      return undefined;
    });
    def("gotoAndStop", (s, a) => {
      const c = self(s);
      if (c) this.gotoValue(c, a[0], false);
      return undefined;
    });
    def("nextFrame", (s) => {
      const c = self(s);
      if (c) {
        this.goto(c, c.frame + 1);
        c.playing = false;
      }
      return undefined;
    });
    def("prevFrame", (s) => {
      const c = self(s);
      if (c) {
        this.goto(c, c.frame - 1);
        c.playing = false;
      }
      return undefined;
    });
    def("getDepth", (s) => self(s)?.depth);
    def("getNextHighestDepth", (s) => {
      const c = self(s);
      if (!c) return undefined;
      return Math.max(0, ...c.children.map((ch) => ch.depth + 1));
    });
    def("swapDepths", (s, a) => {
      const c = self(s);
      if (c) this.swapDepths(c, a[0]);
      return undefined;
    });
    // `end()` está en MovieClip.prototype (MovieClipExtensions.as:34): cualquier clip lo emite
    def("end", () => {
      this.events.push({ type: "end" });
      return undefined;
    });
    def("getBounds", () => undefined);
    def("hitTest", () => false);

    const math = new AsObj();
    for (const [name, f] of Object.entries(MATH_FUNCTIONS))
      math.props.set(
        cv.key(name),
        fn((_s, a) => f(...a.map((v) => cv.toNum(v)))),
      );
    math.props.set(
      cv.key("random"),
      fn(() => this.rng()),
    );
    for (const [name, v] of Object.entries(MATH_CONSTANTS))
      math.props.set(cv.key(name), v);
    this.global.props.set(cv.key("Math"), math);

    const soma = new AsObj();
    soma.props.set(
      cv.key("playSound"),
      fn((_s, a) => {
        this.events.push({ type: "sound", id: cv.toStr(a[0]) });
        return undefined;
      }),
    );
    this.global.props.set(cv.key("SOMA"), soma);

    // GAC.* desde un efecto no hace nada en el cliente Flash: getSpriteData busca el sprite por
    // prefijo de _target (GlobalSpriteHandler.as:478-494) y el efecto cuelga del contenedor de
    // efectos, no de un sprite (VisualEffectHandler.as:35-37). Solo se cuenta como aviso.
    const gac = new AsObj();
    for (const n of ["applyColor", "applyAnim", "applyEnd", "applyAccessory"])
      gac.props.set(
        cv.key(n),
        fn(() => {
          this.warn(`ignored:GAC.${n}`);
          return undefined;
        }),
      );
    this.global.props.set(cv.key("GAC"), gac);
  }

  private warn(code: string): void {
    this.diag.warnings[code] = (this.diag.warnings[code] ?? 0) + 1;
  }

  private unresolved(code: string): void {
    this.diag.unresolved[code] = (this.diag.unresolved[code] ?? 0) + 1;
  }
}

/** API del sprint (T4): `createEffect(program, inputs) -> Effect`. */
export function createEffect(
  program: EffectProgram,
  inputs: EffectInputs,
): Effect {
  return new Effect(program, inputs);
}
