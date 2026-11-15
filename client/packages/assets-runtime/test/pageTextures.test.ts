import { Assets, Texture } from "pixi.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { loadPageTexture, releasePageTexture } from "../src/pageTextures";
import { premultiply } from "../src/premultiply";

describe("pageTextures", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("premultiplies like the GPU and leaves opaque pixels alone", () => {
    const data = Uint8ClampedArray.from([
      200, 100, 50, 255, 200, 100, 50, 128, 255, 255, 255, 0, 255, 1, 2, 1,
    ]);
    premultiply(data);
    expect([...data]).toEqual([
      200, 100, 50, 255, 100, 50, 25, 128, 0, 0, 0, 0, 1, 0, 0, 1,
    ]);
  });

  it("falls back to Assets without Worker", async () => {
    const texture = Texture.EMPTY;
    const load = vi.spyOn(Assets, "load").mockResolvedValue(texture as never);
    const unload = vi.spyOn(Assets, "unload").mockResolvedValue();
    expect(await loadPageTexture("test://a.webp")).toBe(texture);
    expect(load).toHaveBeenCalledWith("test://a.webp");
    releasePageTexture("test://a.webp");
    expect(unload).toHaveBeenCalledWith("test://a.webp");
  });
});
