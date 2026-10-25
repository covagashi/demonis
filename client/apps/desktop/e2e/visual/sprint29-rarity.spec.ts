/**
 * Captura de la rareza en los huecos de objeto (sprint 29, T9) sobre el mundo en modo réplica, sin
 * servidor: la rejilla de `window.__dcHeroesDemo("rarity-slots")` pone un `ItemSlot` por tier
 * (Común sin marco, Rara, Épica y Legendaria) en los tamaños s, m y l. Mismo reloj congelado y
 * ventana de 1280×800 que `heroes.spec.ts`.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios/hud-world.jsonl",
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

test("sprint29 rarity: slots per tier", async () => {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s29-rarity-ud-"));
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
    await page.waitForFunction(() => window.__dcHeroesDemo !== undefined);
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => window.__dcHeroesDemo?.("rarity-slots"));
    await page.mouse.move(0, 0);
    const slots = page.locator('[data-heroes-demo="rarity-slots"] button');
    await expect(slots).toHaveCount(12);
    expect(
      await slots.evaluateAll((list) =>
        list.slice(0, 4).map((el) => el.getAttribute("data-rarity")),
      ),
    ).toEqual(["common", "rare", "epic", "legendary"]);
    await expect(page).toHaveScreenshot("sprint29-rarity-slots.png", shot);
  } finally {
    await closeApp(launched);
  }
});
