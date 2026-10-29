/**
 * Captura de componente del modo táctico (sprint 34, T2; `packages/world/README.md` §20) en un mapa
 * de Incarnam: el 10298 (subárea 440, Picos Rocosos) de `fixtures/scenarios/bot-enter-dctest1.jsonl`,
 * en modo réplica y sin servidor. El modo se pide con `window.__dcTest.setTactic`
 * (`WorldView.setTacticMode`), sin pasar por el botón de pelea (T3), y la captura es del mundo sin
 * HUD: baldosas neutras (1666x) y, después, las de la subárea («ColorfulTactic», 1440x).
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import {
  expectMapDrawn,
  hideHud,
  repoRoot,
  requireAssets,
} from "../worldHarness";

const scenario = resolve(
  repoRoot,
  "fixtures/scenarios/bot-enter-dctest1.jsonl",
);
const shot = {
  maxDiffPixelRatio: 0.01,
  animations: "disabled",
  caret: "hide",
} as const;
const temps: string[] = [];

test.afterEach(() => {
  for (const dir of temps.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

async function open(): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-tactic-user-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${scenario}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: "1000000", NODE_ENV: "test" },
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
  await hideHud(launched.page);
  await launched.page.evaluate(() => document.fonts.ready);
  await launched.page.waitForFunction(() => window.__dcTest !== undefined);
  return launched;
}

/** Pide el modo táctico y espera a que esté pintado. */
async function tactic(page: Page, colorful: boolean) {
  await page.evaluate((c) => window.__dcTest?.setTactic(true, c), colorful);
  await expect
    .poll(() =>
      page.evaluate((c) => {
        const t = window.__dcTest?.tactic();
        return t?.on === true && t.colorful === c && t.drawn !== null;
      }, colorful),
    )
    .toBe(true);
  await page.mouse.move(0, 0);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(800);
  return page.evaluate(() => window.__dcTest?.tactic() ?? null);
}

test("world tactic mode", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    const host = page.locator(".world-host");

    const plain = await tactic(page, false);
    expect(plain?.subarea).toBe(440);
    expect(plain?.drawn?.cells).toBeGreaterThan(200);
    expect(plain?.drawn?.fallback).toBe(0);
    expect(plain?.drawn?.ids).toEqual(expect.arrayContaining([16661, 16663]));
    await expect(host).toHaveScreenshot("world-tactic-mode.png", shot);

    const colorful = await tactic(page, true);
    expect(colorful?.drawn?.ids).toEqual(
      expect.arrayContaining([14401, 14403]),
    );
    expect(colorful?.drawn?.fallback).toBe(0);
    await expect(host).toHaveScreenshot("world-tactic-mode-colorful.png", shot);

    // Salir devuelve el mapa normal sin recargarlo.
    await page.evaluate(() => window.__dcTest?.setTactic(false, true));
    await expect
      .poll(() => page.evaluate(() => window.__dcTest?.tactic()?.drawn))
      .toBeNull();
  } finally {
    await closeApp(launched);
  }
});
