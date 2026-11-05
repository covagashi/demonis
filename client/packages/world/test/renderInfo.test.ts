import { describe, expect, it } from "vitest";

import { isSoftwareRenderer, readRenderInfo } from "../src/renderInfo";

describe("renderInfo", () => {
  it("recognises software rasterizers", () => {
    for (const name of [
      "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)",
      "llvmpipe (LLVM 17.0.6, 256 bits)",
      "Mesa softpipe",
      "ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0)",
    ]) {
      expect(isSoftwareRenderer(name)).toBe(true);
    }
    for (const name of [
      "ANGLE (AMD, AMD Radeon Graphics (radeonsi, vangogh, LLVM 17.0.6), OpenGL 4.6)",
      "Intel(R) UHD Graphics 620",
      "Apple M1",
    ]) {
      expect(isSoftwareRenderer(name)).toBe(false);
    }
  });

  it("reads the unmasked renderer when the extension exists", () => {
    const gl = {
      RENDERER: 0x1f01,
      getExtension: (n: string) =>
        n === "WEBGL_debug_renderer_info"
          ? { UNMASKED_RENDERER_WEBGL: 0x9246 }
          : null,
      getParameter: (p: number) =>
        p === 0x9246 ? "llvmpipe (LLVM 17)" : "WebKit WebGL",
    };
    expect(readRenderInfo(gl)).toEqual({
      renderer: "llvmpipe (LLVM 17)",
      software: true,
    });
    expect(readRenderInfo({ ...gl, getExtension: () => null })).toEqual({
      renderer: "WebKit WebGL",
      software: false,
    });
    expect(readRenderInfo(undefined)).toBeNull();
  });
});
