/**
 * Sprint 54 (T1): el mundo ocupa el lienzo entero de 1280×800. El escenario de 742×432 se ajusta por
 * el ancho y las franjas de arriba y abajo llevan la copia desenfocada del mapa en lugar de negro;
 * la entrada sigue la cámara nueva (las celdas de los bordes caen donde dice la cuenta del Flash y
 * el hover del zaap sigue funcionando).
 */
import { expect, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "./harness";
import {
  canvasCursor,
  cellPoint,
  cleanTempDirs,
  expectMapDrawn,
  hideHud,
  meanLuma,
  reportShot,
  requireAssets,
  scenario7411,
} from "./worldHarness";

test.afterEach(cleanTempDirs);

/** Celdas de los cuatro bordes del mapa 15x17 (primera y última fila, primera y última columna). */
const EDGE_CELLS = [7, 14, 450, 464] as const;

test("sprint54: world fills 1280x800 with blurred bands and edge cells", async () => {
  requireAssets();
  let launched: Launched | undefined;
  try {
    launched = await launchApp(
      [`--replay=${scenario7411}`, "--replay-speed=0"],
      { NODE_ENV: "test" },
    );
    const { page } = launched;
    await expect(async () => {
      await page.setViewportSize({ width: 1280, height: 800 });
      const size = await page.evaluate(() => [innerWidth, innerHeight]);
      expect(size).toEqual([1280, 800]);
    }).toPass({ timeout: 10000 });
    await expectMapDrawn(page);
    await page.waitForFunction(() => window.__dcTest !== undefined);
    await hideHud(page);
    await page.waitForTimeout(500);
    await reportShot(page, "t1-mundo-1280x800", "sprint-54");

    const box = await page.locator(".world-canvas").boundingBox();
    expect(box).not.toBeNull();
    expect(Math.round(box?.width ?? 0)).toBe(1280);
    expect(Math.round(box?.height ?? 0)).toBe(800);

    // Franjas: 742x432 a 1280 de ancho deja unos 27 px arriba y abajo; ya no son negras.
    await expect
      .poll(async () =>
        meanLuma(
          page,
          await page.screenshot({
            clip: { x: 0, y: 0, width: 1280, height: 20 },
          }),
        ),
      )
      .toBeGreaterThan(25);
    const bottom = await meanLuma(
      page,
      await page.screenshot({
        clip: { x: 0, y: 780, width: 1280, height: 20 },
      }),
    );
    expect(bottom).toBeGreaterThan(25);

    // Las celdas de los bordes: la vista y la cuenta del Flash coinciden y caen dentro del lienzo.
    for (const cell of EDGE_CELLS) {
      const view = await page.evaluate(
        (c) => window.__dcTest?.cellToPage(c) ?? null,
        cell,
      );
      expect(view).not.toBeNull();
      const flash = await cellPoint(page, cell, 15, 17, 7, 0);
      expect(Math.abs((view?.x ?? 0) - flash.x)).toBeLessThan(1.5);
      expect(view?.x ?? -1).toBeGreaterThanOrEqual(0);
      expect(view?.x ?? 1281).toBeLessThanOrEqual(1280);
      expect(view?.y ?? -1).toBeGreaterThanOrEqual(0);
      expect(view?.y ?? 801).toBeLessThanOrEqual(800);
    }

    // Entrada con la cámara nueva: el zaap (celda 297) sigue dando el cursor de objeto.
    const empty = await cellPoint(page, 250, 15, 17, 7, 0);
    const zaap = await cellPoint(page, 297, 15, 17, 7, 40);
    await page.mouse.move(empty.x, empty.y);
    await expect.poll(() => canvasCursor(page)).not.toBe("pointer");
    await page.mouse.move(zaap.x, zaap.y, { steps: 4 });
    await expect.poll(() => canvasCursor(page)).toBe("pointer");
  } finally {
    await closeApp(launched);
  }
});
