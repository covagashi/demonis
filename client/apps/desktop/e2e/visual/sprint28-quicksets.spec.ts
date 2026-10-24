/**
 * Capturas de la tira de conjuntos del Inventario y del diálogo de conjunto (sprint 28, T8) sobre
 * el mundo en modo réplica, sin servidor. Mismo reloj congelado y misma ventana de 1280×800 que
 * `sprint21-inventory.spec.ts`.
 *
 * La réplica reproduce `fixtures/scenarios/sprint28-classes.jsonl` (T1): el conjunto 1 «Otro»
 * (`xC1|3|Otro` y `Os1|Otro|3|602718,2;0,17*`) con el anillo 0x9325e equipado en la posición 2, así
 * que el conjunto sale «en uso». Para ver el acceso de la barra de objetos se añade al final de una
 * copia del escenario el eco `OrA1;-2;QS` (acceso 1 al conjunto de índice 1).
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

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios/sprint28-classes.jsonl",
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

/** Copia del escenario con `extra` (líneas `in`) al final. */
function derive(extra: readonly string[]): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s28-qs-sc-"));
  temps.push(dir);
  mkdirSync(dir, { recursive: true });
  const records = readFileSync(scenario, "utf8")
    .trimEnd()
    .split("\n")
    .map((raw) => JSON.parse(raw) as { t: number });
  const last = records.reduce((max, r) => Math.max(max, r.t), 0);
  const lines = readFileSync(scenario, "utf8").trimEnd().split("\n");
  for (const line of extra) {
    lines.push(
      JSON.stringify({ t: last + 50, dir: "in", s: "h1", ch: "game", line }),
    );
  }
  const file = join(dir, "scenario.jsonl");
  writeFileSync(file, `${lines.join("\n")}\n`);
  return file;
}

async function open(file: string): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s28-qs-ud-"));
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
  await expect(launched.page.locator('[data-panel="inventory"]')).toBeVisible();
  return launched;
}

async function still(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(2500);
}

test("sprint28: quick sets strip", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await open(derive(["OrA1;-2;QS"]));
    const { page } = launched;
    await page.locator('[data-panel="inventory"]').click();
    const dialog = page.getByRole("dialog", { name: "Inventario" });
    await expect(dialog).toBeVisible();
    const strip = dialog.getByTestId("quickset-strip");
    await expect(strip.getByRole("button")).toHaveCount(10);
    const set = strip.getByRole("button", { name: "Conjunto 2: Otro" });
    await expect(set).toHaveAttribute("data-in-use", "true");
    // Las demás piezas del conjunto no existen en el escenario: solo el hueco 2 está ocupado.
    await expect(strip.locator("[data-empty]")).toHaveCount(9);
    // La barra de objetos enseña el acceso al conjunto con su icono y «QS».
    await page.getByRole("button", { name: "Objetos" }).click();
    await expect(
      page.getByRole("group", { name: "Accesos rápidos" }).getByRole("button", {
        name: "Conjunto 2: Otro",
      }),
    ).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint28-quicksets.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint28: quick set dialog", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await open(scenario);
    const { page } = launched;
    await page.locator('[data-panel="inventory"]').click();
    const inventory = page.getByRole("dialog", { name: "Inventario" });
    await expect(inventory).toBeVisible();
    await inventory
      .getByRole("button", { name: "Conjunto 2: Otro" })
      .click({ button: "right" });
    const dialog = page.getByTestId("quickset-dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Nombre")).toHaveValue("Otro");
    await expect(
      dialog.getByRole("radio", { name: "Icono 3", exact: true }),
    ).toHaveAttribute("aria-checked", "true");
    await still(page);
    await expect(page).toHaveScreenshot("sprint28-quickset-dialog.png", shot);
  } finally {
    await closeApp(launched);
  }
});
