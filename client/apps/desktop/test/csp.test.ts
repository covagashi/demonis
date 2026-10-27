import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  DEV_CSP,
  devCspPlugin,
  relaxCspForDev,
  T4_CSP,
} from "../electron.vite.csp";

const indexHtml = readFileSync(
  new URL("../src/renderer/index.html", import.meta.url),
  "utf8",
);

describe("csp", () => {
  it("dev csp allows react refresh preamble", () => {
    const html = `<meta http-equiv="Content-Security-Policy" content="${T4_CSP}" />`;
    const out = relaxCspForDev(html);
    expect(out).toBe(
      `<meta http-equiv="Content-Security-Policy" content="${DEV_CSP}" />`,
    );
    expect(out).toContain("script-src 'self' 'unsafe-inline'");
    expect(out).toContain("ws://localhost:*");
    expect(out).toContain("http://localhost:*");
    expect(out).toContain("connect-src 'self' dca: ws://localhost:*");
    expect(out).toContain("worker-src 'self' blob:");
  });

  it("build csp is exactly the T4 policy", () => {
    expect(devCspPlugin().apply).toBe("serve");
    expect(indexHtml).toContain(`content="${T4_CSP}"`);
    expect(indexHtml).not.toContain("unsafe-inline");
  });

  it("csp lets pixi load textures from dca without eval", () => {
    // Sprint 12 T7: sin `worker-src` la carga de Pixi se cuelga sin error.
    expect(T4_CSP).toContain("worker-src 'self' blob:");
    expect(T4_CSP).toContain("connect-src 'self' dca:");
    // Sprint 30 T2: audio por `fetch` (efectos) y por `<audio>` (música).
    for (const csp of [T4_CSP, DEV_CSP, indexHtml]) {
      expect(csp).toContain("media-src 'self' dca:");
    }
    expect(T4_CSP).toContain("img-src 'self' data: dca:");
    for (const csp of [T4_CSP, DEV_CSP, indexHtml]) {
      expect(csp).not.toContain("unsafe-eval");
    }
    // Ni siquiera la CSP de desarrollo abre `script-src` a nada más que lo del preámbulo.
    expect(DEV_CSP).not.toContain("script-src *");
  });
});
