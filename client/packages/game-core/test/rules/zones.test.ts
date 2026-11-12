import { describe, expect, it } from "vitest";

import { isValidCoordinate, zoneCells, zoneInfo } from "../../src/rules";

const rawJson = import.meta.glob("../../../../fixtures/rules/zones-*.json", {
  query: "?raw",
  import: "default",
  eager: true,
});

const W = 15;
const H = 17;

const cells = (z: string, c: number, o: number) => zoneCells(z, c, o, W, H);

describe("zoneCells", () => {
  it("zoneCells: table", () => {
    const rows: [string, number, number, number[]][] = [
      ["Pa", 250, 232, [250]],
      ["Cb", 250, 232, [250, 236, 265, 264, 235]],
      [
        "Cc",
        250,
        232,
        [250, 236, 265, 264, 235, 221, 222, 251, 280, 279, 278, 249, 220],
      ],
      ["Xc", 250, 232, [250, 265, 280, 264, 278, 235, 220, 236, 222]],
      ["Xb", 14, 0, [14, 29, 28, 0]],
      ["Xb", 15, 0, [15, 30, 29, 0, 1]],
      ["Db", 250, 232, []],
      ["Dc", 250, 232, [250]],
      ["Dd", 250, 232, [236, 265, 264, 235]],
      ["Ob", 250, 232, [250, 264, 236, 265, 235]],
      ["Oc", 250, 232, [250, 278, 222, 279, 251, 249, 221, 280, 220]],
      ["Ob", 0, 1, [0, 14, 15]],
      ["Lc", 250, 220, [250, 265, 280]],
      ["Lc", 250, 232, [250]],
      ["Lc", 250, 250, [250]],
      ["Tb", 250, 220, [250, 236, 264]],
      ["Tc", 250, 280, [250, 278, 264, 222, 236]],
      ["Cb", 0, 1, [0, 15]],
      ["Cb", 478, 477, [478, 464, 463]],
    ];
    for (const [z, c, o, want] of rows) {
      expect({ z, c, o, got: cells(z, c, o) }).toEqual({ z, c, o, got: want });
    }
  });

  it("zoneCells: X and O wrap like the server", () => {
    expect(cells("Xb", 14, 0)).toEqual([14, 29, 28, 0]);
    expect(cells("Xb", 15, 0)).toEqual([15, 30, 29, 0, 1]);
    expect(cells("Ob", 0, 1)).toEqual([0, 14, 15]);
  });

  it("zoneCells: matches reference json", () => {
    // Java 1.8.102 compilado (`tools/rules-ref`): 10000, 6731 y 31408 (15x21), tamaños hasta 20.
    const refs = Object.values(rawJson).map(
      (t) =>
        JSON.parse(String(t)) as {
          map: number;
          width: number;
          height: number;
          cellCount: number;
          cases: {
            zone: string;
            center: number;
            origin: number;
            targets: number[] | null;
          }[];
        },
    );
    expect(refs.map((r) => r.map).sort((a, b) => a - b)).toEqual([
      6731, 10000, 31408,
    ]);
    let withRepeats = 0;
    for (const ref of refs) {
      expect(ref.cases.length).toBeGreaterThan(1000);
      for (const c of ref.cases) {
        const info = zoneInfo(
          c.zone,
          c.center,
          c.origin,
          ref.width,
          ref.height,
          ref.cellCount,
        );
        if (c.targets === null) {
          expect(info.exact).toBe(false);
          expect(info.reason).toBe("T-unaligned");
          expect(info.cells).toEqual([c.center]);
          continue;
        }
        const unique = [...new Set(c.targets)];
        if (unique.length !== c.targets.length) withRepeats++;
        expect({ map: ref.map, ...c, exact: info.exact, got: info }).toEqual({
          map: ref.map,
          ...c,
          exact: true,
          got: { cells: unique, targets: c.targets, exact: true },
        });
      }
    }
    // El servidor repite celdas en zonas grandes (`C`, `D`, `X`): `targets` las conserva.
    expect(withRepeats).toBeGreaterThan(0);
  });

  it("zoneCells: no duplicates in range", () => {
    const hash =
      "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_";
    for (const shape of "PCXLTDO") {
      for (const size of [0, 1, 2, 3, 5, 8, 20, 40]) {
        for (const center of [0, 14, 100, 250, 478]) {
          for (const origin of [0, 15, 100, 250, 265, 478]) {
            const got = zoneCells(
              `${shape}${hash[size]}`,
              center,
              origin,
              W,
              H,
            );
            expect(new Set(got).size).toBe(got.length);
            for (const id of got) {
              expect(id).toBeGreaterThanOrEqual(0);
              expect(id).toBeLessThan(479);
            }
          }
        }
      }
    }
    // Sprint 54: con la batería entera en paralelo pasa de los 5 s por defecto.
  }, 30_000);
});

describe("zoneInfo", () => {
  it("zoneInfo: A R and unaligned T are not exact", () => {
    expect(zoneInfo("Ab", 250, 232, W, H)).toEqual({
      cells: [250],
      targets: [250],
      exact: false,
      reason: "A",
    });
    expect(zoneInfo("Rb", 250, 232, W, H)).toEqual({
      cells: [250],
      targets: [250],
      exact: false,
      reason: "R",
    });
    expect(zoneInfo("Tb", 250, 232, W, H)).toEqual({
      cells: [250],
      targets: [250],
      exact: false,
      reason: "T-unaligned",
    });
    expect(zoneInfo("Tb", 250, 250, W, H)).toEqual({
      cells: [250],
      targets: [250],
      exact: false,
      reason: "T-unaligned",
    });
    expect(zoneInfo("Zb", 250, 232, W, H)).toEqual({
      cells: [250],
      targets: [250],
      exact: false,
      reason: "unknown",
    });
    expect(zoneInfo("Cb", 250, 232, W, H)).toEqual({
      cells: [250, 236, 265, 264, 235],
      targets: [250, 236, 265, 264, 235],
      exact: true,
    });
    expect(zoneInfo("Tb", 250, 220, W, H).exact).toBe(true);
  });

  it("zoneInfo: targets keep server repeats", () => {
    // `Xq` en la celda 0: `0 + 15*14 = 0 + 14*15 = 210` sale en las ramas `b` y `d`. El servidor no
    // deduplica (`Effect.java:301-302`): un luchador en 210 recibe el efecto dos veces.
    const info = zoneInfo("Xq", 0, 0, W, H);
    expect(info.targets.filter((c) => c === 210)).toHaveLength(2);
    expect(info.cells.filter((c) => c === 210)).toHaveLength(1);
    expect(info.cells).toEqual([...new Set(info.targets)]);
  });

  it("zoneInfo: isValidCoordinate follows the server", () => {
    expect(isValidCoordinate(0, 0, W, H)).toBe(true);
    expect(isValidCoordinate(-1, 0, W, H)).toBe(false);
    expect(isValidCoordinate(1, 2, W, H)).toBe(false);
    expect(isValidCoordinate(5, -15, W, H)).toBe(false);
    expect(isValidCoordinate(5, 17, W, H)).toBe(false);
  });
});
