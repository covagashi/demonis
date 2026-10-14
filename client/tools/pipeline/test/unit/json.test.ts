import { describe, expect, it } from "vitest";

import { stableStringify } from "../../src/util/json";

describe("stableStringify", () => {
  it("stableStringify sorts keys and is byte-identical across runs", () => {
    const a = {
      z: 1,
      á: [3, 2, 1],
      nested: { b: true, a: { y: null, x: "q" } },
      list: [{ d: 4, c: 3 }],
    };
    const first = stableStringify(a);
    const second = stableStringify(a);
    expect(first).toBe(second);
    expect(first.endsWith("\n")).toBe(true);
    expect(first.trimEnd()).toBe(
      '{"list":[{"c":3,"d":4}],"nested":{"a":{"x":"q","y":null},"b":true},"z":1,"á":[3,2,1]}',
    );
  });
});

describe("stableStringify proto keys", () => {
  it("keeps __proto__ as a plain key", () => {
    // JSON.parse crea "__proto__" como clave propia
    const o = JSON.parse('{"__proto__":{"a":1},"constructor":"c"}') as unknown;
    expect(stableStringify(o)).toBe(
      '{"__proto__":{"a":1},"constructor":"c"}\n',
    );
  });
});
