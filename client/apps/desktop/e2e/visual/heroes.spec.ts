/**
 * Capturas del panel Héroes (sprint 19, T8) sobre el mundo real en modo réplica, sin servidor:
 * `fixtures/scenarios/hud-world.jsonl` (como `hud.spec.ts`) con el reloj congelado y, encima, el
 * panel montado por `window.__dcHeroesDemo` con el equipo de prueba de `@dc/ui`
 * (`DEMO_HEROES_*`: 8 filas, una por estado de tarjeta). El gestor y el lanzador de verdad no
 * entran aquí (los prueba `sprint19.spec.ts`, T7).
 *
 * - `heroes-panel-team`: modo activo, «Conexiones y ajustes» plegada, avisos y las primeras
 *   tarjetas (Mully consultada y maestro previsto; Loot-Un con turno activo).
 * - `heroes-card-states`: las 8 tarjetas en rejilla (mundo, turno activo, turno en espera,
 *   combate, «Elige personaje», conectando, error de conexión y desconectada), en una ventana de
 *   1280×1100 (la escala sigue en 1).
 * - `heroes-panel-disabled`: modo apagado, sección abierta y secundarias conservadas.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios/hud-world.jsonl",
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

async function open(height = 800): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-heroes-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${scenario}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: String(CLOCK), NODE_ENV: "test" },
  );
  await expect(async () => {
    await launched.app.evaluate(({ BrowserWindow }, h) => {
      const win = BrowserWindow.getAllWindows()[0];
      win?.unmaximize();
      win?.setContentSize(1280, h);
    }, height);
    const size = await launched.page.evaluate(() => [innerWidth, innerHeight]);
    expect(size).toEqual([1280, height]);
  }).toPass({ timeout: 10000 });
  await launched.page.emulateMedia({ reducedMotion: "reduce" });
  await expectMapDrawn(launched.page);
  await launched.page.waitForFunction(
    () => window.__dcHeroesDemo !== undefined,
  );
  await launched.page.evaluate(() => document.fonts.ready);
  return launched;
}

async function show(
  page: Page,
  variant: "team" | "disabled" | "cards",
): Promise<void> {
  await page.evaluate((v) => window.__dcHeroesDemo?.(v), variant);
  await page.mouse.move(0, 0);
  // Retratos (`artworks/symbols`) y actores del mundo cargan en segundo plano.
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
}

test("heroes: team panel", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    await show(page, "team");
    const panel = page.locator("[data-heroes-panel]");
    await expect(panel).toBeVisible();
    await expect(panel.locator("[data-hero-card]")).toHaveCount(8);
    await expect(
      page.getByRole("button", { name: /Conexiones y ajustes/ }),
    ).toHaveAttribute("aria-expanded", "false");
    await expect(page).toHaveScreenshot("heroes-panel-team.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("heroes: card states", async () => {
  let launched: Launched | undefined;
  try {
    // Más alta que el lienzo: las 8 tarjetas en tres columnas no caben en 800.
    launched = await open(1100);
    const { page } = launched;
    await show(page, "cards");
    const cards = page.locator('[data-heroes-demo="cards"] [data-hero-card]');
    await expect(cards).toHaveCount(8);
    const modes = await cards.evaluateAll((list) =>
      list.map(
        (el) =>
          `${el.getAttribute("data-mode")}/${el.getAttribute("data-state")}`,
      ),
    );
    expect(modes).toEqual([
      "live/world",
      "live/turnActive",
      "live/turnWaiting",
      "live/fight",
      "waitingCharacter/waiting",
      "connecting/waiting",
      "disconnected/disconnected",
      "disconnected/disconnected",
    ]);
    await expect(page).toHaveScreenshot("heroes-card-states.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("heroes: disabled panel", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    await show(page, "disabled");
    await expect(
      page.getByRole("checkbox", { name: "Activar modo héroes" }),
    ).toHaveAttribute("aria-checked", "false");
    await expect(
      page.getByRole("button", { name: /Conexiones y ajustes/ }),
    ).toHaveAttribute("aria-expanded", "true");
    await expect(page).toHaveScreenshot("heroes-panel-disabled.png", shot);
  } finally {
    await closeApp(launched);
  }
});
