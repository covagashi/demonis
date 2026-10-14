import type { SwfFile } from "../swf/types";
import { iterOps, type Pushed } from "./iter";
import { pyFloat, pyInt, pyReprStr } from "./pyformat";

/** expresiones simbólicas de la pila (tuplas de Python) */
export type Expr =
  | { t: "var"; v: StackVal }
  | { t: "mem"; o: StackVal; m: StackVal }
  | { t: "ret"; f: StackVal }
  | { t: "op"; name: string; args: StackVal[] };

export type StackVal = Pushed | Expr;

const Q: StackVal = { t: "str", v: "?" };

/** str() de Python sobre un valor de pila. */
export function pyStr(v: StackVal): string {
  switch (v.t) {
    case "str":
      return v.v;
    case "num":
      return v.int ? pyInt(v.v) : pyFloat(v.v);
    case "bool":
      return v.v ? "True" : "False";
    case "null":
      return "None";
    case "undef":
      return "undefined";
    case "reg":
      return `r:${v.n}`;
    case "var":
      return `('var', ${pyRepr(v.v)})`;
    case "mem":
      return `('mem', ${pyRepr(v.o)}, ${pyRepr(v.m)})`;
    case "ret":
      return `('ret', ${pyRepr(v.f)})`;
    case "op":
      return `(${[pyReprStr(v.name), ...v.args.map(pyRepr)].join(", ")})`;
  }
}

/** repr() de Python sobre un valor de pila. */
export function pyRepr(v: StackVal): string {
  return v.t === "str" ? pyReprStr(v.v) : pyStr(v);
}

/** fmt() de spritecalls.py. */
export function fmt(v: StackVal): string {
  switch (v.t) {
    case "var":
      return pyStr(v.v);
    case "mem":
      return `${fmt(v.o)}.${pyStr(v.m)}`;
    case "ret":
      return `<ret ${fmt(v.f)}>`;
    case "op":
      return `(${[pyReprStr(v.name), ...v.args.map(fmt)].join(" ")})`;
    default:
      return pyRepr(v);
  }
}

export interface CallRec {
  op: string;
  name: StackVal | { o: StackVal; m: StackVal } | null;
  args: StackVal[];
}

const BINOPS = new Set([
  "Add2",
  "Subtract",
  "Multiply",
  "Divide",
  "Equals2",
  "Less2",
  "Greater",
  "StrictEquals",
  "Modulo",
  "BitAnd",
  "BitOr",
  "StringAdd",
  "Add",
  "InstanceOf",
]);
const UNOPS = new Set([
  "Not",
  "Increment",
  "Decrement",
  "ToNumber",
  "ToString",
  "TypeOf",
  "ToInteger",
]);
const PASS = new Set(["StoreRegister", "ConstantPool", "Stop", "Play", "End"]);

function isPyInt(v: StackVal): boolean {
  return (v.t === "num" && v.int) || v.t === "bool";
}

function pyIntVal(v: StackVal): number {
  return v.t === "bool" ? (v.v ? 1 : 0) : (v as { v: number }).v;
}

/** Port exacto de calls() de swflib.py. */
export function calls(buf: Uint8Array): CallRec[] {
  const st: StackVal[] = [];
  const res: CallRec[] = [];
  const popReq = (): StackVal => {
    const v = st.pop();
    if (v === undefined) throw new Error("pila vacía");
    return v;
  };
  for (const { name: op, args } of iterOps(buf)) {
    if (op === "Push") {
      for (const a of args as Pushed[]) st.push(a);
    } else if (op === "GetVariable") {
      const n = st.pop() ?? Q;
      st.push({ t: "var", v: n });
    } else if (op === "GetMember") {
      const m = st.pop() ?? Q;
      const o = st.pop() ?? Q;
      st.push({ t: "mem", o, m });
    } else if (
      op === "CallFunction" ||
      op === "CallMethod" ||
      op === "NewObject" ||
      op === "NewMethod"
    ) {
      try {
        if (op === "CallMethod" || op === "NewMethod") {
          const m = popReq();
          const o = popReq();
          const n = popReq();
          const a = isPyInt(n)
            ? Array.from({ length: pyIntVal(n) }, () => popReq())
            : [];
          res.push({ op, name: { o, m }, args: a });
          st.push({ t: "ret", f: m });
        } else {
          const f = popReq();
          const n = popReq();
          const a = isPyInt(n)
            ? Array.from({ length: pyIntVal(n) }, () => popReq())
            : [];
          res.push({ op, name: f, args: a });
          st.push({ t: "ret", f });
        }
      } catch {
        st.length = 0;
      }
    } else if (op === "SetVariable") {
      try {
        const v = popReq();
        const n = popReq();
        res.push({ op, name: n, args: [v] });
      } catch {
        st.length = 0;
      }
    } else if (op === "SetMember") {
      try {
        const v = popReq();
        const m = popReq();
        const o = popReq();
        res.push({ op, name: { o, m }, args: [v] });
      } catch {
        st.length = 0;
      }
    } else if (op === "Pop") {
      st.pop();
    } else if (op === "PushDuplicate") {
      const top = st[st.length - 1];
      if (top !== undefined) st.push(top);
    } else if (PASS.has(op)) {
      // no toca la pila
    } else if (BINOPS.has(op)) {
      const b = st.pop() ?? Q;
      const a = st.pop() ?? Q;
      st.push({ t: "op", name: op, args: [a, b] });
    } else if (UNOPS.has(op)) {
      const a = st.pop() ?? Q;
      st.push({ t: "op", name: op, args: [a] });
    } else if (op === "GotoFrame2") {
      if (st.length > 0) res.push({ op, name: null, args: [popReq()] });
    } else if (op === "GoToLabel") {
      res.push({
        op,
        name: null,
        args: [{ t: "str", v: String(args[0]) }],
      });
    } else if (op === "GotoFrame") {
      res.push({
        op,
        name: null,
        args: [{ t: "num", v: Number(args[0]), int: true }],
      });
    } else if (op === "If") {
      st.pop();
    } else if (op !== "Jump") {
      st.length = 0;
    }
  }
  return res;
}

/** clave de spritecalls.py para un CallRec, o null si no se contabiliza. */
export function callKey(rec: CallRec): string | null {
  if (rec.op === "CallMethod" || rec.op === "NewMethod") {
    const n = rec.name as { o: StackVal; m: StackVal };
    return `${fmt(n.o)}.${pyStr(n.m)}`;
  }
  if (rec.op === "CallFunction") {
    return `${fmt(rec.name as StackVal)}()`;
  }
  if (
    rec.op === "GoToLabel" ||
    rec.op === "GotoFrame" ||
    rec.op === "GotoFrame2"
  ) {
    return rec.op;
  }
  return null;
}

export interface ActionBlock {
  where: string;
  eventFlags?: number;
  body: Uint8Array;
}

/**
 * Port de all_actions de swflib.py: frames de cada sprite por id, acciones de
 * clip de cada sprite, frames de la raíz, acciones de clip de la raíz,
 * DoInitAction por id.
 */
export function* allActions(sw: SwfFile): Generator<ActionBlock> {
  for (const [cid, ch] of sw.characters) {
    if (ch.kind !== "sprite") continue;
    const s = ch.sprite;
    for (const [f, bodies] of s.frameActions) {
      for (const body of bodies) {
        yield { where: `sprite${cid}/f${f}`, body };
      }
    }
    for (const [f, deps] of s.clipActions) {
      for (const [d, evs] of deps) {
        for (const ev of evs) {
          yield {
            where: `sprite${cid}/f${f}/d${d}/ev${ev.eventFlags.toString(16)}`,
            eventFlags: ev.eventFlags,
            body: ev.body,
          };
        }
      }
    }
  }
  const r = sw.root;
  for (const [f, bodies] of r.frameActions) {
    for (const body of bodies) yield { where: `root/f${f}`, body };
  }
  for (const [f, deps] of r.clipActions) {
    for (const [d, evs] of deps) {
      for (const ev of evs) {
        yield {
          where: `root/f${f}/d${d}/ev${ev.eventFlags.toString(16)}`,
          eventFlags: ev.eventFlags,
          body: ev.body,
        };
      }
    }
  }
  for (const [cid, body] of sw.initActions) {
    yield { where: `init${cid}`, body };
  }
}
