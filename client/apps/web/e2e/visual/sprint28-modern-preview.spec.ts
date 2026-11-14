/**
 * Vista previa de las 7 clases modernas en los dos sexos (sprint 28, T5): 14 capturas del muñeco de
 * la pantalla de creación, que monta `mountActorPreview` (sprint 15) con `creationLook`, es decir,
 * con el gfx de `resolvePlayerGfx` (`ModernClassVisualRegistry.java:54-72`) y los colores originales
 * de la clase (aspa roja, como en `Demonis/docs/screenshots/classes-modernes.png`).
 *
 * Réplica interactiva de `ui-pregame-create-error.jsonl` hasta la creación, sin servidor. Las
 * capturas del Flash de `fixtures/visual/flash/modern/` (paso 3 de T5) no existen todavía: estas se
 * aprueban a ojo y la comparación SSIM queda pendiente (informe `sprint-28-t5.md`).
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { requireAssets } from "../worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios/ui-pregame-create-error.jsonl",
);
const shot = {
  maxDiffPixelRatio: 0.002,
  animations: "disabled",
  caret: "hide",
} as const;
const temps: string[] = [];

/** Id y clave corta de las 7 clases modernas (`asset_key` del registro). */
const CLASSES: readonly [number, string][] = [
  [21, "roublard"],
  [22, "zobal"],
  [23, "steamer"],
  [24, "eliotrope"],
  [25, "huppermage"],
  [26, "ouginak"],
  [27, "forgelance"],
];

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

async function open(): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s28-modern-"));
  temps.push(userData);
  const launched = await launchApp([
    `--replay=${scenario}`,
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

async function toCreation(page: Page): Promise<void> {
  await page.getByRole("textbox", { name: "Cuenta" }).fill("dctest1");
  await page.getByRole("textbox", { name: "Contraseña" }).fill("dctest");
  await page.getByRole("button", { name: "Conectar" }).click();
  await page.locator('[data-screen="servers"]').waitFor();
  await page.getByRole("button", { name: "Jugar" }).click();
  await page
    .locator('[data-screen="characters"] [data-state="empty"]')
    .waitFor();
  await page.getByRole("button", { name: "Crear personaje" }).first().click();
  await page.getByRole("heading", { name: "Crea tu personaje" }).waitFor();
}

async function still(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  // El muñeco (Pixi) carga sus atlas en segundo plano. Sprint 56: se espera a que esté dibujado el
  // último aspecto pedido; con solo el tiempo fijo, tres referencias guardaron el muñeco anterior.
  await page.waitForLoadState("networkidle");
  await expect(
    page.locator('[role="img"][data-preview-state="ready"]'),
  ).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(500);
}

test("sprint28-modern-preview: 7 modern classes, male and female", async () => {
  test.setTimeout(240_000);
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    await toCreation(page);
    const preview = page.getByRole("img", {
      name: "Vista previa del personaje",
    });
    for (const [id, key] of CLASSES) {
      await page.locator(`[data-class-id="${id}"]`).click();
      for (const [sex, tag] of [
        [0, "m"],
        [1, "f"],
      ] as const) {
        await page.locator(`button[data-sex="${sex}"]`).click();
        await expect(page.locator(`button[data-sex="${sex}"]`)).toHaveAttribute(
          "aria-pressed",
          "true",
        );
        await expect(page.locator(`[data-class-id="${id}"]`)).toHaveAttribute(
          "aria-checked",
          "true",
        );
        await still(page);
        await expect(preview).toHaveScreenshot(
          `sprint28-modern-preview-${id}-${key}-${tag}.png`,
          shot,
        );
      }
    }
    // Zonas de color: #a83a2a, #9db88a y #2f6db0 de `PALETTES` (la muestra 0 es el aspa) y
    // las 7 clases en mujer, que es el último sexo elegido. Comprueba que las piezas
    // `GAC.applyColor(demonisColor, n)` de los SWF modernos tiñen como las del sprint 08.
    for (const [zone, swatch] of [
      [1, 4],
      [2, 6],
      [3, 3],
    ] as const) {
      const button = page
        .getByRole("group", { name: `Color ${zone}` })
        .getByRole("button")
        .nth(swatch);
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
    }
    for (const [id, key] of CLASSES) {
      await page.locator(`[data-class-id="${id}"]`).click();
      await still(page);
      await expect(preview).toHaveScreenshot(
        `sprint28-modern-preview-${id}-${key}-f-tinted.png`,
        shot,
      );
    }
  } finally {
    await closeApp(launched);
  }
});
