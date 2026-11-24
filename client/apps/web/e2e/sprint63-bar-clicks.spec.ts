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
  await expect(page.locator('[data-hud="spell-bar"]')).toBeVisible();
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
 * Celdas cuyo centro cae dentro de la barra pero fuera de lo que se pulsa en ella (casillas llenas,
 * pestañas, páginas, arma): la franja vacía y las casillas vacías.
 */
async function cellsUnderBar(
  page: Page,
  cells: readonly number[],
): Promise<Point[]> {
  return page.evaluate((list) => {
    const bar = document.querySelector<HTMLElement>('[data-hud="spell-bar"]');
    if (bar === null) return [];
    const box = bar.getBoundingClientRect();
    const solid = Array.from(
      bar.querySelectorAll<HTMLElement>(
        'button:not([data-empty]), [role="group"] [role="group"], [class*="pages"]',
      ),
    ).map((el) => el.getBoundingClientRect());
    const inside = (
      r: { left: number; right: number; top: number; bottom: number },
      x: number,
      y: number,
    ) => x > r.left && x < r.right && y > r.top && y < r.bottom;
    const out: { cell: number; x: number; y: number }[] = [];
    for (const cell of list) {
      const p = window.__dcTest?.cellToPage(cell);
      if (p == null || !inside(box, p.x, p.y)) continue;
      if (solid.some((r) => inside(r, p.x, p.y))) continue;
      out.push({ cell, x: p.x, y: p.y });
    }
    return out;
  }, cells);
}

test("sprint63: a click on the last row under the quick bar walks (T5)", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open("hud-world.jsonl");
    const { page } = launched;
    const targets = await cellsUnderBar(page, LAST_ROW);
    // La barra tapa la última fila: hay celdas suyas bajo la franja vacía o las casillas vacías.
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
  } finally {
    await closeApp(launched);
  }
});

test("sprint63: the bottom edge sun under the quick bar changes map (T5)", async () => {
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
    // El sol de abajo es la celda 456 (`YEM|7411|bas:456,...`).
    const [sun] = await cellsUnderBar(page, [456]);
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
