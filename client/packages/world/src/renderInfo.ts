/**
 * Qué dibuja el mundo (sprint 38, T3): el nombre del rasterizador de WebGL y si es por software.
 * Sin GPU, el navegador cae a SwiftShader (Chromium), llvmpipe o softpipe (Mesa, Linux y Firefox)
 * o «Microsoft Basic Render Driver» (Windows sin controlador): el juego se mueve a pocos fps y
 * conviene avisar.
 */

export interface RenderInfo {
  /** `UNMASKED_RENDERER_WEBGL` si el navegador lo da; si no, `RENDERER`. */
  readonly renderer: string;
  readonly software: boolean;
}

const SOFTWARE_RE =
  /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic|lavapipe/i;

export function isSoftwareRenderer(name: string): boolean {
  return SOFTWARE_RE.test(name);
}

/** Lo que se usa de un contexto WebGL. */
interface GlLike {
  readonly RENDERER: number;
  getExtension(name: string): unknown;
  getParameter(p: number): unknown;
}

export function readRenderInfo(
  gl: GlLike | undefined | null,
): RenderInfo | null {
  if (gl === undefined || gl === null) return null;
  const ext = gl.getExtension("WEBGL_debug_renderer_info") as {
    UNMASKED_RENDERER_WEBGL: number;
  } | null;
  const raw = gl.getParameter(
    ext === null ? gl.RENDERER : ext.UNMASKED_RENDERER_WEBGL,
  );
  const renderer = typeof raw === "string" ? raw : "";
  return { renderer, software: isSoftwareRenderer(renderer) };
}
