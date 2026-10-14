import { describe, expect, it } from "vitest";

import {
  fixRegionlessFilters,
  rasterize,
  stripRegionlessFilters,
} from "../../src/raster/resvg";

const wrap = (inner: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="10px" height="10px">${inner}</svg>`;

describe("resvg input sanitising", () => {
  it("removes filters without region and every reference to them", () => {
    const svg = wrap(
      '<g filter="url(#f1)"><path d="M0 0L5 5"/></g><defs><filter id="f1" filterUnits="userSpaceOnUse"><feConvolveMatrix in="SourceGraphic" order="19 19" divisor="361" kernelMatrix="1"/></filter></defs>',
    );
    const out = stripRegionlessFilters(svg);
    expect(out).not.toContain("<filter");
    expect(out).not.toContain("filter=");
    expect(out).toContain('<path d="M0 0L5 5"/>');
  });

  it("keeps filters that declare their region", () => {
    const svg = wrap(
      '<g filter="url(#f2)"><path d="M0 0L5 5"/></g><defs><filter id="f2" filterUnits="userSpaceOnUse" width="20" height="20" x="-5" y="-5"><feGaussianBlur stdDeviation="2 2"/></filter></defs>',
    );
    expect(stripRegionlessFilters(svg)).toBe(svg);
  });

  it("gives a region to a regionless filter applied through a sized use", () => {
    // caja de desenfoque 5x5 (radio 2 px de salida) sobre un <use> de 10x6 escalado x2, raster x2
    const svg = wrap(
      '<defs><g id="s"><path d="M0 0H10V6H0Z" fill="#000"/></g></defs><use xlink:href="#s" width="10" height="6" transform="matrix(2, 0, 0, 2, 3, 4)" filter="url(#f3)"/><filter id="f3" filterUnits="userSpaceOnUse"><feConvolveMatrix in="SourceGraphic" order="5 5" divisor="25" kernelMatrix="1"/></filter>',
    );
    const out = fixRegionlessFilters(svg, 2);
    // margen = (2 + 2) px / (2 * 2) px por unidad = 1 unidad
    expect(out).toContain(
      '<filter id="f3" filterUnits="userSpaceOnUse" x="-1" y="-1" width="12" height="8">',
    );
    expect(out).toContain('filter="url(#f3)"');
  });

  it("widens the region by the offset of a drop shadow", () => {
    const svg = wrap(
      '<defs><g id="s"><path d="M0 0H10V6H0Z"/></g></defs><use xlink:href="#s" width="10" height="6" filter="url(#f6)"/><filter id="f6" filterUnits="userSpaceOnUse"><feOffset in="SourceGraphic" result="filter1" dx="3" dy="-4"/><feConvolveMatrix in="filter1" order="1 1" divisor="1" kernelMatrix="1"/></filter>',
    );
    // margen = (0 + 2) px / 2 px por unidad + max(|3|, |-4|) = 5
    expect(fixRegionlessFilters(svg, 2)).toContain(
      'x="-5" y="-5" width="20" height="16"',
    );
  });

  it("strips a regionless filter that no sized use references", () => {
    const svg = wrap(
      '<g filter="url(#f4)"><path d="M0 0L5 5"/></g><filter id="f4" filterUnits="userSpaceOnUse"><feConvolveMatrix order="3 3" divisor="9" kernelMatrix="1"/></filter>',
    );
    const out = fixRegionlessFilters(svg, 2);
    expect(out).not.toContain("<filter");
    expect(out).not.toContain("filter=");
  });

  it("rasterizes a blurred use without dropping the blur", () => {
    const k = Array.from({ length: 25 }, () => "1").join(" ");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="20px" height="20px"><defs><g id="s"><path d="M0 0H10V10H0Z" fill="#000"/></g></defs><use xlink:href="#s" width="10" height="10" transform="translate(5, 5)" filter="url(#f5)"/><filter id="f5" filterUnits="userSpaceOnUse"><feConvolveMatrix in="SourceGraphic" order="5 5" divisor="25" kernelMatrix="${k}"/></filter></svg>`;
    const { png, width } = rasterize(svg, 1);
    expect(width).toBe(20);
    // sin el desenfoque el píxel (4, 10), justo fuera del cuadrado, sería transparente
    return import("sharp").then(async ({ default: sharp }) => {
      const { data } = await sharp(png)
        .raw()
        .toBuffer({ resolveWithObject: true });
      expect(data[(10 * 20 + 4) * 4 + 3]).toBeGreaterThan(0);
    });
  });
});
