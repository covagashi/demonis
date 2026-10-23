import { describe, expect, it } from "vitest";

import {
  atlasFrames,
  createItemIconLibrary,
  type ItemIconLoader,
} from "../src/itemIcons";

const ATLAS = {
  frames: {
    "723": { frame: { x: 1, y: 1, w: 64, h: 64 } },
    "19": { frame: { x: 69, y: 1, w: 64, h: 64 } },
  },
};

function rig(): { loader: ItemIconLoader; requests: string[] } {
  const requests: string[] = [];
  const loader: ItemIconLoader = {
    async json(url) {
      requests.push(url);
      if (!url.includes("/12-64")) throw new Error("HTTP 404");
      return ATLAS;
    },
    async crop(url, frames) {
      requests.push(url);
      return new Map([...frames.keys()].map((k) => [k, `data:${k}`]));
    },
  };
  return { loader, requests };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe("createItemIconLibrary", () => {
  it("atlasFrames reads the frame rectangles", () => {
    expect(atlasFrames(ATLAS).get("19")).toEqual({ x: 69, y: 1, w: 64, h: 64 });
    expect(atlasFrames(null).size).toBe(0);
  });

  it("returns null until the atlas arrives, then the cropped icon", async () => {
    const { loader, requests } = rig();
    const lib = createItemIconLibrary("t://a/", { loader });
    let notified = 0;
    lib.subscribe(() => notified++);
    expect(lib.url(12, 723)).toBeNull();
    expect(lib.url(12, 19)).toBeNull();
    await tick();
    expect(lib.url(12, 723)).toBe("data:723");
    expect(lib.url(12, 5)).toBeNull();
    expect(notified).toBe(1);
    expect(lib.version()).toBe(1);
    expect(requests).toEqual([
      "t://a/items/12-64.json",
      "t://a/items/12-64.webp",
    ]);
  });

  it("remembers a missing atlas without retrying", async () => {
    const { loader, requests } = rig();
    const warnings: string[] = [];
    const lib = createItemIconLibrary("t://a/", {
      loader,
      warn: (m) => warnings.push(m),
    });
    lib.url(99, 1);
    await tick();
    expect(lib.url(99, 1)).toBeNull();
    expect(requests).toHaveLength(1);
    expect(warnings).toHaveLength(1);
  });
});
