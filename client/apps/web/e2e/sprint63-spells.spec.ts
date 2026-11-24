/**
 * Sprint 63, T6: la ficha del hechizo enseña siempre los puntos de hechizo, el coste de subir y el
 * botón «Subir a nivel N» (deshabilitado con el motivo cuando no se puede). Docker de `server/`,
 * `dctest1` con `Dcuno` (clase 8). No pulsa «Subir» para no gastar puntos de la base de pruebas
 * (el paquete `SB` lo cubre `game-core/test/intents/character.test.ts`).
 */
import { expect, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "./harness";
import { expectMapDrawn, requireAssets } from "./worldHarness";

const PASSWORD = process.env.DC_TEST_PASSWORD ?? "dctest";

test("sprint63: spell sheet shows points, cost and the upgrade button", async () => {
  test.setTimeout(120_000);
  requireAssets();
  let launched: Launched | undefined;
  try {
    launched = await launchApp([], { NODE_ENV: "test" });
    const { page } = launched;
    await page.setViewportSize({ width: 1280, height: 800 });
    const shell = page.locator("[data-active-session]");
    await page.getByRole("textbox", { name: "Cuenta" }).fill("dctest1");
    await page.getByRole("textbox", { name: "Contraseña" }).fill(PASSWORD);
    await page.getByRole("button", { name: "Conectar" }).click();
    await expect(shell).toHaveAttribute("data-phase", "serverPick", {
      timeout: 20000,
    });
    await page.getByRole("button", { name: "Jugar" }).click();
    await expect(shell).toHaveAttribute("data-phase", "charPick", {
      timeout: 20000,
    });
    await page.getByRole("radio", { name: /Dcuno/ }).dblclick();
    await expect(shell).toHaveAttribute("data-phase", "world", {
      timeout: 30000,
    });
    await expectMapDrawn(page);
    await page.mouse.move(640, 400);
    await page.keyboard.press("s");
    const panel = page.getByRole("dialog", { name: "Hechizos" });
    await expect(panel).toBeVisible({ timeout: 10000 });
    const info = panel.getByTestId("upgrade-info");
    await expect(info).toBeVisible({ timeout: 10000 });
    await expect(info).toHaveText(
      /^Puntos de hechizo: \d+ · Subir a nivel \d cuesta \d$/,
    );
    await expect(
      panel.getByRole("button", { name: /^Subir a nivel \d$/ }),
    ).toBeVisible();
    await expect(panel).toHaveScreenshot("s63-spells-upgrade.png", {
      maxDiffPixelRatio: 0.03,
    });
  } finally {
    await closeApp(launched);
  }
});
