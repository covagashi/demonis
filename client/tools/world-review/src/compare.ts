/**
 * Página de comparación de T8 (sprint 12): carga la captura del cliente Flash y la del cliente
 * nuevo (las dos de 1484x864), pinta del mismo color los rectángulos enmascarados de
 * `fixtures/visual/known-diffs.json` y cuenta los píxeles distintos con `pixelmatch`
 * (`threshold` 0.15). Deja el resultado y la imagen de diferencias en `window.__compare`.
 *
 * Parámetros: `ref=<url>`, `ours=<url>`, `masks=<x,y,w,h;...>`, `threshold=<n>`.
 */

import pixelmatch from "pixelmatch";

interface CompareResult {
  done: boolean;
  error?: string;
  width?: number;
  height?: number;
  diffPixels?: number;
  comparedPixels?: number;
  diffDataUrl?: string;
}

declare global {
  interface Window {
    __compare: CompareResult;
  }
}

const result: CompareResult = { done: false };
window.__compare = result;

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`no se pudo cargar ${url}`));
    img.src = url;
  });
}

function pixels(
  img: HTMLImageElement,
  masks: number[][],
): { data: Uint8ClampedArray; width: number; height: number } {
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (ctx === null) throw new Error("sin contexto 2d");
  ctx.drawImage(img, 0, 0);
  // Las zonas enmascaradas quedan iguales en las dos imágenes (magenta opaco).
  ctx.fillStyle = "#ff00ff";
  for (const [x, y, w, h] of masks)
    ctx.fillRect(x ?? 0, y ?? 0, w ?? 0, h ?? 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  return { data, width: canvas.width, height: canvas.height };
}

async function run(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const masks = (params.get("masks") ?? "")
    .split(";")
    .filter((m) => m !== "")
    .map((m) => m.split(",").map(Number));
  const threshold = Number(params.get("threshold") ?? "0.15");
  const [ref, ours] = await Promise.all([
    loadImage(params.get("ref") ?? ""),
    loadImage(params.get("ours") ?? ""),
  ]);
  const a = pixels(ref, masks);
  const b = pixels(ours, masks);
  if (a.width !== b.width || a.height !== b.height) {
    throw new Error(
      `tamaños distintos: Flash ${a.width}x${a.height}, nuevo ${b.width}x${b.height}`,
    );
  }
  const out = new Uint8ClampedArray(a.data.length);
  const diffPixels = pixelmatch(a.data, b.data, out, a.width, a.height, {
    threshold,
  });
  // Píxeles enmascarados sin contar dos veces los solapes ni lo que cae fuera de la imagen.
  const masked = new Uint8Array(a.width * a.height);
  for (const [x = 0, y = 0, w = 0, h = 0] of masks) {
    for (let py = Math.max(0, y); py < Math.min(a.height, y + h); py++) {
      masked.fill(
        1,
        py * a.width + Math.max(0, x),
        py * a.width + Math.min(a.width, x + w),
      );
    }
  }
  const maskedPixels = masked.reduce((sum, v) => sum + v, 0);
  const canvas = document.createElement("canvas");
  canvas.width = a.width;
  canvas.height = a.height;
  const ctx = canvas.getContext("2d");
  if (ctx === null) throw new Error("sin contexto 2d");
  ctx.putImageData(new ImageData(out, a.width, a.height), 0, 0);
  result.width = a.width;
  result.height = a.height;
  result.diffPixels = diffPixels;
  result.comparedPixels = a.width * a.height - maskedPixels;
  result.diffDataUrl = canvas.toDataURL("image/png");
}

run()
  .catch((error: unknown) => {
    result.error = error instanceof Error ? error.message : String(error);
  })
  .finally(() => {
    result.done = true;
  });
