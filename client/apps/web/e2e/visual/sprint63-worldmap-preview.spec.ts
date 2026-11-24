/**
 * Sprint 63 (T7): el mapa del mundo pinta la imagen pequeña de cada mapa, como el Flash
 * (`clips/maps/0.swf`, 40 × 23 px por mapa a zoom 100, etapa `worldmap-tiles`), y al pasar el
 * ratón por un mapa sale encima el aviso «x, y» (`MapNavigator.refreshMapTooltip`). A zoom 25 o
 * menos se pinta la vista de conjunto. Mismo escenario que `sprint24-worldmap.spec.ts` (Astrub,
 * 4,-19, modo réplica, sin servidor).
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios/sprint21-character.jsonl",
);
const shot = {
  maxDiffPixelRatio: 0.01,
  animations: "disabled",
  caret: "hide",
} as const;
const temps: string[] = [];

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

async function open(): Promise<Launched> {
  requireAssets();
  const dir = mkdtempSync(join(tmpdir(), "dc-s63-worldmap-"));
  temps.push(dir);
  const text = readFileSync(scenario, "utf8").replace(
    /GDM\|10298\|/gu,
    "GDM|7411|",
  );
  expect(text).toContain("GDM|7411|");
  const file = join(dir, "worldmap.jsonl");
  writeFileSync(file, text, "utf8");
  const launched = await launchApp(
    [`--replay=${file}`, `--dc-user-data=${join(dir, "ud")}`],
    { DC_TEST_CLOCK: "1000000" },
  );
  await expect(async () => {
    await launched.page.setViewportSize({ width: 1280, height: 800 });
    const size = await launched.page.evaluate(() => [innerWidth, innerHeight]);
    expect(size).toEqual([1280, 800]);
  }).toPass({ timeout: 10000 });
  await launched.page.emulateMedia({ reducedMotion: "reduce" });
  await expectMapDrawn(launched.page);
  await launched.page.evaluate(() => document.fonts.ready);
  return launched;
}

/** Punto de la página en el centro del mapa `(x, y)` con la cámara del lienzo. */
async function pointOf(
  page: Page,
  x: number,
  y: number,
): Promise<{ x: number; y: number }> {
  const canvas = page.getByTestId("worldmap-canvas");
  const box = await canvas.boundingBox();
  const [cx, cy] = ((await canvas.getAttribute("data-center")) ?? "0,0")
    .split(",")
    .map(Number);
  if (box === null || cx === undefined || cy === undefined)
    throw new Error("sin lienzo");
  const k = Number(await canvas.getAttribute("data-zoom")) * (box.width / 776);
  const w = Number(await canvas.getAttribute("data-cell-w")) * k;
  const h = Number(await canvas.getAttribute("data-cell-h")) * k;
  return {
    x: box.x + box.width / 2 + (x - cx) * w,
    y: box.y + box.height / 2 + (y - cy) * h,
  };
}

test("sprint63: world map shows each map picture and the x, y tooltip on hover", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    await page.keyboard.press("m");
    const win = page.getByRole("dialog", { name: "Mapa del mundo" });
    const canvas = win.getByTestId("worldmap-canvas");
    await expect(canvas).toBeVisible({ timeout: 15000 });
    // Abre a zoom 50 centrado en Astrub con las piezas del continente cargadas.
    await expect(win.getByRole("status", { name: "Zoom" })).toHaveText("50 %");
    await expect(canvas).toHaveAttribute("data-center", "4,-19");
    await expect
      .poll(async () => Number(await canvas.getAttribute("data-tiles")), {
        timeout: 15000,
      })
      .toBeGreaterThanOrEqual(2);
    const p = await pointOf(page, 5, -18);
    await page.mouse.move(p.x, p.y);
    const tip = win.getByTestId("worldmap-tooltip");
    await expect(tip).toHaveText(/^5, -18/u);
    // El aviso queda encima de la casilla: su borde de abajo, sobre el centro del mapa.
    const tipBox = await tip.boundingBox();
    expect(tipBox).not.toBeNull();
    if (tipBox !== null) {
      expect(tipBox.y + tipBox.height).toBeLessThan(p.y);
      expect(Math.abs(tipBox.x - p.x)).toBeLessThan(40);
    }
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(800);
    await expect(win).toHaveScreenshot("sprint63-worldmap-preview.png", shot);

    // Zoom 10: la vista de conjunto entera (una sola imagen).
    for (let i = 0; i < 4; i++)
      await win.getByRole("button", { name: "Alejar" }).click();
    await expect(win.getByRole("status", { name: "Zoom" })).toHaveText("10 %");
    await expect
      .poll(async () => Number(await canvas.getAttribute("data-tiles")), {
        timeout: 15000,
      })
      .toBe(1);
  } finally {
    await closeApp(launched);
  }
});
