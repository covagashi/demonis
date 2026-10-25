/**
 * Verificación visual de Frigost (sprint 29, T11): los seis mapas de «Mapas de Frigost para la
 * verificación» dibujados por el renderer del mundo desde `fixtures/maps/<id>.json`.
 *
 * - `<id>: regresión del renderer`: captura propia aprobada (`toHaveScreenshot`), detecta cambios.
 * - `<id>: SSIM contra el Flash`: compara con `fixtures/visual/flash/frigost/<id>.png` (captura del
 *   cliente Flash según `docs/visual-capture.md`, normalizada a 1484x864) con el umbral del sprint
 *   10 (0,97). Se salta en tiempo de ejecución, con motivo, si el fichero no existe (PENDIENTE: no
 *   hay cliente Flash en la máquina de T11).
 * - `20605: SSIM contra frigost.png de Demonis (informativo)`: la única referencia Flash
 *   disponible (`Demonis/docs/screenshots/frigost.png`, con UI completa y personaje); mide y
 *   anota el valor sin fallar.
 *
 * El `GDM` lleva el `bgID` de la tabla `maps` (0 en 20605 y 20620; el propio id en el resto).
 */

import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { serializeRecord } from "@dc/protocol";
import { fitStage } from "@dc/world";
import { expect, type Page, test } from "@playwright/test";

import { buildScenario } from "../../../../tools/bot/scripts/make-map-scenario";

import { closeApp, type Launched, launchApp } from "../harness";
import { ssim } from "../ssimHarness";
import {
  expectMapDrawn,
  hideHud,
  repoRoot,
  requireAssets,
} from "../worldHarness";

/** Umbral SSIM del sprint 10 (categorías distintas de sprite). */
const SSIM_THRESHOLD = 0.97;
const OUT_W = 1484;
const OUT_H = 864;
/** Referencia Flash de Demonis: 2560x1397, mapa en (756, 20) con 1804x1050. */
/** `DC_DEMONIS_FRIGOST` la cambia (p. ej. desde un worktree, donde `../Demonis` no existe). */
const DEMONIS_SHOT =
  process.env.DC_DEMONIS_FRIGOST ??
  resolve(repoRoot, "../Demonis/docs/screenshots/frigost.png");
const DEMONIS_CROP = { left: 756, top: 20, width: 1804, height: 1050 };

const MAPS: ReadonlyArray<{ id: number; bg: number; what: string }> = [
  { id: 20605, bg: 0, what: "zaap de La Bourgade" },
  { id: 20620, bg: 0, what: "inicio de misiones" },
  { id: 21605, bg: 21605, what: "inicio de misiones, fondo Frigost" },
  { id: 21826, bg: 21826, what: ".fouiller del Bastión" },
  { id: 21900, bg: 21900, what: "fondo especial 21900" },
  { id: 20694, bg: 20694, what: "fondo especial 20694" },
];

interface Sharp {
  (input: Buffer | string): Sharp;
  extract(r: object): Sharp;
  resize(w: number, h: number, o: object): Sharp;
  ensureAlpha(): Sharp;
  raw(): Sharp;
  toBuffer(o: { resolveWithObject: true }): Promise<{ data: Buffer }>;
}
const sharp = createRequire(resolve(repoRoot, "tools/pipeline/package.json"))(
  "sharp",
) as Sharp;

const temps: string[] = [];
test.afterEach(() => {
  for (const dir of temps.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

async function open(id: number, bg: number): Promise<Launched> {
  requireAssets();
  const map = JSON.parse(
    readFileSync(resolve(repoRoot, `fixtures/maps/${id}.json`), "utf8"),
  );
  const records = buildScenario(map, {
    backgroundId: bg,
    gdf: [],
    animated: 0,
  });
  const dir = mkdtempSync(join(tmpdir(), "s29_t11-"));
  temps.push(dir);
  const file = join(dir, `map-${id}.jsonl`);
  writeFileSync(file, `${records.map(serializeRecord).join("\n")}\n`, "utf8");
  const userData = mkdtempSync(join(tmpdir(), "s29_t11-user-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${file}`, `--dc-user-data=${userData}`],
    { NODE_ENV: "test" },
  );
  await expect(async () => {
    await launched.app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      win?.unmaximize();
      win?.setContentSize(1280, 800);
    });
    const size = await launched.page.evaluate(() => [innerWidth, innerHeight]);
    expect(size).toEqual([1280, 800]);
  }).toPass({ timeout: 10000 });
  await launched.page.emulateMedia({ reducedMotion: "reduce" });
  await expectMapDrawn(launched.page);
  await hideHud(launched.page);
  await launched.page.evaluate(() => document.fonts.ready);
  await launched.page.mouse.move(0, 0);
  await launched.page.waitForLoadState("networkidle");
  await launched.page.waitForTimeout(1500);
  return launched;
}

/** RGBA crudo de 1484x864 del escenario (742x432 del Flash, sin las bandas del lienzo) de nuestro renderer. */
async function ours(page: Page): Promise<Buffer> {
  const box = await page.locator(".world-canvas").boundingBox();
  if (box === null) throw new Error("sin lienzo");
  const fit = fitStage(box.width, box.height);
  const png = await page.screenshot({
    clip: {
      x: box.x + fit.originX,
      y: box.y + fit.originY,
      width: 742 * fit.scale,
      height: 432 * fit.scale,
    },
  });
  const { data } = await sharp(png)
    .resize(OUT_W, OUT_H, { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return data;
}

async function flash(
  file: string,
  crop?: typeof DEMONIS_CROP,
): Promise<Buffer> {
  let img = sharp(file);
  if (crop !== undefined) img = img.extract(crop);
  const { data } = await img
    .resize(OUT_W, OUT_H, { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return data;
}

for (const { id, bg, what } of MAPS) {
  test(`sprint29-frigost ${id}: regresión del renderer (${what})`, async () => {
    test.setTimeout(120000);
    let launched: Launched | undefined;
    try {
      launched = await open(id, bg);
      await expect(launched.page.locator(".world-host")).toHaveScreenshot(
        `frigost-${id}.png`,
        { maxDiffPixelRatio: 0.01, animations: "disabled", caret: "hide" },
      );
    } finally {
      await closeApp(launched);
    }
  });

  const flashFile = resolve(
    repoRoot,
    `fixtures/visual/flash/frigost/${id}.png`,
  );
  test(`sprint29-frigost ${id}: SSIM contra el Flash`, async () => {
    test.setTimeout(120000);
    test.skip(
      !existsSync(flashFile),
      `PENDIENTE: falta fixtures/visual/flash/frigost/${id}.png (captura del cliente Flash, docs/visual-capture.md)`,
    );
    let launched: Launched | undefined;
    try {
      launched = await open(id, bg);
      const a = await ours(launched.page);
      const b = await flash(flashFile);
      const r = ssim(a, b, OUT_W, OUT_H);
      console.log(
        `[ssim] ${id} flash=${r.mean.toFixed(4)} min=${r.min.toFixed(4)}`,
      );
      expect(r.mean).toBeGreaterThanOrEqual(SSIM_THRESHOLD);
    } finally {
      await closeApp(launched);
    }
  });
}

test("sprint29-frigost 20605: SSIM contra frigost.png de Demonis (informativo)", async () => {
  test.setTimeout(120000);
  test.skip(
    !existsSync(DEMONIS_SHOT),
    "falta Demonis/docs/screenshots/frigost.png (Demonis/ está fuera de git)",
  );
  let launched: Launched | undefined;
  try {
    launched = await open(20605, 0);
    const a = await ours(launched.page);
    const b = await flash(DEMONIS_SHOT, DEMONIS_CROP);
    const r = ssim(a, b, OUT_W, OUT_H);
    // Sin fallar: la captura trae nombre del mapa, coordenadas, el personaje y las barras de borde.
    console.log(
      `[ssim] 20605 demonis-frigost.png=${r.mean.toFixed(4)} min=${r.min.toFixed(4)} ventanas=${r.windows} umbral=${SSIM_THRESHOLD}`,
    );
    test.info().annotations.push({
      type: "ssim",
      description: `20605 vs Demonis frigost.png: ${r.mean.toFixed(4)} (umbral ${SSIM_THRESHOLD}, informativo)`,
    });
    expect(r.mean).toBeGreaterThan(0);
  } finally {
    await closeApp(launched);
  }
});
