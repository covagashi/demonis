import { describe, expect, expectTypeOf, it } from "vitest";

import type { WorldMapTileIndex as UiIndex } from "../../../../packages/ui/src/panels/worldMap/tiles";
import {
  overviewLayout,
  planWorldMapTiles,
  type WorldMapTileIndex,
} from "../../src/shapes/worldmap-tiles";

describe("worldmap-tiles", () => {
  it("worldmap-tiles: keeps only the tile exports of the map SWF, sorted by row and column", () => {
    expect(
      planWorldMapTiles(["subarea_538", "0_0", "-1_2", "-1_-1", "1_-1", "x_1"]),
    ).toEqual([
      { name: "-1_-1", tx: -1, ty: -1 },
      { name: "1_-1", tx: 1, ty: -1 },
      { name: "0_0", tx: 0, ty: 0 },
      { name: "-1_2", tx: -1, ty: 2 },
    ]);
  });

  it("worldmap-tiles: overview places each tile at a quarter of 600 x 345", () => {
    const layout = overviewLayout(
      planWorldMapTiles(["-7_-8", "8_9", "0_0"]),
      0.25,
    );
    expect(layout).toMatchObject({
      x0: -7,
      y0: -8,
      cols: 16,
      rows: 18,
      width: 2400,
      height: 1553,
    });
    // `0_0`: 7 columnas y 8 filas desde la esquina; 86,25 px de alto por fila.
    expect(layout.places.get("0_0")).toEqual({
      left: 1050,
      top: 690,
      width: 150,
      height: 86,
    });
    expect(layout.places.get("8_9")).toEqual({
      left: 2250,
      top: 1466,
      width: 150,
      height: 87,
    });
  });

  it("worldmap-tiles: index type is the one the client reads", () => {
    expectTypeOf<WorldMapTileIndex>().toEqualTypeOf<UiIndex>();
  });
});
