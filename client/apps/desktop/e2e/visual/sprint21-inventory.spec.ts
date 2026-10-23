/**
 * Captura del panel Inventario (sprint 21, T6) montado sobre el mundo en modo réplica, sin servidor,
 * con `fixtures/scenarios/sprint21-character.jsonl` (el Dcuno del servidor local con su equipo y
 * su mochila). Mismo reloj congelado y misma ventana de 1280×800 que `hud.spec.ts`.
 */

import { mkdtempSync, rmSync } from "node:fs";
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
  timeout: 20000,
} as const;
const CLOCK = 1_000_000;
const temps: string[] = [];

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

async function open(): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s21inv-ud-"));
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
  await expect(launched.page.locator('[data-panel="inventory"]')).toBeVisible();
  return launched;
}

async function still(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  // Los iconos de objeto y el muñeco cargan en segundo plano.
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(2500);
}

test("sprint21: inventory panel", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    await page.locator('[data-panel="inventory"]').click();
    const dialog = page.getByRole("dialog", { name: "Inventario" });
    await expect(dialog).toBeVisible();
    // La mochila trae el pan y el pergamino del escenario; el equipo, los objetos de `ASK`.
    await expect(dialog.getByRole("tab", { name: "Todo" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(dialog.getByTestId("inventory-grid")).not.toHaveAttribute(
      "aria-busy",
      "true",
    );
    await expect(dialog.getByText("Pods")).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint21-inventory.png", shot);
    // El botón del banner la cierra.
    await page.locator('[data-panel="inventory"]').click();
    await expect(dialog).toHaveCount(0);
  } finally {
    await closeApp(launched);
  }
});
