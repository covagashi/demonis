/**
 * Capturas del sprint 53 (H73 y H75) en modo réplica, sin servidor. Mundo:
 * `fixtures/scenarios/sprint21-character.jsonl` (Dcuno, MJ, id 38, mapa 10298) tras `GDD`, con
 * líneas añadidas.
 *
 * - `sprint53-game-begin.png`: `TB`; la cinemática de introducción (8) se salta y sale la ventana de
 *   bienvenida `AskGameBegin` con los textos `POPUP_GAME_BEGINNING_*`.
 * - `sprint53-parchment-quest.png`: `dCK61_0802081743`, el pergamino con «Ir en busca de Noai»
 *   (`GA034`) pintado como enlace.
 *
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
} as const;
const CLOCK = 1_000_000;
const temps: string[] = [];

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

function variant(extra: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s53b-"));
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
  const file = join(dir, "sprint53-begin.jsonl");
  writeFileSync(file, `${out.join("\n")}\n`, "utf8");
  return file;
}

async function open(file: string, drawn = true): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s53b-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${file}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: String(CLOCK), NODE_ENV: "test" },
  );
  await expect(async () => {
    await launched.page.setViewportSize({ width: 1280, height: 800 });
    const size = await launched.page.evaluate(() => [innerWidth, innerHeight]);
    expect(size).toEqual([1280, 800]);
  }).toPass({ timeout: 10000 });
  await launched.page.emulateMedia({ reducedMotion: "reduce" });
  // `GA;2` vacía el mapa: con la cinemática el mundo no llega a dibujarse.
  if (drawn) await expectMapDrawn(launched.page);
  await launched.page.evaluate(() => document.fonts.ready);
  return launched;
}

async function still(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
}

test("sprint53: TB plays the intro cinematic and then the welcome window", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(variant(["TB"]), false);
    const { page } = launched;
    const cinematic = page.getByTestId("cinematic");
    await expect(cinematic.locator("video")).toBeVisible({ timeout: 20000 });
    await expect(page.getByTestId("game-begin")).toBeHidden();
    // Saltarla pregunta antes (`LEAVE_CINEMATIC`).
    await cinematic.getByRole("button", { name: "Pasar la animación" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Pasar la animación" })
      .click();
    await expect(cinematic).toBeHidden();
    const welcome = page.getByTestId("game-begin");
    await expect(welcome).toBeVisible();
    await expect(welcome).toContainText("Incarnam");
    await expectMapDrawn(page);
    await page.mouse.move(0, 0);
    await still(page);
    await expect(page).toHaveScreenshot("sprint53-game-begin.png", shot);
    await page.getByRole("button", { name: "Ok", exact: true }).click();
    await expect(welcome).toBeHidden();
  } finally {
    await closeApp(launched);
  }
});

test("sprint53: the parchment shows the quest link as a button", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(variant(["dCK61_0802081743"]));
    const { page } = launched;
    const link = page.getByRole("button", { name: /Ir en busca de Noai/ });
    await expect(link).toBeVisible({ timeout: 20000 });
    await page.mouse.move(0, 0);
    await still(page);
    await expect(page).toHaveScreenshot("sprint53-parchment-quest.png", shot);
    await link.click();
    await expect(link).toBeHidden();
  } finally {
    await closeApp(launched);
  }
});
