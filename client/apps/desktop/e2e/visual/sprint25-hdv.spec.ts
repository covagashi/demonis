/**
 * Capturas del mercadillo en modo compra (sprint 25, T6) sobre el mundo en modo réplica, sin
 * servidor. Mismo reloj congelado y misma ventana de 1280×800 que `sprint24-zaap.spec.ts`.
 *
 * Escenario `fixtures/scenarios/sprint25-hdv.jsonl`: `sprint21-character.jsonl` hasta `GDD`, un
 * `As` con 84 436 kamas (las de la maqueta), y `ECK11`, `EHL9`, `EHl2475`, `EHP2475` e
 * `YIS|1|…|2475` de los goldens `fixtures/golden/hdv/` (`buy-browse.jsonl` e `itemset.jsonl`),
 * más tres `EHm+` sintéticos con el formato Java (no hay golden de compra). Las ofertas llegan
 * 12 s después de `GDD`: antes, la prueba elige el modelo (`hdvSelect`), porque el reducer solo
 * acepta el `EHl` del modelo seleccionado y la réplica no espera a los envíos del cliente.
 *
 * T7: 30 s después de las ofertas llega `YHM|2|…|M|ok|…` (7 días, cubetas diarias sintéticas con el
 * formato de `golden/hdv/market.jsonl`). Es la respuesta a la consulta que manda «Estadísticas» con el
 * periodo y el origen por defecto (7 días, ambos): `reqId` 2, porque el 1 es el `YIS` de `hdvSelect`.
 * La prueba pulsa «Estadísticas» antes de que llegue y saca `sprint25-hdv-stats.png`.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios/sprint25-hdv.jsonl",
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
  const userData = mkdtempSync(join(tmpdir(), "dc-s25-hdv-ud-"));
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

test("sprint25: hdv buy, set, filters and stats", async () => {
  test.setTimeout(150_000);
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    const win = page.getByRole("dialog", {
      name: "Mercadillo (nivel máximo 2000)",
    });
    await expect(win).toBeVisible({ timeout: 15000 });
    const list = win.getByRole("listbox", { name: "Objetos de la categoría" });
    const model = list.getByRole("option", { name: /Anillo del Aventurero/u });
    await expect(model).toBeVisible({ timeout: 15000 });
    await model.click();
    // Las ofertas, el precio medio y la panoplia llegan a los 12 s de `GDD`.
    const sheet = win.getByRole("region", {
      name: "Ficha de Anillo del Aventurero",
    });
    await expect(sheet.getByText("4 860")).toBeVisible({
      timeout: 30000,
    });
    await expect(
      sheet.getByRole("row").filter({ hasText: "120 000" }),
    ).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint25-hdv-buy.png", shot);

    await sheet.getByRole("tab", { name: "Panoplia" }).click();
    await expect(sheet.getByText("Set del Joven Aventurero")).toBeVisible();
    await expect(sheet.getByText("Piezas equipadas: 1 de 6")).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint25-hdv-set.png", shot);

    // Filtros: fuerza de 2 a 5, agilidad (mínimo 1) y nivel hasta 60. No se manda nada.
    await sheet.getByRole("tab", { name: "Efectos" }).click();
    const add = win.getByRole("combobox", {
      name: "Añadir un efecto a Características principales",
    });
    await add.selectOption({ label: "Fuerza" });
    await add.selectOption({ label: "Agilidad" });
    const min = win.getByLabel("Mínimo de Fuerza");
    await min.fill("2");
    await min.blur();
    const max = win.getByLabel("Máximo de Fuerza");
    await max.fill("5");
    await max.blur();
    const levelMax = win.getByLabel("Nivel máximo");
    await levelMax.fill("60");
    await levelMax.blur();
    await win
      .getByRole("button", { name: "Características secundarias" })
      .click();
    await expect(list.getByRole("option").first()).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint25-hdv-filters.png", shot);

    // T7: «Estadísticas» del modelo seleccionado (7 días, ambos orígenes).
    await win.getByRole("button", { name: "Estadísticas" }).click();
    const stats = page.getByRole("dialog", { name: "Estadísticas" });
    await expect(stats).toBeVisible();
    await expect(
      stats.getByRole("img", {
        name: "Unidades vendidas y precio medio por día",
      }),
    ).toBeVisible({ timeout: 45000 });
    await expect(stats.getByText("Vendidos: 30")).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint25-hdv-stats.png", shot);
  } finally {
    await closeApp(launched);
  }
});
