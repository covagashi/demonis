/**
 * Superposiciones del mundo (sprint 29, T8) en modo réplica, sin servidor. Dos capturas:
 *
 * - `sprint29-edges.png`: mapa 7411 de `fixtures/scenarios/sprint29-edges-7411.jsonl`
 *   (`map-7411.jsonl` con el `YEM|7411|bas:456,droite:376,gauche:247,haut:22` de
 *   `fixtures/golden/demonis/nav-edges.jsonl` tras el `GDK`): cuatro franjas sobre los cuatro soles
 *   del mapa (celdas trigger, no se repintan), la de la derecha resaltada con el puntero en su sol.
 * - `sprint29-archimonster.png`: mapa 7411 de `sprint29-archimonster-7411.jsonl` (`map-7411.jsonl`
 *   con los grupos -4, -5 y -6 y el `YAM|-6,-5` de `fixtures/golden/demonis/archimonster.jsonl`):
 *   logo sobre -5 y -6, no sobre -4.
 *
 * Un tercer test, sin captura, reproduce `sprint29-frigost.jsonl` (mapa 20605, grupo -1 con
 * `YAM|-1` que camina, y su `YEM` de 17 celdas en `bas`): el logo sigue visible tras el paso y cada
 * borde lleva como mucho un sol dibujado.
 *
 * Mismo reloj congelado y ventana de 1280×800 que `sprint29-companion.spec.ts`.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import {
  type ElectronApplication,
  expect,
  type Page,
  test,
} from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenarios = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios",
);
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

async function launch(scenario: string): Promise<Launched> {
  const userData = mkdtempSync(join(tmpdir(), "dc-s29-overlays-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${join(scenarios, scenario)}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: "1000000", NODE_ENV: "test" },
  );
  await fixWindow(launched.app, launched.page);
  return launched;
}

async function fixWindow(app: ElectronApplication, page: Page): Promise<void> {
  await expect(async () => {
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      win?.unmaximize();
      win?.setContentSize(1280, 800);
    });
    expect(await page.evaluate(() => [innerWidth, innerHeight])).toEqual([
      1280, 800,
    ]);
  }).toPass({ timeout: 10000 });
  await page.emulateMedia({ reducedMotion: "reduce" });
}

type Overlays = {
  edges: Array<{
    dir: string;
    alpha: number;
    suns: readonly number[];
    nativeSuns: readonly number[];
  }>;
  markers: Array<{ actorId: number; visible: boolean }>;
};

const overlays = (page: Page): Promise<Overlays> =>
  page.evaluate(
    () =>
      (window.__dcTest?.overlays() ?? { edges: [], markers: [] }) as Overlays,
  );

test("sprint29 edges: strips and suns on map 7411", async () => {
  requireAssets();
  let launched: Launched | undefined;
  try {
    launched = await launch("sprint29-edges-7411.jsonl");
    const { page } = launched;
    await expectMapDrawn(page);
    await page.evaluate(() => document.fonts.ready);
    await expect
      .poll(async () =>
        (await overlays(page)).edges.map(
          (e) => `${e.dir}:${e.suns.join(",")}:${e.nativeSuns.join(",")}`,
        ),
      )
      // Las cuatro celdas son trigger: el sol es el del mapa (gfx 1030) y no se repinta.
      .toEqual(["top::22", "right::376", "bottom::456", "left::247"]);
    const sun = await page.evaluate(() => window.__dcTest?.cellToPage(376));
    if (sun == null) throw new Error("sin celda 376");
    await page.mouse.move(sun.x, sun.y);
    await expect
      .poll(async () =>
        (await overlays(page)).edges.map((e) => [e.dir, e.alpha]),
      )
      .toEqual([
        ["top", 0.25],
        ["right", 0.45],
        ["bottom", 0.25],
        ["left", 0.25],
      ]);
    await page.waitForTimeout(500);
    await expect(page).toHaveScreenshot("sprint29-edges.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint29 archimonster: logo over the marked groups", async () => {
  requireAssets();
  let launched: Launched | undefined;
  try {
    launched = await launch("sprint29-archimonster-7411.jsonl");
    const { page } = launched;
    await expectMapDrawn(page);
    await page.evaluate(() => document.fonts.ready);
    await expect
      .poll(async () =>
        (await overlays(page)).markers.map((m) => [m.actorId, m.visible]),
      )
      .toEqual([
        [-6, true],
        [-5, true],
      ]);
    await page.mouse.move(0, 0);
    await page.waitForTimeout(500);
    await expect(page).toHaveScreenshot("sprint29-archimonster.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint29 archimonster: the Frigost group keeps its logo after walking", async () => {
  requireAssets();
  let launched: Launched | undefined;
  try {
    launched = await launch("sprint29-frigost.jsonl");
    const { page } = launched;
    await expectMapDrawn(page);
    const head = async () => {
      const m = (await overlays(page)).markers;
      return m.map((x) => [x.actorId, x.visible]);
    };
    await expect.poll(head, { timeout: 20000 }).toEqual([[-1, true]]);
    // `GA0;1;-1;afAdf2` a los 1,4 s de la réplica y el `YEM` de 20605 a los 5,3 s: el grupo ya
    // caminó y su logo sigue encima (la posición la cubre `overlays.test.ts`).
    await expect
      .poll(async () => (await overlays(page)).edges.length, { timeout: 20000 })
      .toBeGreaterThan(0);
    expect(await head()).toEqual([[-1, true]]);
    const edges = (await overlays(page)).edges;
    expect(edges.every((e) => e.suns.length + e.nativeSuns.length >= 1)).toBe(
      true,
    );
    expect(edges.every((e) => e.suns.length <= 1)).toBe(true);
  } finally {
    await closeApp(launched);
  }
});

// Revisión final del sprint 29: entregable `AutopilotChip`. Doble clic en una casilla del minimapa
// (`autopilotTo`, `YAP`): la réplica no contesta y el reloj está congelado, así que el aviso queda.
test("sprint29 autopilot: chip after a minimap double click", async () => {
  requireAssets();
  let launched: Launched | undefined;
  try {
    launched = await launch("sprint29-edges-7411.jsonl");
    const { page } = launched;
    await expectMapDrawn(page);
    await page.evaluate(() => document.fonts.ready);
    const cell = page
      .locator('[role="group"] i[data-exists]:not([data-current])')
      .first();
    await cell.dblclick();
    const chip = page.getByTestId("autopilot-chip");
    await expect(chip).toBeVisible();
    await expect(chip).toContainText("Autopilot hacia");
    await page.mouse.move(0, 0);
    await expect(chip).toHaveScreenshot("sprint29-autopilot-chip.png", shot);
    await chip.getByRole("button", { name: "Cancelar" }).click();
    await expect(chip).toHaveCount(0);
  } finally {
    await closeApp(launched);
  }
});
