import { Container } from "pixi.js";
import { describe, expect, it } from "vitest";

import { CellFlashes, FLASH_FADE_MS, flashAlpha } from "../src/map/flash";
import { loadWorldMap } from "./fixtures";

describe("CellFlashes (sprint 14)", () => {
  it("flashCells: fades out linearly in 1500 ms and removes itself", () => {
    expect(flashAlpha(0)).toBe(1);
    expect(flashAlpha(FLASH_FADE_MS / 2)).toBeCloseTo(0.5, 6);
    expect(flashAlpha(FLASH_FADE_MS)).toBe(0);

    const layer = new Container();
    const flashes = new CellFlashes(layer, loadWorldMap(7411));
    flashes.add([22, 193, 99999], 1000);
    // La celda inexistente se ignora: un contenedor con dos rombos.
    expect(layer.children).toHaveLength(1);
    expect(layer.children[0]?.children).toHaveLength(2);
    flashes.tick(1000 + 750);
    expect(layer.children[0]?.alpha).toBeCloseTo(0.5, 6);
    flashes.tick(1000 + FLASH_FADE_MS);
    expect(flashes.count).toBe(0);
    expect(layer.children).toHaveLength(0);
  });
});
