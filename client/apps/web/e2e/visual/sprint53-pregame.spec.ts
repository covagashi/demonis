/**
 * Capturas propias de las pantallas previas que quedaban sin ellas (sprint 53, T3, H52): el apodo
 * (`NicknameScreen`, `AlEr` y `AlEs`), la cola (`Af<posición>`, estado «En la cola» del login) y la
 * pantalla de carga (`LoadingScreen`, fase `entering` entre `AS` y `ASK`). Modo réplica interactivo,
 * como `preGame.spec.ts`; los escenarios `ui-pregame-nickname`, `ui-pregame-queue` y
 * `ui-pregame-loading` dejan la última línea una hora más tarde para congelar la pantalla.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { requireAssets } from "../worldHarness";

const scenarios = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios",
);
const shot = {
  maxDiffPixelRatio: 0.002,
  animations: "disabled",
  caret: "hide",
} as const;
const temps: string[] = [];

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

async function open(scenario: string): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-pregame53-"));
  temps.push(userData);
  const launched = await launchApp([
    `--replay=${join(scenarios, scenario)}`,
    "--replay-interactive",
    `--dc-user-data=${userData}`,
  ]);
  await expect(async () => {
    await launched.page.setViewportSize({ width: 1280, height: 800 });
    const size = await launched.page.evaluate(() => [innerWidth, innerHeight]);
    expect(size).toEqual([1280, 800]);
  }).toPass({ timeout: 10000 });
  await launched.page.emulateMedia({ reducedMotion: "reduce" });
  await launched.page.locator('[data-screen="login"]').waitFor();
  await launched.page.evaluate(() => document.fonts.ready);
  return launched;
}

async function login(page: Page): Promise<void> {
  await page.getByRole("textbox", { name: "Cuenta" }).fill("dctest1");
  await page.getByRole("textbox", { name: "Contraseña" }).fill("dctest");
  await page.getByRole("button", { name: "Conectar" }).click();
}

async function still(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
}

test("sprint53 pregame: nickname asked and rejected", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open("ui-pregame-nickname.jsonl");
    const { page } = launched;
    await login(page);
    await page.locator('[data-screen="nickname"]').waitFor();
    await still(page);
    await expect(page).toHaveScreenshot("sprint53-nickname.png", shot);
    await page.getByRole("textbox", { name: "Apodo" }).fill("Pippop");
    await page.getByRole("button", { name: "Aceptar" }).click();
    await expect(
      page.getByText("Apodo ya usado o no permitido."),
    ).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint53-nickname-error.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint53 pregame: queue with progress", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open("ui-pregame-queue.jsonl");
    const { page } = launched;
    await login(page);
    await expect(page.getByTestId("queue-position")).toHaveText("2");
    await still(page);
    await expect(page).toHaveScreenshot("sprint53-queue.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint53 pregame: loading screen between AS and ASK", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open("ui-pregame-loading.jsonl");
    const { page } = launched;
    await login(page);
    await page.locator('[data-screen="servers"]').waitFor();
    await page.getByRole("button", { name: "Jugar" }).click();
    await page
      .locator('[data-screen="characters"] [data-state="ready"]')
      .waitFor();
    await page.getByRole("button", { name: "Jugar" }).click();
    await page.locator('[data-screen="loading"]').waitFor();
    await still(page);
    await expect(page).toHaveScreenshot("sprint53-loading.png", shot);
  } finally {
    await closeApp(launched);
  }
});
