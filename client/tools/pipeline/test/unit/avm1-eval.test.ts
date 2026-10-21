import { describe, expect, it } from "vitest";

import { assertDataFile, evaluateBlocks } from "../../src/avm1/eval";

// --- constructores de bytecode AVM1 a mano -------------------------------------------

type PushVal =
  | { s: string }
  | { f: number }
  | { n: null }
  | { u: true }
  | { r: number }
  | { b: boolean }
  | { d: number }
  | { i: number }
  | { c: number };

const s = (v: string): PushVal => ({ s: v });
const i = (v: number): PushVal => ({ i: v });
const f = (v: number): PushVal => ({ f: v });
const d = (v: number): PushVal => ({ d: v });

function pushBody(vals: PushVal[]): Buffer {
  const parts: Buffer[] = [];
  for (const v of vals) {
    if ("s" in v) {
      parts.push(
        Buffer.from([0]),
        Buffer.from(v.s, "latin1"),
        Buffer.from([0]),
      );
    } else if ("f" in v) {
      const b = Buffer.alloc(5);
      b[0] = 1;
      b.writeFloatLE(v.f, 1);
      parts.push(b);
    } else if ("n" in v) {
      parts.push(Buffer.from([2]));
    } else if ("u" in v) {
      parts.push(Buffer.from([3]));
    } else if ("r" in v) {
      parts.push(Buffer.from([4, v.r]));
    } else if ("b" in v) {
      parts.push(Buffer.from([5, v.b ? 1 : 0]));
    } else if ("d" in v) {
      const raw = Buffer.alloc(8);
      raw.writeDoubleLE(v.d, 0);
      // mitades de 32 bits intercambiadas
      parts.push(Buffer.from([6]), raw.subarray(4, 8), raw.subarray(0, 4));
    } else if ("i" in v) {
      const b = Buffer.alloc(5);
      b[0] = 7;
      b.writeInt32LE(v.i, 1);
      parts.push(b);
    } else {
      parts.push(Buffer.from([8, v.c]));
    }
  }
  return Buffer.concat(parts);
}

function action(code: number, body: Buffer): Buffer {
  const h = Buffer.alloc(3);
  h[0] = code;
  h.writeUInt16LE(body.length, 1);
  return Buffer.concat([h, body]);
}

const push = (...vals: PushVal[]): Buffer => action(0x96, pushBody(vals));
const op = (code: number): Buffer => Buffer.from([code]);

function constantPool(strs: string[]): Buffer {
  const head = Buffer.alloc(2);
  head.writeUInt16LE(strs.length, 0);
  const body = Buffer.concat([
    head,
    ...strs.map((x) =>
      Buffer.concat([Buffer.from(x, "utf8"), Buffer.from([0])]),
    ),
  ]);
  return action(0x88, body);
}

const GET_VARIABLE = op(0x1c);
const SET_VARIABLE = op(0x1d);
const GET_MEMBER = op(0x4e);
const SET_MEMBER = op(0x4f);
const NEW_OBJECT = op(0x40);
const INIT_ARRAY = op(0x42);

function run(...ops: Buffer[]) {
  return evaluateBlocks([Buffer.concat([...ops, Buffer.from([0])])]);
}

describe("avm1-eval", () => {
  it("ToNumber and ToString convert constants (lang_es_1147 of the 1.8.102 pack)", () => {
    // C.N = Number("9"); C.S = String(2008);  (el compilador emite ToNumber 0x4A y ToString 0x4B)
    const r = run(
      push(s("C"), i(0), s("Object")),
      NEW_OBJECT,
      SET_VARIABLE,
      push(s("C")),
      GET_VARIABLE,
      push(s("N"), s("9")),
      op(0x4a),
      SET_MEMBER,
      push(s("C")),
      GET_VARIABLE,
      push(s("S"), i(2008)),
      op(0x4b),
      SET_MEMBER,
    );
    expect({ ...(r.globals.C as object) }).toEqual({ N: 9, S: "2008" });
    expect(() => assertDataFile(r.stats)).not.toThrow();
  });

  it("new Array() without args becomes a sparse object", () => {
    const r = run(
      // A = new Array();
      push(s("A"), i(0), s("Array")),
      NEW_OBJECT,
      SET_VARIABLE,
      // A["es"] = 5; A[7] = 6;  (claves de texto y huecos)
      push(s("A")),
      GET_VARIABLE,
      push(s("es"), i(5)),
      SET_MEMBER,
      push(s("A")),
      GET_VARIABLE,
      push(i(7), i(6)),
      SET_MEMBER,
      // B = new Array(3);  (un único número: sigue siendo objeto)
      push(s("B"), i(3), i(1), s("Array")),
      NEW_OBJECT,
      SET_VARIABLE,
      // C = new Array("a", "b");  (otros argumentos: lista)
      push(s("C"), s("b"), s("a"), i(2), s("Array")),
      NEW_OBJECT,
      SET_VARIABLE,
    );
    expect(Array.isArray(r.globals.A)).toBe(false);
    expect({ ...(r.globals.A as object) }).toEqual({ es: 5, "7": 6 });
    expect(Array.isArray(r.globals.B)).toBe(false);
    expect({ ...(r.globals.B as object) }).toEqual({});
    expect(r.globals.C).toEqual(["a", "b"]);
  });

  it("InitArray pops values in stack order", () => {
    const r = run(
      push(s("L")),
      push(i(1), i(2), i(3), i(3)),
      INIT_ARRAY,
      SET_VARIABLE,
      push(s("M")),
      push(s("c"), s("b"), s("a"), i(3)),
      INIT_ARRAY,
      SET_VARIABLE,
    );
    // Python: [pop() for _ in range(k)] (primero lo que está en la cima)
    expect(r.globals.L).toEqual([3, 2, 1]);
    expect(r.globals.M).toEqual(["a", "b", "c"]);
  });

  it('numeric member keys are normalized (3.0 -> "3")', () => {
    const r = run(
      push(s("O"), i(0), s("Object")),
      NEW_OBJECT,
      SET_VARIABLE,
      // float32 3.0, double 3.0 y entero 3 caen todos en la clave "3"
      push(s("O")),
      GET_VARIABLE,
      push(f(3), s("float")),
      SET_MEMBER,
      push(s("O")),
      GET_VARIABLE,
      push(d(3), s("double")),
      SET_MEMBER,
      push(s("O")),
      GET_VARIABLE,
      push(i(3), s("int")),
      SET_MEMBER,
      // O[2.5] conserva el decimal
      push(s("O")),
      GET_VARIABLE,
      push(f(2.5), s("half")),
      SET_MEMBER,
      // lectura con 3.0
      push(s("R")),
      push(s("O")),
      GET_VARIABLE,
      push(f(3)),
      GET_MEMBER,
      SET_VARIABLE,
    );
    expect({ ...(r.globals.O as object) }).toEqual({
      "3": "int",
      "2.5": "half",
    });
    expect(r.globals.R).toBe("int");
  });

  it("SetMember with string key on a list is counted and dropped", () => {
    const r = run(
      push(s("L"), i(0)),
      INIT_ARRAY,
      SET_VARIABLE,
      push(s("L")),
      GET_VARIABLE,
      push(s("k"), i(9)),
      SET_MEMBER,
      // índice entero: rellena con null hasta el índice
      push(s("L")),
      GET_VARIABLE,
      push(i(2), s("x")),
      SET_MEMBER,
    );
    expect(r.stats.list_strkey).toBe(1);
    expect(r.globals.L).toEqual([null, null, "x"]);
  });

  it("control flow marks the file as non data", () => {
    const jump = action(0x99, Buffer.from([0x02, 0x00]));
    const r = run(push(s("a"), i(1)), SET_VARIABLE, jump);
    expect(r.stats.controlflow).toBe(1);
    expect(() => assertDataFile(r.stats)).toThrow(/no es un SWF de datos/);

    const q = run(push(i(4), i(2)), op(0x0d)); // Divide: no existe en datos
    expect(q.stats.op_0d).toBe(1);
    expect(() => assertDataFile(q.stats)).toThrow(/no es un SWF de datos/);

    const ok = run(push(s("a"), i(1)), SET_VARIABLE);
    expect(() => assertDataFile(ok.stats)).not.toThrow();
  });

  // --- extras: comportamiento de la tabla del sprint que los 5 checks no cubren ---

  it("external names push markers and unknown names read globals", () => {
    const r = run(
      push(s("P")),
      push(s("_parent")),
      GET_VARIABLE,
      SET_VARIABLE,
      push(s("X"), i(4)),
      SET_VARIABLE,
      push(s("Y")),
      push(s("X")),
      GET_VARIABLE,
      SET_VARIABLE,
    );
    expect(r.globals.P).toEqual({ __ext__: "_parent" });
    expect(r.globals.Y).toBe(4);
  });

  it("proto-like keys are plain keys", () => {
    const r = run(
      push(s("O"), i(0), s("Object")),
      NEW_OBJECT,
      SET_VARIABLE,
      push(s("O")),
      GET_VARIABLE,
      push(s("__proto__"), s("p")),
      SET_MEMBER,
      push(s("O")),
      GET_VARIABLE,
      push(s("constructor"), s("c")),
      SET_MEMBER,
    );
    const o = r.globals.O as Record<string, unknown>;
    expect(Object.keys(o).sort()).toEqual(["__proto__", "constructor"]);
    expect(Object.getPrototypeOf(o)).toBeNull();
  });

  it("constant pool is utf-8, registers and calls are tracked", () => {
    const r = run(
      constantPool(["clé", "ñandú"]),
      push({ c: 0 }, { c: 1 }),
      SET_VARIABLE,
      // StoreRegister 0 deja el valor en la pila; Push r:0 lo vuelve a leer
      push(s("R"), i(7)),
      action(0x87, Buffer.from([0])),
      op(0x17), // Pop
      push({ r: 0 }),
      SET_VARIABLE,
      // System.security.allowDomain("*") -> CallMethod: cuenta y apila null
      push(s("*"), i(1), s("System"), s("allowDomain")),
      op(0x52),
      op(0x17),
    );
    expect(r.globals.clé).toBe("ñandú");
    expect(r.globals.R).toBe(7);
    expect(r.stats.call).toBe(1);
  });

  it("Add2 falls back to text concatenation", () => {
    const r = run(
      push(s("A"), i(2), i(3)),
      op(0x47),
      SET_VARIABLE,
      push(s("B"), s("x"), i(3)),
      op(0x47),
      SET_VARIABLE,
      push(s("C"), i(4), i(1)),
      op(0x0b),
      SET_VARIABLE,
    );
    expect(r.globals.A).toBe(5);
    expect(r.globals.B).toBe("x3");
    expect(r.globals.C).toBe(3);
  });
});
