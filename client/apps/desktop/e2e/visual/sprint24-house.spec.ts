/**
 * Capturas del diálogo de compra de casa y del teclado de código (sprint 24, T10) montados sobre el mundo en modo réplica, sin
 * servidor. Mismo reloj congelado y ventana de 1280×800 que `sprint22-trade.spec.ts`.
 *
 * Escenario en memoria: `fixtures/scenarios/sprint21-character.jsonl` (una sesión, personaje 38,
 * Dcuno) cortado tras `GDD` con las líneas de casa añadidas (`hP`, `hCK`) o `KCK0|8`.
 * Dos capturas: compra de una casa en venta y teclado de código con cuatro cifras tecleadas.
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

const HOUSE_LINES = [
  "hP12|Dcuno;0;Pippoptest;1,9y6tc,5,73",
  "hP13|;1",
  "hCK13|2500000",
];
const CODE_LINES = ["KCK0|8"];
/**
 * Retraso del `KCK` respecto al `GDD` (ms del registro): el teclado solo se abre tras una skill de
 * casa o cofre enviada por el cliente (`world.lastSkill`), que la captura manda antes con
 * `__dcTest.intent`.
 */
const CODE_DELAY_MS = 6000;

function variant(lines: readonly string[], delayMs = 0): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s24-house-"));
  temps.push(dir);
  const out: string[] = [];
  let inserted = false;
  for (const raw of readFileSync(scenario, "utf8").split("\n")) {
    if (raw.trim() === "") continue;
    const record = JSON.parse(raw) as { t: number; dir: string; line: string };
    out.push(raw);
    if (!inserted && record.dir === "in" && record.line.startsWith("GDD")) {
      inserted = true;
      for (const line of lines)
        out.push(JSON.stringify({ ...record, t: record.t + delayMs, line }));
      // Se corta aquí: las líneas posteriores llegan con el reloj y harían la captura inestable.
      break;
    }
  }
  expect(inserted).toBe(true);
  const file = join(dir, "house.jsonl");
  writeFileSync(file, `${out.join("\n")}\n`, "utf8");
  return file;
}

async function open(lines: readonly string[], delayMs = 0): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s24-house-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${variant(lines, delayMs)}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: String(CLOCK), NODE_ENV: "test" },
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

test("sprint24: house purchase dialog", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(HOUSE_LINES);
    const { page } = launched;
    const dialog = page.getByTestId("house-dialog");
    await expect(dialog).toBeVisible({ timeout: 15000 });
    await expect(dialog).toContainText("Comprar casa");
    await still(page);
    await expect(page).toHaveScreenshot("sprint24-house.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint24: code pad", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(CODE_LINES, CODE_DELAY_MS);
    const { page } = launched;
    // Skill 84 (entrar en casa, `GameCase.java:1120-1208`) sobre una celda junto al personaje.
    const sent = await page.evaluate(
      () =>
        window.__dcTest?.intent({
          type: "useObject",
          cell: 299,
          skillId: 84,
        }) ?? null,
    );
    expect(sent).toMatchObject({ ok: true });
    const pad = page.getByTestId("code-pad");
    await expect(pad).toBeVisible({ timeout: 15000 });
    await expect(pad).toContainText("Introduce el código");
    await page.keyboard.type("4829");
    await expect(page.getByTestId("code-display")).toHaveAttribute(
      "aria-label",
      "Código: 4 de 8 cifras",
    );
    await still(page);
    await expect(page).toHaveScreenshot("sprint24-codepad.png", shot);
  } finally {
    await closeApp(launched);
  }
});
