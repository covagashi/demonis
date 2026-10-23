/**
 * Captura de la ventana de intercambio con jugador (sprint 22, T8) montada sobre el mundo en modo
 * réplica, sin servidor. Mismo reloj congelado y misma ventana de 1280×800 que `hud.spec.ts`.
 *
 * Escenario compuesto: `fixtures/scenarios/sprint21-character.jsonl` (una sesión, personaje 38)
 * más la secuencia de una de las sesiones de `fixtures/golden/exchange/trade-full.jsonl`
 * (`ERK`, `ECK1`, `EmKO+` y `EmKG` del otro lado; el escenario se corta tras `GDD`), con los ids adaptados al personaje del
 * escenario y un segundo jugador, Erasmia (40), en el mapa para que el título lleve su nombre.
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

const PEER_LINE =
  "GM|+315;1;0;40;Erasmia;8;80^100;0;0,0,0,47;-1;-1;-1;,,,,;0;;;;;0;;0;";
/** `trade-full.jsonl` (sesión h2): `ERK`, `ECK1`, `EmKO+` y `EmKG` del otro, con los ids del escenario. */
const TRADE_LINES = [
  "ERK38|40|1",
  "ECK1",
  "EmKO+546470|1|2470||100",
  "EmKG15000",
];

function tradeVariant(): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s22-trade-"));
  temps.push(dir);
  const out: string[] = [];
  let inserted = false;
  for (const raw of readFileSync(scenario, "utf8").split("\n")) {
    if (raw.trim() === "") continue;
    const record = JSON.parse(raw) as { t: number; dir: string; line: string };
    out.push(raw);
    // Tras `GDD` (fin de la carga del mapa) el intercambio ya puede abrirse.
    if (!inserted && record.dir === "in" && record.line.startsWith("GDD")) {
      inserted = true;
      for (const line of [PEER_LINE, ...TRADE_LINES]) {
        out.push(JSON.stringify({ ...record, line }));
      }
      // Se corta aquí: las líneas posteriores (objetos creados, pods) llegan con el reloj y
      // harían la captura distinta de una ejecución a otra.
      break;
    }
  }
  expect(inserted).toBe(true);
  const file = join(dir, "trade.jsonl");
  writeFileSync(file, `${out.join("\n")}\n`, "utf8");
  return file;
}

async function open(): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s22-trade-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${tradeVariant()}`, `--dc-user-data=${userData}`],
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

test("sprint22: trade window", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    const trade = page.getByRole("dialog", {
      name: "Intercambio con Erasmia",
    });
    await expect(trade).toBeVisible({ timeout: 15000 });
    await expect(trade.getByTestId("trade-theirs-kamas")).toHaveText(
      /15\s?000/,
    );
    // El bloqueo de 3 s tras el último cambio termina antes de la captura.
    await expect(
      trade.getByText("Cuando los dos validéis, el intercambio se hace."),
    ).toBeVisible({ timeout: 8000 });
    await still(page);
    await expect(page).toHaveScreenshot("sprint22-trade.png", shot);
  } finally {
    await closeApp(launched);
  }
});
