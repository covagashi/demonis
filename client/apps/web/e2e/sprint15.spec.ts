/**
 * Sprint 15, T8: de la pantalla de login al mundo contra Demonis local (Docker de `server/`), solo
 * con la interfaz: cuenta y contraseña de `dctest1`, servidor Pippop, personaje `Dcuno` y
 * `data-phase="world"` en el shell. Después devuelve a `Dcuno` a su sitio con `resetCharacter()`
 * (sprint 04), con la app ya cerrada para no chocar con la misma cuenta.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test } from "@playwright/test";
import { resetCharacter } from "../../../tools/bot/src/flows/resetCharacter";
import { createBotHarness } from "../../../tools/bot/src/harness";
import { closeApp, type Launched, launchApp } from "./harness";

test("sprint15 login to world", async () => {
  test.setTimeout(120000);
  const userData = mkdtempSync(join(tmpdir(), "dc-sprint15-"));
  let launched: Launched | undefined;
  try {
    launched = await launchApp([`--dc-user-data=${userData}`]);
    const { page } = launched;
    const shell = page.locator("[data-phase]");
    await expect(shell).toHaveAttribute("data-phase", "idle");
    await page.getByRole("textbox", { name: "Cuenta" }).fill("dctest1");
    await page
      .getByRole("textbox", { name: "Contraseña" })
      .fill(process.env.DC_TEST_PASSWORD ?? "dctest");
    await page.getByRole("button", { name: "Conectar" }).click();
    await expect(shell).toHaveAttribute("data-phase", "serverPick", {
      timeout: 20000,
    });
    await expect(page.getByRole("radio", { name: /Pippop/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await page.getByRole("button", { name: "Jugar" }).click();
    await expect(shell).toHaveAttribute("data-phase", "charPick", {
      timeout: 20000,
    });
    await page.getByRole("radio", { name: /Dcuno/ }).dblclick();
    await expect(shell).toHaveAttribute("data-phase", "world", {
      timeout: 30000,
    });
    await expect(page.locator('[data-layout="game"]')).toBeVisible();
  } finally {
    await closeApp(launched);
    rmSync(userData, { recursive: true, force: true });
  }
  const harness = createBotHarness();
  try {
    await resetCharacter("Dcuno", { harness });
  } finally {
    await harness.close();
  }
});
