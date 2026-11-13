/**
 * Capturas de las pantallas previas al juego (sprint 15, T8) en modo réplica interactivo: la app
 * abre su sesión `h1` en el login y la réplica avanza cuando la interfaz manda lo mismo que el
 * escenario grabado (`--replay-interactive`). Sin servidor, pero con `assets-out` (carrusel, arte de
 * servidores, ilustraciones de clase y muñecos teñidos), como las capturas de `world-host`.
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

async function open(scenario: string, extra: string[] = []): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-pregame-"));
  temps.push(userData);
  const launched = await launchApp([
    `--replay=${join(scenarios, scenario)}`,
    "--replay-interactive",
    `--dc-user-data=${userData}`,
    ...extra,
  ]);
  // El gestor de ventanas puede ajustar el tamaño: se insiste hasta que la página mide 1280×800.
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

async function toCharacters(page: Page): Promise<void> {
  await login(page);
  await page.locator('[data-screen="servers"]').waitFor();
  await page.getByRole("button", { name: "Jugar" }).click();
  await page
    .locator(
      '[data-screen="characters"] [data-state="ready"], [data-screen="characters"] [data-state="empty"]',
    )
    .waitFor();
}

async function still(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  // Ilustraciones y muñecos (Pixi) cargan en segundo plano.
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
}

test("preGame: login normal, loading and error", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open("ui-pregame-badpass.jsonl");
    const { page } = launched;
    await still(page);
    await expect(page).toHaveScreenshot("pregame-login-normal.png", shot);
    await login(page);
    await page.getByRole("alert").waitFor();
    await expect(page.getByRole("alert")).toHaveText(
      "Cuenta o contraseña incorrectas.",
    );
    await still(page);
    await expect(page).toHaveScreenshot("pregame-login-error.png", shot);
  } finally {
    await closeApp(launched);
  }
  try {
    // Réplica muy lenta: el `HC` tarda en llegar y el botón se queda en «Conectando…».
    launched = await open("ui-pregame-badpass.jsonl", [
      "--replay-speed=0.0001",
    ]);
    const { page } = launched;
    await login(page);
    await page.getByRole("button", { name: /Conectando/ }).waitFor();
    await still(page);
    await expect(page).toHaveScreenshot("pregame-login-loading.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("preGame: servers, characters and delete dialog", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open("ui-pregame.jsonl");
    const { page } = launched;
    await login(page);
    await page.locator('[data-screen="servers"]').waitFor();
    await still(page);
    await expect(page).toHaveScreenshot("pregame-servers.png", shot);
    await page.getByRole("button", { name: "Jugar" }).click();
    await page
      .locator('[data-screen="characters"] [data-state="ready"]')
      .waitFor();
    await still(page);
    await expect(page).toHaveScreenshot("pregame-characters.png", shot);
    await page.getByRole("button", { name: "Borrar" }).click();
    await page.getByRole("dialog").waitFor();
    await still(page);
    await expect(page).toHaveScreenshot("pregame-delete-dialog.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("preGame: empty account, creation and AAEa", async () => {
  let launched: Launched | undefined;
  try {
    // Las capturas entre `AL` y `AA` pasan de los 5 s de la puerta (inestable desde el sprint 54):
    // con más plazo, `AAEa` espera al clic en «Crear».
    launched = await open("ui-pregame-create-error.jsonl", [
      "--replay-gate-ms=60000",
    ]);
    const { page } = launched;
    await toCharacters(page);
    await expect(page.getByText("0 / 5 personajes")).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("pregame-characters-empty.png", shot);
    await page.getByRole("button", { name: "Crear personaje" }).first().click();
    await page.getByRole("heading", { name: "Crea tu personaje" }).waitFor();
    await still(page);
    await expect(page).toHaveScreenshot("pregame-create.png", shot);
    await page.getByLabel("Nombre del personaje").fill("Aeren");
    await page.getByRole("button", { name: "Crear" }).click();
    await expect(page.getByText("Nombre ya usado o no válido.")).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("pregame-create-error.png", shot);
  } finally {
    await closeApp(launched);
  }
});
