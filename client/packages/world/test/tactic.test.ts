/**
 * Transformación de celdas del modo táctico (sprint 34, T1). Regla de `Cell.as:173-213`
 * (`turnTactic`), celdas excluidas y restauración de `MapHandler.as:549-597`, ids de
 * `dofus/Constants.as:354-399` (`getTacticGfx`, `getTacticLayerObject2`).
 */

import { type CellData, cellToXY } from "@dc/game-core/rules";
import { describe, expect, it } from "vitest";

import {
  restoreTacticCells,
  tacticCells,
  tacticGfx,
  tacticObject2,
} from "../src/tactic";
import { loadWorldMap } from "./fixtures";

/** Mapa 10000 (15x17, subárea 320 en el lang `maps`). */
const map = loadWorldMap(10000);
const SUBAREA = 320;

/** Celda sintética: caminable, con línea de visión, suelo, objeto 1 girado y sin objeto 2. */
function cell(over: Partial<CellData> = {}): CellData {
  return {
    raw: "",
    active: 1,
    lineOfSight: 1,
    layerGroundRot: 1,
    groundLevel: 7,
    movement: 4,
    layerGroundNum: 450,
    groundSlope: 3,
    layerGroundFlip: 0,
    layerObject1Num: 512,
    layerObject1Rot: 2,
    layerObject1Flip: 0,
    layerObject2Flip: 0,
    layerObject2Interactive: 0,
    layerObject2Num: 0,
    serverWalkable: true,
    isTrigger: false,
    isUnwalkableObject: false,
    height: 0.5,
    modernHeight: null,
    modernFightWalkable: null,
    modernRoleplayWalkable: null,
    ...over,
  };
}

describe("tactic: ids del retrocliente", () => {
  it("tacticGfx and tacticObject2 follow getTacticGfx and getTacticLayerObject2", () => {
    // Sin «ColorfulTactic»: `"1" + 666 + tipo` y objeto 2 = 0.
    expect(tacticGfx(SUBAREA, 0, false)).toBe(16660);
    expect(tacticGfx(SUBAREA, 1, false)).toBe(16661);
    expect(tacticGfx(SUBAREA, 3, false)).toBe(16663);
    expect(tacticObject2(SUBAREA, false)).toBe(0);
    // Con ella: `"1" + subárea a 3 cifras + tipo` y `"20" + subárea a 3 cifras`.
    expect(tacticGfx(SUBAREA, 1, true)).toBe(13201);
    expect(tacticGfx(10, 3, true)).toBe(10103);
    expect(tacticGfx(5, 0, true)).toBe(10050);
    expect(tacticObject2(SUBAREA, true)).toBe(20320);
    expect(tacticObject2(10, true)).toBe(20010);
    // Subárea desconocida: los ids sin color (decisión provisional del sprint 34).
    expect(tacticGfx(null, 1, true)).toBe(16661);
    expect(tacticObject2(null, true)).toBe(0);
  });
});

describe("tactic: transformación (sprint 34, T1)", () => {
  it("tactic: walkable cells alternate gfx 1 and 3 in a checkerboard", () => {
    for (const colorful of [false, true]) {
      const { cells } = tacticCells(map, SUBAREA, colorful);
      const gfx1 = tacticGfx(SUBAREA, 1, colorful);
      const gfx3 = tacticGfx(SUBAREA, 3, colorful);
      let walkable = 0;
      for (let id = 0; id < map.cells.length; id++) {
        const before = map.cells[id] as CellData;
        const after = cells[id] as CellData;
        if (before.active !== 1 || before.lineOfSight !== 1) continue;
        if (before.layerObject2Num === 4561 || before.layerObject2Num === 4562)
          continue;
        expect(after.layerGroundNum).toBe(0);
        expect(after.groundSlope).toBe(1);
        expect(after.layerObject1Rot).toBe(0);
        if (before.movement === 0 || before.movement === 1) {
          expect(after.layerObject1Num).toBe(10002);
          continue;
        }
        walkable++;
        const { x, y } = cellToXY(id, map.width);
        const even = Math.abs(x) % 2 === Math.abs(y) % 2;
        expect(after.layerObject1Num, `celda ${id}`).toBe(even ? gfx1 : gfx3);
      }
      expect(walkable).toBeGreaterThan(200);
    }
    // Vecinas en diagonal (0 y 15 en un 15x17) caen en colores distintos; 0 y 1 no.
    const { cells } = tacticCells(
      { width: 15, cells: [cell(), cell(), ...Array(13).fill(cell()), cell()] },
      SUBAREA,
      false,
    );
    expect(cells[0]?.layerObject1Num).toBe(16661);
    expect(cells[1]?.layerObject1Num).toBe(16661);
    expect(cells[15]?.layerObject1Num).toBe(16663);
  });

  it("tactic: no line of sight uses gfx 0 and the subarea object2", () => {
    const blocked = cell({ lineOfSight: 0, movement: 0, layerObject2Num: 900 });
    const trigger = cell({ layerObject2Num: 1030, isTrigger: true });
    const trigger1 = cell({ layerObject1Num: 4088, isTrigger: true });
    const keep25 = cell({ lineOfSight: 0, layerObject2Num: 25 });
    const plain = cell({ layerObject2Num: 777 });
    const unwalkable = cell({ movement: 1, layerObject2Num: 777 });
    const excluded = cell({ lineOfSight: 0, layerObject2Num: 4561 });
    const excluded2 = cell({ layerObject2Num: 4562 });
    const inactive = cell({ active: 0, lineOfSight: 0 });
    const input = {
      width: 15,
      cells: [
        blocked,
        trigger,
        trigger1,
        keep25,
        plain,
        unwalkable,
        excluded,
        excluded2,
        inactive,
      ],
    };

    const plainOut = tacticCells(input, SUBAREA, false).cells;
    expect(plainOut[0]?.layerObject1Num).toBe(16660);
    expect(plainOut[0]?.layerObject2Num).toBe(0);
    expect(plainOut[3]?.layerObject1Num).toBe(16660);

    const { cells, backup } = tacticCells(input, SUBAREA, true);
    // Sin línea de visión: objeto 1 de tipo 0 y objeto 2 de la subárea.
    expect(cells[0]?.layerObject1Num).toBe(13200);
    expect(cells[0]?.layerObject2Num).toBe(20320);
    expect(cells[0]?.layerGroundNum).toBe(0);
    // Trigger (por el objeto 2 o por el 1): objeto 2 = 1030.
    expect(cells[1]?.layerObject2Num).toBe(1030);
    expect(cells[2]?.layerObject2Num).toBe(1030);
    // El objeto 2 = 25 no se toca nunca.
    expect(cells[3]?.layerObject1Num).toBe(13200);
    expect(cells[3]?.layerObject2Num).toBe(25);
    // Con línea de visión y sin trigger: objeto 2 = 0; no caminable: objeto 1 = 10002.
    expect(cells[4]?.layerObject2Num).toBe(0);
    expect(cells[5]?.layerObject1Num).toBe(10002);
    expect(cells[5]?.layerObject2Num).toBe(0);
    // Excluidas (4561, 4562) e inactivas: intactas y sin copia.
    expect(cells[6]).toBe(excluded);
    expect(cells[7]).toBe(excluded2);
    expect(cells[8]).toBe(inactive);
    expect([...backup.keys()]).toEqual([0, 1, 2, 3, 4, 5]);
    // La entrada no se muta.
    expect(blocked.layerObject1Num).toBe(512);
    expect(blocked.layerObject2Num).toBe(900);
  });

  it("tactic: leaving restores every cell", () => {
    for (const colorful of [false, true]) {
      const { cells, backup } = tacticCells(map, SUBAREA, colorful);
      const changed = cells.filter((c, i) => c !== map.cells[i]).length;
      expect(changed).toBeGreaterThan(200);
      const restored = restoreTacticCells(cells, backup);
      expect(restored).toEqual(map.cells);
    }

    // Un cambio del servidor durante el modo táctico (`movement`, línea de visión) se conserva al
    // salir; el objeto 2 = 25 tampoco se toca al salir (`MapHandler.as:579-582`).
    const input = {
      width: 15,
      cells: [cell({ layerObject2Num: 300 }), cell({ layerObject2Num: 300 })],
    };
    const { cells, backup } = tacticCells(input, SUBAREA, false);
    const during = [
      { ...(cells[0] as CellData), movement: 0, lineOfSight: 0 },
      { ...(cells[1] as CellData), layerObject2Num: 25 },
    ];
    const restored = restoreTacticCells(during, backup);
    expect(restored[0]).toEqual({
      ...input.cells[0],
      movement: 0,
      lineOfSight: 0,
    });
    expect(restored[1]?.layerObject2Num).toBe(25);
    expect(restored[1]?.layerObject1Num).toBe(512);
    expect(restored[1]?.layerGroundNum).toBe(450);
    expect(restored[1]?.groundSlope).toBe(3);
  });
});
