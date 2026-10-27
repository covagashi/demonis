/**
 * Capturas de la ventana «Opciones» (sprint 30, T7) sobre el mundo en modo réplica, sin servidor.
 * Mismo escenario, reloj congelado y ventana de 1280×800 que `sprint29-quests.spec.ts`. La ventana
 * se abre con el botón «Opciones» del banner y se pasa de sección con la navegación de la izquierda.
 * Sin `window.dc.store` de verdad (carpeta de datos temporal), los ajustes son los de por defecto.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios/sprint29-frigost.jsonl",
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

async function open(file: string): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "s30_t7-options-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${file}`, `--dc-user-data=${userData}`],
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

/** Abre «Opciones» desde el menú del banner. */
async function openOptions(page: Page) {
  await page.getByRole("button", { name: "Opciones" }).click({
    timeout: 20000,
  });
  const win = page.getByRole("dialog", { name: "Opciones" });
  await expect(win).toBeVisible();
  return win;
}

async function capture(section: string, file: string): Promise<void> {
  let launched: Launched | undefined;
  try {
    launched = await open(scenario);
    const { page } = launched;
    const win = await openOptions(page);
    if (section !== "General") {
      await win.getByRole("tab", { name: section }).click();
    }
    await expect(win.getByRole("heading", { name: section })).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot(file, shot);
  } finally {
    await closeApp(launched);
  }
}

test("sprint30: options general", async () => {
  test.setTimeout(120_000);
  await capture("General", "sprint30-options-general.png");
});

test("sprint30: options sound", async () => {
  test.setTimeout(120_000);
  await capture("Sonido", "sprint30-options-sound.png");
});

test("sprint30: options combat", async () => {
  test.setTimeout(120_000);
  await capture("Combate", "sprint30-options-combat.png");
});

test("sprint30: options shortcuts", async () => {
  test.setTimeout(120_000);
  await capture("Atajos", "sprint30-options-shortcuts.png");
});
