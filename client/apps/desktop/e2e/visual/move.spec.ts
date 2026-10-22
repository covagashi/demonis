/**
 * Capturas del movimiento y del menú de objetos (sprint 14, T5) en modo réplica, sin servidor.
 * El reloj de la sesión va congelado (`DC_TEST_CLOCK`): todos los movimientos empiezan en ese
 * instante y la página fija cuánto han avanzado con `window.__dcWorldAdvance`, así que cada
 * fotograma es el mismo en todas las ejecuciones. Con el reloj congelado la app también para las
 * animaciones del mundo (frame inicial de cada pose).
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import {
  cellPoint,
  expectMapDrawn,
  hideHud,
  requireAssets,
} from "../worldHarness";

const scenarios = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios",
);
const shot = {
  maxDiffPixelRatio: 0.01,
  animations: "disabled",
  caret: "hide",
} as const;
/** Instante (ms) en que se congela el reloj de la sesión. */
const CLOCK = 1_000_000;
const temps: string[] = [];

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

async function open(scenario: string): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-move-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${join(scenarios, scenario)}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: String(CLOCK) },
  );
  // El gestor de ventanas puede ajustar el tamaño: se insiste hasta que la página mide 1280×800.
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
  return launched;
}

/** Fija el avance (ms desde el inicio de los movimientos) y espera a que se pinte. */
async function advance(page: Page, ms: number): Promise<void> {
  await page.evaluate((value) => {
    (window as unknown as { __dcWorldAdvance: number }).__dcWorldAdvance =
      value;
  }, ms);
}

async function still(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  // Los actores y sus animaciones cargan en segundo plano.
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
}

const hostShot = (page: Page) => page.locator(".world-host");

test("move: zaap menu with two enabled entries", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open("move-showcase.jsonl");
    const { page } = launched;
    // Todo ha llegado ya a su celda final.
    await advance(page, 60_000);
    await still(page);
    const zaap = await cellPoint(page, 297, 15, 17, 7, 40);
    await page.mouse.click(zaap.x, zaap.y);
    const menu = page.getByTestId("world-popup-menu");
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("menuitem")).toHaveCount(2);
    await expect(menu.getByText("Zaap")).toBeVisible();
    await expect(
      menu.getByRole("menuitem", { name: "Utilizar" }),
    ).toBeEnabled();
    await page.mouse.move(0, 0);
    await expect(hostShot(page)).toHaveScreenshot("move-menu-zaap.png", shot);
    // Esc cierra el menú.
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
  } finally {
    await closeApp(launched);
  }
});

test("move: menu of a resource without tool shows every entry disabled", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open("move-resource.jsonl");
    const { page } = launched;
    await still(page);
    // Plata (gfx 7526) en la celda 164 del mapa 4.
    const ore = await cellPoint(page, 164, 15, 17, 7, 25);
    await page.mouse.click(ore.x, ore.y);
    const menu = page.getByTestId("world-popup-menu");
    await expect(menu).toBeVisible();
    const items = menu.getByRole("menuitem");
    await expect(items).toHaveCount(1);
    await expect(items.first()).toHaveAttribute("aria-disabled", "true");
    await expect(items.first()).toHaveAttribute(
      "title",
      "Necesitas la herramienta de este oficio.",
    );
    await page.mouse.move(0, 0);
    await expect(hostShot(page)).toHaveScreenshot(
      "move-menu-disabled.png",
      shot,
    );
  } finally {
    await closeApp(launched);
  }
});

test("move: walk frames of 400 to 457 at 0, 288 and 576 ms", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open("move-showcase.jsonl");
    const { page } = launched;
    // Los `GA` ya llegaron (la réplica manda todo en medio segundo); el reloj del mundo no avanza.
    await advance(page, 0);
    await still(page);
    for (const ms of [0, 288, 576]) {
      await advance(page, ms);
      await still(page);
      await expect(hostShot(page)).toHaveScreenshot(
        `move-walk-${ms}.png`,
        shot,
      );
    }
  } finally {
    await closeApp(launched);
  }
});
