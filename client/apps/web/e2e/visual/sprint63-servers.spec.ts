/**
 * Sprint 63, T1: la pantalla de servidores cabe entera a 1024x640 y a 1920x1080 (sin barra
 * horizontal), sin círculos vacíos en «Tus personajes aquí» y sin la pista del doble clic.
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

async function open(width: number, height: number): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-servers63-"));
  temps.push(userData);
  const launched = await launchApp([
    `--replay=${join(scenarios, "ui-pregame.jsonl")}`,
    "--replay-interactive",
    `--dc-user-data=${userData}`,
  ]);
  await expect(async () => {
    await launched.page.setViewportSize({ width, height });
    const size = await launched.page.evaluate(() => [innerWidth, innerHeight]);
    expect(size).toEqual([width, height]);
  }).toPass({ timeout: 10000 });
  await launched.page.emulateMedia({ reducedMotion: "reduce" });
  await launched.page.locator('[data-screen="login"]').waitFor();
  await launched.page.evaluate(() => document.fonts.ready);
  return launched;
}

async function toServers(page: Page): Promise<void> {
  await page.getByRole("textbox", { name: "Cuenta" }).fill("dctest1");
  await page.getByRole("textbox", { name: "Contraseña" }).fill("dctest");
  await page.getByRole("button", { name: "Conectar" }).click();
  await page.locator('[data-screen="servers"]').waitFor();
  await page.mouse.move(0, 0);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
}

/** Todo lo interactivo de la ventana queda dentro de la ventana del navegador. */
async function expectFits(page: Page): Promise<void> {
  const out = await page.evaluate(() => {
    const doc = document.documentElement;
    const bad: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(
      '[data-screen="servers"] button, [data-screen="servers"] [role=radio]',
    )) {
      const r = el.getBoundingClientRect();
      if (
        r.left < -0.5 ||
        r.top < -0.5 ||
        r.right > innerWidth + 0.5 ||
        r.bottom > innerHeight + 0.5
      )
        bad.push(
          `${el.textContent?.slice(0, 20)} ${Math.round(r.left)},${Math.round(r.right)}`,
        );
    }
    return { overflowX: doc.scrollWidth > doc.clientWidth, bad };
  });
  expect(out).toEqual({ overflowX: false, bad: [] });
}

for (const [width, height] of [
  [1024, 640],
  [1920, 1080],
] as const) {
  test(`sprint63 servers: fits at ${width}x${height}`, async () => {
    let launched: Launched | undefined;
    try {
      launched = await open(width, height);
      const { page } = launched;
      await toServers(page);
      await expectFits(page);
      // Sin pista del doble clic ni círculos vacíos.
      await expect(page.getByText(/Doble clic/)).toHaveCount(0);
      await expect(page).toHaveScreenshot(
        `sprint63-servers-${width}x${height}.png`,
        shot,
      );
    } finally {
      await closeApp(launched);
    }
  });
}

test("sprint63 servers: double click on a card enters the server", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(1280, 800);
    const { page } = launched;
    await toServers(page);
    await page.getByRole("radio", { name: /Pippop/ }).dblclick();
    await page
      .locator(
        '[data-screen="characters"], [data-screen="loading"], [data-screen="create"]',
      )
      .first()
      .waitFor({ timeout: 5000 });
  } finally {
    await closeApp(launched);
  }
});
