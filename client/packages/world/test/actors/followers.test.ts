import type { WorldMapModel } from "@dc/game-core";
import { describe, expect, it } from "vitest";

import {
  AROUND_BASE,
  aroundCell,
  followerCells,
  groupMemberDir,
  LINKED_SPRITE_DIR,
} from "../../src/actors/followers";
import { loadWorldMap } from "../fixtures";

const map: WorldMapModel = loadWorldMap(10000);

describe("followers (sprint 13, T4)", () => {
  it("followers: aroundCell cases map 10000", () => {
    expect(map.width).toBe(15);
    expect(aroundCell(map, 400, 1, 0)).toBe(414);
    expect(aroundCell(map, 400, 1, 1)).toBe(386);
    expect(aroundCell(map, 400, 3, 2)).toBe(386);
    // Salto de borde: 14 + 1 = 15 está en el otro extremo de la fila.
    expect(aroundCell(map, 14, 0, 3)).toBe(14);
    // Destino 15 con movement 0.
    expect(map.cells[15]?.movement).toBe(0);
    expect(aroundCell(map, 30, 1, 2)).toBe(30);
    // Celda inactiva: se queda en la del padre.
    const cells = map.cells.map((c, i) =>
      i === 414 ? { ...c, active: 0 } : c,
    );
    expect(aroundCell({ width: map.width, cells }, 400, 1, 0)).toBe(400);
    // Destino fuera del mapa o negativo.
    expect(aroundCell(map, 0, 5, 0)).toBe(0);
    expect(aroundCell(map, map.cells.length - 1, 1, 0)).toBe(
      map.cells.length - 1,
    );
    // childIndex >= 8 vuelve a empezar la tabla.
    expect(aroundCell(map, 400, 1, 8)).toBe(aroundCell(map, 400, 1, 0));
    expect(AROUND_BASE).toEqual([2, 6, 4, 0, 3, 5, 1, 7]);
  });

  it("followers: line chains to previous", () => {
    expect(LINKED_SPRITE_DIR).toBe(1);
    expect(
      followerCells(map, 400, 1, [
        { childIndex: 2, linkedTo: "previous" },
        { childIndex: 2, linkedTo: "previous" },
      ]),
    ).toEqual([385, 370]);
    // Círculo: todos respecto al actor, cada uno con su childIndex.
    expect(
      followerCells(map, 400, 1, [
        { childIndex: 0, linkedTo: "actor" },
        { childIndex: 1, linkedTo: "actor" },
      ]),
    ).toEqual([414, 386]);
    // Mezcla: "previous" parte de la celda del anterior con la dirección fija.
    expect(
      followerCells(map, 400, 1, [
        { childIndex: 0, linkedTo: "actor" },
        { childIndex: 2, linkedTo: "previous" },
      ]),
    ).toEqual([414, aroundCell(map, 414, LINKED_SPRITE_DIR, 2)]);
    expect(followerCells(map, 400, 1, [])).toEqual([]);
  });

  it("followers: group members deterministic", () => {
    expect([1, 2, 3, 4].map(groupMemberDir)).toEqual([3, 5, 7, 1]);
    expect(groupMemberDir(5)).toBe(groupMemberDir(1));
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(groupMemberDir)).toEqual([
      3, 5, 7, 1, 3, 5, 7, 1,
    ]);
  });
});
