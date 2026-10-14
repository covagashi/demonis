import { describe, expect, it } from "vitest";

import { fixHairlines } from "../../src/vector/hairlines";

const wrap = (inner: string): string =>
  `<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="10px" height="10px">${inner}</svg>`;

const widths = (svg: string): number[] =>
  [...svg.matchAll(/stroke-width="([^"]+)"/g)].map((m) => Number(m[1]));

describe("fixHairlines", () => {
  it("hairline of 0.05 under scale 1 becomes 0.5 at raster scale 2", () => {
    const svg = wrap(
      '<g transform="matrix(1, 0, 0, 1, 5, 5)"><path fill="none" stroke="#000000" stroke-width="0.05" d="M0 0L4 4"/></g>',
    );
    expect(widths(fixHairlines(svg, 2))).toEqual([0.5]);
  });

  it("hairline inside a 0.25 scaled group becomes 2.0", () => {
    const svg = wrap(
      '<g transform="matrix(0.25, 0, 0, 0.25, 0, 0)"><path fill="none" stroke="#000000" stroke-width="0.05" d="M0 0L4 4"/></g>',
    );
    expect(widths(fixHairlines(svg, 2))).toEqual([2]);
  });

  it("strokes already wider than 1 output pixel are untouched", () => {
    const svg = wrap(
      '<g transform="matrix(1, 0, 0, 1, 5, 5)"><path fill="none" stroke="#000000" stroke-width="1" d="M0 0L4 4"/><path fill="none" stroke="#000000" stroke-width="0.5" d="M0 0L4 4"/></g>',
    );
    const out = fixHairlines(svg, 2);
    expect(out).toBe(svg);
  });

  it("accumulates the scale through use references and nested groups", () => {
    const svg = wrap(
      '<g transform="matrix(1, 0, 0, 1, 5, 5)"><use xlink:href="#a" transform="matrix(0.5, 0, 0, 0.5, 0, 0)"/></g><defs><g id="a" transform="matrix(0.5, 0, 0, 0.5, 0, 0)"><path stroke="#000000" stroke-width="0.05" d="M0 0L4 4"/></g></defs>',
    );
    // escala acumulada 0.25: (1/2) / 0.25 = 2
    expect(widths(fixHairlines(svg, 2))).toEqual([2]);
  });

  it("clones a shared definition when two uses need different widths", () => {
    const svg = wrap(
      '<g><use xlink:href="#a" transform="matrix(1, 0, 0, 1, 0, 0)"/><use xlink:href="#a" transform="matrix(0.5, 0, 0, 0.5, 0, 0)"/></g><defs><g id="a"><path stroke="#000000" stroke-width="0.05" d="M0 0L4 4"/></g></defs>',
    );
    const out = fixHairlines(svg, 2);
    // escala 1 -> 0.5; escala 0.5 -> 1.0 (los dos usos ya no comparten el trazo)
    expect(widths(out).sort()).toEqual([0.5, 1]);
  });
});
