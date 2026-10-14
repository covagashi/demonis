import { describe, expect, it } from "vitest";

import { ssim, ssimBestShift } from "../../src/verify/ssim";

const W = 64;
const H = 48;

/** Imagen de prueba determinista: bloques de 3x3 px con niveles pseudoaleatorios sobre un rectángulo opaco. */
function testImage(): Uint8Array {
  const px = new Uint8Array(W * H * 4);
  let seed = 12345;
  const rnd = (): number => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const levels: number[] = [];
  for (let i = 0; i < Math.ceil(W / 3) * Math.ceil(H / 3); i++) {
    levels.push(Math.floor(rnd() * 256));
  }
  for (let y = 4; y < H - 4; y++) {
    for (let x = 4; x < W - 4; x++) {
      const v = levels[
        Math.floor(y / 3) * Math.ceil(W / 3) + Math.floor(x / 3)
      ] as number;
      const o = (y * W + x) * 4;
      px[o] = px[o + 1] = px[o + 2] = v;
      px[o + 3] = 255;
    }
  }
  return px;
}

/** Desplaza la imagen `dx` px a la derecha (los huecos quedan transparentes). */
function shifted(src: Uint8Array, dx: number): Uint8Array {
  const out = new Uint8Array(src.length);
  for (let y = 0; y < H; y++) {
    for (let x = dx; x < W; x++) {
      const from = (y * W + x - dx) * 4;
      const to = (y * W + x) * 4;
      for (let c = 0; c < 4; c++) out[to + c] = src[from + c] as number;
    }
  }
  return out;
}

describe("ssim", () => {
  it("identical images give 1", () => {
    const a = testImage();
    const r = ssim(a, Uint8Array.from(a), W, H);
    expect(r.mean).toBeCloseTo(1, 10);
    expect(r.min).toBeCloseTo(1, 10);
    expect(r.windows).toBeGreaterThan(0);
  });

  it("one pixel shift gives below 0.99", () => {
    const a = testImage();
    const r = ssim(a, shifted(a, 1), W, H);
    expect(r.mean).toBeLessThan(0.99);
  });

  it("two empty images give 1 and an empty one against a drawing gives less", () => {
    const empty = new Uint8Array(W * H * 4);
    expect(ssim(empty, Uint8Array.from(empty), W, H).mean).toBe(1);
    expect(ssim(testImage(), empty, W, H).mean).toBeLessThan(0.5);
  });

  it("images smaller than the window are padded", () => {
    const a = new Uint8Array(4 * 4 * 4).fill(255);
    expect(ssim(a, Uint8Array.from(a), 4, 4).mean).toBeCloseTo(1, 10);
  });

  it("best shift search realigns a one pixel offset", () => {
    const a = testImage();
    const b = shifted(a, 1);
    const r = ssimBestShift(a, b, W, H, 2);
    expect(r.mean).toBeCloseTo(1, 10);
    expect([r.dx, r.dy]).toEqual([-1, 0]);
    // sin desplazamiento posible, igual que ssim
    expect(ssimBestShift(a, b, W, H, 0).mean).toBe(ssim(a, b, W, H).mean);
  });
});
