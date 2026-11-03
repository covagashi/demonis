/**
 * Ciclo día/noche (sprint 30, T8; `docs/daynight.md`) en modo réplica, sin servidor. Las dos capturas
 * parten de `fixtures/scenarios/actors-showcase.jsonl` (mapa 7411 con un actor de cada tipo) con dos
 * cambios hechos aquí en un fichero temporal: el campo `exterior` del `GDM` completo (1 o 0) y un
 * `BT` tras él con las 03:30 del juego (`BT_NIGHT`, tramo de noche cerrada
 * `{ra:70,rb:-38,ga:70,gb:-10,ba:100,bb:-5}`). El reloj de la sesión va congelado
 * (`DC_TEST_CLOCK`), así que la hora del servidor es exactamente la del `BT`.
 *
 * - `sprint30-night-outdoor.png`: mapa exterior, de noche: mapa y actores teñidos, HUD intacto.
 * - `sprint30-night-indoor.png`: el mismo mapa como interior: sin tinte.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets, scenarioActors } from "../worldHarness";

const shot = {
  maxDiffPixelRatio: 0.01,
  animations: "disabled",
  caret: "hide",
} as const;
/** 03:30 del día 19 700 (`BT` = `Date.getTime() + 3600000`, `GameClient.java:2260`). */
const BT_NIGHT = 19_700 * 86_400_000 + 3.5 * 3_600_000;
const NIGHT = { ra: 70, rb: -38, ga: 70, gb: -10, ba: 100, bb: -5 };
const DAY = { ra: 100, rb: 0, ga: 100, gb: 0, ba: 100, bb: 0 };
const temps: string[] = [];

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

/** `actors-showcase.jsonl` con el `exterior` del `GDM` completo cambiado y un `BT` detrás. */
function writeNightScenario(outdoor: boolean): string {
  const lines = readFileSync(scenarioActors, "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "");
  const out: string[] = [];
  let patched = false;
  for (const line of lines) {
    const record = JSON.parse(line) as { t: number; dir: string; line: string };
    const fields = record.line.split("|");
    if (record.dir === "in" && fields[0] === "GDM" && fields.length === 13) {
      fields[9] = outdoor ? "1" : "0";
      out.push(JSON.stringify({ ...record, line: fields.join("|") }));
      out.push(JSON.stringify({ ...record, line: `BT${BT_NIGHT}` }));
      patched = true;
      continue;
    }
    out.push(line);
  }
  if (!patched) throw new Error("actors-showcase.jsonl sin GDM completo");
  const dir = mkdtempSync(join(tmpdir(), "dc-s30-daylight-"));
  temps.push(dir);
  const file = join(dir, outdoor ? "outdoor.jsonl" : "indoor.jsonl");
  writeFileSync(file, `${out.join("\n")}\n`, "utf8");
  return file;
}

async function open(outdoor: boolean): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s30-daylight-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${writeNightScenario(outdoor)}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: "1000000", NODE_ENV: "test" },
  );
  await expect(async () => {
    await launched.app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      win?.unmaximize();
      win?.setContentSize(1280, 800);
    });
    expect(
      await launched.page.evaluate(() => [innerWidth, innerHeight]),
    ).toEqual([1280, 800]);
  }).toPass({ timeout: 10000 });
  await launched.page.emulateMedia({ reducedMotion: "reduce" });
  await expectMapDrawn(launched.page);
  await launched.page.evaluate(() => document.fonts.ready);
  return launched;
}

const daylight = (page: Page) =>
  page.evaluate(() => window.__dcTest?.daylight() ?? null);

async function still(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  // Los actores y sus animaciones cargan en segundo plano.
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
}

test("sprint30 daylight: outdoor map at 03:30 is tinted", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(true);
    const { page } = launched;
    await expect.poll(() => daylight(page)).toEqual(NIGHT);
    await still(page);
    await expect(page).toHaveScreenshot("sprint30-night-outdoor.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint30 daylight: indoor map at 03:30 is not tinted", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(false);
    const { page } = launched;
    // El `BT` ya llegó (va justo tras el `GDM`); el interior se queda de día.
    await still(page);
    await expect.poll(() => daylight(page)).toEqual(DAY);
    await expect(page).toHaveScreenshot("sprint30-night-indoor.png", shot);
  } finally {
    await closeApp(launched);
  }
});
