/**
 * Capturas de la ventana de amigos (sprint 23, T8) montada sobre el mundo en modo réplica, sin
 * servidor. Mismo reloj congelado y misma ventana de 1280×800 que `hud.spec.ts`.
 *
 * Escenario compuesto: `fixtures/scenarios/sprint21-character.jsonl` (una sesión, personaje 38)
 * con un `FL` de cinco conectados y tres desconectados, un `iL` de dos enemigos y, en la segunda
 * captura, un `FAEf` (el servidor rechaza añadir a alguien no conectado). El escenario se corta
 * tras `GDD` para que las capturas no dependan del reloj.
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

/** `FL|<cuenta>;?;<nombre>;<nivel>;<alineación>;<clase>;<sexo>;<gfx>|<cuenta desconectada>`. */
const FRIENDS =
  "FL|Erasmia;?;Erasmia;92;1;7;1;71|Nelweyn;?;Nelweyn;61;1;9;1;91|Kerubim;?;Kerubim;103;0;4;0;41|Barbanegra;?;Barbanegra;112;0;3;0;31|Tozkadu;?;Tozkadu;13;0;12;0;121|Ledelune|Pimpollo|Zaraketa";
const ENEMIES = "iL|Moskito;?;Moskito-Mortal;98;0;6;0;61|Bribonzuelo";

function variant(extra: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s23-friends-"));
  temps.push(dir);
  const out: string[] = [];
  let inserted = false;
  for (const raw of readFileSync(scenario, "utf8").split("\n")) {
    if (raw.trim() === "") continue;
    const record = JSON.parse(raw) as { t: number; dir: string; line: string };
    out.push(raw);
    if (!inserted && record.dir === "in" && record.line.startsWith("GDD")) {
      inserted = true;
      for (const line of [FRIENDS, ENEMIES, ...extra]) {
        out.push(JSON.stringify({ ...record, line }));
      }
      break;
    }
  }
  expect(inserted).toBe(true);
  const file = join(dir, "friends.jsonl");
  writeFileSync(file, `${out.join("\n")}\n`, "utf8");
  return file;
}

async function open(extra: string[]): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s23-friends-ud-"));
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

async function openFriends(page: Page) {
  await page.getByRole("button", { name: "Amigos" }).click();
  const win = page.getByRole("dialog", { name: "Amigos" });
  await expect(win).toBeVisible({ timeout: 15000 });
  return win;
}

test("sprint23: friends list", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open([]);
    const { page } = launched;
    const win = await openFriends(page);
    await expect(win.getByTestId("friends-row")).toHaveCount(8);
    await expect(win.getByText("5/8")).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint23-friends.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint23: friends error", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(["FAEf"]);
    const { page } = launched;
    const win = await openFriends(page);
    await expect(win.getByRole("alert")).toHaveText(
      "Ese jugador no está conectado o no existe",
    );
    await still(page);
    await expect(page).toHaveScreenshot("sprint23-friends-error.png", shot);
  } finally {
    await closeApp(launched);
  }
});
