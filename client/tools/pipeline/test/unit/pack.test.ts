import sharp from "sharp";
import { describe, expect, it } from "vitest";

import {
  ATLAS_EXTRUDE,
  type AtlasInput,
  packTextures,
  renderPage,
} from "../../src/atlas/pack";
import { pixiSheet } from "../../src/atlas/pixi-sheet";

async function solid(
  w: number,
  h: number,
  rgba: [number, number, number, number],
): Promise<Buffer> {
  return sharp({
    create: {
      width: w,
      height: h,
      channels: 4,
      background: { r: rgba[0], g: rgba[1], b: rgba[2], alpha: rgba[3] / 255 },
    },
  })
    .png()
    .toBuffer();
}

async function makeInputs(n: number): Promise<AtlasInput[]> {
  const out: AtlasInput[] = [];
  for (let i = 1; i <= n; i++) {
    const w = 10 + ((i * 7) % 23);
    const h = 8 + ((i * 11) % 19);
    out.push({
      name: `g${i}_f1`,
      png: await solid(w, h, [i * 3, 100, 200, 255]),
      width: w,
      height: h,
      anchor: { x: 0.5, y: 0.5 },
    });
  }
  return out;
}

describe("atlas packing", () => {
  it("packing is stable regardless of input order", async () => {
    const inputs = await makeInputs(60);
    const a = packTextures(inputs);
    const b = packTextures([...inputs].reverse());
    const c = packTextures(
      [...inputs].sort((x, y) => (x.name < y.name ? 1 : -1)),
    );
    const layout = (pages: ReturnType<typeof packTextures>) =>
      pages.map((p) => ({
        w: p.width,
        h: p.height,
        e: p.entries.map((e) => [e.input.name, e.x, e.y]),
      }));
    expect(layout(b)).toEqual(layout(a));
    expect(layout(c)).toEqual(layout(a));
    expect(a[0]?.entries.length).toBe(60);
  });

  it("extrusion copies border pixels", async () => {
    // textura 2x2 con cuatro colores distintos
    const raw = Buffer.from([
      255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 0, 255,
    ]);
    const png = await sharp(raw, { raw: { width: 2, height: 2, channels: 4 } })
      .png()
      .toBuffer();
    const page = packTextures([
      { name: "t", png, width: 2, height: 2, anchor: { x: 0, y: 0 } },
    ])[0];
    if (!page) throw new Error("sin página");
    const { rgba, width } = await renderPage(page);
    const px = (x: number, y: number): number[] => {
      const o = (y * width + x) * 4;
      return [...rgba.subarray(o, o + 4)];
    };
    const e = page.entries[0];
    if (!e) throw new Error("sin entrada");
    expect(ATLAS_EXTRUDE).toBe(1);
    // la propia textura
    expect(px(e.x, e.y)).toEqual([255, 0, 0, 255]);
    expect(px(e.x + 1, e.y + 1)).toEqual([255, 255, 0, 255]);
    // el borde extruido repite el píxel adyacente
    expect(px(e.x - 1, e.y)).toEqual([255, 0, 0, 255]);
    expect(px(e.x, e.y - 1)).toEqual([255, 0, 0, 255]);
    expect(px(e.x + 2, e.y)).toEqual([0, 255, 0, 255]);
    expect(px(e.x + 1, e.y + 2)).toEqual([255, 255, 0, 255]);
    expect(px(e.x - 1, e.y - 1)).toEqual([255, 0, 0, 255]);
    expect(px(e.x + 2, e.y + 2)).toEqual([255, 255, 0, 255]);
  });

  it("anchor is preserved in pixi json", async () => {
    const png = await solid(20, 10, [1, 2, 3, 255]);
    const page = packTextures([
      {
        name: "o26_f1",
        png,
        width: 20,
        height: 10,
        anchor: { x: 0.488, y: 0.7 },
        sourceSize: { w: 24, h: 14 },
        offset: { x: 2, y: 3 },
      },
    ])[0];
    if (!page) throw new Error("sin página");
    const sheet = pixiSheet(page, "object-0.webp");
    expect(sheet.meta).toEqual({
      image: "object-0.webp",
      format: "RGBA8888",
      size: { w: page.width, h: page.height },
      scale: "2",
    });
    const f = sheet.frames.o26_f1;
    expect(f?.anchor).toEqual({ x: 0.488, y: 0.7 });
    expect(f?.sourceSize).toEqual({ w: 24, h: 14 });
    expect(f?.spriteSourceSize).toEqual({ x: 2, y: 3, w: 20, h: 10 });
    expect(f?.trimmed).toBe(true);
    expect(f?.frame.w).toBe(20);
  });

  it("every frame and its extruded border fit inside a page of at most 4096", async () => {
    // 4 x (1021 + 2 de extrusión) + 3 x 2 de separación = 4098: justo pasa del borde de 4096
    const png = await solid(1021, 300, [9, 9, 9, 255]);
    const inputs: AtlasInput[] = [];
    for (let i = 0; i < 60; i++) {
      inputs.push({
        name: `t${i}`,
        png,
        width: 1021,
        height: 300,
        anchor: { x: 0.5, y: 0.5 },
      });
    }
    const pages = packTextures(inputs);
    expect(pages.length).toBeGreaterThan(0);
    for (const p of pages) {
      expect(p.width).toBeLessThanOrEqual(4096);
      expect(p.height).toBeLessThanOrEqual(4096);
      for (const e of p.entries) {
        expect(e.x - ATLAS_EXTRUDE).toBeGreaterThanOrEqual(0);
        expect(e.y - ATLAS_EXTRUDE).toBeGreaterThanOrEqual(0);
        expect(e.x + 1021 + ATLAS_EXTRUDE).toBeLessThanOrEqual(p.width);
        expect(e.y + 300 + ATLAS_EXTRUDE).toBeLessThanOrEqual(p.height);
      }
    }
  });
});

describe("atlas packing with locality (tiles, revisión final del sprint 12)", () => {
  /** Páginas en las que caen las texturas cuyo nombre empieza por `prefix`. */
  const pagesOf = (pages: ReturnType<typeof packTextures>, prefix: string) =>
    new Set(
      pages.flatMap((p, i) =>
        p.entries.some((e) => e.input.name.startsWith(prefix)) ? [i] : [],
      ),
    );

  /**
   * Seis texturas grandes que dejan huecos en seis páginas de 512 y, detrás por nombre, los 24
   * frames de una animación que caben en esos huecos.
   */
  async function holesThenFrames(): Promise<AtlasInput[]> {
    const big = await solid(300, 300, [1, 1, 1, 255]);
    const frame = await solid(150, 150, [2, 2, 2, 255]);
    const inputs: AtlasInput[] = [];
    for (let i = 1; i <= 6; i++) {
      inputs.push({
        name: `b${i}_f1`,
        png: big,
        width: 300,
        height: 300,
        anchor: { x: 0, y: 0 },
      });
    }
    for (let f = 1; f <= 24; f++) {
      inputs.push({
        name: `c1_f${f}`,
        png: frame,
        width: 150,
        height: 150,
        anchor: { x: 0, y: 0 },
      });
    }
    return inputs;
  }

  it("all pages open (default) scatters the frames of a symbol over the holes", async () => {
    const pages = packTextures(await holesThenFrames(), { pageMax: 512 });
    expect(pagesOf(pages, "c1_").size).toBeGreaterThanOrEqual(6);
  });

  it("openPages 1 keeps the frames of a symbol on consecutive pages", async () => {
    const pages = packTextures(await holesThenFrames(), {
      pageMax: 512,
      openPages: 1,
    });
    const used = [...pagesOf(pages, "c1_")].sort((a, b) => a - b);
    // 24 frames de 152x152 (con extrusión): 3x3 = 9 por página vacía de 512, más los huecos de la última grande
    expect(used.length).toBeLessThanOrEqual(4);
    for (let i = 1; i < used.length; i++) {
      expect((used[i] as number) - (used[i - 1] as number)).toBe(1);
    }
    for (const p of pages) {
      expect(p.width).toBeLessThanOrEqual(512);
      expect(p.height).toBeLessThanOrEqual(512);
    }
  });

  it("a texture larger than pageMax gets its own page of at most 4096", async () => {
    const huge = await solid(700, 40, [3, 3, 3, 255]);
    const small = await solid(20, 20, [4, 4, 4, 255]);
    const pages = packTextures(
      [
        {
          name: "a1_f1",
          png: small,
          width: 20,
          height: 20,
          anchor: { x: 0, y: 0 },
        },
        {
          name: "a2_f1",
          png: huge,
          width: 700,
          height: 40,
          anchor: { x: 0, y: 0 },
        },
        {
          name: "a3_f1",
          png: small,
          width: 20,
          height: 20,
          anchor: { x: 0, y: 0 },
        },
      ],
      { pageMax: 512, openPages: 1 },
    );
    const own = pages.find((p) =>
      p.entries.some((e) => e.input.name === "a2_f1"),
    );
    expect(own?.entries.map((e) => e.input.name)).toEqual(["a2_f1"]);
    expect(own?.width).toBe(704);
    expect(own?.height).toBe(44);
    // las pequeñas siguen juntas en una página normal
    expect(pagesOf(pages, "a1_").size + pagesOf(pages, "a3_").size).toBe(2);
    expect(pages.length).toBeLessThanOrEqual(3);
  });

  it("locality packing is stable regardless of input order", async () => {
    const inputs = await holesThenFrames();
    const layout = (pages: ReturnType<typeof packTextures>) =>
      pages.map((p) => p.entries.map((e) => [e.input.name, e.x, e.y]));
    const opts = { pageMax: 512, openPages: 1 };
    expect(layout(packTextures([...inputs].reverse(), opts))).toEqual(
      layout(packTextures(inputs, opts)),
    );
  });
});
