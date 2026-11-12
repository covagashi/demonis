/**
 * Capturas de la Enciclopedia (sprint 27, T7) sobre el mundo en modo réplica, sin servidor. Mismo
 * reloj congelado y misma ventana de 1280×800 que `sprint27-plus-menu.spec.ts`.
 *
 * Escenario `fixtures/scenarios/sprint27-achievements.jsonl` (T1). La ventana se abre como el
 * usuario: menú «+» y «Enciclopedia». Los datos salen del `assets-out/demonis/` real:
 *
 * 1. `sprint27-bestiary-boss.png`: filtro «Jefe» (78 monstruos), página 3 y ficha de Glourséleste
 *    (id 4159), como `Demonis/docs/screenshots/encyclopedie.png`.
 * 2. `sprint27-bestiary-drops.png`: la misma ficha en la pestaña Drops (botín clásico y SmartLoot).
 * 3. `sprint27-encyclopedia-items.png`: clic en un drop; pestaña de su categoría con la ficha del
 *    objeto, sus efectos y «Lo sueltan».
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
  timeout: 30000,
} as const;
const CLOCK = 1_000_000;
const temps: string[] = [];

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

async function open(): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s27-enc-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${scenario}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: String(CLOCK) },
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

async function still(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
}

test("sprint27: encyclopedia bestiary boss, drops and items", async () => {
  test.setTimeout(180_000);
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    const plus = page.getByRole("button", { name: "Más funciones" });
    await expect(plus).toBeVisible({ timeout: 15000 });
    await plus.click();
    await page
      .getByRole("menu", { name: "Más funciones" })
      .getByRole("menuitem", { name: "Enciclopedia" })
      .click();
    const win = page.getByRole("dialog", { name: "Enciclopedia" });
    await expect(win).toBeVisible({ timeout: 15000 });

    // 1. Jefes, página 3, Glourséleste.
    await expect(win.getByTestId("monster-count")).toHaveText(
      "1457 / 1457 monstruos",
      { timeout: 15000 },
    );
    await win.getByRole("button", { name: "Jefe" }).click();
    await expect(win.getByTestId("monster-count")).toHaveText(
      "81 / 1457 monstruos",
    );
    const next = win.getByRole("button", { name: "Página siguiente" });
    // Página 4 desde el sprint 46: los nombres en español cambian el orden alfabético.
    await next.click();
    await next.click();
    await next.click();
    await expect(win.getByTestId("encyclopedia-page")).toHaveText("4 / 9");
    await win.getByRole("button", { name: /^Glourséleste/u }).click();
    await expect(
      win.getByRole("heading", { name: "Glourséleste", level: 3 }),
    ).toBeVisible({ timeout: 15000 });
    await expect(win.getByTestId("grade-text")).toContainText("Grado 1 / ");
    await expect
      .poll(() =>
        win
          .locator("img[src*='bestiary/portraits']")
          .evaluate(
            (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
          ),
      )
      .toBe(true);
    await still(page);
    await expect(page).toHaveScreenshot("sprint27-bestiary-boss.png", shot);

    // 2. Drops: botín clásico y SmartLoot con su contexto.
    await win.getByRole("tab", { name: "Drops" }).click();
    await expect(win.getByRole("region", { name: "SmartLoot" })).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint27-bestiary-drops.png", shot);

    // 3. Clic en un objeto: pestaña de su categoría con la ficha del objeto.
    await win
      .getByRole("region", { name: "Botín clásico" })
      .getByRole("button")
      .first()
      .click();
    const sheet = win.getByTestId("item-sheet");
    await expect(sheet).toBeVisible({ timeout: 15000 });
    await expect(sheet.getByRole("button").first()).toBeVisible({
      timeout: 15000,
    });
    await still(page);
    await expect(page).toHaveScreenshot(
      "sprint27-encyclopedia-items.png",
      shot,
    );
  } finally {
    await closeApp(launched);
  }
});
