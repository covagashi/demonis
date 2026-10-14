/**
 * Lógica de `path-parity` (sprint 11 T6) con una captura sintética del mapa 10000. Los caminos
 * «grabados» son los de la tabla de referencia del sprint (no salen de `findPath`), más dos
 * variantes construidas a mano: un camino de la misma longitud con otra forma y uno más largo.
 */

import { cellToCode } from "@dc/game-core/rules";
import type { FixtureRecord } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import {
  buildReport,
  compareSample,
  extractSamples,
  fixtureMapLoader,
  formatReport,
  main,
} from "../scripts/path-parity";

const loadMap = fixtureMapLoader();
const map10000 = loadMap(10000);

function rec(
  t: number,
  dir: "in" | "out",
  line: string,
  s = "h1",
): FixtureRecord {
  return { t, dir, s, ch: "game", line };
}

/** Un movimiento aceptado: `GA001` del cliente y su eco del servidor. */
function move(
  t: number,
  from: number,
  blocks: string,
  actor = 38,
): FixtureRecord[] {
  return [
    rec(t, "out", `GA001${blocks}`),
    rec(t + 10, "in", `GA${t};1;${actor};a${cellToCode(from)}${blocks}`),
  ];
}

const HEADER: FixtureRecord[] = [
  rec(0, "in", "ASK|38|Dcuno|1|8|0|80|-1|-1|-1|"),
  rec(1, "in", "GDM|10000|0706131721|55473D4D5D5A214F"),
];

describe("path-parity", () => {
  it("path-parity: finds the GA001 samples with origin, map and mode", () => {
    const records = [
      ...HEADER,
      rec(2, "in", "AR6bk"),
      ...move(100, 28, "cbwdbK"),
      // Otro jugador (id 99): no cuenta.
      rec(200, "in", `GA9;1;99;a${cellToCode(28)}cbwdbK`),
      // Rechazado.
      rec(300, "out", "GA001cbwdbK"),
      rec(310, "in", "GA;0"),
      rec(320, "in", "AR3K"),
      ...move(400, 28, "dbgbbK"),
    ];
    const skipped = { fight: 0, rejected: 0 };
    const samples = extractSamples("synthetic", records, skipped);
    expect(
      samples.map((s) => [s.mapId, s.from, s.blocks, s.canMoveAllDirections]),
    ).toEqual([
      [10000, 28, "cbwdbK", true],
      [10000, 28, "dbgbbK", false],
    ]);
    expect(skipped).toEqual({ fight: 0, rejected: 1 });
  });

  it("path-parity: ignores moves in a fight", () => {
    const records = [
      ...HEADER,
      rec(2, "in", "AR6bk"),
      rec(3, "in", "GJK2|1|1|0|45000|4"),
      ...move(100, 28, "dbgbbK"),
      rec(500, "in", "GE1234;0|38|0|"),
      ...move(600, 28, "cbwdbK"),
    ];
    const skipped = { fight: 0, rejected: 0 };
    const samples = extractSamples("synthetic", records, skipped);
    expect(samples).toHaveLength(1);
    expect(skipped.fight).toBe(1);
  });

  it("path-parity: exact, same length and mismatch verdicts", () => {
    expect(map10000).not.toBeNull();
    const map = map10000 as NonNullable<typeof map10000>;
    const base = {
      file: "synthetic",
      index: 0,
      mapId: 10000,
      from: 28,
      canMoveAllDirections: true,
    };
    // Exacto: la tabla de referencia.
    expect(compareSample({ ...base, blocks: "cbwdbK" }, map).kind).toBe(
      "exact",
    );
    // Misma longitud, otra forma: 28 -> 100 en 8 dir por 57, 71, 86? Se construye a mano con
    // los pasos c, d, c: 28 -> 57 -> 71 -> 100 (3 pasos como la referencia [57, 86, 100]).
    const alt = compareSample(
      {
        ...base,
        blocks: `c${cellToCode(57)}d${cellToCode(71)}c${cellToCode(100)}`,
      },
      map,
    );
    expect(alt.kind).toBe("sameLength");
    // Más largo: 4 pasos hasta 100 (28 -> 42 -> 56 -> 70 -> 85 -> 100 son 5 en 4 dir).
    const long = compareSample({ ...base, blocks: "dbgbbK" }, map);
    expect(long.kind).toBe("mismatch");
    expect(long.detail).toContain("pasos");
    // 4 direcciones: el mismo camino grabado es exacto.
    expect(
      compareSample(
        { ...base, canMoveAllDirections: false, blocks: "dbgbbK" },
        map,
      ).kind,
    ).toBe("exact");
  });

  it("path-parity: report counts and prints the summary line", () => {
    const records = [
      ...HEADER,
      rec(2, "in", "AR6bk"),
      ...move(100, 28, "cbwdbK"),
      ...move(200, 100, "ddIcgq"),
      ...move(
        300,
        28,
        `c${cellToCode(57)}d${cellToCode(71)}c${cellToCode(100)}`,
      ),
      ...move(400, 28, "dbgbbK"),
    ];
    const report = buildReport(new Map([["synthetic", records]]), loadMap);
    expect(report.samples).toBe(4);
    expect(report.exact).toBe(2);
    expect(report.sameLength).toBe(1);
    expect(report.mismatches).toBe(1);
    const text = formatReport(report);
    expect(text.at(-1)).toBe("exact=2 sameLength=1 mismatches=1");
    expect(text.some((l) => l.startsWith("DISCREPANCIA"))).toBe(true);
    expect(text.some((l) => l.startsWith("desempate"))).toBe(true);
  });

  it("path-parity: maps without a fixture are skipped, not failed", () => {
    const records = [
      rec(0, "in", "ASK|38|Dcuno|1|8|0|80|-1|-1|-1|"),
      rec(1, "in", "GDM|99999|0706131721|aa"),
      ...move(100, 28, "cbwdbK"),
    ];
    const report = buildReport(new Map([["synthetic", records]]), loadMap);
    expect(report.samples).toBe(0);
    expect(report.skippedNoMap).toBe(1);
  });

  it("path-parity: a missing folder or too few samples is not a pass", () => {
    const out: string[] = [];
    expect(main(["carpeta-que-no-existe-xyz"], (l) => out.push(l))).toBe(3);
    expect(out.at(-1)).toBe("exact=0 sameLength=0 mismatches=0");
  });
});
