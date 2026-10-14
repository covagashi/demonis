import { describe, expect, it } from "vitest";

import { type VariantLayer, variantIndex } from "../src/index";

/** Referencia local de FNV-1a de 32 bits; se contrasta con los vectores del README §6. */
function fnv1a32(text: string): number {
  let h = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) {
    h ^= byte;
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Con `n = 2^32` el resultado es `hash + 1`: deja ver el hash crudo de `variantIndex`. */
const N_FULL = 2 ** 32;

describe("variantIndex (sprint 12, T3)", () => {
  it("variantIndex: deterministic", () => {
    // Vectores de prueba de FNV-1a (contrastan la referencia local).
    expect(fnv1a32("")).toBe(2166136261);
    expect(fnv1a32("a")).toBe(3826002220);

    // Valores congelados del README §6.
    const frozen: ReadonlyArray<
      readonly [number, number, VariantLayer, number, number, number]
    > = [
      [10000, 250, "ground", 3061184110, 3, 2],
      [6, 19, "object1", 680745331, 4, 4],
      [4, 407, "object2", 190039533, 11, 3],
      [0, 0, "ground", 2706608494, 2, 1],
      [21000, 1, "object1", 1487370365, 7, 6],
    ];
    for (const [mapId, cellId, layer, hash, n, expected] of frozen) {
      expect(fnv1a32(`${mapId}:${cellId}:${layer}`)).toBe(hash);
      expect(variantIndex(mapId, cellId, layer, N_FULL)).toBe(hash + 1);
      expect(variantIndex(mapId, cellId, layer, n)).toBe(expected);
    }

    // Misma entrada, mismo valor, y el rango es siempre 1..n.
    const layers: VariantLayer[] = ["ground", "object1", "object2"];
    for (let i = 0; i < 300; i++) {
      const layer = layers[i % 3] as VariantLayer;
      const n = (i % 9) + 1;
      const v = variantIndex(100 + i, i * 7, layer, n);
      expect(v).toBe(variantIndex(100 + i, i * 7, layer, n));
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(n);
      expect(variantIndex(100 + i, i * 7, layer, N_FULL)).toBe(
        fnv1a32(`${100 + i}:${i * 7}:${layer}`) + 1,
      );
    }
    expect(variantIndex(10000, 250, "ground", 1)).toBe(1);

    // n inválido.
    for (const bad of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => variantIndex(1, 1, "ground", bad)).toThrow(RangeError);
    }
  });

  it("variantIndex: uniform within 5%", () => {
    const counts = [0, 0, 0];
    for (let i = 0; i < 10_000; i++) {
      const v = variantIndex(10000 + Math.floor(i / 479), i % 479, "ground", 3);
      counts[v - 1] = (counts[v - 1] ?? 0) + 1;
    }
    expect(counts).toEqual([3320, 3333, 3347]);
    const mean = 10_000 / 3;
    for (const c of counts) {
      expect(Math.abs(c - mean) / mean).toBeLessThan(0.05);
    }
  });
});
