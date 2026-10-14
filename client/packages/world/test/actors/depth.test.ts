import { describe, expect, it } from "vitest";

import { DepthSlots, zIndexFor } from "../../src/actors/depth";
import { spriteZIndex } from "../../src/layers";

describe("depth (sprint 13, T4)", () => {
  it("depth: slots per cell", () => {
    const d = new DepthSlots();
    expect([d.acquire(400), d.acquire(400), d.acquire(400)]).toEqual([0, 1, 2]);
    // Otra celda tiene sus propios huecos.
    expect(d.acquire(401)).toBe(0);
    // Liberar el 1 y volver a pedir devuelve el primero libre.
    d.release(400, 1);
    expect(d.acquire(400)).toBe(1);
    expect(d.acquire(400)).toBe(3);
    // Liberar algo no ocupado no hace nada.
    d.release(400, 50);
    expect(d.acquire(400)).toBe(4);

    // Con 0..99 ocupados devuelve 100 sin marcarlo.
    const full = new DepthSlots();
    for (let k = 0; k < 100; k++) expect(full.acquire(400)).toBe(k);
    expect(full.acquire(400)).toBe(100);
    expect(full.acquire(400)).toBe(100);
    full.release(400, 100);
    expect(full.acquire(400)).toBe(100);
    // Al liberar uno real, vuelve a haber hueco.
    full.release(400, 42);
    expect(full.acquire(400)).toBe(42);

    expect(zIndexFor(400, 2)).toBe(spriteZIndex(400, 2));
    expect(zIndexFor(400, 2)).toBe(400 * 100 + 30 + 2);
  });
});
