/**
 * Capturas de la pantalla de recursos y del aviso de actualización (sprint 31, T7). El `main` corre
 * con `NODE_ENV=test`, así que la página acepta `?assetsDemo=<estado>` y `?updateDemo=<modo>`
 * (`renderer/assets/source.ts`): el estado es fijo, sin servidor ni descarga. La pantalla de recursos
 * no necesita `assets-out`; el aviso de actualización se ve sobre el login, que sí lo usa.
 * Ventana de 1280×800 y animaciones desactivadas, como las capturas del sprint 30.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { requireAssets } from "../worldHarness";

const shot = {
  maxDiffPixelRatio: 0.01,
  animations: "disabled",
  caret: "hide",
} as const;
const temps: string[] = [];

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

async function open(demo: Record<string, string>): Promise<Launched> {
  const userData = mkdtempSync(join(tmpdir(), "s31_t7-ud-"));
  temps.push(userData);
  const launched = await launchApp([`--dc-user-data=${userData}`], {
    NODE_ENV: "test",
  });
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
  // La página vuelve a cargarse con el estado fijo en la query (solo vale con `test=1`).
  const url = new URL(launched.page.url());
  for (const [key, value] of Object.entries(demo)) {
    url.searchParams.set(key, value);
  }
  await launched.page.goto(url.href);
  await launched.page.evaluate(() => document.fonts.ready);
  return launched;
}

async function still(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  await page.waitForTimeout(800);
}

async function capture(
  demo: Record<string, string>,
  ready: (page: Page) => Promise<void>,
  file: string,
): Promise<void> {
  let launched: Launched | undefined;
  try {
    launched = await open(demo);
    await ready(launched.page);
    await still(launched.page);
    await expect(launched.page).toHaveScreenshot(file, shot);
  } finally {
    await closeApp(launched);
  }
}

test("sprint31: assets downloading", async () => {
  test.setTimeout(120_000);
  await capture(
    { assetsDemo: "downloading" },
    async (page) => {
      await expect(page.getByRole("meter")).toBeVisible({ timeout: 20000 });
    },
    "sprint31-assets-downloading.png",
  );
});

test("sprint31: assets error", async () => {
  test.setTimeout(120_000);
  await capture(
    { assetsDemo: "error" },
    async (page) => {
      await expect(
        page.getByRole("button", { name: "Reintentar" }),
      ).toBeVisible({ timeout: 20000 });
    },
    "sprint31-assets-error.png",
  );
});

test("sprint31: update auto", async () => {
  test.setTimeout(120_000);
  requireAssets();
  await capture(
    { updateDemo: "auto" },
    async (page) => {
      await page.locator('[data-screen="login"]').waitFor({ timeout: 30000 });
      await expect(page.getByText("Actualización 1.3.0 lista")).toBeVisible();
    },
    "sprint31-update.png",
  );
});

test("sprint31: update notify", async () => {
  test.setTimeout(120_000);
  requireAssets();
  await capture(
    { updateDemo: "notify" },
    async (page) => {
      await page.locator('[data-screen="login"]').waitFor({ timeout: 30000 });
      await expect(
        page.getByText("Hay una versión nueva: 1.3.0"),
      ).toBeVisible();
    },
    "sprint31-update-notify.png",
  );
});
