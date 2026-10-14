import { describe, expect, it } from "vitest";

import type { Manifest } from "../../src/manifest/publish";
import {
  expandRootCanvas,
  normalizeFfdecHairlines,
  retargetCanvas,
} from "../../src/verify/ffdec-svg";
import { matchKnown } from "../../src/verify/known";
import { classifyCase, type OracleCategory } from "../../src/verify/oracle";
import { compareManifests } from "../../src/verify/repro";

const manifest = (files: Record<string, string>, sources = {}): Manifest => ({
  version: "v",
  pipelineVersion: "0",
  scales: [2],
  files,
  sources,
});

describe("verify: manifests", () => {
  it("equal manifests are identical", () => {
    const m = manifest({ "a.webp": "1", "b.json": "2" });
    expect(compareManifests(m, structuredClone(m)).identical).toBe(true);
  });

  it("reports changed and one-sided files", () => {
    const a = manifest({ "a.webp": "1", "b.json": "2", "only-a": "3" });
    const b = manifest({ "a.webp": "9", "b.json": "2", "only-b": "4" });
    const d = compareManifests(a, b);
    expect(d.identical).toBe(false);
    expect(d.changed).toEqual([{ path: "a.webp", a: "1", b: "9" }]);
    expect(d.onlyA).toEqual(["only-a"]);
    expect(d.onlyB).toEqual(["only-b"]);
  });

  it("different sources make the manifests differ", () => {
    const d = compareManifests(
      manifest({ x: "1" }, { "a.swf": "s1" }),
      manifest({ x: "1" }, { "a.swf": "s2" }),
    );
    expect(d.sourcesDiffer).toEqual(["a.swf"]);
    expect(d.identical).toBe(false);
  });
});

describe("verify: known issues", () => {
  const list = [
    { ruta: "sprites/9259", test: "9.2", motivo: "m", revisadoPor: "x" },
    { ruta: "tiles/o2*", test: "9.4", motivo: "m", revisadoPor: "x" },
  ];

  it("matches by exact path, by prefix up to a slash and by trailing star", () => {
    expect(matchKnown(list, "9.2", "sprites/9259")).toBeDefined();
    expect(matchKnown(list, "9.2", "sprites/9259/staticR/0")).toBeDefined();
    expect(matchKnown(list, "9.2", "sprites/92590/staticR/0")).toBeUndefined();
    expect(matchKnown(list, "9.4", "tiles/o2172_f1")).toBeDefined();
    expect(matchKnown(list, "9.4", "tiles/o3_f1")).toBeUndefined();
  });

  it("does not match across tests", () => {
    expect(matchKnown(list, "9.4", "sprites/9259")).toBeUndefined();
  });

  it("an entry with a rule only covers that rule", () => {
    const byRule = [
      {
        ruta: "sprites/2536",
        test: "9.4",
        motivo: "m",
        revisadoPor: "x",
        regla: "size",
      },
    ];
    expect(
      matchKnown(byRule, "9.4", "sprites/2536/p110", "size"),
    ).toBeDefined();
    expect(
      matchKnown(byRule, "9.4", "sprites/2536/f3", "origin"),
    ).toBeUndefined();
  });
});

describe("verify: ffdec svg", () => {
  const svg = `<?xml version="1.0"?>
<svg xmlns:xlink="http://www.w3.org/1999/xlink" height="41.5px" width="17.75px" xmlns="http://www.w3.org/2000/svg">
  <g transform="matrix(1.0, 0.0, 0.0, 1.0, 10.3, 38.5)">
    <use height="46" transform="matrix(0.9, 0.0, 0.0, 0.9, 0.0, 0.0)" width="19" xlink:href="#s0"/>
  </g>
  <defs>
    <g id="s0">
      <path d="M0 0L10 0" fill="none" stroke="#000" stroke-width="1.1111111111111112"/>
      <path d="M0 5L10 5" fill="none" stroke="#000" stroke-width="0.05"/>
      <path d="M0 9L10 9" fill="none" stroke="#000" stroke-width="3"/>
    </g>
  </defs>
</svg>`;

  it("brings FFDec hairlines (1 px of stage) and 1-twip lines to 1 px of the final image", () => {
    const out = normalizeFfdecHairlines(svg, 2);
    const widths = [...out.matchAll(/stroke-width="([\d.]+)"/g)].map((m) =>
      Number(m[1]),
    );
    // a escala 2 y con el envoltorio a 0,9: 0,5 px de escenario / 0,9 = 0,5556
    expect(widths[0]).toBeCloseTo(0.5 / 0.9, 3);
    expect(widths[1]).toBeCloseTo(0.5 / 0.9, 3);
    // un trazo grueso no se toca
    expect(widths[2]).toBe(3);
  });

  it("retargets the canvas and the origin of the symbol", () => {
    const out = retargetCanvas(svg, {
      width: 50,
      height: 60,
      originX: 20,
      originY: 30,
    });
    expect(out).toContain('width="50px"');
    expect(out).toContain('height="60px"');
    expect(out).toContain("matrix(1, 0, 0, 1, 20, 30)");
    expect(out).not.toContain("10.3");
  });

  it("expands the canvas of a root frame with a view box", () => {
    const root =
      '<svg height="400.0px" width="550.0px" xmlns="http://www.w3.org/2000/svg"><g/></svg>';
    const out = expandRootCanvas(root, 100);
    expect(out).toContain('viewBox="-100 -100 750 600"');
    expect(out).toContain('width="750px"');
    expect(out).toContain('height="600px"');
  });
});

describe("verify: oracle case status", () => {
  const known = [
    {
      ruta: "sprites/1003",
      test: "9.2",
      motivo: "m",
      revisadoPor: "r",
      ssimMin: 0.9,
    },
    { ruta: "tiles/g50", test: "9.2", motivo: "m", revisadoPor: "r" },
  ];
  const c = (category: OracleCategory, id: string, ssim: number) => ({
    category,
    id,
    ssim,
    windows: 10,
  });

  it("uses the threshold of the category", () => {
    expect(classifyCase(c("sprite", "sprites/9/a/0", 0.94), []).status).toBe(
      "ok",
    );
    expect(classifyCase(c("ground", "tiles/g1", 0.94), []).status).toBe("low");
    expect(classifyCase(c("ground", "tiles/g1", 0.97), []).status).toBe("ok");
  });

  it("a signed case below its ssimMin counts as unlisted", () => {
    expect(
      classifyCase(c("sprite", "sprites/1003/walkR/0", 0.91), known).status,
    ).toBe("known");
    const r = classifyCase(c("sprite", "sprites/1003/walkR/0", 0.85), known);
    expect(r.status).toBe("low");
    expect(r.note).toContain("mínimo firmado 0.9");
    expect(classifyCase(c("ground", "tiles/g50", 0.2), known).status).toBe(
      "known",
    );
  });
});
