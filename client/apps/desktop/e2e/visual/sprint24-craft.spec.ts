/**
 * Capturas del taller de artesanía y de la barra de recolección (sprint 24, T8) en modo réplica, sin
 * servidor. Mismo reloj congelado y misma ventana de 1280×800 que `sprint24-zaap.spec.ts`.
 *
 * Escenario compuesto: `fixtures/scenarios/sprint21-character.jsonl` (personaje 38, Panadero de
 * nivel 1) cortado tras `GDD`, con bolsa de ingredientes (`OAKO`, plantilla y cantidad en hex) y:
 * - taller: `ECK3|2;27` (horno, 2 casillas) y harina (285) + agua (311) puestas en la mesa, la receta
 *   real del Pan de Amakna (468);
 * - recolección: `GA0;501;38;<celda>,5950` (como `fixtures/golden/job/harvest.jsonl`) con el reloj de
 *   la página adelantado 3500 ms, y la variante con `OAKO` + `IQ38|2` (el «+2 Trigo»).
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios/sprint21-character.jsonl",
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

/** Bolsa: [plantilla, cantidad]. Las dos primeras son la receta del Pan de Amakna (guids 900001 y 900002). */
const BAG: readonly (readonly [number, number])[] = [
  [285, 14],
  [311, 25],
  [286, 8],
  [287, 3],
  [289, 11],
  [300, 2],
  [422, 14],
  [529, 40],
  [530, 14],
  [531, 8],
  [582, 3],
  [690, 25],
  [394, 2],
  [391, 60],
];
const FIRST_GUID = 900_001;

function bagLines(): string[] {
  return BAG.map(
    ([template, quantity], i) =>
      `OAKO${(FIRST_GUID + i).toString(16)}~${template.toString(16)}~${quantity.toString(16)}~~~100;`,
  );
}

function variant(extra: readonly string[]): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s24-craft-"));
  temps.push(dir);
  const out: string[] = [];
  let inserted = false;
  for (const raw of readFileSync(scenario, "utf8").split("\n")) {
    if (raw.trim() === "") continue;
    const record = JSON.parse(raw) as { t: number; dir: string; line: string };
    out.push(raw);
    if (!inserted && record.dir === "in" && record.line.startsWith("GDD")) {
      inserted = true;
      for (const line of extra) {
        out.push(JSON.stringify({ ...record, line }));
      }
      break;
    }
  }
  expect(inserted).toBe(true);
  const file = join(dir, "craft.jsonl");
  writeFileSync(file, `${out.join("\n")}\n`, "utf8");
  return file;
}

async function open(extra: readonly string[]): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s24-craft-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${variant(extra)}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: String(CLOCK) },
  );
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
  await expectMapDrawn(launched.page);
  await launched.page.evaluate(() => document.fonts.ready);
  return launched;
}

async function still(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
}

test("sprint24: craft", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open([
      ...bagLines(),
      "ECK3|2;27",
      `EMKO+${FIRST_GUID}|1|100`,
      `EMKO+${FIRST_GUID + 1}|1|100`,
    ]);
    const { page } = launched;
    const win = page.getByRole("dialog", { name: "Taller · Horno" });
    await expect(win).toBeVisible({ timeout: 15000 });
    await expect(win.getByText("Pan de Amakna")).toBeVisible();
    await expect(
      win.getByText(/Éxito 100 % · \d+ XP por objeto/u),
    ).toBeVisible();
    await expect(win.getByTestId("craft-slot")).toHaveCount(2);
    await still(page);
    await expect(page).toHaveScreenshot("sprint24-craft.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint24: harvest", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(["GA0;501;38;336,5950"]);
    const { page } = launched;
    await page.evaluate(() => {
      (window as unknown as { __dcWorldAdvance: number }).__dcWorldAdvance =
        3500;
    });
    const bar = page.getByRole("progressbar", { name: "Recolectando" });
    await expect(bar).toBeVisible({ timeout: 15000 });
    await expect(bar).toHaveAttribute("aria-valuenow", "59");
    await still(page);
    await expect(page).toHaveScreenshot("sprint24-harvest.png", shot);
  } finally {
    await closeApp(launched);
  }
});
