/**
 * Captura de la ventana del mapa del mundo (sprint 24, T12) montada sobre el mundo en modo réplica,
 * sin servidor. Mismo reloj congelado y misma ventana de 1280×800 que `sprint24-zaap.spec.ts`.
 *
 * Escenario: `fixtures/scenarios/sprint21-character.jsonl` con el id del `GDM` cambiado a 7411
 * (Astrub, 4,-19) para que «Estás en» coincida con la maqueta; la ventana se abre con la tecla M.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
} as const;
const CLOCK = 1_000_000;
const temps: string[] = [];

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

function variant(): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s24-worldmap-"));
  temps.push(dir);
  const text = readFileSync(scenario, "utf8").replace(
    /GDM\|10298\|/gu,
    "GDM|7411|",
  );
  expect(text).toContain("GDM|7411|");
  const file = join(dir, "worldmap.jsonl");
  writeFileSync(file, text, "utf8");
  return file;
}

async function open(): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s24-worldmap-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${variant()}`, `--dc-user-data=${userData}`],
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

test("sprint24: worldmap", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    await page.keyboard.press("m");
    const win = page.getByRole("dialog", { name: "Mapa del mundo" });
    await expect(win).toBeVisible({ timeout: 15000 });
    await expect(win.getByTestId("worldmap-here")).toContainText(
      "Astrub (Ciudad de Astrub)",
    );
    await expect(win.getByTestId("worldmap-canvas")).toHaveAttribute(
      "data-center",
      "4,-19",
    );
    await still(page);
    await expect(page).toHaveScreenshot("sprint24-worldmap.png", shot);
  } finally {
    await closeApp(launched);
  }
});
