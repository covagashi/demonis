/**
 * Capturas del diario de misiones y del botón `.fouiller` (sprint 29, T4) sobre el mundo en modo
 * réplica, sin servidor. Mismo reloj congelado y misma ventana de 1280×800 que
 * `sprint27-achievements.spec.ts`.
 *
 * La réplica reproduce `fixtures/scenarios/sprint29-frigost.jsonl` (T1): el mapa 20605 (La Bourgade,
 * Frigost) con `QL+613;1|556;0|181;1|172;0` y sus cuatro `QS`. Como el arranque de Electron tarda
 * más que todo el escenario, la ventana siempre ve el último estado; el diario se abre con el
 * botón «Misiones» del banner y pide solo la misión que muestra (`questDetail`), cuyo `QS` ya está
 * guardado. La captura vacía usa una copia con `QL+` y sin `QS`.
 */

import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Locator, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios/sprint29-frigost.jsonl",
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

interface Rec {
  t: number;
  dir: string;
  line: string;
}

/** Copia del escenario con `QL+` y sin los `QS`: diario vacío. */
function deriveEmpty(): string {
  const dir = mkdtempSync(join(tmpdir(), "s29_t4-quests-sc-"));
  temps.push(dir);
  mkdirSync(dir, { recursive: true });
  const records = readFileSync(scenario, "utf8")
    .trimEnd()
    .split("\n")
    .map((raw) => JSON.parse(raw) as Rec);
  const out = records
    .filter((r) => !(r.dir === "in" && r.line.startsWith("QS")))
    .map((r) =>
      r.dir === "in" && r.line.startsWith("QL+") ? { ...r, line: "QL+" } : r,
    );
  const file = join(dir, "scenario.jsonl");
  writeFileSync(file, `${out.map((r) => JSON.stringify(r)).join("\n")}\n`);
  return file;
}

async function open(file: string): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "s29_t4-quests-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${file}`, `--dc-user-data=${userData}`],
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
  await page.waitForTimeout(1200);
}

/** Abre «Misiones» desde el menú del banner. */
async function openJournal(page: Page) {
  await page.getByRole("button", { name: "Misiones" }).click({
    timeout: 20000,
  });
  const win = page.getByRole("dialog", { name: "Misiones" });
  await expect(win).toBeVisible();
  return win;
}

/**
 * Elige la misión de Frigost (objetivos con posición y recompensas). La lista va por nombre: con el
 * lang traducido del sprint 32 (T8) «Sembrar mentiras» ya no es la primera.
 */
async function selectFrigostQuest(win: Locator) {
  await win
    .getByTestId("quest-row")
    .filter({ hasText: "Sembrar mentiras" })
    .click();
  await expect(win.getByTestId("quest-detail")).toContainText(
    "Sembrar mentiras",
  );
}

test("sprint29: quests journal", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await open(scenario);
    const { page } = launched;
    const win = await openJournal(page);
    await expect(win.getByTestId("quest-row")).toHaveCount(2);
    await expect(win.getByTestId("quest-detail")).toBeVisible();
    await selectFrigostQuest(win);
    // El botón `.fouiller` se ve en el banner: el mapa 20605 es de Frigost.
    await expect(page.getByTestId("frigost-search")).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint29-quests.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint29: quests journal empty", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await open(deriveEmpty());
    const { page } = launched;
    const win = await openJournal(page);
    await expect(win.getByText("No tienes misiones en curso")).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint29-quests-empty.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint29: quests position link opens the world map", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await open(scenario);
    const { page } = launched;
    const win = await openJournal(page);
    await selectFrigostQuest(win);
    const pin = win.getByTestId("quest-pin").first();
    await expect(pin).toBeVisible();
    await pin.click();
    await expect(
      page.getByRole("dialog", { name: "Mapa del mundo" }),
    ).toBeVisible();
  } finally {
    await closeApp(launched);
  }
});
