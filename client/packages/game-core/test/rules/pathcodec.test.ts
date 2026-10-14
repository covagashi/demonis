import { describe, expect, it } from "vitest";

import {
  cellToCode,
  codeToCell,
  decodePath,
  encodePath,
  expandPath,
} from "../../src/rules";
import { PATH_CASES } from "./pathCases";

const W = 15;
const COUNT = 479;

describe("pathcodec", () => {
  it("cellToCode/codeToCell table", () => {
    const table: [number, string][] = [
      [0, "aa"],
      [250, "d6"],
      [314, "e6"],
      [478, "hE"],
      [220, "dC"],
      [266, "ek"],
    ];
    for (const [id, code] of table) {
      expect(cellToCode(id), `celda ${id}`).toBe(code);
      expect(codeToCell(code), `código ${code}`).toBe(id);
    }
    for (let id = 0; id < COUNT; id++) {
      expect(codeToCell(cellToCode(id))).toBe(id);
    }
    // El cliente solo usa los 4 bits bajos del primer carácter (Compressor.as:196).
    expect(codeToCell("__")).toBe(1023);
    expect(codeToCell("ba")).toBe(64);
  });

  it("encodePath: R examples", () => {
    expect(encodePath([250, 235, 220], W)).toBe("fdC");
    expect(encodePath([250, 265, 280, 266], W)).toBe("beyhek");
    expect(encodePath([28, 57, 86, 100], W)).toBe("cbwdbK");
  });

  it("encodePath: degenerate paths", () => {
    expect(encodePath([], W)).toBe("");
    expect(encodePath([250], W)).toBe("");
    // Un solo paso: un bloque.
    expect(encodePath([250, 251], W)).toBe(`a${cellToCode(251)}`);
  });

  it("decodePath: broadcast with origin block", () => {
    expect(decodePath("ad6beyhek")).toEqual([
      { dir: 0, cell: 250 },
      { dir: 1, cell: 280 },
      { dir: 7, cell: 266 },
    ]);
    expect(decodePath("fdC")).toEqual([{ dir: 5, cell: 220 }]);
    expect(decodePath("")).toEqual([]);
  });

  it("decodePath: bad length or alphabet returns []", () => {
    expect(decodePath("ad")).toEqual([]);
    expect(decodePath("ad6b")).toEqual([]);
    expect(decodePath("ad!")).toEqual([]);
    expect(decodePath("ad6beyhe!")).toEqual([]);
    expect(decodePath("ad6 eyhek")).toEqual([]);
  });

  it("expandPath: broadcast and light paths", () => {
    expect(expandPath(decodePath("ad6beyhek"), W, COUNT)).toEqual([
      250, 265, 280, 266,
    ]);
    // Un solo bloque (origen): el camino es la propia celda.
    expect(expandPath(decodePath("ad6"), W, COUNT)).toEqual([250]);
    expect(expandPath([], W, COUNT)).toEqual([]);
  });

  it("expandPath: impossible path returns null", () => {
    // 0 hacia el este (+1) para llegar a 40: harían falta 40 sumas, el límite es 2w+1 = 31.
    expect(
      expandPath(
        [
          { dir: 0, cell: 0 },
          { dir: 0, cell: 40 },
        ],
        W,
        COUNT,
      ),
    ).toBeNull();
    // Justo 2w+1 = 31 sumas sí llega.
    expect(
      expandPath(
        [
          { dir: 0, cell: 0 },
          { dir: 0, cell: 31 },
        ],
        W,
        COUNT,
      ),
    ).toHaveLength(32);
    // Una celda sale del mapa (hacia el norte desde 5 con delta -29).
    expect(
      expandPath(
        [
          { dir: 0, cell: 5 },
          { dir: 6, cell: 100 },
        ],
        W,
        COUNT,
      ),
    ).toBeNull();
    // Dirección fuera de a..h.
    expect(
      expandPath(
        [
          { dir: 0, cell: 0 },
          { dir: 9, cell: 10 },
        ],
        W,
        COUNT,
      ),
    ).toBeNull();
    // Primera celda fuera del mapa.
    expect(expandPath([{ dir: 0, cell: 479 }], W, COUNT)).toBeNull();
  });

  it("path codec roundtrip on findPath cases", () => {
    for (const c of PATH_CASES) {
      const cells = [c.from, ...c.path];
      expect(encodePath(cells, W), c.name).toBe(c.blocks);
      const wire = `a${cellToCode(c.from)}${c.blocks}`;
      expect(expandPath(decodePath(wire), W, COUNT), c.name).toEqual(cells);
    }
  });
});
