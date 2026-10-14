import { describe, expect, it } from "vitest";

import { resolveSymbol, symbolFor } from "../../src/actors/direction";

function metaWith(keys: string[]) {
  return {
    animKeys: new Map(keys.map((k) => [k.toLowerCase(), k] as const)),
  };
}

describe("direction (sprint 13, T4)", () => {
  it("direction: symbol and flip table", () => {
    expect(symbolFor("walk", 3, false)).toEqual({
      symbol: "walkR",
      suffix: "R",
      flipX: true,
    });
    expect(symbolFor("Walk", 3, true)).toEqual({
      symbol: "walkR",
      suffix: "R",
      flipX: false,
    });
    expect(symbolFor("hit", 6, false)).toEqual({
      symbol: "hitB",
      suffix: "B",
      flipX: false,
    });
    expect(symbolFor("static", 4, false, "_Back")).toEqual({
      symbol: "staticS_Back",
      suffix: "S",
      flipX: true,
    });
    // Las 8 direcciones: sufijo y espejo (3, 4 y 7 espejan).
    const suffixes = [0, 1, 2, 3, 4, 5, 6, 7].map(
      (d) => symbolFor("run", d, false).suffix,
    );
    expect(suffixes.join("")).toBe("SRFRSLBL");
    const flips = [0, 1, 2, 3, 4, 5, 6, 7].filter(
      (d) => symbolFor("run", d, false).flipX,
    );
    expect(flips).toEqual([3, 4, 7]);
    expect(
      [0, 1, 2, 3, 4, 5, 6, 7].some((d) => symbolFor("run", d, true).flipX),
    ).toBe(false);
  });

  it("direction: fallback chain", () => {
    const meta = metaWith(["hitR", "hitL", "staticB"]);
    // La animación existe: se usa tal cual.
    expect(resolveSymbol(meta, "hit", 1, false)).toEqual({
      key: "hitR",
      flipX: false,
    });
    expect(resolveSymbol(meta, "hit", 3, false)).toEqual({
      key: "hitR",
      flipX: true,
    });
    // No existe hitB: cae a staticB.
    expect(resolveSymbol(meta, "hit", 6, false)).toEqual({
      key: "staticB",
      flipX: false,
    });
    // Sin staticB no hay tercer paso (staticR/staticL no se usan): null.
    expect(
      resolveSymbol(metaWith(["hitR", "hitL", "staticR"]), "hit", 6, false),
    ).toBeNull();
    // Clave con mayúsculas reales y capa de montura.
    expect(
      resolveSymbol(metaWith(["DieL_Back"]), "die", 5, false, "_Back"),
    ).toEqual({ key: "DieL_Back", flipX: false });
    // El espejo es el de la dirección pedida aunque se use static.
    expect(resolveSymbol(meta, "hit", 7, false)).toEqual({
      key: "hitL",
      flipX: true,
    });
    expect(
      resolveSymbol(metaWith(["staticS_Back"]), "walk", 4, false, "_Back"),
    ).toEqual({
      key: "staticS_Back",
      flipX: true,
    });
    // La capa distinta no encuentra la del cuerpo.
    expect(resolveSymbol(meta, "hit", 1, false, "_Front")).toBeNull();
  });
});
