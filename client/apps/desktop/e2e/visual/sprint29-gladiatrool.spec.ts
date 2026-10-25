/**
 * Capturas de la ventana Gladiatrool (sprint 29, T10) sobre el mundo en modo réplica, sin
 * servidor. Mismo reloj congelado y misma ventana de 1280×800 que `sprint28-prestige.spec.ts`.
 *
 * Réplica de `fixtures/scenarios/sprint29-gladiatrool.jsonl` (T1, grabado): reconexión con la
 * partida en SHOP (revisión 7, 5 monedas, 6 ofertas). El `YGS` llega con `run` activo, así que la
 * ventana se abre sola (regla de apertura de T10).
 *
 * - `sprint29-gladia-run.png`: pestaña «Mi partida».
 * - `sprint29-gladia-shop.png`: pestaña «Tienda», subpestaña Características.
 * - `sprint29-gladia-awaiting.png`: tras «Comprar» en la réplica, que no responde: velo de
 *   «Confirmando con el servidor…».
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios/sprint29-gladiatrool.jsonl",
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
  const userData = mkdtempSync(join(tmpdir(), "dc-s29-gladia-ud-"));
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
  await page.mouse.move(0, 0);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1200);
}

/** La ventana se abre sola con el `YGS` de partida activa. */
async function gladia(page: Page) {
  const win = page.getByRole("dialog", { name: "Gladiatrool" });
  await expect(win).toBeVisible({ timeout: 20000 });
  await expect(win.locator('[data-part="phase"]')).toHaveText("Tienda");
  return win;
}

test("sprint29: gladiatrool run tab", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    const win = await gladia(page);
    await expect(win.locator('[data-part="room"]')).toHaveText("Sala 1 / 10");
    await expect(win.locator("[data-spell]")).toHaveCount(15);
    await still(page);
    await expect(page).toHaveScreenshot("sprint29-gladia-run.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint29: gladiatrool shop tab", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    const win = await gladia(page);
    await win.getByRole("tab", { name: "Tienda" }).click();
    await expect(win.locator("[data-offer]")).toHaveCount(3);
    await still(page);
    await expect(page).toHaveScreenshot("sprint29-gladia-shop.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint29: gladiatrool awaiting veil", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    const win = await gladia(page);
    await win.getByRole("tab", { name: "Tienda" }).click();
    await win
      .getByRole("article", { name: "Tónico Fortis" })
      .getByRole("button", { name: "Comprar" })
      .click();
    await expect(win.getByText("Confirmando con el servidor…")).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint29-gladia-awaiting.png", shot);
  } finally {
    await closeApp(launched);
  }
});
