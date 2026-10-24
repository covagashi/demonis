/**
 * Captura del menú «+» del banner (sprint 27, T8) sobre el mundo en modo réplica, sin servidor.
 * Mismo reloj congelado y misma ventana de 1280×800 que `sprint26-fm.spec.ts`.
 *
 * Escenario `fixtures/scenarios/sprint27-achievements.jsonl` (T1): `ZHA|N|38|11` tras entrar en el
 * mapa, así que Logros lleva la insignia «11». La prueba abre el menú y pasa el ratón por
 * «Doble clase» para enseñar su tooltip.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios/sprint27-achievements.jsonl",
);
const shot = {
  maxDiffPixelRatio: 0.01,
  animations: "disabled",
  caret: "hide",
} as const;
const CLOCK = 1_000_000;
const temps: string[] = [];

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

async function open(): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s27-plus-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${scenario}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: String(CLOCK) },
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
  await launched.page.evaluate(() => document.fonts.ready);
  return launched;
}

async function still(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
}

test("sprint27: plus menu open with claimable badge", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    const plus = page.getByRole("button", { name: "Más funciones" });
    await expect(plus).toBeVisible({ timeout: 15000 });
    // `ZHA|N|38|11`: punto rojo sobre el botón antes de abrir.
    await expect(plus.locator('[data-part="claimable-dot"]')).toBeVisible({
      timeout: 15000,
    });
    await plus.click();
    const menu = page.getByRole("menu", { name: "Más funciones" });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("menuitem")).toHaveCount(4);
    await expect(menu.locator('[data-part="claimable"]')).toHaveText("11");
    await menu.getByRole("menuitem", { name: "Doble clase" }).hover();
    await expect(page.getByText("Disponible en el sprint 28")).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint27-plus-menu.png", shot);
  } finally {
    await closeApp(launched);
  }
});
