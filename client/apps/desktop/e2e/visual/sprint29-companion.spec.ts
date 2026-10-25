/**
 * Insignia del compañero de Frigost en el banner (sprint 29, T7) en modo réplica, sin servidor:
 * `fixtures/scenarios/sprint29-companion-hud.jsonl` es la entrada al mundo de
 * `sprint29-companion-fight.jsonl` (Dcuno nivel 30 con el signo activo de Inferno, plantilla
 * 172945, en la mochila) cortada en el `GDD` del mapa 10298. Dos capturas: el globo («Inferno»,
 * «Activo») y el menú abierto. Mismo reloj congelado y ventana de 1280×800 que `heroes.spec.ts`.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios/sprint29-companion-hud.jsonl",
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

test("sprint29 companion: badge tooltip and menu", async () => {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s29-companion-ud-"));
  temps.push(userData);
  let launched: Launched | undefined;
  try {
    launched = await launchApp(
      [`--replay=${scenario}`, `--dc-user-data=${userData}`],
      { DC_TEST_CLOCK: "1000000", NODE_ENV: "test" },
    );
    const { app, page } = launched;
    await expect(async () => {
      await app.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows()[0];
        win?.unmaximize();
        win?.setContentSize(1280, 800);
      });
      expect(await page.evaluate(() => [innerWidth, innerHeight])).toEqual([
        1280, 800,
      ]);
    }).toPass({ timeout: 10000 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expectMapDrawn(page);
    await page.evaluate(() => document.fonts.ready);
    const badge = page.locator('[data-part="companion"]');
    await expect(badge).toHaveAttribute("data-active", "true");
    const button = page.getByRole("button", {
      name: "Compañero: Inferno, Activo",
    });
    await expect(button.locator("img")).toHaveCount(1);
    await expect
      .poll(() =>
        button
          .locator("img")
          .evaluate((img) => (img as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);
    await button.hover();
    await expect(page.getByText("Activo", { exact: true })).toBeVisible();
    await page.waitForTimeout(1000);
    await expect(page).toHaveScreenshot("sprint29-companion-tooltip.png", shot);
    await button.click();
    await expect(page.getByRole("menuitem")).toHaveText(["InfernoDesactivar"]);
    await page.mouse.move(0, 0);
    await page.waitForTimeout(1000);
    await expect(page).toHaveScreenshot("sprint29-companion-menu.png", shot);
  } finally {
    await closeApp(launched);
  }
});
