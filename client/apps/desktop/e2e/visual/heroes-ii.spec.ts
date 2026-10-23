/**
 * Capturas de Héroes II (sprint 20, T11) sobre el mundo real en modo réplica, sin servidor, con el
 * mismo arranque que `heroes.spec.ts`: `hud-world.jsonl`, reloj congelado y el panel montado por
 * `window.__dcHeroesDemo` con los datos de prueba de `@dc/ui` (`DEMO_TEAM_*`, `DEMO_PLANNER_*`,
 * `DEMO_FOLLOW_SNAPSHOT`, `DEMO_TURN_QUEUE_SNAPSHOT`). Los orquestadores de verdad no entran aquí.
 *
 * - `heroes-ready-empty`: «Listo para salir» sin selección; «Preparar la selección» deshabilitado
 *   con el motivo.
 * - `heroes-ready`: plan preparado; diálogo con las cuatro entradas (una con problema) y «Caduca en
 *   60 s».
 * - `heroes-plan-running`: etapa 2 de 5 con «Detener» y los resultados de la primera.
 * - `heroes-plan-results`: tabla de resultados mixtos (confirmado, ya hecho, rechazado, incierto).
 * - `heroes-follow`: «Navegación y seguimiento» abierta (formación en círculo, maestro efectivo).
 * - `heroes-follow-card`: la misma vista bajada hasta Loot-Un, suspendido con «Reanudar», y
 *   Loot-Deux, que sigue al maestro (el panel de 800 no deja ver la sección y las tarjetas a la vez).
 * - `heroes-turn-queue`: pelea con tres héroes en la cola sobre el mundo; juega Loot-Un.
 * - `heroes-inventories`: pestaña «Inventarios» (T12) de Loot-Un a Mully con cinco pilas marcadas.
 * - `heroes-inventories-progress`: la misma, con la transferencia a medias (3 de 5) y la rejilla
 *   bloqueada.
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

async function show(page: Page, variant: string): Promise<void> {
  await page.evaluate((v) => window.__dcHeroesDemo?.(v as never), variant);
  await page.mouse.move(0, 0);
  // Retratos (`artworks/symbols`) y actores del mundo cargan en segundo plano.
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
}

async function capture(
  variant: string,
  name: string,
  check: (page: Page) => Promise<void>,
): Promise<void> {
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    await show(page, variant);
    await check(page);
    await page.mouse.move(0, 0);
    await page.waitForTimeout(300);
    await expect(page).toHaveScreenshot(name, shot);
  } finally {
    await closeApp(launched);
  }
}

test("heroes-ii: ready without selection", async () => {
  await capture("ready-empty", "heroes-ready-empty.png", async (page) => {
    const section = page.locator('[data-heroes="ready"]');
    await expect(section).toBeVisible();
    await expect(
      section.getByRole("button", { name: "Preparar la selección" }),
    ).toHaveAttribute("aria-disabled", "true");
    await expect(
      section.getByText("Selecciona al menos un héroe y al maestro"),
    ).toBeVisible();
  });
});

test("heroes-ii: plan prepared", async () => {
  await capture("ready", "heroes-ready.png", async (page) => {
    await page
      .locator('[data-heroes="ready"]')
      .getByRole("button", { name: "Preparar la selección" })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.locator("li")).toHaveCount(4);
    await expect(dialog.getByText("Caduca en 60 s")).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Ejecutar" }),
    ).not.toHaveAttribute("aria-disabled", "true");
  });
});

test("heroes-ii: plan running", async () => {
  await capture("plan-running", "heroes-plan-running.png", async (page) => {
    const stage = page.locator('[data-heroes="plan-stage"]');
    await expect(stage).toContainText(
      "Etapa 2 de 5: Ir al mapa del maestro (sin coste)",
    );
    await expect(stage.getByRole("button", { name: "Detener" })).toBeVisible();
  });
});

test("heroes-ii: plan results", async () => {
  await capture("plan-results", "heroes-plan-results.png", async (page) => {
    const table = page.locator('[data-heroes="plan-results"]');
    await expect(table.locator("tbody")).toHaveCount(6);
    await expect(table).toContainText("Se ha unido al grupo");
    await table.scrollIntoViewIfNeeded();
  });
});

test("heroes-ii: follow", async () => {
  await capture("follow", "heroes-follow.png", async (page) => {
    const section = page.locator('[data-heroes="follow"]');
    await expect(section.locator("[data-formation]")).toHaveCount(5);
    await expect(
      section.getByRole("button", { name: "Círculo" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(section).toContainText("Maestro efectivo: Mully (confirmado)");
  });
});

test("heroes-ii: follow card suspended", async () => {
  await capture("follow", "heroes-follow-card.png", async (page) => {
    const suspended = page.locator('[data-hero-card="h2"]');
    await expect(suspended).toContainText(
      "Suspendido: desplazamiento rechazado",
    );
    await expect(page.locator('[data-hero-card="h3"]')).toContainText(
      "Sigue al maestro",
    );
    // Baja hasta la línea de seguimiento de Loot-Deux: las dos tarjetas quedan a la vista.
    await page
      .locator('[data-hero-card="h3"] [data-follow]')
      .scrollIntoViewIfNeeded();
    await expect(
      suspended.getByRole("button", { name: "Reanudar" }),
    ).toBeVisible();
  });
});

test("heroes-ii: turn queue", async () => {
  await capture("turn-queue", "heroes-turn-queue.png", async (page) => {
    const strip = page.locator("[data-heroes-turn-queue]");
    await expect(strip.locator("button")).toHaveCount(3);
    await expect(strip.locator("[data-serving]")).toHaveAttribute(
      "data-session",
      "h2",
    );
    await expect(strip).toContainText("Juega: Loot-Un");
  });
});

test("heroes-ii: inventories", async () => {
  await capture("inventories", "heroes-inventories.png", async (page) => {
    const tab = page.locator('[data-heroes="inventories"]');
    await expect(tab).toBeVisible();
    await expect(tab.locator("[data-marked]")).toHaveCount(5);
    await expect(tab).toContainText("5 pilas marcadas");
    await expect(
      tab.getByRole("button", { name: "Enviar lo marcado" }),
    ).not.toHaveAttribute("aria-disabled", "true");
  });
});

test("heroes-ii: inventories transferring", async () => {
  await capture(
    "inventories-progress",
    "heroes-inventories-progress.png",
    async (page) => {
      const progress = page.locator('[data-heroes="inventories-progress"]');
      await expect(progress).toContainText("3 de 5 pilas");
      await expect(
        page.getByRole("button", { name: "Enviar lo marcado" }),
      ).toHaveAttribute("aria-disabled", "true");
    },
  );
});
