/**
 * Capturas de la ventana Prestigio y de la barra de XP en modo Prestigio (sprint 28, T7) sobre el
 * mundo en modo réplica, sin servidor. Mismo reloj congelado y misma ventana de 1280×800 que
 * `sprint27-achievements.spec.ts`.
 *
 * Réplica de `fixtures/scenarios/sprint28-classes.jsonl` (T1): personaje de nivel 200 con
 * `ZPR|S` y `ZPR|C` reales, pero en rango 0 y 0,00 % (`xp` 22 de 3 703 616 000). Para ver una barra
 * con relleno y medallas conseguidas, `rank3` deriva una copia del escenario con todos los `ZPR|S`
 * sustituidos por el ejemplo calculado del sprint (rango 3, 25 %, `ZPR|S|…|200|3|10|1851808000|…`).
 *
 * - `sprint28-prestige.png`: rango 0 real, ventana abierta desde la corona de Características.
 * - `sprint28-prestige-rank3.png`: rango 3 derivado, con la medalla VII elegida.
 * - `sprint28-banner-prestige-xp.png`: recorte del banner con la barra dorada del rango 3 derivado.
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
} as const;
const CLOCK = 1_000_000;
const temps: string[] = [];

/** Ejemplo calculado del sprint 28 (`Prestigio`): rango 3 de 10 al 25 %. */
const RANK3 =
  "ZPR|S|38|Dcuno|200|3|10|1851808000|7407232000|5555424000|2500|1|200,30,5,0,0,0|250,40,5,0,0,0";

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

interface Rec {
  t: number;
  dir: string;
  line: string;
}

/** Copia del escenario con todos los `ZPR|S` sustituidos por `line`; sin `line`, el original. */
function derive(line?: string): string {
  if (line === undefined) return scenario;
  const dir = mkdtempSync(join(tmpdir(), "dc-s28-prestige-sc-"));
  temps.push(dir);
  mkdirSync(dir, { recursive: true });
  const text = readFileSync(scenario, "utf8")
    .trimEnd()
    .split("\n")
    .map((raw) => {
      const record = JSON.parse(raw) as Rec;
      return JSON.stringify(
        record.dir === "in" && record.line.startsWith("ZPR|S|")
          ? { ...record, line }
          : record,
      );
    })
    .join("\n");
  const file = join(dir, "scenario.jsonl");
  writeFileSync(file, `${text}\n`);
  return file;
}

async function open(file: string): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s28-prestige-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${file}`, `--dc-user-data=${userData}`],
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
  await page.waitForTimeout(1200);
}

/** Abre Características con `C` y, desde la corona, la ventana Prestigio. */
async function openPrestige(page: Page) {
  await expect(
    page.getByRole("region", { name: "Barra de estado del personaje" }),
  ).toBeVisible({ timeout: 20000 });
  await page.keyboard.press("c");
  await page
    .getByRole("button", { name: "Prestigio" })
    .click({ timeout: 20000 });
  const win = page.getByRole("dialog", { name: /^Prestigio/u });
  await expect(win).toBeVisible();
  return win;
}

test("sprint28: prestige window rank 0", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await open(derive());
    const { page } = launched;
    const win = await openPrestige(page);
    await expect(
      win.getByRole("heading", { name: "Prestigio 0" }),
    ).toBeVisible();
    await expect(win.getByRole("button", { name: /^Rango / })).toHaveCount(10);
    await still(page);
    await expect(page).toHaveScreenshot("sprint28-prestige.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint28: prestige window rank 3", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await open(derive(RANK3));
    const { page } = launched;
    const win = await openPrestige(page);
    await expect(
      win.getByRole("heading", { name: "Prestigio III" }),
    ).toBeVisible();
    await win.getByRole("button", { name: "Rango VII", exact: true }).click();
    await expect(
      win.getByRole("heading", { name: "Bonus del rango VII" }),
    ).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint28-prestige-rank3.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint28: banner prestige xp", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await open(derive(RANK3));
    const { page } = launched;
    const banner = page.getByRole("region", {
      name: "Barra de estado del personaje",
    });
    const bar = banner.getByRole("img", { name: /^Prestigio III: / });
    await expect(bar).toHaveAttribute("data-mode", "prestige");
    await still(page);
    // Sprint 54: el recorte es el retrato (medalla dorada con el % del rango), no toda la capa del HUD.
    await expect(page.locator('[data-hud="portrait"]')).toHaveScreenshot(
      "sprint28-banner-prestige-xp.png",
      shot,
    );
  } finally {
    await closeApp(launched);
  }
});
