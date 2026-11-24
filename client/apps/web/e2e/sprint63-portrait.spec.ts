/**
 * Sprint 63, T3: el retrato del HUD enseña la cara del personaje y no un círculo vacío. Una clase
 * clásica (réplica) usa `artworks/faces/<gfx>.webp`; una moderna (Docker de `server/`, `dctest1`,
 * `Blublimitbliraoombli`, clase 23, gfx 31663, sin cara en `artworks/faces`) su retrato de Demonis.
 */
import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "./harness";
import {
  cleanTempDirs,
  expectMapDrawn,
  requireAssets,
  scenario7411,
} from "./worldHarness";

const PASSWORD = process.env.DC_TEST_PASSWORD ?? "dctest";

test.afterEach(cleanTempDirs);

/** Fondo del círculo de la cara y si esa imagen carga de verdad (no un 404 ni un HTML). */
async function faceImage(page: Page): Promise<{ bg: string; ok: boolean }> {
  return page.evaluate(async () => {
    const el = document.querySelector('[data-part="face"] > span:last-child');
    const bg = el === null ? "" : getComputedStyle(el).backgroundImage;
    const m = /url\("?([^")]+)"?\)/.exec(bg);
    let ok = false;
    if (m?.[1] !== undefined) {
      const r = await fetch(m[1]);
      ok = r.ok && (r.headers.get("content-type") ?? "").startsWith("image/");
    }
    return { bg, ok };
  });
}

async function size(page: Page): Promise<void> {
  await expect(async () => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const dims = await page.evaluate(() => [innerWidth, innerHeight]);
    expect(dims).toEqual([1280, 800]);
  }).toPass({ timeout: 10000 });
}

test("sprint63: portrait shows the face of a classic class", async () => {
  requireAssets();
  let launched: Launched | undefined;
  try {
    launched = await launchApp(
      [`--replay=${scenario7411}`, "--replay-speed=0"],
      { NODE_ENV: "test" },
    );
    const { page } = launched;
    await size(page);
    await expectMapDrawn(page);
    await expect
      .poll(async () => (await faceImage(page)).bg)
      .toContain("artworks/faces/");
    expect((await faceImage(page)).ok).toBe(true);
  } finally {
    await closeApp(launched);
  }
});

test("sprint63: portrait shows the artwork of a modern class", async () => {
  test.setTimeout(120_000);
  requireAssets();
  let launched: Launched | undefined;
  try {
    launched = await launchApp([], { NODE_ENV: "test" });
    const { page } = launched;
    await size(page);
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
    await page.getByRole("radio", { name: /Blublimitbliraoombli/ }).dblclick();
    await expect(shell).toHaveAttribute("data-phase", "world", {
      timeout: 30000,
    });
    await expectMapDrawn(page);
    await expect
      .poll(async () => (await faceImage(page)).bg, { timeout: 15000 })
      .toContain("portraits/portrait-");
    expect((await faceImage(page)).ok).toBe(true);
    await page.mouse.move(640, 400);
    await expect(page.locator('[data-hud="portrait"]')).toHaveScreenshot(
      "s63-portrait-modern.png",
      { maxDiffPixelRatio: 0.02 },
    );
  } finally {
    await closeApp(launched);
  }
});
