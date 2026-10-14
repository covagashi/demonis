import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { flattenAnim } from "../../src/sprites/flatten";
import { parseSwf } from "../../src/swf/parse";
import { base, requireRc } from "./helpers";

function load(file: string) {
  requireRc();
  return parseSwf(
    fs.readFileSync(path.join(base.rc, "clips", "sprites", file)),
  );
}

describe("sprites flatten", () => {
  it("10.swf staticR flattens timeline 214 with 21 frames and label static at 6", () => {
    const fl = flattenAnim(load("10.swf"), "staticR");
    expect(fl.timelineId).toBe(214);
    expect(fl.frameCount).toBe(21);
    expect(fl.frames.length).toBe(21);
    expect([...fl.labels]).toEqual([[6, "static"]]);
    expect(fl.parentIsExport).toBe(true);
    // el envoltorio #215 no escala: la raíz del export es la del hijo #214 (0,9 en 10.swf)
    expect(fl.root.m[0]).toBeCloseTo(0.899994, 6);
  });

  it("10.swf staticR frame 0 contains pieces 3, 79 and 80 with composed matrices", () => {
    const fl = flattenAnim(load("10.swf"), "staticR");
    const f0 = fl.frames[0] ?? [];
    const by = (d: string) => f0.find((p) => p.d === d);
    // #3 en la profundidad 1 (relleno de sombra): 0.9 (raíz) * 0.79998779 (matrix-10.json)
    expect(by("1")).toMatchObject({ kind: "leaf", charId: 3 });
    expect(by("1")?.m).toEqual([0.719984, 0, 0, 0.719984, 0, 0]);
    // #81 (profundidad 5) tiene una acción de frame (applyColor): es nodo y baja a 79 y 80
    expect(by("5")).toMatchObject({ kind: "node", charId: 81 });
    expect(by("5.1")).toMatchObject({
      kind: "leaf",
      charId: 79,
      name: "cFeca_R_Pied00",
    });
    expect(by("5.3")).toMatchObject({ kind: "leaf", charId: 80 });
    // la matriz de 79 compone raíz * #81 * local de 79
    const m81 = by("5")?.m ?? [];
    expect(m81).toEqual([0.899994, 0, 0.043067, 0.899994, -3.735, -1.71]);
    expect(by("5.1")?.m).toEqual([
      0.899994, 0, 0.043067, 0.899994, -3.0445, 0.495,
    ]);
    // nodo antes que sus hijos (orden de pintado)
    const order = f0.map((p) => p.d);
    expect(order.indexOf("5")).toBeLessThan(order.indexOf("5.1"));
    expect(order.indexOf("5.1")).toBeLessThan(order.indexOf("5.3"));
    expect(order.indexOf("5.3")).toBeLessThan(order.indexOf("9"));
    // los tres sprites con acción (hueco, anclaje...) son nodos
    expect(by("3")).toMatchObject({ kind: "node", charId: 69 });
    expect(by("101")).toMatchObject({
      kind: "node",
      charId: 213,
      name: "mcFix",
    });
  });

  it("1001.swf walkR has 39 frames and 11 pieces", () => {
    const fl = flattenAnim(load("1001.swf"), "walkR");
    expect(fl.frameCount).toBe(39);
    // 11 rutas de profundidad distintas en toda la animación (10 por frame), todas hojas
    const paths = new Set<string>();
    for (const fr of fl.frames) {
      for (const p of fr) {
        expect(p.kind).toBe("leaf");
        paths.add(p.d);
      }
    }
    expect(paths.size).toBe(11);
  });
});
