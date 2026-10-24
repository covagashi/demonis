/**
 * Capturas de la ventana Clase secundaria (sprint 28, T6) sobre el mundo en modo réplica, sin
 * servidor. Mismo reloj congelado y misma ventana de 1280×800 que `sprint27-achievements.spec.ts`.
 *
 * La réplica reproduce `fixtures/scenarios/sprint28-classes.jsonl` (T1): el personaje es un Yopuka
 * y el servidor responde `YDC|8|0|<ids>` a la consulta. La ventana se abre desde el menú «+» y se
 * eligen las pestañas de la maqueta (`Demonis/docs/screenshots/classes-secondaires.png`).
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios/sprint28-classes.jsonl",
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
  const userData = mkdtempSync(join(tmpdir(), "dc-s28-dual-ud-"));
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

/** Abre «Doble clase» desde el menú «+» del banner. */
async function openWindow(page: Page) {
  await page.getByRole("button", { name: "Más funciones" }).click({
    timeout: 20000,
  });
  await page.getByRole("menuitem", { name: /Doble clase/u }).click();
  const win = page.getByRole("dialog", { name: "Clase secundaria" });
  await expect(win).toBeVisible();
  await expect(win.getByTestId("dual-row").first()).toBeVisible();
  return win;
}

test("sprint28: dual class presentation", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    const win = await openWindow(page);
    await win.getByRole("tab", { name: "Modernas" }).click();
    await win.getByTestId("dual-row").nth(1).click();
    await expect(win.getByRole("heading", { name: "Zobal" })).toBeVisible();
    await expect(win.getByText("Masques - boucliers")).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot(
      "sprint28-dual-class-presentation.png",
      shot,
    );
  } finally {
    await closeApp(launched);
  }
});

test("sprint28: dual class spells", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    const win = await openWindow(page);
    await win.getByRole("tab", { name: "Modernas" }).click();
    await win.getByTestId("dual-row").nth(1).click();
    await win.getByRole("tab", { name: "Hechizos" }).click();
    await expect(win.getByTestId("dual-spell")).toHaveCount(3);
    await expect(win.getByTestId("dual-pager")).toHaveText("1-3 / 22");
    await still(page);
    await expect(page).toHaveScreenshot("sprint28-dual-class.png", shot);
  } finally {
    await closeApp(launched);
  }
});
