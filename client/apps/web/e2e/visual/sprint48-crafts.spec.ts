/**
 * Capturas del sprint 48 (comercio y oficios) en modo réplica, sin servidor: libro de artesanos y
 * ficha del artesano, taller con cliente (ingredientes y pago), fabricación con bolsa y banco,
 * Triturador y ficha de objeto. Escenario base `fixtures/scenarios/sprint21-character.jsonl` (Dcuno,
 * id 38, en el mapa de Incarnam); a cada variante se le añaden al final las líneas reales de las
 * capturas del sprint (`fixtures/golden/job/*.jsonl` y `exchange/secure-craft.jsonl`). Mismo reloj y
 * ventana de 1280×800 que `sprint21-jobs.spec.ts`.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const fixtures = resolve(import.meta.dirname, "../../../../fixtures");
const scenario = resolve(fixtures, "scenarios/sprint21-character.jsonl");
const shot = {
  maxDiffPixelRatio: 0.01,
  animations: "disabled",
  caret: "hide",
  timeout: 30000,
} as const;
const CLOCK = 1_000_000;
const temps: string[] = [];

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

/** Líneas `in` de una captura cuyo texto empieza por `prefix`. */
function goldenLines(file: string, prefix: string): string[] {
  return readFileSync(resolve(fixtures, "golden", file), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((row) => JSON.parse(row) as { dir: string; line: string })
    .filter((r) => r.dir === "in" && r.line.startsWith(prefix))
    .map((r) => r.line);
}

/** El escenario base con `extra` al final, un segundo después de la última línea. */
function variant(extra: readonly string[]): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s48-"));
  temps.push(dir);
  const rows = readFileSync(scenario, "utf8").split("\n").filter(Boolean);
  const last = JSON.parse(rows[rows.length - 1] ?? "{}") as {
    t: number;
    s: string;
    ch: string;
  };
  extra.forEach((line, i) => {
    rows.push(
      JSON.stringify({
        t: last.t + 1000 + i * 50,
        dir: "in",
        s: last.s,
        ch: last.ch,
        line,
      }),
    );
  });
  const file = join(dir, "sprint48.jsonl");
  writeFileSync(file, `${rows.join("\n")}\n`, "utf8");
  return file;
}

async function open(extra: readonly string[]): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s48-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${variant(extra)}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: String(CLOCK) },
  );
  await expect(async () => {
    await launched.page.setViewportSize({ width: 1280, height: 800 });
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

const DCDOS =
  "GM|+193;1;0;39;Dcdos;8;80^100;0;0,0,0,69;-1;-1;-1;,,,,;0;;;Jajajaja;7,8w33x,b,0;0;;0;";

test("sprint48: crafter book and card", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open([
      ...goldenLines("job/crafter-book.jsonl", "ECK14"),
      "EJ+2;38;Dcuno;3;10298;1;8;0;-1,-1,-1;,9aa,9a9,,;5,4",
      "EJ+2;39;Dcdos;12;900;0;8;1;-1,-1,-1;,,,,;0,0",
    ]);
    const { page } = launched;
    const book = page.getByRole("dialog", { name: "Lista de los artesanos" });
    await expect(book).toBeVisible({ timeout: 15000 });
    await expect(book.getByTestId("crafter-row")).toHaveCount(2);
    await book.getByTestId("crafter-row").first().click();
    await expect(page.getByTestId("crafter-card")).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint48-crafter-book.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint48: secure craft, ingredients and pay", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open([
      DCDOS,
      "ERK38|39|12",
      "ECK12|2;27",
      "EmKO+729930|1|285||100",
      "EmKO+729931|1|311||100",
      "EK039",
      "EK139",
      "Ep1;G100",
      "Ep2;G50",
      "Ep1;O+729932|1|289|",
    ]);
    const { page } = launched;
    const win = page.getByRole("dialog", { name: /Taller: trabajas para/ });
    await expect(win).toBeVisible({ timeout: 15000 });
    await expect(win.getByTestId("secure-theirs")).toContainText("Dcdos");
    await still(page);
    await expect(page).toHaveScreenshot("sprint48-secure-craft.png", shot);
    // Clic derecho en la bolsa: ficha del objeto.
    const bag = win.getByRole("group", { name: "Objetos de tu bolsa" });
    await bag.getByRole("button").first().click({ button: "right" });
    await expect(page.getByTestId("item-sheet")).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint48-item-sheet.png", shot);
    await page
      .getByRole("dialog", { name: /.+/ })
      .filter({ has: page.getByTestId("item-sheet") })
      .getByRole("button", { name: "Cerrar" })
      .click();
    await expect(page.getByTestId("item-sheet")).toHaveCount(0);
    await win.getByRole("button", { name: "Pago", exact: true }).click();
    await expect(win.getByTestId("secure-pay-1-kamas")).toHaveText("100");
    await still(page);
    await expect(page).toHaveScreenshot("sprint48-secure-pay.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint48: bank craft", async () => {
  let launched: Launched | undefined;
  try {
    const ycf = goldenLines("job/bank-craft.jsonl", "YCF|");
    launched = await open(["ECK3|2;27", ycf[1] ?? ""]);
    const { page } = launched;
    const win = page.getByRole("dialog", {
      name: /Fabricación con bolsa y banco/,
    });
    await expect(win).toBeVisible({ timeout: 15000 });
    await win.getByTestId("bank-recipe").last().click();
    await expect(win.getByTestId("bank-ingredient").first()).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint48-bank-craft.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint48: crusher", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(goldenLines("job/decraft.jsonl", "ECK3"));
    const { page } = launched;
    const win = page.getByRole("dialog", { name: "Triturador de monstruos" });
    await expect(win).toBeVisible({ timeout: 15000 });
    await win.getByTestId("decraft-bag").getByRole("button").first().click();
    await expect(win.getByRole("status")).toContainText("1 / 8");
    await still(page);
    await expect(page).toHaveScreenshot("sprint48-crusher.png", shot);
  } finally {
    await closeApp(launched);
  }
});
