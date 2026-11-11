/**
 * Capturas del sprint 53 (w1: H81, H85, E6, E14) en modo réplica y sin servidor. Mundo:
 * `fixtures/scenarios/sprint21-character.jsonl` (Dcuno, id 38, mapa 10298) tras `GDD`, con las
 * líneas reales de cada caso añadidas:
 *
 * - H85 y E14: tienda de un mercante (`ECK4|<id>` y `EL` con los efectos del ejemplar, forma de
 *   `client/Player.java:6364-6377`).
 * - E6: botín del recaudador (`ECK8` y `ELO`, de `exchange/collector-loot.jsonl`).
 * - H81: objeto vivo (`OAKO` con los efectos 970 a 975, de `item/obvi.jsonl`) en el inventario.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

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
  timeout: 20000,
} as const;
const CLOCK = 1_000_000;
const temps: string[] = [];

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

function variant(extra: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s53w1-"));
  temps.push(dir);
  const out: string[] = [];
  let inserted = false;
  for (const raw of readFileSync(
    resolve(scenarios, "sprint21-character.jsonl"),
    "utf8",
  ).split("\n")) {
    if (raw.trim() === "") continue;
    const record = JSON.parse(raw) as { dir: string; line: string };
    out.push(raw);
    if (record.dir === "in" && record.line.startsWith("GDD")) {
      inserted = true;
      for (const line of extra) out.push(JSON.stringify({ ...record, line }));
      break;
    }
  }
  expect(inserted).toBe(true);
  const file = join(dir, "sprint53-w1.jsonl");
  writeFileSync(file, `${out.join("\n")}\n`, "utf8");
  return file;
}

async function open(extra: string[]): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s53w1-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${variant(extra)}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: String(CLOCK), NODE_ENV: "test" },
  );
  const { page } = launched;
  await expect(async () => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const size = await page.evaluate(() => [innerWidth, innerHeight]);
    expect(size).toEqual([1280, 800]);
  }).toPass({ timeout: 10000 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expectMapDrawn(page);
  await page.evaluate(() => document.fonts.ready);
  return launched;
}

async function still(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(2500);
}

test("sprint53 w1: merchant shop with icons and the item sheet (H85, E14)", async () => {
  let launched: Launched | undefined;
  try {
    // Tres artículos: una pila de 3, y dos sueltos (uno con fuerza y PA tirados). Decimales, como el `EL`.
    launched = await open([
      "ECK4|38",
      "EL500;3;289;;50;0|501;1;2475;76#14#0#0,6f#1#0#0;9000;1|502;1;311;;64;0",
    ]);
    const { page } = launched;
    const win = page.getByRole("dialog", { name: /Tienda de/ });
    await expect(win).toBeVisible();
    await expect(win.getByText(/1 disponible\b/).first()).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint53-w1-merchant.png", shot);
    await win.getByRole("button", { name: "Anillo del Aventurero" }).click();
    await expect(page.getByTestId("item-sheet")).toBeVisible();
    await expect(page.getByTestId("item-sheet")).toContainText("a la fuerza");
    await still(page);
    await expect(page).toHaveScreenshot("sprint53-w1-merchant-sheet.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint53 w1: collector loot with its own texts (E6)", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open([
      "ECK8|-10000",
      "ELOb58a6~137~7~~~0;;Ob58a5~121~c~~~0;;G7500",
    ]);
    const { page } = launched;
    await expect(page.getByText("Kamas del recaudador")).toBeVisible();
    await expect(page.getByText(/Abrir el banco cuesta/)).toHaveCount(0);
    await still(page);
    await expect(page).toHaveScreenshot("sprint53-w1-collector.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint53 w1: living item state, level and XP (H81)", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open([
      "OAKOb58a7~27~1~~64#1#7#0#1d7+0,3ca#0#0#2427,3cb#0#0#1,3cc#0#0#3,3cd#0#0#1,3ce#0#0#f,3cf#0#0#14~100;",
    ]);
    const { page } = launched;
    await page.locator('[data-panel="inventory"]').click();
    const dialog = page.getByRole("dialog", { name: "Inventario" });
    await expect(dialog).toBeVisible();
    await dialog
      .getByRole("button", { name: "Pequeño Amuleto del Búho", exact: true })
      .click();
    await expect(dialog.getByTestId("living-info")).toBeVisible();
    await expect(dialog.getByText("null", { exact: true })).toHaveCount(0);
    await still(page);
    await expect(page).toHaveScreenshot("sprint53-w1-living.png", shot);
  } finally {
    await closeApp(launched);
  }
});
