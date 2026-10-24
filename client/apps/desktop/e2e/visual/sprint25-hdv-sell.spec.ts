/**
 * Capturas del mercadillo en modo venta y de «Mis ventas» (sprint 25, T7) sobre el mundo en modo
 * réplica, sin servidor. Mismo reloj congelado y misma ventana de 1280×800 que `sprint25-hdv.spec.ts`.
 *
 * Escenario `fixtures/scenarios/sprint25-hdv-sell.jsonl`: `sprint21-character.jsonl` hasta `GDD` y el
 * `As` con 84 436 kamas (los mismos registros que `sprint25-hdv.jsonl`), el `ECK10` y el `EL` con
 * cuatro ofertas propias de `golden/hdv/sell.jsonl` (Trigo x1, x10 y x100 y un Anillo del
 * Aventurero), y 35 s después un `YHV|1|…|0|ok|…|1|…` con 12 ventas sintéticas con el formato de
 * `golden/hdv/history.jsonl` (nombres de la base del servidor, en francés, codificados como
 * `URLEncoder`). La réplica no espera a los envíos del cliente: la prueba pulsa «Mis ventas»
 * (`reqId` 1) antes de que llegue la respuesta.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios/sprint25-hdv-sell.jsonl",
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
  const userData = mkdtempSync(join(tmpdir(), "dc-s25-hdv-sell-ud-"));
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
  await page.waitForTimeout(1500);
}

test("sprint25: hdv sell mode and sales history", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    const win = page.getByRole("dialog", {
      name: "Mercadillo (nivel máximo 2000)",
    });
    await expect(win).toBeVisible({ timeout: 15000 });
    await expect(
      win.getByText("Tus objetos en venta (4 de 400)"),
    ).toBeVisible();

    // Modo venta: Pan de Amakna, lote x10 a 2 450 kamas (tasa del 1 %: 24).
    const bag = win.getByRole("listbox", { name: "Tu bolsa" });
    await bag.getByRole("option", { name: /Pan de Amakna/u }).click();
    const form = win.getByRole("region", {
      name: "Poner a la venta Pan de Amakna",
    });
    await form.getByRole("combobox", { name: "Lote" }).selectOption("10");
    const price = form.getByLabel("Precio del lote");
    await price.fill("2450");
    await price.blur();
    await expect(win.getByTestId("hdv-tax")).toContainText("24 kamas (1 %)");
    await still(page);
    await expect(page).toHaveScreenshot("sprint25-hdv-sell.png", shot);

    // «Mis ventas»: la respuesta `YHV` llega a los 35 s del `ECK10`.
    await win.getByRole("button", { name: "Mis ventas" }).click();
    const history = page.getByRole("dialog", { name: "Mis ventas" });
    await expect(history).toBeVisible();
    await expect(history.getByRole("row")).toHaveCount(13, {
      timeout: 45000,
    });
    await still(page);
    await expect(page).toHaveScreenshot("sprint25-hdv-history.png", shot);
  } finally {
    await closeApp(launched);
  }
});
