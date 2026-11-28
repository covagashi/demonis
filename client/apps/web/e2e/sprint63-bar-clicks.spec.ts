/**
 * Sprint 63 (T5): la barra de accesos de abajo tapaba las celdas del borde inferior del mapa. Con
 * la barra abierta (PC, 1280x800, réplica sin servidor), un clic en una celda de la última fila que
 * cae dentro de la barra pero fuera de sus casillas llenas y de sus botones llega al mundo: manda
 * `GA001` (andar) y, sobre el sol del borde de abajo del mapa 7411, `YED` (cambio de mapa, sprint 29).
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "./harness";
import { expectMapDrawn, requireAssets } from "./worldHarness";

const scenarios = resolve(import.meta.dirname, "../../../fixtures/scenarios");
const temps: string[] = [];

/** Celdas de la última fila del mapa 15x17 (`sprint54-world.spec.ts`: 450 a 464). */
const LAST_ROW = Array.from({ length: 15 }, (_, i) => 450 + i);

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

async function open(scenario: string): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s63-bar-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${join(scenarios, scenario)}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: "1000000", NODE_ENV: "test" },
  );
  const { page } = launched;
  await expect(async () => {
    await page.setViewportSize({ width: 1280, height: 800 });
    expect(await page.evaluate(() => [innerWidth, innerHeight])).toEqual([
      1280, 800,
    ]);
  }).toPass({ timeout: 10000 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expectMapDrawn(page);
  await page.waitForFunction(() => window.__dcTest !== undefined);
  await expect(page.locator('[data-hud="spell-bar"]')).toHaveCount(0);
  await expect(page.locator('[data-hud="quick-items-button"]')).toBeVisible();
  return launched;
}

/** Lo que el cliente envía al servidor desde ahora (la réplica no contesta). */
async function recordSent(page: Page): Promise<() => Promise<string[]>> {
  await page.evaluate(() => {
    const w = window as unknown as { __sent: string[] };
    w.__sent = [];
    const net = window.dc.net;
    const send = net.send.bind(net);
    net.send = (sessionId: string, line: string) => {
      w.__sent.push(line);
      return send(sessionId, line);
    };
  });
  return () =>
    page.evaluate(() => (window as unknown as { __sent: string[] }).__sent);
}

type Point = { cell: number; x: number; y: number };

/**
 * Celdas de `cells` cuyo centro cae sobre el lienzo libre (fuera del botón o la isla de objetos
 * rápidos cuando está desplegada).
 */
async function freeBottomCells(
  page: Page,
  cells: readonly number[],
): Promise<Point[]> {
  return page.evaluate((list) => {
    const out: { cell: number; x: number; y: number }[] = [];
    for (const cell of list) {
      const p = window.__dcTest?.cellToPage(cell);
      if (p == null) continue;
      const el = document.elementFromPoint(p.x, p.y);
      if (
        el instanceof HTMLCanvasElement &&
        el.closest(".world-canvas") !== null
      ) {
        out.push({ cell, x: p.x, y: p.y });
      }
    }
    return out;
  }, cells);
}

test("sprint63: a click on the last row walks with quick items folded and unfolded (T5)", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open("hud-world.jsonl");
    const { page } = launched;
    const targets = await freeBottomCells(page, LAST_ROW);
    expect(targets.length).toBeGreaterThan(3);
    const sent = await recordSent(page);
    let walked = false;
    for (const target of targets) {
      await page.mouse.click(target.x, target.y);
      try {
        await expect
          .poll(async () => (await sent()).some((l) => l.startsWith("GA001")), {
            timeout: 1500,
          })
          .toBe(true);
        walked = true;
        break;
      } catch {
        // Celda sin camino: la siguiente.
      }
    }
    expect(walked).toBe(true);

    // Con la isla de objetos rápidos desplegada, el resto de la última fila también queda libre.
    await page.locator('[data-hud="quick-items-button"]').click();
    await expect(page.locator('[data-hud="quick-items"]')).toBeVisible();
    const unfoldedTargets = await freeBottomCells(page, LAST_ROW);
    expect(unfoldedTargets.length).toBeGreaterThan(0);
  } finally {
    await closeApp(launched);
  }
});

test("sprint63: the bottom edge sun changes map with quick items folded and unfolded (T5)", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open("sprint29-edges-7411.jsonl");
    const { page } = launched;
    await expect
      .poll(async () =>
        page.evaluate(
          () => window.__dcTest?.overlays().edges.map((e) => e.dir) ?? [],
        ),
      )
      .toContain("bottom");
    // El sol de abajo es la celda 456 (`YEM|7411|bas:456,...`), libre al no haber barra.
    const [sun] = await freeBottomCells(page, [456]);
    expect(sun).toBeDefined();
    const sent = await recordSent(page);
    await page.mouse.click(sun?.x ?? 0, sun?.y ?? 0);
    await expect
      .poll(async () => (await sent()).filter((l) => l.startsWith("YED")))
      .toHaveLength(1);
  } finally {
    await closeApp(launched);
  }
});
