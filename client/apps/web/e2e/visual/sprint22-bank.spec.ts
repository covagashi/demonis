/**
 * Captura del banco (sprint 22, T9) montada sobre el mundo en modo réplica, sin servidor. Mismo
 * reloj congelado y misma ventana de 1280×800 que `hud.spec.ts`.
 *
 * Escenario compuesto: `fixtures/scenarios/sprint21-character.jsonl` (una sesión, con su
 * mochila) más las líneas de apertura de `fixtures/golden/exchange/bank-open.jsonl` (`ECK5` y
 * `EL` con `O<objeto>;;` y `G<kamas>`), con 13 objetos distintos y 1 250 000 kamas guardados
 * para que se vea poblado como la maqueta aprobada v14 (`22-banco`).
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
/** Última marca de tiempo del escenario que entra en la captura (antes de «2469», t 7730). */
const REPLAY_CUT_T = 5000;

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

/** Banco de la maqueta: plantilla, cantidad (guid y plantilla en hexadecimal, como el servidor). */
const BANK: readonly (readonly [number, number])[] = [
  [2307, 214],
  [289, 340],
  [312, 120],
  [441, 64],
  [400, 88],
  [2018, 3],
  [414, 37],
  [415, 1],
  [416, 1],
  [301, 5],
  [1889, 7],
  [2032, 58],
  [468, 12],
];
const BANK_LINES = [
  "ECK5",
  `EL${BANK.map(([id, q], i) => `O${(0x7a000 + i).toString(16)}~${id.toString(16)}~${q.toString(16)}~~~100;;`).join("")}G1250000`,
];

function bankVariant(): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s22-bank-"));
  temps.push(dir);
  const out: string[] = [];
  let inserted = false;
  for (const raw of readFileSync(scenario, "utf8").split("\n")) {
    if (raw.trim() === "") continue;
    const record = JSON.parse(raw) as { t: number; dir: string; line: string };
    // Se corta tras el primer objeto creado (t 4216, «610»): las líneas siguientes llegan con el
    // reloj real del modo réplica y harían la captura distinta de una ejecución a otra.
    if (record.t > REPLAY_CUT_T) break;
    out.push(raw);
    // Tras `GDD` (fin de la carga del mapa) el banco ya puede abrirse.
    if (!inserted && record.dir === "in" && record.line.startsWith("GDD")) {
      inserted = true;
      for (const line of BANK_LINES) {
        out.push(JSON.stringify({ ...record, line }));
      }
    }
  }
  expect(inserted).toBe(true);
  const file = join(dir, "bank.jsonl");
  writeFileSync(file, `${out.join("\n")}\n`, "utf8");
  return file;
}

async function open(): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s22-bank-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${bankVariant()}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: String(CLOCK) },
  );
  await expect(async () => {
    await launched.page.setViewportSize({ width: 1280, height: 800 });
    const size = await launched.page.evaluate(() => [innerWidth, innerHeight]);
    expect(size).toEqual([1280, 800]);
  }).toPass({ timeout: 10000 });
  // Sin animación: el texto del PNJ aparece entero y el bocadillo no se mueve.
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

test("sprint22: bank", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    const bank = page.getByRole("dialog", { name: "Banco" });
    await expect(bank).toBeVisible({ timeout: 15000 });
    await expect(
      bank.getByTestId("storage-grid-storage").getByRole("button"),
    ).toHaveCount(13);
    await expect(
      bank.getByRole("button", { name: "Transferir todo →" }),
    ).toBeVisible();
    // La réplica acaba con el objeto 610 (t 4216, en tiempo real): sin esperarlo, la captura
    // depende de lo rápido que se dibuje el mundo (en el navegador, antes de que llegue).
    await expect(page.getByText(/objeto 610/)).toBeVisible({ timeout: 15000 });
    await still(page);
    await expect(page).toHaveScreenshot("sprint22-bank.png", shot);
  } finally {
    await closeApp(launched);
  }
});
